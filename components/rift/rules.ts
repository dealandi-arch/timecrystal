import { toLevelDef } from '../rpg/customLevels';
import type { LevelDef, Point } from '../rpg/levels';
import type { PerkKind, PerkValues } from '../rpg/perks';
import type { WeaponDef } from '../rpg/weapons';
import { seededRandom } from '../kdv/engine';

// Rift Run: endless floors that get harder. Clear one, choose a boon, go deeper. One knockout ends the run.
// Floors are built from the run's seed, so the server can build the very same floor to check your clear.

export const RIFT_ID_BASE = 900000; // far from every real level id
export const isBossFloor = (floor: number) => floor % 5 === 0;
export const enemyCount = (floor: number) => {
  const crowd = Math.min(20, 3 + Math.floor((floor - 1) * 0.75));
  return isBossFloor(floor) ? Math.max(3, Math.ceil(crowd / 2)) : crowd;
};
export const enemyHealth = (floor: number) => 1 + Math.floor((floor - 1) / 3);
// Enemies get quicker the deeper you go (1 = normal).
export const enemyPace = (floor: number) => Math.min(2.2, 1 + (floor - 1) * 0.035);

const COLS = 15;
const ROWS = 10;
const START: Point = { x: 1, y: ROWS - 2 };
const key = (p: Point) => `${p.x},${p.y}`;

function reachableFrom(grid: string[][], from: Point): Point[] {
  const seen = new Set([key(from)]);
  const out = [from];
  for (let i = 0; i < out.length; i++) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { x: out[i].x + dx, y: out[i].y + dy };
      if (grid[next.y]?.[next.x] !== '.' || seen.has(key(next))) continue;
      seen.add(key(next));
      out.push(next);
    }
  }
  return out;
}

export function buildFloor(seed: number, floor: number): LevelDef {
  const random = seededRandom((seed ^ Math.imul(floor, 2654435761)) >>> 0 || 1);
  const int = (n: number) => Math.floor(random() * n);
  const grid = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? '#' : '.')));
  // short walls and pillars
  for (let w = 0; w < 5 + int(5); w++) {
    let x = 2 + int(COLS - 4);
    let y = 2 + int(ROWS - 4);
    const across = random() < 0.5;
    for (let i = 0; i < 1 + int(4); i++) {
      if (x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1 && Math.abs(x - START.x) + Math.abs(y - START.y) > 2) grid[y][x] = '#';
      if (across) x++;
      else y++;
    }
  }
  // anywhere the walls cut off is filled in
  const open = reachableFrom(grid, START);
  const kept = new Set(open.map(key));
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (grid[y][x] === '.' && !kept.has(`${x},${y}`)) grid[y][x] = '#';

  const far = open.filter((p) => Math.abs(p.x - START.x) + Math.abs(p.y - START.y) >= 5);
  const pool = [...(far.length >= 24 ? far : open.filter((p) => key(p) !== key(START)))];
  const take = (): Point => pool.splice(int(pool.length), 1)[0];
  const crystalPath: Point[] = [];
  for (let i = 0; i < 4 && pool.length; i++) crystalPath.push(take());
  const enemies: { x: number; y: number; hp: number }[] = [];
  const wanted = enemyCount(floor);
  for (let i = 0; i < wanted && pool.length; i++) {
    const hp = enemyHealth(floor) * (isBossFloor(floor) && i === 0 ? 5 : 1);
    enemies.push({ ...take(), hp });
  }
  const level = toLevelDef(RIFT_ID_BASE + floor, `Rift · Floor ${floor}`, '2d', { rows: grid.map((r) => r.join('')), dark: grid.map((r) => '.'.repeat(r.length)), start: START, enemies, crystalPath });
  return { ...level, id: RIFT_ID_BASE + floor, isBoss: isBossFloor(floor), themeIndex: (floor - 1) % 10 };
}

// ----- boons -----
export type BoonId = 'might' | 'swift' | 'haste' | 'heart' | 'ward' | 'velocity' | 'barrier' | 'regrowth' | 'drain' | 'thorns' | 'frost' | 'phoenix' | 'luck';

export interface Boon {
  id: BoonId;
  name: string;
  icon: string;
  desc: string;
  rare: boolean;
  max: number; // how many times it can be taken
}

export const BOONS: Boon[] = [
  { id: 'might', name: 'Crystal Might', icon: '⚔️', desc: 'All your attacks hit 30% harder.', rare: false, max: Infinity },
  { id: 'swift', name: 'Quick Feet', icon: '👟', desc: 'Move 8% faster.', rare: false, max: 6 },
  { id: 'haste', name: 'Time Haste', icon: '⏩', desc: 'Attack 12% more often.', rare: false, max: Infinity },
  { id: 'heart', name: 'Spare Heart', icon: '❤️', desc: '2 more health.', rare: false, max: Infinity },
  { id: 'ward', name: 'Long Ward', icon: '🛡️', desc: 'Half a second more protection after you’re hit.', rare: false, max: 4 },
  { id: 'velocity', name: 'Swift Shots', icon: '💨', desc: 'Your shots fly 25% faster.', rare: false, max: 4 },
  { id: 'barrier', name: 'Barrier', icon: '🔵', desc: 'A barrier blocks one hit, then recharges. Take it again to recharge faster.', rare: true, max: 3 },
  { id: 'regrowth', name: 'Regrowth', icon: '🌿', desc: 'Slowly heal. Take it again to heal faster.', rare: true, max: 3 },
  { id: 'drain', name: 'Life Drain', icon: '🩸', desc: 'Heal 1 for every few enemies you beat.', rare: true, max: 3 },
  { id: 'thorns', name: 'Thorns', icon: '🌵', desc: 'Enemies that touch you take damage.', rare: true, max: 4 },
  { id: 'frost', name: 'Frost Touch', icon: '❄️', desc: 'Enemies that touch you are stunned.', rare: true, max: 3 },
  { id: 'phoenix', name: 'Phoenix Feather', icon: '🔥', desc: 'Once on every floor, survive a fatal hit.', rare: true, max: 2 },
  { id: 'luck', name: 'Lucky Strike', icon: '🍀', desc: '12% more chance to hit twice as hard.', rare: true, max: 4 },
];
export const BOON_BY_ID = new Map(BOONS.map((b) => [b.id, b]));
export const countOf = (boons: string[], id: BoonId) => boons.filter((b) => b === id).length;

// Three different boons to choose from. Rare ones turn up less often, but a boss floor always offers one.
export function offerBoons(owned: string[], floor: number, random: () => number = Math.random): BoonId[] {
  const pool = BOONS.filter((b) => countOf(owned, b.id) < b.max);
  const out: BoonId[] = [];
  const draw = (from: Boon[]) => {
    let r = random() * from.reduce((n, b) => n + (b.rare ? 1 : 3), 0);
    let i = 0;
    while (i < from.length - 1 && (r -= from[i].rare ? 1 : 3) > 0) i++;
    out.push(from[i].id);
    pool.splice(pool.indexOf(from[i]), 1);
  };
  if (isBossFloor(floor) && pool.some((b) => b.rare)) draw(pool.filter((b) => b.rare));
  while (out.length < 3 && pool.length) draw([...pool]);
  return out;
}

interface Stats {
  maxHp: number;
  moveMs: number;
  attackCooldownMs: number;
  invulnS: number;
  bulletSpeed: number;
}
export function boonStats<T extends Stats>(stats: T, boons: string[]): T {
  const n = (id: BoonId) => countOf(boons, id);
  return {
    ...stats,
    maxHp: stats.maxHp + 2 * n('heart'),
    moveMs: Math.max(60, stats.moveMs * Math.pow(0.92, n('swift'))),
    attackCooldownMs: Math.max(60, stats.attackCooldownMs * Math.pow(0.88, n('haste'))),
    invulnS: stats.invulnS + 0.5 * n('ward'),
    bulletSpeed: stats.bulletSpeed * (1 + 0.25 * n('velocity')),
  };
}

// `signature` weapons carry their own recharge time; the basic attack uses the hero's.
export function boonWeapon(weapon: WeaponDef, boons: string[]): WeaponDef {
  const might = 1 + 0.3 * countOf(boons, 'might');
  const haste = Math.pow(0.88, countOf(boons, 'haste'));
  return { ...weapon, damage: weapon.damage * might, cooldownMs: weapon.cooldownMs * haste };
}

export function boonPerks(perks: PerkValues, boons: string[]): PerkValues {
  const out: PerkValues = { ...perks };
  const n = (id: BoonId) => countOf(boons, id);
  // for these, a smaller number is better
  const faster = (kind: PerkKind, value: number) => (out[kind] = Math.min(out[kind] ?? Infinity, value));
  const stronger = (kind: PerkKind, value: number) => (out[kind] = (out[kind] ?? 0) + value);
  if (n('barrier')) faster('shield', [14, 10, 7][n('barrier') - 1]);
  if (n('regrowth')) faster('regen', [12, 8, 5][n('regrowth') - 1]);
  if (n('drain')) faster('vampire', [5, 3, 2][n('drain') - 1]);
  if (n('thorns')) stronger('thorns', n('thorns') * 1.5);
  if (n('frost')) stronger('stunTouch', n('frost') * 1.2);
  if (n('phoenix')) out.revive = Math.max(out.revive ?? 0, n('phoenix') > 1 ? 1 : 0.5);
  if (n('luck')) out.crit = Math.min(0.9, (out.crit ?? 0) + 0.12 * n('luck'));
  return out;
}

// ----- rewards -----
export const SHARDS_PER_FLOOR = 1;
export const SHARDS_PER_BOSS_FLOOR = 3;
export const MAX_RIFT_SHARDS_PER_DAY = 30;
export const floorShards = (floor: number) => (isBossFloor(floor) ? SHARDS_PER_BOSS_FLOOR : SHARDS_PER_FLOOR);
