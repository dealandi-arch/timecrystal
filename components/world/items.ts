import { ISLANDS, groundHeight, isLand, islandAt, TOWNS, TOWN_RADIUS } from './atlas';

// Items: collectable cards with a power you can use a few times. Each one can only be owned by so many players, so the
// rare ones are really rare. They lie out on the islands, and move about.

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITY: Record<Rarity, { name: string; color: string; weight: number }> = {
  common: { name: 'Common', color: '#94a3b8', weight: 50 },
  uncommon: { name: 'Uncommon', color: '#4ade80', weight: 28 },
  rare: { name: 'Rare', color: '#38bdf8', weight: 14 },
  epic: { name: 'Epic', color: '#c084fc', weight: 6 },
  legendary: { name: 'Legendary', color: '#fbbf24', weight: 2 },
};

export type Effect = 'speed' | 'damage' | 'shield' | 'heal' | 'jump' | 'xp' | 'magnet' | 'pvpDamage' | 'pvpGuard' | 'ghost' | 'thunder' | 'compass' | 'maxHp' | 'reset' | 'fireGuard' | 'xpBurst' | 'warp' | 'blink' | 'turret' | 'healTotem' | 'decoy';
export interface Item {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
  cap: number; // how many players can own it
  effect: Effect;
  power: number; // how strong
  seconds: number; // how long it lasts (0 = instant)
  cooldown: number; // seconds before it can be used again
  blurb: string;
  pvp: boolean; // helps in player fights
}

export const ITEMS: Item[] = [
  { id: 'windboots', name: 'Wind Boots', icon: '👢', rarity: 'common', cap: 400, effect: 'speed', power: 1.6, seconds: 10, cooldown: 40, blurb: 'Run 60% faster for 10 seconds.', pvp: false },
  { id: 'tidecharm', name: 'Tide Charm', icon: '🐚', rarity: 'common', cap: 400, effect: 'heal', power: 0.35, seconds: 0, cooldown: 45, blurb: 'Instantly heals 35% of your health.', pvp: false },
  { id: 'skysandals', name: 'Sky Sandals', icon: '🩴', rarity: 'common', cap: 350, effect: 'jump', power: 2, seconds: 12, cooldown: 50, blurb: 'Jump twice as high for 12 seconds.', pvp: false },
  { id: 'titangauntlet', name: 'Titan Gauntlet', icon: '🥊', rarity: 'uncommon', cap: 200, effect: 'damage', power: 1.6, seconds: 12, cooldown: 45, blurb: 'Hit 60% harder for 12 seconds.', pvp: false },
  { id: 'bubblecharm', name: 'Bubble Ward', icon: '🫧', rarity: 'uncommon', cap: 200, effect: 'shield', power: 150, seconds: 15, cooldown: 60, blurb: 'A bubble soaks up the next 150 damage.', pvp: false },
  { id: 'magnetring', name: 'Magnet Ring', icon: '💍', rarity: 'uncommon', cap: 180, effect: 'magnet', power: 40, seconds: 30, cooldown: 60, blurb: 'Pulls items lying about to you from far away for 30 seconds.', pvp: false },
  { id: 'duelistsash', name: 'Duelist’s Sash', icon: '🎗️', rarity: 'rare', cap: 100, effect: 'pvpDamage', power: 1.5, seconds: 15, cooldown: 40, blurb: 'Deal 50% more damage to other players for 15 seconds.', pvp: true },
  { id: 'aegis', name: 'Player Aegis', icon: '🛡️', rarity: 'rare', cap: 100, effect: 'pvpGuard', power: 0.5, seconds: 15, cooldown: 50, blurb: 'Take half damage from other players for 15 seconds.', pvp: true },
  { id: 'luckyclover', name: 'Lucky Clover', icon: '🍀', rarity: 'rare', cap: 90, effect: 'xp', power: 2, seconds: 60, cooldown: 180, blurb: 'Double XP for a whole minute.', pvp: false },
  { id: 'ghostcloak', name: 'Ghost Cloak', icon: '🧥', rarity: 'rare', cap: 80, effect: 'ghost', power: 1, seconds: 12, cooldown: 70, blurb: 'Monsters ignore you for 12 seconds.', pvp: false },
  { id: 'thunderorb', name: 'Thunder Orb', icon: '🔮', rarity: 'epic', cap: 50, effect: 'thunder', power: 3, seconds: 0, cooldown: 30, blurb: 'Lightning strikes every enemy nearby for triple special damage.', pvp: false },
  { id: 'compass', name: 'Compass of Ages', icon: '🧭', rarity: 'epic', cap: 40, effect: 'compass', power: 320, seconds: 0, cooldown: 120, blurb: 'Reveals the map in a huge circle around you.', pvp: false },
  { id: 'titanheart', name: 'Titan Heart', icon: '❤️‍🔥', rarity: 'epic', cap: 40, effect: 'maxHp', power: 1.5, seconds: 30, cooldown: 90, blurb: 'Your health is 50% higher for 30 seconds.', pvp: false },
  { id: 'dragonscale', name: 'Dragon Scale', icon: '🐉', rarity: 'legendary', cap: 20, effect: 'fireGuard', power: 0.4, seconds: 20, cooldown: 80, blurb: 'Take 60% less damage from every source for 20 seconds.', pvp: true },
  { id: 'timeshard', name: 'Time Crystal Shard', icon: '💎', rarity: 'legendary', cap: 12, effect: 'reset', power: 1, seconds: 0, cooldown: 150, blurb: 'Instantly refreshes your special and every item.', pvp: false },
  { id: 'wardencrown', name: 'Warden’s Crown', icon: '👑', rarity: 'legendary', cap: 5, effect: 'damage', power: 2.2, seconds: 15, cooldown: 90, blurb: 'Only from the Secret Isle. Hit more than twice as hard for 15 seconds.', pvp: false },
  // active items: they do something in the world when you use them
  { id: 'healtotem', name: 'Healing Totem', icon: '🌿', rarity: 'uncommon', cap: 220, effect: 'healTotem', power: 0.08, seconds: 10, cooldown: 50, blurb: 'Plants a totem that heals you 8% a second while you stand near it, for 10 seconds.', pvp: false },
  { id: 'decoydoll', name: 'Decoy Doll', icon: '🎎', rarity: 'uncommon', cap: 200, effect: 'decoy', power: 1, seconds: 10, cooldown: 45, blurb: 'Drops a doll that every monster nearby chases instead of you, for 10 seconds.', pvp: false },
  { id: 'blinkstone', name: 'Blink Stone', icon: '✴️', rarity: 'rare', cap: 120, effect: 'blink', power: 18, seconds: 0, cooldown: 10, blurb: 'Blink 18 metres forward in an instant (not through walls).', pvp: false },
  { id: 'stormtotem', name: 'Storm Totem', icon: '⚡', rarity: 'rare', cap: 100, effect: 'turret', power: 0.9, seconds: 12, cooldown: 45, blurb: 'Plants a totem that fires lightning at the nearest enemy for 12 seconds.', pvp: false },
  { id: 'warpcrystal', name: 'Warp Crystal', icon: '🌀', rarity: 'epic', cap: 40, effect: 'warp', power: 1, seconds: 0, cooldown: 120, blurb: 'The only way to warp: jump straight to any town you’ve found, or your house.', pvp: false },
  { id: 'starfruit', name: 'Star Fruit', icon: '⭐', rarity: 'legendary', cap: 10, effect: 'xpBurst', power: 300, seconds: 0, cooldown: 300, blurb: 'Instantly gives you a burst of XP.', pvp: false },
];
export const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

// How many times a card can be used before it leaves your inventory and goes back out into the world.
export const usesOf = (item: Item) => ({ common: 5, uncommon: 4, rare: 3, epic: 3, legendary: 2 })[item.rarity];

// ----- items lying in the world -----
// The server keeps a set number of items out in the world. Each one stays a few minutes, then moves somewhere else.
// The total of one card (owned plus lying about) never goes over its limit.
export const SPAWN_TARGET = 70;
export const SPAWN_LIFE_MS = [6 * 60000, 10 * 60000];
export const PICKUP_REACH = 3;
export interface Spawned {
  id: number;
  item: string;
  x: number;
  z: number;
}
const weightOf = (item: Item) => (item.id === 'wardencrown' ? 0 : RARITY[item.rarity].weight * (item.cap < 30 ? 0.6 : 1));
// A random dry spot on a random island (bigger islands more often), away from towns.
export function randomSpot(random: () => number = Math.random): { x: number; z: number } {
  const area = ISLANDS.map((i) => i.r * i.r);
  const total = area.reduce((a, b) => a + b, 0);
  for (let n = 0; n < 200; n++) {
    let r = random() * total;
    let island = ISLANDS[0];
    for (let i = 0; i < ISLANDS.length; i++) if ((r -= area[i]) <= 0) {
      island = ISLANDS[i];
      break;
    }
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * island.r * 0.85;
    const x = island.x + Math.cos(a) * d;
    const z = island.z + Math.sin(a) * d;
    const spot = islandAt(x, z);
    if (!spot || spot.island.id !== island.id || !isLand(x, z) || groundHeight(x, z) < 0.2) continue;
    if (TOWNS.some((t) => Math.hypot(x - t.x, z - t.z) < TOWN_RADIUS)) continue;
    return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
  }
  return { x: 6, z: 20 };
}
// Picks an item to put out, among those that still have copies to spare.
export function pickItem(spare: (id: string) => boolean, random: () => number = Math.random): Item | null {
  const pool = ITEMS.filter((i) => weightOf(i) > 0 && spare(i.id));
  const total = pool.reduce((n, i) => n + weightOf(i), 0);
  let r = random() * total;
  for (const i of pool) if ((r -= weightOf(i)) <= 0) return i;
  return pool[0] ?? null;
}
