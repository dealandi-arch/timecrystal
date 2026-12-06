import { ISLANDS, TOWNS } from './atlas';
import { MONSTER_BY_ID, SPAWNS } from './monsters';

// The world's economy and growth, shared by the game and the server (no drawing, so it can be tested).
//   Coins 🪙: earned with XP, spent at the shop, the blacksmith and on the (very expensive) boat.
//   Mastery Crystals 💠: the new currency. Earned when a hero's mastery rises, from bounties and the secret quest.
//   Spent on mastery arts (new ways to attack) and on changing the hero you play in the world.

export const COINS_PER_XP = 1 / 3;
export const START_CRYSTALS = 5;

// ----- the shop -----
export interface Ware {
  id: 'potion' | 'tonic' | 'elixir' | 'bomb' | 'boat';
  name: string;
  icon: string;
  price: number;
  blurb: string;
}
export const SHOP: Ware[] = [
  { id: 'potion', name: 'Health Potion', icon: '🧪', price: 25, blurb: 'Heals half your health at once.' },
  { id: 'tonic', name: 'Swift Tonic', icon: '🥤', price: 35, blurb: 'Run 50% faster for 15 seconds.' },
  { id: 'elixir', name: 'Wisdom Elixir', icon: '⚗️', price: 60, blurb: '50% more XP for a minute.' },
  { id: 'bomb', name: 'Fire Bomb', icon: '💣', price: 45, blurb: 'Throws a bomb that blasts everything near you.' },
  // Sold only by Navigators, for a ridiculous price. Launch it from the water: it races across the sea and is used up
  // when you reach land. One voyage, one boat.
  { id: 'boat', name: 'Voyage Boat', icon: '⛵', price: 50000, blurb: 'One voyage: launch it in the water and race across the sea. It’s gone when you reach land.' },
];
export const WARE_BY_ID = new Map(SHOP.map((w) => [w.id, w]));
export const MAX_STACK = 20;
export const stackLimit = (ware: string) => (ware === 'boat' ? 1 : MAX_STACK);
export const SHOP_WARES = SHOP.filter((w) => w.id !== 'boat');
export const BOAT_SPEED = 30;

// ----- the blacksmith -----
export const MAX_SMITH = 10;
export const smithCost = (level: number) => Math.round(80 * Math.pow(level + 1, 1.6));
export const smithBonus = (level: number) => 1 + 0.06 * Math.min(MAX_SMITH, Math.max(0, level));

// ----- flying: everyone can fly while they have energy -----
export const FLIGHT = { energy: 100, drain: 14, glideDrain: 4, refill: 30, lift: 9, speed: 1.7, ceiling: 70 };
// a little more energy for agility
export const maxEnergy = (agility = 0) => FLIGHT.energy + Math.min(100, agility * 2);

// ----- bounties: one a day from each town -----
export const DAY_MS = 86400000;
export const dayOf = (now: number) => Math.floor(now / DAY_MS);
export interface Bounty {
  town: string;
  day: number;
  monster: string;
  need: number;
  coins: number;
  xp: number;
  crystals: number;
}
export function bountyFor(townId: string, day: number): Bounty | null {
  const town = TOWNS.find((t) => t.id === townId);
  if (!town) return null;
  // a monster that lives on the town's island (or the nearest island that has any)
  const local = SPAWNS.filter((s) => s.island === town.island && s.kind !== 'warden');
  const pool = local.length ? local : [...SPAWNS].filter((s) => s.kind !== 'warden').sort((a, b) => Math.hypot(a.x - town.x, a.z - town.z) - Math.hypot(b.x - town.x, b.z - town.z)).slice(0, 10);
  const kinds = [...new Set(pool.map((s) => s.kind))].sort();
  let h = day * 2654435761 + town.id.length * 97;
  for (const ch of town.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const monster = kinds[h % kinds.length];
  const m = MONSTER_BY_ID.get(monster)!;
  const need = 4 + (h % 7);
  return { town: townId, day, monster, need, coins: Math.round(need * (12 + m.level * 2)), xp: Math.round(need * m.xp * 0.6), crystals: 1 + Math.floor(m.level / 15) };
}

// ----- stat points: three to spend at every level -----
export type StatId = 'power' | 'vitality' | 'agility' | 'focus';
export const STATS: { id: StatId; name: string; icon: string; blurb: string }[] = [
  { id: 'power', name: 'Power', icon: '💪', blurb: '+2% damage per point.' },
  { id: 'vitality', name: 'Vitality', icon: '❤️', blurb: '+6 health per point.' },
  { id: 'agility', name: 'Agility', icon: '💨', blurb: '+0.6% speed per point (up to +45%).' },
  { id: 'focus', name: 'Focus', icon: '✨', blurb: 'Your special recharges 0.8% faster and hits 2.5% harder per point.' },
];
export const POINTS_PER_LEVEL = 3;
export type Stats = Record<StatId, number>;
export const emptyStats = (): Stats => ({ power: 0, vitality: 0, agility: 0, focus: 0 });
// Stat points: 3 for every level, 1 more for every 15 monsters you beat, and extra from raid bosses.
export const KILLS_PER_POINT = 15;
export const totalKills = (monsters: Record<string, number> | undefined) => Object.values(monsters ?? {}).reduce((n, k) => n + (Number(k) || 0), 0);
export const pointsFor = (level: number, kills = 0, bonus = 0) => Math.max(0, level - 1) * POINTS_PER_LEVEL + Math.floor(Math.max(0, kills) / KILLS_PER_POINT) + Math.max(0, bonus);
export const spent = (s: Partial<Stats>) => (s.power ?? 0) + (s.vitality ?? 0) + (s.agility ?? 0) + (s.focus ?? 0);
export function cleanStats(raw: unknown, points: number): Stats | null {
  const s = (raw ?? {}) as Record<string, unknown>;
  const out = emptyStats();
  for (const id of Object.keys(out) as StatId[]) {
    const n = Number(s[id] ?? 0);
    if (!Number.isInteger(n) || n < 0 || n > 1000) return null;
    out[id] = n;
  }
  return spent(out) <= points ? out : null;
}
export function statBonus(s: Partial<Stats>) {
  return {
    damage: 1 + 0.02 * (s.power ?? 0),
    hp: 6 * (s.vitality ?? 0),
    speed: 1 + Math.min(0.45, 0.006 * (s.agility ?? 0)),
    skillCooldown: Math.max(0.5, 1 - 0.008 * (s.focus ?? 0)),
    skillDamage: 1 + 0.025 * (s.focus ?? 0),
  };
}

// ----- mastery: the more you fight with a hero, the more they can learn -----
export const MASTERY_LEVELS = [0, 300, 900, 2000, 4000, 7000, 11000, 17000, 25000, 36000, 50000];
export const MAX_MASTERY = MASTERY_LEVELS.length - 1;
export function masteryLevel(points: number): number {
  let l = 0;
  while (l < MAX_MASTERY && points >= MASTERY_LEVELS[l + 1]) l++;
  return l;
}
// crystals for reaching a mastery level (each level pays its own number)
export const crystalsForMastery = (level: number) => level;

// Proficiency is how the game shows a hero's mastery: a rank per hero, earned by beating things with that hero. Every
// rank makes that hero hit 4% harder in the island world.
export const PROFICIENCY = ['Untrained', 'Novice', 'Apprentice', 'Adept', 'Skilled', 'Expert', 'Veteran', 'Elite', 'Master', 'Grandmaster', 'Legend'];
export const PROFICIENCY_ICON = ['▫️', '🥉', '🥈', '🥇', '🔷', '🔶', '💎', '👑', '🌟', '🌌', '🔥'];
export const proficiencyBonus = (points: number) => 1 + 0.04 * masteryLevel(points);
// What beating things is worth, on top of the XP itself
export const PROFICIENCY_FOR = {
  kill: (monsterLevel: number) => 5 + monsterLevel * 3, // every monster
  firstOfKind: 150, // a new page in your monster book
  warden: 3000, // the Secret Isle's guardian
  bounty: (xp: number) => xp * 2,
  relic: 800,
  secret: 5000,
  pvpHit: 12, // a hit on another player with PvP on
};
// Proficiency from monsters can't be more than three times the XP you earned with them, so made-up kills earn nothing.
export function proficiencyFromKills(kills: Record<string, number>, levelOf: (id: string) => number | undefined, before: Record<string, number>, xpGain: number): number {
  let points = 0;
  for (const [id, n] of Object.entries(kills)) {
    const level = levelOf(id);
    if (level === undefined || n <= 0) continue;
    points += n * PROFICIENCY_FOR.kill(level);
    if (id === 'warden') points += n * PROFICIENCY_FOR.warden;
    if (!(before[id] > 0)) points += PROFICIENCY_FOR.firstOfKind;
  }
  return Math.min(points, Math.max(0, xpGain) * 3);
}
export type ArtId = 'twin' | 'wide' | 'overdrive' | 'afterimage' | 'ultimate';
export const ARTS: { id: ArtId; name: string; icon: string; needs: number; cost: number; blurb: string }[] = [
  { id: 'twin', name: 'Twin Cast', icon: '♊', needs: 2, cost: 3, blurb: 'Your special goes off twice.' },
  { id: 'wide', name: 'Wide Reach', icon: '↔️', needs: 4, cost: 5, blurb: 'Your special reaches 50% further and fires extra shots.' },
  { id: 'overdrive', name: 'Overdrive', icon: '⚡', needs: 6, cost: 7, blurb: 'Your special recharges 30% faster.' },
  { id: 'afterimage', name: 'Afterimage', icon: '👥', needs: 8, cost: 9, blurb: 'Your normal attack fires three shots in a fan.' },
  { id: 'ultimate', name: 'Ultimate', icon: '🌟', needs: 10, cost: 14, blurb: 'Your special hits twice as hard, with a giant effect.' },
];
export const ART_BY_ID = new Map(ARTS.map((a) => [a.id, a]));

// ----- changing the hero you play in the world costs crystals -----
export const SWITCH_COST = 3;

// ----- the secret quest -----
export const SECRET_REWARD = { crystals: 25, coins: 1500 };

export { ISLANDS };
