import { getSupabase } from './supabase';
import { addNotification } from './notify';
import { PLAYER_RANKS, rankFromSolved } from './playerRank';
import { rarityOf } from '../components/rpg/gacha';
import { BOONS, type BoonId } from '../components/rift/rules';

// SERVER ONLY. The rank quests are skill challenges. Every check uses what the server already knows to be true.

export interface RiftRecord {
  hero_id: string;
  floor: number;
  boons: string[];
}
export interface Facts {
  times: Map<number, number>; // your best verified time on each level
  rifts: RiftRecord[];
  arenaWins: Map<string, number>; // opponent → Player Fights you won against them
  inFinals: boolean; // reached a league finals tournament
  inFinal: boolean; // reached its final
  champion: boolean;
  worldBests: () => Promise<number>; // levels where you hold the World's Best (counts up to 3)
}

export interface Quest {
  id: string;
  task: string;
  solved: (f: Facts) => boolean | Promise<boolean>;
}

const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
const CLASSIC = range(1, 11);
const DEPTHS = range(101, 4);
const PATHS = [1001, 1101, 1201, 1301, 1401].map((first) => range(first, 11));

const clearedAll = (f: Facts, levels: number[]) => levels.every((l) => f.times.has(l));
const eachWithin = (f: Facts, levels: number[], seconds: number) => levels.every((l) => (f.times.get(l) ?? Infinity) <= seconds * 1000);
const totalWithin = (f: Facts, levels: number[], seconds: number) => clearedAll(f, levels) && levels.reduce((n, l) => n + f.times.get(l)!, 0) <= seconds * 1000;
const pathsDone = (f: Facts) => PATHS.filter((p) => clearedAll(f, p)).length;
const fightsWon = (f: Facts) => [...f.arenaWins.values()].reduce((a, b) => a + b, 0);
const RARE = new Set<string>(BOONS.filter((b) => b.rare).map((b) => b.id));

// Rift challenges only count with a Common hero, so they test the player and not the hero.
// A run that cleared `floor` floors is judged on the boons it held while doing so (one fewer than the floor number).
const rift = (f: Facts, floor: number, test: (held: string[]) => boolean = () => true) => f.rifts.some((r) => r.floor >= floor && rarityOf(r.hero_id) === 'common' && test(r.boons.slice(0, floor - 1)));
const without = (...banned: BoonId[]) => (held: string[]) => !held.some((b) => (banned as string[]).includes(b));
const noRare = (held: string[]) => !held.some((b) => RARE.has(b));

export const QUESTS: Quest[] = [
  // → Beginner
  { id: 's1a', task: 'Clear Level 1 in 45 seconds or less.', solved: (f) => eachWithin(f, [1], 45) },
  { id: 's1b', task: 'Clear Level 2 in 60 seconds or less.', solved: (f) => eachWithin(f, [2], 60) },
  // → Amateur
  { id: 's2a', task: 'Clear Rift floor 5 with a Common hero.', solved: (f) => rift(f, 5) },
  { id: 's2b', task: 'Clear Levels 1 to 5, each in 60 seconds or less.', solved: (f) => eachWithin(f, range(1, 5), 60) },
  // → Junior
  { id: 's3a', task: 'Clear Level 1 in 20 seconds or less.', solved: (f) => eachWithin(f, [1], 20) },
  { id: 's3b', task: 'Clear Rift floor 8 with a Common hero.', solved: (f) => rift(f, 8) },
  // → Intermediate
  { id: 's4a', task: 'Clear all four 3D maps.', solved: (f) => clearedAll(f, DEPTHS) },
  { id: 's4b', task: 'Win a Player Fight against another player.', solved: (f) => fightsWon(f) >= 1 },
  // → Pre-Elite
  { id: 's5a', task: 'Clear Rift floor 10 with a Common hero, without taking Crystal Might.', solved: (f) => rift(f, 10, without('might')) },
  { id: 's5b', task: 'Clear all 11 levels of any one path.', solved: (f) => pathsDone(f) >= 1 },
  // → Elite
  { id: 's6a', task: 'Clear every level from 1 to 11, each in 75 seconds or less.', solved: (f) => eachWithin(f, CLASSIC, 75) },
  { id: 's6b', task: 'Win 5 Player Fights.', solved: (f) => fightsWon(f) >= 5 },
  // → Post-Elite
  { id: 's7a', task: 'Clear Rift floor 12 with a Common hero.', solved: (f) => rift(f, 12) },
  { id: 's7b', task: 'Get your best times on Levels 1 to 11 to add up to 8 minutes or less.', solved: (f) => totalWithin(f, CLASSIC, 480) },
  // → Pro
  { id: 's8a', task: 'Clear Rift floor 12 with a Common hero, without taking any rare boon.', solved: (f) => rift(f, 12, noRare) },
  { id: 's8b', task: 'Clear every level of two different paths.', solved: (f) => pathsDone(f) >= 2 },
  // → Legend
  { id: 's9a', task: 'Hold the World’s Best on any level.', solved: async (f) => (await f.worldBests()) >= 1 },
  { id: 's9b', task: 'Win 15 Player Fights, against at least 3 different players.', solved: (f) => fightsWon(f) >= 15 && f.arenaWins.size >= 3 },
  // → Post-Legend
  { id: 's10a', task: 'Clear Rift floor 18 with a Common hero.', solved: (f) => rift(f, 18) },
  { id: 's10b', task: 'Clear all 55 path levels.', solved: (f) => pathsDone(f) >= 5 },
  // → Minor God
  { id: 's11a', task: 'Clear Rift floor 20 with a Common hero, without Quick Feet or Crystal Might.', solved: (f) => rift(f, 20, without('swift', 'might')) },
  { id: 's11b', task: 'Get your best times on Levels 1 to 11 to add up to 6 minutes or less.', solved: (f) => totalWithin(f, CLASSIC, 360) },
  // → Mid God
  { id: 's12a', task: 'Reach the Division 1 finals.', solved: (f) => f.inFinals },
  { id: 's12b', task: 'Clear Rift floor 23 with a Common hero.', solved: (f) => rift(f, 23) },
  // → God
  { id: 's13a', task: 'Hold the World’s Best on three levels at the same time.', solved: async (f) => (await f.worldBests()) >= 3 },
  { id: 's13b', task: 'Clear every level from 1 to 11, each in 30 seconds or less.', solved: (f) => eachWithin(f, CLASSIC, 30) },
  // → Super God
  { id: 's14a', task: 'Clear Rift floor 30 with a Common hero.', solved: (f) => rift(f, 30) },
  { id: 's14b', task: 'Reach the league final.', solved: (f) => f.inFinal },
  // → Universive God
  { id: 's15a', task: 'Win the league finals.', solved: (f) => f.champion },
  { id: 's15b', task: 'Clear Rift floor 35 with a Common hero.', solved: (f) => rift(f, 35) },
];

// Reads one kind of fact. A part of the game that isn't set up yet just counts as nothing.
async function rowsOf<T>(read: () => PromiseLike<{ data: unknown }>): Promise<T[]> {
  try {
    return ((await read()).data ?? []) as T[];
  } catch {
    return [];
  }
}

export async function gatherFacts(profileId: string): Promise<Facts> {
  const supabase = getSupabase();
  const [runs, rifts, wins, finals] = await Promise.all([
    rowsOf<{ level_id: number; time_ms: number }>(() => supabase.from('best_runs').select('level_id, time_ms').eq('profile_id', profileId)),
    rowsOf<RiftRecord>(() => supabase.from('rift_runs').select('hero_id, floor, boons').eq('profile_id', profileId).gt('floor', 2).order('floor', { ascending: false }).limit(500)),
    rowsOf<{ a_id: string; b_id: string | null }>(() => supabase.from('pvp_matches').select('a_id, b_id').eq('kind', 'arena').eq('status', 'done').eq('winner_id', profileId).limit(1000)),
    rowsOf<{ finals: { ties: { a: string; b: string }[]; semis: { a: string; b: string }[]; stage: string; champion: string | null } | null }>(() => supabase.from('league_seasons').select('finals').in('status', ['finals', 'done']).order('number', { ascending: false }).limit(200)),
  ]);
  const times = new Map(runs.map((r) => [r.level_id, r.time_ms]));
  const arenaWins = new Map<string, number>();
  for (const m of wins) {
    const opponent = m.a_id === profileId ? m.b_id : m.a_id;
    if (opponent && opponent !== profileId) arenaWins.set(opponent, (arenaWins.get(opponent) ?? 0) + 1);
  }
  const mine = (t: { a: string; b: string }) => t.a === profileId || t.b === profileId;
  const played = finals.map((s) => s.finals).filter((f) => !!f);
  let bests: Promise<number> | null = null;
  return {
    times,
    rifts: rifts.map((r) => ({ ...r, boons: r.boons ?? [] })),
    arenaWins,
    inFinals: played.some((f) => [...f!.ties, ...(f!.semis ?? [])].some(mine)),
    // The final is the round with a single tie (the one being played, or the one that decided it).
    inFinal: played.some((f) => f!.stage !== 'semi' && f!.ties.length === 1 && mine(f!.ties[0])),
    champion: played.some((f) => f!.champion === profileId),
    worldBests: () =>
      (bests ??= (async () => {
        let held = 0;
        for (const [levelId, time] of times) {
          const top = await rowsOf<{ time_ms: number }>(() => supabase.from('best_runs').select('time_ms').eq('level_id', levelId).order('time_ms', { ascending: true }).limit(1));
          if (top[0] && time <= top[0].time_ms) held++;
          if (held >= 3) break;
        }
        return held;
      })()),
  };
}

export interface QuestState {
  solved: string[];
  rank: number;
  newlySolved: string[];
  saved: boolean; // false until the database has the quests column
}

// Add solved quests to a player's list. This only ever ADDS: it never writes back an older list, so two checks at
// the same moment (say, finishing a Rift floor while a page checks your quests) can't wipe out quests already won.
// With the add_quests database function it's done in one step; without it, merge with the newest list and make sure
// it stuck.
export async function addSolved(profileId: string, ids: string[]): Promise<{ ok: boolean; quests: string[] }> {
  const supabase = getSupabase();
  const unique = [...new Set(ids)];
  if (typeof (supabase as { rpc?: unknown }).rpc === 'function') {
    const { data, error } = await supabase.rpc('add_quests', { pid: profileId, ids: unique });
    if (!error && Array.isArray(data)) return { ok: true, quests: data as string[] };
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: now, error } = await supabase.from('profiles').select('quests').eq('id', profileId).maybeSingle();
    if (error) return { ok: false, quests: unique };
    const latest = ((now as { quests?: string[] } | null)?.quests ?? []) as string[];
    const merged = [...new Set([...latest, ...unique])];
    if (merged.length !== latest.length) await supabase.from('profiles').update({ quests: merged }).eq('id', profileId);
    const { data: back } = await supabase.from('profiles').select('quests').eq('id', profileId).maybeSingle();
    const stored = ((back as { quests?: string[] } | null)?.quests ?? []) as string[];
    if (merged.every((id) => stored.includes(id))) return { ok: true, quests: stored };
  }
  return { ok: false, quests: unique };
}

// Checks every unsolved quest. A solved quest stays solved, even if you later change your squad or your vote.
export async function checkQuests(profileId: string): Promise<QuestState> {
  const supabase = getSupabase();
  const stored = await supabase.from('profiles').select('quests').eq('id', profileId).maybeSingle();
  const before: string[] = (stored.data as { quests?: string[] } | null)?.quests ?? [];
  const facts = await gatherFacts(profileId);
  const newlySolved: string[] = [];
  for (const quest of QUESTS) {
    if (!before.includes(quest.id) && (await quest.solved(facts))) newlySolved.push(quest.id);
  }
  let solved = [...before, ...newlySolved];
  let saved = !stored.error;
  if (saved && newlySolved.length) {
    const result = await addSolved(profileId, newlySolved);
    saved = result.ok;
    if (result.ok) solved = [...new Set([...result.quests, ...solved])];
    const rank = rankFromSolved(solved);
    if (saved && rank > rankFromSolved(before)) await addNotification(profileId, 'info', `${PLAYER_RANKS[rank].icon} You’re now ${PLAYER_RANKS[rank].name}!`, 'Open Quests to see your next riddles.');
  }
  return { solved, rank: rankFromSolved(solved), newlySolved, saved };
}

// The saved rank of several players at once (for lists and tables). Nothing is checked here.
export async function ranksOf(ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await rowsOf<{ id: string; quests: string[] | null }>(() => getSupabase().from('profiles').select('id, quests').in('id', ids));
  return new Map(rows.map((r) => [r.id, rankFromSolved(r.quests)]));
}
