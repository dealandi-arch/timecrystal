import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { isGodly, logAdmin } from '../../../lib/admin';
import { ranksOf } from '../../../lib/questServer';
import { getLevel } from '../../../components/rpg/levels';
import { type Finals, LEG_NAMES, SEASON_DAYS, type Tie, tieLegs, zoneOf } from '../../../components/league/rules';
import { type Season, advanceFinals, endSeason, enrollEveryone, fightsBetween, finalsExtra, latestSeasons, levelsFor, membersOf, skipFinals, tablesOf, tickLeague, timesOf, winnersHistory } from '../../../lib/leagueServer';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Divisions aren’t set up yet. The site owner has to run the new SQL.', 503);
const levelInfo = (id: number) => ({ id, name: getLevel(id)?.name ?? `Level ${id}` });

async function peopleOf(ids: string[]) {
  const out = new Map<string, { name: string; rank: number }>();
  if (!ids.length) return out;
  const supabase = getSupabase();
  const { data } = await supabase.from('profiles').select('id, nickname, display_name').in('id', ids);
  const rows = (data ?? (await supabase.from('profiles').select('id, nickname').in('id', ids)).data ?? []) as unknown as { id: string; nickname: string; display_name?: string | null }[];
  const ranks = await ranksOf(ids);
  for (const p of rows) out.set(p.id, { name: p.display_name || p.nickname, rank: ranks.get(p.id) ?? 0 });
  return out;
}

// A finals round, with how each tie stands so far.
async function finalsView(season: Season, finals: Finals, me: string) {
  const live = finals.stage !== 'done';
  const stage = finals.stage === 'semi' ? 'semi' : 'final';
  const times = live ? await timesOf(season.id, stage) : {};
  const levels = live ? levelsFor(season, stage) : null;
  const fights = live ? await fightsBetween(finals.ties.flatMap((t) => [t.a, t.b]), finals.startedAt, finals.deadline) : [];
  const extra = live ? await finalsExtra(finals) : undefined;
  const skipped = finals.skipped ?? [];
  const ids = [...new Set([...finals.ties, ...finals.semis].flatMap((t) => [t.a, t.b]).concat(finals.champion ? [finals.champion] : []))];
  const people = await peopleOf(ids);
  const name = (id: string | null) => (id ? people.get(id)?.name ?? 'A player' : null);
  const tie = (t: Tie, current: boolean) => {
    const legs = current && live && levels ? tieLegs(t, times, levels, fights, extra) : null;
    const score = legs ? { a: legs.filter((l) => l.won === 'a').length, b: legs.filter((l) => l.won === 'b').length } : null;
    return {
      ways: legs ? legs.map((l) => ({ name: LEG_NAMES[l.way], way: l.way, a: l.a, b: l.b, won: l.won })) : null,
      aSkipped: skipped.includes(t.a),
      bSkipped: skipped.includes(t.b),
      a: t.a,
      b: t.b,
      aName: name(t.a),
      bName: name(t.b),
      winner: t.winner,
      legs: score,
      times: current && levels ? { a: levels.map((l) => times[t.a]?.[l] ?? null), b: levels.map((l) => times[t.b]?.[l] ?? null) } : null,
      mine: t.a === me || t.b === me,
    };
  };
  return {
    season: season.number,
    stage: finals.stage,
    deadline: finals.deadline,
    levels: levels ? levels.map(levelInfo) : null,
    semis: finals.semis.map((t) => tie(t, false)),
    ties: finals.ties.map((t) => tie(t, true)),
    champion: name(finals.champion),
  };
}

// Every season's champion and runner-up (and the semi-finalists).
async function historyView() {
  const rows = await winnersHistory();
  const people = await peopleOf([...new Set(rows.flatMap((r) => [r.champion, r.runnerUp, ...r.semifinalists].filter((x): x is string => !!x)))]);
  const name = (id: string | null) => (id ? people.get(id)?.name ?? 'A player' : null);
  return rows.map((r) => ({ season: r.season, champion: name(r.champion), runnerUp: name(r.runnerUp), semifinalists: r.semifinalists.map((id) => name(id)!) }));
}

async function overview(me: string, wanted?: number) {
  await tickLeague();
  const { ready, running, past } = await latestSeasons();
  if (!ready) return null;
  const godly = await isGodly(me);
  const shownFinals = past.find((s) => s.status === 'finals' && s.finals) ?? past.find((s) => s.finals) ?? null;
  const finals = shownFinals?.finals ? await finalsView(shownFinals, shownFinals.finals, me) : null;
  const olderFinals = past.filter((s) => s.status === 'finals' && s.finals && s.id !== shownFinals?.id);
  const history = await historyView();
  if (!running) return { me, godly, season: null, myTier: null, divisions: 0, tier: null, finals, moreFinals: [], history };
  let members = await membersOf(running.id);
  // Someone who signed up since the last check is put in the lowest division now.
  if (!members.some((m) => m.profile_id === me)) {
    await enrollEveryone(running, true);
    members = await membersOf(running.id);
  }
  const tables = await tablesOf(running, members);
  const mine = members.find((m) => m.profile_id === me);
  const shown = tables.find((t) => t.tier === (wanted ?? mine?.tier ?? 1)) ?? tables[0];
  const people = await peopleOf(shown ? shown.rows.map((r) => r.id) : []);
  return {
    me,
    godly,
    season: { number: running.number, endsAt: running.ends_at, days: SEASON_DAYS, levels: levelsFor(running, 'season').map(levelInfo) },
    myTier: mine?.tier ?? null,
    divisions: tables.length,
    tier: shown
      ? {
          tier: shown.tier,
          rows: shown.rows.map((r, i) => ({ ...r, position: i + 1, name: people.get(r.id)?.name ?? 'A player', rank: people.get(r.id)?.rank ?? 0, zone: zoneOf(i + 1, shown.rows.length, shown.tier, tables.length) })),
        }
      : null,
    finals,
    moreFinals: await Promise.all(olderFinals.map((s) => finalsView(s, s.finals!, me))),
    history,
  };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const tier = Number(req.nextUrl.searchParams.get('tier'));
  const out = await overview(auth.profileId, Number.isInteger(tier) && tier > 0 ? tier : undefined);
  return out ? NextResponse.json(out) : notReady();
}

// POST { action }   (everyone is in a division automatically, so there's nothing to join)
//   Godly Admin only: endSeason, advanceFinals
export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  if (action === 'skipFinals') {
    // a finalist gives up their tie: they're out
    const { ready, past } = await latestSeasons();
    if (!ready) return notReady();
    const season = past.find((s) => s.status === 'finals' && s.finals?.ties.some((t) => t.a === me || t.b === me));
    const done = season ? await skipFinals(season, me) : 'notIn';
    if (done === 'busy') return bad('The finals just changed. Try again.', 409);
    if (done === 'notIn') return bad('You’re not in a finals tie right now.');
    const out = await overview(me);
    return out ? NextResponse.json({ ...out, message: 'You skipped: you’re out of the finals.' }) : notReady();
  }
  if (!['endSeason', 'advanceFinals'].includes(action)) return bad('Unknown action.');
  if (!(await isGodly(me))) return bad('Only the Godly Admin runs the divisions.', 403);
  await tickLeague();
  const { ready, running, past } = await latestSeasons();
  if (!ready) return notReady();
  const reply = async (message: string) => {
    const out = await overview(me);
    return out ? NextResponse.json({ ...out, message }) : notReady();
  };

  if (action === 'endSeason') {
    if (!running) return bad('No season is running.');
    const done = await endSeason(running);
    if (done) await logAdmin(me, me, 'endLeagueSeason', `season ${running.number}`);
    return done ? reply(`Season ${running.number} is over.`) : bad('The season just changed. Try again.', 409);
  }

  const waiting = past.find((s) => s.status === 'finals');
  if (!waiting) return bad('No finals are being played.');
  const done = await advanceFinals(waiting);
  if (done) await logAdmin(me, me, 'advanceLeagueFinals', `season ${waiting.number}`);
  return done ? reply('That finals round is decided.') : bad('The finals just changed. Try again.', 409);
}
