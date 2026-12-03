// The world's map: 19 islands, their biomes, towns, houses and landmarks. Pure data and maths (no drawing), shared by the
// game, the map and the server, so everything agrees on where things are.

export const WORLD_HALF = 1000; // the world runs from -1000 to 1000 in both directions
export const SEA_LEVEL = -0.55;

export type BiomeId = 'beach' | 'plains' | 'forest' | 'jungle' | 'desert' | 'savanna' | 'snow' | 'swamp' | 'volcano' | 'mountain' | 'cherry' | 'badlands' | 'meadow' | 'reef';
export interface Biome {
  id: BiomeId;
  name: string;
  ground: string;
  ground2: string;
  tree: 'none' | 'oak' | 'jungle' | 'cactus' | 'acacia' | 'pine' | 'dead' | 'cherry' | 'palm';
  trees: number; // how thick, 0 to 1
  map: string; // colour on the map
}
export const BIOMES: Record<BiomeId, Biome> = {
  beach: { id: 'beach', name: 'Beach', ground: '#f2d49b', ground2: '#e7c27d', tree: 'palm', trees: 0.05, map: '#f2d49b' },
  plains: { id: 'plains', name: 'Plains', ground: '#86d96a', ground2: '#65c24d', tree: 'oak', trees: 0.05, map: '#7dd35f' },
  forest: { id: 'forest', name: 'Forest', ground: '#4ade80', ground2: '#22a355', tree: 'oak', trees: 0.5, map: '#2f9e55' },
  jungle: { id: 'jungle', name: 'Jungle', ground: '#22c55e', ground2: '#15803d', tree: 'jungle', trees: 0.7, map: '#15803d' },
  desert: { id: 'desert', name: 'Desert', ground: '#f4d58d', ground2: '#e8b960', tree: 'cactus', trees: 0.05, map: '#efca7b' },
  savanna: { id: 'savanna', name: 'Savanna', ground: '#d9c460', ground2: '#c0a847', tree: 'acacia', trees: 0.08, map: '#cdb552' },
  snow: { id: 'snow', name: 'Snowfield', ground: '#f1f5f9', ground2: '#cbd5e1', tree: 'pine', trees: 0.25, map: '#e2e8f0' },
  swamp: { id: 'swamp', name: 'Swamp', ground: '#5b7a3a', ground2: '#3f5d2b', tree: 'dead', trees: 0.3, map: '#4b6b34' },
  volcano: { id: 'volcano', name: 'Volcanic ash', ground: '#44403c', ground2: '#7f1d1d', tree: 'none', trees: 0, map: '#7f2e2e' },
  mountain: { id: 'mountain', name: 'Mountains', ground: '#78716c', ground2: '#a8a29e', tree: 'pine', trees: 0.08, map: '#8b8581' },
  cherry: { id: 'cherry', name: 'Cherry grove', ground: '#a7e8a0', ground2: '#f9a8d4', tree: 'cherry', trees: 0.4, map: '#f0a9c8' },
  badlands: { id: 'badlands', name: 'Badlands', ground: '#c2703d', ground2: '#a3532a', tree: 'none', trees: 0, map: '#b8643a' },
  meadow: { id: 'meadow', name: 'Meadow', ground: '#a3e635', ground2: '#84cc16', tree: 'oak', trees: 0.03, map: '#9fdc3c' },
  reef: { id: 'reef', name: 'Coral reef', ground: '#fbcfe8', ground2: '#67e8f9', tree: 'palm', trees: 0.03, map: '#8de0e8' },
};

export type Profile = 'flat' | 'hills' | 'dunes' | 'peaks' | 'volcano' | 'atoll';
export type Landmark = 'lighthouse' | 'pyramid' | 'baobab' | 'spire' | 'temple' | 'shipwreck' | 'sakura' | 'arch';

export interface Town {
  name: string;
  dx: number; // from the island's centre
  dz: number;
  minLevel: number; // world level needed to move into a house
  houses: number;
  safe: boolean; // nothing attacks here, and no PvP
}
export interface Island {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
  size: 'tiny' | 'small' | 'medium' | 'big';
  core: BiomeId;
  mid: BiomeId;
  profile: Profile;
  amp: number; // how tall the land gets
  seed: number;
  landmark?: Landmark;
  town?: Town;
  blurb: string;
}

export const ISLANDS: Island[] = [
  { id: 'bacika', name: 'Bacika Island', x: 0, z: 0, r: 82, size: 'medium', core: 'mountain', mid: 'forest', profile: 'peaks', amp: 14, seed: 1, landmark: 'lighthouse', town: { name: 'Bacika Village', dx: 0, dz: 44, minLevel: 1, houses: 5, safe: true }, blurb: 'Where every adventure starts: a safe village, a forest and a mountain with a lighthouse.' },
  { id: 'sunscorch', name: 'Sunscorch Dunes', x: -330, z: 100, r: 142, size: 'big', core: 'badlands', mid: 'desert', profile: 'dunes', amp: 5, seed: 2, landmark: 'pyramid', town: { name: 'Oasis Rest', dx: 52, dz: 62, minLevel: 10, houses: 6, safe: true }, blurb: 'A huge desert with a pyramid at its heart.' },
  { id: 'goldenplains', name: 'Golden Plains', x: 350, z: -130, r: 150, size: 'big', core: 'savanna', mid: 'savanna', profile: 'hills', amp: 3, seed: 3, landmark: 'baobab', town: { name: 'Baobab Camp', dx: -44, dz: 70, minLevel: 14, houses: 6, safe: true }, blurb: 'Open savanna under a giant baobab tree.' },
  { id: 'frostmere', name: 'Frostmere', x: 40, z: -400, r: 120, size: 'big', core: 'snow', mid: 'snow', profile: 'peaks', amp: 8, seed: 4, landmark: 'spire', town: { name: 'Frost Hall', dx: 30, dz: 52, minLevel: 18, houses: 5, safe: true }, blurb: 'Frozen fields around a spire of ice.' },
  { id: 'emberpeak', name: 'Emberpeak', x: -400, z: -350, r: 130, size: 'big', core: 'volcano', mid: 'badlands', profile: 'volcano', amp: 24, seed: 5, blurb: 'An active volcano. Nobody lives here.' },
  { id: 'mossback', name: 'Mossback Jungle', x: 400, z: 340, r: 140, size: 'big', core: 'jungle', mid: 'jungle', profile: 'hills', amp: 4, seed: 6, landmark: 'temple', town: { name: 'Lianas', dx: -52, dz: -60, minLevel: 22, houses: 5, safe: true }, blurb: 'Thick jungle hiding an ancient temple.' },
  { id: 'mistwood', name: 'Mistwood Swamp', x: -60, z: 380, r: 100, size: 'medium', core: 'swamp', mid: 'swamp', profile: 'flat', amp: 1, seed: 7, landmark: 'shipwreck', blurb: 'Fog, bogs and a wrecked ship.' },
  { id: 'blossom', name: 'Blossom Isle', x: -600, z: -30, r: 72, size: 'small', core: 'cherry', mid: 'cherry', profile: 'hills', amp: 2, seed: 8, landmark: 'sakura', town: { name: 'Sakura', dx: 0, dz: 34, minLevel: 8, houses: 4, safe: true }, blurb: 'A calm island of cherry trees.' },
  { id: 'greywatch', name: 'Greywatch Peaks', x: 720, z: -380, r: 112, size: 'medium', core: 'mountain', mid: 'mountain', profile: 'peaks', amp: 20, seed: 9, landmark: 'arch', blurb: 'Tall cold mountains and a stone arch.' },
  { id: 'redrock', name: 'Redrock Mesa', x: -720, z: -330, r: 92, size: 'medium', core: 'badlands', mid: 'badlands', profile: 'peaks', amp: 9, seed: 10, landmark: 'arch', blurb: 'Red cliffs and canyons.' },
  { id: 'honeydew', name: 'Honeydew Meadow', x: -200, z: -170, r: 55, size: 'small', core: 'meadow', mid: 'meadow', profile: 'hills', amp: 1.6, seed: 11, blurb: 'A friendly little meadow.' },
  { id: 'pearl', name: 'Pearl Atoll', x: 190, z: 170, r: 52, size: 'small', core: 'reef', mid: 'reef', profile: 'atoll', amp: 1, seed: 12, blurb: 'A ring of sand round a bright lagoon.' },
  { id: 'elderwood', name: 'Elderwood', x: -560, z: 330, r: 96, size: 'medium', core: 'forest', mid: 'forest', profile: 'hills', amp: 3, seed: 13, town: { name: 'Wood Hollow', dx: 30, dz: 40, minLevel: 12, houses: 5, safe: true }, blurb: 'The oldest forest in the world.' },
  { id: 'whitecap', name: 'Whitecap', x: -100, z: -640, r: 60, size: 'small', core: 'snow', mid: 'snow', profile: 'hills', amp: 3, seed: 14, blurb: 'A small, cold island.' },
  { id: 'pebble', name: 'Pebble Cay', x: 170, z: -250, r: 26, size: 'tiny', core: 'beach', mid: 'beach', profile: 'flat', amp: 0.4, seed: 15, blurb: 'Hardly more than a sandbar.' },
  { id: 'driftwood', name: 'Driftwood Cay', x: -170, z: 520, r: 30, size: 'tiny', core: 'beach', mid: 'beach', profile: 'flat', amp: 0.4, seed: 16, blurb: 'Washed-up wood and a lonely palm.' },
  { id: 'verdant', name: 'Verdant Reach', x: 600, z: 70, r: 82, size: 'medium', core: 'plains', mid: 'plains', profile: 'hills', amp: 2.2, seed: 17, town: { name: 'Greenhaven', dx: 0, dz: 32, minLevel: 4, houses: 5, safe: true }, blurb: 'Green farmland, a good first stop.' },
  { id: 'mirage', name: 'Mirage Cay', x: -480, z: 520, r: 62, size: 'small', core: 'desert', mid: 'desert', profile: 'dunes', amp: 3, seed: 18, blurb: 'A shimmering patch of sand dunes.' },
  { id: 'cinder', name: 'Cinder Isle', x: 650, z: 420, r: 46, size: 'small', core: 'volcano', mid: 'badlands', profile: 'volcano', amp: 12, seed: 19, blurb: 'A smaller, angrier volcano.' },
];
export const ISLAND_BY_ID = new Map(ISLANDS.map((i) => [i.id, i]));
export const START_ISLAND = ISLANDS[0];

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// An island's outline isn't a circle: it bulges and dents round the coast.
const coastRadius = (island: Island, angle: number) => island.r * (1 + 0.2 * Math.sin(3 * angle + island.seed) + 0.11 * Math.sin(5 * angle + island.seed * 2) + 0.05 * Math.sin(9 * angle + island.seed * 3));

export interface Spot {
  island: Island;
  t: number; // 0 in the middle of the island, 1 at its coast
  d: number;
}
// Which island a point belongs to (the one it's most inside), if any.
export function islandAt(x: number, z: number): Spot | null {
  let best: Spot | null = null;
  for (const island of ISLANDS) {
    const dx = x - island.x;
    const dz = z - island.z;
    const d = Math.hypot(dx, dz);
    if (d > island.r * 1.4) continue;
    const t = d / coastRadius(island, Math.atan2(dz, dx));
    if (t < 1.1 && (!best || t < best.t)) best = { island, t, d };
  }
  return best;
}

// The towns, with their houses placed in a ring round the middle.
export interface House {
  id: string;
  x: number;
  z: number;
  yaw: number;
  town: string;
}
export interface TownPlace {
  id: string;
  island: string;
  name: string;
  x: number;
  z: number;
  minLevel: number;
  safe: boolean;
  houses: House[];
}
export const TOWNS: TownPlace[] = ISLANDS.filter((i) => i.town).map((island) => {
  const t = island.town!;
  const x = island.x + t.dx;
  const z = island.z + t.dz;
  const id = `${island.id}-town`;
  return {
    id,
    island: island.id,
    name: t.name,
    x,
    z,
    minLevel: t.minLevel,
    safe: t.safe,
    houses: Array.from({ length: t.houses }, (_, i) => {
      const a = (i / t.houses) * Math.PI * 2 + 0.4;
      return { id: `${id}:${i}`, x: x + Math.cos(a) * 11, z: z + Math.sin(a) * 11, yaw: -a + Math.PI / 2, town: id };
    }),
  };
});
export const HOUSE_BY_ID = new Map(TOWNS.flatMap((t) => t.houses.map((h) => [h.id, { house: h, town: t }] as const)));
export const TOWN_RADIUS = 16;
export function townAt(x: number, z: number): TownPlace | null {
  return TOWNS.find((t) => Math.hypot(x - t.x, z - t.z) <= TOWN_RADIUS) ?? null;
}
export const START_TOWN = TOWNS[0];

// The ground. Land rises from a beach, with each island's own kind of terrain; towns are flattened.
export function groundHeight(x: number, z: number): number {
  const spot = islandAt(x, z);
  if (!spot) return -3;
  const { island, t } = spot;
  if (t >= 1.02) return -3;
  const coast = smooth(1.0, 0.84, t); // 0 at the shore, 1 inland
  const dx = x - island.x;
  const dz = z - island.z;
  const a = island.amp;
  let rise = 0;
  switch (island.profile) {
    case 'flat':
      rise = Math.sin(x * 0.13 + island.seed) * Math.cos(z * 0.11) * a * 0.5;
      break;
    case 'hills':
      rise = (1.8 + Math.sin(x * 0.07 + island.seed) * Math.cos(z * 0.06) + Math.sin(x * 0.03 + z * 0.045 + island.seed) * 0.8) * a * 0.55; // never dips below the beach, so there are no lakes inland
      break;
    case 'dunes':
      rise = (Math.sin(x * 0.06 + Math.sin(z * 0.03 + island.seed) * 2.2) * 0.6 + 0.4) * a + Math.max(0, 1 - t) ** 2 * a * 0.6;
      break;
    case 'peaks': {
      const ridge = Math.abs(Math.sin(x * 0.045 + island.seed)) * Math.abs(Math.cos(z * 0.04 + island.seed * 2));
      rise = Math.max(0, 1 - t / 0.85) ** 1.5 * a * (0.75 + ridge * 0.5);
      break;
    }
    case 'volcano': {
      const cone = Math.max(0, 1 - t / 0.9) ** 1.25 * a;
      rise = cone - smooth(0.2, 0.08, t) * a * 0.55;
      break;
    }
    case 'atoll': {
      rise = -smooth(0.62, 0.4, t) * 5 + Math.sin(Math.atan2(dz, dx) * 7) * 0.2;
      break;
    }
  }
  let h = coast * (1.7 + rise) - 0.3 - (1 - coast) * 2.6;
  // town squares are level
  const town = townAt(x, z);
  if (town) {
    const flat = 1 - smooth(TOWN_RADIUS - 6, TOWN_RADIUS, Math.hypot(x - town.x, z - town.z));
    h = h * (1 - flat) + 1.9 * flat;
  }
  return h;
}

export function biomeAt(x: number, z: number): BiomeId | null {
  const spot = islandAt(x, z);
  if (!spot || spot.t >= 1.02) return null;
  const { island, t } = spot;
  if (island.profile === 'atoll') return t < 0.6 ? 'reef' : t > 0.9 ? 'beach' : 'reef';
  if (t > 0.86) return 'beach';
  return t < 0.38 ? island.core : island.mid;
}
export const isLand = (x: number, z: number) => groundHeight(x, z) > SEA_LEVEL + 0.15;

// A good place to arrive on an island: on the beach, on the side facing the middle of the world.
export function dockOf(island: Island): { x: number; z: number } {
  const toward = Math.atan2(-island.z, -island.x);
  for (const t of [0.8, 0.74, 0.68, 0.6, 0.5]) {
    const r = coastRadius(island, toward) * t;
    const x = island.x + Math.cos(toward) * r;
    const z = island.z + Math.sin(toward) * r;
    if (isLand(x, z)) return { x, z };
  }
  return { x: island.x, z: island.z };
}
export function spawnOf(island: Island): { x: number; z: number } {
  const town = TOWNS.find((t) => t.island === island.id);
  return town ? { x: town.x, z: town.z + 3 } : dockOf(island);
}

// ----- a tidy random number generator, so everything placed "randomly" is the same for everyone -----
export function rngFrom(seed: number) {
  let n = (Math.floor(seed) ^ 0x9e3779b9) >>> 0 || 1;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

// ----- landmarks -----
export interface LandmarkPlace {
  id: string;
  kind: Landmark;
  island: string;
  name: string;
  x: number;
  z: number;
}
const LANDMARK_NAMES: Record<Landmark, string> = { lighthouse: 'The Old Lighthouse', pyramid: 'Great Pyramid', baobab: 'The Great Baobab', spire: 'Ice Spire', temple: 'Sunken Temple', shipwreck: 'The Wreck', sakura: 'Giant Sakura', arch: 'Stone Arch' };
export const LANDMARKS: LandmarkPlace[] = ISLANDS.filter((i) => i.landmark).map((i) => {
  // the wreck sits near the coast, everything else in the middle
  const shore = i.landmark === 'shipwreck';
  return { id: `${i.id}-landmark`, kind: i.landmark!, island: i.id, name: LANDMARK_NAMES[i.landmark!], x: i.x + (shore ? i.r * 0.55 : 0), z: i.z + (shore ? i.r * 0.2 : 0) };
});

// ----- exploring: the map fills in as you go -----
export const CELL = 40;
export const GRID = (WORLD_HALF * 2) / CELL; // 50 x 50
export const CELLS = GRID * GRID;
export const cellOf = (x: number, z: number) => {
  const cx = Math.floor((x + WORLD_HALF) / CELL);
  const cz = Math.floor((z + WORLD_HALF) / CELL);
  return cx < 0 || cz < 0 || cx >= GRID || cz >= GRID ? -1 : cz * GRID + cx;
};
export const emptySeen = () => new Uint8Array(Math.ceil(CELLS / 8));
export const markSeen = (seen: Uint8Array, cell: number) => {
  if (cell < 0 || cell >= CELLS) return false;
  const had = (seen[cell >> 3] >> (cell & 7)) & 1;
  seen[cell >> 3] |= 1 << (cell & 7);
  return !had;
};
export const isSeen = (seen: Uint8Array, cell: number) => cell >= 0 && cell < CELLS && ((seen[cell >> 3] >> (cell & 7)) & 1) === 1;
export function encodeSeen(seen: Uint8Array): string {
  let s = '';
  for (const b of seen) s += String.fromCharCode(b);
  return btoa(s);
}
export function decodeSeen(text: unknown): Uint8Array {
  const out = emptySeen();
  if (typeof text !== 'string') return out;
  try {
    const s = atob(text);
    for (let i = 0; i < Math.min(s.length, out.length); i++) out[i] = s.charCodeAt(i);
  } catch {
    /* a broken string is just an empty map */
  }
  return out;
}
export const mergeSeen = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v | (b[i] ?? 0));
// Marks every cell within `radius` of a point (opening up the map around you).
export function reveal(seen: Uint8Array, x: number, z: number, radius: number): number {
  let fresh = 0;
  for (let dx = -radius; dx <= radius; dx += CELL / 2) for (let dz = -radius; dz <= radius; dz += CELL / 2) if (Math.hypot(dx, dz) <= radius && markSeen(seen, cellOf(x + dx, z + dz))) fresh++;
  return fresh;
}
export const countSeen = (seen: Uint8Array) => seen.reduce((n, b) => n + b.toString(2).split('1').length - 1, 0);
export const islandDiscovered = (seen: Uint8Array, island: Island) => {
  for (let a = 0; a < 6; a++) if (isSeen(seen, cellOf(island.x + Math.cos(a) * island.r * 0.5, island.z + Math.sin(a) * island.r * 0.5))) return true;
  return isSeen(seen, cellOf(island.x, island.z));
};
