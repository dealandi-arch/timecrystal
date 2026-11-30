import { KDV_TEAMS, KDV_TEAM_BY_ID } from './database';

// The rules of a Cup of Unity tournament: its settings, who is drawn against whom, and the tables.
// Nothing here touches the database, so it can be tested on its own.

export type Format = 'league' | 'knockout' | 'groups';

export interface Settings {
  format: Format;
  live: boolean; // rounds open one after another, with a time limit to arrive
  includeAI: boolean; // computer teams fill the empty places
  size: number; // places in the tournament
  noShowMinutes: number; // 3 to 5: not there by then, and you lose
  orderSeconds: number; // time to give your orders each round
  groupSize: number; // groups format
  qualifiers: number; // how many leave each group for the knockout
  legs: number; // 1 or 2 meetings (league and groups)
  upgrades: boolean; // do upgrades and evolutions count?
  prize: number; // Maromono for a real player who wins it
}

export const FORMATS: { id: Format; name: string; about: string }[] = [
  { id: 'league', name: 'League', about: 'Everyone plays everyone. The top of the table wins.' },
  { id: 'knockout', name: 'Knockout', about: 'Lose once and you are out.' },
  { id: 'groups', name: 'Groups + knockout', about: 'Groups first, then the best go into a knockout.' },
];
export const NO_SHOW_CHOICES = [3, 4, 5];
export const ORDER_CHOICES = [30, 60, 90];
export const SIZE_CHOICES = [4, 6, 8, 10, 12, 16, 20];
export const GROUP_CHOICES = [3, 4, 5, 6];
export const PRIZE_CHOICES = [0, 250, 500, 1000, 2500, 5000];

export const DEFAULT_SETTINGS: Settings = { format: 'league', live: true, includeAI: true, size: 8, noShowMinutes: 5, orderSeconds: 60, groupSize: 4, qualifiers: 2, legs: 1, upgrades: true, prize: 500 };

const pick = <T,>(value: unknown, choices: readonly T[], fallback: T): T => (choices.includes(value as T) ? (value as T) : fallback);

// Whatever was sent, the result is a set of allowed settings.
export function cleanSettings(raw: unknown): Settings {
  const s = (raw ?? {}) as Partial<Record<keyof Settings, unknown>>;
  const d = DEFAULT_SETTINGS;
  return {
    format: pick(s.format, FORMATS.map((f) => f.id), d.format),
    live: typeof s.live === 'boolean' ? s.live : d.live,
    includeAI: typeof s.includeAI === 'boolean' ? s.includeAI : d.includeAI,
    size: pick(s.size, SIZE_CHOICES, d.size),
    noShowMinutes: pick(s.noShowMinutes, NO_SHOW_CHOICES, d.noShowMinutes),
    orderSeconds: pick(s.orderSeconds, ORDER_CHOICES, d.orderSeconds),
    groupSize: pick(s.groupSize, GROUP_CHOICES, d.groupSize),
    qualifiers: pick(s.qualifiers, [1, 2], d.qualifiers),
    legs: pick(s.legs, [1, 2], d.legs),
    upgrades: typeof s.upgrades === 'boolean' ? s.upgrades : d.upgrades,
    prize: pick(s.prize, PRIZE_CHOICES, d.prize),
  };
}

export function describeSettings(s: Settings): string {
  const parts = [
    FORMATS.find((f) => f.id === s.format)!.name,
    s.live ? `Live: ${s.noShowMinutes} minutes to arrive` : 'Play any time',
    `${s.size} places`,
    s.includeAI ? 'computer teams fill empty places' : 'real players only',
    `${s.orderSeconds}s per order`,
  ];
  if (s.format !== 'knockout') parts.push(s.legs === 2 ? 'two legs' : 'one leg');
  if (s.format === 'groups') parts.push(`groups of about ${s.groupSize}, top ${s.qualifiers} go through`);
  parts.push(s.upgrades ? 'upgrades count' : 'no upgrades');
  if (s.prize) parts.push(`Ⓜ${s.prize} to the champion`);
  return parts.join(' · ');
}

// ----- computer entrants -----
export const AI_PREFIX = 'ai:';
export const isAI = (id: string) => id.startsWith(AI_PREFIX);
export const aiTeamId = (id: string) => id.slice(AI_PREFIX.length);
export const aiName = (id: string) => KDV_TEAM_BY_ID.get(aiTeamId(id))?.name ?? 'Computer team';

export function drawAI(count: number, random: () => number = Math.random): string[] {
  const pool = KDV_TEAMS.map((t) => AI_PREFIX + t.id);
  const out: string[] = [];
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
}

// ----- who plays whom -----
export type Stage = 'league' | 'group' | 'knockout';
export interface Pairing {
  a: string;
  b: string;
  stage: Stage;
  group: number; // groups: which one; otherwise 0
  leg: number;
}

// Everyone meets everyone once (the circle method); with two legs they meet again the other way round.
export function roundRobin(ids: string[], legs = 1): [string, string, number][][] {
  const list: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids];
  const n = list.length;
  const once: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a && b) pairs.push(r % 2 ? [b, a] : [a, b]);
    }
    once.push(pairs);
    list.splice(1, 0, list.pop()!);
  }
  const first = once.map((round) => round.map(([a, b]) => [a, b, 1] as [string, string, number]));
  return legs === 2 ? [...first, ...once.map((round) => round.map(([a, b]) => [b, a, 2] as [string, string, number]))] : first;
}

// The usual seeded bracket, so the two best can only meet in the final. Empty places (null) are byes for top seeds.
export function seedBracket(seeds: string[]): (string | null)[] {
  let order = [1, 2];
  while (order.length < seeds.length) {
    const size = order.length * 2;
    order = order.flatMap((s) => [s, size + 1 - s]);
  }
  return order.map((s) => seeds[s - 1] ?? null);
}

// Seeds are snaked into groups: 1→A, 2→B, 3→B, 4→A...
export function makeGroups(seeds: string[], groupSize: number): string[][] {
  const count = Math.max(1, Math.min(Math.floor(seeds.length / 3), Math.round(seeds.length / groupSize)));
  const groups: string[][] = Array.from({ length: count }, () => []);
  seeds.forEach((id, i) => {
    const lap = Math.floor(i / count);
    groups[lap % 2 ? count - 1 - (i % count) : i % count].push(id);
  });
  return groups;
}

export interface Plan {
  seeds: string[]; // best first
  groups: string[][];
  stage: Stage;
  round: number; // 1, 2, 3...
  groupRounds: number;
  alive: (string | null)[]; // knockout: who is still in, in bracket order
  open: Pairing[]; // the matches that make up what is being played now
}

function groupPairings(groups: string[][], legs: number): Pairing[][] {
  const perGroup = groups.map((g) => roundRobin(g, legs));
  const rounds = Math.max(0, ...perGroup.map((r) => r.length));
  return Array.from({ length: rounds }, (_, r) => perGroup.flatMap((g, group) => (g[r] ?? []).map(([a, b, leg]) => ({ a, b, stage: 'group' as const, group, leg }))));
}

// The matches of a league or group round. (Live tournaments open one round at a time.)
export function tableRounds(plan: Pick<Plan, 'seeds' | 'groups' | 'stage'>, settings: Settings): Pairing[][] {
  if (plan.stage === 'group') return groupPairings(plan.groups, settings.legs);
  return roundRobin(plan.seeds, settings.legs).map((round) => round.map(([a, b, leg]) => ({ a, b, stage: 'league' as const, group: 0, leg })));
}

const knockoutPairs = (alive: (string | null)[]): Pairing[] => {
  const out: Pairing[] = [];
  for (let i = 0; i + 1 < alive.length; i += 2) {
    const a = alive[i];
    const b = alive[i + 1];
    if (a && b) out.push({ a, b, stage: 'knockout', group: 0, leg: 1 });
  }
  return out;
};

export function startPlan(seeds: string[], settings: Settings): Plan {
  if (settings.format === 'knockout') {
    const alive = seedBracket(seeds);
    return { seeds, groups: [], stage: 'knockout', round: 1, groupRounds: 0, alive, open: knockoutPairs(alive) };
  }
  const stage: Stage = settings.format === 'groups' && seeds.length >= 6 ? 'group' : 'league';
  const groups = stage === 'group' ? makeGroups(seeds, settings.groupSize) : [];
  const rounds = tableRounds({ seeds, groups, stage }, settings);
  // Live: one round at a time. Otherwise every league or group match is open at once.
  return { seeds, groups, stage, round: 1, groupRounds: rounds.length, alive: [], open: settings.live ? rounds[0] : rounds.flat() };
}

// ----- results and tables -----
export interface Result {
  round: number;
  stage: Stage;
  a_id: string;
  b_id: string;
  status: string;
  winner_id: string | null;
  forfeit: string | null; // 'a' or 'b' stayed away, or 'both'
  a_kos: number;
  b_kos: number;
}

export interface Row {
  id: string;
  p: number;
  w: number;
  d: number;
  l: number;
  kf: number;
  ka: number;
  pts: number;
}

// A win is 3 points, a draw 1. If neither side arrives, both lose.
export function table(ids: string[], results: Result[], seeds: string[]): Row[] {
  const rows = ids.map((id) => ({ id, p: 0, w: 0, d: 0, l: 0, kf: 0, ka: 0, pts: 0 }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const m of results) {
    if (m.status !== 'done' || m.stage === 'knockout') continue;
    for (const [id, other, kf, ka] of [
      [m.a_id, m.b_id, m.a_kos, m.b_kos],
      [m.b_id, m.a_id, m.b_kos, m.a_kos],
    ] as const) {
      const row = byId.get(id);
      if (!row) continue;
      row.p++;
      row.kf += kf;
      row.ka += ka;
      if (m.winner_id === id) {
        row.w++;
        row.pts += 3;
      } else if (m.winner_id === other || m.forfeit === 'both') row.l++;
      else {
        row.d++;
        row.pts += 1;
      }
    }
  }
  const seed = (id: string) => {
    const i = seeds.indexOf(id);
    return i < 0 ? seeds.length : i;
  };
  return rows.sort((a, b) => b.pts - a.pts || b.kf - b.ka - (a.kf - a.ka) || b.kf - a.kf || seed(a.id) - seed(b.id));
}

// Who goes through to the knockout: all the group winners first, then all the runners-up, in the same group order,
// so the first knockout round never repeats a group match.
export function qualified(plan: Plan, results: Result[], settings: Settings): string[] {
  const tables = plan.groups.map((g) => table(g, results, plan.seeds));
  const perGroup = plan.groups.length === 1 ? Math.max(2, settings.qualifiers) : settings.qualifiers;
  const out: string[] = [];
  for (let place = 0; place < perGroup; place++) for (const t of tables) if (t[place]) out.push(t[place].id);
  return out;
}

export type Next = { done: false; plan: Plan } | { done: true; champion: string };

// Called when every open match has finished: what comes next?
export function nextPlan(plan: Plan, results: Result[], settings: Settings): Next {
  const round = plan.round + 1;
  if (plan.stage === 'knockout') {
    const alive: (string | null)[] = [];
    for (let i = 0; i < plan.alive.length; i += 2) {
      const a = plan.alive[i];
      const b = plan.alive[i + 1];
      if (a && b) {
        const match = results.find((m) => m.round === plan.round && m.a_id === a && m.b_id === b);
        alive.push(match?.winner_id ?? a);
      } else alive.push(a ?? b);
    }
    if (alive.length === 1) return { done: true, champion: alive[0]! };
    return { done: false, plan: { ...plan, round, alive, open: knockoutPairs(alive) } };
  }
  const rounds = tableRounds(plan, settings);
  if (settings.live && plan.round < rounds.length) return { done: false, plan: { ...plan, round, open: rounds[plan.round] } };
  if (plan.stage === 'group') {
    const alive = seedBracket(qualified(plan, results, settings));
    return { done: false, plan: { ...plan, stage: 'knockout', round, alive, open: knockoutPairs(alive) } };
  }
  return { done: true, champion: table(plan.seeds, results, plan.seeds)[0].id };
}

export function roundName(plan: Plan): string {
  if (plan.stage === 'knockout') {
    const n = plan.alive.length;
    return n === 2 ? 'Final' : n === 4 ? 'Semi-finals' : n === 8 ? 'Quarter-finals' : `Last ${n}`;
  }
  return plan.stage === 'group' ? 'Group stage' : 'League';
}
