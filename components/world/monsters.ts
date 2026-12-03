import { type BiomeId, ISLANDS, TOWNS, TOWN_RADIUS, biomeAt, groundHeight, isLand, islandAt, rngFrom } from './atlas';

// The 22 monsters, where they live, and what they look like (the game builds each one from this recipe).

export type Shape = 'blob' | 'quad' | 'biped' | 'snake' | 'spider' | 'floater' | 'golem' | 'dragon' | 'bird';
export interface Monster {
  id: string;
  name: string;
  level: number;
  hp: number;
  damage: number;
  speed: number;
  size: number;
  shape: Shape;
  color: string;
  accent: string;
  eye: string;
  biomes: BiomeId[];
  xp: number;
  ranged?: number; // shoots from this far away
  blurb: string;
  drop: string; // what it's known for, shown in the catalog
}

export const MONSTERS: Monster[] = [
  { id: 'crab', name: 'Reef Crab', level: 1, hp: 40, damage: 4, speed: 2.4, size: 0.9, shape: 'quad', color: '#ef4444', accent: '#b91c1c', eye: '#ffffff', biomes: ['beach', 'reef'], xp: 14, blurb: 'Pinches anything that walks past its hole.', drop: 'Shell fragments' },
  { id: 'slime', name: 'Moss Slime', level: 3, hp: 90, damage: 7, speed: 2.8, size: 1.2, shape: 'blob', color: '#22c55e', accent: '#86efac', eye: '#052e16', biomes: ['plains', 'meadow', 'cherry'], xp: 26, blurb: 'Bounces about in meadows and soaks up the sun.', drop: 'Gel' },
  { id: 'boar', name: 'Tusk Boar', level: 5, hp: 150, damage: 10, speed: 4, size: 1.2, shape: 'quad', color: '#92400e', accent: '#fde68a', eye: '#111827', biomes: ['plains', 'meadow', 'savanna'], xp: 40, blurb: 'Charges at anything that comes too close.', drop: 'Tusks' },
  { id: 'wolf', name: 'Glade Wolf', level: 8, hp: 240, damage: 14, speed: 4.6, size: 1.1, shape: 'quad', color: '#94a3b8', accent: '#cbd5e1', eye: '#facc15', biomes: ['forest', 'mountain', 'snow'], xp: 58, blurb: 'Hunts in the forest and never gives up a trail.', drop: 'Grey fur' },
  { id: 'spider', name: 'Web Spider', level: 10, hp: 280, damage: 16, speed: 3.6, size: 1, shape: 'spider', color: '#1f2937', accent: '#a855f7', eye: '#f87171', biomes: ['forest', 'jungle', 'swamp'], xp: 70, blurb: 'Waits above the path for a careless traveller.', drop: 'Silk' },
  { id: 'golem', name: 'Peak Golem', level: 12, hp: 600, damage: 24, speed: 2.1, size: 2, shape: 'golem', color: '#78716c', accent: '#a8a29e', eye: '#38bdf8', biomes: ['mountain'], xp: 130, blurb: 'A mountain that decided to walk.', drop: 'Rock core' },
  { id: 'snake', name: 'Dune Snake', level: 12, hp: 330, damage: 18, speed: 4.2, size: 1, shape: 'snake', color: '#d6a23a', accent: '#78350f', eye: '#111827', biomes: ['desert', 'savanna'], xp: 82, blurb: 'Slides under the sand and strikes without a sound.', drop: 'Scales' },
  { id: 'scorpion', name: 'Sand Scorpion', level: 14, hp: 400, damage: 22, speed: 3.4, size: 1.2, shape: 'spider', color: '#a16207', accent: '#fbbf24', eye: '#ef4444', biomes: ['desert', 'badlands'], xp: 100, blurb: 'Its tail never misses twice.', drop: 'Venom sac' },
  { id: 'toad', name: 'Bog Toad', level: 15, hp: 450, damage: 20, speed: 3, size: 1.5, shape: 'blob', color: '#65a30d', accent: '#bef264', eye: '#facc15', biomes: ['swamp'], xp: 112, blurb: 'Sits in the mud and snaps at whatever wades by.', drop: 'Slime' },
  { id: 'lion', name: 'Maned Lion', level: 16, hp: 520, damage: 26, speed: 5, size: 1.5, shape: 'quad', color: '#d97706', accent: '#78350f', eye: '#fde047', biomes: ['savanna'], xp: 130, blurb: 'King of the plains, and it knows it.', drop: 'Golden mane' },
  { id: 'mummy', name: 'Dusty Mummy', level: 18, hp: 600, damage: 28, speed: 2.6, size: 1.4, shape: 'biped', color: '#e7e5e4', accent: '#a8a29e', eye: '#4ade80', biomes: ['badlands', 'desert'], xp: 150, blurb: 'Woken up by the footsteps on its pyramid.', drop: 'Ancient wrapping' },
  { id: 'wraith', name: 'Mist Wraith', level: 19, hp: 520, damage: 30, speed: 3.6, size: 1.4, shape: 'floater', color: '#94a3b8', accent: '#e2e8f0', eye: '#a5f3fc', biomes: ['swamp', 'cherry'], xp: 165, blurb: 'Drifts through the fog and cools the air.', drop: 'Ghost cloth' },
  { id: 'yeti', name: 'Snow Yeti', level: 20, hp: 800, damage: 34, speed: 3.4, size: 1.9, shape: 'biped', color: '#f1f5f9', accent: '#93c5fd', eye: '#0ea5e9', biomes: ['snow'], xp: 190, blurb: 'Big, shaggy and very territorial.', drop: 'White fur' },
  { id: 'raptor', name: 'Vine Raptor', level: 22, hp: 760, damage: 38, speed: 5.4, size: 1.4, shape: 'bird', color: '#16a34a', accent: '#fde047', eye: '#ef4444', biomes: ['jungle'], xp: 215, blurb: 'Fast, sharp and always in a pack.', drop: 'Claws' },
  { id: 'wisp', name: 'Ice Wisp', level: 24, hp: 560, damage: 36, speed: 3, size: 1, shape: 'floater', color: '#7dd3fc', accent: '#ffffff', eye: '#0c4a6e', biomes: ['snow'], xp: 235, ranged: 11, blurb: 'Throws shards of ice from a safe distance.', drop: 'Frost shards' },
  { id: 'panther', name: 'Night Panther', level: 26, hp: 950, damage: 44, speed: 5.8, size: 1.4, shape: 'quad', color: '#1e1b4b', accent: '#a78bfa', eye: '#fde047', biomes: ['jungle'], xp: 270, blurb: 'You only see its eyes until it pounces.', drop: 'Dark pelt' },
  { id: 'frostgolem', name: 'Frost Golem', level: 28, hp: 1500, damage: 52, speed: 2.2, size: 2.3, shape: 'golem', color: '#bae6fd', accent: '#ffffff', eye: '#1d4ed8', biomes: ['snow'], xp: 340, blurb: 'Carved from the glacier by something old.', drop: 'Glacier heart' },
  { id: 'ape', name: 'Temple Ape', level: 30, hp: 1700, damage: 58, speed: 4, size: 2.1, shape: 'biped', color: '#57534e', accent: '#fbbf24', eye: '#ef4444', biomes: ['jungle'], xp: 400, blurb: 'Guards the ruins, and hits very hard.', drop: 'Golden idol' },
  { id: 'imp', name: 'Lava Imp', level: 32, hp: 1100, damage: 62, speed: 4.6, size: 1, shape: 'bird', color: '#dc2626', accent: '#fbbf24', eye: '#fde047', biomes: ['volcano', 'badlands'], xp: 440, ranged: 10, blurb: 'Hurls fireballs and laughs about it.', drop: 'Ember' },
  { id: 'magmagolem', name: 'Magma Golem', level: 38, hp: 2800, damage: 78, speed: 2.4, size: 2.6, shape: 'golem', color: '#7f1d1d', accent: '#f97316', eye: '#fde047', biomes: ['volcano'], xp: 620, blurb: 'Molten rock that learned to walk.', drop: 'Magma core' },
  { id: 'whelp', name: 'Drake Whelp', level: 45, hp: 4200, damage: 100, speed: 4.8, size: 2.4, shape: 'dragon', color: '#b91c1c', accent: '#fde047', eye: '#ffffff', biomes: ['volcano'], xp: 900, ranged: 12, blurb: 'The volcano’s young guardian. Not so little.', drop: 'Dragon scale' },
  { id: 'sprite', name: 'Blossom Sprite', level: 7, hp: 200, damage: 12, speed: 3.8, size: 0.9, shape: 'floater', color: '#f9a8d4', accent: '#fde68a', eye: '#831843', biomes: ['cherry', 'meadow'], xp: 52, blurb: 'A cheerful spirit that throws petals.', drop: 'Petals' },
];
export const MONSTER_BY_ID = new Map(MONSTERS.map((m) => [m.id, m]));

export interface Spawn {
  id: string; // a stable id for this spot
  kind: string;
  x: number;
  z: number;
  island: string;
}

// One monster per patch of ground, the same for everyone. Stronger ones live nearer the middle of an island.
export const SPAWNS: Spawn[] = (() => {
  const out: Spawn[] = [];
  for (const island of ISLANDS) {
    const rng = rngFrom(island.seed * 7919);
    const count = Math.round((Math.PI * island.r * island.r) / 2300);
    for (let tries = 0; out.filter((s) => s.island === island.id).length < count && tries < count * 40; tries++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * island.r * 0.92;
      const x = island.x + Math.cos(a) * d;
      const z = island.z + Math.sin(a) * d;
      const spot = islandAt(x, z);
      if (!spot || spot.island.id !== island.id || !isLand(x, z) || groundHeight(x, z) < 0.15) continue;
      if (TOWNS.some((t) => Math.hypot(x - t.x, z - t.z) < TOWN_RADIUS + 12)) continue;
      if (island.id === 'bacika' && Math.hypot(x, z - 44) < 24) continue;
      const biome = biomeAt(x, z);
      if (!biome) continue;
      const choices = MONSTERS.filter((m) => m.biomes.includes(biome));
      if (!choices.length) continue;
      // nearer the middle (small t), pick the tougher ones
      const sorted = [...choices].sort((p, q) => p.level - q.level);
      const pick = sorted[Math.min(sorted.length - 1, Math.floor(Math.pow(rng(), 0.6 + spot.t) * sorted.length))];
      if (out.some((s) => Math.hypot(s.x - x, s.z - z) < 9)) continue;
      out.push({ id: `${island.id}:${out.length}`, kind: pick.id, x, z, island: island.id });
    }
  }
  return out;
})();
