import { KDV_PLAYERS, KDV_PLAYER_BY_ID, KDV_TEAMS, KDV_TEAM_BY_ID, POSITIONS, type Position, makeReserve } from './database';
import { type SquadEntry, autoPlay, newBattle, seededRandom } from './engine';
import { type CardProgress, battleCard } from './economy';

// Drafting your squad, what redraws cost, and the 20-team league.

export const STARTER_SLOTS: Position[] = POSITIONS.map((p) => p.id);
export const SUB_SLOTS = ['SUB1', 'SUB2', 'SUB3'];
export const ALL_SLOTS: string[] = [...STARTER_SLOTS, ...SUB_SLOTS];
export const CHOICES_PER_SLOT = 5;

// Each redraw costs more than the one before. The count starts again with each new league season.
export function redrawCost(redraws: number): { shards: number; aizodon: number } {
  const n = Math.max(0, redraws);
  return { shards: 3 + 2 * n + Math.floor((n * n) / 3), aizodon: 25 + 20 * n + 4 * n * n };
}

// Better cards turn up less often.
const drawWeight = (ovr: number) => 1 / (1 + Math.pow((ovr - 60) / 28, 2));

// Five different cards for a slot (a starter slot offers its own position; a sub slot offers anyone), never ones
// already in your squad.
export function drawChoices(slot: string, taken: string[], random: () => number = Math.random): string[] {
  const pool = KDV_PLAYERS.filter((p) => (SUB_SLOTS.includes(slot) || p.pos === slot) && !taken.includes(p.id));
  const out: string[] = [];
  while (out.length < CHOICES_PER_SLOT && pool.length) {
    let r = random() * pool.reduce((n, p) => n + drawWeight(p.ovr), 0);
    let i = 0;
    while (i < pool.length - 1 && (r -= drawWeight(pool[i].ovr)) > 0) i++;
    out.push(pool[i].id);
    pool.splice(i, 1);
  }
  return out;
}

export const squadComplete = (picks: Record<string, string>) => ALL_SLOTS.every((s) => KDV_PLAYER_BY_ID.has(picks[s]));
export const squadOverall = (picks: Record<string, string>, cards?: Record<string, CardProgress>) => {
  const starters = STARTER_SLOTS.map((s) => (KDV_PLAYER_BY_ID.has(picks[s]) ? battleCard(picks[s], cards).ovr : 0)).filter((n) => n > 0);
  return starters.length ? Math.round(starters.reduce((a, b) => a + b, 0) / starters.length) : 0;
};

export function yourSquad(teamName: string, picks: Record<string, string>, extras: { cards?: Record<string, CardProgress>; crest?: string; boost?: SquadEntry['boost'] } = {}): SquadEntry {
  const get = (slot: string) => battleCard(picks[slot], extras.cards);
  return { name: teamName, crest: extras.crest ?? '💎', field: STARTER_SLOTS.map(get), bench: SUB_SLOTS.map(get), boost: extras.boost };
}

// An AI team: its 7 stars, plus 3 academy reserves on the bench (not cards you can draw).
export function aiSquad(teamId: string): SquadEntry {
  const team = KDV_TEAM_BY_ID.get(teamId)!;
  const field = KDV_PLAYERS.filter((p) => p.teamId === teamId);
  return { name: team.name, crest: team.crest, field, bench: [0, 1, 2].map((i) => makeReserve(team, i)) };
}

// ----- league -----
export const YOU = 'you';
export const LEAGUE_IDS: string[] = [YOU, ...KDV_TEAMS.map((t) => t.id)]; // 20 teams
export const MATCHDAYS = LEAGUE_IDS.length - 1;

export interface TableRow {
  id: string;
  p: number;
  w: number;
  d: number;
  l: number;
  kf: number; // knockouts for
  ka: number; // knockouts against
  pts: number;
}

export const newTable = (): TableRow[] => LEAGUE_IDS.map((id) => ({ id, p: 0, w: 0, d: 0, l: 0, kf: 0, ka: 0, pts: 0 }));

export const sortTable = (table: TableRow[]) => [...table].sort((a, b) => b.pts - a.pts || b.kf - b.ka - (a.kf - a.ka) || b.kf - a.kf || a.id.localeCompare(b.id));

// Adds one result: a win is 3 points, a draw 1.
export function addResult(table: TableRow[], home: string, away: string, winner: 0 | 1 | null, homeKos: number, awayKos: number) {
  const rows = [table.find((r) => r.id === home)!, table.find((r) => r.id === away)!];
  rows.forEach((row, i) => {
    row.p++;
    row.kf += i === 0 ? homeKos : awayKos;
    row.ka += i === 0 ? awayKos : homeKos;
    if (winner === null) {
      row.d++;
      row.pts += 1;
    } else if (winner === i) {
      row.w++;
      row.pts += 3;
    } else row.l++;
  });
}

// Round robin: over 19 matchdays every team meets every other team exactly once.
export function fixtures(day: number): [string, string][] {
  const rest = LEAGUE_IDS.slice(1);
  const turn = ((day % rest.length) + rest.length) % rest.length;
  const order = [LEAGUE_IDS[0], ...rest.slice(turn), ...rest.slice(0, turn)];
  return Array.from({ length: order.length / 2 }, (_, i) => [order[i], order[order.length - 1 - i]] as [string, string]);
}

export const yourOpponent = (day: number): string => {
  const f = fixtures(day).find((x) => x.includes(YOU))!;
  return f[0] === YOU ? f[1] : f[0];
};

// An AI match that can be played again exactly: the same two teams and seed give the same match.
export interface AiMatch {
  home: string;
  away: string;
  seed: number;
  homeKos: number;
  awayKos: number;
}
export const aiBattle = (home: string, away: string) => newBattle(aiSquad(home), aiSquad(away));

// Plays every other match of a matchday between AI teams, adding them to the table.
export function playAiMatches(table: TableRow[], day: number, random: () => number = Math.random): { lines: string[]; matches: AiMatch[] } {
  const lines: string[] = [];
  const matches: AiMatch[] = [];
  for (const [home, away] of fixtures(day)) {
    if (home === YOU || away === YOU) continue;
    const seed = Math.floor(random() * 2147483647);
    const end = autoPlay(aiBattle(home, away), seededRandom(seed));
    addResult(table, home, away, end.winner, end.sides[0].kos, end.sides[1].kos);
    lines.push(`${end.sides[0].crest} ${end.sides[0].name} ${end.sides[0].kos}–${end.sides[1].kos} ${end.sides[1].name} ${end.sides[1].crest}`);
    matches.push({ home, away, seed, homeKos: end.sides[0].kos, awayKos: end.sides[1].kos });
  }
  return { lines, matches };
}
