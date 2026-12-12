'use client';

import { useEffect, useRef, useState } from 'react';
import { BUILT_ISLANDS, BOUNCE_ISLAND, DOME, SKY_ISLAND, BIOMES, CELL, GRID, ISLANDS, type Island, LANDMARKS, NPCS, NPC_INFO, SEA_LEVEL, SECRET_ISLAND, TOWNS, WORLD_HALF, biomeAt, cellOf, groundHeight, isSeen, islandDiscovered } from './atlas';
import { quirkOf } from './quirks';

const EVERY_ISLAND = [...ISLANDS, ...BUILT_ISLANDS];
import { type MapView, MAX_ZOOM, WHOLE, clampView, panBy, spanOf, toMap, toWorld, zoomAt } from './mapView';

// The map: the whole world, drawn from the same heights and biomes as the game, shaded like hills. It starts dark and
// fills in as you explore. Zoom with the wheel, a pinch or the buttons, and drag to look around; zoomed in, the
// land is redrawn sharp, with landmarks, houses and townspeople.

const OUT = 800; // canvas pixels across
const BASE = 400; // the whole-world picture
const LANDMARK_ICON: Record<string, string> = { lighthouse: '🗼', pyramid: '🔺', baobab: '🌳', spire: '❄️', temple: '🛕', shipwreck: '⚓', sakura: '🌸', arch: '🌉' };
let baseCache: HTMLCanvasElement | null = null;

// Paint the land in a square of the world onto a canvas of size × size pixels.
function paint(x0: number, z0: number, span: number, size: number, showSecret: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const step = span / size;
  const image = g.createImageData(size, size);
  const heights = new Float32Array(size * size);
  const hidden = (x: number, z: number) => !showSecret && Math.hypot(x - SECRET_ISLAND.x, z - SECRET_ISLAND.z) < SECRET_ISLAND.r * 1.5;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const x = x0 + (px + 0.5) * step;
      const z = z0 + (py + 0.5) * step;
      heights[py * size + px] = hidden(x, z) ? -3 : groundHeight(x, z);
    }
  // hill shading scales with how close you are
  const relief = Math.min(1.2, 0.18 * (15 / Math.max(0.5, step)) ** 0.5);
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const x = x0 + (px + 0.5) * step;
      const z = z0 + (py + 0.5) * step;
      const h = heights[py * size + px];
      let r: number;
      let gr: number;
      let b: number;
      if (h < SEA_LEVEL) {
        const depth = Math.min(1, (SEA_LEVEL - h) / 3);
        [r, gr, b] = [20 + (1 - depth) * 30, 90 + (1 - depth) * 80, 150 + (1 - depth) * 60];
      } else {
        const biome = biomeAt(x, z);
        const hex = (biome ? BIOMES[biome] : BIOMES.beach).map.replace('#', '');
        [r, gr, b] = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
        const west = heights[py * size + Math.max(0, px - 1)];
        const north = heights[Math.max(0, py - 1) * size + px];
        const shade = Math.max(-0.35, Math.min(0.35, (west - h + (north - h)) * relief));
        const snow = h > 12 ? 30 : 0;
        r = Math.max(0, Math.min(255, r * (1 + shade) + snow));
        gr = Math.max(0, Math.min(255, gr * (1 + shade) + snow));
        b = Math.max(0, Math.min(255, b * (1 + shade) + snow));
      }
      const i = (py * size + px) * 4;
      image.data[i] = r;
      image.data[i + 1] = gr;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  return canvas;
}
const base = () => (baseCache ??= paint(-WORLD_HALF, -WORLD_HALF, WORLD_HALF * 2, BASE, false));

export interface MapMarker {
  x: number;
  z: number;
  label?: string;
  color: string;
}

export default function WorldMap({
  seen,
  me,
  others = [],
  house,
  mode,
  onTravel,
  onClose,
  secret = false,
}: {
  seen: Uint8Array;
  me: { x: number; z: number } | null;
  others?: MapMarker[];
  house?: { x: number; z: number } | null;
  mode: 'map' | 'pick';
  onTravel?: (island: Island) => void;
  onClose?: () => void;
  secret?: boolean; // the Secret Isle has been unlocked
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<MapView>(WHOLE);
  const [detail, setDetail] = useState<{ view: MapView; canvas: HTMLCanvasElement } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; pinch: number | null }>({ moved: 0, pinch: null });

  // zoomed in, redraw the land sharp once the map stops moving
  useEffect(() => {
    if (view.zoom < 1.6) return setDetail(null);
    const t = window.setTimeout(() => {
      const span = spanOf(view);
      const size = view.zoom > 6 ? 400 : 320;
      setDetail({ view, canvas: paint(view.cx - span / 2, view.cz - span / 2, span, size, secret) });
    }, 160);
    return () => window.clearTimeout(t);
  }, [view, secret]);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const span = spanOf(view);
    const X = (x: number) => toMap(view, x, 0).fx * OUT;
    const Y = (z: number) => toMap(view, 0, z).fy * OUT;
    const inView = (x: number, z: number, pad = 0) => Math.abs(x - view.cx) < span / 2 + pad && Math.abs(z - view.cz) < span / 2 + pad;
    g.imageSmoothingEnabled = true;
    g.fillStyle = '#0b1226';
    g.fillRect(0, 0, OUT, OUT);
    if (detail && detail.view === view) g.drawImage(detail.canvas, 0, 0, OUT, OUT);
    else {
      // the whole-world picture, cut down to what's in view (soft until the sharp one is ready)
      const k = BASE / (WORLD_HALF * 2);
      g.drawImage(base(), (view.cx - span / 2 + WORLD_HALF) * k, (view.cz - span / 2 + WORLD_HALF) * k, span * k, span * k, 0, 0, OUT, OUT);
    }
    // the parts you haven't been to are dark
    const cellPx = (CELL / span) * OUT;
    g.fillStyle = 'rgba(8, 12, 28, 0.93)';
    const c0 = Math.max(0, Math.floor((view.cx - span / 2 + WORLD_HALF) / CELL));
    const c1 = Math.min(GRID - 1, Math.floor((view.cx + span / 2 + WORLD_HALF) / CELL));
    const r0 = Math.max(0, Math.floor((view.cz - span / 2 + WORLD_HALF) / CELL));
    const r1 = Math.min(GRID - 1, Math.floor((view.cz + span / 2 + WORLD_HALF) / CELL));
    for (let cz = r0; cz <= r1; cz++)
      for (let cx = c0; cx <= c1; cx++) {
        if (isSeen(seen, cz * GRID + cx)) continue;
        g.fillRect(X(cx * CELL - WORLD_HALF) - 0.5, Y(cz * CELL - WORLD_HALF) - 0.5, cellPx + 1, cellPx + 1);
      }
    const seenAt = (x: number, z: number) => isSeen(seen, cellOf(x, z));
    const text = (s: string, x: number, y: number, size: number, color: string) => {
      g.font = `bold ${size}px sans-serif`;
      g.lineWidth = Math.max(3, size / 3);
      g.strokeStyle = '#020617';
      g.fillStyle = color;
      g.strokeText(s, x, y);
      g.fillText(s, x, y);
    };
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // up close: landmarks, houses and the townspeople
    if (view.zoom >= 3)
      for (const l of LANDMARKS) if (inView(l.x, l.z, 30) && seenAt(l.x, l.z)) text(`${LANDMARK_ICON[l.kind] ?? '◆'}${view.zoom >= 5 ? ` ${l.name}` : ''}`, X(l.x), Y(l.z) - (view.zoom >= 5 ? 0 : 0), view.zoom >= 5 ? 15 : 18, '#fef3c7');
    if (view.zoom >= 8)
      for (const t of TOWNS) {
        if (!inView(t.x, t.z, 40) || !seenAt(t.x, t.z)) continue;
        const s = Math.max(4, (5 / span) * OUT);
        for (const h of t.houses) {
          g.fillStyle = '#d6b98c';
          g.strokeStyle = '#422006';
          g.lineWidth = 1.5;
          g.fillRect(X(h.x) - s / 2, Y(h.z) - s / 2, s, s);
          g.strokeRect(X(h.x) - s / 2, Y(h.z) - s / 2, s, s);
        }
      }
    if (view.zoom >= 12) for (const n of NPCS) if (inView(n.x, n.z, 5) && seenAt(n.x, n.z)) text(NPC_INFO[n.kind].icon, X(n.x), Y(n.z), 14, '#fff');
    // towns
    for (const town of TOWNS) {
      if (!inView(town.x, town.z, 40) || !seenAt(town.x, town.z)) continue;
      if (view.zoom >= 8) text(town.name, X(town.x), Y(town.z) - 26, 14, '#fde047');
      else {
        g.fillStyle = '#fde047';
        g.strokeStyle = '#020617';
        g.lineWidth = 2;
        g.fillRect(X(town.x) - 4, Y(town.z) - 4, 8, 8);
        g.strokeRect(X(town.x) - 4, Y(town.z) - 4, 8, 8);
      }
    }
    // island names (only the nearest ones when zoomed right in)
    for (const island of EVERY_ISLAND) {
      if (!inView(island.x, island.z, island.r)) continue;
      const found = islandDiscovered(seen, island);
      const size = Math.min(22, 12 + Math.log2(view.zoom) * 2);
      const y = view.zoom >= 8 ? Y(island.z - island.r * 0.8) : Y(island.z) + 5;
      text(found ? `${quirkOf(island.id)?.icon ?? ''} ${island.name}`.trim() : '???', X(island.x), y, size, found ? '#ffffff' : '#94a3b8');
    }
    // the built islands
    for (const s of [{ ...SKY_ISLAND, label: '☁️ Aetheria (in the sky)' }, { ...DOME, label: '🫧 Abyssia (under the sea)' }, { ...BOUNCE_ISLAND, label: '🤸 Bouncia' }])
      if (inView(s.x, s.z, s.r) && seenAt(s.x, s.z)) text(s.label, X(s.x), Y(s.z) - 14, 13, '#a5f3fc');
    if (house && inView(house.x, house.z, 10)) text('🏠', X(house.x), Y(house.z), 16 + Math.min(8, view.zoom), '#fff');
    for (const o of others) {
      if (!inView(o.x, o.z, 10)) continue;
      g.fillStyle = o.color;
      g.beginPath();
      g.arc(X(o.x), Y(o.z), 5, 0, Math.PI * 2);
      g.fill();
    }
    if (secret && inView(SECRET_ISLAND.x, SECRET_ISLAND.z, SECRET_ISLAND.r)) text('✨ Secret Isle', X(SECRET_ISLAND.x), Y(SECRET_ISLAND.z), 14, '#f0abfc');
    if (me && inView(me.x, me.z, 10)) {
      g.fillStyle = '#ef4444';
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(X(me.x), Y(me.z), 7, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // a scale bar
    const nice = [10, 25, 50, 100, 250, 500, 1000, 2000].find((d) => (d / span) * OUT > 70) ?? 2000;
    const w = (nice / span) * OUT;
    g.fillStyle = 'rgba(2, 6, 23, 0.7)';
    g.fillRect(OUT - w - 26, OUT - 34, w + 16, 26);
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(OUT - w - 18, OUT - 14);
    g.lineTo(OUT - 18, OUT - 14);
    g.stroke();
    text(`${nice} m`, OUT - w / 2 - 18, OUT - 24, 11, '#fff');
  });

  // ----- zooming and dragging: mouse wheel, pinch, drag, buttons -----
  const frac = (e: { clientX: number; clientY: number }) => {
    const rect = ref.current!.getBoundingClientRect();
    return { fx: (e.clientX - rect.left) / rect.width, fy: (e.clientY - rect.top) / rect.height };
  };
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const { fx, fy } = frac(e);
      setView((v) => zoomAt(v, fx, fy, Math.exp(-e.deltaY * 0.0018)));
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => canvas.removeEventListener('wheel', wheel);
  }, []);
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { moved: 0, pinch: null };
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const list = [...pointers.current.entries()];
    if (list.length >= 2) {
      // pinch: zoom round the middle of the two fingers
      const other = list.find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 4) {
        const mid = frac({ clientX: (e.clientX + other.x) / 2, clientY: (e.clientY + other.y) / 2 });
        setView((v) => zoomAt(v, mid.fx, mid.fy, after / before));
      }
      gesture.current.moved += 10;
    } else {
      const dfx = (e.clientX - prev.x) / rect.width;
      const dfy = (e.clientY - prev.y) / rect.height;
      gesture.current.moved += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
      setView((v) => panBy(v, dfx, dfy));
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function up(e: React.PointerEvent<HTMLCanvasElement>) {
    const wasTap = pointers.current.size === 1 && gesture.current.moved < 6;
    pointers.current.delete(e.pointerId);
    if (wasTap && e.type === 'pointerup') tap(e);
  }
  function tap(e: { clientX: number; clientY: number }) {
    if (!onTravel) return;
    const { fx, fy } = frac(e);
    const { x, z } = toWorld(view, fx, fy);
    const hit = EVERY_ISLAND.filter((i) => Math.hypot(i.x - x, i.z - z) < i.r * 1.15).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    if (hit && (hit.id === ISLANDS[0].id || islandDiscovered(seen, hit))) onTravel(hit);
  }
  const zoomBy = (f: number) => setView((v) => zoomAt(v, 0.5, 0.5, f));
  const focus = (x: number, z: number, zoom: number) => setView(clampView({ cx: x, cz: z, zoom }));

  const known = EVERY_ISLAND.filter((i) => islandDiscovered(seen, i));
  return (
    <div className="world-panel world-map">
      <div className="world-panel-head">
        <h2>{mode === 'pick' ? '🏝 Choose your island' : '🗺 World map'}</h2>
        <small>
          {known.length}/{EVERY_ISLAND.length} islands found · the map fills in as you explore
        </small>
        {onClose && (
          <button className="ability-btn story-skip" onClick={onClose}>
            ✕ Close
          </button>
        )}
      </div>
      <div className="world-map-body">
        <div className="world-map-frame">
          <canvas ref={ref} width={OUT} height={OUT} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="World map: drag to move, pinch or scroll to zoom" />
          <div className="world-map-zoom">
            <button type="button" onClick={() => zoomBy(1.6)} disabled={view.zoom >= MAX_ZOOM} aria-label="Zoom in">
              ＋
            </button>
            <button type="button" onClick={() => zoomBy(1 / 1.6)} disabled={view.zoom <= 1} aria-label="Zoom out">
              －
            </button>
            {me && (
              <button type="button" onClick={() => focus(me.x, me.z, Math.max(view.zoom, 6))} aria-label="Centre on me" title="Centre on me">
                ◎
              </button>
            )}
            <button type="button" onClick={() => setView(WHOLE)} aria-label="Whole world" title="Whole world">
              ⤢
            </button>
            <small>×{view.zoom < 10 ? view.zoom.toFixed(1) : Math.round(view.zoom)}</small>
          </div>
        </div>
        <ul className="world-islands">
          {EVERY_ISLAND.map((island) => {
            const found = island.id === ISLANDS[0].id || islandDiscovered(seen, island);
            return (
              <li key={island.id} className={found ? '' : 'unknown'}>
                <button
                  disabled={!found}
                  onClick={() => (onTravel ? onTravel(island) : focus(island.x, island.z, Math.max(4, Math.min(MAX_ZOOM, 2400 / island.r / 6))))}
                  title={found ? island.blurb : 'Not found yet'}
                >
                  <b>{found ? island.name : '???'}</b>
                  <small>{found ? `${island.size} · ${BIOMES[island.core].name}${island.town ? ' · town' : ''}${quirkOf(island.id) ? ` · ${quirkOf(island.id)!.icon} ${quirkOf(island.id)!.name}` : ''}` : 'Explore to find it'}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="gacha-fine">
        {mode === 'pick' ? 'Pick an island you’ve found to start there.' : 'Scroll, pinch or use ＋/－ to zoom; drag to look around; tap an island in the list to fly the map there. Swim, fly or sail between islands (a Warp Crystal card can warp you to a town you’ve found). 🔴 you · 🟡 towns · 🏠 your house.'}
      </p>
    </div>
  );
}
