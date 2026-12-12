'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { type ClassId, type Question, loreFor } from './rules';

// The five classes, each a short skill test. Each one calls done(score) when it's over.
type Done = (score: number) => void;

// ⚡ Reflexes: wait for the glow, then tap. Five rounds; tapping early counts as 1000 ms.
function Reflex({ done }: { done: Done }) {
  const [state, setState] = useState<'wait' | 'go' | 'early'>('wait');
  const [times, setTimes] = useState<number[]>([]);
  const goAt = useRef(0);
  const timer = useRef<number>(0);
  useEffect(() => {
    if (times.length >= 5) {
      done(Math.round(times.reduce((a, b) => a + b, 0) / times.length));
      return;
    }
    setState('wait');
    timer.current = window.setTimeout(() => {
      goAt.current = performance.now();
      setState('go');
    }, 900 + Math.random() * 2200);
    return () => clearTimeout(timer.current);
  }, [times, done]);
  const tap = () => {
    if (times.length >= 5) return;
    if (state === 'go') setTimes((t) => [...t, performance.now() - goAt.current]);
    else if (state === 'wait') {
      clearTimeout(timer.current);
      setState('early');
      window.setTimeout(() => setTimes((t) => [...t, 1000]), 700);
    }
  };
  return (
    <div className="lesson-stage">
      <button className={`lesson-crystal big ${state}`} onPointerDown={tap} aria-label="The crystal">
        ◆
      </button>
      <p>{state === 'go' ? 'NOW!' : state === 'early' ? 'Too early! (1000 ms)' : 'Wait for the glow…'}</p>
      <small>
        Round {Math.min(5, times.length + 1)} of 5{times.length ? ` · last ${Math.round(times[times.length - 1])} ms` : ''}
      </small>
    </div>
  );
}

// 🧠 Memory: repeat the sequence; each round adds one. The score is the longest one you got right.
const GEMS = ['#ef4444', '#38bdf8', '#facc15', '#a855f7'];
function Memory({ done }: { done: Done }) {
  const [seq, setSeq] = useState<number[]>(() => [Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)]);
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [pos, setPos] = useState(0);
  useEffect(() => {
    setShowing(true);
    setPos(0);
    let i = 0;
    const step = () => {
      if (i >= seq.length) {
        setLit(null);
        setShowing(false);
        return;
      }
      setLit(seq[i]);
      window.setTimeout(() => setLit(null), 380);
      i++;
      t = window.setTimeout(step, 600);
    };
    let t = window.setTimeout(step, 700);
    return () => clearTimeout(t);
  }, [seq]);
  const press = (g: number) => {
    if (showing) return;
    setLit(g);
    window.setTimeout(() => setLit(null), 150);
    if (g !== seq[pos]) return done(seq.length - 1);
    if (pos + 1 === seq.length) {
      if (seq.length >= 30) return done(seq.length);
      window.setTimeout(() => setSeq((s) => [...s, Math.floor(Math.random() * 4)]), 400);
    } else setPos(pos + 1);
  };
  return (
    <div className="lesson-stage">
      <div className="lesson-gems">
        {GEMS.map((c, i) => (
          <button key={c} className={`lesson-gem${lit === i ? ' lit' : ''}`} style={{ background: c }} onPointerDown={() => press(i)} aria-label={`Crystal ${i + 1}`} />
        ))}
      </div>
      <p>{showing ? 'Watch…' : `Your turn: ${pos + 1} of ${seq.length}`}</p>
    </div>
  );
}

// 🎯 Aim: hit moving, shrinking targets for 20 seconds.
function Aim({ done }: { done: Done }) {
  const [hits, setHits] = useState(0);
  const [left, setLeft] = useState(20);
  const [at, setAt] = useState({ x: 50, y: 50, vx: 0.6, vy: 0.4 });
  const hitsRef = useRef(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      setLeft(Math.max(0, 20 - t));
      if (t >= 20) return done(hitsRef.current);
      setAt((a) => {
        let { x, y, vx, vy } = a;
        x += vx;
        y += vy;
        if (x < 8 || x > 92) vx = -vx;
        if (y < 10 || y > 90) vy = -vy;
        return { x: Math.min(92, Math.max(8, x)), y: Math.min(90, Math.max(10, y)), vx, vy };
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [done]);
  const size = Math.max(26, 64 - hits * 1.3);
  const hit = () => {
    hitsRef.current++;
    setHits(hitsRef.current);
    const speed = 0.5 + hitsRef.current * 0.04;
    const a = Math.random() * Math.PI * 2;
    setAt({ x: 10 + Math.random() * 80, y: 12 + Math.random() * 76, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed });
  };
  return (
    <div className="lesson-stage">
      <div className="lesson-field">
        <button className="lesson-target" style={{ left: `${at.x}%`, top: `${at.y}%`, width: size, height: size }} onPointerDown={hit} aria-label="Target">
          ◆
        </button>
      </div>
      <p>
        🎯 {hits} hits · ⏱ {left.toFixed(1)}s
      </p>
    </div>
  );
}

// ⏱ Timing: stop the sliding shard in the middle. Five tries, faster each time. The score is how far off, on average.
function Timing({ done }: { done: Done }) {
  const [tries, setTries] = useState<number[]>([]);
  const [x, setX] = useState(0);
  const xRef = useRef(0);
  const stopped = useRef(false);
  useEffect(() => {
    if (tries.length >= 5) return done(Math.round((tries.reduce((a, b) => a + b, 0) / tries.length) * 10) / 10);
    stopped.current = false;
    const speed = 55 + tries.length * 22; // % per second
    const start = performance.now();
    let raf = 0;
    const frame = () => {
      if (stopped.current) return;
      const t = ((performance.now() - start) / 1000) * speed;
      const p = t % 200;
      xRef.current = p <= 100 ? p : 200 - p;
      setX(xRef.current);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [tries, done]);
  const stop = () => {
    if (stopped.current || tries.length >= 5) return;
    stopped.current = true;
    const off = Math.abs(xRef.current - 50);
    window.setTimeout(() => setTries((t) => [...t, off]), 500);
  };
  return (
    <div className="lesson-stage" onPointerDown={stop}>
      <div className="lesson-bar">
        <div className="lesson-bar-centre" />
        <div className="lesson-bar-shard" style={{ left: `${x}%` }}>
          ◆
        </div>
      </div>
      <p>Tap anywhere to stop it dead centre.</p>
      <small>
        Try {Math.min(5, tries.length + 1)} of 5{tries.length ? ` · last ${tries[tries.length - 1].toFixed(1)}% off` : ''}
      </small>
    </div>
  );
}

// 📜 Lore: five plain questions.
function Lore({ done, day }: { done: Done; day: number }) {
  const [qs] = useState<Question[]>(() => loreFor(day));
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const q = qs[i];
  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    const total = right + (ok ? 1 : 0);
    setRight(total);
    window.setTimeout(() => {
      if (i + 1 >= qs.length) done(total);
      else {
        setI(i + 1);
        setPicked(null);
      }
    }, 900);
  };
  return (
    <div className="lesson-stage">
      <p className="lesson-q">
        <small>
          Question {i + 1} of 5 · {right} right
        </small>
        <br />
        <b>{q.q}</b>
      </p>
      <div className="lesson-options">
        {q.options.map((o, k) => (
          <button key={o} className={`ability-btn${picked !== null && k === q.answer ? ' right' : picked === k ? ' wrong' : ''}`} onClick={() => pick(k)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LessonGame({ id, day, done: onDone }: { id: ClassId; day: number; done: Done }) {
  // a steady callback that only ever fires once, so the class's timers never restart
  const ref = useRef(onDone);
  ref.current = onDone;
  const fired = useRef(false);
  const done = useCallback((score: number) => {
    if (fired.current) return;
    fired.current = true;
    ref.current(score);
  }, []);
  if (id === 'reflex') return <Reflex done={done} />;
  if (id === 'memory') return <Memory done={done} />;
  if (id === 'aim') return <Aim done={done} />;
  if (id === 'timing') return <Timing done={done} />;
  return <Lore done={done} day={day} />;
}
