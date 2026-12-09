'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CITIES, DEEDS, DEEDS_PER_DAY, FESTIVAL_AFTER, MAP_H, MAP_W, MILESTONES, NATIONS, NATION_BY_ID, type NationId, UNCHARTED, cityLevelNeeds } from './data';

// The Nations map game: one shared map, live for everyone.

interface View {
  ready: boolean;
  signedIn?: boolean;
  me: { nation: NationId; used: number; left: number; deeds: number; festivalToday: boolean } | null;
  nations: { id: NationId; points: number; members: number; open: boolean }[];
  cities: { id: string; level: number; progress: number }[];
  world: { explored: number; shraveaOpen: boolean };
  feed: { id: number; name: string; nation: string; kind: string; text: string; at: string }[];
  online: { name: string; nation: string }[];
  top: { name: string; nation: string; deeds: number }[];
}
interface Box {
  x: number;
  y: number;
  w: number;
}
// the map starts on the south-east corner, where the nations are
const START: Box = { x: 360, y: 210, w: 640 };
const WHOLE: Box = { x: 0, y: 0, w: MAP_W };
const pts = (shape: [number, number][]) => shape.map(([x, y]) => `${x},${y}`).join(' ');

export default function NationsGame() {
  const [view, setView] = useState<View | null>(null);
  const [box, setBox] = useState<Box>(START);
  const [picked, setPicked] = useState<NationId | null>(null);
  const [city, setCity] = useState<string>('');
  const [target, setTarget] = useState<NationId | ''>('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [shout, setShout] = useState('');
  const [busy, setBusy] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/nations', { cache: 'no-store' });
      setView(await r.json());
    } catch {
      /* offline */
    }
  }, []);
  useEffect(() => {
    void load();
    // live: everyone's deeds appear as they happen
    const t = window.setInterval(() => !document.hidden && void load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await fetch('/api/nations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      setNote(r.ok ? (d.message ? { ok: true, text: d.message } : null) : { ok: false, text: d.error ?? 'That didn’t work.' });
      await load();
    } finally {
      setBusy(false);
    }
  }

  // zoom and drag the map
  const h = (box.w * MAP_H) / MAP_W;
  const clamp = (b: Box): Box => {
    const w = Math.min(MAP_W, Math.max(160, b.w));
    const hh = (w * MAP_H) / MAP_W;
    return { w, x: Math.min(MAP_W - w, Math.max(0, b.x)), y: Math.min(MAP_H - hh, Math.max(0, b.y)) };
  };
  const zoom = (f: number, cx = 0.5, cy = 0.5) =>
    setBox((b) => {
      const bh = (b.w * MAP_H) / MAP_W;
      const w = Math.min(MAP_W, Math.max(160, b.w / f));
      const nh = (w * MAP_H) / MAP_W;
      return clamp({ w, x: b.x + (b.w - w) * cx, y: b.y + (bh - nh) * cy });
    });
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0015), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    };
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => svg.removeEventListener('wheel', wheel);
  }, []);

  const mine = view?.me ? NATION_BY_ID.get(view.me.nation) : null;
  const shown = picked ? NATION_BY_ID.get(picked) : mine;
  const stat = (id: NationId) => view?.nations.find((n) => n.id === id);
  const explored = view?.world.explored ?? 0;
  const fog = Math.max(0.25, 0.85 - explored / 2000); // exploring lightens the uncharted lands
  const nextMilestone = MILESTONES.find((m) => m.at > explored);
  const myCities = CITIES.filter((c) => c.nation === view?.me?.nation);

  if (!view) return <p>Loading the map…</p>;
  if (!view.ready) return <p className="event-error">Nations isn’t set up yet: the site owner has to run the new SQL.</p>;
  return (
    <div className="nations">
      <div className="nations-top">
        <span>👥 {view.online.length} online now</span>
        <span>
          🧭 Explored together: {explored.toLocaleString()}
          {nextMilestone ? ` (next discovery at ${nextMilestone.at})` : ''}
        </span>
        {mine && (
          <span style={{ color: mine.color }}>
            {mine.emblem} {mine.name} · {view.me!.left}/{DEEDS_PER_DAY} deeds left today
          </span>
        )}
      </div>
      <div className="nations-body">
        <div className="nations-mapwrap">
          <svg
            ref={svgRef}
            className="nations-map"
            viewBox={`${box.x} ${box.y} ${box.w} ${h}`}
            onPointerDown={(e) => {
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              const r = e.currentTarget.getBoundingClientRect();
              const dx = ((e.clientX - d.x) / r.width) * box.w;
              const dy = ((e.clientY - d.y) / r.height) * h;
              drag.current = { ...d, x: e.clientX, y: e.clientY };
              setBox((b) => clamp({ ...b, x: b.x - dx, y: b.y - dy }));
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            role="img"
            aria-label="Map of the nations"
          >
            <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#0c4a6e" />
            {/* the uncharted lands, dim until explored */}
            <polygon points={pts(UNCHARTED)} fill="#475569" stroke="#334155" strokeWidth={2} />
            <polygon points={pts(UNCHARTED)} fill="#020617" opacity={fog} />
            <text x={360} y={300} fill="#94a3b8" fontSize={26} textAnchor="middle" opacity={0.7}>
              Uncharted lands
            </text>
            {NATIONS.map((n) => {
              const s = stat(n.id);
              const sealed = n.locked && !view.world.shraveaOpen;
              return (
                <g key={n.id} onClick={() => setPicked(n.id)} style={{ cursor: 'pointer' }}>
                  <polygon points={pts(n.shape)} fill={n.color} fillOpacity={view.me?.nation === n.id ? 0.85 : 0.6} stroke={picked === n.id ? '#fff' : '#0f172a'} strokeWidth={picked === n.id ? 4 : 2} />
                  {sealed && <polygon points={pts(n.shape)} fill="#64748b" opacity={0.75} />}
                  <text x={n.label[0]} y={n.label[1]} fill="#0f172a" fontSize={n.id === 'shravea' ? 11 : 17} fontWeight={800} textAnchor="middle">
                    {n.emblem} {n.name}
                  </text>
                  {s && !sealed && (
                    <text x={n.label[0]} y={n.label[1] + 16} fill="#0f172a" fontSize={11} textAnchor="middle">
                      {s.points.toLocaleString()} pts · {s.members} players
                    </text>
                  )}
                  {sealed && (
                    <text x={n.label[0]} y={n.label[1] + 14} fill="#e2e8f0" fontSize={9} textAnchor="middle">
                      ⛈ sealed
                    </text>
                  )}
                </g>
              );
            })}
            {CITIES.map((c) => {
              const lv = view.cities.find((x) => x.id === c.id);
              if (c.nation === 'shravea' && !view.world.shraveaOpen) return null;
              return (
                <g key={c.id}>
                  <circle cx={c.at[0]} cy={c.at[1]} r={7} fill="#fff" stroke="#0f172a" strokeWidth={2} />
                  <text x={c.at[0]} y={c.at[1] - 11} fill="#fff" stroke="#0f172a" strokeWidth={3} paintOrder="stroke" fontSize={13} fontWeight={800} textAnchor="middle">
                    {c.icon} {c.name} {lv ? `Lv ${lv.level}` : ''}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="world-map-zoom">
            <button type="button" onClick={() => zoom(1.5)} aria-label="Zoom in">
              ＋
            </button>
            <button type="button" onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">
              －
            </button>
            <button type="button" onClick={() => setBox(START)} title="The nations" aria-label="Back to the nations">
              ◎
            </button>
            <button type="button" onClick={() => setBox(WHOLE)} title="The whole map" aria-label="Whole map">
              ⤢
            </button>
          </div>
        </div>

        <div className="nations-side">
          {note && <p className={note.ok ? 'event-ok' : 'event-error'}>{note.text}</p>}
          {!view.signedIn && <p>Sign in to join a nation.</p>}
          {shown && (
            <section className="nations-card" style={{ borderColor: shown.color }}>
              <h2>
                {shown.emblem} {shown.name}
              </h2>
              <p>{shown.blurb}</p>
              <p className="gacha-fine">
                Neighbours: {shown.neighbours.map((n) => NATION_BY_ID.get(n)?.name).join(', ')}
              </p>
              {CITIES.filter((c) => c.nation === shown.id).map((c) => {
                const lv = view.cities.find((x) => x.id === c.id);
                return (
                  <p key={c.id}>
                    {c.icon} <b>{c.name}</b> (level {lv?.level ?? 1}, {lv?.progress ?? 0}/{cityLevelNeeds(lv?.level ?? 1)} builds to the next): {c.special}
                  </p>
                );
              })}
              {view.signedIn && view.me?.nation !== shown.id && (
                <button className="ability-btn" disabled={busy || (shown.locked && !view.world.shraveaOpen)} onClick={() => post({ action: 'join', nation: shown.id })}>
                  {shown.locked && !view.world.shraveaOpen ? '⛈ Sealed by storms' : `Join ${shown.name}`}
                </button>
              )}
            </section>
          )}
          {view.me && mine && (
            <section className="nations-card">
              <h3>Your deeds today ({view.me.left} left)</h3>
              {myCities.length > 0 && (
                <p>
                  City:{' '}
                  <select value={city || myCities[0].id} onChange={(e) => setCity(e.target.value)} aria-label="City">
                    {myCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.name}
                        {c.bonus ? ` (${c.bonus} ×2)` : ''}
                      </option>
                    ))}
                  </select>{' '}
                  Trade with:{' '}
                  <select value={target || mine.neighbours[0]} onChange={(e) => setTarget(e.target.value as NationId)} aria-label="Trade partner">
                    {mine.neighbours.map((n) => (
                      <option key={n} value={n}>
                        {NATION_BY_ID.get(n)?.name}
                      </option>
                    ))}
                  </select>
                </p>
              )}
              <div className="nations-deeds">
                {DEEDS.map((d) => (
                  <button
                    key={d.id}
                    className="ability-btn"
                    disabled={busy || view.me!.left <= 0 || (d.id === 'festival' && (view.me!.used < FESTIVAL_AFTER || view.me!.festivalToday))}
                    title={d.blurb}
                    onClick={() => post({ action: 'deed', deed: d.id, city: city || myCities[0]?.id, target: target || mine.neighbours[0] })}
                  >
                    {d.icon} {d.name} <small>+{d.points}</small>
                  </button>
                ))}
              </div>
              <p className="gacha-fine">{DEEDS_PER_DAY} deeds a day. Trading from Okofaar and defending at Rahafaar count double for Konavolo.</p>
            </section>
          )}
          <section className="nations-card">
            <h3>📣 Live</h3>
            {view.me && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!shout.trim()) return;
                  void post({ action: 'shout', text: shout });
                  setShout('');
                }}
              >
                <input value={shout} onChange={(e) => setShout(e.target.value)} maxLength={140} placeholder="Shout to everyone…" aria-label="Shout" />
              </form>
            )}
            <ul className="nations-feed">
              {view.feed.map((f) => (
                <li key={f.id} style={{ borderLeftColor: NATION_BY_ID.get(f.nation as NationId)?.color ?? '#64748b' }}>
                  {f.kind === 'shout' ? (
                    <>
                      <b>{f.name}:</b> {f.text}
                    </>
                  ) : (
                    f.text
                  )}{' '}
                  <small>{new Date(f.at).toLocaleTimeString()}</small>
                </li>
              ))}
              {view.feed.length === 0 && <li>Nothing yet. Be the first!</li>}
            </ul>
          </section>
          <section className="nations-card">
            <h3>🏆 Nations</h3>
            <ol>
              {[...view.nations]
                .sort((a, b) => b.points - a.points)
                .map((n) => (
                  <li key={n.id}>
                    {NATION_BY_ID.get(n.id)?.emblem} {NATION_BY_ID.get(n.id)?.name}: {n.points.toLocaleString()} ({n.members} players)
                  </li>
                ))}
            </ol>
            <h3>Most deeds</h3>
            <ol>
              {view.top.map((p, i) => (
                <li key={i}>
                  {NATION_BY_ID.get(p.nation as NationId)?.emblem} {p.name}: {p.deeds}
                </li>
              ))}
            </ol>
            <h3>Online now</h3>
            <p>{view.online.map((p) => `${NATION_BY_ID.get(p.nation as NationId)?.emblem ?? ''} ${p.name}`).join(' · ') || 'Nobody else right now.'}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
