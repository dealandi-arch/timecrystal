import { BOUNCE_ISLAND, DOME, ISLAND_BY_ID, LANDMARKS, SECRET_SHRINE, SKY_ISLAND, TOWNS, groundHeight, isLand, rngFrom } from './atlas';
import { RAIDS } from './raids';

// Portals, secret places, guestbook signs and the strange things on the built islands. All the same for everyone.

export interface Spot {
  id: string;
  name: string;
  x: number;
  z: number;
  y: number; // the ground (or floating floor) it sits on
}
// a spot on an island's dry land, away from towns and landmarks
function landOn(islandId: string, seed: number, ring = 0.45): { x: number; z: number } {
  const island = ISLAND_BY_ID.get(islandId);
  if (!island) return { x: 0, z: 0 };
  const random = rngFrom(seed);
  for (let k = 0; k < 400; k++) {
    const a = random() * Math.PI * 2;
    const r = island.r * (ring * 0.6 + random() * ring * 0.8);
    const x = Math.round(island.x + Math.cos(a) * r);
    const z = Math.round(island.z + Math.sin(a) * r);
    if (isLand(x, z) && !TOWNS.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + 10) && !LANDMARKS.some((l) => Math.hypot(l.x - x, l.z - z) < 26)) return { x, z };
  }
  return { x: island.x, z: island.z };
}
const at = (x: number, z: number, y?: number) => ({ x, z, y: y ?? Math.max(groundHeight(x, z), -0.55) });

// ----- portals: step in, come out somewhere else -----
export interface Portal extends Spot {
  to: string; // the portal you come out of
  color: string;
}
const pair = (a: Omit<Portal, 'to'>, b: Omit<Portal, 'to'>): Portal[] => [
  { ...a, to: b.id },
  { ...b, to: a.id },
];
const bacika = landOn('bacika', 11, 0.55);
const pearl = landOn('pearl', 12, 0.75);
const mist = landOn('mistwood', 13);
const grey = landOn('greywatch', 14);
const cinder = landOn('cinder', 15);
const bounce = { x: BOUNCE_ISLAND.x + 10, z: BOUNCE_ISLAND.z - 12 };
export const PORTALS: Portal[] = [
  ...pair({ id: 'p-bacika-sky', name: 'Sky Gate', ...at(bacika.x, bacika.z), color: '#7dd3fc' }, { id: 'p-sky', name: 'Sky Gate', ...at(SKY_ISLAND.x + 12, SKY_ISLAND.z, SKY_ISLAND.top), color: '#7dd3fc' }),
  ...pair({ id: 'p-pearl-dome', name: 'Tide Gate', ...at(pearl.x, pearl.z), color: '#22d3ee' }, { id: 'p-dome', name: 'Tide Gate', ...at(DOME.x + 14, DOME.z, DOME.floor), color: '#22d3ee' }),
  ...pair({ id: 'p-mist-bounce', name: 'Wobble Gate', ...at(mist.x, mist.z), color: '#f0abfc' }, { id: 'p-bounce', name: 'Wobble Gate', ...at(bounce.x, bounce.z), color: '#f0abfc' }),
  ...pair({ id: 'p-grey-cinder', name: 'Ember Gate', ...at(grey.x, grey.z), color: '#f97316' }, { id: 'p-cinder', name: 'Ember Gate', ...at(cinder.x, cinder.z), color: '#f97316' }),
];
export const PORTAL_BY_ID = new Map(PORTALS.map((p) => [p.id, p]));
export const PORTAL_REACH = 2.6;

// ----- secret places: hidden spots that only sparkle when you're close; finding one pays once -----
export const SECRET_REWARD = { coins: 600, crystals: 3, proficiency: 800 };
const pyramid = LANDMARKS.find((l) => l.kind === 'pyramid');
const arch = LANDMARKS.find((l) => l.kind === 'arch');
const wreck = LANDMARKS.find((l) => l.kind === 'shipwreck');
export const SECRETS: Spot[] = [
  ...(pyramid ? [{ id: 's-pyramid', name: 'The Pyramid’s Peak', ...at(pyramid.x, pyramid.z, groundHeight(pyramid.x, pyramid.z) + 17.6) }] : []),
  ...(arch ? [{ id: 's-arch', name: 'Under the Arch', ...at(arch.x, arch.z) }] : []),
  ...(wreck ? [{ id: 's-wreck', name: 'The Wreck’s Hold', ...at(wreck.x + 3, wreck.z) }] : []),
  { id: 's-sky', name: 'Cloud Hoard', ...at(SKY_ISLAND.x - SKY_ISLAND.r * 0.7, SKY_ISLAND.z + 6, SKY_ISLAND.top) },
  { id: 's-dome', name: 'Pearl Cache', ...at(DOME.x - 18, DOME.z + 10, DOME.floor) },
  { id: 's-bounce', name: 'Top of the Wobble', ...at(BOUNCE_ISLAND.x - 20, BOUNCE_ISLAND.z + 18) },
  ...(['elderwood', 'frostmere', 'mossback', 'sunscorch', 'redrock', 'whitecap', 'mirage', 'honeydew'] as const).filter((id) => ISLAND_BY_ID.has(id)).map((id, i) => {
    const p = landOn(id, 100 + i, 0.7);
    return { id: `s-${id}`, name: ['Hollow Oak', 'Frozen Cave', 'Vine Tunnel', 'Buried Chest', 'Canyon Nook', 'Snow Stash', 'Mirage Spring', 'Honey Hollow'][i], ...at(p.x, p.z) };
  }),
];
export const SECRET_BY_ID = new Map(SECRETS.map((s) => [s.id, s]));
export const SECRET_SHOW = 14; // they sparkle when you're this close
export const SECRET_REACH = 3.2;

// ----- guestbook signs: everyone who comes by is written down -----
export const SIGNS: Spot[] = [
  ...TOWNS.map((t) => ({ id: `sign-${t.id}`, name: t.name, ...at(t.x + 3.4, t.z - 3.4) })),
  ...LANDMARKS.map((l) => ({ id: `sign-${l.id}`, name: l.name, ...at(l.x - 20, l.z + 14) })),
  ...RAIDS.map((r) => ({ id: `sign-raid-${r.id}`, name: `${r.name}’s arena`, ...at(r.x + 26, r.z) })),
  { id: 'sign-sky', name: 'Aetheria', ...at(SKY_ISLAND.x + 4, SKY_ISLAND.z - 8, SKY_ISLAND.top) },
  { id: 'sign-dome', name: 'Abyssia', ...at(DOME.x + 6, DOME.z - 8, DOME.floor) },
  { id: 'sign-bounce', name: 'Bouncia', ...at(BOUNCE_ISLAND.x - 4, BOUNCE_ISLAND.z - 6) },
  { id: 'sign-secret', name: 'The Secret Isle', ...at(SECRET_SHRINE.x + 5, SECRET_SHRINE.z) },
];
export const SIGN_BY_ID = new Map(SIGNS.map((s) => [s.id, s]));
export const SIGN_REACH = 6;

// ----- Bouncia: bounce pads and speed tiles -----
export const PADS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  const r = BOUNCE_ISLAND.r * (i % 2 ? 0.35 : 0.6);
  return at(Math.round(BOUNCE_ISLAND.x + Math.cos(a) * r), Math.round(BOUNCE_ISLAND.z + Math.sin(a) * r));
}).filter((p) => isLand(p.x, p.z));
export const SPEED_TILES = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + 0.4;
  return { ...at(Math.round(BOUNCE_ISLAND.x + Math.cos(a) * BOUNCE_ISLAND.r * 0.48), Math.round(BOUNCE_ISLAND.z + Math.sin(a) * BOUNCE_ISLAND.r * 0.48)), yaw: a + Math.PI / 2 };
}).filter((p) => isLand(p.x, p.z));
export const PAD_LAUNCH = 24;
export const PAD_REACH = 1.8;

// ----- Aetheria: its floor, as solid blocks you can stand on; and updrafts that refill your stamina -----
export const SKY_TILE = 6;
export const SKY_FLOOR: { x: number; z: number }[] = [];
for (let dx = -SKY_ISLAND.r; dx <= SKY_ISLAND.r; dx += SKY_TILE)
  for (let dz = -SKY_ISLAND.r; dz <= SKY_ISLAND.r; dz += SKY_TILE) if (Math.hypot(dx, dz) <= SKY_ISLAND.r - SKY_TILE / 3) SKY_FLOOR.push({ x: SKY_ISLAND.x + dx, z: SKY_ISLAND.z + dz });
export const UPDRAFTS = [0, 1, 2].map((i) => {
  const a = (i / 3) * Math.PI * 2 + 0.5;
  return { x: SKY_ISLAND.x + Math.cos(a) * (SKY_ISLAND.r + 14), z: SKY_ISLAND.z + Math.sin(a) * (SKY_ISLAND.r + 14), r: 6 };
});
