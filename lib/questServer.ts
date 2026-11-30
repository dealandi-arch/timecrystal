import { getSupabase } from './supabase';
import { addNotification } from './notify';
import { PLAYER_RANKS, rankFromSolved } from './playerRank';
import { readSave, type KdvRow, type KdvSave } from './kdvServer';
import { KDV_PLAYER_BY_ID } from '../components/kdv/database';
import { STARTER_SLOTS } from '../components/kdv/league';
import { rarityOf } from '../components/rpg/gacha';
import { BOONS, type BoonId } from '../components/rift/rules';

// SERVER ONLY. The rank quests are riddles: players see the riddle (and, if they ask, a hint). What it really
// wants is only sent once it's solved. Every check uses what the server already knows to be true.

export interface RiftRecord {
  hero_id: string;
  floor: number;
  boons: string[];
}
export interface Facts {
  times: Map<number, number>; // your best verified time on each level
  rifts: RiftRecord[];
  arenaWins: Map<string, number>; // opponent → Player Fights you won against them
  kdv: KdvSave;
  votes: string[];
  inFinals: boolean; // reached a league finals tournament
  inFinal: boolean; // reached its final
  champion: boolean;
  worldBests: () => Promise<number>; // levels where you hold the World's Best (counts up to 3)
}

export interface Quest {
  id: string;
  riddle: string;
  hint: string;
  answer: string;
  solved: (f: Facts) => boolean | Promise<boolean>;
}

const CHILDREN = ['glitch', 'debug', 'error', 'hacker', 'gameover'];
const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
const CLASSIC = range(1, 11);
const DEPTHS = range(101, 4);
const PATHS = [1001, 1101, 1201, 1301, 1401].map((first) => range(first, 11));

const clearedAll = (f: Facts, levels: number[]) => levels.every((l) => f.times.has(l));
const eachWithin = (f: Facts, levels: number[], ms: number) => levels.every((l) => (f.times.get(l) ?? Infinity) <= ms);
const RARE = new Set<string>(BOONS.filter((b) => b.rare).map((b) => b.id));
// A run that cleared `floor` floors, judged on the boons it held while doing so (one fewer than the floor number).
const riftRun = (f: Facts, floor: number, test: (held: string[], run: RiftRecord) => boolean = () => true) => f.rifts.some((r) => r.floor >= floor && test(r.boons.slice(0, floor - 1), r));
const without = (...banned: BoonId[]) => (held: string[]) => !held.some((b) => (banned as string[]).includes(b));
const commonHero = (_: string[], r: RiftRecord) => rarityOf(r.hero_id) === 'common';
const starters = (f: Facts) => STARTER_SLOTS.map((s) => KDV_PLAYER_BY_ID.get(f.kdv.picks[s])).filter((p) => !!p);

export const QUESTS: Quest[] = [
  // → Beginner
  { id: '1a', riddle: 'Every journey has a first door. Go through it, and don’t dawdle.', hint: 'The very first level. A minute is plenty.', answer: 'Clear Level 1 in under 60 seconds.', solved: (f) => eachWithin(f, [1], 60000) },
  { id: '1b', riddle: 'One family, three steps. Let only them stand on your podium.', hint: 'The Mage has five children. Your vote has three places.', answer: 'Give all three places in your hero vote to children of the Mage.', solved: (f) => f.votes.length === 3 && f.votes.every((v) => CHILDREN.includes(v)) },
  // → Amateur
  { id: '2a', riddle: 'Where there is no ladder back up, come home from the third stair.', hint: 'A new place that tears the world open. Floors are stairs.', answer: 'Clear floor 3 of the Rift.', solved: (f) => riftRun(f, 3) },
  { id: '2b', riddle: 'Seven shirts, seven homes. No two may share a roof.', hint: 'Look at your starters in the Cup of Unity.', answer: 'Field 7 Cup starters from 7 different clubs.', solved: (f) => starters(f).length === 7 && new Set(starters(f).map((p) => p!.teamId)).size === 7 },
  // → Junior
  { id: '3a', riddle: 'The first door again. Now be gone before it notices you.', hint: 'Level 1. Every second counts.', answer: 'Clear Level 1 in under 20 seconds.', solved: (f) => eachWithin(f, [1], 20000) },
  { id: '3b', riddle: 'Go five deep as somebody anybody could be.', hint: 'The Rift, with a hero nobody ever had to unlock.', answer: 'Clear Rift floor 5 with a Common hero.', solved: (f) => riftRun(f, 5, commonHero) },
  // → Intermediate
  { id: '4a', riddle: 'The world is deeper than it looks. See all four of its depths.', hint: 'Not every map is flat.', answer: 'Clear all four 3D maps.', solved: (f) => clearedAll(f, DEPTHS) },
  { id: '4b', riddle: 'Win where no machine can take the blame for your rival.', hint: 'Another person, face to face, with abilities.', answer: 'Win a Player Fight (PvP) against another player.', solved: (f) => f.arenaWins.size > 0 },
  // → Pre-Elite
  { id: '5a', riddle: 'Refuse the strongest gift, and still go eight down.', hint: 'One boon makes you hit harder. Don’t touch it.', answer: 'Clear Rift floor 8 without taking Crystal Might.', solved: (f) => riftRun(f, 8, without('might')) },
  { id: '5b', riddle: 'Many roads leave the crossroads. Follow one until there is no road left.', hint: 'The paths each have eleven chapters.', answer: 'Clear all 11 levels of any one path.', solved: (f) => PATHS.some((p) => clearedAll(f, p)) },
  // → Elite
  { id: '6a', riddle: 'Ask for the same blessing until it has been given three times, then keep walking.', hint: 'Boons stack. Carry a triple past the seventh floor.', answer: 'Clear Rift floor 7 holding the same boon three times.', solved: (f) => riftRun(f, 7, (held) => held.some((b) => held.filter((x) => x === b).length >= 3)) },
  { id: '6b', riddle: 'Nothing is born great. Make something rise, and then rise again.', hint: 'Cards in the Cup can change, in stages.', answer: 'Evolve a Cup card twice (to Elite).', solved: (f) => Object.values(f.kdv.cards).some((c) => c.evo >= 2) },
  // → Post-Elite
  { id: '7a', riddle: 'Two legs make a duel. Take them both from the same rival.', hint: 'Player Fights. One opponent, two victories.', answer: 'Beat the same player in two Player Fights.', solved: (f) => [...f.arenaWins.values()].some((n) => n >= 2) },
  { id: '7b', riddle: 'Eleven doors, and not one may hold you for a minute and a half.', hint: 'All the classic levels, each of them quick.', answer: 'Clear every level from 1 to 11, each in 90 seconds or less.', solved: (f) => eachWithin(f, CLASSIC, 90000) },
  // → Pro
  { id: '8a', riddle: 'Ten floors with only plain gifts. Let nothing that glitters into your bag.', hint: 'Some boons are rare. Say no to every one.', answer: 'Clear Rift floor 10 without taking any rare boon.', solved: (f) => riftRun(f, 10, (held) => !held.some((b) => RARE.has(b))) },
  { id: '8b', riddle: 'Seven shirts, one roof. Blood is thicker than overall.', hint: 'The reverse of an earlier riddle. Not every club is expensive.', answer: 'Field 7 Cup starters who all come from the same club.', solved: (f) => starters(f).length === 7 && new Set(starters(f).map((p) => p!.teamId)).size === 1 },
  // → Legend
  { id: '9a', riddle: 'Heroes are made, not found. Prove it twelve times over.', hint: 'The Rift again, with the kind of hero everyone starts with.', answer: 'Clear Rift floor 12 with a Common hero.', solved: (f) => riftRun(f, 12, commonHero) },
  { id: '9b', riddle: 'Somewhere, be the one that everyone else is chasing.', hint: 'One level is enough. One time must beat the world.', answer: 'Hold the World’s Best on any level.', solved: async (f) => (await f.worldBests()) >= 1 },
  // → Post-Legend
  { id: '10a', riddle: 'Count the floors until they equal the fingers of three hands.', hint: 'Three hands, five fingers each.', answer: 'Clear Rift floor 15.', solved: (f) => riftRun(f, 15) },
  { id: '10b', riddle: 'Every road from the crossroads has an ending. Collect them all.', hint: 'One path was a quest. This is every path.', answer: 'Clear all 55 path levels.', solved: (f) => PATHS.every((p) => clearedAll(f, p)) },
  // → Minor God
  { id: '11a', riddle: 'Take a nobody, 80 or less, and make the whole Cup remember their name.', hint: 'A weak card can still reach the last evolution.', answer: 'Evolve a card with a starting overall of 80 or less to Unity Legend.', solved: (f) => Object.entries(f.kdv.cards).some(([id, c]) => c.evo >= 3 && (KDV_PLAYER_BY_ID.get(id)?.ovr ?? 999) <= 80) },
  { id: '11b', riddle: 'Neither faster nor stronger, yet twelve floors down.', hint: 'Two boons are off the table.', answer: 'Clear Rift floor 12 without Quick Feet or Crystal Might.', solved: (f) => riftRun(f, 12, without('swift', 'might')) },
  // → Mid God
  { id: '12a', riddle: 'When the season dies, be among the four still standing.', hint: 'League 1 has something waiting at the end.', answer: 'Reach the league finals tournament.', solved: (f) => f.inFinals },
  { id: '12b', riddle: 'Go as deep as a grown-up is old.', hint: 'In many places you grow up at this age.', answer: 'Clear Rift floor 18.', solved: (f) => riftRun(f, 18) },
  // → God
  { id: '13a', riddle: 'All eleven doors, inside six minutes of your best.', hint: 'Add up your best times on the classic levels.', answer: 'Have your best times on Levels 1 to 11 add up to 6 minutes or less.', solved: (f) => clearedAll(f, CLASSIC) && CLASSIC.reduce((n, l) => n + f.times.get(l)!, 0) <= 360000 },
  { id: '13b', riddle: 'One crown is luck. Wear three at once.', hint: 'You have chased the world once. Now lead it in three places.', answer: 'Hold the World’s Best on three levels at the same time.', solved: async (f) => (await f.worldBests()) >= 3 },
  // → Super God
  { id: '14a', riddle: 'Twenty floors down, as somebody anybody could be.', hint: 'You have done this twice before, never this far.', answer: 'Clear Rift floor 20 with a Common hero.', solved: (f) => riftRun(f, 20, commonHero) },
  { id: '14b', riddle: 'Four stood. Be one of the two who are left.', hint: 'Survive the league’s semi-final.', answer: 'Reach the league final.', solved: (f) => f.inFinal },
  // → Universive God
  { id: '15a', riddle: 'There is one crown that only one player can take each season.', hint: 'Not a level, not a card.', answer: 'Win the league finals tournament.', solved: (f) => f.champion },
  { id: '15b', riddle: 'Go where the numbers say nobody returns from: five times five.', hint: 'How deep does the Rift go?', answer: 'Clear Rift floor 25.', solved: (f) => riftRun(f, 25) },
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
  const [runs, rifts, wins, profile, finals] = await Promise.all([
    rowsOf<{ level_id: number; time_ms: number }>(() => supabase.from('best_runs').select('level_id, time_ms').eq('profile_id', profileId)),
    rowsOf<RiftRecord>(() => supabase.from('rift_runs').select('hero_id, floor, boons').eq('profile_id', profileId).gt('floor', 2).order('floor', { ascending: false }).limit(500)),
    rowsOf<{ a_id: string; b_id: string | null }>(() => supabase.from('pvp_matches').select('a_id, b_id').eq('kind', 'arena').eq('status', 'done').eq('winner_id', profileId).limit(1000)),
    rowsOf<{ kdv: unknown; hero_votes: string[] | null }>(() => supabase.from('profiles').select('kdv, hero_votes').eq('id', profileId)),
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
    kdv: readSave({ kdv: profile[0]?.kdv } as KdvRow),
    votes: profile[0]?.hero_votes ?? [],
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
  const solved = [...before, ...newlySolved];
  let saved = !stored.error;
  if (saved && newlySolved.length) {
    const { error } = await supabase.from('profiles').update({ quests: solved }).eq('id', profileId);
    saved = !error;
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
