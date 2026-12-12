'use client';

import type { ReactNode } from 'react';
import type { BuildingId, Res } from './rules';

// Regnum's artwork: everything drawn in ink on parchment, like an old map. Each building and resource has its own
// little drawing (64 × 64), and the kingdom itself is a hand-drawn map with a coast, a river, mountains and forests.

const INK = '#3b2a1a';
const ink = { stroke: INK, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const thin = { ...ink, strokeWidth: 1.2 };

// a little hatching, like an engraver's shading
const hatch = (x: number, y: number, w: number, h: number, gap = 4) =>
  Array.from({ length: Math.floor(w / gap) }, (_, i) => <line key={i} x1={x + i * gap} y1={y + h} x2={x + i * gap + h * 0.6} y2={y} {...thin} opacity={0.5} />);

const DRAWINGS: Record<BuildingId | 'empty', ReactNode> = {
  empty: (
    <g {...thin} fill="none" opacity={0.55}>
      <path d="M18 44 q2 -6 4 0 M24 46 q2 -7 4 0 M40 40 q2 -6 4 0 M46 42 q2 -7 4 0 M30 30 q2 -5 4 0" />
    </g>
  ),
  house: (
    <g {...ink}>
      <path d="M14 30 L32 14 L50 30" fill="#a0522d" />
      <rect x="18" y="30" width="28" height="20" fill="#e9d8a6" />
      <rect x="28" y="38" width="8" height="12" fill="#6b4226" />
      <rect x="20" y="34" width="6" height="6" fill="#bcd4e6" />
      <rect x="40" y="16" width="5" height="9" fill="#8b5a2b" />
      <path d="M42 12 q2 -3 0 -5 q-2 -2 0 -4" {...thin} fill="none" />
    </g>
  ),
  farm: (
    <g {...ink}>
      <path d="M8 52 Q32 36 56 52 Z" fill="#d4b26a" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${12 + i * 3} ${50 - i * 2.5} Q32 ${40 - i * 2} ${52 - i * 3} ${50 - i * 2.5}`} {...thin} fill="none" />
      ))}
      <rect x="36" y="18" width="16" height="14" fill="#b5452b" />
      <path d="M34 19 L44 11 L54 19" fill="#7a2e1d" />
      <path d="M40 32 V26 H48 V32" fill="#5b3a1a" />
      <path d="M14 30 l0 -10 M11 23 l3 -3 l3 3 M12 27 l2 -2 l2 2" {...thin} fill="none" />
    </g>
  ),
  lumber: (
    <g {...ink}>
      <path d="M20 12 L12 34 H28 Z" fill="#4f6b3a" />
      <path d="M20 20 L14 40 H26 Z" fill="#5c7d44" />
      <line x1="20" y1="40" x2="20" y2="48" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={30 + i * 2} y={48 - i * 7} width="22" height="7" rx="3.5" fill="#a07040" />
          <circle cx={52 + i * 2} cy={51.5 - i * 7} r="3.5" fill="#d9b382" />
        </g>
      ))}
      <path d="M44 20 l8 -8 M50 10 l4 4 l-3 3 z" fill="#9aa3ad" />
    </g>
  ),
  quarry: (
    <g {...ink}>
      <path d="M8 52 L8 36 L20 36 L20 28 L34 28 L34 20 L52 20 L56 52 Z" fill="#b7ab98" />
      {hatch(10, 38, 8, 12)}
      {hatch(36, 22, 14, 10)}
      <path d="M22 50 h10 v-8 h-10 z" fill="#9d917d" />
      <path d="M40 34 l10 10 M46 30 q6 2 8 8" {...ink} fill="none" />
    </g>
  ),
  mine: (
    <g {...ink}>
      <path d="M4 52 Q16 14 32 12 Q48 14 60 52 Z" fill="#8a7b66" />
      {hatch(14, 26, 10, 18, 5)}
      <path d="M22 52 V38 Q32 26 42 38 V52" fill="#241a10" />
      <path d="M22 38 Q32 26 42 38" {...ink} fill="none" />
      <line x1="20" y1="52" x2="44" y2="52" />
      <path d="M26 56 h12 M28 52 v4 M36 52 v4" {...thin} />
      <circle cx="50" cy="26" r="2" fill="#c9a227" />
    </g>
  ),
  market: (
    <g {...ink}>
      <rect x="12" y="30" width="40" height="18" fill="#e9d8a6" />
      <path d="M10 30 L16 18 H48 L54 30 Z" fill="#f2e4c4" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${16 + i * 8} 18 L${12 + i * 10} 30 H${22 + i * 10} L${24 + i * 8} 18 Z`} fill={i % 2 ? '#a83a2c' : '#f2e4c4'} {...thin} />
      ))}
      <circle cx="22" cy="40" r="4" fill="#c9a227" />
      <circle cx="32" cy="42" r="3" fill="#7d9b4a" />
      <rect x="38" y="37" width="8" height="7" fill="#a07040" />
    </g>
  ),
  workshop: (
    <g {...ink}>
      <rect x="10" y="26" width="30" height="24" fill="#cdb48a" />
      <path d="M8 27 L25 14 L42 27" fill="#5b4632" />
      <rect x="20" y="36" width="10" height="14" fill="#5b3a1a" />
      <circle cx="48" cy="40" r="9" fill="#9aa3ad" />
      <circle cx="48" cy="40" r="3" fill="#e9d8a6" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return <line key={i} x1={48 + Math.cos(a) * 9} y1={40 + Math.sin(a) * 9} x2={48 + Math.cos(a) * 12} y2={40 + Math.sin(a) * 12} {...ink} strokeWidth={3} />;
      })}
    </g>
  ),
  barracks: (
    <g {...ink}>
      <path d="M6 50 L18 30 L30 50 Z" fill="#c2a878" />
      <path d="M26 50 L40 26 L54 50 Z" fill="#b39566" />
      <path d="M18 30 V50 M40 26 V50" {...thin} />
      <line x1="40" y1="26" x2="40" y2="10" />
      <path d="M40 10 L52 14 L40 18 Z" fill="#a83a2c" />
      <path d="M8 56 l6 -14 M12 56 l2 -6" {...thin} />
    </g>
  ),
  wall: (
    <g {...ink}>
      <path d="M6 50 V28 H12 V22 H20 V28 H26 V22 H34 V28 H40 V22 H48 V28 H54 V22 H60 V50 Z" fill="#b7ab98" />
      {[0, 1, 2].map((r) => (
        <line key={r} x1="6" y1={34 + r * 6} x2="60" y2={34 + r * 6} {...thin} opacity={0.6} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((c) => (
        <line key={c} x1={12 + c * 9 + (c % 2) * 3} y1="28" x2={12 + c * 9 + (c % 2) * 3} y2="50" {...thin} opacity={0.4} />
      ))}
    </g>
  ),
  tower: (
    <g {...ink}>
      <rect x="22" y="22" width="20" height="30" fill="#9d917d" />
      <path d="M18 24 L32 4 L46 24 Z" fill="#46365e" />
      <rect x="28" y="30" width="8" height="10" rx="4" fill="#e7d27a" />
      <path d="M32 4 l1.5 -3 M30 2 h4" {...thin} />
      {hatch(24, 42, 16, 8)}
      <path d="M50 14 l2 4 l4 1 l-4 1 l-2 4 l-2 -4 l-4 -1 l4 -1 z" fill="#e7d27a" {...thin} />
    </g>
  ),
  storehouse: (
    <g {...ink}>
      <rect x="10" y="24" width="34" height="26" fill="#b5452b" />
      <path d="M8 25 L27 10 L46 25" fill="#7a2e1d" />
      <path d="M20 50 V34 H34 V50 M20 34 L34 50 M34 34 L20 50" fill="#e9d8a6" {...thin} />
      <rect x="46" y="38" width="12" height="12" fill="#a07040" />
      <path d="M46 38 L58 50 M58 38 L46 50" {...thin} />
    </g>
  ),
  portal: (
    <g {...ink}>
      <path d="M14 54 V28 Q32 6 50 28 V54" fill="none" strokeWidth={7} stroke="#8a7b66" />
      <path d="M14 54 V28 Q32 6 50 28 V54" fill="none" />
      <path d="M20 54 V30 Q32 14 44 30 V54 Z" fill="#6c4f8f" opacity={0.85} />
      <path d="M32 40 m-8 0 a8 8 0 1 0 8 -8 a5 5 0 1 1 -5 5" {...thin} stroke="#e9d8a6" fill="none" />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={24 + i * 8} cy={20 + (i % 2) * 4} r="1.4" fill="#e7d27a" stroke="none" />
      ))}
    </g>
  ),
};

export function BuildingArt({ id, size = 48 }: { id: BuildingId | 'empty'; size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="regnum-ink">
      {DRAWINGS[id]}
    </svg>
  );
}

const RES_DRAWINGS: Record<Res, ReactNode> = {
  food: (
    <g {...ink}>
      {[-6, 0, 6].map((d) => (
        <path key={d} d={`M${32 + d} 52 Q${32 + d * 1.4} 30 ${32 + d * 2} 12`} fill="none" />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <ellipse key={i} cx={30 + (i % 2) * 6} cy={16 + i * 6} rx="3" ry="5" fill="#d4b26a" />
      ))}
      <path d="M24 38 h16" strokeWidth={3} stroke="#a83a2c" />
    </g>
  ),
  wood: (
    <g {...ink}>
      <rect x="8" y="24" width="44" height="16" rx="8" fill="#a07040" />
      <ellipse cx="52" cy="32" rx="6" ry="8" fill="#d9b382" />
      <ellipse cx="52" cy="32" rx="2.5" ry="3.5" fill="none" {...thin} />
      <path d="M16 28 h20 M18 36 h24" {...thin} />
    </g>
  ),
  stone: (
    <g {...ink}>
      <path d="M10 46 L16 26 L34 18 L52 28 L54 46 Z" fill="#b7ab98" />
      <path d="M16 26 L30 32 L34 18 M30 32 L52 28 M30 32 L28 46" {...thin} fill="none" />
    </g>
  ),
  ore: (
    <g {...ink}>
      <path d="M10 46 L18 24 L38 16 L54 30 L50 48 Z" fill="#7a6f64" />
      <path d="M22 30 l6 -3 l4 4 l-6 3 z M36 36 l6 -2 l2 5 l-6 1 z" fill="#c9a227" {...thin} />
    </g>
  ),
  gold: (
    <g {...ink}>
      <circle cx="32" cy="32" r="18" fill="#d4af37" />
      <circle cx="32" cy="32" r="13" fill="none" {...thin} />
      <path d="M32 24 v16 M27 28 q5 -4 10 0 q-10 4 0 8 q-5 4 -10 0" {...thin} fill="none" />
    </g>
  ),
  gems: (
    <g {...ink}>
      <path d="M18 24 L26 14 H38 L46 24 L32 52 Z" fill="#5f8fb4" />
      <path d="M18 24 H46 M26 14 L32 24 L38 14 M32 24 L32 52" {...thin} fill="none" />
    </g>
  ),
  mana: (
    <g {...ink}>
      <path d="M26 10 h12 M28 10 v10 Q14 28 18 42 Q22 54 32 54 Q42 54 46 42 Q50 28 36 20 V10" fill="#8f73b8" />
      <path d="M22 40 q10 -6 20 0" {...thin} fill="none" stroke="#e9d8a6" />
      <circle cx="30" cy="34" r="1.6" fill="#e9d8a6" stroke="none" />
    </g>
  ),
  crowns: (
    <g {...ink}>
      <path d="M10 46 L8 20 L22 32 L32 14 L42 32 L56 20 L54 46 Z" fill="#d4af37" />
      <rect x="10" y="46" width="44" height="7" fill="#b8902a" />
      {[20, 32, 44].map((x) => (
        <circle key={x} cx={x} cy="49.5" r="2" fill="#a83a2c" {...thin} />
      ))}
      {[8, 32, 56].map((x, i) => (
        <circle key={x} cx={x} cy={i === 1 ? 12 : 18} r="2.4" fill="#f4e7c5" {...thin} />
      ))}
    </g>
  ),
};
export function ResArt({ id, size = 22 }: { id: Res; size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="regnum-ink">
      {RES_DRAWINGS[id]}
    </svg>
  );
}

// Roman numerals for building levels, as an old map would write them
export const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? String(n);

// The kingdom map: a hand-drawn land with the 6 × 6 plots laid out on it.
export const MAP = { w: 640, h: 600, x0: 140, y0: 120, cell: 60 };
export function MapBackdrop({ name, banner }: { name: string; banner: string }) {
  return (
    <g>
      <defs>
        {/* a slight wobble, so lines look drawn by hand */}
        <filter id="regnum-rough">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="3" />
        </filter>
        <radialGradient id="regnum-age" cx="50%" cy="50%" r="70%">
          <stop offset="60%" stopColor="#f1e3c0" />
          <stop offset="100%" stopColor="#c8a46a" />
        </radialGradient>
        <pattern id="regnum-sea" width="16" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 6 q4 -4 8 0 t8 0" fill="none" stroke="#5a7f86" strokeWidth="0.9" opacity="0.55" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={MAP.w} height={MAP.h} fill="url(#regnum-age)" />
      {/* the sea round the edges */}
      <rect x="0" y="0" width={MAP.w} height={MAP.h} fill="url(#regnum-sea)" />
      <g filter="url(#regnum-rough)">
        {/* the land */}
        <path d="M70 120 Q60 60 150 70 Q240 40 330 62 Q440 40 520 80 Q600 110 584 210 Q610 300 580 390 Q600 480 520 530 Q430 575 320 552 Q210 580 130 540 Q50 500 62 410 Q36 320 58 230 Q48 170 70 120 Z" fill="#ead9b0" {...ink} strokeWidth={2.4} />
        <path d="M78 128 Q70 72 152 80 Q240 52 330 72 Q438 52 512 90 Q588 118 572 212 Q598 300 568 388 Q588 470 512 520 Q428 562 320 542 Q212 568 136 530 Q62 494 74 410 Q50 320 70 232 Q60 176 78 128 Z" fill="none" stroke={INK} strokeWidth={0.8} opacity={0.5} />
        {/* a river winding down to the sea */}
        <path d="M600 140 Q520 160 540 230 Q560 300 500 320 Q450 336 470 400 Q490 470 420 520 Q400 540 380 580" fill="none" stroke="#6f9aa3" strokeWidth={6} opacity={0.75} />
        <path d="M600 140 Q520 160 540 230 Q560 300 500 320 Q450 336 470 400 Q490 470 420 520 Q400 540 380 580" fill="none" stroke={INK} strokeWidth={0.8} />
        {/* mountains in the north */}
        {[[170, 98], [205, 88], [240, 100], [400, 86], [440, 96], [475, 90]].map(([x, y], i) => (
          <g key={i}>
            <path d={`M${x - 18} ${y + 14} L${x} ${y - 14} L${x + 18} ${y + 14}`} fill="#d8c69c" {...ink} />
            <path d={`M${x} ${y - 14} L${x + 5} ${y + 14}`} stroke={INK} strokeWidth={0.8} />
            {[0, 1, 2].map((k) => (
              <line key={k} x1={x + 2 + k * 3} y1={y - 4 + k * 5} x2={x + 6 + k * 3} y2={y + 2 + k * 5} stroke={INK} strokeWidth={0.7} opacity={0.6} />
            ))}
          </g>
        ))}
        {/* forests to the west and east */}
        {[[96, 230], [104, 262], [92, 296], [110, 330], [96, 366], [108, 404], [548, 262], [556, 296], [544, 470], [560, 430]].map(([x, y], i) => (
          <g key={i}>
            <line x1={x} y1={y + 6} x2={x} y2={y + 14} stroke={INK} strokeWidth={1.4} />
            <circle cx={x} cy={y} r={9} fill="#9fae7a" {...ink} strokeWidth={1.4} />
          </g>
        ))}
        {/* a road out of the kingdom */}
        <path d="M320 480 Q300 520 330 552" fill="none" stroke={INK} strokeWidth={1.2} strokeDasharray="4 4" />
      </g>
      {/* the title cartouche */}
      <g>
        <path d="M200 18 H440 Q452 30 440 46 H200 Q188 30 200 18 Z" fill="#f4e7c5" {...ink} />
        <path d="M200 18 Q186 8 178 20 Q186 32 200 30 M440 18 Q454 8 462 20 Q454 32 440 30" fill="#e2cfa1" {...thin} />
        <text x="320" y="38" textAnchor="middle" className="regnum-title-text">
          {banner} {name}
        </text>
      </g>
      {/* compass rose */}
      <g transform="translate(570 520)">
        <circle r="26" fill="none" {...thin} />
        <circle r="20" fill="none" {...thin} opacity={0.6} />
        <path d="M0 -30 L5 0 L0 30 L-5 0 Z" fill={INK} />
        <path d="M-30 0 L0 5 L30 0 L0 -5 Z" fill="#f4e7c5" {...thin} />
        <text y="-34" textAnchor="middle" className="regnum-compass">
          N
        </text>
      </g>
      {/* a sea serpent, as old maps had */}
      <g transform="translate(36 520)" {...thin} fill="none">
        <path d="M0 0 q8 -14 16 0 q8 14 16 0 q8 -14 16 0" />
        <circle cx="-2" cy="-2" r="1.5" fill={INK} />
      </g>
      {/* the frame */}
      <rect x="6" y="6" width={MAP.w - 12} height={MAP.h - 12} fill="none" stroke={INK} strokeWidth={2} />
      <rect x="12" y="12" width={MAP.w - 24} height={MAP.h - 24} fill="none" stroke={INK} strokeWidth={0.8} />
    </g>
  );
}
// the drawing on its own, to place inside the map
export const drawingOf = (id: BuildingId | 'empty') => DRAWINGS[id];
