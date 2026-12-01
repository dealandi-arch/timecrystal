// The big graphics of the seven "graphic" characters. How big an effect gets depends on who is around: the more
// enemies nearby, the more of the screen it takes, with a strike on every one of them. Enemies they defeat don't just
// disappear: they break apart and vanish in that character's own style. Purely visual: it changes no damage.

export type SpectacleStyle = 'dimension' | 'code' | 'shockwave' | 'storm' | 'arcade' | 'void' | 'cyber';

export const GRAPHIC_HEROES: Record<string, { style: SpectacleStyle; color: string; glow: string; word: string }> = {
  avcooon: { style: 'dimension', color: '#a3e635', glow: '#c084fc', word: 'DIMENSION' },
  debug: { style: 'code', color: '#4ade80', glow: '#f87171', word: 'PATCHED' },
  parkster: { style: 'shockwave', color: '#fb923c', glow: '#fde047', word: 'CHAIN' },
  nimbus: { style: 'storm', color: '#e0f2fe', glow: '#60a5fa', word: 'THUNDER' },
  gamer: { style: 'arcade', color: '#f472b6', glow: '#22d3ee', word: 'COMBO' },
  unknown: { style: 'void', color: '#c4b5fd', glow: '#4c1d95', word: '???' },
  techawave: { style: 'cyber', color: '#22d3ee', glow: '#7c3aed', word: 'CYBERWAVE' },
};

interface Point {
  x: number;
  y: number;
}
interface Cast {
  at: Point;
  targets: Point[];
  age: number;
  life: number;
  seed: number;
}
interface Vanish {
  at: Point;
  age: number;
  seed: number;
}
export interface Spectacle {
  casts: Cast[];
  vanishes: Vanish[];
  sinceCast: number;
}

const CAST_LIFE_S = 0.8;
const VANISH_LIFE_S = 0.7;
const MIN_GAP_S = 0.45; // rapid attacks don't stack up casts

export const makeSpectacle = (): Spectacle => ({ casts: [], vanishes: [], sinceCast: 99 });

export function castSpectacle(s: Spectacle, heroId: string, at: Point, targets: Point[]) {
  if (!GRAPHIC_HEROES[heroId] || s.sinceCast < MIN_GAP_S) return;
  s.sinceCast = 0;
  s.casts.push({ at, targets: targets.slice(0, 24), age: 0, life: CAST_LIFE_S + Math.min(0.5, targets.length * 0.04), seed: Math.random() * 1000 });
}

export function vanishEnemy(s: Spectacle, heroId: string, at: Point) {
  if (!GRAPHIC_HEROES[heroId]) return;
  s.vanishes.push({ at, age: 0, seed: Math.random() * 1000 });
  if (s.vanishes.length > 40) s.vanishes.shift();
}

export function updateSpectacle(s: Spectacle, dt: number) {
  s.sinceCast += dt;
  for (const c of s.casts) c.age += dt;
  for (const v of s.vanishes) v.age += dt;
  s.casts = s.casts.filter((c) => c.age < c.life);
  s.vanishes = s.vanishes.filter((v) => v.age < VANISH_LIFE_S);
}

// a repeatable "random" number from 0 to 1
const noise = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

let calm: boolean | null = null;
const reducedMotion = () => (calm ??= typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

function ring(ctx: CanvasRenderingContext2D, p: Point, r: number, width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(p.x, p.y, Math.max(0, r), 0, Math.PI * 2);
  ctx.stroke();
}

function polygon(ctx: CanvasRenderingContext2D, p: Point, r: number, sides: number, turn: number) {
  const points = Array.from({ length: sides }, (_, i) => ({ x: p.x + Math.cos(turn + (i * Math.PI * 2) / sides) * r, y: p.y + Math.sin(turn + (i * Math.PI * 2) / sides) * r }));
  ctx.beginPath();
  points.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.closePath();
  ctx.stroke();
  return points;
}

// The strike that reaches one enemy.
function strike(ctx: CanvasRenderingContext2D, style: SpectacleStyle, from: Point, to: Point, k: number, seed: number, color: string, glow: string) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  if (style === 'storm') {
    // a bolt from the sky
    ctx.lineWidth = 5 * (1 - k) + 1;
    ctx.beginPath();
    ctx.moveTo(to.x + (noise(seed) - 0.5) * 60, 0);
    for (let i = 1; i <= 6; i++) ctx.lineTo(to.x + (i < 6 ? (noise(seed + i + Math.floor(k * 8)) - 0.5) * 34 : 0), (to.y * i) / 6);
    ctx.stroke();
  } else if (style === 'code') {
    // columns of code falling onto the enemy, then a box snapping round it
    ctx.font = 'bold 12px monospace';
    for (let i = 0; i < 8; i++) {
      const y = to.y - 90 + ((k * 180 + i * 14) % 100);
      ctx.fillText(noise(seed + i + Math.floor(k * 12)) > 0.5 ? '1' : '0', to.x - 8 + (i % 3) * 7, y);
    }
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2;
    const size = 18 + (1 - Math.min(1, k * 2.5)) * 30;
    ctx.strokeRect(to.x - size, to.y - size, size * 2, size * 2);
  } else if (style === 'shockwave') {
    const t = Math.min(1, k * 3);
    ring(ctx, to, k * 46, 6 * (1 - k), glow);
    ctx.beginPath();
    ctx.arc(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 40, 7 * (1 - k) + 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'arcade') {
    for (let i = 0; i < 10; i++) {
      const a = noise(seed + i) * Math.PI * 2;
      const d = k * (30 + noise(seed + i * 3) * 40);
      ctx.fillStyle = i % 2 ? color : glow;
      ctx.fillRect(Math.round((to.x + Math.cos(a) * d) / 6) * 6, Math.round((to.y + Math.sin(a) * d) / 6) * 6, 6, 6);
    }
    ctx.font = 'bold 13px monospace';
    ctx.fillText('+100', to.x - 14, to.y - 20 - k * 26);
  } else if (style === 'void') {
    ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo((from.x + to.x) / 2 + Math.sin(seed + k * 9) * 80, (from.y + to.y) / 2 + Math.cos(seed + k * 9) * 80, to.x, to.y);
    ctx.stroke();
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(to.x, to.y, 20 * Math.sin(Math.PI * k), 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'cyber') {
    ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.strokeStyle = glow;
    polygon(ctx, to, 10 + k * 22, 6, k * 3);
  } else {
    // dimension: space is dragged from the enemy into the centre, and a four-dimensional frame closes round it
    ctx.lineWidth = 2;
    const outer = polygon(ctx, to, 26 * (1 - k) + 6, 4, k * 6);
    ctx.strokeStyle = glow;
    const inner = polygon(ctx, to, 13 * (1 - k) + 3, 4, -k * 8);
    ctx.beginPath();
    outer.forEach((q, i) => {
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(inner[i].x, inner[i].y);
    });
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x + (from.x - to.x) * k, to.y + (from.y - to.y) * k);
    ctx.stroke();
  }
}

export function drawSpectacle(ctx: CanvasRenderingContext2D, s: Spectacle, heroId: string, width: number, height: number) {
  const hero = GRAPHIC_HEROES[heroId];
  if (!hero || (!s.casts.length && !s.vanishes.length)) return;
  const { style, color, glow, word } = hero;
  const still = reducedMotion();
  ctx.save();
  ctx.lineCap = 'round';

  for (const c of s.casts) {
    const k = c.age / c.life;
    const fade = Math.min(1, (1 - k) * 2);
    // 0 with nobody near, 1 in a crowd: this decides how big the whole thing is
    const crowd = Math.min(1, c.targets.length / 8);
    ctx.globalAlpha = (still ? 0.08 : 0.1 + crowd * 0.28) * fade;
    ctx.fillStyle = style === 'storm' || style === 'cyber' ? '#020617' : glow;
    ctx.fillRect(0, 0, width, height);

    ctx.globalAlpha = fade;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 16;
    const reach = (70 + crowd * Math.max(width, height) * 0.6) * Math.min(1, k * 1.8);
    for (let i = 0; i < 2 + Math.round(crowd * 3); i++) ring(ctx, c.at, reach * (1 - i * 0.18), (7 - i) * (1 - k) + 1, i % 2 ? glow : color);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (style === 'dimension' || style === 'void') {
      polygon(ctx, c.at, reach * 0.5, style === 'void' ? 7 : 4, k * 4 + c.seed);
      polygon(ctx, c.at, reach * 0.28, style === 'void' ? 7 : 4, -k * 6);
    } else if (style === 'cyber') {
      ctx.globalAlpha = fade * 0.5;
      ctx.beginPath();
      for (let x = (k * 120) % 40; x < width; x += 40) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = (k * 90) % 40; y < height; y += 40) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      ctx.globalAlpha = fade;
    } else if (style === 'shockwave') {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        ctx.moveTo(c.at.x + Math.cos(a) * reach * 0.55, c.at.y + Math.sin(a) * reach * 0.55);
        ctx.lineTo(c.at.x + Math.cos(a) * reach, c.at.y + Math.sin(a) * reach);
      }
      ctx.stroke();
    }
    c.targets.forEach((t, i) => strike(ctx, style, c.at, t, k, c.seed + i * 17, color, glow));
    if (c.targets.length >= 3) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = color;
      ctx.font = `900 ${Math.round(22 + crowd * 22)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${word} ×${c.targets.length}`, width / 2, 46);
      ctx.textAlign = 'start';
    }
  }

  // Vanishing: the enemy comes apart into pieces that drift away (or are pulled into nothing).
  for (const v of s.vanishes) {
    const k = v.age / VANISH_LIFE_S;
    ctx.globalAlpha = 1 - k;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
    const inward = style === 'void' || style === 'dimension';
    for (let i = 0; i < 18; i++) {
      const a = noise(v.seed + i) * Math.PI * 2 + (inward ? k * 6 : 0);
      const spread = (inward ? Math.sin(Math.PI * k) : k) * (16 + noise(v.seed + i * 7) * 34);
      const size = 7 * (1 - k) + 1;
      const rise = style === 'code' || style === 'arcade' || style === 'cyber' ? k * 34 * noise(v.seed + i * 11) : 0;
      ctx.fillStyle = i % 3 ? color : glow;
      ctx.fillRect(v.at.x + Math.cos(a) * spread - size / 2, v.at.y + Math.sin(a) * spread - rise - size / 2, size, size);
    }
    ring(ctx, v.at, 8 + k * 30, 3 * (1 - k), color);
  }
  ctx.restore();
}
