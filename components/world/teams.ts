// Teams Battle: an island event. Everyone picks one of four coloured teams when they come in, and everything they do
// scores points for their team. Admins can start a new season, which clears the scores and lets everyone pick again.

export type TeamId = 'red' | 'blue' | 'green' | 'gold';
export interface Team {
  id: TeamId;
  name: string;
  icon: string;
  color: string;
  motto: string;
}
export const TEAMS: Team[] = [
  { id: 'red', name: 'Crimson Phoenix', icon: '🔥', color: '#ef4444', motto: 'Rise from every fall.' },
  { id: 'blue', name: 'Azure Tide', icon: '🌊', color: '#3b82f6', motto: 'Steady as the sea.' },
  { id: 'green', name: 'Emerald Grove', icon: '🌿', color: '#22c55e', motto: 'Roots run deep.' },
  { id: 'gold', name: 'Golden Sun', icon: '☀️', color: '#eab308', motto: 'Shine the brightest.' },
];
export const TEAM_BY_ID = new Map(TEAMS.map((t) => [t.id, t]));
export const isTeam = (v: unknown): v is TeamId => typeof v === 'string' && TEAM_BY_ID.has(v as TeamId);

// What things are worth
export const TEAM_POINTS = {
  kill: (monsterLevel: number) => 1 + Math.floor(monsterLevel / 5),
  raidDamage: 1000, // 1 point per this much raid damage
  pvpHit: 3, // a hit on someone from another team
  relic: 20,
  master: 10,
  bounty: 15,
};
export interface TeamsEvent {
  season: number;
  active: boolean;
  startedAt: number;
}
export const DEFAULT_EVENT: TeamsEvent = { season: 1, active: true, startedAt: 0 };
