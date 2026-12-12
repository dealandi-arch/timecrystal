import { getSupabase } from './supabase';
import { addNotification } from './notify';
import { godlyLevels, godlyOwned, hasEverything } from './maxedAccounts';
import { LEVELS } from '../components/rpg/levels';
import { CHARACTERS } from '../components/rpg/pixelArt';
import { rarityOf } from '../components/rpg/gacha';
import { overallPower } from '../components/rpg/progression';
import {
  CHAMPION_SHARDS,
  type Fight,
  type Finals,
  type FinalsExtra,
  LEAGUE_SIZE,
  RUNNER_UP_SHARDS,
  SEASON_DAYS,
  type Stage,
  type Standing,
  type Times,
  divisionStandings,
  legLevels,
  nextFinals,
  rollover,
  seedDivisions,
  startFinals,
  tieWinner,
  tierToJoin,
} from '../components/league/rules';

// Runs the divisions. There's no timer on the server: whenever anyone looks (the divisions page, or the quiet check
// every signed-in player's page makes) whatever is due happens: a season that ran out is wrapped up, finals rounds
// are decided, the next season starts and anyone not in a division yet is put in the lowest one. Only results from
// inside a time window ever count.

export const RACE_POOL = LEVELS.map((l) => l.id).filter((id) => id > 1);

export interface Season {
  id: number;
  number: number;
  status: 'running' | 'finals' | 'done';
  starts_at: string;
  ends_at: string;
  system: number | null; // 2 = divisions with the combined points (older seasons were race or PvP leagues)
  pinged: boolean | null; // everyone has been told about this season's divisions
  finals: Finals | null;
  rev: number;
}
export interface Member {
  season_id: number;
  profile_id: string;
  tier: number;
  joined_at: string;
}
const SEASON_COLUMNS = 'id, number, status, starts_at, ends_at, system, pinged, finals, rev';
const PAGE = 1000;

export const levelsFor = (season: Season, stage: Stage) => legLevels(season.number, stage, RACE_POOL);

// The database hands back at most 1000 rows at a time, so big lists are read in pages.
async function pages<T>(read: (from: number, to: number) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 200000; from += PAGE) {
    const rows = ((await read(from, from + PAGE - 1)).data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

export async function latestSeasons(): Promise<{ ready: boolean; running: Season | null; past: Season[] }> {
  const { data, error } = await getSupabase().from('league_seasons').select(SEASON_COLUMNS).order('number', { ascending: false }).limit(3);
  if (error) return { ready: false, running: null, past: [] };
  const list = (data ?? []) as unknown as Season[];
  return { ready: true, running: list.find((s) => s.status === 'running') ?? null, past: list.filter((s) => s.status !== 'running') };
}

export async function membersOf(seasonId: number): Promise<Member[]> {
  const rows = await pages<Member>((from, to) => getSupabase().from('league_members').select('season_id, profile_id, tier, joined_at').eq('season_id', seasonId).order('profile_id', { ascending: true }).range(from, to));
  return rows.sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.profile_id.localeCompare(b.profile_id));
}

export async function timesOf(seasonId: number, stage: Stage): Promise<Times> {
  const rows = await pages<{ profile_id: string; level_id: number; time_ms: number }>((from, to) =>
    getSupabase().from('league_times').select('profile_id, level_id, time_ms').eq('season_id', seasonId).eq('stage', stage).order('profile_id', { ascending: true }).range(from, to)
  );
  const out: Times = {};
  for (const r of rows) (out[r.profile_id] ??= {})[r.level_id] = r.time_ms;
  return out;
}

const toFights = (rows: { a_id: string; b_id: string | null; winner_id: string | null; finished_at: string }[]): Fight[] =>
  rows.filter((m) => !!m.winner_id && !!m.b_id).map((m) => ({ a: m.a_id, b: m.b_id!, winner: m.winner_id!, at: m.finished_at }));

// Finished Player Fights between these players inside a time window.
export async function fightsBetween(players: string[], from: string, to: string): Promise<Fight[]> {
  if (players.length < 2) return [];
  const { data } = await getSupabase().from('pvp_matches').select('a_id, b_id, winner_id, finished_at').eq('kind', 'arena').eq('status', 'done').in('a_id', players).in('b_id', players).gte('finished_at', from).lte('finished_at', to).limit(5000);
  return toFights((data ?? []) as never[]);
}

// Every finished Player Fight in a window (the table keeps only the ones between division-mates).
async function fightsInWindow(from: string, to: string): Promise<Fight[]> {
  const rows = await pages<{ a_id: string; b_id: string | null; winner_id: string | null; finished_at: string }>((a, b) =>
    getSupabase().from('pvp_matches').select('a_id, b_id, winner_id, finished_at').eq('kind', 'arena').eq('status', 'done').gte('finished_at', from).lte('finished_at', to).order('id', { ascending: true }).range(a, b)
  );
  return toFights(rows);
}

// Each player's deepest Rift run that started inside the window.
async function riftInWindow(from: string, to: string): Promise<Record<string, number>> {
  const rows = await pages<{ profile_id: string; floor: number }>((a, b) => getSupabase().from('rift_runs').select('profile_id, floor').gt('floor', 0).gte('created_at', from).lte('created_at', to).order('id', { ascending: true }).range(a, b));
  const best: Record<string, number> = {};
  for (const r of rows) best[r.profile_id] = Math.max(best[r.profile_id] ?? 0, r.floor);
  return best;
}

// Each player's best Crystal Stack tower that was built inside the window.
async function stackInWindow(from: string, to: string): Promise<Record<string, number>> {
  const rows = await pages<{ profile_id: string; score: number }>((a, b) => getSupabase().from('stack_runs').select('profile_id, score').gte('at', from).lte('at', to).order('id', { ascending: true }).range(a, b)).catch(() => []);
  const best: Record<string, number> = {};
  for (const r of rows) best[r.profile_id] = Math.max(best[r.profile_id] ?? 0, r.score);
  return best;
}

// Each player's Regnum Glory earned inside the window.
async function regnumInWindow(from: string, to: string): Promise<Record<string, number>> {
  const rows = await pages<{ profile_id: string; glory: number }>((a, b) => getSupabase().from('regnum_glory').select('profile_id, glory').gte('at', from).lte('at', to).order('id', { ascending: true }).range(a, b)).catch(() => []);
  const sum: Record<string, number> = {};
  for (const r of rows) sum[r.profile_id] = (sum[r.profile_id] ?? 0) + r.glory;
  return sum;
}

// Rift, Crystal Stack and Regnum results inside a finals round (only what's played in the finals period counts).
export async function finalsExtra(finals: Finals, now = new Date()): Promise<FinalsExtra> {
  const to = new Date(Math.min(now.getTime(), new Date(finals.deadline).getTime())).toISOString();
  const [rift, stack, regnum] = await Promise.all([riftInWindow(finals.startedAt, to).catch(() => ({})), stackInWindow(finals.startedAt, to), regnumInWindow(finals.startedAt, to)]);
  return { rift, stack, regnum };
}

// The tables of one season, Division 1 first.
export async function tablesOf(season: Season, members: Member[]): Promise<{ tier: number; rows: Standing[] }[]> {
  const tiers = [...new Set(members.map((m) => m.tier))].sort((a, b) => a - b);
  const [times, fights, rift, stack, glory] = await Promise.all([timesOf(season.id, 'season'), fightsInWindow(season.starts_at, season.ends_at), riftInWindow(season.starts_at, season.ends_at), stackInWindow(season.starts_at, season.ends_at), regnumInWindow(season.starts_at, season.ends_at)]);
  const levels = levelsFor(season, 'season');
  return tiers.map((tier) => ({ tier, rows: divisionStandings(members.filter((m) => m.tier === tier).map((m) => m.profile_id), times, levels, fights, rift, stack, glory) }));
}

async function claim(season: Season, patch: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await getSupabase().from('league_seasons').update({ ...patch, rev: season.rev + 1 }).eq('id', season.id).eq('rev', season.rev).select('id');
  return !error && !!data?.length;
}

async function giveShards(profileId: string, amount: number) {
  const supabase = getSupabase();
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data } = await supabase.from('profiles').select('emerald_shards').eq('id', profileId).maybeSingle();
    if (!data) return;
    const had = (data as { emerald_shards: number }).emerald_shards ?? 0;
    const { data: done } = await supabase.from('profiles').update({ emerald_shards: had + amount }).eq('id', profileId).eq('emerald_shards', had).select('id');
    if (done?.length) return;
  }
}

async function crownLeague(season: Season, finals: Finals) {
  for (const [id, shards, title] of [
    [finals.champion, CHAMPION_SHARDS, `👑 You’re the Division 1 champion of season ${season.number}!`],
    [finals.runnerUp, RUNNER_UP_SHARDS, `🥈 Runner-up in Division 1, season ${season.number}`],
  ] as const) {
    if (!id) continue;
    await giveShards(id, shards);
    await addNotification(id, 'info', title, `You won 💎 ${shards}.`);
  }
}

// ----- putting everyone in a division -----
// How well an account has played so far, for the very first placement.
async function performanceScores(): Promise<Map<string, number>> {
  const supabase = getSupabase();
  const [people, runs, rifts, wins] = await Promise.all([
    pages<{ id: string; nickname: string; owned_characters: string[] | null; character_levels: Record<string, number> | null }>((a, b) => supabase.from('profiles').select('id, nickname, owned_characters, character_levels').order('id', { ascending: true }).range(a, b)),
    pages<{ profile_id: string }>((a, b) => supabase.from('best_runs').select('profile_id').order('profile_id', { ascending: true }).range(a, b)),
    pages<{ profile_id: string; best_floor: number }>((a, b) => supabase.from('rift_players').select('profile_id, best_floor').order('profile_id', { ascending: true }).range(a, b)).catch(() => []),
    pages<{ winner_id: string }>((a, b) => supabase.from('pvp_matches').select('winner_id').eq('kind', 'arena').eq('status', 'done').order('id', { ascending: true }).range(a, b)).catch(() => []),
  ]);
  const count = (list: { [k: string]: unknown }[], key: string) => {
    const m = new Map<string, number>();
    for (const r of list) if (r[key]) m.set(String(r[key]), (m.get(String(r[key])) ?? 0) + 1);
    return m;
  };
  const cleared = count(runs, 'profile_id');
  const fights = count(wins, 'winner_id');
  const depth = new Map(rifts.map((r) => [r.profile_id, r.best_floor]));
  return new Map(
    people.map((p) => {
      const maxed = hasEverything(p.nickname);
      const owned = new Set(maxed ? godlyOwned(p.owned_characters ?? []) : p.owned_characters ?? []);
      const levels = maxed ? godlyLevels(p.character_levels ?? {}) : p.character_levels ?? {};
      // Total hero power, plus what they've done: levels cleared, how deep in the Rift, Player Fights won.
      const power = CHARACTERS.reduce((n, c) => (rarityOf(c.id) === 'common' || owned.has(c.id) ? n + overallPower(rarityOf(c.id), levels[c.id] ?? 1) : n), 0);
      return [p.id, power + (cleared.get(p.id) ?? 0) * 200 + (depth.get(p.id) ?? 0) * 150 + (fights.get(p.id) ?? 0) * 80];
    })
  );
}

async function addMembers(seasonId: number, tiers: string[][], startAt: number) {
  const rows = tiers.flatMap((ids, i) => ids.map((id) => ({ season_id: seasonId, profile_id: id, tier: i + 1 })));
  const supabase = getSupabase();
  for (let i = 0; i < rows.length; i += 200) {
    // joined_at is a running order, so anything still level in a table is settled by it
    await supabase.from('league_members').insert(rows.slice(i, i + 200).map((r, k) => ({ ...r, joined_at: new Date(startAt + i + k).toISOString() })));
  }
}

let lastEnrolled = 0;

// Everyone who isn't in a division yet goes in. New accounts go to the lowest one; when divisions are first switched on
// everyone is placed by their record, best first.
export async function enrollEveryone(season: Season, force = false, now = Date.now()): Promise<number> {
  if (!force && now - lastEnrolled < 60000) return 0;
  lastEnrolled = now;
  const supabase = getSupabase();
  const [accounts, members] = await Promise.all([pages<{ id: string }>((a, b) => supabase.from('profiles').select('id').order('id', { ascending: true }).range(a, b)), membersOf(season.id)]);
  const inside = new Set(members.map((m) => m.profile_id));
  const missing = accounts.map((a) => a.id).filter((id) => !inside.has(id));
  if (!missing.length) return 0;
  if (!members.length) {
    const scores = await performanceScores();
    missing.sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || a.localeCompare(b));
    await addMembers(season.id, seedDivisions(missing), now);
  } else {
    const sizes: Record<number, number> = {};
    for (const m of members) sizes[m.tier] = (sizes[m.tier] ?? 0) + 1;
    const placed: string[][] = [];
    for (const id of missing) {
      const tier = tierToJoin(sizes);
      sizes[tier] = (sizes[tier] ?? 0) + 1;
      (placed[tier - 1] ??= []).push(id);
    }
    await addMembers(season.id, Array.from(placed, (ids) => ids ?? []), now);
  }
  return missing.length;
}

// Tells every account which division it's in and what scores points, once per season-system start.
export async function pingEveryone(season: Season): Promise<number> {
  if (season.pinged) return 0;
  if (!(await claim(season, { pinged: true }))) return 0; // another request is already doing it
  const members = await membersOf(season.id);
  const supabase = getSupabase();
  for (let i = 0; i < members.length; i += 200) {
    await supabase.from('notifications').insert(
      members.slice(i, i + 200).map((m) => ({
        profile_id: m.profile_id,
        kind: 'info',
        title: `🏅 You’re in Division ${m.tier}`,
        message: 'Everyone is in a division now. Score points five ways: race tracks, Player Fights, the Rift, Crystal Stack (a pure skill game) and Regnum. Open Divisions to see your table, then play to climb. The season runs 14 days.',
      }))
    );
  }
  return members.length;
}

// A brand new account: straight into the lowest division.
export async function enrollNewAccount(): Promise<void> {
  try {
    const { ready, running } = await latestSeasons();
    if (ready && running && running.system === 2) await enrollEveryone(running, true);
  } catch {
    /* divisions not set up yet */
  }
}

async function startSeason(number: number, modesFrom: Season | null, now: Date, pinged = false): Promise<Season | null> {
  const { data, error } = await getSupabase()
    .from('league_seasons')
    .insert({ number, status: 'running', starts_at: now.toISOString(), ends_at: new Date(now.getTime() + SEASON_DAYS * 86400000).toISOString(), system: 2, pinged, finals: null, rev: 0 })
    .select(SEASON_COLUMNS)
    .single();
  void modesFrom;
  return error || !data ? null : (data as unknown as Season);
}

// Ends a running season: finals for Division 1, promotions and relegations, and the next season.
export async function endSeason(season: Season, now = new Date()): Promise<boolean> {
  if (season.status !== 'running') return false;
  const members = await membersOf(season.id);
  const ends = new Date(Math.min(now.getTime(), new Date(season.ends_at).getTime())).toISOString();
  const closed = { ...season, ends_at: ends };
  const tables = await tablesOf(closed, members);
  const finals = startFinals(tables[0]?.rows ?? [], now);
  // Only the request that closes the season goes on to open the next one.
  if (!(await claim(season, { status: finals.stage === 'done' ? 'done' : 'finals', finals, ends_at: ends }))) return false;
  if (finals.stage === 'done') await crownLeague(season, finals);
  else await tellFinalists(season, finals, true);
  const next = rollover(tables.map((t) => t.rows));
  if (!next.length) return true;
  const created = await startSeason(season.number + 1, season, now, true); // (everyone is told about moves below, so no second announcement)
  if (!created) return false;
  await addMembers(created.id, next, now.getTime());
  const was = new Map(members.map((m) => [m.profile_id, m.tier]));
  const finalists = new Set(finals.ties.flatMap((t) => [t.a, t.b]));
  for (const [i, ids] of next.entries()) {
    const tier = i + 1;
    for (const id of ids) {
      const before = was.get(id) ?? tier;
      const moved = tier < before ? `⬆️ You’ve been promoted to Division ${tier}!` : tier > before ? `⬇️ You’ve been relegated to Division ${tier}` : `🏅 Season ${season.number + 1} has started`;
      await addNotification(id, 'info', moved, `Season ${season.number + 1} is on. Open Divisions to see your table.${finalists.has(id) ? ' You’re also in last season’s finals: play them in Divisions before the round ends.' : ''}`);
    }
  }
  return true;
}

// Ends the finals round being played.
export async function advanceFinals(season: Season, now = new Date()): Promise<boolean> {
  const finals = season.finals;
  if (season.status !== 'finals' || !finals || finals.stage === 'done') return false;
  const stage = finals.stage;
  const times = await timesOf(season.id, stage);
  const players = finals.ties.flatMap((t) => [t.a, t.b]);
  const fights = await fightsBetween(players, finals.startedAt, new Date(Math.min(now.getTime(), new Date(finals.deadline).getTime())).toISOString());
  const extra = await finalsExtra(finals, now);
  const winners = finals.ties.map((t) => tieWinner(t, times, levelsFor(season, stage), fights, extra, finals.skipped ?? []));
  const after = nextFinals(finals, winners, now);
  if (!(await claim(season, { finals: after, status: after.stage === 'done' ? 'done' : 'finals' }))) return false;
  if (after.stage === 'done') await crownLeague(season, after);
  else await tellFinalists(season, after, false);
  return true;
}

// The players of a finals round are told to play it, and how.
async function tellFinalists(season: Season, finals: Finals, first: boolean) {
  const ends = new Date(finals.deadline).toUTCString().slice(0, 22);
  for (const t of finals.ties)
    for (const id of [t.a, t.b]) {
      if ((finals.skipped ?? []).includes(id)) continue;
      await addNotification(
        id,
        'info',
        finals.stage === 'final' ? '🏆 You’re in the Division 1 final!' : first ? `🏆 You’re in the season ${season.number} finals!` : '🏆 Your finals round has started',
        `Play your tie in Divisions before ${ends} UTC: the 2 race legs, your deepest Rift run, your tallest Crystal Stack, your Regnum Glory and Player Fights against your opponent all count, but only what you play during the finals. Don’t press Skip: it puts you out.`
      );
    }
}

// Pressing Skip: you're out of the finals, and your opponent goes through.
export async function skipFinals(season: Season, profileId: string, now = new Date()): Promise<'ok' | 'notIn' | 'busy'> {
  const finals = season.finals;
  if (season.status !== 'finals' || !finals || finals.stage === 'done') return 'notIn';
  const tie = finals.ties.find((t) => t.a === profileId || t.b === profileId);
  if (!tie || (finals.skipped ?? []).includes(profileId)) return 'notIn';
  const after: Finals = { ...finals, skipped: [...(finals.skipped ?? []), profileId] };
  if (!(await claim(season, { finals: after }))) return 'busy';
  const other = tie.a === profileId ? tie.b : tie.a;
  await addNotification(other, 'info', '🏆 Your finals opponent skipped', 'They pressed Skip, so you go through to the next round.');
  // every tie of the round has been skipped: no need to wait for the deadline
  const fresh = (await latestSeasons()).past.find((x) => x.id === season.id);
  if (fresh?.finals && fresh.finals.ties.every((t) => (fresh.finals!.skipped ?? []).some((id) => id === t.a || id === t.b))) await advanceFinals(fresh, now);
  return 'ok';
}

// Champions and runners-up of every finished finals, newest first.
export async function winnersHistory(): Promise<{ season: number; champion: string | null; runnerUp: string | null; semifinalists: string[] }[]> {
  const { data, error } = await getSupabase().from('league_seasons').select('number, finals').not('finals', 'is', null).order('number', { ascending: false }).limit(100);
  if (error) return [];
  return ((data ?? []) as { number: number; finals: Finals | null }[])
    .filter((x) => x.finals?.stage === 'done' && x.finals.champion)
    .map((x) => {
      const f = x.finals!;
      const top2 = [f.champion, f.runnerUp];
      return { season: x.number, champion: f.champion, runnerUp: f.runnerUp, semifinalists: [...new Set(f.semis.flatMap((t) => [t.a, t.b]))].filter((id) => !top2.includes(id)) };
    });
}

// Does whatever is due.
export async function tickLeague(now = new Date()): Promise<void> {
  const state = await latestSeasons();
  if (!state.ready) return;
  let { running } = state;
  for (const season of state.past) if (season.status === 'finals' && season.finals && new Date(season.finals.deadline) <= now) await advanceFinals(season, now);
  // less than a day left in a finals round: one reminder to everyone still in it
  for (const season of state.past) {
    const f = season.finals;
    if (season.status !== 'finals' || !f || f.stage === 'done' || f.reminded || new Date(f.deadline).getTime() - now.getTime() > 86400000 || new Date(f.deadline) <= now) continue;
    if (!(await claim(season, { finals: { ...f, reminded: true } }))) continue;
    for (const t of f.ties)
      for (const id of [t.a, t.b])
        if (!(f.skipped ?? []).includes(id)) await addNotification(id, 'info', '⏰ Less than a day left in your finals round', 'Open Divisions and play your tie now: only what you play before the round ends counts.');
  }
  // An old-style league (race or PvP) is closed, and divisions start from everyone's record.
  if (running && running.system !== 2) {
    if (await claim(running, { status: 'done' })) running = null;
    else return;
  }
  if (running && new Date(running.ends_at) <= now) {
    await endSeason(running, now);
    running = (await latestSeasons()).running;
  }
  if (!running) {
    const last = (await latestSeasons()).past[0];
    running = await startSeason((last?.number ?? 0) + 1, last ?? null, now);
    if (running) {
      await enrollEveryone(running, true, now.getTime());
      await pingEveryone(running);
    }
    return;
  }
  await enrollEveryone(running, false, now.getTime());
  if (!running.pinged) await pingEveryone(running);
}

async function keepBest(seasonId: number, stage: Stage, profileId: string, levelId: number, timeMs: number) {
  const supabase = getSupabase();
  const { data } = await supabase.from('league_times').select('time_ms').eq('season_id', seasonId).eq('stage', stage).eq('profile_id', profileId).eq('level_id', levelId).maybeSingle();
  if (data && (data as { time_ms: number }).time_ms <= timeMs) return;
  await supabase.from('league_times').upsert({ season_id: seasonId, stage, profile_id: profileId, level_id: levelId, time_ms: timeMs, set_at: new Date().toISOString() });
}

// Called for every verified run: if it's one of your division's tracks right now, it counts.
export async function recordLeagueTime(profileId: string, levelId: number, timeMs: number, now = new Date()): Promise<void> {
  if (!RACE_POOL.includes(levelId)) return;
  try {
    await tickLeague(now);
    const { ready, running, past } = await latestSeasons();
    if (!ready) return;
    if (running && levelsFor(running, 'season').includes(levelId)) {
      const { data } = await getSupabase().from('league_members').select('profile_id').eq('season_id', running.id).eq('profile_id', profileId).maybeSingle();
      if (data) await keepBest(running.id, 'season', profileId, levelId, timeMs);
    }
    for (const season of past) {
      const f = season.finals;
      if (season.status !== 'finals' || !f || f.stage === 'done') continue;
      if (f.ties.some((t) => t.a === profileId || t.b === profileId) && levelsFor(season, f.stage).includes(levelId)) await keepBest(season.id, f.stage, profileId, levelId, timeMs);
    }
  } catch {
    /* divisions not set up yet: the run itself is unaffected */
  }
}

// An admin removed a run: it stops counting in the divisions too.
export async function removeLeagueTimes(profileId: string, levelId: number): Promise<void> {
  try {
    await getSupabase().from('league_times').delete().eq('profile_id', profileId).eq('level_id', levelId);
  } catch {
    /* divisions not set up yet */
  }
}

export { LEAGUE_SIZE };
