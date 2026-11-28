// The Player Fight arena: "Crystal Plaza", a big walled plaza with towers, ramps and bridges you can climb and shoot
// from, plus crates to jump onto. Shared by the game (browser) and the arena route (server).
// World units: x runs left-right, z front-back, y up.

export const ARENA_W = 80;
export const ARENA_D = 56;
export const FIGHT_MS = 5 * 60 * 1000; // when time runs out, the fighter with more health left wins (equal: a draw)

export const PLAYER_R = 0.6;
export const PLAYER_H = 2.4;
export const GRAVITY = 26;
export const JUMP_SPEED = 10.5; // about 2.1 units high: enough to hop onto a crate
export const STEP_UP = 0.7; // how high you can walk up without jumping (ramps are gentler than this)

export const BULLET_SPEED = 52;
export const BULLET_LIFE_S = 2.2; // about 115 units: far enough to snipe across the whole plaza
export const BULLET_R = 0.25;
// A hit is checked on both screens. The shooter's check is generous and the target's is fairly generous too; the
// server only counts a hit when both agree, so in practice what the target sees is what happens.
export const HIT_R_VICTIM = 1.1;
export const HIT_R_ATTACKER = 1.8;
export const AIM_ASSIST_RAD = 0.14; // a shot aimed this close (about 8 degrees) to the opponent snaps onto them
export const SHOT_FAN_RAD = 0.05; // normal shots fire three bullets, this far apart

export const MAX_SHOTS_SENT = 24;
export const MAX_HITS_SENT = 300;
export const MAX_HEIGHT = 20;

export type BlockKind = 'crate' | 'wall' | 'tower' | 'bridge';
export interface Block {
  x: number; // centre
  z: number;
  w: number;
  d: number;
  h: number; // height of the top; solid from the ground up
  kind: BlockKind;
}
// A slope: 0 high at one end, h high at the other. `dir` is the way it rises.
export type RampDir = '+x' | '-x' | '+z' | '-z';
export interface Ramp {
  x: number; // centre
  z: number;
  w: number; // size along x
  d: number; // size along z
  h: number;
  dir: RampDir;
}

export const ARENA_BLOCKS: Block[] = [
  // The great tower in the middle, and four corner nests.
  { x: 40, z: 28, w: 10, d: 10, h: 8, kind: 'tower' },
  { x: 14, z: 10, w: 8, d: 8, h: 5, kind: 'tower' },
  { x: 66, z: 10, w: 8, d: 8, h: 5, kind: 'tower' },
  { x: 14, z: 46, w: 8, d: 8, h: 5, kind: 'tower' },
  { x: 66, z: 46, w: 8, d: 8, h: 5, kind: 'tower' },
  // Bridges north and south of the middle.
  { x: 40, z: 6, w: 14, d: 3, h: 3, kind: 'bridge' },
  { x: 40, z: 50, w: 14, d: 3, h: 3, kind: 'bridge' },
  // Low crates: jump onto them for a better view.
  { x: 28, z: 22, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 52, z: 22, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 28, z: 34, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 52, z: 34, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 17, z: 28, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 63, z: 28, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 34, z: 14, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 46, z: 14, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 34, z: 42, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 46, z: 42, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 11, z: 21, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 11, z: 35, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 69, z: 21, w: 3, d: 3, h: 1.5, kind: 'crate' },
  { x: 69, z: 35, w: 3, d: 3, h: 1.5, kind: 'crate' },
  // Cover walls: too tall to hop, good to hide behind.
  { x: 22, z: 16, w: 1.5, d: 6, h: 3, kind: 'wall' },
  { x: 58, z: 16, w: 1.5, d: 6, h: 3, kind: 'wall' },
  { x: 22, z: 40, w: 1.5, d: 6, h: 3, kind: 'wall' },
  { x: 58, z: 40, w: 1.5, d: 6, h: 3, kind: 'wall' },
];

export const ARENA_RAMPS: Ramp[] = [
  // Up the great tower from all four sides.
  { x: 27, z: 28, w: 16, d: 4, h: 8, dir: '+x' },
  { x: 53, z: 28, w: 16, d: 4, h: 8, dir: '-x' },
  { x: 40, z: 17, w: 4, d: 12, h: 8, dir: '+z' },
  { x: 40, z: 39, w: 4, d: 12, h: 8, dir: '-z' },
  // Up each corner nest.
  { x: 24, z: 10, w: 12, d: 3.5, h: 5, dir: '-x' },
  { x: 56, z: 10, w: 12, d: 3.5, h: 5, dir: '+x' },
  { x: 24, z: 46, w: 12, d: 3.5, h: 5, dir: '-x' },
  { x: 56, z: 46, w: 12, d: 3.5, h: 5, dir: '+x' },
  // Onto the bridges.
  { x: 30, z: 6, w: 6, d: 3, h: 3, dir: '+x' },
  { x: 50, z: 6, w: 6, d: 3, h: 3, dir: '-x' },
  { x: 30, z: 50, w: 6, d: 3, h: 3, dir: '+x' },
  { x: 50, z: 50, w: 6, d: 3, h: 3, dir: '-x' },
];

export const SPAWN = { a: { x: 7, z: 28, yaw: Math.PI / 2 }, b: { x: 73, z: 28, yaw: -Math.PI / 2 } };

export interface ArenaShot {
  n: number; // counts up per player
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  k?: 's' | 'm' | 'b' | 'a';
  ab?: 0 | 1;
}
// Something a fighter did that can hurt the other one. The target's own screen works out whether it hits them.
//   k 's': a shot (x, y, z = where it starts, dx, dy, dz = direction). 'm': a close strike (y = the fighter's feet).
//   'b': a beam. 'a': an area (x, z = centre, y = the floor there; it goes off after the hero's delay).
//   ab 1 = the hero's ability, 0 = a normal shot.

export function rampHeightAt(r: Ramp, px: number, pz: number): number {
  const left = r.x - r.w / 2;
  const top = r.z - r.d / 2;
  let t: number;
  switch (r.dir) {
    case '+x': t = (px - left) / r.w; break;
    case '-x': t = 1 - (px - left) / r.w; break;
    case '+z': t = (pz - top) / r.d; break;
    default: t = 1 - (pz - top) / r.d;
  }
  return Math.max(0, Math.min(1, t)) * r.h;
}

// How high the floor is at a point (0 on the ground, up to a tower top or a point on a ramp).
export function surfaceHeightAt(x: number, z: number): number {
  let best = 0;
  for (const b of ARENA_BLOCKS) if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2 && b.h > best) best = b.h;
  for (const r of ARENA_RAMPS) {
    if (Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2) best = Math.max(best, rampHeightAt(r, x, z));
  }
  return best;
}

// Can a fighter of radius r, standing at height y, be at (x, z)? Anything taller than a step above their feet is a wall.
export function walkBlocked(x: number, z: number, y: number, r: number): boolean {
  if (x - r < 0 || z - r < 0 || x + r > ARENA_W || z + r > ARENA_D) return true;
  for (const b of ARENA_BLOCKS) {
    const nx = Math.max(b.x - b.w / 2, Math.min(x, b.x + b.w / 2));
    const nz = Math.max(b.z - b.d / 2, Math.min(z, b.z + b.d / 2));
    if ((x - nx) ** 2 + (z - nz) ** 2 < r * r && b.h > y + STEP_UP) return true;
  }
  for (const ramp of ARENA_RAMPS) {
    const nx = Math.max(ramp.x - ramp.w / 2, Math.min(x, ramp.x + ramp.w / 2));
    const nz = Math.max(ramp.z - ramp.d / 2, Math.min(z, ramp.z + ramp.d / 2));
    if ((x - nx) ** 2 + (z - nz) ** 2 < r * r && rampHeightAt(ramp, nx, nz) > y + STEP_UP) return true;
  }
  return false;
}

// Is a point (a bullet) inside solid ground, or out of the arena?
export function pointBlocked(x: number, y: number, z: number): boolean {
  if (x < 0 || z < 0 || x > ARENA_W || z > ARENA_D || y < 0 || y > 45) return true;
  return y < surfaceHeightAt(x, z);
}
