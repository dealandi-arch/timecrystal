// The stages of Crystal Royale: six very wide arenas, each built from blocks. Every one is the same from all four
// sides, so no starting place is better than another. Pure data plus the walking and shooting rules for it.

export interface Block {
  x: number;
  z: number;
  w: number; // size along x
  d: number; // size along z
  bottom: number;
  top: number;
  color: string;
  glow?: boolean;
}
export interface Pad {
  x: number;
  z: number;
  y: number;
  launch: number;
}
export type StageId = 'colosseum' | 'rooftops' | 'dunes' | 'frostyard' | 'foundry' | 'gardens';
export interface StageInfo {
  id: StageId;
  name: string;
  icon: string;
  blurb: string;
  radius: number; // the outer wall
  sky: string;
  fog: string;
  floor: string;
  line: string; // floor markings and glowing edges
  light: number;
  gravity?: number;
}
export const STAGES: Record<StageId, StageInfo> = {
  colosseum: { id: 'colosseum', name: 'Crystal Colosseum', icon: '🏟️', blurb: 'A grand stadium: a high centre stage, cover all round, and stands to climb.', radius: 120, sky: '#7dd3fc', fog: '#dbeafe', floor: '#c9b88f', line: '#22d3ee', light: 1.2 },
  rooftops: { id: 'rooftops', name: 'Neon Rooftops', icon: '🌃', blurb: 'Tall buildings joined by bridges. Fight up top, or sneak through the streets.', radius: 125, sky: '#0b1030', fog: '#1e1b4b', floor: '#1f2937', line: '#e879f9', light: 0.85 },
  dunes: { id: 'dunes', name: 'Sunken Temple', icon: '🏜️', blurb: 'Stepped pyramids, broken pillars and long open sand between them.', radius: 130, sky: '#fdba74', fog: '#fed7aa', floor: '#d9a05b', line: '#b45309', light: 1.25 },
  frostyard: { id: 'frostyard', name: 'Frost Yard', icon: '❄️', blurb: 'Frozen cargo stacked into lanes and corners. Watch behind you.', radius: 110, sky: '#bae6fd', fog: '#e0f2fe', floor: '#dbeafe', line: '#38bdf8', light: 1.15 },
  foundry: { id: 'foundry', name: 'Sky Foundry', icon: '🏭', blurb: 'Floating decks and launch pads, with lighter gravity.', radius: 120, sky: '#fb7185', fog: '#fecdd3', floor: '#44403c', line: '#f97316', light: 1.05, gravity: 0.72 },
  gardens: { id: 'gardens', name: 'Moonlit Gardens', icon: '🌸', blurb: 'A great hedge maze round a fountain, with towers to look over it.', radius: 115, sky: '#1e293b', fog: '#334155', floor: '#3f6b3a', line: '#f9a8d4', light: 0.95 },
};
export const STAGE_IDS = Object.keys(STAGES) as StageId[];

export interface Stage {
  info: StageInfo;
  blocks: Block[];
  pads: Pad[];
}

function seeded(seed: number) {
  let h = seed >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Puts each block down four times, a quarter turn apart.
function builder() {
  const blocks: Block[] = [];
  const pads: Pad[] = [];
  const turn = (x: number, z: number, i: number): [number, number] => (i === 0 ? [x, z] : i === 1 ? [-z, x] : i === 2 ? [-x, -z] : [z, -x]);
  const one = (x: number, z: number, w: number, d: number, bottom: number, top: number, color: string, glow = false) => blocks.push({ x, z, w, d, bottom, top, color, glow });
  const four = (x: number, z: number, w: number, d: number, bottom: number, top: number, color: string, glow = false) => {
    for (let i = 0; i < 4; i++) {
      const [px, pz] = turn(x, z, i);
      one(px, pz, i % 2 ? d : w, i % 2 ? w : d, bottom, top, color, glow);
    }
  };
  // steps climbing towards the middle along z (from z = far down to z = near), up to `top`
  const stairs = (x: number, far: number, near: number, width: number, from: number, top: number, color: string) => {
    const n = Math.ceil((top - from) / 0.6);
    const each = (far - near) / n;
    for (let i = 0; i < n; i++) four(x, far - each * (i + 0.5), width, each + 0.02, from === 0 ? -0.5 : from - 0.6, from + ((top - from) * (i + 1)) / n, color);
  };
  const pad = (x: number, z: number, y: number, launch: number) => {
    for (let i = 0; i < 4; i++) {
      const [px, pz] = turn(x, z, i);
      pads.push({ x: px, z: pz, y, launch });
    }
  };
  return { blocks, pads, one, four, stairs, pad };
}

function build(id: StageId): Stage {
  const info = STAGES[id];
  const b = builder();
  const rnd = seeded(id.length * 7919 + id.charCodeAt(0) * 31 + id.charCodeAt(1));
  // scattered cover, kept clear of what's already there
  const cover = (count: number, from: number, to: number, make: (x: number, z: number) => void, gap = 5) => {
    for (let k = 0, tries = 0; k < count && tries < 400; tries++) {
      const a = rnd() * Math.PI * 0.5;
      const r = from + rnd() * (to - from);
      const x = Math.round(Math.cos(a) * r);
      const z = Math.round(Math.sin(a) * r);
      if (b.blocks.some((o) => Math.abs(o.x - x) < o.w / 2 + gap && Math.abs(o.z - z) < o.d / 2 + gap) || b.pads.some((p) => Math.hypot(p.x - x, p.z - z) < gap + 2)) continue;
      make(x, z);
      k++;
    }
  };
  if (id === 'colosseum') {
    b.one(0, 0, 26, 26, -0.5, 4.2, '#e7e5e4');
    b.one(0, 0, 8, 8, 4.2, 6, '#22d3ee', true);
    b.stairs(0, 24, 13, 9, 0, 4.2, '#d6d3d1');
    b.four(11, 11, 2, 2, 4.2, 10, '#f5f5f4');
    // the stands: three long tiers on every side
    for (let t = 0; t < 3; t++) b.four(0, 84 + t * 8, 70 - t * 4, 8, -0.5, 2.4 + t * 2.4, ['#a8a29e', '#8d8681', '#78716c'][t]);
    b.stairs(0, 80, 76, 8, 0, 2.4, '#d6d3d1');
    b.stairs(22, 88, 84, 6, 2.4, 4.8, '#d6d3d1');
    b.stairs(-22, 96, 92, 6, 4.8, 7.2, '#d6d3d1');
    b.four(40, 40, 9, 9, -0.5, 7, '#a8a29e');
    b.four(40, 40, 11, 11, 7, 7.8, '#22d3ee', true);
    b.pad(30, 30, 0, 24);
    b.four(44, 0, 3, 16, -0.5, 3, '#b8a27a');
    b.four(58, 22, 12, 3, -0.5, 3.4, '#b8a27a');
    cover(9, 30, 74, (x, z) => b.four(x, z, 3 + Math.round(rnd() * 3), 3, -0.5, rnd() > 0.5 ? 1.5 : 3, '#8b7355'));
  } else if (id === 'rooftops') {
    b.one(0, 0, 20, 20, -0.5, 11, '#312e81');
    b.one(0, 0, 6, 6, 11, 13, '#e879f9', true);
    for (const [x, z, s, h, c] of [[38, 0, 18, 8, '#1e3a8a'], [38, 38, 20, 11, '#3b0764'], [74, 18, 18, 6.5, '#164e63'], [70, 62, 18, 8, '#1e1b4b'], [30, 76, 16, 6.5, '#4a044e']] as [number, number, number, number, string][]) {
      b.four(x, z, s, s, -0.5, h, c);
      b.four(x + s / 2 - 1.5, z + s / 2 - 1.5, 3, 3, h, h + 1.4, '#64748b');
      b.four(x - s / 4, z, 4, 2, h, h + 1.2, '#475569');
      b.four(x, z, s + 0.4, s + 0.4, h - 1.2, h - 0.8, '#e879f9', true);
    }
    // bridges between the roofs
    b.four(19.5, 0, 20, 4, 7.4, 8, '#94a3b8');
    b.stairs(0, 15, 10, 4, 8, 11, '#94a3b8');
    b.four(38, 18.5, 4, 19.5, 7.4, 8, '#94a3b8');
    b.four(56, 12, 20, 4, 5.9, 6.5, '#94a3b8');
    b.four(72, 40, 4, 27, 5.9, 6.5, '#94a3b8');
    for (const [x, z] of [[24, 12], [52, 28], [86, 40], [50, 58], [20, 62], [92, 6]]) b.pad(x, z, 0, 23);
    cover(8, 24, 100, (x, z) => b.four(x, z, 4, 2.4, -0.5, 1.6, '#475569'), 4);
  } else if (id === 'dunes') {
    for (let t = 0; t < 6; t++) b.one(0, 0, 44 - t * 7, 44 - t * 7, t ? t * 1.9 - 0.3 : -0.5, (t + 1) * 1.9, t % 2 ? '#c2854a' : '#d6a15f');
    b.stairs(0, 27, 4, 5, 0, 11.4, '#e8c48c');
    b.four(62, 0, 26, 26, -0.5, 2, '#c2854a');
    b.four(62, 0, 18, 18, 2, 4, '#d6a15f');
    b.four(62, 0, 10, 10, 4, 6, '#e0b070');
    b.four(62, 0, 3, 3, 6, 9, '#f59e0b', true);
    for (let i = 0; i < 5; i++) {
      b.four(40 + i * 9, 44, 2.6, 2.6, -0.5, [8, 3, 8, 5, 8][i], '#e8c48c');
      b.four(44, 49 + i * 9, 2.6, 2.6, -0.5, [3, 8, 4, 8, 2][i], '#e8c48c');
    }
    b.four(67, 44, 21, 3, 8, 9, '#c2854a');
    b.pad(62, 35, 0, 25);
    b.four(80, 80, 14, 4, -0.5, 4.5, '#b07a3f');
    b.four(88, 66, 4, 14, -0.5, 4.5, '#b07a3f');
    cover(11, 30, 110, (x, z) => b.four(x, z, 3 + Math.round(rnd() * 5), 3 + Math.round(rnd() * 2), -0.5, 1.2 + rnd() * 2.6, '#b98a52'));
  } else if (id === 'frostyard') {
    const colors = ['#0284c7', '#0f766e', '#475569', '#be123c', '#a16207'];
    b.one(0, 0, 8, 8, -0.5, 9, '#e0f2fe');
    b.one(0, 0, 14, 14, 9, 9.8, '#38bdf8', true);
    b.pad(11, 0, 0, 24);
    // lanes of cargo boxes, some stacked two or three high
    let n = 0;
    for (let x = 20; x <= 92; x += 14)
      for (let z = 8; z <= 92; z += 12) {
        if (Math.hypot(x, z) > 98 || rnd() < 0.24) continue;
        const long = rnd() > 0.5;
        const high = rnd() > 0.72 ? 2 : 1;
        const color = colors[n++ % colors.length];
        const w = long ? 10 : 4;
        const d = long ? 4 : 8;
        b.four(x, z, w, d, -0.5, 3.2, color);
        if (high > 1) b.four(x, z, w, d, 3.2, 6.4, colors[(n + 2) % colors.length]);
        // a half-size crate to hop up from
        if (rnd() > 0.45) b.four(x + w / 2 + 1.2, z, 2.4, 2.4, -0.5, 1.6, '#bae6fd');
      }
  } else if (id === 'foundry') {
    b.one(0, 0, 30, 30, 9, 10, '#57534e');
    b.one(0, 0, 10, 10, -0.5, 9, '#292524');
    b.one(0, 0, 12, 12, 10, 12, '#f97316', true);
    b.pad(22, 0, 0, 22);
    for (const [x, z, s, y] of [[36, 36, 18, 6], [58, 0, 18, 8], [70, 44, 16, 11], [44, 72, 16, 5], [92, 18, 14, 7]] as [number, number, number, number][]) {
      b.four(x, z, s, s, y - 1, y, '#78716c');
      b.four(x, z, 3, 3, -0.5, y - 1, '#292524');
      b.four(x, z, s + 0.3, s + 0.3, y - 0.65, y - 0.35, '#f97316', true);
      b.four(x + s / 3, z - s / 3, 3, 3, y, y + 1.6, '#a8a29e');
      b.pad(x - s / 2 - 3, z, 0, 15 + y);
    }
    b.four(37, 14, 3, 27, 8.2, 8.8, '#a8a29e');
    b.four(78, 5, 24, 3, 7, 7.6, '#a8a29e');
    cover(10, 26, 104, (x, z) => b.four(x, z, 5, 3, -0.5, rnd() > 0.5 ? 1.6 : 3, '#57534e'));
  } else {
    b.one(0, 0, 18, 18, -0.5, 1.2, '#cbd5e1');
    b.one(0, 0, 10, 10, 1.2, 2, '#7dd3fc', true);
    b.one(0, 0, 3, 3, 2, 8, '#f1f5f9');
    // rings of hedge with gaps in them
    for (const [r, h] of [[22, 3.2], [38, 3.2], [54, 2.8], [72, 3.2]] as [number, number][]) {
      const len = r * 0.72;
      b.four(len / 2 + 4, r, len, 2.4, -0.5, h, '#166534');
      b.four(-len / 2 - 4 - r * 0.06, r, len * 0.8, 2.4, -0.5, h, '#15803d');
      b.four(r * 0.5, r + 8, 2.4, 11, -0.5, h, '#14532d');
    }
    for (const [x, z] of [[46, 46], [88, 0]]) {
      b.four(x, z, 8, 8, -0.5, 8.5, '#94a3b8');
      b.four(x, z, 10, 10, 8.5, 9.2, '#f9a8d4', true);
      b.pad(x - 11, z - 2, 0, 25);
    }
    cover(9, 26, 104, (x, z) => b.four(x, z, 3, 3, -0.5, 1.5, '#e879a9'), 3);
  }
  return { info, blocks: b.blocks, pads: b.pads };
}

const cache = new Map<StageId, Stage>();
export function stageOf(id: StageId): Stage {
  let s = cache.get(id);
  if (!s) cache.set(id, (s = build(id)));
  return s;
}

// ----- walking and shooting -----
export const BODY_R = 0.55;
export const BODY_H = 3.1; // as tall as the figures are drawn
export const EYE = 2.75;
export const STEP = 0.75;
export const RUN = 11.5;
export const JUMP = 11;
export const GRAVITY = 27;

const CELL = 12;
export class World {
  private grid = new Map<number, Block[]>();
  constructor(public stage: Stage) {
    for (const b of stage.blocks)
      for (let cx = Math.floor((b.x - b.w / 2 - 2) / CELL); cx <= Math.floor((b.x + b.w / 2 + 2) / CELL); cx++)
        for (let cz = Math.floor((b.z - b.d / 2 - 2) / CELL); cz <= Math.floor((b.z + b.d / 2 + 2) / CELL); cz++) {
          const k = cx * 1000 + cz;
          const list = this.grid.get(k);
          if (list) list.push(b);
          else this.grid.set(k, [b]);
        }
  }
  private near(x: number, z: number): Block[] {
    return this.grid.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? [];
  }
  // the floor under feet at height y
  floor(x: number, z: number, y: number, pad = BODY_R): number {
    let best = 0;
    for (const b of this.near(x, z)) if (b.top > best && b.top <= y + STEP && Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad) best = b.top;
    return best;
  }
  roof(x: number, z: number, y: number): number {
    let best = Infinity;
    for (const b of this.near(x, z)) if (b.bottom >= y + 1 && b.bottom < best && Math.abs(x - b.x) < b.w / 2 + BODY_R && Math.abs(z - b.z) < b.d / 2 + BODY_R) best = b.bottom;
    return best;
  }
  blocked(x: number, z: number, y: number): boolean {
    if (Math.hypot(x, z) > this.stage.info.radius - BODY_R) return true;
    for (const b of this.near(x, z)) if (b.top > y + STEP && b.bottom < y + BODY_H && Math.abs(x - b.x) < b.w / 2 + BODY_R && Math.abs(z - b.z) < b.d / 2 + BODY_R) return true;
    return false;
  }
  // how far a straight line gets before it hits something
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    let t = max;
    if (dy < -1e-6) t = Math.min(t, oy / -dy);
    // the round outer wall
    const R = this.stage.info.radius;
    const a = dx * dx + dz * dz;
    if (a > 1e-9) {
      const h = ox * dx + oz * dz;
      const c = ox * ox + oz * oz - R * R;
      const disc = h * h - a * c;
      if (disc > 0) t = Math.min(t, (-h + Math.sqrt(disc)) / a);
    }
    for (const b of this.stage.blocks) {
      const hit = rayBox(ox, oy, oz, dx, dy, dz, b.x - b.w / 2, b.bottom, b.z - b.d / 2, b.x + b.w / 2, b.top, b.z + b.d / 2);
      if (hit < t) t = hit;
    }
    return Math.max(0, t);
  }
}
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
  let near = 0;
  let far = Infinity;
  for (const [o, d, lo, hi] of [[ox, dx, x0, x1], [oy, dy, y0, y1], [oz, dz, z0, z1]]) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return Infinity;
      continue;
    }
    const a = (lo - o) / d;
    const b = (hi - o) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near;
}
// where a shot hits someone standing at (x, y, z), and whether it was the head
export function hitBody(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number): { t: number; head: boolean } | null {
  const head = rayBox(ox, oy, oz, dx, dy, dz, x - 0.55, y + 2.5, z - 0.55, x + 0.55, y + 3.7, z + 0.55);
  const body = rayBox(ox, oy, oz, dx, dy, dz, x - 0.8, y, z - 0.8, x + 0.8, y + 2.5, z + 0.8);
  if (head === Infinity && body === Infinity) return null;
  return head <= body ? { t: head, head: true } : { t: body, head: false };
}

export interface Mover {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  coyote: number; // a jump still counts this long after stepping off an edge
  buffer: number; // ...and this long before landing
}
export function step(w: World, m: Mover, dx: number, dz: number, jump: boolean, dt: number): void {
  // long moves (a dash, a slow frame) go in short pieces so nobody passes through a wall
  const pieces = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.4));
  for (let i = 0; i < pieces; i++) {
    const nx = m.x + dx / pieces;
    const nz = m.z + dz / pieces;
    if (!w.blocked(nx, nz, m.y)) {
      m.x = nx;
      m.z = nz;
    } else if (!w.blocked(nx, m.z, m.y)) m.x = nx;
    else if (!w.blocked(m.x, nz, m.y)) m.z = nz;
    else break;
  }
  m.buffer = jump ? 0.14 : m.buffer - dt;
  m.coyote = m.grounded ? 0.1 : m.coyote - dt;
  if (m.buffer > 0 && m.coyote > 0) {
    m.vy = JUMP;
    m.grounded = false;
    m.buffer = 0;
    m.coyote = 0;
  }
  for (const p of w.stage.pads)
    if (m.vy <= 0 && Math.hypot(p.x - m.x, p.z - m.z) < 1.9 && Math.abs(m.y - p.y) < 0.4) {
      m.vy = p.launch;
      m.grounded = false;
      m.coyote = 0;
    }
  const was = m.y;
  m.vy -= GRAVITY * (w.stage.info.gravity ?? 1) * dt;
  m.y += m.vy * dt;
  if (m.vy > 0) {
    const roof = w.roof(m.x, m.z, was);
    if (m.y + BODY_H > roof) {
      m.y = Math.max(was, roof - BODY_H);
      m.vy = 0;
    }
  }
  const floor = w.floor(m.x, m.z, Math.max(was, m.y));
  if (m.vy <= 0 && (m.y <= floor || (m.grounded && m.y - floor < STEP))) {
    m.y = floor;
    m.vy = 0;
    m.grounded = true;
  } else m.grounded = false;
}

// Where you start, and where you come back: spread round the stage, always inside the ring, on clear ground.
export function spawnAt(w: World, seat: number, seats: number, life: number, ring: number): { x: number; y: number; z: number; yaw: number } {
  const r0 = Math.min(w.stage.info.radius * 0.8, ring * 0.72);
  const a0 = ((seat + life * 0.37) / Math.max(1, seats)) * Math.PI * 2;
  for (let k = 0; k < 160; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.06;
    const r = r0 * (1 - (k % 9) * 0.07);
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (!w.blocked(x, z, 0) && w.roof(x, z, 0) > 5 && !w.stage.pads.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) return { x, y: 0, z, yaw: Math.atan2(-x, -z) };
  }
  // nowhere clear on the ground: on top of whatever is there
  const x = Math.sin(a0) * r0;
  const z = Math.cos(a0) * r0;
  return { x, y: w.floor(x, z, 999), z, yaw: Math.atan2(-x, -z) };
}
