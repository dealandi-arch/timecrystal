// The rules of the main game's leagues (this is not the Cup of Unity). Nothing here touches the database.
//
// There is one pyramid: League 1 at the top. A league holds up to 20 players; when the lowest one is full, a new
// league opens below it. A season lasts 14 days. Each league is a Race league or a PvP league.

export const LEAGUE_SIZE = 20;
export const SEASON_DAYS = 14;
export const FINALS_ROUND_DAYS = 3;
export const MOVES = 3; // up to 3 go up and 3 go down
export const FINALISTS = 4;
export const WIN_POINTS = 3;
export const DRAW_POINTS = 1;
export const CHAMPION_SHARDS = 100;
export const RUNNER_UP_SHARDS = 50;

export type Mode = 'race' | 'pvp';
export const MODE_NAMES: Record<Mode, string> = { race: '🏁 Race league', pvp: '⚔️ PvP league' };
// Unless the organiser changes it: League 1 races, League 2 fights, League 3 races, and so on.
export const defaultMode = (tier: number): Mode => (tier % 2 === 1 ? 'race' : 'pvp');
export const modeOf = (modes: Record<string, Mode> | null | undefined, tier: number): Mode => modes?.[String(tier)] ?? defaultMode(tier);

export type Stage = 'season' | 'semi' | 'final';

// The two race tracks (levels) for a season or a finals round: the same for everyone, different each time.
export function legLevels(seasonNumber: number, stage: Stage, pool: number[]): [number, number] {
  const shift = stage === 'season' ? 0 : stage === 'semi' ? 4 : 7;
  const first = ((seasonNumber - 1) * 3 + shift) % pool.length;
  const second = (first + 1 + (seasonNumber % (pool.length - 1))) % pool.length;
  return [pool[first], pool[second === first ? (first + 1) % pool.length : second]];
}

export interface Standing {
  id: string;
  p: number; // legs decided
  w: number;
  d: number;
  l: number;
  pts: number;
  times: (number | null)[]; // race: best time on each leg
  active: boolean; // did anything at all this season
}

const empty = (id: string): Standing => ({ id, p: 0, w: 0, d: 0, l: 0, pts: 0, times: [null, null], active: false });

function score(a: Standing, b: Standing, winner: 'a' | 'b' | 'draw') {
  a.p++;
  b.p++;
  if (winner === 'draw') {
    a.d++;
    b.d++;
    a.pts += DRAW_POINTS;
    b.pts += DRAW_POINTS;
    return;
  }
  const [up, down] = winner === 'a' ? [a, b] : [b, a];
  up.w++;
  up.pts += WIN_POINTS;
  down.l++;
}

// Who wins one race leg: the faster time. A time beats no time. If neither raced, there's no result.
export function legWinner(a: number | null, b: number | null): 'a' | 'b' | 'draw' | null {
  if (a === null && b === null) return null;
  if (a === null) return 'b';
  if (b === null) return 'a';
  return a < b ? 'a' : b < a ? 'b' : 'draw';
}

export type Times = Record<string, Record<number, number>>; // player → level → best time (ms)

const total = (s: Standing) => s.times.reduce<number>((n, t) => n + (t ?? 0), 0);
const raced = (s: Standing) => s.times.filter((t) => t !== null).length;

// Two legs: every player is compared with every other on each of the two tracks.
// `members` is in joining order, which settles anything still level.
export function raceStandings(members: string[], times: Times, levels: [number, number]): Standing[] {
  const rows = members.map((id) => {
    const mine = levels.map((l) => times[id]?.[l] ?? null);
    return { ...empty(id), times: mine, active: mine.some((t) => t !== null) };
  });
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      for (let leg = 0; leg < levels.length; leg++) {
        const winner = legWinner(rows[i].times[leg], rows[j].times[leg]);
        if (winner) score(rows[i], rows[j], winner);
      }
    }
  }
  const order = new Map(members.map((id, i) => [id, i]));
  return rows.sort((a, b) => b.pts - a.pts || b.w - a.w || raced(b) - raced(a) || total(a) - total(b) || order.get(a.id)! - order.get(b.id)!);
}

export interface Fight {
  a: string;
  b: string;
  winner: string;
  at: string; // when it finished
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// The first two fights each pair finishes in the window are their two legs. Later ones don't count.
export function countingFights(members: string[], fights: Fight[]): Fight[] {
  const mine = new Set(members);
  const used = new Map<string, number>();
  return [...fights]
    .sort((a, b) => a.at.localeCompare(b.at))
    .filter((f) => {
      if (!mine.has(f.a) || !mine.has(f.b) || f.a === f.b) return false;
      const key = pairKey(f.a, f.b);
      const n = used.get(key) ?? 0;
      used.set(key, n + 1);
      return n < 2;
    });
}

export function pvpStandings(members: string[], fights: Fight[]): Standing[] {
  const rows = new Map(members.map((id) => [id, empty(id)]));
  for (const f of countingFights(members, fights)) {
    const a = rows.get(f.a)!;
    const b = rows.get(f.b)!;
    a.active = b.active = true;
    score(a, b, f.winner === f.a ? 'a' : 'b');
  }
  const order = new Map(members.map((id, i) => [id, i]));
  return [...rows.values()].sort((a, b) => b.pts - a.pts || b.w - a.w || a.l - b.l || order.get(a.id)! - order.get(b.id)!);
}

// How many swap places between a league and the one below it.
function swaps(upper: Standing[], lower: Standing[], lowerIsBottom: boolean): number {
  const active = lower.filter((r) => r.active).length; // you have to have played to go up
  return Math.max(0, Math.min(MOVES, Math.floor(upper.length / 2), active, lowerIsBottom ? lower.length : Math.floor(lower.length / 2)));
}

export type Zone = 'finals' | 'up' | 'down' | null;

// What your position would mean if the season ended now. (In a full league: 1-4 finals, 18-20 down; below, 1-3 up.)
export function zoneOf(position: number, size: number, tier: number, tiers: number): Zone {
  const moving = Math.min(MOVES, Math.floor(size / 2));
  if (tier < tiers && position > size - moving) return 'down';
  if (tier === 1) return position <= FINALISTS ? 'finals' : null;
  return position <= MOVES ? 'up' : null;
}

// Next season's leagues, from this season's final tables (each in finishing order, League 1 first).
export function rollover(tables: Standing[][]): string[][] {
  const count = tables.length;
  const moved = tables.slice(1).map((lower, i) => swaps(tables[i], lower, i + 2 === count));
  const next = tables.map((table, i) => {
    const up = i > 0 ? moved[i - 1] : 0;
    const down = i < count - 1 ? moved[i] : 0;
    const goingUp = new Set(table.filter((r) => r.active).slice(0, up).map((r) => r.id));
    const rest = table.filter((r) => !goingUp.has(r.id)).map((r) => r.id);
    return { goingUp: [...goingUp], stay: rest.slice(0, rest.length - down), goingDown: rest.slice(rest.length - down) };
  });
  const leagues = next.map((t, i) => [...(i > 0 ? next[i - 1].goingDown : []), ...t.stay, ...(i < count - 1 ? next[i + 1].goingUp : [])]);
  // If people left, fill the gaps from below, and close any league that emptied.
  for (let i = 0; i < leagues.length; i++) {
    while (leagues[i].length < LEAGUE_SIZE) {
      const source = leagues.slice(i + 1).find((l) => l.length);
      if (!source) break;
      leagues[i].push(source.shift()!);
    }
  }
  return leagues.filter((l) => l.length);
}

// Where a new player goes: the lowest league if it has room, otherwise a new one below it.
export function tierToJoin(sizes: Record<number, number>): number {
  const lowest = Math.max(0, ...Object.keys(sizes).map(Number).filter((t) => sizes[t] > 0));
  if (!lowest) return 1;
  return sizes[lowest] < LEAGUE_SIZE ? lowest : lowest + 1;
}

// ----- the finals tournament: 1 v 4 and 2 v 3, then the final, each over two legs -----
export interface Tie {
  a: string; // the higher league finisher
  b: string;
  winner: string | null;
}
export interface Finals {
  mode: Mode;
  stage: 'semi' | 'final' | 'done';
  startedAt: string;
  deadline: string;
  ties: Tie[]; // the round being played
  semis: Tie[]; // once decided
  champion: string | null;
  runnerUp: string | null;
}

const roundEnd = (from: Date) => new Date(from.getTime() + FINALS_ROUND_DAYS * 86400000).toISOString();

export function startFinals(table: Standing[], mode: Mode, now: Date): Finals {
  const top = table.filter((r) => r.active).slice(0, FINALISTS).map((r) => r.id);
  const base = { mode, startedAt: now.toISOString(), deadline: roundEnd(now), semis: [], champion: null, runnerUp: null };
  if (top.length < 2) return { ...base, stage: 'done', ties: [], champion: top[0] ?? null };
  if (top.length < 4) return { ...base, stage: 'final', ties: [{ a: top[0], b: top[1], winner: null }] };
  return {
    ...base,
    stage: 'semi',
    ties: [
      { a: top[0], b: top[3], winner: null },
      { a: top[1], b: top[2], winner: null },
    ],
  };
}

// Two legs decide a tie. Level? Race: the faster total, if both raced both. Still level: the higher league finisher.
export function tieWinner(tie: Tie, mode: Mode, times: Times, levels: [number, number], fights: Fight[]): string {
  let a = 0;
  let b = 0;
  if (mode === 'race') {
    const mine = levels.map((l) => times[tie.a]?.[l] ?? null);
    const theirs = levels.map((l) => times[tie.b]?.[l] ?? null);
    levels.forEach((_, leg) => {
      const w = legWinner(mine[leg], theirs[leg]);
      if (w === 'a') a++;
      if (w === 'b') b++;
    });
    if (a === b && mine.every((t) => t !== null) && theirs.every((t) => t !== null)) {
      const gap = mine[0]! + mine[1]! - (theirs[0]! + theirs[1]!);
      if (gap) return gap < 0 ? tie.a : tie.b;
    }
  } else {
    for (const f of countingFights([tie.a, tie.b], fights)) {
      if (f.winner === tie.a) a++;
      else b++;
    }
  }
  return b > a ? tie.b : tie.a;
}

// Called when the round's time is up, with the winners filled in.
export function nextFinals(finals: Finals, winners: string[], now: Date): Finals {
  const ties = finals.ties.map((t, i) => ({ ...t, winner: winners[i] }));
  if (finals.stage === 'semi') {
    return { ...finals, stage: 'final', semis: ties, ties: [{ a: winners[0], b: winners[1], winner: null }], startedAt: now.toISOString(), deadline: roundEnd(now) };
  }
  const last = ties[0];
  return { ...finals, stage: 'done', ties, champion: last.winner, runnerUp: last.winner === last.a ? last.b : last.a };
}
