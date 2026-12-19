import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { shownNameOf } from '../../../lib/profileFields';
import { godlyOwned, hasEverything } from '../../../lib/maxedAccounts';
import { CHARACTERS } from '../../../components/rpg/pixelArt';
import { UNLOCKABLE_CHARACTERS } from '../../../components/rpg/gacha';
import { COUNTDOWN_MS, LOBBY_GONE_MS, MAX_PLAYERS, cleanCode, isPrimary, makeCode, pickStage, ringFor } from '../../../components/royale/rules';
import { STAGES, STAGE_IDS, type StageId } from '../../../components/royale/stages';

export const dynamic = 'force-dynamic';

// Crystal Royale rooms. (The match itself is played through /api/royale/tick.)
//   GET ?code=      the room: who's in it, the votes, and whether a match is on
//   POST { action: 'create', hero, weapon }          a new room, with you as host
//   POST { action: 'join', code, hero, weapon }
//   POST { action: 'set', code, hero?, weapon?, vote? }      your hero, weapon and vote (between matches)
//   POST { action: 'mode', code, mode, stage? }      host: 'vote' (everyone votes) or 'host' (you pick)
//   POST { action: 'start', code }                   host: the votes are counted (a tie is settled at random) and it begins
//   POST { action: 'again', code }                   anyone, once a match is over: back to the lobby with the same people
//   POST { action: 'leave', code }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Crystal Royale isn’t set up yet. The site owner has to run the new SQL (royale_rooms, royale_players).', 503);

interface Room {
  code: string;
  host_id: string;
  status: 'lobby' | 'playing' | 'done';
  pick_mode: 'vote' | 'host';
  host_stage: StageId | null;
  stage: StageId | null;
  tied: number;
  round: number;
  starters: number;
  starts_at: string | null;
  winner_id: string | null;
}
interface Player {
  profile_id: string;
  name: string;
  hero: string;
  weapon: string;
  vote: StageId | null;
  seat: number;
  playing: boolean;
  lives: number;
  kills: number;
  wins: number;
  place: number | null;
  seen_at: string;
}
const ROOM = 'code, host_id, status, pick_mode, host_stage, stage, tied, round, starters, starts_at, winner_id';
const PLAYER = 'profile_id, name, hero, weapon, vote, seat, playing, lives, kills, wins, place, seen_at';

async function load(code: string): Promise<{ room: Room | null; players: Player[]; failed: boolean }> {
  const db = getSupabase();
  const [r, p] = await Promise.all([
    db.from('royale_rooms').select(ROOM).eq('code', code).maybeSingle(),
    db.from('royale_players').select(PLAYER).eq('code', code).order('joined_at', { ascending: true }),
  ]);
  return { room: r.data as Room | null, players: (p.data ?? []) as Player[], failed: !!(r.error || p.error) };
}

const view = (room: Room, players: Player[], me: string) => ({
  me,
  code: room.code,
  host: room.host_id,
  status: room.status,
  mode: room.pick_mode,
  hostStage: room.host_stage,
  stage: room.stage,
  tied: room.tied,
  round: room.round,
  starters: room.starters,
  winner: room.winner_id,
  max: MAX_PLAYERS,
  players: players.map((p) => ({ id: p.profile_id, name: p.name, hero: p.hero, weapon: p.weapon, vote: p.vote, playing: p.playing, lives: p.lives, kills: p.kills, wins: p.wins, place: p.place })),
});

// Any common hero, or one you own (or have on trial). Heroes are only looks here: everyone fights the same.
async function who(me: string, hero: unknown): Promise<{ name: string; hero: string }> {
  const db = getSupabase();
  const full = await db.from('profiles').select('nickname, display_name, owned_characters, trials').eq('id', me).maybeSingle();
  const { data } = full.error ? await db.from('profiles').select('nickname, owned_characters').eq('id', me).maybeSingle() : full;
  const row = data as { nickname: string; display_name?: string | null; owned_characters?: string[] | null; trials?: Record<string, string> | null } | null;
  const id = String(hero ?? '');
  const owned = hasEverything(row?.nickname) ? godlyOwned(row?.owned_characters ?? []) : row?.owned_characters ?? [];
  const trial = row?.trials?.[id];
  const ok = CHARACTERS.some((c) => c.id === id) && (!UNLOCKABLE_CHARACTERS.includes(id) || owned.includes(id) || (!!trial && new Date(trial).getTime() > Date.now()));
  return { name: shownNameOf(row), hero: ok ? id : CHARACTERS[0].id };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const code = cleanCode(req.nextUrl.searchParams.get('code'));
  if (!code) return bad('That isn’t a room code.', 404);
  const { room, players, failed } = await load(code);
  if (failed) return notReady();
  if (!room) return bad('There’s no room with that code. It may have closed.', 404);
  const mine = players.find((p) => p.profile_id === me);
  if (!mine) return bad('You’re not in that room any more.', 403);
  const db = getSupabase();
  const now = Date.now();
  if (now - new Date(mine.seen_at).getTime() > 4000) await db.from('royale_players').update({ seen_at: new Date(now).toISOString() }).eq('code', code).eq('profile_id', me);
  // people who closed the page leave the room, and the host role passes to whoever has been here longest
  let here = players;
  let host = room.host_id;
  if (room.status !== 'playing') {
    const gone = players.filter((p) => p.profile_id !== me && now - new Date(p.seen_at).getTime() > LOBBY_GONE_MS);
    for (const p of gone) await db.from('royale_players').delete().eq('code', code).eq('profile_id', p.profile_id).lt('seen_at', new Date(now - LOBBY_GONE_MS).toISOString());
    here = players.filter((p) => !gone.includes(p));
    if (!here.some((p) => p.profile_id === host)) {
      host = here[0].profile_id;
      await db.from('royale_rooms').update({ host_id: host }).eq('code', code).eq('host_id', room.host_id);
    }
  }
  return NextResponse.json(view({ ...room, host_id: host }, here, me));
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const db = getSupabase();
  const now = new Date().toISOString();
  const weapon = isPrimary(body?.weapon) ? body.weapon : 'rifle';
  const reply = async (code: string) => {
    const { room, players, failed } = await load(code);
    return failed || !room ? notReady() : NextResponse.json(view(room, players, me));
  };
  const enter = async (code: string) => {
    const { name, hero } = await who(me, body?.hero);
    return db.from('royale_players').insert({ code, profile_id: me, name, hero, weapon, seen_at: now, joined_at: now });
  };

  if (action === 'create') {
    await db.from('royale_rooms').delete().lt('touched_at', new Date(Date.now() - 12 * 3600_000).toISOString()); // old rooms
    for (let i = 0; i < 6; i++) {
      const code = makeCode();
      const { error } = await db.from('royale_rooms').insert({ code, host_id: me, created_at: now, touched_at: now });
      if (error?.code === '23505') continue; // that code is in use
      if (error || (await enter(code)).error) return notReady();
      return reply(code);
    }
    return bad('Couldn’t make a room. Try again.', 503);
  }

  const code = cleanCode(body?.code);
  if (!code) return bad('A room code is 5 letters and numbers.');
  const { room, players, failed } = await load(code);
  if (failed) return notReady();
  if (!room) return bad('There’s no room with that code.', 404);
  const mine = players.find((p) => p.profile_id === me);

  if (action === 'join') {
    if (mine) {
      await db.from('royale_players').update({ seen_at: now }).eq('code', code).eq('profile_id', me);
      return reply(code);
    }
    if (players.length >= MAX_PLAYERS) return bad(`That room is full (${MAX_PLAYERS} players).`);
    const { error } = await enter(code); // (during a match you watch, and play the next one)
    if (error && error.code !== '23505') return notReady();
    return reply(code);
  }
  if (!mine) return bad('You’re not in that room.', 403);

  if (action === 'leave') {
    if (room.status === 'playing' && mine.playing && mine.lives > 0) {
      // leaving a match counts as being out; the others' next beat decides if that leaves a winner
      const alive = players.filter((p) => p.playing && p.lives > 0).length;
      await db.from('royale_players').update({ lives: 0, hp: 0, place: alive }).eq('code', code).eq('profile_id', me);
    }
    const rest = players.filter((p) => p.profile_id !== me);
    if (!rest.length) await db.from('royale_rooms').delete().eq('code', code);
    else {
      await db.from('royale_players').delete().eq('code', code).eq('profile_id', me);
      if (room.host_id === me) await db.from('royale_rooms').update({ host_id: rest[0].profile_id }).eq('code', code);
    }
    return NextResponse.json({ ok: true });
  }
  if (action === 'set') {
    if (room.status === 'playing' && mine.playing) return bad('Wait until the match is over.');
    const patch: Record<string, unknown> = { seen_at: now };
    if (body?.hero !== undefined) patch.hero = (await who(me, body.hero)).hero;
    if (body?.weapon !== undefined) patch.weapon = weapon;
    if (body?.vote !== undefined) patch.vote = STAGE_IDS.includes(body.vote) ? body.vote : null;
    await db.from('royale_players').update(patch).eq('code', code).eq('profile_id', me);
    return reply(code);
  }
  if (action === 'again') {
    if (room.status !== 'done') return bad('The match isn’t over yet.');
    const { data } = await db.from('royale_rooms').update({ status: 'lobby', stage: null, winner_id: null, starts_at: null, feed: [], touched_at: now }).eq('code', code).eq('status', 'done').select('code');
    if (data?.length) await db.from('royale_players').update({ playing: false, vote: null, place: null }).eq('code', code);
    return reply(code);
  }

  if (room.host_id !== me) return bad('Only the host can do that.', 403);
  if (room.status !== 'lobby') return bad('A match is already on.');
  if (action === 'mode') {
    const mode = body?.mode === 'host' ? 'host' : 'vote';
    await db.from('royale_rooms').update({ pick_mode: mode, host_stage: mode === 'host' && STAGE_IDS.includes(body?.stage) ? body.stage : null }).eq('code', code).eq('status', 'lobby');
    return reply(code);
  }
  if (action === 'start') {
    // the host's choice, or the most votes; a tie (or no votes at all) is settled at random
    const picked = room.pick_mode === 'host' && room.host_stage ? { stage: room.host_stage, tied: [room.host_stage] } : pickStage(room.pick_mode === 'host' ? [] : players.map((p) => p.vote), STAGE_IDS);
    const startsAt = new Date(Date.now() + COUNTDOWN_MS).toISOString();
    // everyone is made ready first, so nobody sees a match they aren't in
    await Promise.all(
      players.map((p, seat) => db.from('royale_players').update({ playing: true, seat, hp: 100, lives: 3, kills: 0, place: null, hit_at: null, safe_until: null, ticked_at: null, state: {}, seen_at: startsAt }).eq('code', code).eq('profile_id', p.profile_id))
    );
    const { data } = await db
      .from('royale_rooms')
      .update({ status: 'playing', stage: picked.stage, tied: picked.tied.length, round: room.round + 1, starters: players.length, ring: ringFor(STAGES[picked.stage].radius, players.length), starts_at: startsAt, winner_id: null, feed: [], touched_at: now })
      .eq('code', code)
      .eq('status', 'lobby')
      .select('code');
    if (!data?.length) return bad('The room just changed. Try again.', 409);
    return reply(code);
  }
  return bad('Unknown action.');
}
