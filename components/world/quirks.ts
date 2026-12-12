import { BUILT_ISLANDS, type Island, ISLANDS, LANDMARKS, TOWNS, groundHeight, isLand, rngFrom } from './atlas';
export { BUILT_ISLANDS };

// Every island has something special: a quirk you notice the moment you land. Some change how you move, some change
// the monsters, some hide treasure or bubble with healing springs. A few built islands are strange all over.

export type QuirkId = 'lowgrav' | 'ice' | 'mud' | 'winds' | 'springs' | 'goldrush' | 'bounty' | 'storm' | 'slowtime' | 'giants' | 'tiny' | 'night' | 'lava' | 'treasure' | 'geysers' | 'floating' | 'mushrooms' | 'speedway' | 'candy' | 'clockwork';
export interface Quirk {
  id: QuirkId;
  name: string;
  icon: string;
  blurb: string;
}
export const QUIRKS: Record<QuirkId, Quirk> = {
  lowgrav: { id: 'lowgrav', name: 'Low Gravity', icon: '🪐', blurb: 'You jump three times as high here.' },
  ice: { id: 'ice', name: 'Slippery Ice', icon: '🧊', blurb: 'The ground is ice: you slide, and stopping takes a while.' },
  mud: { id: 'mud', name: 'Deep Mud', icon: '🟫', blurb: 'Thick mud slows you down, but monsters here give 25% more XP.' },
  winds: { id: 'winds', name: 'Great Winds', icon: '🌬', blurb: 'A strong wind pushes everything one way. Fly with it!' },
  springs: { id: 'springs', name: 'Healing Springs', icon: '♨️', blurb: 'Warm springs heal you fast while you stand in them.' },
  goldrush: { id: 'goldrush', name: 'Gold Rush', icon: '💰', blurb: 'Everything here earns 50% more coins.' },
  bounty: { id: 'bounty', name: 'Hunting Grounds', icon: '🎯', blurb: 'Monsters here give double XP.' },
  storm: { id: 'storm', name: 'Endless Storm', icon: '⛈', blurb: 'Lightning strikes all the time. Watch for the warning rings!' },
  slowtime: { id: 'slowtime', name: 'Slow Time', icon: '⏳', blurb: 'Time runs slow for monsters here: they move at half speed.' },
  giants: { id: 'giants', name: 'Land of Giants', icon: '🦣', blurb: 'Every monster is huge: twice as tough, and worth twice the XP.' },
  tiny: { id: 'tiny', name: 'Tiny Folk', icon: '🐜', blurb: 'The monsters are tiny and quick, but weaker.' },
  night: { id: 'night', name: 'Eternal Night', icon: '🌙', blurb: 'The sun never rises here. Monsters give 30% more XP in the dark.' },
  lava: { id: 'lava', name: 'Hot Ground', icon: '🔥', blurb: 'The ground burns your feet (fly or keep moving), but XP is 40% higher.' },
  treasure: { id: 'treasure', name: 'Buried Treasure', icon: '🗺', blurb: 'Treasure is buried here: find the dig spots for coins, once a day each.' },
  geysers: { id: 'geysers', name: 'Geysers', icon: '⛲', blurb: 'Geysers blast you high into the air.' },
  floating: { id: 'floating', name: 'Floating Rocks', icon: '🪨', blurb: 'Rocks float in the air: jump from one to the next to reach the top.' },
  mushrooms: { id: 'mushrooms', name: 'Giant Mushrooms', icon: '🍄', blurb: 'Huge mushrooms to climb, and their caps are bouncy.' },
  speedway: { id: 'speedway', name: 'Speedway', icon: '⚡', blurb: 'Glowing tiles make you zoom.' },
  candy: { id: 'candy', name: 'Sugar Rush', icon: '🍬', blurb: 'Candy everywhere: sugar tiles to zoom and gumdrops to bounce on.' },
  clockwork: { id: 'clockwork', name: 'Clockwork', icon: '⚙️', blurb: 'Steam vents launch you, and gear towers tick over the land.' },
};



// which quirk each island has: the built ones are fixed, the starting island is gentle, the rest are spread out
const FIXED: Record<string, QuirkId> = { bacika: 'springs', bouncia: 'lowgrav', giantsgarden: 'mushrooms', glacia: 'ice', clockwork: 'clockwork', candycove: 'candy', emberpeak: 'lava', cinder: 'lava', frostmere: 'ice', whitecap: 'ice', mistwood: 'night', pearl: 'treasure', sunscorch: 'goldrush', goldenplains: 'bounty', mossback: 'giants', greywatch: 'storm' };
const POOL: QuirkId[] = ['winds', 'springs', 'goldrush', 'bounty', 'storm', 'slowtime', 'giants', 'tiny', 'night', 'treasure', 'geysers', 'floating', 'mud', 'speedway', 'lowgrav', 'mushrooms'];
const quirkMap = new Map<string, QuirkId>();
ISLANDS.forEach((i, n) => quirkMap.set(i.id, FIXED[i.id] ?? POOL[(n * 7 + 3) % POOL.length]));
for (const id of Object.keys(FIXED)) quirkMap.set(id, FIXED[id]);
export const quirkOf = (islandId: string): Quirk | null => {
  const q = quirkMap.get(islandId);
  return q ? QUIRKS[q] : null;
};

// ----- things placed on islands by their quirk -----
function spotsOn(island: Island, seed: number, count: number, ring = 0.75): { x: number; z: number; y: number }[] {
  const random = rngFrom(seed);
  const out: { x: number; z: number; y: number }[] = [];
  for (let k = 0; k < count * 60 && out.length < count; k++) {
    const a = random() * Math.PI * 2;
    const r = island.r * (0.15 + random() * ring);
    const x = Math.round(island.x + Math.cos(a) * r);
    const z = Math.round(island.z + Math.sin(a) * r);
    if (!isLand(x, z) || TOWNS.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + 6) || LANDMARKS.some((l) => Math.hypot(l.x - x, l.z - z) < 26) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 10)) continue;
    out.push({ x, z, y: groundHeight(x, z) });
  }
  return out;
}
export interface Pad {
  x: number;
  z: number;
  y: number;
  launch: number;
  kind: 'geyser' | 'mushroom' | 'gumdrop' | 'vent';
}
export interface Tile {
  x: number;
  z: number;
  y: number;
  yaw: number;
  kind: 'speed' | 'sugar' | 'conveyor';
}
export interface Block {
  x: number;
  z: number;
  w: number;
  h: number;
  bottom: number;
  kind: 'rock' | 'stem' | 'cap' | 'sculpture' | 'gear' | 'cane';
  color: string;
}
export const QUIRK_PADS: Pad[] = [];
export const QUIRK_TILES: Tile[] = [];
export const QUIRK_SPRINGS: { x: number; z: number; y: number; r: number }[] = [];
export const DIG_SPOTS: { id: string; island: string; x: number; z: number; y: number }[] = [];
export const QUIRK_BLOCKS: Block[] = [];
const ALL = [...ISLANDS, ...BUILT_ISLANDS];
ALL.forEach((island, n) => {
  const q = quirkMap.get(island.id) ?? (FIXED[island.id] as QuirkId | undefined);
  if (!q) return;
  const seed = 9000 + n * 31;
  const many = Math.max(3, Math.round(island.r / 14));
  if (q === 'geysers') for (const s of spotsOn(island, seed, many)) QUIRK_PADS.push({ ...s, launch: 30, kind: 'geyser' });
  if (q === 'springs') for (const s of spotsOn(island, seed, Math.max(2, Math.round(many / 2)))) QUIRK_SPRINGS.push({ ...s, r: 5 });
  if (q === 'speedway') spotsOn(island, seed, many).forEach((s, i) => QUIRK_TILES.push({ ...s, yaw: i * 1.3, kind: 'speed' }));
  if (q === 'treasure') spotsOn(island, seed, many).forEach((s, i) => DIG_SPOTS.push({ id: `dig:${island.id}:${i}`, island: island.id, ...s }));
  if (q === 'floating') {
    // a staircase of floating rocks, ending high up with a dig spot on top
    const base = spotsOn(island, seed, 1)[0];
    if (base)
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7;
        const x = base.x + Math.cos(a) * (6 + i * 1.2);
        const z = base.z + Math.sin(a) * (6 + i * 1.2);
        // each rock one jump above the last
        const bottom = base.y + 0.4 + i * 1.9;
        QUIRK_BLOCKS.push({ x, z, w: 4, h: 1.2, bottom, kind: 'rock', color: '#a8a29e' });
        if (i === 8) DIG_SPOTS.push({ id: `dig:${island.id}:sky`, island: island.id, x, z, y: bottom + 1.2 });
      }
  }
  if (q === 'mushrooms') {
    for (const s of spotsOn(island, seed, Math.max(4, many))) {
      const tall = 4 + (Math.abs(s.x + s.z) % 7);
      QUIRK_BLOCKS.push({ x: s.x, z: s.z, w: 1.6, h: tall, bottom: s.y - 0.5, kind: 'stem', color: '#f5f0e1' });
      // little shelf mushrooms up the stem, to climb
      for (let k = 1; k * 1.9 < tall; k++) QUIRK_BLOCKS.push({ x: s.x + Math.cos(k * 2.1) * 1.6, z: s.z + Math.sin(k * 2.1) * 1.6, w: 1.8, h: 0.5, bottom: s.y - 0.5 + k * 1.9, kind: 'cap', color: '#fbbf24' });
      QUIRK_BLOCKS.push({ x: s.x, z: s.z, w: 7, h: 1.2, bottom: s.y + tall - 0.5, kind: 'cap', color: s.x % 2 ? '#dc2626' : '#a855f7' });
      QUIRK_PADS.push({ x: s.x, z: s.z, y: s.y + tall + 0.7, launch: 22, kind: 'mushroom' });
    }
  }
  if (q === 'ice' && island.id === 'glacia') for (const s of spotsOn(island, seed, 8)) QUIRK_BLOCKS.push({ x: s.x, z: s.z, w: 2.4, h: 3 + (Math.abs(s.x) % 4), bottom: s.y - 0.5, kind: 'sculpture', color: '#bae6fd' });
  if (q === 'clockwork') {
    for (const s of spotsOn(island, seed, 6)) QUIRK_PADS.push({ ...s, launch: 26, kind: 'vent' });
    spotsOn(island, seed + 1, 6).forEach((s, i) => QUIRK_TILES.push({ ...s, yaw: i * 1.1, kind: 'conveyor' }));
    for (const s of spotsOn(island, seed + 2, 4)) for (let k = 0; k < 4; k++) QUIRK_BLOCKS.push({ x: s.x, z: s.z, w: 5 - k, h: 2, bottom: s.y - 0.5 + k * 2, kind: 'gear', color: k % 2 ? '#b45309' : '#78716c' });
  }
  if (q === 'candy') {
    for (const s of spotsOn(island, seed, 7)) QUIRK_PADS.push({ ...s, launch: 20, kind: 'gumdrop' });
    spotsOn(island, seed + 1, 6).forEach((s, i) => QUIRK_TILES.push({ ...s, yaw: i * 1.4, kind: 'sugar' }));
    for (const s of spotsOn(island, seed + 2, 6)) QUIRK_BLOCKS.push({ x: s.x, z: s.z, w: 0.6, h: 6, bottom: s.y - 0.5, kind: 'cane', color: '#f43f5e' });
  }
});
export const DIG_BY_ID = new Map(DIG_SPOTS.map((d) => [d.id, d]));
export const DIG_REWARD = { coins: 120, xp: 60 };
export const DIG_REACH = 3;
// the wind on an island blows one way, its own
export const windOf = (island: Island) => ({ x: Math.cos(island.seed * 1.7) * 5, z: Math.sin(island.seed * 1.7) * 5 });
// what a quirk does to the numbers
export const QUIRK_XP: Partial<Record<QuirkId, number>> = { mud: 1.25, bounty: 2, giants: 2, night: 1.3, lava: 1.4 };
export const QUIRK_COINS: Partial<Record<QuirkId, number>> = { goldrush: 1.5 };

// ----- what islanders tell you about other places -----
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// in this world -z is north
export const compass = (fromX: number, fromZ: number, toX: number, toZ: number) => COMPASS[Math.round(((Math.atan2(toX - fromX, -(toZ - fromZ)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
const mix = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};
// a far island worth visiting, different for each islander each day
export function farIslandFor(personId: string, day: number, x: number, z: number): Island {
  const all = [...ISLANDS, ...BUILT_ISLANDS].filter((i) => Math.hypot(i.x - x, i.z - z) > 400);
  const pool = all.length ? all : [...ISLANDS, ...BUILT_ISLANDS];
  return pool[mix(`${personId}:${day}`) % pool.length];
}
export function describeIsland(island: Island, x: number, z: number): string {
  const q = quirkOf(island.id);
  return `${island.name}, about ${Math.round(Math.hypot(island.x - x, island.z - z))} m to the ${compass(x, z, island.x, island.z)}${q ? `. ${q.icon} ${q.name}: ${q.blurb}` : '.'}`;
}
