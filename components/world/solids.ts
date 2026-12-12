import { LANDMARKS, SKY_ISLAND, TOWNS, groundHeight } from './atlas';
import { SKY_FLOOR, SKY_TILE } from './specials';
import { QUIRK_BLOCKS } from './quirks';
import { houseHeight, layoutOf } from './townLayout';

// Things in the world you can bump into, jump onto and climb: houses, the landmarks (pyramid steps, temple, baobab,
// lighthouse…) and town fire pits. Each is a box. Walking into one stops you unless you're high enough to step on it,
// so you climb by jumping from step to step. Steep cliffs in the ground work the same way.

export interface Solid {
  x: number;
  z: number;
  hw: number; // half width (local x)
  hd: number; // half depth (local z)
  yaw: number;
  bottom: number;
  top: number;
}

export const STEP = 0.55; // you walk up anything this high without jumping
export const BODY = 1.7; // how tall you are, for bumping your head
export const RADIUS = 0.45;
export const JUMP_SPEED = 11; // a jump reaches about 2.3 high: enough for one pyramid step
export const GRAVITY = 26;
export const CLIFF = 1.3; // ground that rises more than this per unit is a cliff you must jump up

// [width, height, depth, centre height, x, z] relative to the landmark, matching builders.buildLandmark
const LANDMARK_BOXES: Record<string, [number, number, number, number, number?, number?][]> = {
  lighthouse: [[3, 6, 3, 3], [3.4, 0.7, 3.4, 6.3]],
  pyramid: Array.from({ length: 8 }, (_, i) => [34 - i * 4, 2.2, 34 - i * 4, 1.1 + i * 2.2] as [number, number, number, number]),
  baobab: [[5, 9, 5, 4.5], [14, 2, 14, 10], [9, 1.6, 9, 11.8]],
  spire: Array.from({ length: 7 }, (_, i) => [8 - i, 4, 8 - i, 2 + i * 4] as [number, number, number, number]),
  temple: [[18, 2, 18, 1], [12, 6, 12, 5], [14, 1, 14, 8.5], [2, 5, 2, 11, 6, 6], [2, 5, 2, 11, -6, -6]],
  shipwreck: [[14, 3, 5, 1.4]],
  sakura: [[3, 9, 3, 4.5], [15, 4, 15, 11], [10, 3, 10, 14], [6, 2, 6, 16]],
  arch: [[5, 16, 7, 8, -9], [5, 16, 7, 8, 9], [23, 5, 7, 17.5]],
};
// Stepping-stone blocks up the tall ones (each one jump higher than the last), drawn by builders.buildLandmark.
export const CLIMB_BLOCKS: Record<string, [number, number, number, number, number, number][]> = {
  // [width, height, depth, centre height, x, z]
  temple: [[2, 2, 2, 3, -4, 7.5], [2, 4, 2, 4, -1.5, 7.5], [2, 6, 2, 5, 1, 7.5]], // columns rising from the front ledge
  baobab: [[2, 1, 2, 1.5, 8, -4], [2, 1, 2, 3.5, 8, -2], [2, 1, 2, 5.5, 8, 0], [2, 1, 2, 7.5, 8, 2], [2, 1, 2, 9.5, 8, 4]],
  sakura: [[2, 1, 2, 1.5, 9, 0], [2, 1, 2, 3.5, 9, 2.5], [2, 1, 2, 5.5, 9, 5], [2, 1, 2, 7.5, 9, 7.5], [2, 1, 2, 9.5, 7, 9.5], [2, 1, 2, 11.5, 4.5, 9.5]],
  lighthouse: [[1.6, 1.6, 1.6, 0.8, 2.4, 0], [1.6, 1.6, 1.6, 2.6, 2.4, 1.6], [1.6, 1.6, 1.6, 4.4, 0.8, 2.4]],
  pyramid: [[2, 2, 2, 1, 0, 19]], // a first step up from the sand
};
for (const [kind, extra] of Object.entries(CLIMB_BLOCKS)) {
  const have = LANDMARK_BOXES[kind];
  for (const b of extra) if (!have.some((h) => h.length === b.length && h.every((v, i) => v === b[i]))) have.push(b);
}

function build(): Solid[] {
  const out: Solid[] = [];
  for (const t of TOWNS) {
    t.houses.forEach((h, i) => {
      const hy = groundHeight(h.x, h.z);
      out.push({ x: h.x, z: h.z, hw: 2.5, hd: 2.5, yaw: h.yaw, bottom: hy - 1, top: hy + houseHeight(t, i) });
    });
    // the town's fountain, well, walls, pier, lighthouse…
    for (const f of layoutOf(t)) if (f.solid && f.kind !== 'road') out.push({ x: f.x, z: f.z, hw: f.w / 2, hd: f.d / 2, yaw: f.yaw, bottom: f.kind === 'pier' ? f.y - 3 : f.y - 1, top: f.y + f.h });
  }
  // the floating island: a floor of solid blocks high in the sky
  for (const tile of SKY_FLOOR) out.push({ x: tile.x, z: tile.z, hw: SKY_TILE / 2 + 0.05, hd: SKY_TILE / 2 + 0.05, yaw: 0, bottom: SKY_ISLAND.top - 5, top: SKY_ISLAND.top });
  // the strange things on strange islands: floating rocks, mushrooms, gear towers, candy canes, ice sculptures
  for (const b of QUIRK_BLOCKS) out.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.w / 2, yaw: 0, bottom: b.bottom, top: b.bottom + b.h });
  for (const l of LANDMARKS) {
    const y = groundHeight(l.x, l.z);
    for (const [w, hgt, d, cy, ox = 0, oz = 0] of LANDMARK_BOXES[l.kind] ?? []) {
      out.push({ x: l.x + ox, z: l.z + oz, hw: w / 2, hd: d / 2, yaw: 0, bottom: y + cy - hgt / 2 - (cy - hgt / 2 <= 0.01 ? 1 : 0), top: y + cy + hgt / 2 });
    }
  }
  return out;
}
export const SOLIDS = build();

const CELL = 40;
const grid = new Map<string, Solid[]>();
for (const s of SOLIDS) {
  const r = Math.hypot(s.hw, s.hd) + RADIUS;
  for (let cx = Math.floor((s.x - r) / CELL); cx <= Math.floor((s.x + r) / CELL); cx++)
    for (let cz = Math.floor((s.z - r) / CELL); cz <= Math.floor((s.z + r) / CELL); cz++) {
      const k = `${cx},${cz}`;
      const list = grid.get(k);
      if (list) list.push(s);
      else grid.set(k, [s]);
    }
}
const near = (x: number, z: number) => grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];

function inside(s: Solid, x: number, z: number, pad: number) {
  const dx = x - s.x;
  const dz = z - s.z;
  const c = Math.cos(s.yaw);
  const sn = Math.sin(s.yaw);
  const lx = dx * c - dz * sn;
  const lz = dx * sn + dz * c;
  return Math.abs(lx) <= s.hw + pad && Math.abs(lz) <= s.hd + pad;
}

// The floor under you at (x, z) when your feet are at y: the ground, or the top of something you're standing on.
export function floorAt(x: number, z: number, y: number): number {
  let floor = groundHeight(x, z);
  for (const s of near(x, z)) if (s.top > floor && s.top <= y + STEP && inside(s, x, z, RADIUS * 0.6)) floor = s.top;
  return floor;
}

// Whether a body with feet at y can stand at (x, z): not inside a box (unless it's on top of it) and not walking
// straight up a cliff from (fromX, fromZ).
export function blockedAt(x: number, z: number, y: number, fromX: number, fromZ: number): boolean {
  for (const s of near(x, z)) if (s.top > y + STEP && s.bottom < y + BODY && inside(s, x, z, RADIUS)) return true;
  const g = groundHeight(x, z);
  const step = Math.max(0.05, Math.hypot(x - fromX, z - fromZ));
  return g > y + STEP && (g - groundHeight(fromX, fromZ)) / step > CLIFF;
}

// The lowest thing overhead (the underside of a canopy or roof) above feet at y, or Infinity.
export function headroom(x: number, z: number, y: number): number {
  let roof = Infinity;
  for (const s of near(x, z)) if (s.bottom > y + STEP && s.bottom < roof && inside(s, x, z, RADIUS * 0.6)) roof = s.bottom;
  return roof;
}

// Walking and jumping, one frame. A jump pressed a moment before you land, or a moment after you step off an edge,
// still counts, so climbing from step to step feels fair.
export interface Body {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  coyote: number; // seconds since leaving the ground in which a jump still works
  buffer: number; // seconds a jump press waits for you to land
}
export const newBody = (x: number, z: number): Body => ({ x, z, y: floorAt(x, z, 999), vy: 0, grounded: true, coyote: 0, buffer: 0 });
export function stepBody(b: Body, dx: number, dz: number, jumpPressed: boolean, dt: number, opts: { jumpSpeed?: number; minFloor?: number; gravity?: number } = {}): { jumped: boolean; bumped: boolean } {
  const moved = slide(b.x, b.z, b.y, dx, dz);
  b.x = moved.x;
  b.z = moved.z;
  if (jumpPressed) b.buffer = 0.15;
  let jumped = false;
  if (b.buffer > 0 && (b.grounded || b.coyote > 0)) {
    b.vy = opts.jumpSpeed ?? JUMP_SPEED;
    b.grounded = false;
    b.coyote = 0;
    b.buffer = 0;
    jumped = true;
  }
  b.buffer -= dt;
  b.coyote -= dt;
  const before = b.y;
  b.vy -= GRAVITY * (opts.gravity ?? 1) * dt;
  b.y += b.vy * dt;
  if (b.vy > 0) {
    const roof = headroom(b.x, b.z, before);
    if (b.y + BODY > roof) {
      b.y = roof - BODY;
      b.vy = 0;
    }
  }
  const floor = Math.max(floorAt(b.x, b.z, Math.max(before, b.y)), opts.minFloor ?? -Infinity);
  if (b.vy <= 0 && (b.y <= floor || (b.grounded && b.y - floor < STEP))) {
    // landed, or walking down a slope or off a low step
    b.y = floor;
    b.vy = 0;
    b.grounded = true;
    b.coyote = 0.12;
  } else b.grounded = false;
  return { jumped, bumped: moved.bumped };
}

// Move from (x, z) by (dx, dz), sliding along walls rather than stopping dead.
export function slide(x: number, z: number, y: number, dx: number, dz: number): { x: number; z: number; bumped: boolean } {
  if (!blockedAt(x + dx, z + dz, y, x, z)) return { x: x + dx, z: z + dz, bumped: false };
  if (dx && !blockedAt(x + dx, z, y, x, z)) return { x: x + dx, z, bumped: true };
  if (dz && !blockedAt(x, z + dz, y, x, z)) return { x, z: z + dz, bumped: true };
  return { x, z, bumped: true };
}
