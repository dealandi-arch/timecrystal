import { getSupabase } from './supabase';
import { addNotification } from './notify';
import { LEVELS } from '../components/rpg/levels';
import {
  CHAMPION_SHARDS,
  type Fight,
  type Finals,
  type Mode,
  RUNNER_UP_SHARDS,
  SEASON_DAYS,
  type Stage,
  type Standing,
  type Times,
  legLevels,
  modeOf,
  nextFinals,
  pvpStandings,
  raceStandings,
  rollover,
  startFinals,
  tieWinner,
} from '../components/league/rules';

// Runs the main game's leagues. There's no timer on the server: when anyone looks after a season or a finals
// round has run out of time, it's wrapped up then. Only results from inside the time window ever count.

export const RACE_POOL = LEVELS.map((l) => l.id).filter((id) => id > 1);

export interface Season {
  id: number;
  number: number;
  status: 'running' | 'finals' | 'done';
  starts_at: string;
  ends_at: string;
  modes: Record<string, Mode> | null;
  finals: Finals | null;
  rev: number;
}
export interface Member {
  season_id: number;
  profile_id: string;
  tier: number;
  joined_at: string;
}
const SEASON_COLUMNS = 'id, number, status, starts_at, ends_at, modes, finals, rev';

export const levelsFor = (season: Season, stage: Stage) => legLevels(season.number, stage, RACE_POOL);

export async function latestSeasons(): Promise<{ ready: boolean; running: Season | null; past: Season[] }> {
  const { data, error } = await getSupabase().from('league_seasons').select(SEASON_COLUMNS).order('number', { ascending: false }).limit(3);
  if (error) return { ready: false, running: null, past: [] };
  const list = (data ?? []) as unknown as Season[];
  return { ready: true, running: list.find((s) => s.status === 'running') ?? null, past: list.filter((s) => s.status !== 'running') };
}

export async function membersOf(seasonId: number): Promise<Member[]> {
  const { data } = await getSupabase().from('league_members').select('season_id, profile_id, tier, joined_at').eq('season_id', seasonId);
  return ((data ?? []) as Member[]).sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.profile_id.localeCompare(b.profile_id));
}

export async function timesOf(seasonId: number, stage: Stage): Promise<Times> {
  const { data } = await getSupabase().from('league_times').select('profile_id, level_id, time_ms').eq('season_id', seasonId).eq('stage', stage).limit(5000);
  const out: Times = {};
  for (const r of (data ?? []) as { profile_id: string; level_id: number; time_ms: number }[]) (out[r.profile_id] ??= {})[r.level_id] = r.time_ms;
  return out;
}

// Finished Player Fights between these players inside a time window.
export async function fightsBetween(players: string[], from: string, to: string): Promise<Fight[]> {
  if (players.length < 2) return [];
  const { data } = await getSupabase()
    .from('pvp_matches')
    .select('a_id, b_id, winner_id, finished_at')
    .eq('kind', 'arena')
    .eq('status', 'done')
    .in('a_id', players)
    .in('b_id', players)
    .gte('finished_at', from)
    .lte('finished_at', to)
    .limit(5000);
  return ((data ?? []) as { a_id: string; b_id: string; winner_id: string | null; finished_at: string }[])
    .filter((m) => !!m.winner_id)
    .map((m) => ({ a: m.a_id, b: m.b_id, winner: m.winner_id!, at: m.finished_at }));
}

// The tables of one season, League 1 first.
export async function tablesOf(season: Season, members: Member[]): Promise<{ tier: number; mode: Mode; rows: Standing[] }[]> {
  const tiers = [...new Set(members.map((m) => m.tier))].sort((a, b) => a - b);
  const times = await timesOf(season.id, 'season');
  const out: { tier: number; mode: Mode; rows: Standing[] }[] = [];
  for (const tier of tiers) {
    const ids = members.filter((m) => m.tier === tier).map((m) => m.profile_id);
    const mode = modeOf(season.modes, tier);
    out.push({ tier, mode, rows: mode === 'race' ? raceStandings(ids, times, levelsFor(season, 'season')) : pvpStandings(ids, await fightsBetween(ids, season.starts_at, season.ends_at)) });
  }
  return out;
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
    [finals.champion, CHAMPION_SHARDS, `👑 You’re the champion of league season ${season.number}!`],
    [finals.runnerUp, RUNNER_UP_SHARDS, `🥈 Runner-up in league season ${season.number}`],
  ] as const) {
    if (!id) continue;
    await giveShards(id, shards);
    await addNotification(id, 'info', title, `You won 💎 ${shards}.`);
  }
}

// Ends a running season: finals for League 1, promotions and relegations, and the next season.
export async function endSeason(season: Season, now = new Date()): Promise<boolean> {
  if (season.status !== 'running') return false;
  const members = await membersOf(season.id);
  const ends = new Date(Math.min(now.getTime(), new Date(season.ends_at).getTime())).toISOString();
  const closed = { ...season, ends_at: ends };
  const tables = await tablesOf(closed, members);
  const finals = startFinals(tables[0]?.rows ?? [], tables[0]?.mode ?? 'race', now);
  // Only the request that closes the season goes on to open the next one.
  if (!(await claim(season, { status: finals.stage === 'done' ? 'done' : 'finals', finals, ends_at: ends }))) return false;
  if (finals.stage === 'done') await crownLeague(season, finals);
  const next = rollover(tables.map((t) => t.rows));
  if (!next.length) return true;
  const supabase = getSupabase();
  const { data: created, error } = await supabase
    .from('league_seasons')
    .insert({ number: season.number + 1, status: 'running', starts_at: now.toISOString(), ends_at: new Date(now.getTime() + SEASON_DAYS * 86400000).toISOString(), modes: season.modes ?? {}, finals: null, rev: 0 })
    .select('id')
    .single();
  if (error || !created) return false;
  const seasonId = (created as { id: number }).id;
  const was = new Map(members.map((m) => [m.profile_id, m]));
  for (const [i, ids] of next.entries()) {
    const tier = i + 1;
    for (const id of ids) {
      const before = was.get(id)!;
      await supabase.from('league_members').insert({ season_id: seasonId, profile_id: id, tier, joined_at: before.joined_at });
      const moved = tier < before.tier ? `⬆️ You’ve been promoted to League ${tier}!` : tier > before.tier ? `⬇️ You’ve been relegated to League ${tier}` : `🏅 League season ${season.number + 1} has started`;
      const finalist = finals.ties.some((t) => t.a === id || t.b === id);
      await addNotification(id, 'info', moved, `Season ${season.number + 1} is on. Open Leagues to see your table.${finalist ? ' You’re also in last season’s finals: you have 3 days for your first tie.' : ''}`);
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
  const fights = finals.mode === 'pvp' ? await fightsBetween(players, finals.startedAt, new Date(Math.min(now.getTime(), new Date(finals.deadline).getTime())).toISOString()) : [];
  const winners = finals.ties.map((t) => tieWinner(t, finals.mode, times, levelsFor(season, stage), fights));
  const after = nextFinals(finals, winners, now);
  if (!(await claim(season, { finals: after, status: after.stage === 'done' ? 'done' : 'finals' }))) return false;
  if (after.stage === 'done') await crownLeague(season, after);
  else for (const id of winners) await addNotification(id, 'info', '🏆 You’re in the league final!', 'Open Leagues. You have 3 days for your two legs.');
  return true;
}

// Does whatever is due.
export async function tickLeague(now = new Date()): Promise<void> {
  const { ready, running, past } = await latestSeasons();
  if (!ready) return;
  for (const season of past) if (season.status === 'finals' && season.finals && new Date(season.finals.deadline) <= now) await advanceFinals(season, now);
  if (running && new Date(running.ends_at) <= now) await endSeason(running, now);
}

async function keepBest(seasonId: number, stage: Stage, profileId: string, levelId: number, timeMs: number) {
  const supabase = getSupabase();
  const { data } = await supabase.from('league_times').select('time_ms').eq('season_id', seasonId).eq('stage', stage).eq('profile_id', profileId).eq('level_id', levelId).maybeSingle();
  if (data && (data as { time_ms: number }).time_ms <= timeMs) return;
  await supabase.from('league_times').upsert({ season_id: seasonId, stage, profile_id: profileId, level_id: levelId, time_ms: timeMs, set_at: new Date().toISOString() });
}

// Called for every verified run: if it's one of your league tracks right now, it counts.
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
      if (season.status !== 'finals' || !f || f.stage === 'done' || f.mode !== 'race') continue;
      if (f.ties.some((t) => t.a === profileId || t.b === profileId) && levelsFor(season, f.stage).includes(levelId)) await keepBest(season.id, f.stage, profileId, levelId, timeMs);
    }
  } catch {
    /* leagues not set up yet: the run itself is unaffected */
  }
}

// An admin removed a run: it stops counting in the leagues too.
export async function removeLeagueTimes(profileId: string, levelId: number): Promise<void> {
  try {
    await getSupabase().from('league_times').delete().eq('profile_id', profileId).eq('level_id', levelId);
  } catch {
    /* leagues not set up yet */
  }
}
