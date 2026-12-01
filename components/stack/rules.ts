// Crystal Stack's rules (no drawing, so they can be tested). The tower stands on a 200-wide base. A slab slides back
// and forth over it; dropping cuts off whatever overhangs.

export const START_WIDTH = 120;
export const MAX_WIDTH = 120;
export const PERFECT_MARGIN = 3; // within this many units counts as dead centre
export const REGROW_AFTER = 3; // perfect drops in a row before the slab grows back a little
export const REGROW_BY = 8;
export const MIN_WIDTH = 2;

export interface Slab {
  x: number; // left edge
  w: number;
  d: number;
}
export interface Cut {
  x: number;
  w: number;
  d: number;
  level: number;
  at: number;
}
export interface Stack {
  slabs: Slab[];
  score: number;
  streak: number;
  over: boolean;
  startedAt: number | null; // when the current slab began to slide
  cuts: Cut[];
}

export const initialStack = (): Stack => ({ slabs: [{ x: 40, w: START_WIDTH, d: 80 }], score: 0, streak: 0, over: false, startedAt: null, cuts: [] });

// How fast the slab slides: quicker as the tower grows (units per second).
export const slideSpeed = (score: number) => Math.min(520, 150 + score * 9);

// Where the sliding slab's left edge is now. It ping-pongs across the base, 0 to 200 minus its width.
export function slidePosition(g: Stack, now: number): number {
  const top = g.slabs[g.slabs.length - 1];
  const travel = Math.max(1, 200 - top.w);
  const start = g.startedAt ?? now;
  const distance = ((now - start) / 1000) * slideSpeed(g.score);
  const phase = distance % (travel * 2);
  return phase < travel ? phase : travel * 2 - phase;
}

export function dropBlock(g: Stack, now: number): { perfect: boolean } {
  if (g.over) return { perfect: false };
  const top = g.slabs[g.slabs.length - 1];
  // the first tap starts the slab sliding; it's dropped on the next tap
  if (g.startedAt === null) {
    g.startedAt = now;
    return { perfect: false };
  }
  const x = slidePosition(g, now);
  const left = Math.max(x, top.x);
  const right = Math.min(x + top.w, top.x + top.w);
  const overlap = right - left;
  if (overlap <= 0) {
    g.cuts.push({ x, w: top.w, d: top.d, level: g.slabs.length, at: now });
    g.over = true;
    return { perfect: false };
  }
  const perfect = Math.abs(x - top.x) <= PERFECT_MARGIN;
  if (perfect) {
    g.streak++;
    const w = g.streak >= REGROW_AFTER ? Math.min(MAX_WIDTH, top.w + REGROW_BY) : top.w;
    g.slabs.push({ x: top.x - (w - top.w) / 2, w, d: top.d });
  } else {
    g.streak = 0;
    const w = Math.max(MIN_WIDTH, overlap);
    // the part that hangs over falls away
    const cutX = x < top.x ? x : top.x + top.w;
    g.cuts.push({ x: cutX, w: top.w - overlap, d: top.d, level: g.slabs.length, at: now });
    g.slabs.push({ x: left, w, d: top.d });
  }
  g.score = g.slabs.length - 1;
  g.startedAt = now;
  return { perfect };
}
