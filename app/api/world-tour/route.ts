import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { godlyOwned, hasEverything } from '../../../lib/maxedAccounts';
import { checkRun, readRunTicket } from '../../../lib/runCheck';
import { analyzeReplay, replayChecksOn } from '../../../lib/cheatCatcher';
import { isAdmin } from '../../../lib/admin';
import { addNotification } from '../../../lib/notify';
import { worldTourLevel } from '../../../components/rpg/worldTourLevels';
import {
  WORLD_HEROES,
  WORLD_TOUR_CARDS_NEEDED,
  WORLD_TOUR_CARDS_PER_DAY,
  WORLD_TOUR_END,
  WORLD_TOUR_START,
  worldTourDay,
  worldTourOpen,
} from '../../../components/rpg/worldTour';

export const dynamic = 'force-dynamic';

interface TourState {
  cards: Record<string, number>;
  day: number;
  today: Record<string, number>;
  used: number[]; // start times of runs already counted, so one run can't be sent twice
}
interface Row {
  nickname: string;
  owned_characters: string[] | null;
  world_tour: Partial<TourState> | null;
  world_tour_rev: number | null;
}

const notReady = () => NextResponse.json({ error: 'The World Tour isn’t set up yet. Run the latest supabase/schema.sql.' }, { status: 500 });

async function load(profileId: string): Promise<Row | null> {
  const { data, error } = await getSupabase().from('profiles').select('nickname, owned_characters, world_tour, world_tour_rev').eq('id', profileId).maybeSingle();
  return error || !data ? null : (data as unknown as Row);
}

function stateOf(row: Row): TourState {
  const day = worldTourDay();
  const s = row.world_tour ?? {};
  return { cards: s.cards ?? {}, day, today: s.day === day ? s.today ?? {} : {}, used: s.used ?? [] };
}

const ownedOf = (row: Row) => (hasEverything(row.nickname) ? godlyOwned(row.owned_characters ?? []) : row.owned_characters ?? []);

function view(row: Row, state: TourState) {
  const owned = ownedOf(row);
  return {
    open: worldTourOpen(),
    startsAt: WORLD_TOUR_START,
    endsAt: WORLD_TOUR_END,
    cards: state.cards,
    today: state.today,
    owned: WORLD_HEROES.map((h) => h.id).filter((id) => owned.includes(id)),
  };
}

// Your cards, what you've collected today, and which tour heroes you own.
export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const row = await load(auth.profileId);
  if (!row) return notReady();
  return NextResponse.json(view(row, stateOf(row)));
}

// Claim a card for clearing a country's level. { heroId, timeMs, ticket, usedAbility, replay }
// The run is checked like any ranked run, and each run can only be counted once.
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const hero = WORLD_HEROES.find((h) => h.id === body?.heroId);
  const level = hero ? worldTourLevel(hero.id) : undefined;
  if (!hero || !level) return NextResponse.json({ error: 'Unknown country.' }, { status: 400 });
  if (!worldTourOpen()) return NextResponse.json({ error: 'The World Tour is over. You can still play the levels, but no more cards are given.' }, { status: 400 });

  const row = await load(auth.profileId);
  if (!row) return notReady();
  const state = stateOf(row);
  const reply = (message: string, extra: Record<string, unknown> = {}) => NextResponse.json({ ...view(row, state), message, ...extra });

  if (body?.usedAbility) return reply('No card this time: a help ability was used.');
  const timeMs = Number(body?.timeMs);
  if (!Number.isFinite(timeMs) || timeMs <= 0 || timeMs > 60 * 60 * 1000) return NextResponse.json({ error: 'Invalid time.' }, { status: 400 });
  const startedAt = readRunTicket(body?.ticket, auth.profileId, level.id);
  if (startedAt === null || startedAt < WORLD_TOUR_START - 3000) return NextResponse.json({ error: 'This run couldn’t be checked. Reload the page and play the level again.' }, { status: 400 });
  const check = checkRun(body?.ticket, auth.profileId, level, timeMs);
  if (!check.ok) return NextResponse.json({ error: 'This run couldn’t be checked, so no card was given.' }, { status: 400 });
  const problems = !replayChecksOn() || (await isAdmin(auth.profileId)) ? [] : analyzeReplay(level, timeMs, body?.replay);
  if (problems.length) return NextResponse.json({ error: 'This run couldn’t be checked, so no card was given.' }, { status: 400 });

  if (state.used.includes(startedAt)) return reply('That run has already been counted.');
  if (ownedOf(row).includes(hero.id)) return reply(`You already have ${hero.name}.`);
  if ((state.today[hero.id] ?? 0) >= WORLD_TOUR_CARDS_PER_DAY) {
    return reply(`You’ve had today’s ${WORLD_TOUR_CARDS_PER_DAY} ${hero.country} cards. Come back tomorrow, or visit another country.`);
  }

  const cards = (state.cards[hero.id] ?? 0) + 1;
  const next: TourState = {
    cards: { ...state.cards, [hero.id]: cards },
    day: state.day,
    today: { ...state.today, [hero.id]: (state.today[hero.id] ?? 0) + 1 },
    used: [...state.used, startedAt].slice(-100),
  };
  const unlocked = cards >= WORLD_TOUR_CARDS_NEEDED;
  const rev = row.world_tour_rev ?? 0;
  const owned = unlocked ? [...(row.owned_characters ?? []), hero.id] : row.owned_characters ?? [];
  // Written only if nothing else claimed in the meantime.
  const { data, error } = await getSupabase()
    .from('profiles')
    .update({ world_tour: next, world_tour_rev: rev + 1, ...(unlocked ? { owned_characters: owned } : {}) })
    .eq('id', auth.profileId)
    .eq('world_tour_rev', rev)
    .select('id');
  if (error || !data?.length) return NextResponse.json({ error: 'Your cards changed at the same time. Try again.' }, { status: 409 });
  if (unlocked) await addNotification(auth.profileId, 'info', `${hero.flag} ${hero.name} joins you!`, `You collected all ${WORLD_TOUR_CARDS_NEEDED} cards from ${hero.country}. ${hero.name} is yours to keep: pick them from the hero list.`);
  const after: Row = { ...row, owned_characters: owned };
  return NextResponse.json({
    ...view(after, next),
    unlocked: unlocked ? hero.id : null,
    message: unlocked ? `${hero.name} is yours! All ${WORLD_TOUR_CARDS_NEEDED} cards collected.` : `You got a ${hero.name} card (${cards}/${WORLD_TOUR_CARDS_NEEDED}).`,
  });
}
