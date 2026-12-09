import { ISLAND_BY_ID, ISLANDS, SEA_LEVEL, TIER_INFO, type TownPlace, cultureAt, groundHeight, portOf } from './atlas';

// What's in each town, and where: shared by the drawing (builders) and the bumping-into (solids), so they always
// match. Cities have a fountain, a market, walls and lamps; towns a well and a few stalls; villages a fire pit, hay
// and fences. Towns by the sea have a pier with boats, and cities by the sea a lighthouse.

export type FeatureKind = 'fountain' | 'stall' | 'well' | 'firepit' | 'lamp' | 'wall' | 'obelisk' | 'hay' | 'fence' | 'crate' | 'pier' | 'post' | 'boat' | 'lighthouse' | 'clocktower' | 'billboard' | 'road' | 'windmill' | 'watertower' | 'bench';
export interface Feature {
  kind: FeatureKind;
  x: number;
  z: number;
  y: number; // the ground (or deck) it stands on
  yaw: number;
  w: number; // size across
  d: number; // size along
  h: number; // height
  color?: string;
  solid?: boolean; // you bump into it / stand on it
}
// Houses are built in the style of the island's people; cities mix in tall apartment blocks.
export type HouseStyle = 'adobe' | 'cabin' | 'stilt' | 'pagoda' | 'hut' | 'bungalow' | 'stone' | 'cottage' | 'apartment';
const STYLE_OF_CULTURE = { desert: 'adobe', north: 'cabin', jungle: 'stilt', blossom: 'pagoda', savanna: 'hut', reef: 'bungalow', fire: 'stone', meadow: 'cottage' } as const;
const STYLE_HEIGHT: Record<HouseStyle, number> = { adobe: 3.2, cabin: 3, stilt: 4.6, pagoda: 4, hut: 2.8, bungalow: 2.8, stone: 3.5, cottage: 3, apartment: 9 };
export function houseStyle(town: TownPlace, i: number): HouseStyle {
  if (town.tier === 'city' && i % 2 === 0) return 'apartment';
  return STYLE_OF_CULTURE[cultureAt(ISLAND_BY_ID.get(town.island) ?? ISLANDS[0])];
}
export function houseHeight(town: TownPlace, i: number): number {
  const style = houseStyle(town, i);
  return style === 'apartment' ? STYLE_HEIGHT.apartment + (i % 3) * 2.5 : STYLE_HEIGHT[style];
}
export const PIER_DECK = SEA_LEVEL + 1.1;
const STALL_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];

const cache = new Map<string, Feature[]>();
export function layoutOf(town: TownPlace): Feature[] {
  const have = cache.get(town.id);
  if (have) return have;
  const out: Feature[] = [];
  const info = TIER_INFO[town.tier];
  const g = (x: number, z: number) => groundHeight(x, z);
  const at = (r: number, a: number) => ({ x: town.x + Math.cos(a) * r, z: town.z + Math.sin(a) * r });
  const add = (f: Omit<Feature, 'y'> & { y?: number }) => out.push({ y: f.y ?? g(f.x, f.z), ...f });
  // the middle
  if (town.tier === 'city') {
    add({ kind: 'fountain', x: town.x, z: town.z, yaw: 0, w: 4.4, d: 4.4, h: 0.9, solid: true });
    const o = at(5.5, 2.3);
    add({ kind: 'clocktower', x: o.x, z: o.z, yaw: 2.3, w: 3.2, d: 3.2, h: 16, solid: true });
    // a ring road between the market and the houses
    add({ kind: 'road', x: town.x, z: town.z, yaw: 0, w: info.ring - 3.2, d: info.ring - 5.4, h: 0.06 });
    for (let i = 0; i < 3; i++) {
      const b = at(info.ring + 3.6, (i / 3) * Math.PI * 2 + 1.1);
      add({ kind: 'billboard', x: b.x, z: b.z, yaw: -((i / 3) * Math.PI * 2 + 1.1), w: 0.3, d: 4, h: 4.2, color: ['#f472b6', '#38bdf8', '#facc15'][i] });
    }
    for (let i = 0; i < 4; i++) {
      const b = at(info.npcRing + 2.2, (i / 4) * Math.PI * 2 + 0.9);
      add({ kind: 'bench', x: b.x, z: b.z, yaw: -((i / 4) * Math.PI * 2 + 0.9), w: 0.6, d: 2, h: 0.5 });
    }
  } else if (town.tier === 'town') {
    add({ kind: 'firepit', x: town.x, z: town.z, yaw: 0, w: 2, d: 2, h: 0.4, solid: true });
    const w = at(3.6, 2.6);
    add({ kind: 'well', x: w.x, z: w.z, yaw: 0, w: 2, d: 2, h: 1.1, solid: true });
    // a windmill on the farmland islands, a water tower elsewhere
    const culture = cultureAt(ISLAND_BY_ID.get(town.island) ?? ISLANDS[0]);
    const m = at(info.ring + 4.2, 4.1);
    if (culture === 'meadow' || culture === 'savanna') add({ kind: 'windmill', x: m.x, z: m.z, yaw: 4.1, w: 3, d: 3, h: 9, solid: true });
    else add({ kind: 'watertower', x: m.x, z: m.z, yaw: 0, w: 3, d: 3, h: 8, solid: true });
  } else {
    add({ kind: 'firepit', x: town.x, z: town.z, yaw: 0, w: 2, d: 2, h: 0.4, solid: true });
  }
  // market stalls between the townspeople and the houses
  const stalls = town.tier === 'city' ? 6 : town.tier === 'town' ? 3 : 0;
  const stallRing = (info.npcRing + info.ring) / 2 + 0.3;
  for (let i = 0; i < stalls; i++) {
    const a = (i / stalls) * Math.PI * 2 + 0.2 + Math.PI / 9;
    const p = at(stallRing, a);
    add({ kind: 'stall', x: p.x, z: p.z, yaw: -a + Math.PI / 2, w: 2.6, d: 1.6, h: 2.4, color: STALL_COLORS[(i + town.name.length) % STALL_COLORS.length] });
  }
  // lamps round cities and towns
  const lamps = town.tier === 'city' ? 10 : town.tier === 'town' ? 5 : 0;
  for (let i = 0; i < lamps; i++) {
    const a = (i / lamps) * Math.PI * 2 + 0.55;
    const p = at(info.ring + 3.6, a);
    add({ kind: 'lamp', x: p.x, z: p.z, yaw: 0, w: 0.3, d: 0.3, h: 3.4 });
  }
  // a low wall round a city, with four gates
  if (town.tier === 'city') {
    const r = town.radius - 2.5;
    const pieces = 28;
    for (let i = 0; i < pieces; i++) {
      if (i % 7 === 0) continue; // the gates
      const a = ((i + 0.5) / pieces) * Math.PI * 2;
      const p = at(r, a);
      add({ kind: 'wall', x: p.x, z: p.z, yaw: -a, w: 1, d: ((Math.PI * 2 * r) / pieces) * 1.02, h: 1.8, solid: true });
    }
  }
  // villages: fences, hay and crates
  if (town.tier === 'village') {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.9;
      const p = at(info.ring + 3.2, a);
      add({ kind: 'hay', x: p.x, z: p.z, yaw: a, w: 1.3, d: 1.3, h: 1.1, solid: true });
      const f = at(town.radius - 1.5, a + 0.4);
      add({ kind: 'fence', x: f.x, z: f.z, yaw: -a - 0.4, w: 0.2, d: 4, h: 1 });
    }
  }
  // the harbour: a pier out to sea, posts, boats, crates and (for cities) a lighthouse
  const port = portOf(town);
  if (port) {
    const dx = Math.sin(port.yaw);
    const dz = Math.cos(port.yaw);
    const step = 4;
    for (let s = 0; s < port.length / step; s++) {
      const d = s * step + step / 2 - 2;
      const x = port.x + dx * d;
      const z = port.z + dz * d;
      add({ kind: 'pier', x, z, y: PIER_DECK, yaw: port.yaw, w: 3.4, d: step + 0.05, h: 0.4, solid: true });
      if (s % 2 === 0) for (const side of [-1.6, 1.6]) add({ kind: 'post', x: x + dz * side, z: z - dx * side, y: SEA_LEVEL - 1.5, yaw: 0, w: 0.3, d: 0.3, h: 3.4 });
    }
    for (const [side, along] of [[-4.3, port.length * 0.55], [4.3, port.length * 0.8]]) {
      add({ kind: 'boat', x: port.x + dx * along + dz * side, z: port.z + dz * along - dx * side, y: SEA_LEVEL - 0.1, yaw: port.yaw, w: 2.4, d: 5, h: 1 });
    }
    const c = { x: port.x + dx * 3, z: port.z + dz * 3 };
    add({ kind: 'crate', x: c.x + dz * 1.1, z: c.z - dx * 1.1, y: PIER_DECK, yaw: port.yaw, w: 0.9, d: 0.9, h: 0.9, solid: true });
    if (port.lighthouse) add({ kind: 'lighthouse', x: port.lighthouse.x, z: port.lighthouse.z, yaw: 0, w: 4.4, d: 4.4, h: 15, solid: true });
  }
  cache.set(town.id, out);
  return out;
}
