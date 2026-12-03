import { dropBlock, initialStack } from './rules';

// The server checks a Crystal Stack score by replaying the taps. The first tap is at time 0 (it starts the slab
// sliding), and every later tap is a drop. The score is whatever the same rules give, so it can't be typed in.

export const MIN_TAP_GAP_MS = 90; // nobody taps faster than this
export const MAX_TAPS = 4000;
export const STACK_LEVEL_ID = 880001; // for the start ticket (far from any real level)

export interface Replay {
  ok: boolean;
  score: number;
  reason?: string;
  lastTapMs: number;
}

export function replayTaps(raw: unknown): Replay {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > MAX_TAPS) return { ok: false, score: 0, reason: 'That run couldn’t be checked.', lastTapMs: 0 };
  const taps = raw.map(Number);
  if (taps.some((t) => !Number.isFinite(t) || t < 0) || taps[0] !== 0) return { ok: false, score: 0, reason: 'That run couldn’t be checked.', lastTapMs: 0 };
  for (let i = 1; i < taps.length; i++) if (taps[i] - taps[i - 1] < MIN_TAP_GAP_MS) return { ok: false, score: 0, reason: 'Those taps were too fast to be real.', lastTapMs: 0 };
  const game = initialStack();
  let used = 0;
  for (const t of taps) {
    if (game.over) break;
    dropBlock(game, t);
    used++;
  }
  // Every tap has to be part of the game: nothing after it ended.
  if (used !== taps.length) return { ok: false, score: 0, reason: 'That run had extra taps after the end.', lastTapMs: 0 };
  return { ok: true, score: game.score, lastTapMs: taps[taps.length - 1] };
}
