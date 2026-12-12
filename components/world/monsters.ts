import { BUILT_ISLANDS, type BiomeId, ISLANDS, SECRET_ISLAND, TOWNS, biomeAt, groundHeight, isLand, islandAt, rngFrom } from './atlas';

// The 45 monsters, their habitats (where they live, in groups), and what they look like.

export type Shape = 'blob' | 'quad' | 'biped' | 'snake' | 'spider' | 'floater' | 'golem' | 'dragon' | 'bird' | 'human';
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
  { id: 'gull', name: 'Shore Gull', level: 2, hp: 50, damage: 5, speed: 4.4, size: 0.8, shape: 'bird', color: '#f8fafc', accent: '#fbbf24', eye: '#111827', biomes: ['beach'], xp: 18, blurb: 'Steals snacks and pecks ankles.', drop: 'Feathers' },
  { id: 'rabbit', name: 'Horned Hare', level: 2, hp: 55, damage: 5, speed: 5, size: 0.7, shape: 'quad', color: '#e7e5e4', accent: '#a8a29e', eye: '#ef4444', biomes: ['meadow', 'plains'], xp: 18, blurb: 'Cute until it charges.', drop: 'Soft fur' },
  { id: 'jelly', name: 'Glow Jelly', level: 4, hp: 110, damage: 8, speed: 2, size: 1, shape: 'floater', color: '#a5f3fc', accent: '#f0abfc', eye: '#0e7490', biomes: ['reef'], xp: 32, blurb: 'Drifts over the shallows and stings.', drop: 'Glow gel' },
  { id: 'bee', name: 'Buzz Swarm', level: 4, hp: 90, damage: 9, speed: 5.2, size: 0.8, shape: 'floater', color: '#facc15', accent: '#111827', eye: '#111827', biomes: ['meadow', 'plains', 'cherry'], xp: 32, blurb: 'Never alone. Never quiet.', drop: 'Honeycomb' },
  { id: 'owl', name: 'Night Owl', level: 9, hp: 230, damage: 15, speed: 4.6, size: 1, shape: 'bird', color: '#78716c', accent: '#fde68a', eye: '#fbbf24', biomes: ['forest'], xp: 62, blurb: 'Swoops out of the trees in silence.', drop: 'Owl feather' },
  { id: 'penguin', name: 'Ice Penguin', level: 10, hp: 260, damage: 15, speed: 3.4, size: 0.9, shape: 'biped', color: '#1e293b', accent: '#f8fafc', eye: '#f97316', biomes: ['snow'], xp: 66, blurb: 'Slides at you on its belly.', drop: 'Ice pebble' },
  { id: 'bear', name: 'Brown Bear', level: 11, hp: 520, damage: 22, speed: 3.6, size: 1.7, shape: 'quad', color: '#78350f', accent: '#451a03', eye: '#111827', biomes: ['forest', 'mountain'], xp: 110, blurb: 'Big, hungry and grumpy.', drop: 'Bear claw' },
  { id: 'kitsune', name: 'Spirit Fox', level: 12, hp: 340, damage: 20, speed: 5.4, size: 1.1, shape: 'quad', color: '#fb923c', accent: '#fef3c7', eye: '#a855f7', biomes: ['cherry'], xp: 95, blurb: 'A fox with a flame on its tail.', drop: 'Fox fire' },
  { id: 'hyena', name: 'Cackling Hyena', level: 13, hp: 380, damage: 21, speed: 5.2, size: 1.1, shape: 'quad', color: '#a16207', accent: '#57534e', eye: '#fde047', biomes: ['savanna'], xp: 100, blurb: 'Laughs while it hunts in a pack.', drop: 'Spotted fur' },
  { id: 'ram', name: 'Ram Goat', level: 14, hp: 450, damage: 24, speed: 4.4, size: 1.2, shape: 'quad', color: '#e7e5e4', accent: '#78716c', eye: '#111827', biomes: ['mountain'], xp: 112, blurb: 'Headbutts anything on its ledge.', drop: 'Curled horn' },
  { id: 'vulture', name: 'Bone Vulture', level: 15, hp: 420, damage: 24, speed: 4.6, size: 1.3, shape: 'bird', color: '#44403c', accent: '#fecaca', eye: '#ef4444', biomes: ['desert', 'badlands'], xp: 118, blurb: 'Circles, waits, then dives.', drop: 'Bone charm' },
  { id: 'treant', name: 'Old Treant', level: 16, hp: 900, damage: 28, speed: 2, size: 2.2, shape: 'golem', color: '#3f6212', accent: '#65a30d', eye: '#fde047', biomes: ['forest', 'jungle'], xp: 160, blurb: 'A tree that has had enough.', drop: 'Living bark' },
  { id: 'eagle', name: 'Sky Eagle', level: 17, hp: 480, damage: 30, speed: 6, size: 1.4, shape: 'bird', color: '#7c2d12', accent: '#f8fafc', eye: '#facc15', biomes: ['mountain', 'snow'], xp: 140, blurb: 'Rules the peaks from above.', drop: 'Golden feather' },
  { id: 'frog', name: 'Dart Frog', level: 18, hp: 400, damage: 32, speed: 4.6, size: 0.9, shape: 'blob', color: '#2563eb', accent: '#facc15', eye: '#111827', biomes: ['jungle'], xp: 150, ranged: 8, blurb: 'Tiny, bright and very poisonous.', drop: 'Poison dart' },
  { id: 'bandit', name: 'Mesa Bandit', level: 19, hp: 640, damage: 32, speed: 4.2, size: 1.2, shape: 'human', color: '#9a3412', accent: '#1c1917', eye: '#fde047', biomes: ['badlands'], xp: 168, ranged: 12, blurb: 'Fires from behind the red rocks.', drop: 'Stolen coin' },
  { id: 'cobra', name: 'King Cobra', level: 20, hp: 620, damage: 36, speed: 4.8, size: 1.2, shape: 'snake', color: '#365314', accent: '#facc15', eye: '#ef4444', biomes: ['jungle'], xp: 180, blurb: 'Rears up taller than you.', drop: 'Cobra fang' },
  { id: 'croc', name: 'Bog Croc', level: 21, hp: 820, damage: 40, speed: 3.4, size: 1.6, shape: 'snake', color: '#3f6212', accent: '#a3e635', eye: '#fbbf24', biomes: ['swamp'], xp: 200, blurb: 'Looks like a log. Isn’t.', drop: 'Croc scale' },
  { id: 'worm', name: 'Sand Worm', level: 22, hp: 1100, damage: 44, speed: 3.2, size: 2, shape: 'snake', color: '#d6a23a', accent: '#7c2d12', eye: '#111827', biomes: ['desert'], xp: 230, blurb: 'The dunes move when it’s hungry.', drop: 'Worm tooth' },
  { id: 'rhino', name: 'Iron Rhino', level: 24, hp: 1300, damage: 48, speed: 4.6, size: 1.9, shape: 'quad', color: '#64748b', accent: '#cbd5e1', eye: '#111827', biomes: ['savanna'], xp: 260, blurb: 'Charges through anything.', drop: 'Iron horn' },
  { id: 'witch', name: 'Swamp Hag', level: 25, hp: 900, damage: 46, speed: 3, size: 1.3, shape: 'biped', color: '#14532d', accent: '#a855f7', eye: '#a3e635', biomes: ['swamp'], ranged: 12, xp: 270, blurb: 'Throws bubbling potions.', drop: 'Witch brew' },
  { id: 'mammoth', name: 'Woolly Mammoth', level: 32, hp: 3000, damage: 70, speed: 2.8, size: 2.8, shape: 'quad', color: '#78350f', accent: '#f8fafc', eye: '#111827', biomes: ['snow'], xp: 520, blurb: 'A walking hill of fur and tusks.', drop: 'Mammoth tusk' },
  { id: 'salamander', name: 'Fire Salamander', level: 34, hp: 1600, damage: 66, speed: 4.8, size: 1.4, shape: 'snake', color: '#ea580c', accent: '#fde047', eye: '#111827', biomes: ['volcano'], xp: 480, blurb: 'Swims through lava like water.', drop: 'Fire scale' },
  // people who fight: each one has their own name (see humanName)
  { id: 'thief', name: 'Forest Thief', level: 9, hp: 260, damage: 14, speed: 4.6, size: 1, shape: 'human', color: '#166534', accent: '#1c1917', eye: '#ffffff', biomes: ['forest', 'meadow', 'cherry'], xp: 70, blurb: 'Quick hands, quicker feet. Wants your coins.', drop: 'Stolen trinkets' },
  { id: 'pirate', name: 'Pirate Raider', level: 13, hp: 430, damage: 22, speed: 4, size: 1.05, shape: 'human', color: '#7f1d1d', accent: '#fde047', eye: '#ffffff', biomes: ['beach', 'reef'], xp: 115, ranged: 11, blurb: 'Comes ashore for plunder, and shoots first.', drop: 'Doubloons' },
  { id: 'mercenary', name: 'Sand Mercenary', level: 24, hp: 900, damage: 40, speed: 3.8, size: 1.1, shape: 'human', color: '#a16207', accent: '#57534e', eye: '#ffffff', biomes: ['desert', 'savanna'], xp: 230, blurb: 'Fights for whoever pays. Nobody is paying them to like you.', drop: 'A notched blade' },
  { id: 'knight', name: 'Rogue Knight', level: 30, hp: 1500, damage: 55, speed: 3.2, size: 1.2, shape: 'human', color: '#94a3b8', accent: '#1e293b', eye: '#ffffff', biomes: ['plains', 'mountain', 'forest'], xp: 360, blurb: 'Once sworn to a kingdom that no longer exists.', drop: 'A cracked shield' },
  { id: 'cultist', name: 'Ash Cultist', level: 38, hp: 2200, damage: 70, speed: 3.4, size: 1.1, shape: 'human', color: '#3b0764', accent: '#f97316', eye: '#f97316', biomes: ['volcano', 'swamp'], xp: 520, ranged: 13, blurb: 'Chants to the volcano. Throws fire at strangers.', drop: 'A charred scroll' },
  { id: 'obsidian', name: 'Obsidian Golem', level: 42, hp: 3800, damage: 90, speed: 2.4, size: 2.7, shape: 'golem', color: '#1c1917', accent: '#7c3aed', eye: '#f97316', biomes: ['volcano', 'badlands'], xp: 760, blurb: 'Glass-black and almost unbreakable.', drop: 'Obsidian heart' },
];

// ----- habitats: every kind of monster lives in its own kind of home, in a group -----
export type Habitat = 'burrow' | 'nest' | 'den' | 'web' | 'pond' | 'hive' | 'ruin' | 'ice' | 'lava' | 'grove' | 'camp';
export const HABITAT_INFO: Record<Habitat, { name: string; color: string }> = {
  burrow: { name: 'Burrows', color: '#a16207' },
  nest: { name: 'Nest', color: '#92400e' },
  den: { name: 'Den', color: '#57534e' },
  web: { name: 'Webs', color: '#e5e7eb' },
  pond: { name: 'Pond', color: '#0ea5e9' },
  hive: { name: 'Hive', color: '#facc15' },
  ruin: { name: 'Ruins', color: '#a8a29e' },
  ice: { name: 'Ice cave', color: '#bae6fd' },
  lava: { name: 'Lava vent', color: '#f97316' },
  grove: { name: 'Old grove', color: '#3f6212' },
  camp: { name: 'Camp', color: '#b45309' },
};
const HABITAT_OF: Record<string, Habitat> = {
  crab: 'burrow', rabbit: 'burrow', worm: 'burrow', snake: 'burrow',
  gull: 'nest', owl: 'nest', vulture: 'nest', eagle: 'nest', raptor: 'nest', imp: 'lava',
  wolf: 'den', bear: 'den', lion: 'den', hyena: 'den', panther: 'den', kitsune: 'den', boar: 'den', ram: 'den', rhino: 'den',
  spider: 'web', scorpion: 'web',
  slime: 'pond', toad: 'pond', frog: 'pond', croc: 'pond', jelly: 'pond',
  bee: 'hive', sprite: 'hive',
  mummy: 'ruin', wraith: 'ruin', golem: 'ruin', bandit: 'camp', thief: 'camp', pirate: 'camp', mercenary: 'camp', knight: 'camp', cultist: 'camp', witch: 'ruin', ape: 'ruin', cobra: 'ruin',
  yeti: 'ice', wisp: 'ice', frostgolem: 'ice', penguin: 'ice', mammoth: 'ice',
  magmagolem: 'lava', salamander: 'lava', obsidian: 'lava', whelp: 'lava',
  treant: 'grove', warden: 'ruin',
};
export const habitatOf = (id: string): Habitat => HABITAT_OF[id] ?? 'den';
// The Secret Isle's guardian. It isn't one of the 22: it only lives there.
export const WARDEN: Monster = { id: 'warden', name: 'Crystal Warden', level: 60, hp: 18000, damage: 160, speed: 3.2, size: 3.4, shape: 'golem', color: '#a78bfa', accent: '#f0abfc', eye: '#fde047', biomes: [], xp: 4000, ranged: 14, blurb: 'The guardian of the Secret Isle, made of living crystal.', drop: 'Warden’s Crown' };
export const MONSTER_BY_ID = new Map([...MONSTERS, WARDEN].map((m) => [m.id, m]));

export interface Spawn {
  id: string; // a stable id for this spot
  kind: string;
  x: number;
  z: number;
  island: string;
}

// One monster per patch of ground, the same for everyone. Stronger ones live nearer the middle of an island.
export interface HabitatSite {
  id: string;
  kind: string; // which monster lives here
  habitat: Habitat;
  x: number;
  z: number;
  island: string;
}
// One habitat per patch of an island, each home to a group of one kind of monster (bigger monsters, smaller groups).
// Stronger kinds live nearer the middle of an island. The same for everyone.
const START_ID = ISLANDS[0].id;
const GENTLE_LEVEL = 12;
export const { HABITATS, SPAWNS } = (() => {
  const sites: HabitatSite[] = [];
  const out: Spawn[] = [];
  for (const island of [...ISLANDS, ...BUILT_ISLANDS]) {
    const rng = rngFrom(island.seed * 7919);
    const count = Math.max(1, Math.round((Math.PI * island.r * island.r) / 4200));
    const mine: HabitatSite[] = [];
    for (let tries = 0; mine.length < count && tries < count * 50; tries++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * island.r * 0.85;
      const x = island.x + Math.cos(a) * d;
      const z = island.z + Math.sin(a) * d;
      const spot = islandAt(x, z);
      if (!spot || spot.island.id !== island.id || !isLand(x, z) || groundHeight(x, z) < 0.15) continue;
      if (TOWNS.some((t) => t.island === island.id && Math.hypot(x - t.x, z - t.z) < t.radius + 16)) continue;
      if (mine.some((s) => Math.hypot(s.x - x, s.z - z) < 22)) continue;
      const biome = biomeAt(x, z);
      if (!biome) continue;
      // the starting island stays gentle
      const choices = MONSTERS.filter((m) => m.biomes.includes(biome) && (island.id !== START_ID || m.level <= GENTLE_LEVEL));
      if (!choices.length) continue;
      const sorted = [...choices].sort((p, q) => p.level - q.level);
      const pick = sorted[Math.min(sorted.length - 1, Math.floor(Math.pow(rng(), 0.6 + spot.t) * sorted.length))];
      const site: HabitatSite = { id: `${island.id}:h${mine.length}`, kind: pick.id, habitat: habitatOf(pick.id), x, z, island: island.id };
      mine.push(site);
      sites.push(site);
      // the group: 3 to 6 small ones, fewer of the big ones
      const group = pick.size >= 2 ? 2 + Math.floor(rng() * 2) : pick.size >= 1.4 ? 3 + Math.floor(rng() * 2) : 4 + Math.floor(rng() * 3);
      for (let g = 0; g < group; g++) {
        const ga = rng() * Math.PI * 2;
        const gd = 4 + rng() * 7;
        const mx = x + Math.cos(ga) * gd;
        const mz = z + Math.sin(ga) * gd;
        if (!isLand(mx, mz)) continue;
        out.push({ id: `${site.id}:${g}`, kind: pick.id, x: mx, z: mz, island: island.id });
      }
    }
  }
  // every kind of monster gets at least one home: a missing one takes over a site where it could live
  for (const m of MONSTERS) {
    if (sites.some((s) => s.kind === m.id)) continue;
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.kind, (counts.get(s.kind) ?? 0) + 1);
    const site = sites.find((s) => (counts.get(s.kind) ?? 0) > 2 && m.biomes.includes(biomeAt(s.x, s.z) as BiomeId) && (s.island !== START_ID || m.level <= GENTLE_LEVEL));
    if (!site) continue;
    site.kind = m.id;
    site.habitat = habitatOf(m.id);
    for (const sp of out) if (sp.id.startsWith(`${site.id}:`)) sp.kind = m.id;
  }
  out.push({ id: 'secret:warden', kind: 'warden', x: SECRET_ISLAND.x, z: SECRET_ISLAND.z - 10, island: 'secret' });
  return { HABITATS: sites, SPAWNS: out };
})();

// ----- people who fight -----
export const isHuman = (m: Monster) => m.shape === 'human';
// Every human foe has their own name, from the culture of the island they live on (the same for everyone).
const HUMAN_FIRST = ['Rufus', 'Mara', 'Silas', 'Vex', 'Dorian', 'Kestra', 'Brann', 'Talia', 'Gorran', 'Isolde', 'Varek', 'Lyssa', 'Corvin', 'Rhea', 'Draven', 'Nyx', 'Hollis', 'Seren', 'Garrick', 'Mirela'];
const HUMAN_LAST = ['Blackwood', 'Ironhand', 'Grimm', 'Ashford', 'Thorne', 'Vane', 'Redcliff', 'Crowe', 'Stark', 'Holloway', 'Rook', 'Marsh'];
export function humanName(spawnId: string): string {
  let h = 0;
  for (let i = 0; i < spawnId.length; i++) h = (h * 31 + spawnId.charCodeAt(i)) >>> 0;
  return `${HUMAN_FIRST[h % HUMAN_FIRST.length]} ${HUMAN_LAST[Math.floor(h / HUMAN_FIRST.length) % HUMAN_LAST.length]}`;
}
