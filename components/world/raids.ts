import { ISLAND_BY_ID, LANDMARKS, TOWNS, isLand } from './atlas';
import type { Monster } from './monsters';

// Boss raids: five giant bosses, one on each of five big islands. Everyone fights the same boss: its health is kept
// on the server and shared, so players who turn up together beat it together. Once beaten it comes back after a
// while, and everyone who helped gets the reward.

export interface Raid {
  id: string;
  name: string;
  icon: string;
  island: string;
  x: number;
  z: number;
  hp: number; // shared health
  level: number;
  boss: Monster; // how it looks and how hard it hits
  adds: string; // the monster it calls to help
  blurb: string;
}
export const RAID_RESPAWN_MS = 20 * 60000; // it comes back after this long
export const RAID_REACH = 90; // how close you have to be to fight it
export const RAID_DPS_CAP = 4000; // the most damage a second one player's hits count for (quietly capped)
export const RAID_SHARE = 0.01; // help with at least 1% of its health (or…)
export const RAID_MIN_DAMAGE = 1500; // …this much damage, to share the reward
export const RAID_REWARD = { coins: 2500, crystals: 10, xp: 3000, proficiency: 5000, points: 2 };

const boss = (id: string, name: string, shape: Monster['shape'], color: string, accent: string, eye: string, level: number, damage: number, size: number, ranged: number | undefined, blurb: string): Monster => ({
  id: `raid-${id}`,
  name,
  level,
  hp: 1,
  damage,
  speed: 3,
  size,
  shape,
  color,
  accent,
  eye,
  biomes: [],
  xp: 0,
  ranged,
  blurb,
  drop: 'Raid rewards for everyone who helped',
});

const SPOTS: { id: string; island: string; name: string; icon: string; hp: number; boss: Monster; adds: string; blurb: string }[] = [
  { id: 'magma', island: 'emberpeak', name: 'Magma Colossus', icon: '🌋', hp: 120000, adds: 'salamander', blurb: 'A walking mountain of molten rock on Emberpeak.', boss: boss('magma', 'Magma Colossus', 'golem', '#7f1d1d', '#f97316', '#fde047', 55, 140, 5.5, 18, 'Molten rock that walks.') },
  { id: 'frost', island: 'frostmere', name: 'Frost Wyrm', icon: '🐉', hp: 90000, adds: 'penguin', blurb: 'An ice dragon coiled round the frozen fields of Frostmere.', boss: boss('frost', 'Frost Wyrm', 'dragon', '#bae6fd', '#38bdf8', '#e0f2fe', 45, 110, 5, 20, 'Breathes a storm of ice.') },
  { id: 'pharaoh', island: 'sunscorch', name: 'Sand Pharaoh', icon: '👑', hp: 80000, adds: 'cobra', blurb: 'A cursed king risen from the dunes of Sunscorch.', boss: boss('pharaoh', 'Sand Pharaoh', 'biped', '#ca8a04', '#fde047', '#22d3ee', 40, 95, 4.5, 16, 'Sand swirls wherever it walks.') },
  { id: 'titan', island: 'mossback', name: 'Jungle Titan', icon: '🦍', hp: 100000, adds: 'frog', blurb: 'A moss-covered giant deep in the Mossback Jungle.', boss: boss('titan', 'Jungle Titan', 'golem', '#166534', '#84cc16', '#facc15', 48, 125, 5.2, undefined, 'Vines and fury.') },
  { id: 'roc', island: 'greywatch', name: 'Storm Roc', icon: '🦅', hp: 70000, adds: 'eagle', blurb: 'A thunderbird nesting on the Greywatch Peaks.', boss: boss('roc', 'Storm Roc', 'bird', '#475569', '#fde047', '#f8fafc', 42, 100, 4.6, 22, 'Every wingbeat is thunder.') },
];

// an open spot on the island, away from towns and landmarks
function arenaOf(islandId: string): { x: number; z: number } {
  const island = ISLAND_BY_ID.get(islandId);
  if (!island) return { x: 0, z: 0 };
  for (let ring = 0.2; ring < 0.8; ring += 0.05)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.7;
      const x = island.x + Math.cos(a) * island.r * ring;
      const z = island.z + Math.sin(a) * island.r * ring;
      if (isLand(x, z) && !TOWNS.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + 45) && !LANDMARKS.some((l) => Math.hypot(l.x - x, l.z - z) < 40)) return { x: Math.round(x), z: Math.round(z) };
    }
  return { x: island.x, z: island.z };
}

export const RAIDS: Raid[] = SPOTS.filter((s) => ISLAND_BY_ID.has(s.island)).map((s) => ({ ...s, ...arenaOf(s.island), level: s.boss.level }));
export const RAID_BY_ID = new Map(RAIDS.map((r) => [r.id, r]));
export const earnedShare = (damage: number, maxHp: number) => damage >= Math.min(RAID_MIN_DAMAGE, maxHp * RAID_SHARE);
