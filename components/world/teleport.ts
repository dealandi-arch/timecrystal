import { BOUNCE_ISLAND, BUILT_ISLANDS, DOME, ISLANDS, SECRET_ISLAND, SKY_ISLAND, START_ISLAND, TOWNS, isLand } from './atlas';

// Where an admin teleport to an island lands you: its town if it has one, otherwise solid ground near its middle.
// The sky island and the dome have their own spots (and a height).
export interface Landing {
  x: number;
  z: number;
  y?: number;
}
export interface TeleportIsland {
  id: string;
  name: string;
}
const special: TeleportIsland[] = [
  { id: SKY_ISLAND.id, name: `☁️ ${SKY_ISLAND.name} (in the sky)` },
  { id: 'abyssia', name: `🫧 ${DOME.name} (under the sea)` },
  { id: BOUNCE_ISLAND.id, name: `🤸 ${BOUNCE_ISLAND.name}` },
];
// every island by name, A to Z (the Secret Isle has its own button)
export const TELEPORT_ISLANDS: TeleportIsland[] = [...ISLANDS.map((i) => ({ id: i.id, name: i.id === START_ISLAND.id ? `${i.name} (start)` : i.name })), ...BUILT_ISLANDS.map((i) => ({ id: i.id, name: i.name })), ...special].sort((a, b) =>
  a.name.replace(/^\W+\s*/u, '').localeCompare(b.name.replace(/^\W+\s*/u, ''))
);

export function islandLanding(id: string): Landing | null {
  if (id === SKY_ISLAND.id) return { x: SKY_ISLAND.x, z: SKY_ISLAND.z, y: SKY_ISLAND.top + 1 };
  if (id === 'abyssia') return { x: DOME.x, z: DOME.z + 4, y: DOME.floor + 1 };
  if (id === SECRET_ISLAND.id) return null; // (the Secret Isle button opens the mist too)
  const island = [...ISLANDS, ...BUILT_ISLANDS, BOUNCE_ISLAND].find((i) => i.id === id);
  if (!island) return null;
  const town = TOWNS.find((t) => t.island === id);
  if (town) return { x: town.x, z: town.z + 3 };
  // spiral out from the middle until we're on dry land
  for (let r = 0; r <= island.r; r += 3)
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const x = Math.round(island.x + Math.cos(a) * r);
      const z = Math.round(island.z + Math.sin(a) * r);
      if (isLand(x, z)) return { x, z };
    }
  return { x: island.x, z: island.z };
}
