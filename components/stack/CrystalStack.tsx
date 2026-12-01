'use client';

import { useEffect, useRef, useState } from 'react';
import { initialStack, dropBlock, slidePosition, type Stack } from './rules';

// Crystal Stack: tap (or press Space) as the sliding slab passes over the tower. Whatever hangs over is cut off, so the
// tower gets narrower. Land one dead centre and it stays full width (and after a few in a row, it grows back).
// Every tenth slab is a crystal. How high can you go? Your best is kept in this browser.

const BEST_KEY = 'timeCrystalStackBest';
const W = 360;
const H = 560;
const HUES = [265, 290, 320, 350, 20, 45, 90, 150, 190, 220];

function iso(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, d: number, h: number, hue: number, crystal: boolean) {
  // an isometric slab: top, left and right faces
  const sx = (a: number, b: number) => (a - b) * 0.5;
  const sy = (a: number, b: number) => (a + b) * 0.25;
  const pt = (a: number, b: number, c: number): [number, number] => [x + sx(a, b), y + sy(a, b) - c];
  const face = (points: [number, number][], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fill();
  };
  face([pt(0, 0, h), pt(w, 0, h), pt(w, d, h), pt(0, d, h)], `hsl(${hue} 80% ${crystal ? 78 : 62}%)`);
  face([pt(0, d, h), pt(w, d, h), pt(w, d, 0), pt(0, d, 0)], `hsl(${hue} 70% 42%)`);
  face([pt(w, 0, h), pt(w, d, h), pt(w, d, 0), pt(w, 0, 0)], `hsl(${hue} 70% 32%)`);
}

export default function CrystalStack() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const game = useRef<Stack>(initialStack());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const bestRef = useRef(0);

  useEffect(() => {
    try {
      bestRef.current = Number(window.localStorage.getItem(BEST_KEY)) || 0;
      setBest(bestRef.current);
    } catch {
      /* no storage: the best lasts for this visit */
    }
  }, []);

  function tap() {
    const g = game.current;
    if (g.over) {
      game.current = initialStack();
      setScore(0);
      setOver(false);
      setNote('');
      return;
    }
    const r = dropBlock(g, performance.now());
    setScore(g.score);
    setNote(r.perfect ? (g.streak >= 3 ? `✨ Perfect ×${g.streak}` : '✨ Perfect!') : '');
    if (g.over) {
      setOver(true);
      if (g.score > bestRef.current) {
        bestRef.current = g.score;
        setBest(g.score);
        try {
          window.localStorage.setItem(BEST_KEY, String(g.score));
        } catch {
          /* not saved */
        }
      }
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let raf = 0;
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        tap();
      }
    };
    window.addEventListener('keydown', key);
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const g = game.current;
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, `hsl(${HUES[Math.floor(g.score / 10) % HUES.length]} 60% 14%)`);
      sky.addColorStop(1, '#020617');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.2 + ((i * 37) % 10) / 20})`;
        ctx.fillRect((i * 83) % W, (i * 151 + now * 0.01 * (1 + (i % 3))) % H, 2, 2);
      }
      // the camera climbs with the tower
      const baseY = H - 120 + Math.max(0, g.slabs.length - 8) * 22;
      g.slabs.forEach((s, i) => iso(ctx, W / 2 + (s.x - 100) * 0.5, baseY - i * 22 + (s.x - 100) * 0.25, s.w, s.d, 22, HUES[Math.floor(i / 10) % HUES.length], (i + 1) % 10 === 0));
      if (!g.over) {
        const p = slidePosition(g, now);
        const top = g.slabs[g.slabs.length - 1];
        iso(ctx, W / 2 + (p - 100) * 0.5, baseY - g.slabs.length * 22 + (p - 100) * 0.25, top.w, top.d, 22, HUES[Math.floor(g.slabs.length / 10) % HUES.length], (g.slabs.length + 1) % 10 === 0);
      }
      for (const c of g.cuts) {
        const age = (now - c.at) / 700;
        if (age > 1) continue;
        ctx.globalAlpha = 1 - age;
        iso(ctx, W / 2 + (c.x - 100) * 0.5, baseY - c.level * 22 + (c.x - 100) * 0.25 + age * 160, c.w, c.d, 22, HUES[Math.floor(c.level / 10) % HUES.length], false);
        ctx.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key);
    };
    // tap only uses refs and setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="stack-game">
      <div className="stack-score">
        <strong>{score}</strong>
        <small>Best {best}</small>
        {note && <em key={note + score}>{note}</em>}
      </div>
      <canvas ref={canvasRef} width={W} height={H} onPointerDown={tap} aria-label="Tap to drop the slab" />
      {over && (
        <div className="stack-over">
          <h2>Tower fell at {score}</h2>
          <p>{score >= best && score > 0 ? '🎉 A new best!' : `Your best is ${best}.`}</p>
          <button className="ability-btn" onClick={tap}>
            Try again
          </button>
        </div>
      )}
      {score === 0 && !over && <p className="gacha-fine">Tap, click or press Space to drop the slab.</p>}
    </div>
  );
}
