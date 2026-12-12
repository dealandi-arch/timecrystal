import { regnumPoints } from '../regnum/rules';
// The rules of the main game's divisions (this is not the Cup of Unity). Nothing here touches the database.
//
// Everyone is in a division: new accounts start in the lowest one, and the first time divisions were switched on,
// every existing account was placed by how well it had played. A division holds up to 20 players. A season lasts 14
// days. Points come from four places at once: the race tracks, Player Fights, the Rift and Crystal Stack.

export const LEAGUE_SIZE = 20;
export const SEASON_DAYS = 14;
export const FINALS_ROUND_DAYS = 3;
export const MOVES = 3; // up to 3 go up and 3 go down
export const FINALISTS = 4;
export const CHAMPION_SHARDS = 100;
export const RUNNER_UP_SHARDS = 50;

// ----- how points are counted -----
// Track points: on each of the season's two tracks, everyone with a time is placed by speed, like a race weekend.
export const PLACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2];
export const FINISH_POINT = 1; // a time slower than ninth still scores this
// Fight points: against each division-mate, your first two Player Fights count.
export const FIGHT_WIN_POINTS = 10;
export const FIGHT_LOSS_POINTS = 3;
// Rift points: one for every floor of your deepest Rift run this season.
export const RIFT_POINT_CAP = 30;
// Crystal Stack points (a pure skill game): everyone in the division with a score is placed by their best tower this
// season, with the same points as a race track.
export const STACK_MIN_SCORE = 3; // a tower this tall or taller counts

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
  pts: number;
  track: number; // points from the race tracks
  fight: number; // points from Player Fights
  rift: number; // points from the Rift
  stack: number; // points from Crystal Stack
  stackBest: number; // your best tower this season
  regnum: number; // points from Regnum (Glory earned this season)
  glory: number; // the Glory itself
  w: number; // fights won
  l: number; // fights lost
  times: (number | null)[]; // best time on each track
  active: boolean; // did anything at all this season
}

export type Times = Record<string, Record<number, number>>; // player → level → best time (ms)

export interface Fight {
  a: string;
  b: string;
  winner: string;
  at: string; // when it finished
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// The first two fights each pair finishes in the window are the ones that count.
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

export const trackPoints = (place: number) => PLACE_POINTS[place] ?? FINISH_POINT;

// One division's table. `members` is in joining order, which settles anything still level.
// `rift` is each player's deepest Rift floor this season.
export function divisionStandings(members: string[], times: Times, levels: [number, number], fights: Fight[], rift: Record<string, number> = {}, stack: Record<string, number> = {}, glory: Record<string, number> = {}): Standing[] {
  const rows = new Map<string, Standing>(
    members.map((id) => {
      const mine = levels.map((l) => times[id]?.[l] ?? null);
      return [id, { id, pts: 0, track: 0, fight: 0, rift: Math.min(RIFT_POINT_CAP, Math.max(0, Math.floor(rift[id] ?? 0))), stack: 0, stackBest: Math.max(0, Math.floor(stack[id] ?? 0)), regnum: regnumPoints(glory[id] ?? 0), glory: Math.max(0, Math.floor(glory[id] ?? 0)), w: 0, l: 0, times: mine, active: false }];
    })
  );
  levels.forEach((_, leg) => {
    members
      .filter((id) => rows.get(id)!.times[leg] !== null)
      .sort((a, b) => rows.get(a)!.times[leg]! - rows.get(b)!.times[leg]!) // (a stable sort: equal times keep joining order)
      .forEach((id, place) => (rows.get(id)!.track += trackPoints(place)));
  });
  members
    .filter((id) => rows.get(id)!.stackBest >= STACK_MIN_SCORE)
    .sort((a, b) => rows.get(b)!.stackBest - rows.get(a)!.stackBest)
    .forEach((id, place) => (rows.get(id)!.stack += trackPoints(place)));
  for (const f of countingFights(members, fights)) {
    const winner = rows.get(f.winner)!;
    const loser = rows.get(f.winner === f.a ? f.b : f.a)!;
    winner.w++;
    winner.fight += FIGHT_WIN_POINTS;
    loser.l++;
    loser.fight += FIGHT_LOSS_POINTS;
  }
  const order = new Map(members.map((id, i) => [id, i]));
  for (const r of rows.values()) {
    r.pts = r.track + r.fight + r.rift + r.stack + r.regnum;
    r.active = r.pts > 0;
  }
  return [...rows.values()].sort((a, b) => b.pts - a.pts || b.track - a.track || b.w - a.w || order.get(a.id)! - order.get(b.id)!);
}

// How many swap places between a division and the one below it.
function swaps(upper: Pick<Standing, 'id'>[], lower: Pick<Standing, 'id'>[], lowerIsBottom: boolean): number {
  return Math.max(0, Math.min(MOVES, Math.floor(upper.length / 2), lowerIsBottom ? lower.length : Math.floor(lower.length / 2)));
}

export type Zone = 'finals' | 'up' | 'down' | null;

// What your position would mean if the season ended now. (In a full Division 1: 1-4 finals, 18-20 down; below, 1-3 up.)
export function zoneOf(position: number, size: number, tier: number, tiers: number): Zone {
  const moving = Math.min(MOVES, Math.floor(size / 2));
  if (tier < tiers && position > size - moving) return 'down';
  if (tier === 1) return position <= FINALISTS ? 'finals' : null;
  return position <= MOVES ? 'up' : null;
}

// Next season's divisions, from this season's final tables (each in finishing order, Division 1 first).
// The promotion zone of each division goes up one. Someone in a promotion zone with 0 points doesn't: their place
// goes to the best player (with points) of the division below, who jumps straight up two divisions (or further down,
// if that division has nobody with points either). The 0-point player stays where they are.
export function rollover(tables: Pick<Standing, 'id' | 'active'>[][]): string[][] {
  const count = tables.length;
  const slots = tables.slice(1).map((lower, i) => swaps(tables[i], lower, i + 2 === count)); // slots[i]: between i and i+1
  const skipped = new Set<string>(); // jumped up past their own division's zone
  const ups: string[][] = tables.map(() => []); // ups[i]: who goes into division i-1
  for (let i = 1; i < count; i++) {
    const zone = tables[i].slice(0, slots[i - 1]).filter((r) => !skipped.has(r.id));
    const up = zone.filter((r) => r.active).map((r) => r.id);
    let gaps = zone.filter((r) => !r.active).length;
    for (let j = i + 1; j < count && gaps > 0; j++)
      for (const r of tables[j]) {
        if (gaps <= 0) break;
        if (!r.active || skipped.has(r.id)) continue;
        up.push(r.id);
        skipped.add(r.id);
        gaps--;
      }
    ups[i] = up;
  }
  const leaving = new Set([...ups.flat(), ...skipped]);
  // Divisions stay the same size: each one sends down from the bottom of its table as many as it needs to, to make
  // room for who comes in (relegated from above, promoted from below) after who left (promoted, or jumped up).
  let fromAbove = 0;
  const next = tables.map((table, i) => {
    const rest = table.filter((r) => !leaving.has(r.id)).map((r) => r.id);
    const left = table.length - rest.length;
    const down = i < count - 1 ? Math.max(0, Math.min(rest.length, fromAbove + ups[i + 1].length - left)) : 0;
    fromAbove = down;
    return { stay: rest.slice(0, rest.length - down), goingDown: rest.slice(rest.length - down) };
  });
  const leagues = next.map((t, i) => [...(i > 0 ? next[i - 1].goingDown : []), ...t.stay, ...(i < count - 1 ? ups[i + 1] : [])]);
  // If people left, fill the gaps from below, and close any division that emptied.
  for (let i = 0; i < leagues.length; i++) {
    while (leagues[i].length < LEAGUE_SIZE) {
      const source = leagues.slice(i + 1).find((l) => l.length);
      if (!source) break;
      leagues[i].push(source.shift()!);
    }
  }
  return leagues.filter((l) => l.length);
}

// Where a new player goes: the lowest division if it has room, otherwise a new one below it.
export function tierToJoin(sizes: Record<number, number>): number {
  const lowest = Math.max(0, ...Object.keys(sizes).map(Number).filter((t) => sizes[t] > 0));
  if (!lowest) return 1;
  return sizes[lowest] < LEAGUE_SIZE ? lowest : lowest + 1;
}

// The first time divisions start: everyone, best first, in groups of 20.
export function seedDivisions(ids: string[]): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += LEAGUE_SIZE) out.push(ids.slice(i, i + LEAGUE_SIZE));
  return out;
}

// ----- the finals tournament: 1 v 4 and 2 v 3, then the final, each over two legs -----
export interface Tie {
  a: string; // the higher division finisher
  b: string;
  winner: string | null;
}
export interface Finals {
  stage: 'semi' | 'final' | 'done';
  startedAt: string;
  deadline: string;
  ties: Tie[]; // the round being played
  semis: Tie[]; // once decided
  champion: string | null;
  runnerUp: string | null;
  skipped?: string[]; // pressed Skip: out of the finals
  reminded?: boolean; // the players of this round got their last-day reminder
}

const roundEnd = (from: Date) => new Date(from.getTime() + FINALS_ROUND_DAYS * 86400000).toISOString();

export function startFinals(table: Standing[], now: Date): Finals {
  const top = table.filter((r) => r.active).slice(0, FINALISTS).map((r) => r.id);
  const base = { startedAt: now.toISOString(), deadline: roundEnd(now), semis: [], champion: null, runnerUp: null };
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

// A tie is won in many ways, all played inside the round's window: two race legs on the round's tracks (the faster
// time wins; a time beats none), the deeper Rift run, the taller Crystal Stack tower, the more Regnum Glory, and any
// Player Fights the pair play (the first two count). Whoever wins more of those goes through. Level: the faster total
// on the tracks, if both raced both. Still level: the higher division finisher. Pressing Skip puts you out.
export interface FinalsExtra {
  rift: Record<string, number>;
  stack: Record<string, number>;
  regnum: Record<string, number>;
}
export type LegWay = 'race1' | 'race2' | 'rift' | 'stack' | 'regnum' | 'fight';
export interface Leg {
  way: LegWay;
  a: number | null;
  b: number | null;
  won: 'a' | 'b' | null;
}
export const LEG_NAMES: Record<LegWay, string> = { race1: '🏁 Race leg 1', race2: '🏁 Race leg 2', rift: '🌀 Deepest Rift run', stack: '💎 Tallest Crystal Stack', regnum: '👑 Most Regnum Glory', fight: '⚔ Player Fight' };
const higher = (x: number | null, y: number | null): 'a' | 'b' | null => {
  const p = x ?? 0;
  const q = y ?? 0;
  return p === q ? null : p > q ? 'a' : 'b';
};
export function tieLegs(tie: Tie, times: Times, levels: [number, number], fights: Fight[], extra?: FinalsExtra): Leg[] {
  const legs: Leg[] = levels.map((l, i) => {
    const x = times[tie.a]?.[l] ?? null;
    const y = times[tie.b]?.[l] ?? null;
    const won = x === null && y === null ? null : y === null || (x !== null && x < y) ? 'a' : x === null || y < x ? 'b' : null;
    return { way: i === 0 ? 'race1' : 'race2', a: x, b: y, won } as Leg;
  });
  if (extra)
    for (const way of ['rift', 'stack', 'regnum'] as const) {
      const x = extra[way][tie.a] ?? null;
      const y = extra[way][tie.b] ?? null;
      legs.push({ way, a: x, b: y, won: higher(x, y) });
    }
  for (const f of countingFights([tie.a, tie.b], fights)) legs.push({ way: 'fight', a: null, b: null, won: f.winner === tie.a ? 'a' : 'b' });
  return legs;
}
export function tieScore(tie: Tie, times: Times, levels: [number, number], fights: Fight[], extra?: FinalsExtra): { a: number; b: number } {
  const legs = tieLegs(tie, times, levels, fights, extra);
  return { a: legs.filter((l) => l.won === 'a').length, b: legs.filter((l) => l.won === 'b').length };
}

export function tieWinner(tie: Tie, times: Times, levels: [number, number], fights: Fight[], extra?: FinalsExtra, skipped: string[] = []): string {
  const outA = skipped.includes(tie.a);
  const outB = skipped.includes(tie.b);
  if (outA !== outB) return outA ? tie.b : tie.a;
  const { a, b } = tieScore(tie, times, levels, fights, extra);
  if (a !== b) return a > b ? tie.a : tie.b;
  const mine = levels.map((l) => times[tie.a]?.[l] ?? null);
  const theirs = levels.map((l) => times[tie.b]?.[l] ?? null);
  if (mine.every((t) => t !== null) && theirs.every((t) => t !== null)) {
    const gap = mine[0]! + mine[1]! - (theirs[0]! + theirs[1]!);
    if (gap) return gap < 0 ? tie.a : tie.b;
  }
  return tie.a;
}

// Called when the round's time is up, with the winners filled in.
export function nextFinals(finals: Finals, winners: string[], now: Date): Finals {
  const ties = finals.ties.map((t, i) => ({ ...t, winner: winners[i] }));
  if (finals.stage === 'semi') {
    return { ...finals, stage: 'final', semis: ties, ties: [{ a: winners[0], b: winners[1], winner: null }], startedAt: now.toISOString(), deadline: roundEnd(now), reminded: false };
  }
  const last = ties[0];
  return { ...finals, stage: 'done', ties, champion: last.winner, runnerUp: last.winner === last.a ? last.b : last.a };
}
