'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useProfile } from '../profile/ProfileContext';
import { initialStack, dropBlock, slidePosition, type Stack } from './rules';

// Crystal Stack: tap (or press Space) as the sliding slab passes over the tower. Whatever hangs over is cut off, so the
// tower gets narrower. Land one dead centre and it stays full width (and after a few in a row, it grows back).
// Every tenth slab is a crystal. How high can you go? Every finished tower is saved to the world rank; one that
// couldn't be sent is kept in this browser and sent again later.
// Your best is also kept in this browser, and it counts towards your division's points.

const BEST_KEY = 'timeCrystalStackBest';
const PENDING_KEY = 'timeCrystalStackPending'; // the best tower that hasn't reached the server yet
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

interface Board {
  best: number;
  place: number | null;
  top: { id: string; name: string; score: number }[];
}

export default function CrystalStack() {
  const { profile } = useProfile();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const game = useRef<Stack>(initialStack());
  const taps = useRef<number[]>([]);
  const origin = useRef(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const [world, setWorld] = useState<Board | null>(null);
  const [status, setStatus] = useState('');
  const bestRef = useRef(0);

  const loadBoard = useCallback(async () => {
    try {
      const r = await fetch('/api/stack', { cache: 'no-store' });
      if (r.ok) setWorld(await r.json());
    } catch {
      /* offline */
    }
  }, []);
  const pending = () => {
    try {
      return Number(window.localStorage.getItem(PENDING_KEY)) || 0;
    } catch {
      return 0;
    }
  };
  const setPending = (n: number) => {
    try {
      if (n > 0) window.localStorage.setItem(PENDING_KEY, String(n));
      else window.localStorage.removeItem(PENDING_KEY);
    } catch {
      /* no storage */
    }
  };
  // send a finished tower; if it doesn't get through, keep it (the higher one) and try again later
  const send = useCallback(async (score: number): Promise<boolean> => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch('/api/stack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'submit', score }) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) {
          if (d?.top) setWorld(d);
          if (pending() <= score) setPending(0);
          setStatus(d.newBest ? `🌍 New world rank best! You’re #${d.place}.` : `Saved. You’re #${d.place ?? '–'} in the world.`);
          return true;
        }
        if (r.status === 401) {
          setStatus('Sign in to save your towers.');
          return false;
        }
        setStatus(d?.error ?? 'Not saved yet, trying again…');
      } catch {
        setStatus('No connection. Trying again…');
      }
      await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1)));
    }
    setPending(Math.max(pending(), score));
    setStatus('Couldn’t reach the server. Your tower is kept and will be saved next time.');
    return false;
  }, []);

  useEffect(() => {
    try {
      bestRef.current = Number(window.localStorage.getItem(BEST_KEY)) || 0;
      setBest(bestRef.current);
    } catch {
      /* no storage: the best lasts for this visit */
    }
  }, []);
  useEffect(() => {
    if (!profile) return;
    loadBoard();
    // a tower that didn't get through last time
    const waiting = pending();
    if (waiting > 0) void send(waiting);
  }, [profile, loadBoard, send]);

  async function submit(final: number) {
    if (final <= 0) return;
    if (!profile) {
      setPending(Math.max(pending(), final));
      return;
    }
    setStatus('Saving your tower…');
    await send(final);
  }

  function tap() {
    const g = game.current;
    if (g.over) {
      game.current = initialStack();
      taps.current = [];
      setScore(0);
      setOver(false);
      setNote('');
      setStatus('');
      return;
    }
    const now = performance.now();
    if (!taps.current.length) origin.current = now;
    taps.current.push(Math.round(now - origin.current));
    // the game itself uses the same rounded times the server will replay
    const r = dropBlock(g, taps.current[taps.current.length - 1]);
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
      void submit(g.score);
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
      // the slab's clock is the same one the taps use (time since the first tap)
      const clock = taps.current.length ? now - origin.current : 0;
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
      if (!g.over && g.startedAt !== null) {
        const p = slidePosition(g, clock);
        const top = g.slabs[g.slabs.length - 1];
        iso(ctx, W / 2 + (p - 100) * 0.5, baseY - g.slabs.length * 22 + (p - 100) * 0.25, top.w, top.d, 22, HUES[Math.floor(g.slabs.length / 10) % HUES.length], (g.slabs.length + 1) % 10 === 0);
      }
      for (const c of g.cuts) {
        const age = (clock - c.at) / 700;
        if (age > 1 || age < 0) continue;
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
    <div>
      <div className="stack-game">
        <div className="stack-score">
          <strong>{score}</strong>
          <small>
            Best {best}
            {world?.place ? ` · World #${world.place}` : ''}
          </small>
          {note && <em key={note + score}>{note}</em>}
        </div>
        <canvas ref={canvasRef} width={W} height={H} onPointerDown={tap} aria-label="Tap to drop the slab" />
        {over && (
          <div className="stack-over">
            <h2>Tower fell at {score}</h2>
            <p>{score >= best && score > 0 ? '🎉 A new best!' : `Your best is ${best}.`}</p>
            {status && <p className="gacha-fine">{status}</p>}
            <button className="ability-btn" onClick={tap}>
              Try again
            </button>
          </div>
        )}
        {score === 0 && !over && <p className="gacha-fine">Tap, click or press Space to drop the slab.</p>}
      </div>
      <section className="stack-board">
        <h2>🌍 World rank</h2>
        {!profile ? (
          <p>
            Sign in to put your score on the world rank. <Link href="/">Sign in</Link>
          </p>
        ) : !world ? (
          <p>Loading…</p>
        ) : world.top.length === 0 ? (
          <p className="profile-empty">No scores yet. Be the first.</p>
        ) : (
          <table className="profile-runs-table rank3d-table">
            <tbody>
              {world.top.map((r, i) => (
                <tr key={r.id} className={r.id === profile.id ? 'me' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    <Link href={`/profiles/${r.id}`}>{r.name}</Link>
                  </td>
                  <td>
                    <strong>{r.score}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="gacha-fine">Every tower you finish is saved to the world rank (if it can’t be sent, it’s kept and sent next time). Your best this season also scores points in your division.</p>
      </section>
    </div>
  );
}
