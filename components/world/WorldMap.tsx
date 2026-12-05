'use client';

import { useEffect, useRef } from 'react';
import { BIOMES, CELL, GRID, ISLANDS, type Island, SEA_LEVEL, SECRET_ISLAND, TOWNS, WORLD_HALF, biomeAt, cellOf, groundHeight, isSeen, islandDiscovered, spawnOf } from './atlas';

// The map: the whole world, drawn from the same heights and biomes as the game, shaded like hills. It starts dark and
// fills in as you explore. Also the island choice screen, where you pick where to go.

const SIZE = 400; // pixels across the world
const STEP = (WORLD_HALF * 2) / SIZE;
let baseCache: HTMLCanvasElement | null = null;

function base(): HTMLCanvasElement {
  if (baseCache) return baseCache;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const image = g.createImageData(SIZE, SIZE);
  const heights = new Float32Array(SIZE * SIZE);
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const x = -WORLD_HALF + px * STEP;
      const z = -WORLD_HALF + py * STEP;
      heights[py * SIZE + px] = Math.hypot(x - SECRET_ISLAND.x, z - SECRET_ISLAND.z) < SECRET_ISLAND.r * 1.5 ? -3 : groundHeight(x, z);
    }
  }
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const x = -WORLD_HALF + px * STEP;
      const z = -WORLD_HALF + py * STEP;
      const h = heights[py * SIZE + px];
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
        // hill shading: light from the top left
        const west = heights[py * SIZE + Math.max(0, px - 1)];
        const north = heights[Math.max(0, py - 1) * SIZE + px];
        const shade = Math.max(-0.35, Math.min(0.35, (west - h + (north - h)) * 0.18));
        r = Math.max(0, Math.min(255, r * (1 + shade) + (h > 12 ? 30 : 0)));
        gr = Math.max(0, Math.min(255, gr * (1 + shade) + (h > 12 ? 30 : 0)));
        b = Math.max(0, Math.min(255, b * (1 + shade) + (h > 12 ? 30 : 0)));
      }
      const i = (py * SIZE + px) * 4;
      image.data[i] = r;
      image.data[i + 1] = gr;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  baseCache = canvas;
  return canvas;
}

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
  const px = (v: number) => ((v + WORLD_HALF) / (WORLD_HALF * 2)) * SIZE * 2; // map pixels at 2x

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    g.imageSmoothingEnabled = true;
    g.drawImage(base(), 0, 0, SIZE * 2, SIZE * 2);
    // the parts you haven't been to are dark
    for (let cz = 0; cz < GRID; cz++) {
      for (let cx = 0; cx < GRID; cx++) {
        if (isSeen(seen, cz * GRID + cx)) continue;
        g.fillStyle = 'rgba(8, 12, 28, 0.93)';
        g.fillRect(cx * ((SIZE * 2) / GRID) - 0.5, cz * ((SIZE * 2) / GRID) - 0.5, (SIZE * 2) / GRID + 1, (SIZE * 2) / GRID + 1);
      }
    }
    g.textAlign = 'center';
    g.font = 'bold 12px sans-serif';
    g.lineWidth = 4;
    g.strokeStyle = '#020617';
    for (const island of ISLANDS) {
      const found = islandDiscovered(seen, island);
      g.fillStyle = found ? '#fff' : '#64748b';
      const label = found ? island.name : '???';
      g.strokeText(label, px(island.x), px(island.z) + island.r * 0.04 + 5);
      g.fillText(label, px(island.x), px(island.z) + island.r * 0.04 + 5);
    }
    for (const town of TOWNS) {
      if (!isSeen(seen, cellOf(town.x, town.z))) continue;
      g.fillStyle = '#fde047';
      g.fillRect(px(town.x) - 4, px(town.z) - 4, 8, 8);
      g.strokeStyle = '#020617';
      g.lineWidth = 2;
      g.strokeRect(px(town.x) - 4, px(town.z) - 4, 8, 8);
    }
    if (house) {
      g.font = '16px sans-serif';
      g.fillText('🏠', px(house.x), px(house.z) + 5);
    }
    for (const o of others) {
      g.fillStyle = o.color;
      g.beginPath();
      g.arc(px(o.x), px(o.z), 5, 0, Math.PI * 2);
      g.fill();
    }
    if (secret) {
      g.font = 'bold 13px sans-serif';
      g.fillStyle = '#f0abfc';
      g.strokeText('✨ Secret Isle', px(SECRET_ISLAND.x), px(SECRET_ISLAND.z));
      g.fillText('✨ Secret Isle', px(SECRET_ISLAND.x), px(SECRET_ISLAND.z));
    }
    if (me) {
      g.fillStyle = '#ef4444';
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(px(me.x), px(me.z), 7, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  });

  function click(e: React.MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WORLD_HALF * 2 - WORLD_HALF;
    const z = ((e.clientY - rect.top) / rect.height) * WORLD_HALF * 2 - WORLD_HALF;
    const hit = ISLANDS.filter((i) => Math.hypot(i.x - x, i.z - z) < i.r * 1.15).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    if (onTravel && hit && (hit.id === ISLANDS[0].id || islandDiscovered(seen, hit))) onTravel(hit);
  }

  const known = ISLANDS.filter((i) => islandDiscovered(seen, i));
  return (
    <div className="world-panel world-map">
      <div className="world-panel-head">
        <h2>{mode === 'pick' ? '🏝 Choose your island' : '🗺 World map'}</h2>
        <small>
          {known.length}/{ISLANDS.length} islands found · the map fills in as you explore
        </small>
        {onClose && (
          <button className="ability-btn story-skip" onClick={onClose}>
            ✕ Close
          </button>
        )}
      </div>
      <div className="world-map-body">
        <canvas ref={ref} width={SIZE * 2} height={SIZE * 2} onClick={click} aria-label="World map" />
        <ul className="world-islands">
          {ISLANDS.map((island) => {
            const found = island.id === ISLANDS[0].id || islandDiscovered(seen, island);
            const dock = spawnOf(island);
            return (
              <li key={island.id} className={found ? '' : 'unknown'}>
                <button disabled={!found || !onTravel} onClick={() => onTravel?.(island)} title={found ? island.blurb : 'Not found yet'}>
                  <b>{found ? island.name : '???'}</b>
                  <small>
                    {found ? `${island.size} · ${BIOMES[island.core].name}${island.town ? ' · town' : ''}` : 'Explore to find it'}
                  </small>
                </button>
                <span hidden>{dock.x}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="gacha-fine">{mode === 'pick' ? 'Pick an island you’ve found to start there.' : 'No warping: swim, fly or buy a boat from a Navigator. 🔴 you · 🟡 towns · 🏠 your house.'}</p>
    </div>
  );
}
