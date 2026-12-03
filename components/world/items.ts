import { ISLANDS, groundHeight, isLand, islandAt, rngFrom, TOWNS, TOWN_RADIUS } from './atlas';

// Items: collectable cards with a power you can use. Each one can only be owned by so many players, so the rare ones
// are really rare. They appear in chests that turn up around the islands.

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITY: Record<Rarity, { name: string; color: string; weight: number }> = {
  common: { name: 'Common', color: '#94a3b8', weight: 50 },
  uncommon: { name: 'Uncommon', color: '#4ade80', weight: 28 },
  rare: { name: 'Rare', color: '#38bdf8', weight: 14 },
  epic: { name: 'Epic', color: '#c084fc', weight: 6 },
  legendary: { name: 'Legendary', color: '#fbbf24', weight: 2 },
};

export type Effect = 'speed' | 'damage' | 'shield' | 'heal' | 'jump' | 'xp' | 'magnet' | 'pvpDamage' | 'pvpGuard' | 'ghost' | 'thunder' | 'compass' | 'maxHp' | 'reset' | 'fireGuard' | 'xpBurst';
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
  { id: 'magnetring', name: 'Magnet Ring', icon: '💍', rarity: 'uncommon', cap: 180, effect: 'magnet', power: 40, seconds: 30, cooldown: 60, blurb: 'Pulls chests to you from far away for 30 seconds.', pvp: false },
  { id: 'duelistsash', name: 'Duelist’s Sash', icon: '🎗️', rarity: 'rare', cap: 100, effect: 'pvpDamage', power: 1.5, seconds: 15, cooldown: 40, blurb: 'Deal 50% more damage to other players for 15 seconds.', pvp: true },
  { id: 'aegis', name: 'Player Aegis', icon: '🛡️', rarity: 'rare', cap: 100, effect: 'pvpGuard', power: 0.5, seconds: 15, cooldown: 50, blurb: 'Take half damage from other players for 15 seconds.', pvp: true },
  { id: 'luckyclover', name: 'Lucky Clover', icon: '🍀', rarity: 'rare', cap: 90, effect: 'xp', power: 2, seconds: 60, cooldown: 180, blurb: 'Double XP for a whole minute.', pvp: false },
  { id: 'ghostcloak', name: 'Ghost Cloak', icon: '🧥', rarity: 'rare', cap: 80, effect: 'ghost', power: 1, seconds: 12, cooldown: 70, blurb: 'Monsters ignore you for 12 seconds.', pvp: false },
  { id: 'thunderorb', name: 'Thunder Orb', icon: '🔮', rarity: 'epic', cap: 50, effect: 'thunder', power: 3, seconds: 0, cooldown: 30, blurb: 'Lightning strikes every enemy nearby for triple special damage.', pvp: false },
  { id: 'compass', name: 'Compass of Ages', icon: '🧭', rarity: 'epic', cap: 40, effect: 'compass', power: 320, seconds: 0, cooldown: 120, blurb: 'Reveals the map in a huge circle around you.', pvp: false },
  { id: 'titanheart', name: 'Titan Heart', icon: '❤️‍🔥', rarity: 'epic', cap: 40, effect: 'maxHp', power: 1.5, seconds: 30, cooldown: 90, blurb: 'Your health is 50% higher for 30 seconds.', pvp: false },
  { id: 'dragonscale', name: 'Dragon Scale', icon: '🐉', rarity: 'legendary', cap: 20, effect: 'fireGuard', power: 0.4, seconds: 20, cooldown: 80, blurb: 'Take 60% less damage from every source for 20 seconds.', pvp: true },
  { id: 'timeshard', name: 'Time Crystal Shard', icon: '💎', rarity: 'legendary', cap: 12, effect: 'reset', power: 1, seconds: 0, cooldown: 150, blurb: 'Instantly refreshes your special and every item.', pvp: false },
  { id: 'starfruit', name: 'Star Fruit', icon: '⭐', rarity: 'legendary', cap: 10, effect: 'xpBurst', power: 300, seconds: 0, cooldown: 300, blurb: 'Instantly gives you a burst of XP.', pvp: false },
];
export const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

// ----- chests turn up at random, but everyone sees the same ones -----
export const SPAWN_WINDOW_MS = 5 * 60 * 1000; // new chests every 5 minutes
export const CHESTS_PER_WINDOW = 28;
export const CHEST_LIFE_WINDOWS = 2; // a chest stays for two windows
export const windowOf = (now: number) => Math.floor(now / SPAWN_WINDOW_MS);

export interface Chest {
  key: string; // window:number
  window: number;
  item: string;
  x: number;
  z: number;
}

const weightOf = (item: Item) => RARITY[item.rarity].weight * (item.cap < 30 ? 0.6 : 1);
export function chestsFor(window: number): Chest[] {
  const rng = rngFrom(window * 2654435761);
  const total = ITEMS.reduce((n, i) => n + weightOf(i), 0);
  const area = ISLANDS.map((i) => i.r * i.r);
  const areaTotal = area.reduce((a, b) => a + b, 0);
  const out: Chest[] = [];
  for (let n = 0; out.length < CHESTS_PER_WINDOW && n < CHESTS_PER_WINDOW * 30; n++) {
    let r = rng() * areaTotal;
    let island = ISLANDS[0];
    for (let i = 0; i < ISLANDS.length; i++) {
      if ((r -= area[i]) <= 0) {
        island = ISLANDS[i];
        break;
      }
    }
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * island.r * 0.85;
    const x = island.x + Math.cos(a) * d;
    const z = island.z + Math.sin(a) * d;
    const spot = islandAt(x, z);
    if (!spot || spot.island.id !== island.id || !isLand(x, z) || groundHeight(x, z) < 0.2) continue;
    if (TOWNS.some((t) => Math.hypot(x - t.x, z - t.z) < TOWN_RADIUS)) continue;
    let pick = rng() * total;
    let item = ITEMS[0];
    for (const candidate of ITEMS) {
      if ((pick -= weightOf(candidate)) <= 0) {
        item = candidate;
        break;
      }
    }
    out.push({ key: `${window}:${out.length}`, window, item: item.id, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });
  }
  return out;
}
// The chests you can see right now.
export const activeChests = (now: number): Chest[] => {
  const w = windowOf(now);
  return Array.from({ length: CHEST_LIFE_WINDOWS }, (_, i) => chestsFor(w - i)).flat();
};
export const findChest = (key: string, now: number): Chest | null => activeChests(now).find((c) => c.key === key) ?? null;
