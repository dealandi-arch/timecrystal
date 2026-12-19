// Crystal Royale: a battle royale for up to 12 players in one room (joined with a code). Everyone has three lives,
// a ring closes in, and the last one standing wins. Pure rules and data, shared by the game and the server.

export const LIVES = 3;
export const MAX_HP = 100;
export const MAX_PLAYERS = 12;
export const COUNTDOWN_MS = 6000;
export const SAFE_MS = 3000; // after coming back, nothing can hurt you for this long
export const REGEN_AFTER_MS = 5000; // health comes back this long after the last hit...
export const REGEN_PER_S = 12; // ...this fast
export const GONE_MS = 20000; // no word from a player for this long in a match: they're out
export const LOBBY_GONE_MS = 25000; // ...and in the lobby: they've left

// ----- room codes: easy to read out (no 0/O or 1/I/L) -----
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
export function makeCode(random: () => number = Math.random): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]).join('');
}
export function cleanCode(raw: unknown): string | null {
  const code = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null;
}

// ----- weapons: the same for every hero, so the match is fair whoever you play -----
export type WeaponId = 'rifle' | 'smg' | 'scatter' | 'lance' | 'comet' | 'spark' | 'blade';
export interface Weapon {
  id: WeaponId;
  name: string;
  icon: string;
  blurb: string;
  color: string;
  damage: number; // per bullet
  head: number; // a headshot is worth this many times more
  fireMs: number;
  auto: boolean; // keeps firing while you hold
  mag: number; // 0 = never runs out
  reloadMs: number;
  pellets: number;
  spread: number; // radians
  range: number;
  kick: number; // how much it jumps
  zoom: number; // field of view while aiming
  blast?: { radius: number; speed: number }; // a flying shell that explodes
  speed: number; // how fast you run holding it
}
export const WEAPONS: Record<WeaponId, Weapon> = {
  rifle: { id: 'rifle', name: 'Shard Rifle', icon: '🔷', blurb: 'Steady at any distance.', color: '#67e8f9', damage: 14, head: 1.6, fireMs: 115, auto: true, mag: 30, reloadMs: 1600, pellets: 1, spread: 0.012, range: 180, kick: 0.006, zoom: 48, speed: 1 },
  smg: { id: 'smg', name: 'Pulse Stinger', icon: '🟣', blurb: 'Very fast, best up close.', color: '#c084fc', damage: 9, head: 1.4, fireMs: 65, auto: true, mag: 38, reloadMs: 1400, pellets: 1, spread: 0.034, range: 80, kick: 0.004, zoom: 58, speed: 1.1 },
  scatter: { id: 'scatter', name: 'Geode Scatter', icon: '🟠', blurb: 'Eight pieces at once. Deadly right next to you.', color: '#fb923c', damage: 11, head: 1.2, fireMs: 800, auto: false, mag: 6, reloadMs: 2000, pellets: 8, spread: 0.075, range: 38, kick: 0.03, zoom: 60, speed: 1.05 },
  lance: { id: 'lance', name: 'Prism Lance', icon: '🔺', blurb: 'One slow, exact shot. A headshot takes a whole life.', color: '#f472b6', damage: 68, head: 1.6, fireMs: 1250, auto: false, mag: 5, reloadMs: 2300, pellets: 1, spread: 0.001, range: 320, kick: 0.04, zoom: 20, speed: 0.92 },
  comet: { id: 'comet', name: 'Comet Launcher', icon: '☄️', blurb: 'Exploding shells. Aim at their feet.', color: '#facc15', damage: 62, head: 1, fireMs: 1050, auto: false, mag: 4, reloadMs: 2400, pellets: 1, spread: 0.004, range: 160, kick: 0.035, zoom: 56, blast: { radius: 5.5, speed: 62 }, speed: 0.92 },
  spark: { id: 'spark', name: 'Spark Pistol', icon: '✨', blurb: 'Your spare. Quick to aim.', color: '#a7f3d0', damage: 21, head: 1.7, fireMs: 230, auto: false, mag: 12, reloadMs: 1100, pellets: 1, spread: 0.01, range: 110, kick: 0.012, zoom: 52, speed: 1.08 },
  blade: { id: 'blade', name: 'Crystal Blade', icon: '🗡️', blurb: 'No bullets needed, and you run faster.', color: '#e2e8f0', damage: 48, head: 1, fireMs: 480, auto: true, mag: 0, reloadMs: 0, pellets: 1, spread: 0, range: 4.2, kick: 0, zoom: 72, speed: 1.22 },
};
export const PRIMARIES: WeaponId[] = ['rifle', 'smg', 'scatter', 'lance', 'comet'];
export const isPrimary = (id: unknown): id is WeaponId => PRIMARIES.includes(id as WeaponId);
// What a report of hits is worth: bullets that hit the body and the head, or a blast (weaker further from its middle).
export function damageOf(id: unknown, body: unknown, head: unknown, share: unknown = 1): number {
  const w = WEAPONS[id as WeaponId];
  if (!w) return 0;
  const whole = (v: unknown) => Math.max(0, Math.min(w.pellets, Math.floor(Number(v)) || 0));
  const h = whole(head);
  const b = Math.min(w.pellets - h, whole(body));
  const k = w.blast ? Math.max(0.35, Math.min(1, Number(share) || 0.35)) : 1;
  return Math.round((b * w.damage + h * w.damage * w.head) * k);
}

// ----- the ring -----
export interface Ring {
  r0: number; // at the start
  t0: number; // starts closing (ms into the match)
  t1: number; // closed completely
  dps: number; // what it does to you outside
}
export const ringFor = (radius: number, players: number): Ring => ({ r0: Math.round(radius * 1.05), t0: 40000, t1: 40000 + 120000 + players * 10000, dps: 9 });
// (the database works this out the same way, in royale_tick)
export const ringRadius = (ring: Ring, ms: number) => ring.r0 * (1 - Math.max(0, Math.min(1, (ms - ring.t0) / (ring.t1 - ring.t0))));

// ----- which stage: the votes decide; a tie (or nobody voting) is settled at random -----
export function pickStage<T extends string>(votes: (T | null | undefined)[], all: readonly T[], random: () => number = Math.random): { stage: T; tied: T[] } {
  const count = new Map<T, number>();
  for (const v of votes) if (v && all.includes(v)) count.set(v, (count.get(v) ?? 0) + 1);
  const most = Math.max(0, ...count.values());
  const tied = all.filter((s) => (count.get(s) ?? 0) === most);
  return { stage: tied[Math.floor(random() * tied.length)], tied };
}
