// The world's map: 51 islands, their biomes, towns, houses and landmarks. Pure data and maths (no drawing), shared by the
// game, the map and the server, so everything agrees on where things are.

export const WORLD_HALF = 3000; // the world runs from -3000 to 3000 in both directions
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

// The first 19 islands, pushed twice as far apart as they were drawn, so there's a long stretch of sea between any two.
const SPREAD = 2;
const FIRST_ISLANDS: Island[] = ([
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
] as Island[]).map((i) => ({ ...i, x: i.x * SPREAD, z: i.z * SPREAD }));
// ----- 32 more islands, further out. Placed once by a fixed seed, so they're the same for everyone. -----
const MORE_NAMES = ['Coral Spire', 'Thornback', 'Moonfall Isle', 'Saltmarsh', 'Ashen Reach', 'Glimmer Cay', 'Brightwater', 'Kestrel Rock', 'Duskwood', 'Sunstone', 'Frostfang', 'Willowmere', 'Emberfall', 'Tidewatch', 'Mossy Knoll', 'Starfall Atoll', 'Grimshore', 'Amber Dunes', 'Cloudpeak', 'Whisperwind', 'Ironcliff', 'Lotus Isle', 'Cobalt Cay', 'Hollowstone', 'Rainhaven', 'Palm Paradise', 'Obsidian Isle', 'Sapphire Reef', 'Windmill Downs', 'Lantern Isle', 'Echo Isle', 'Crown Rock'];
const MORE_TOWNS = ['Port Coral', 'Thornholm', 'Moonhaven', 'Saltby', 'Glimmerport', 'Brightharbor', 'Duskvale', 'Sunstone Market', 'Willowby', 'Tidewatch Port', 'Knollton', 'Cloudreach', 'Rainhaven Port', 'Lotus Town'];
const KINDS: { core: BiomeId; mid: BiomeId; profile: Profile; amp: number; blurb: string }[] = [
  { core: 'reef', mid: 'reef', profile: 'atoll', amp: 1, blurb: 'A coral ring round a shallow lagoon.' },
  { core: 'forest', mid: 'plains', profile: 'hills', amp: 3, blurb: 'Woods and open fields.' },
  { core: 'mountain', mid: 'forest', profile: 'peaks', amp: 16, blurb: 'Steep peaks above a forest.' },
  { core: 'swamp', mid: 'swamp', profile: 'flat', amp: 1, blurb: 'Bogs, mist and crooked trees.' },
  { core: 'volcano', mid: 'badlands', profile: 'volcano', amp: 18, blurb: 'Ash and lava. Very dangerous.' },
  { core: 'beach', mid: 'beach', profile: 'flat', amp: 0.5, blurb: 'Bright sand all round.' },
  { core: 'meadow', mid: 'plains', profile: 'hills', amp: 2, blurb: 'Rolling green meadows.' },
  { core: 'jungle', mid: 'forest', profile: 'hills', amp: 4, blurb: 'Dense green jungle.' },
  { core: 'badlands', mid: 'desert', profile: 'dunes', amp: 5, blurb: 'Red rock and hot sand.' },
  { core: 'snow', mid: 'snow', profile: 'peaks', amp: 10, blurb: 'Frozen and windswept.' },
  { core: 'cherry', mid: 'meadow', profile: 'hills', amp: 2, blurb: 'Pink blossom everywhere.' },
  { core: 'savanna', mid: 'savanna', profile: 'hills', amp: 2.5, blurb: 'Wide dry grassland.' },
  { core: 'desert', mid: 'desert', profile: 'dunes', amp: 4, blurb: 'Endless dunes.' },
  { core: 'mountain', mid: 'snow', profile: 'peaks', amp: 22, blurb: 'Huge snowy mountains.' },
];
const LANDMARK_CYCLE: Landmark[] = ['lighthouse', 'arch', 'temple', 'shipwreck', 'spire', 'baobab', 'sakura', 'pyramid'];
const moreIslands = (): Island[] => {
  const out: Island[] = [];
  let state = 424242;
  const rng = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const placed = [...FIRST_ISLANDS];
  let towns = 0;
  for (let tries = 0; out.length < MORE_NAMES.length && tries < 40000; tries++) {
    const roll = rng();
    const size: Island['size'] = roll < 0.15 ? 'big' : roll < 0.5 ? 'medium' : roll < 0.85 ? 'small' : 'tiny';
    const r = size === 'big' ? 120 + rng() * 40 : size === 'medium' ? 70 + rng() * 40 : size === 'small' ? 40 + rng() * 24 : 22 + rng() * 10;
    const angle = rng() * Math.PI * 2;
    const dist = 1300 + rng() * 1600;
    const x = Math.round(Math.cos(angle) * dist);
    const z = Math.round(Math.sin(angle) * dist);
    if (Math.abs(x) + r * 1.4 > WORLD_HALF - 20 || Math.abs(z) + r * 1.4 > WORLD_HALF - 20) continue;
    // long stretches of open sea between them
    if (placed.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 1.35 + 220)) continue;
    const i = out.length;
    const kind = KINDS[i % KINDS.length];
    const id = MORE_NAMES[i].toLowerCase().replace(/[^a-z]+/g, '');
    const canTown = (size === 'big' || size === 'medium') && kind.profile !== 'volcano' && kind.profile !== 'atoll' && towns < MORE_TOWNS.length;
    const town: Town | undefined = canTown
      ? { name: MORE_TOWNS[towns], dx: 0, dz: Math.round(r * (kind.profile === 'peaks' ? 0.5 : 0.3)), minLevel: Math.min(40, Math.round(5 + dist / 45)), houses: size === 'big' ? 6 : 4, safe: true }
      : undefined;
    if (town) towns++;
    const island: Island = { id, name: MORE_NAMES[i], x, z, r: Math.round(r), size, core: kind.core, mid: kind.mid, profile: kind.profile, amp: kind.amp, seed: 20 + i, blurb: kind.blurb, town, landmark: i % 3 === 0 && kind.profile !== 'atoll' ? LANDMARK_CYCLE[(i / 3) % LANDMARK_CYCLE.length] : undefined };
    out.push(island);
    placed.push(island);
  }
  return out;
};
export const ISLANDS: Island[] = [...FIRST_ISLANDS, ...moreIslands()];
// ----- the Secret Isle: not on the map, and wrapped in mist until you've found its three relics -----
export const SECRET_ISLAND: Island = (() => {
  const r = 72;
  const spots = [
    [2650, 2650], [-2650, 2650], [2650, -2650], [-2650, -2650], [0, 2800], [2800, 0], [0, -2800], [-2800, 0],
  ];
  const [x, z] = spots.find(([sx, sz]) => ISLANDS.every((o) => Math.hypot(o.x - sx, o.z - sz) > (o.r + r) * 1.35 + 150)) ?? [2650, 2650];
  return { id: 'secret', name: 'The Secret Isle', x, z, r, size: 'medium', core: 'cherry', mid: 'reef', profile: 'peaks', amp: 12, seed: 99, landmark: 'spire', blurb: 'An island the maps forgot.' };
})();
export const SECRET_MIST = SECRET_ISLAND.r * 1.7; // the mist that keeps you out
export const SECRET_SHRINE = { x: SECRET_ISLAND.x, z: SECRET_ISLAND.z + SECRET_ISLAND.r * 0.35 };
// ----- built islands: an island with strange rules, a floating island in the sky and a dome under the sea -----
function openSea(seed: number, r: number, avoid: { x: number; z: number; r: number }[]): { x: number; z: number } {
  const random = rngFrom(seed);
  for (let k = 0; k < 4000; k++) {
    const x = Math.round((random() * 2 - 1) * (WORLD_HALF - r - 250));
    const z = Math.round((random() * 2 - 1) * (WORLD_HALF - r - 250));
    if ([...ISLANDS, SECRET_ISLAND, ...avoid].every((o) => Math.hypot(o.x - x, o.z - z) > (o.r + r) * 1.3 + 220)) return { x, z };
  }
  return { x: 0, z: WORLD_HALF - 300 };
}
export const BOUNCE_ISLAND: Island = { id: 'bouncia', name: 'Bouncia', ...openSea(31, 72, []), r: 72, size: 'medium', core: 'meadow', mid: 'cherry', profile: 'hills', amp: 2.5, seed: 120, blurb: 'Low gravity, bounce pads and speed tiles: nothing here follows the rules.' };
export const SKY_ISLAND = { id: 'aetheria', name: 'Aetheria', ...openSea(57, 60, [BOUNCE_ISLAND]), r: 46, top: 58, blurb: 'An island floating high in the sky. Fly up, or find the portal.' };
export const DOME = { id: 'abyssia', name: 'Abyssia', ...openSea(83, 50, [BOUNCE_ISLAND, { ...SKY_ISLAND, r: 60 }]), r: 40, floor: -14, blurb: 'A city under the sea, inside a glass dome. Dive in.' };
export const inDome = (x: number, z: number) => Math.hypot(x - DOME.x, z - DOME.z) < DOME.r;
export const onSkyIsland = (x: number, z: number) => Math.hypot(x - SKY_ISLAND.x, z - SKY_ISLAND.z) < SKY_ISLAND.r;
// what's strange about where you stand: low gravity on Bouncia
export const gravityAt = (x: number, z: number) => (Math.hypot(x - BOUNCE_ISLAND.x, z - BOUNCE_ISLAND.z) < BOUNCE_ISLAND.r * 1.05 ? 0.35 : 1);
// ----- more built islands, strange all over (their quirks are in quirks.ts) -----
function openSeaNear(seed: number, r: number): { x: number; z: number } {
  const random = rngFrom(seed);
  for (let k = 0; k < 4000; k++) {
    const x = Math.round((random() * 2 - 1) * 2650);
    const z = Math.round((random() * 2 - 1) * 2650);
    const avoid: { x: number; z: number; r: number }[] = [...ISLANDS, SECRET_ISLAND, BOUNCE_ISLAND, SKY_ISLAND, DOME];
    if (avoid.every((o) => Math.hypot(o.x - x, o.z - z) > (o.r + r) * 1.3 + 200)) return { x, z };
  }
  return { x: 0, z: -2700 };
}
const built = (id: string, name: string, seed: number, r: number, core: Island['core'], mid: Island['mid'], blurb: string, avoid: Island[]): Island => {
  const random = rngFrom(seed);
  let at = openSeaNear(seed, r);
  for (let k = 0; k < 50 && avoid.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < o.r + r + 260); k++) at = openSeaNear(seed + Math.floor(random() * 1e6), r);
  return { id, name, x: at.x, z: at.z, r, size: 'medium', core, mid, profile: 'hills', amp: 2, seed, blurb };
};
const garden = built('giantsgarden', 'Giant’s Garden', 1201, 70, 'meadow', 'forest', 'Mushrooms as tall as towers, and flowers bigger than houses.', []);
const glacia = built('glacia', 'Glacia', 1301, 66, 'snow', 'snow', 'A frozen island where the ground is solid ice. Slide!', [garden]);
const clockwork = built('clockwork', 'Clockwork Isle', 1401, 62, 'badlands', 'plains', 'An island that ticks: steam vents, gear towers and conveyor tiles.', [garden, glacia]);
const candy = built('candycove', 'Candy Cove', 1501, 64, 'cherry', 'cherry', 'Everything is sweet: sugar tiles, gumdrops and candy canes.', [garden, glacia, clockwork]);
export const BUILT_ISLANDS: Island[] = [garden, glacia, clockwork, candy];
export const ALL_ISLANDS: Island[] = [...ISLANDS, SECRET_ISLAND, BOUNCE_ISLAND, ...BUILT_ISLANDS];
// The three relics, hidden on three islands. They only glow when you're close.
export const RELICS = [
  { id: 'ember', name: 'Ember Relic', island: 'emberpeak' },
  { id: 'frost', name: 'Frost Relic', island: 'frostmere' },
  { id: 'mist', name: 'Mist Relic', island: 'mistwood' },
].map((relic, i) => {
  const isl = FIRST_ISLANDS.find((o) => o.id === relic.island)!;
  const a = 1.1 + i * 2.1;
  return { ...relic, x: Math.round(isl.x + Math.cos(a) * isl.r * 0.62), z: Math.round(isl.z + Math.sin(a) * isl.r * 0.62) };
});
export const RELIC_REACH = 6;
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
// A grid of which islands reach into each square of the sea, so finding the island under a point only checks one or
// two islands (this runs for every bit of ground drawn, so it needs to be quick).
const ISLAND_CELL = 200;
let islandGrid: Map<number, Island[]> | null = null;
const gridKey = (cx: number, cz: number) => cx * 100003 + cz;
function islandsNear(x: number, z: number): Island[] {
  if (!islandGrid) {
    islandGrid = new Map();
    for (const island of ALL_ISLANDS) {
      const reach = island.r * 1.4;
      for (let cx = Math.floor((island.x - reach) / ISLAND_CELL); cx <= Math.floor((island.x + reach) / ISLAND_CELL); cx++)
        for (let cz = Math.floor((island.z - reach) / ISLAND_CELL); cz <= Math.floor((island.z + reach) / ISLAND_CELL); cz++) {
          const k = gridKey(cx, cz);
          const list = islandGrid.get(k);
          if (list) list.push(island);
          else islandGrid.set(k, [island]);
        }
    }
  }
  return islandGrid.get(gridKey(Math.floor(x / ISLAND_CELL), Math.floor(z / ISLAND_CELL))) ?? [];
}
export function islandAt(x: number, z: number): Spot | null {
  let best: Spot | null = null;
  for (const island of islandsNear(x, z)) {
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
// Every town looks different: a city, a town or a village, with its own kind of ground, colours and sights.
export type TownTier = 'city' | 'town' | 'village';
export interface GroundStyle {
  name: string;
  base: string; // the main paving
  accent: string; // the pattern
  pattern: 'tiles' | 'rings' | 'planks' | 'cobbles' | 'mosaic';
}
export const GROUNDS: Record<string, GroundStyle> = {
  cobble: { name: 'Cobblestone', base: '#a8a29e', accent: '#78716c', pattern: 'cobbles' },
  sandstone: { name: 'Sandstone', base: '#e7c690', accent: '#c49a5a', pattern: 'tiles' },
  snowbrick: { name: 'Snow Brick', base: '#e2e8f0', accent: '#94a3b8', pattern: 'tiles' },
  boardwalk: { name: 'Boardwalk', base: '#a16207', accent: '#78350f', pattern: 'planks' },
  clay: { name: 'Red Clay', base: '#c2410c', accent: '#9a3412', pattern: 'rings' },
  marble: { name: 'Marble', base: '#f1f5f9', accent: '#cbd5e1', pattern: 'mosaic' },
  moss: { name: 'Mossy Stone', base: '#65a30d', accent: '#3f6212', pattern: 'cobbles' },
  blossom: { name: 'Blossom Tile', base: '#fbcfe8', accent: '#f472b6', pattern: 'mosaic' },
  basalt: { name: 'Basalt', base: '#3f3f46', accent: '#f97316', pattern: 'tiles' },
  coral: { name: 'Coral', base: '#fda4af', accent: '#fb7185', pattern: 'rings' },
  meadow: { name: 'Garden Path', base: '#bbf7d0', accent: '#4ade80', pattern: 'rings' },
};
const GROUND_FOR: Partial<Record<BiomeId, string[]>> = {
  desert: ['sandstone', 'clay'],
  badlands: ['clay', 'sandstone'],
  savanna: ['clay', 'boardwalk'],
  snow: ['snowbrick', 'marble'],
  mountain: ['cobble', 'snowbrick'],
  jungle: ['moss', 'boardwalk'],
  swamp: ['boardwalk', 'moss'],
  forest: ['moss', 'cobble'],
  cherry: ['blossom', 'marble'],
  meadow: ['meadow', 'cobble'],
  plains: ['cobble', 'meadow'],
  volcano: ['basalt'],
  reef: ['coral', 'boardwalk'],
  beach: ['boardwalk', 'coral'],
};
export const TIER_INFO: Record<TownTier, { name: string; radius: number; ring: number; npcRing: number }> = {
  city: { name: 'City', radius: 28, ring: 19, npcRing: 10 },
  town: { name: 'Town', radius: 20, ring: 13, npcRing: 7.5 },
  village: { name: 'Village', radius: 15, ring: 9.5, npcRing: 5.5 },
};
export interface TownPlace {
  id: string;
  island: string;
  name: string;
  x: number;
  z: number;
  minLevel: number;
  safe: boolean;
  houses: House[];
  tier: TownTier;
  radius: number;
  ground: GroundStyle;
  roofs: string[]; // the colours of its roofs
}
const ROOF_SETS = [
  ['#f59e0b', '#ef4444', '#38bdf8', '#a78bfa', '#34d399', '#f472b6'],
  ['#991b1b', '#b45309', '#78350f'],
  ['#1d4ed8', '#0ea5e9', '#e0f2fe'],
  ['#15803d', '#65a30d', '#a16207'],
  ['#7c3aed', '#c026d3', '#f0abfc'],
  ['#334155', '#64748b', '#e2e8f0'],
  ['#ea580c', '#facc15', '#fde68a'],
];
export const TOWNS: TownPlace[] = ISLANDS.filter((i) => i.town).map((island, n) => {
  const t = island.town!;
  // big islands have cities, small ones villages; Bacika, where everyone starts, is a town
  const tier: TownTier = island.id === 'bacika' ? 'town' : island.size === 'big' ? 'city' : island.size === 'medium' && n % 3 !== 1 ? 'town' : 'village';
  const info = TIER_INFO[tier];
  const grounds = GROUND_FOR[island.core] ?? ['cobble'];
  const houseCount = tier === 'city' ? Math.max(t.houses, 10) : t.houses;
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
    tier,
    radius: info.radius,
    ground: GROUNDS[grounds[n % grounds.length]],
    roofs: ROOF_SETS[n % ROOF_SETS.length],
    houses: Array.from({ length: houseCount }, (_, i) => {
      const a = (i / houseCount) * Math.PI * 2 + 0.4;
      return { id: `${id}:${i}`, x: x + Math.cos(a) * info.ring, z: z + Math.sin(a) * info.ring, yaw: -a + Math.PI / 2, town: id };
    }),
  };
});
export const HOUSE_BY_ID = new Map(TOWNS.flatMap((t) => t.houses.map((h) => [h.id, { house: h, town: t }] as const)));
export const TOWN_RADIUS = 28; // the biggest a town gets (each has its own radius)
export function townAt(x: number, z: number): TownPlace | null {
  return TOWNS.find((t) => Math.abs(x - t.x) <= t.radius && Math.abs(z - t.z) <= t.radius && Math.hypot(x - t.x, z - t.z) <= t.radius) ?? null;
}
export const START_TOWN = TOWNS[0];

// The ground. Land rises from a beach, with each island's own kind of terrain; towns are flattened, and so is the
// ground under each landmark (so you can climb it from any side).
const PLATEAU: Partial<Record<Landmark, number>> = { pyramid: 19, temple: 13, baobab: 11, sakura: 11, lighthouse: 6, spire: 6, arch: 14, shipwreck: 9 };
function landmarkSpot(i: Island) {
  const shore = i.landmark === 'shipwreck';
  return { x: i.x + (shore ? i.r * 0.55 : 0), z: i.z + (shore ? i.r * 0.2 : 0) };
}
export function groundHeight(x: number, z: number): number {
  const spot = islandAt(x, z);
  if (!spot) {
    // the bowl of sea floor inside the dome
    const d = Math.hypot(x - DOME.x, z - DOME.z);
    return d < DOME.r ? DOME.floor + (-3 - DOME.floor) * smooth(DOME.r - 8, DOME.r, d) : -3;
  }
  let h = rawHeight(x, z, spot);
  const { island } = spot;
  if (island.landmark && spot.t < 1) {
    const at = landmarkSpot(island);
    const r = PLATEAU[island.landmark] ?? 8;
    const d = Math.hypot(x - at.x, z - at.z);
    if (d < r + 12) {
      const base = islandAt(at.x, at.z);
      const level = base ? rawHeight(at.x, at.z, base) : h;
      const flat = 1 - smooth(r, r + 12, d);
      h = h * (1 - flat) + level * flat;
    }
  }
  return h;
}
function rawHeight(x: number, z: number, spot: { island: Island; t: number }): number {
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
    const flat = 1 - smooth(town.radius - 6, town.radius, Math.hypot(x - town.x, z - town.z));
    h = h * (1 - flat) + 1.9 * flat;
  }
  return h;
}

export function biomeAt(x: number, z: number): BiomeId | null {
  const spot = islandAt(x, z);
  if (!spot || spot.t >= 1.02) return inDome(x, z) ? 'reef' : null;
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
  return { id: `${i.id}-landmark`, kind: i.landmark!, island: i.id, name: LANDMARK_NAMES[i.landmark!], ...landmarkSpot(i) };
});

// ----- exploring: the map fills in as you go -----
export const CELL = 60;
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
const OLD_GRID = 50; // before the world grew, the map was 50 x 50 cells of 40 over -1000..1000
const OLD_CELL = 40;
export function decodeSeen(text: unknown): Uint8Array {
  const out = emptySeen();
  if (typeof text !== 'string') return out;
  try {
    const s = atob(text);
    if (s.length === Math.ceil((OLD_GRID * OLD_GRID) / 8)) {
      for (let cell = 0; cell < OLD_GRID * OLD_GRID; cell++) {
        if (!((s.charCodeAt(cell >> 3) >> (cell & 7)) & 1)) continue;
        const x = ((cell % OLD_GRID) + 0.5) * OLD_CELL - 1000;
        const z = (Math.floor(cell / OLD_GRID) + 0.5) * OLD_CELL - 1000;
        markSeen(out, cellOf(x, z));
      }
      return out;
    }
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

// ----- the townspeople: every town has the same eight -----
export type NpcKind = 'shop' | 'navigator' | 'healer' | 'tailor' | 'smith' | 'bounty' | 'guide' | 'cards' | 'sky' | 'harbor';
export const NPC_INFO: Record<NpcKind, { title: string; icon: string; names: string[]; color: string; line: string }> = {
  shop: { title: 'Shopkeeper', icon: '🛒', names: ['Mara', 'Olli', 'Tess', 'Bo'], color: '#f59e0b', line: 'Potions and tonics, fresh today!' },
  navigator: { title: 'Navigator', icon: '🧭', names: ['Finn', 'Sela', 'Cap', 'Ren'], color: '#38bdf8', line: 'Swim, fly, or buy one of my boats. Warp Crystals? Rare as anything. They’re not cheap.' },
  healer: { title: 'Healer', icon: '💚', names: ['Sol', 'Mira', 'Hale', 'June'], color: '#4ade80', line: 'Rest a moment. There you go, good as new.' },
  tailor: { title: 'Tailor', icon: '🧵', names: ['Ivy', 'Pim', 'Lark', 'Noor'], color: '#f472b6', line: 'New look? Hair, clothes, colours: hundreds to choose from.' },
  smith: { title: 'Blacksmith', icon: '⚒️', names: ['Bram', 'Greta', 'Ash', 'Tor'], color: '#94a3b8', line: 'Bring coins and I’ll sharpen your strikes.' },
  bounty: { title: 'Bounty Master', icon: '📜', names: ['Rook', 'Vera', 'Dax', 'Quill'], color: '#ef4444', line: 'A bounty a day, for those brave enough.' },
  guide: { title: 'Guide', icon: '🗺️', names: ['Pip', 'Wren', 'Kit', 'Lu'], color: '#a3e635', line: 'New around here? Let me show you the ropes.' },
  cards: { title: 'Card Keeper', icon: '🎴', names: ['Luma', 'Odo', 'Fay', 'Sid'], color: '#c084fc', line: 'Every card in the world is written in my books.' },
  sky: { title: 'Sky Trainer', icon: '🪽', names: ['Aero', 'Skye', 'Gale', 'Zephyr'], color: '#7dd3fc', line: 'Want to fly further and faster? I can train your Flight skill.' },
  harbor: { title: 'Harbor Master', icon: '⚓', names: ['Morgan', 'Drake', 'Coral', 'Marlo'], color: '#0369a1', line: 'Ships in, ships out. Need a boat? I sell them too, for the same eye-watering price.' },
};
export const NPC_KINDS = (Object.keys(NPC_INFO) as NpcKind[]).filter((k) => k !== 'harbor');
// Not every place has every kind of townsperson: cities have them all, towns most, villages only the basics.
export function kindsFor(town: TownPlace): NpcKind[] {
  if (town.tier === 'city') return NPC_KINDS;
  if (town.tier === 'village') return ['shop', 'healer', 'guide', 'bounty', 'sky'];
  const extra: NpcKind[] = town.name.length % 2 ? ['tailor'] : ['cards'];
  return ['shop', 'navigator', 'healer', 'smith', 'bounty', 'guide', 'sky', ...extra];
}
// Each island has its own culture, and its people have names to match.
export type Culture = 'desert' | 'north' | 'jungle' | 'blossom' | 'savanna' | 'reef' | 'fire' | 'meadow';
export const CULTURE_OF: Record<BiomeId, Culture> = { desert: 'desert', badlands: 'desert', snow: 'north', mountain: 'north', jungle: 'jungle', swamp: 'jungle', cherry: 'blossom', savanna: 'savanna', reef: 'reef', beach: 'reef', volcano: 'fire', plains: 'meadow', meadow: 'meadow', forest: 'meadow' };
export const CULTURE_NAMES: Record<Culture, { first: string[]; last: string[] }> = {
  desert: { first: 'Amir Layla Karim Nadia Samir Yasmin Tariq Zahra Omar Farah Rami Salma Idris Noor Hakim Leila Faris Rania Malik Dalia Yusuf Amira Zaid Huda'.split(' '), last: 'Haddad Nasser Saleh Farouk Rahman Aziz Khalil Mansour Qasim Sabri Darwish Jabari'.split(' ') },
  north: { first: 'Bjorn Astrid Leif Sigrid Ingrid Erik Freya Ragnar Solveig Torvald Hilde Gunnar Liv Ylva Halvard Runa Sten Elin Arvid Dagny Knut Saga Odd Tove'.split(' '), last: 'Frostvik Halvorsen Lund Berg Strand Dahl Eklund Moen Sjoberg Vik Holm Nygard'.split(' ') },
  jungle: { first: 'Kai Moana Tama Leilani Koa Malia Ikaika Nalani Kofi Ama Ayo Zola Tane Hina Rua Ari Oba Nia Tavi Sefa Iolo Kamea Pele Mahina'.split(' '), last: 'Vaimoana Tavita Nakoa Okafor Mensah Kealoha Ruatahi Adeyemi Mahoe Tapu Boateng Kanoa'.split(' ') },
  blossom: { first: 'Haru Sakura Ren Yui Sora Hina Kaito Aiko Takumi Mei Daichi Emi Kenji Yuna Riku Nanami Sho Akane Itsuki Koharu Hayato Rin Yuto Mio'.split(' '), last: 'Tanaka Hoshino Mori Sato Kimura Aoki Fujita Nakamura Ishida Kato Ono Sakai'.split(' ') },
  savanna: { first: 'Amani Baraka Imani Jabari Neema Zawadi Juma Asha Bakari Eshe Kito Nuru Rehema Tumaini Zuri Jelani Halima Kamau Wanjiru Musa Faraji Saida Hodari Ayana'.split(' '), last: 'Mwangi Otieno Kamau Wanjiku Ndege Simba Mutua Achieng Kibet Njoroge Omondi Chege'.split(' ') },
  reef: { first: 'Kalani Makoa Noelani Keoni Pua Kekoa Lani Malu Ikaika Mele Nohea Iolana Kanani Alika Ola Kiele Palila Kahiau Liko Nani Akoni Hoku Maile Lokelani'.split(' '), last: 'Kahale Nakamura Pahia Kealoha Makani Akana Kaleo Mahelona Kalua Nohea Palakiko Kauhane'.split(' ') },
  fire: { first: 'Ignacio Rosa Mateo Lucia Diego Carmen Rafael Elena Joaquin Inez Marco Valentina Pablo Ines Tomas Alba Bruno Sol Hector Lola Dario Esme Luca Noa'.split(' '), last: 'Fuego Brasa Ceniza Volcan Ardiente Llamas Roca Carbon Ascua Torres Montes Rojas'.split(' ') },
  meadow: { first: 'Rowan Ellis Bram Ivy Hazel Finn Orla Callum Briar Wren Alder Maeve Tobin Clover Hollis Rosalind Emrys Juniper Bryn Sorrel Gideon Fern Ansel Posy'.split(' '), last: 'Ashdown Thornfield Brookes Meadows Oakley Hale Fairweather Greenwood Kettle Larkspur Millbrook Whitlow'.split(' ') },
};
export const cultureAt = (island: Island): Culture => CULTURE_OF[island.core] ?? 'meadow';
const cultureCounters: Partial<Record<Culture, number>> = {};
// the next unused name in a culture (first and last names cycle at different rates, so they don't repeat)
export function nextCultureName(culture: Culture): string {
  const pool = CULTURE_NAMES[culture];
  const i = (cultureCounters[culture] = (cultureCounters[culture] ?? -1) + 1);
  return `${pool.first[i % pool.first.length]} ${pool.last[(i + Math.floor(i / pool.first.length)) % pool.last.length]}`;
}
// So many people that nobody shares a name.
export const FIRST_NAMES = 'Ada Alba Alder Amos Anouk Arlo Aster Aurel Ayla Bastian Bea Bellamy Birch Blair Bodhi Bram Briar Bryn Cael Calla Cato Cedar Cleo Clem Cora Cosmo Dahlia Dane Darcy Delphine Dex Dima Dorian Eden Edda Elio Elsa Ember Emrys Enzo Esme Ezra Faye Felix Fen Fern Finch Flint Flora Florin Gaia Garnet Gideon Gil Greer Gwen Hale Halia Hazel Heath Hollis Hugo Idris Ilse Indigo Inez Iris Isak Ivo Jade Jarrah Jasper Jem Jett Jora Juniper Kael Kai Kalina Keir Kestrel Kira Kit Koa Lark Lazlo Leif Lenna Leo Liesel Linden Lior Lisette Locke Lorcan Lotte Luca Lumi Lyra Mabel Magnus Maia Malo Marek Margo Mateo Merrin Mika Milo Mina Mira Moss Nadia Nell Nico Nikita Nils Nova Nyx Oak Odile Olan Olive Onyx Orla Oro Otto Paz Pearl Perrin Petra Pia Pike Poppy Quill Quinn Rafe Raina Rhea Rio Robin Romy Rook Rosalind Rowan Rune Saffi Sage Sasha Scout Sela Seren Silas Sorrel Stellan Sunny Sven Tamsin Tarn Teo Thea Thorne Tilda Timo Tova Tully Uma Una Valen Vesna Vida Viggo Wilder Willa Wren Xan Yara Yuki Yves Zadie Zara Zeke Zinnia Zola Abel Bianca Cyrus Dolly Elian Freya Gus Harlow Imogen Jonas Kaya Linus Marlowe Nina Osric Penny Quentin Rosa Talia Ulric Vera Wes Ximena Yorick Zelda'.split(' ').filter((n, i, all) => all.indexOf(n) === i);
export interface Npc {
  id: string;
  kind: NpcKind;
  name: string;
  town: string;
  x: number;
  z: number;
}
export const NPCS: Npc[] = TOWNS.flatMap((town) => {
  const ring = TIER_INFO[town.tier].npcRing;
  const culture = cultureAt(ISLAND_BY_ID.get(town.island) ?? ISLANDS[0]);
  const kinds = kindsFor(town);
  const list: Npc[] = kinds.map((kind, i) => {
    const a = (i / kinds.length) * Math.PI * 2 + 0.2;
    return { id: `${town.id}:${kind}`, kind, name: `${nextCultureName(culture)} the ${NPC_INFO[kind].title}`, town: town.id, x: town.x + Math.cos(a) * ring, z: town.z + Math.sin(a) * ring };
  });
  const port = portOf(town);
  if (port) list.push({ id: `${town.id}:harbor`, kind: 'harbor', name: `${nextCultureName(culture)} the ${NPC_INFO.harbor.title}`, town: town.id, x: port.x - Math.sin(port.yaw) * 3 + Math.cos(port.yaw) * 3, z: port.z - Math.cos(port.yaw) * 3 - Math.sin(port.yaw) * 3 });
  return list;
});
export const NPC_REACH = 5;
export const npcNear = (x: number, z: number, kind?: NpcKind) => NPCS.find((n) => (!kind || n.kind === kind) && Math.hypot(n.x - x, n.z - z) <= NPC_REACH) ?? null;

// ----- ports and lighthouses: a town near the sea gets a pier, and a city by the sea a lighthouse too -----
export interface Port {
  x: number; // where the pier meets the shore
  z: number;
  yaw: number; // pointing out to sea
  length: number;
  lighthouse: { x: number; z: number } | null;
}
// (the cache lives on the function, because towns ask for their port while this file is still loading)
export function portOf(town: TownPlace): Port | null {
  const holder = portOf as unknown as { cache?: Map<string, Port | null> };
  const portCache = (holder.cache ??= new Map());
  if (portCache.has(town.id)) return portCache.get(town.id)!;
  let best: { a: number; d: number } | null = null;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    for (let d = town.radius; d < town.radius + 26; d += 3) {
      if (groundHeight(town.x + Math.sin(a) * d, town.z + Math.cos(a) * d) < SEA_LEVEL - 0.8) {
        if (!best || d < best.d) best = { a, d };
        break;
      }
    }
  }
  let port: Port | null = null;
  if (best) {
    const shore = best.d - 3;
    const x = town.x + Math.sin(best.a) * shore;
    const z = town.z + Math.cos(best.a) * shore;
    const side = best.a + Math.PI / 2;
    // a city's lighthouse stands on dry land beside the pier
    let lighthouse: { x: number; z: number } | null = null;
    if (town.tier === 'city')
      for (const s of [11, -11, 14, -14, 8, -8, 17, -17])
        for (const back of [1, 3, 5, 7]) {
          const lx = x + Math.sin(side) * s - Math.sin(best.a) * back;
          const lz = z + Math.cos(side) * s - Math.cos(best.a) * back;
          if (!lighthouse && groundHeight(lx, lz) > SEA_LEVEL + 0.3) lighthouse = { x: lx, z: lz };
        }
    port = { x, z, yaw: best.a, length: 26, lighthouse };
  }
  portCache.set(town.id, port);
  return port;
}
