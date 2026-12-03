// The open world: one island to explore and fight on for XP. Nothing here draws anything, so the rules can be tested.

export const ISLAND_RADIUS = 60;
export const VILLAGE = { x: 0, z: 40, radius: 9 }; // the safe spot: you wake up here, nothing attacks you here

// The island's ground: a gentle beach ring, grassy hills, and a mountain in the middle.
export function groundHeight(x: number, z: number): number {
  const d = Math.hypot(x, z);
  if (d > ISLAND_RADIUS) return -2.5;
  const shore = Math.min(1, (ISLAND_RADIUS - d) / 9); // 0 at the water's edge, 1 inland
  const hills = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 1.1 + Math.sin(x * 0.05 + z * 0.07) * 0.8;
  const mountain = Math.max(0, 1 - d / 30) ** 1.6 * 15;
  const village = Math.max(0, 1 - Math.hypot(x - VILLAGE.x, z - VILLAGE.z) / 14); // flattened for the village
  return shore * (2.4 + hills * (1 - village * 0.9)) + mountain - 0.3 + (1 - shore) * -2.2;
}

export type Zone = 'village' | 'beach' | 'forest' | 'summit' | 'sea';
export function zoneAt(x: number, z: number): Zone {
  const d = Math.hypot(x, z);
  if (d > ISLAND_RADIUS) return 'sea';
  if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.radius) return 'village';
  if (d < 20) return 'summit';
  if (d < 43) return 'forest';
  return 'beach';
}

export interface Kind {
  id: string;
  name: string;
  zone: Zone;
  level: number;
  hp: number;
  damage: number;
  speed: number;
  size: number;
  color: string;
  eye: string;
  count: number;
  xp: number;
}
export const KINDS: Kind[] = [
  { id: 'crab', name: 'Reef Crab', zone: 'beach', level: 1, hp: 40, damage: 4, speed: 2.4, size: 0.9, color: '#ef4444', eye: '#fff', count: 12, xp: 14 },
  { id: 'slime', name: 'Moss Slime', zone: 'forest', level: 6, hp: 140, damage: 10, speed: 3, size: 1.2, color: '#22c55e', eye: '#052e16', count: 14, xp: 36 },
  { id: 'wolf', name: 'Glade Wolf', zone: 'forest', level: 9, hp: 260, damage: 15, speed: 4.4, size: 1.1, color: '#94a3b8', eye: '#facc15', count: 8, xp: 60 },
  { id: 'golem', name: 'Peak Golem', zone: 'summit', level: 14, hp: 700, damage: 28, speed: 2.2, size: 2, color: '#78716c', eye: '#38bdf8', count: 7, xp: 150 },
];
export const RESPAWN_S = 9;

// Where each enemy of a kind starts: spread across its zone, never in the village, the same every time.
export function spawnPoints(kind: Kind): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  let n = kind.id.length * 17 + kind.level;
  const next = () => {
    n = (n * 1103515245 + 12345) & 0x7fffffff;
    return n / 0x7fffffff;
  };
  for (let tries = 0; out.length < kind.count && tries < 4000; tries++) {
    const angle = next() * Math.PI * 2;
    const dist = Math.sqrt(next()) * (ISLAND_RADIUS - 4);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (zoneAt(x, z) === kind.zone && groundHeight(x, z) > 0.1 && out.every((p) => Math.hypot(p.x - x, p.z - z) > 4.5)) out.push({ x, z });
  }
  return out;
}

// ----- levels -----
export const MAX_WORLD_LEVEL = 60;
export const xpToReach = (level: number) => Math.round(60 * (level - 1) ** 1.9); // total XP needed for a level
export function levelFromXp(xp: number): number {
  let level = 1;
  while (level < MAX_WORLD_LEVEL && xp >= xpToReach(level + 1)) level++;
  return level;
}
export const playerMaxHp = (level: number) => 100 + (level - 1) * 14;
// Hero power scales it a little: stronger heroes (by OVRL at their level) hit a bit harder.
export const playerDamage = (level: number, heroPower = 1) => Math.round((10 + (level - 1) * 3.2) * heroPower);
export const skillDamage = (level: number, heroPower = 1) => Math.round(playerDamage(level, heroPower) * 2.6);
export const SKILL_COOLDOWN_S = 6;
export const SKILL_RADIUS = 8;
export const ATTACK_REACH = 3.4;
export const ATTACK_COOLDOWN_S = 0.45;

// What a kill is worth: a lot less when you're far above the enemy, so you can't farm crabs for ever.
export function xpFor(kind: Kind, playerLevel: number): number {
  const gap = playerLevel - kind.level;
  const share = gap <= 2 ? 1 : Math.max(0.1, 1 - (gap - 2) * 0.15);
  return Math.max(1, Math.round(kind.xp * share));
}

// ----- saving XP -----
// The server only believes so much XP so quickly: the best kill is worth 150 and takes a few seconds, even at full power.
export const MAX_XP_PER_SECOND = 120;
export const MAX_XP_PER_CLAIM = 12000;
export function allowedGain(claimed: unknown, secondsSinceLast: number): number {
  const asked = Math.floor(Number(claimed));
  if (!Number.isFinite(asked) || asked <= 0) return 0;
  return Math.min(asked, MAX_XP_PER_CLAIM, Math.floor(Math.max(0, secondsSinceLast) * MAX_XP_PER_SECOND) + 1500);
}
