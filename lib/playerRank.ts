// Player ranks, from New to Universive God. You climb by completing hard skill quests: each rank has two, and you reach
// it once both of its quests (and all the ones below) are done. The quests are checked in questServer.ts.

export interface PlayerRank {
  name: string;
  color: string;
  icon: string;
}

export const PLAYER_RANKS: PlayerRank[] = [
  { name: 'New', color: '#94a3b8', icon: '🌱' },
  { name: 'Beginner', color: '#a3a3a3', icon: '🔹' },
  { name: 'Amateur', color: '#84cc16', icon: '🔸' },
  { name: 'Junior', color: '#22c55e', icon: '🥉' },
  { name: 'Intermediate', color: '#14b8a6', icon: '🥈' },
  { name: 'Pre-Elite', color: '#06b6d4', icon: '🥇' },
  { name: 'Elite', color: '#38bdf8', icon: '⭐' },
  { name: 'Post-Elite', color: '#60a5fa', icon: '🌟' },
  { name: 'Pro', color: '#818cf8', icon: '🏅' },
  { name: 'Legend', color: '#f59e0b', icon: '🏆' },
  { name: 'Post-Legend', color: '#f97316', icon: '🔥' },
  { name: 'Minor God', color: '#fb7185', icon: '⚡' },
  { name: 'Mid God', color: '#f43f5e', icon: '🌩️' },
  { name: 'God', color: '#e879f9', icon: '👑' },
  { name: 'Super God', color: '#c084fc', icon: '💫' },
  { name: 'Universive God', color: '#fde047', icon: '🌌' },
];

export const QUESTS_PER_RANK = 2;
// The two quests that lead to rank number `rank` (1 = Beginner).
// ("s" for skill quests: they replaced the first, riddle quests, which don't carry over.)
export const questIdsFor = (rank: number) => [`s${rank}a`, `s${rank}b`];

export function rankFromSolved(solved: readonly string[] | null | undefined): number {
  const done = new Set(solved ?? []);
  let rank = 0;
  while (rank + 1 < PLAYER_RANKS.length && questIdsFor(rank + 1).every((id) => done.has(id))) rank++;
  return rank;
}
