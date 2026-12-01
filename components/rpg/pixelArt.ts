import { WORLD_HEROES } from './worldTour';
import { rarityOf } from './gacha';
import { balanceStats } from './progression';

export type PixelGrid = string[];
export type Palette = Record<string, string>;

function mirror(left: string): string {
  return left + left.split('').reverse().join('');
}

export function buildGrid(leftHalves: string[]): PixelGrid {
  return leftHalves.map(mirror);
}

const cache = new Map<string, HTMLCanvasElement>();

export function getSpriteCanvas(key: string, grid: PixelGrid, palette: Palette, pixelSize: number): HTMLCanvasElement {
  const cacheKey = `${key}:${pixelSize}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const size = grid.length;
  const canvas = document.createElement('canvas');
  canvas.width = size * pixelSize;
  canvas.height = size * pixelSize;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let y = 0; y < size; y++) {
      const row = grid[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        const color = palette[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
      }
    }
  }
  cache.set(cacheKey, canvas);
  return canvas;
}

export const FLOOR_A: PixelGrid = buildGrid([
  'bbbbbb',
  'baaaaa',
  'baahaa',
  'baaaaa',
  'baaaca',
  'baaaca',
  'baaaaa',
  'baahaa',
  'baaaaa',
  'baaaaa',
  'baacaa',
  'bbbbbb'
]);
export const FLOOR_A_PALETTE: Palette = {
  b: '#11173a',
  a: '#1a2356',
  h: '#232f6b',
  c: '#0d1230'
};

export const FLOOR_B: PixelGrid = buildGrid([
  'bbbbbb',
  'baaaaa',
  'baaaca',
  'baaaaa',
  'baahaa',
  'baaaaa',
  'baaaaa',
  'baacaa',
  'baaaaa',
  'baahaa',
  'baaaaa',
  'bbbbbb'
]);
export const FLOOR_B_PALETTE: Palette = {
  b: '#0e1433',
  a: '#172050',
  h: '#202b63',
  c: '#0b0f29'
};

export const WALL: PixelGrid = buildGrid([
  'mmmmmm',
  'maaaam',
  'maaaam',
  'mmmmmm',
  'maamaa',
  'maamaa',
  'mmmmmm',
  'maaaam',
  'maaaam',
  'mmmmmm',
  'maamaa',
  'maamaa'
]);
export const WALL_PALETTE: Palette = {
  m: '#211f57',
  a: '#312e81'
};

export const PLAYER_SPRITE: PixelGrid = buildGrid([
  '......',
  '.ooooo',
  'oyyyyo',
  'oyeyyo',
  'oyyyyo',
  'oyddyo',
  'oyyyyo',
  'oyyyyo',
  '.oyyo.',
  '.oyyo.',
  '.o..o.',
  '......'
]);
// Avcooon is a raccoon, not a human, so it has a sprite of its own (ringed tail on the right, a leaf scarf).
export const RACCOON_SPRITE: PixelGrid = [
  '..oo........oo..',
  '.ogpo......opgo.',
  '.oggpooooooPggo.'.replace('P', 'p'),
  '.oggggggggggggo.',
  'ogwwwggggggwwwgo',
  'okkkkkggggkkkkko',
  'okkekkkwwkkkekko',
  'owkkkwwwwwwkkkwo',
  '.owwwwwppwwwwwo.',
  '..oowwwwwwwwoo..',
  '...oyyyyyyyyo.oo',
  '..oggwwwwwwggodo',
  '.oggowwwwwwoggog',
  '.oo.oggwwggo.odo',
  '....oggooggo.ogo',
  '...oooo..oooo.o.',
];

export const PLAYER_PALETTE: Palette = {
  o: '#0b1330',
  y: '#facc15',
  d: '#ca8a04',
  e: '#0b1330'
};

export const ENEMY_SPRITE: PixelGrid = buildGrid([
  '......',
  '.oooo.',
  'opeppo',
  'oppppo',
  'oplplo',
  'oppppo',
  '.oppo.',
  '.oppo.',
  '..oo..',
  '......',
  '......',
  '......'
]);
export const ENEMY_PALETTE: Palette = {
  o: '#831843',
  p: '#f472b6',
  l: '#fbcfe8',
  e: '#0b1330'
};

export const ENEMY_FROZEN_PALETTE: Palette = {
  o: '#1e3a5f',
  p: '#93c5fd',
  l: '#eff6ff',
  e: '#0b1330'
};

export const BOSS_SPRITE: PixelGrid = buildGrid([
  'h.....',
  'ho....',
  'oorrro',
  'orrero',
  'orrrro',
  'ordrro',
  'orrrro',
  'orrrro',
  '.orro.',
  '.orro.',
  '..oo..',
  '......'
]);
export const BOSS_PALETTE: Palette = {
  h: '#1f2937',
  o: '#450a0a',
  r: '#dc2626',
  d: '#7f1d1d',
  e: '#fde047'
};

export interface CharacterStats {
  maxHp: number;
  moveMs: number;
  attackCooldownMs: number;
  attackDurationMs: number;
  invulnS: number;
  bulletSpeed: number;
  passiveName: string;
  passiveDesc: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  description: string;
  sprite: PixelGrid;
  palette: Palette;
  stats: CharacterStats;
}

const RAW_CHARACTERS: CharacterDef[] = [
  {
    id: 'wanderer',
    name: 'Wanderer',
    description:
      "They drifted into the crystal's orbit through no path of their own choosing. A figure without origin or destination, they have learned that every timeline has its own rhythm — and they have learned to move with it. Their instincts are sharp and their nerves steady. Among all who have chased the shards, none are more reliably capable than the Wanderer.",
    sprite: PLAYER_SPRITE,
    palette: PLAYER_PALETTE,
    stats: { maxHp: 5, moveMs: 150, attackCooldownMs: 260, attackDurationMs: 180, invulnS: 0.7, bulletSpeed: 9, passiveName: 'Balanced', passiveDesc: 'All combat stats at their natural baseline.' },
  },
  {
    id: 'mage',
    name: 'Mage',
    description:
      "She spent decades in the Temporal Archive decoding the mathematics of time itself. When the crystals shattered, she did not hesitate — this was the problem she was born to solve. Her spells come faster than most can track and her bolts crackle with stored arcane energy. She just needs to stay alive long enough to use them.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1a0a2e', y: '#a855f7', d: '#7c3aed', e: '#fde047' },
    stats: { maxHp: 3, moveMs: 150, attackCooldownMs: 150, attackDurationMs: 120, invulnS: 0.7, bulletSpeed: 13, passiveName: 'Arcane Focus', passiveDesc: 'Faster attack speed and projectile speed. Reduced health.' },
  },
  {
    id: 'knight',
    name: 'Knight',
    description:
      "He trained for thirty years in the Vault Guard, protecting the crystal chambers before anyone knew what was inside them. He has fought things that do not have names yet. Heavy with armor and battle-forged patience, he does not move quickly — but he does not need to. He is still standing when everything else is not.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0f172a', y: '#94a3b8', d: '#475569', e: '#38bdf8' },
    stats: { maxHp: 8, moveMs: 200, attackCooldownMs: 300, attackDurationMs: 200, invulnS: 0.7, bulletSpeed: 9, passiveName: 'Iron Will', passiveDesc: 'Greatly increased health. Slower movement.' },
  },
  {
    id: 'scout',
    name: 'Scout',
    description:
      "She never stops moving. A former courier between timeline checkpoints, she memorized every shortcut, every gap in the patrols, every half-second window that most people do not even see. Her gear is light and her footsteps leave no echo. Speed is her armor, and she has never needed anything heavier.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#052e16', y: '#4ade80', d: '#16a34a', e: '#052e16' },
    stats: { maxHp: 3, moveMs: 95, attackCooldownMs: 260, attackDurationMs: 180, invulnS: 0.7, bulletSpeed: 9, passiveName: 'Fleet-Footed', passiveDesc: 'Greatly increased movement speed. Reduced health.' },
  },
  {
    id: 'phantom',
    name: 'Phantom',
    description:
      "No one knows where the Phantom came from — or if they arrived in the conventional sense at all. They phase between moments with unsettling ease, and when struck, they slip sideways in time just long enough to avoid the worst of it. The effect does not last, but it does not need to. A moment is a long time if you know how to stretch it.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#083344', y: '#67e8f9', d: '#0891b2', e: '#f0f9ff' },
    stats: { maxHp: 4, moveMs: 145, attackCooldownMs: 260, attackDurationMs: 180, invulnS: 1.5, bulletSpeed: 9, passiveName: 'Phase Shift', passiveDesc: 'Invulnerability window after taking damage is doubled.' },
  },
  {
    id: 'berserker',
    name: 'Berserker',
    description:
      "He broke out of a temporal detention chamber six timelines ago and has not slowed down since. There is not a careful bone in his body — just momentum, aggression, and a supernatural ability to channel raw time-energy into devastating speed. He hits hard and fast. He also gets hit hard and fast. That is the deal he made, and he has never regretted it.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#450a0a', y: '#f87171', d: '#dc2626', e: '#fde047' },
    stats: { maxHp: 3, moveMs: 120, attackCooldownMs: 170, attackDurationMs: 140, invulnS: 0.45, bulletSpeed: 13, passiveName: 'Blood Rush', passiveDesc: 'Faster attack, movement, and bullets. Very fragile.' },
  },
  {
    id: 'sage',
    name: 'Sage',
    description:
      "She has lived longer than most timelines stay intact. The Sage does not fight hard — she fights wisely, absorbing punishment while waiting for exactly the right moment. Years of surviving the impossible have left her with a constitution that borders on the supernatural. She takes hits that others could not walk away from, and keeps moving regardless.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#451a03', y: '#f59e0b', d: '#b45309', e: '#fef3c7' },
    stats: { maxHp: 8, moveMs: 165, attackCooldownMs: 280, attackDurationMs: 180, invulnS: 0.7, bulletSpeed: 9, passiveName: 'Resilience', passiveDesc: 'Significantly increased maximum health.' },
  },
  {
    id: 'trickster',
    name: 'Trickster',
    description:
      "They could be in three places at once — and often appear to be. The Trickster is chaos wearing a coat, slipping through enemy formations before anyone registers their presence. They are not particularly durable, but they rarely need to be. You cannot hurt what you cannot catch, and no one has caught the Trickster in a very long time.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#500724', y: '#ec4899', d: '#be185d', e: '#fce7f3' },
    stats: { maxHp: 4, moveMs: 85, attackCooldownMs: 240, attackDurationMs: 180, invulnS: 0.9, bulletSpeed: 9, passiveName: 'Evasion', passiveDesc: 'Near-maximum movement speed. Reduced health.' },
  },
  {
    id: 'warden',
    name: 'Warden',
    description:
      "He was stationed at the deepest crystal vault for eleven cycles — alone, by choice. Nothing got past him. He absorbed every hit, every breach attempt, every temporal anomaly thrown at those walls without flinching. He is the wall. He moves slowly, he always has, but he is almost impossible to kill and he has never once needed to hurry.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#020617', y: '#3b82f6', d: '#1d4ed8', e: '#bfdbfe' },
    stats: { maxHp: 9, moveMs: 220, attackCooldownMs: 330, attackDurationMs: 210, invulnS: 0.7, bulletSpeed: 7, passiveName: 'Fortress', passiveDesc: 'Massive health pool. Reduced speed and attack rate.' },
  },
  {
    id: 'chronomancer',
    name: 'Chronomancer',
    description:
      "She does not just move through time — she fires through it. A specialist in temporal projectile physics, her bolts travel at speeds that bend causality in small but measurable ways. Enemies who think they have dodged her shots find out, half a second later, that they were wrong. She has built her entire fighting style around that half-second gap.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#042f2e', y: '#14b8a6', d: '#0d9488', e: '#ccfbf1' },
    stats: { maxHp: 4, moveMs: 155, attackCooldownMs: 265, attackDurationMs: 180, invulnS: 0.7, bulletSpeed: 20, passiveName: 'Temporal Bolt', passiveDesc: 'Projectiles travel at more than twice the normal speed.' },
  },
  {
    id: 'shade',
    name: 'Shade',
    description:
      "They exist in the space between moments — uncomfortable in full light, fully present in shadow. When something strikes the Shade, they absorb the impact by briefly stepping outside the current frame. Most people call it luck. It is not. It is a skill that took a lifetime of painful practice in the darkest corridors of fractured time.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#030712', y: '#374151', d: '#111827', e: '#9ca3af' },
    stats: { maxHp: 4, moveMs: 125, attackCooldownMs: 255, attackDurationMs: 180, invulnS: 1.9, bulletSpeed: 9, passiveName: 'Wraithform', passiveDesc: 'Invulnerability window after damage is nearly tripled.' },
  },
  {
    id: 'templar',
    name: 'Templar',
    description:
      "He was the last of the Crystal Templars — an order dissolved when the first shard fell. He carries their oaths and their discipline into every fight, moving with the measured efficiency of someone who has never wasted a movement in his life. He is balanced, powerful, and almost unnervingly calm in situations that would break most people completely.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#292524', y: '#fafaf9', d: '#e7e5e4', e: '#292524' },
    stats: { maxHp: 7, moveMs: 160, attackCooldownMs: 210, attackDurationMs: 160, invulnS: 0.7, bulletSpeed: 9, passiveName: 'Valor', passiveDesc: 'Increased health and improved attack speed above baseline.' },
  },
  {
    id: 'drifter',
    name: 'Drifter',
    description:
      "She has been everywhere, fixed everything, and lost count of how many timelines she has patched back together with improvised tools and borrowed time. Nothing about her is extraordinary — except that everything about her works just a little better than it should. She has earned every edge through experience no training course could ever replicate.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c0a00', y: '#d97706', d: '#92400e', e: '#fef3c7' },
    stats: { maxHp: 5, moveMs: 140, attackCooldownMs: 235, attackDurationMs: 170, invulnS: 0.75, bulletSpeed: 10, passiveName: 'Road-Worn', passiveDesc: 'Every stat is slightly above the standard baseline.' },
  },
  {
    id: 'specter',
    name: 'Specter',
    description:
      "The Specter barely registers on timeline scanners — not because they are invisible, but because they are always between frames. They move like a dream slipping away at sunrise: fast, difficult to hold, gone before you fully process their presence. Taking a hit does not stop them. It barely slows them down at all.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#2e1065', y: '#c4b5fd', d: '#8b5cf6', e: '#ede9fe' },
    stats: { maxHp: 3, moveMs: 110, attackCooldownMs: 265, attackDurationMs: 180, invulnS: 1.2, bulletSpeed: 9, passiveName: 'Drift', passiveDesc: 'Increased movement speed and extended invulnerability.' },
  },
  {
    id: 'ironclad',
    name: 'Ironclad',
    description:
      "He is not fast. He is not graceful. He is also not dead, despite everything the fracture has thrown at him. Ironclad absorbed a catastrophic temporal surge that would have erased anyone else. Instead, it bonded the energy into his frame, leaving him nearly impervious to harm and significantly harder to move. He plods. He endures. He wins.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#020617', y: '#4b5563', d: '#1f2937', e: '#6b7280' },
    stats: { maxHp: 12, moveMs: 270, attackCooldownMs: 420, attackDurationMs: 260, invulnS: 0.7, bulletSpeed: 6, passiveName: 'Impervious', passiveDesc: 'Maximum possible health. Speed and attack are significantly reduced.' },
  },
  {
    id: 'viper',
    name: 'Viper',
    description:
      "She strikes before most people finish deciding to react. Her attack speed is a reflex, not a decision — conditioned through years in underground tournament circuits that did not care about legal timeline access. She hits three times in the window others manage once. She does not plan on getting touched, and usually does not need to.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1a2e05', y: '#a3e635', d: '#65a30d', e: '#1a2e05' },
    stats: { maxHp: 3, moveMs: 150, attackCooldownMs: 110, attackDurationMs: 100, invulnS: 0.6, bulletSpeed: 10, passiveName: 'Rapid Strike', passiveDesc: 'Among the fastest attacks of any hero. Reduced health.' },
  },
  {
    id: 'ghost',
    name: 'Ghost',
    description:
      "No one has clocked them accurately. Timeline tracking stations record only blur and absence — a footprint where something passed but nothing can identify. The Ghost does not fight the same way twice, because they are never in the same place long enough for a pattern to form. They are, by every measurable metric, the fastest presence in the fracture.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0c4a6e', y: '#e0f2fe', d: '#7dd3fc', e: '#0c4a6e' },
    stats: { maxHp: 4, moveMs: 75, attackCooldownMs: 265, attackDurationMs: 180, invulnS: 1.0, bulletSpeed: 9, passiveName: 'Blur', passiveDesc: 'Extreme movement speed. Reduced health.' },
  },
  {
    id: 'ember',
    name: 'Ember',
    description:
      "She burned through every assignment the Archive ever gave her, finishing in half the expected time and leaving scorch marks on the records. Her shots are hot and fast and her reflexes are tuned to a pitch that makes her dangerous to be near even when she is not trying. When she is trying, she is a problem very few things survive.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#431407', y: '#f97316', d: '#c2410c', e: '#ffedd5' },
    stats: { maxHp: 4, moveMs: 150, attackCooldownMs: 200, attackDurationMs: 155, invulnS: 0.7, bulletSpeed: 13, passiveName: 'Ignition', passiveDesc: 'Both attack speed and bullet speed are increased.' },
  },
  {
    id: 'null',
    name: 'Null',
    description:
      "He exists at the absolute edge of temporal coherence. He has shed everything that slows him down — compassion, hesitation, most of his health. What remains is a weapon. His shots move faster than most defenses can track and his attacks land before most enemies expect them. He goes down in two hits. He knows. He does not care.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#111827', y: '#6b7280', d: '#374151', e: '#f3f4f6' },
    stats: { maxHp: 2, moveMs: 150, attackCooldownMs: 130, attackDurationMs: 110, invulnS: 0.4, bulletSpeed: 17, passiveName: 'Void Rush', passiveDesc: 'Extreme attack and bullet speed. Only two health points.' },
  },
  {
    id: 'titan',
    name: 'Titan',
    description:
      "They absorbed a temporal collapse at the core of the fracture and came back changed — larger in every sense. They move as though time itself has a weight that only they can feel, deliberate and almost geological in their pace. But they cannot be stopped. Not by enemies, not by damage, not by anything this fracture has thrown at them so far.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c0500', y: '#c2410c', d: '#7c2d12', e: '#fed7aa' },
    stats: { maxHp: 11, moveMs: 240, attackCooldownMs: 360, attackDurationMs: 230, invulnS: 0.7, bulletSpeed: 7, passiveName: 'Unstoppable', passiveDesc: 'Near-maximum health. Movement and attack are meaningfully slowed.' },
  },
  {
    id: 'rift',
    name: 'Rift',
    description:
      "She is what happens when you spend long enough inside a crystal shard — it changes you. The Rift does not specialize. She does not need to. Exposure to raw temporal energy has recalibrated every system she has, lifting her speed, resilience, reflexes, and endurance each just enough above the baseline to matter. In aggregate, she is simply better at all of it.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1e1b4b', y: '#818cf8', d: '#4f46e5', e: '#e0e7ff' },
    stats: { maxHp: 6, moveMs: 130, attackCooldownMs: 220, attackDurationMs: 165, invulnS: 0.85, bulletSpeed: 11, passiveName: 'Harmonic', passiveDesc: 'Every stat is improved above the baseline simultaneously.' },
  },
  {
    id: 'oracle',
    name: 'Oracle',
    description:
      "She tied a blindfold over her eyes the day she realised she could see every future at once. Sight only got in the way. Now she moves through the fracture by memory of things that have not happened yet, stepping aside from blows a heartbeat before they are thrown. Her bolts fly true because she already watched them land.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#3b0764', y: '#e879f9', d: '#a21caf', e: '#fdf4ff' },
    stats: { maxHp: 4, moveMs: 150, attackCooldownMs: 240, attackDurationMs: 170, invulnS: 1.1, bulletSpeed: 11, passiveName: 'Foresight', passiveDesc: 'Longer invulnerability after damage and faster bolts.' },
  },
  {
    id: 'ranger',
    name: 'Ranger',
    description:
      "He mapped the wild edges of the timeline where no Archive surveyor would go, living off the land in places where the land kept changing its mind. He is patient, quiet and deadly at range. His bolts carry farther and faster than anyone else's, and he never takes a shot he has not already lined up twice.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1a2e05', y: '#65a30d', d: '#3f6212', e: '#fef9c3' },
    stats: { maxHp: 5, moveMs: 135, attackCooldownMs: 250, attackDurationMs: 175, invulnS: 0.7, bulletSpeed: 14, passiveName: 'Longshot', passiveDesc: 'Fast projectiles and slightly quicker movement.' },
  },
  {
    id: 'tinker',
    name: 'Tinker',
    description:
      "They have never met a broken thing they could not make run again — usually with a few spare parts left over. Their workshop sits in a pocket of stalled time where a single afternoon has lasted a decade. Their gear is held together with wire and stubbornness, and somehow every piece of it performs a little better than it was built to.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#292524', y: '#a8a29e', d: '#57534e', e: '#fbbf24' },
    stats: { maxHp: 5, moveMs: 150, attackCooldownMs: 230, attackDurationMs: 170, invulnS: 0.8, bulletSpeed: 10, passiveName: 'Jury-Rigged', passiveDesc: 'Slightly faster attacks and a longer recovery window.' },
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie',
    description:
      "She rode the storm between timelines carrying fallen soldiers to whatever rest they had earned. When the crystal broke, the storm broke with it, and she came down to earth with her shield and her winged helm and a very short temper. She takes a beating and keeps pushing forward, because she has seen what waits for those who stop.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#172554', y: '#e2e8f0', d: '#94a3b8', e: '#fde68a' },
    stats: { maxHp: 7, moveMs: 145, attackCooldownMs: 250, attackDurationMs: 180, invulnS: 0.7, bulletSpeed: 9, passiveName: 'Shieldmaiden', passiveDesc: 'High health without sacrificing movement speed.' },
  },
  {
    id: 'grimsby',
    name: 'Grimsby the Collector',
    description:
      "He spent a lifetime hoarding rare moments — first snowfalls, last words, perfect sunsets — sealed in jars across a hundred hidden vaults. When the crystal shattered, his whole collection began to fade. He set out to save his treasures, net in hand and pockets jingling. He is heavy, stubborn and hard to knock down, and somewhere along the road he is starting to wonder who those moments really belong to.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#422006', y: '#ca8a04', d: '#854d0e', e: '#fef08a' },
    stats: { maxHp: 7, moveMs: 175, attackCooldownMs: 270, attackDurationMs: 190, invulnS: 0.9, bulletSpeed: 9, passiveName: 'Hoarder', passiveDesc: 'Extra health and a longer recovery window. Slower on his feet.' },
  },
  {
    id: 'corsair',
    name: 'Corsair',
    description:
      "She captained the fastest airship ever to ride the winds between timelines, and she never once flew under anyone's flag but her own. When the crystal broke, the winds died and her ship ran aground. Now she is on foot, blunderbuss in hand, quick-witted and quicker on her feet, looking for whoever stole her sky.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0c1a3a', y: '#0ea5e9', d: '#0369a1', e: '#fef3c7' },
    stats: { maxHp: 4, moveMs: 130, attackCooldownMs: 240, attackDurationMs: 170, invulnS: 0.75, bulletSpeed: 11, passiveName: 'Sea Legs', passiveDesc: 'Quick on her feet with faster shots.' },
  },
  {
    id: 'revenant',
    name: 'Revenant',
    description:
      "They fell in a timeline that no longer exists, and when the crystal shattered, they simply got back up. The Revenant does not remember much of their old life, only that it ended too early. They are slow to tire and slower to fall, and they carry a scythe that drinks the strength of anything it cuts down.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#022c22', y: '#4b5563', d: '#1f2937', e: '#34d399' },
    stats: { maxHp: 6, moveMs: 160, attackCooldownMs: 260, attackDurationMs: 180, invulnS: 1.1, bulletSpeed: 9, passiveName: 'Undying', passiveDesc: 'Sturdy, with a long recovery window after every hit.' },
  },
  {
    id: 'solaris',
    name: 'Solaris',
    description:
      "He is the sun-king of a timeline where the day never ended, a ruler who has spent a thousand years making sure the dawn arrives on time. He is warm, proud and almost unbearably bright. When he fights, he fights like noon: fast, hot and impossible to look away from. Every shadow in the fracture is his personal insult.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#7c2d12', y: '#fbbf24', d: '#f59e0b', e: '#fff7ed' },
    stats: { maxHp: 7, moveMs: 140, attackCooldownMs: 210, attackDurationMs: 160, invulnS: 0.8, bulletSpeed: 12, passiveName: 'Radiance', passiveDesc: 'High health, fast attacks and bright, quick bolts.' },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description:
      "She dances the northern lights across the sky of every timeline, and when she moves, colour follows her. She is graceful, fierce and much tougher than she looks — winter has tried to freeze her a hundred times and never managed it once. Her prism splits light into shards that bounce, dazzle and freeze anything they touch.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#083344', y: '#5eead4', d: '#a78bfa', e: '#f0fdfa' },
    stats: { maxHp: 6, moveMs: 125, attackCooldownMs: 215, attackDurationMs: 160, invulnS: 1.0, bulletSpeed: 12, passiveName: 'Northern Lights', passiveDesc: 'Fast, tough and hard to pin down.' },
  },
  {
    id: 'paradox',
    name: 'Paradox',
    description:
      "They exist before and after every timeline at once, which should not be possible — and yet here they are. Paradox remembers the end of everything and the beginning too, and has quietly decided to protect the middle. Every one of their abilities loops back on itself, pushed far beyond anything a single timeline should allow.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#000000', y: '#f8fafc', d: '#3f3f46', e: '#f43f5e' },
    stats: { maxHp: 6, moveMs: 105, attackCooldownMs: 170, attackDurationMs: 130, invulnS: 1.3, bulletSpeed: 15, passiveName: 'Causality Loop', passiveDesc: 'Every stat pushed far beyond the baseline.' },
  },
  {
    id: 'falconer',
    name: 'Falconer',
    description:
      "She spent her life on the cliffs at the edge of the fracture, raising hawks that can fly between one second and the next. Her birds see what she cannot, and she has learned to trust them completely. She is quick, patient and sharp-eyed, and nothing that runs from her has ever run far enough.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c1917', y: '#a16207', d: '#713f12', e: '#fef3c7' },
    stats: { maxHp: 4, moveMs: 130, attackCooldownMs: 240, attackDurationMs: 170, invulnS: 0.75, bulletSpeed: 12, passiveName: 'Keen Eye', passiveDesc: 'Quick on her feet with faster shots.' },
  },
  {
    id: 'prospector',
    name: 'Prospector',
    description:
      "He has been digging for time crystals since before anyone knew they could break. Forty years underground gave him a bad back, a worse temper and an encyclopaedic knowledge of explosives. He does not move fast, but he has never met a problem that a well-placed charge could not improve.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#292524', y: '#b45309', d: '#78350f', e: '#fde68a' },
    stats: { maxHp: 6, moveMs: 170, attackCooldownMs: 280, attackDurationMs: 190, invulnS: 0.8, bulletSpeed: 9, passiveName: 'Thick Skin', passiveDesc: 'Extra health and a longer recovery window. A little slow.' },
  },
  {
    id: 'bard',
    name: 'Bard',
    description:
      "They wandered from timeline to timeline collecting songs, and they have noticed the world goes quiet wherever the fracture spreads. The Bard fights the way they perform: in rhythm, a little showily, and always with one eye on the crowd. Their chords hit like a wall, and they are never short of a verse about it afterwards.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#3b0764', y: '#c084fc', d: '#7e22ce', e: '#fdf4ff' },
    stats: { maxHp: 4, moveMs: 135, attackCooldownMs: 230, attackDurationMs: 170, invulnS: 0.85, bulletSpeed: 10, passiveName: 'Encore', passiveDesc: 'Quick steps and a slightly faster tempo.' },
  },
  {
    id: 'alchemist',
    name: 'Alchemist',
    description:
      "She can tell you what any substance will do just by the smell of it, and she has the scorch marks to prove how she learned. The Alchemist fills her belt with flasks that burn, freeze and do things chemistry has no polite word for. She is curious to a fault, and she takes notes even in the middle of a fight.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#052e16', y: '#10b981', d: '#047857', e: '#d1fae5' },
    stats: { maxHp: 4, moveMs: 150, attackCooldownMs: 250, attackDurationMs: 175, invulnS: 1, bulletSpeed: 10, passiveName: 'Tonic', passiveDesc: 'A longer recovery window from her own potions.' },
  },
  {
    id: 'ronin',
    name: 'Ronin',
    description:
      "He served a house that no longer exists in a timeline nobody remembers, and he has been walking ever since. The Ronin says little and wastes nothing. His katana is out and back in its sheath before most opponents have finished reaching for their weapons, and he considers every extra movement a personal failure.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0c0a09', y: '#475569', d: '#1e293b', e: '#e2e8f0' },
    stats: { maxHp: 4, moveMs: 125, attackCooldownMs: 200, attackDurationMs: 150, invulnS: 0.7, bulletSpeed: 11, passiveName: 'Iaido', passiveDesc: 'Very fast attacks and quick footwork.' },
  },
  {
    id: 'gladiator',
    name: 'Gladiator',
    description:
      "She won her freedom in an arena that existed in every timeline at once, in front of a crowd that never went home. She walked out with a trident, a crest helm and no interest in ever being told when to fight again. She is tough, loud and very hard to knock down, and she still salutes before she hits you.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#450a0a', y: '#b91c1c', d: '#7f1d1d', e: '#fde68a' },
    stats: { maxHp: 7, moveMs: 155, attackCooldownMs: 280, attackDurationMs: 190, invulnS: 0.75, bulletSpeed: 9, passiveName: 'Crowd Favourite', passiveDesc: 'High health and a steady pace.' },
  },
  {
    id: 'puppeteer',
    name: 'Puppeteer',
    description:
      "They used to run a little theatre in a pocket of stalled time, and their puppets were the most lifelike anyone had ever seen. Now they use the same razor-fine strings for other work. The Puppeteer is soft-spoken, unsettlingly polite and always seems to know exactly where you are about to step.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1e1b4b', y: '#7c3aed', d: '#4c1d95', e: '#f5f3ff' },
    stats: { maxHp: 5, moveMs: 140, attackCooldownMs: 230, attackDurationMs: 165, invulnS: 0.9, bulletSpeed: 12, passiveName: 'Marionette', passiveDesc: 'Quick hands and fast, far-reaching strings.' },
  },
  {
    id: 'dragoon',
    name: 'Dragoon',
    description:
      "She rode with the last dragon wing in a timeline that burned, and she came out of the fire wearing its horns. The dragon is gone but its breath is not, and she has learned to carry it in a gauntlet on her arm. She is proud and fearless, and she has a habit of charging at things other people run from.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#431407', y: '#ea580c', d: '#9a3412', e: '#fed7aa' },
    stats: { maxHp: 6, moveMs: 135, attackCooldownMs: 230, attackDurationMs: 165, invulnS: 0.85, bulletSpeed: 11, passiveName: 'Dragonheart', passiveDesc: 'Tough and fast, with a burning temper.' },
  },
  {
    id: 'tidecaller',
    name: 'Tidecaller',
    description:
      "He speaks for the oceans of a hundred timelines, and they have been very angry lately. The Tidecaller moves with a slow, rolling confidence, and when he finally strikes, everything around him gets swept up. He has a long beard, a longer memory and no patience at all for anyone who has ever polluted a reef.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#083344', y: '#0891b2', d: '#155e75', e: '#cffafe' },
    stats: { maxHp: 7, moveMs: 145, attackCooldownMs: 250, attackDurationMs: 180, invulnS: 1, bulletSpeed: 10, passiveName: 'High Tide', passiveDesc: 'Great health and a long recovery window.' },
  },
  {
    id: 'automaton',
    name: 'Automaton',
    description:
      "They were built to run a clock tower and woke up one day with opinions. The Automaton has been upgrading themselves ever since, one stolen part at a time, and their right arm now fires faster than most people can blink. They do not get tired, they do not get bored, and they find the concept of sleep frankly hilarious.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c1917', y: '#71717a', d: '#3f3f46', e: '#fbbf24' },
    stats: { maxHp: 7, moveMs: 150, attackCooldownMs: 170, attackDurationMs: 130, invulnS: 0.8, bulletSpeed: 13, passiveName: 'Overclock', passiveDesc: 'Heavy plating and extremely fast attacks.' },
  },
  {
    id: 'celestia',
    name: 'Celestia',
    description:
      "She has watched over the night sky since before there were names for the stars, and she remembers when each of them was lit. Celestia came down to walk the fracture because the constellations have started going out. She moves like falling light, and when she calls, the stars themselves come down to answer her.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1e1b4b', y: '#818cf8', d: '#3730a3', e: '#fef9c3' },
    stats: { maxHp: 7, moveMs: 110, attackCooldownMs: 190, attackDurationMs: 145, invulnS: 1.2, bulletSpeed: 14, passiveName: 'Starlit', passiveDesc: 'Fast, sturdy and very hard to pin down.' },
  },
  {
    id: 'archon',
    name: 'Archon',
    description:
      "He was the highest judge of a court that sat above every timeline, until he ruled against his own order and was cast down for it. The Archon still carries the great blade and the broken wings. He is grave, immovable and terrifyingly fair, and he will hear your side of things right before he brings it down.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#422006', y: '#fbbf24', d: '#b45309', e: '#fffbeb' },
    stats: { maxHp: 10, moveMs: 135, attackCooldownMs: 210, attackDurationMs: 160, invulnS: 1.1, bulletSpeed: 12, passiveName: 'Divine Mandate', passiveDesc: 'Huge health, strong in every other way.' },
  },
  {
    id: 'genesis',
    name: 'Genesis',
    description:
      "She was there at the first second of the first timeline, and everything that has ever grown carries a little of her in it. Genesis has never hurried in her life, because she has never needed to. Wherever she walks the broken places start to heal, and whatever she cuts down feeds what comes next, including her.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#14532d', y: '#4ade80', d: '#15803d', e: '#f0fdf4' },
    stats: { maxHp: 9, moveMs: 105, attackCooldownMs: 170, attackDurationMs: 130, invulnS: 1.4, bulletSpeed: 15, passiveName: 'First Bloom', passiveDesc: 'Every stat is far beyond the baseline, with great health.' },
  },
  {
    id: 'oblivion',
    name: 'Oblivion',
    description:
      "He is what is left after the last timeline ends, and he came back to see what all the fuss was about. Oblivion wears a crown of nothing and a face nobody can quite describe. He has erased more worlds than anyone can count, and for reasons he has never explained, he has decided to save this one instead.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#000000', y: '#27272a', d: '#09090b', e: '#f43f5e' },
    stats: { maxHp: 6, moveMs: 100, attackCooldownMs: 160, attackDurationMs: 125, invulnS: 1.5, bulletSpeed: 16, passiveName: 'Unmaking', passiveDesc: 'Every stat is pushed to the edge of what is possible.' },
  },
  {
    id: 'cinder',
    name: 'Cinder',
    description:
      "She was a blacksmith's apprentice until the forge-fires of every timeline started going out at once. Now she carries her own flame, and it circles her like a pair of loyal suns. She is small, quick and very hard to put out, and she gets fiercer with every fight.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#431407', y: '#fb923c', d: '#c2410c', e: '#fef3c7' },
    stats: { maxHp: 4, moveMs: 140, attackCooldownMs: 220, attackDurationMs: 160, invulnS: 0.7, bulletSpeed: 10, passiveName: 'Kindling', passiveDesc: 'Quick hands that burn hotter the longer she fights.' },
  },
  {
    id: 'glacius',
    name: 'Glacius',
    description:
      "He has walked beside the glaciers of the far north for longer than the glaciers have had names. He is slow, enormous and as patient as ice, and when he strikes, spikes of frozen water burst out of the ground ahead of him. Nothing hurts him for long, and anything that tries regrets it.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#082f49', y: '#bae6fd', d: '#38bdf8', e: '#0c4a6e' },
    stats: { maxHp: 8, moveMs: 190, attackCooldownMs: 290, attackDurationMs: 200, invulnS: 0.8, bulletSpeed: 8, passiveName: 'Permafrost', passiveDesc: 'Very sturdy and slow, like the glaciers he walks with.' },
  },
  {
    id: 'tempest',
    name: 'Tempest',
    description:
      "They ride the storms that roll between timelines, never staying anywhere longer than the weather does. Tempest carries a crackling sphere of lightning that drifts along and zaps anything that wanders too close. They are fast, restless and impossible to pin down.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1e1b4b', y: '#facc15', d: '#a16207', e: '#f8fafc' },
    stats: { maxHp: 4, moveMs: 115, attackCooldownMs: 260, attackDurationMs: 180, invulnS: 0.8, bulletSpeed: 11, passiveName: 'Tailwind', passiveDesc: 'Moves like a gust and is hard to keep up with.' },
  },
  {
    id: 'terra',
    name: 'Terra',
    description:
      "She can hear mountains. Not the wind on them, but the mountains themselves, slow and deep and patient. Terra fights like a landslide: unhurried, unstoppable, and with very little warning. When she calls the sky for help, it answers with falling rock.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#292524', y: '#a16207', d: '#57534e', e: '#fef3c7' },
    stats: { maxHp: 7, moveMs: 175, attackCooldownMs: 270, attackDurationMs: 190, invulnS: 0.75, bulletSpeed: 8, passiveName: 'Bedrock', passiveDesc: 'Solid and steady, with plenty of health.' },
  },
  {
    id: 'briar',
    name: 'Briar',
    description:
      "They tend the wild places between timelines, coaxing gardens out of broken ground. Briar's seeds burst into thorn patches that keep stinging long after they land. They are gentle until something threatens the green, and then they are not gentle at all.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#14532d', y: '#4ade80', d: '#166534', e: '#fefce8' },
    stats: { maxHp: 5, moveMs: 140, attackCooldownMs: 250, attackDurationMs: 175, invulnS: 0.9, bulletSpeed: 10, passiveName: 'Overgrowth', passiveDesc: 'Hard to pin down in the undergrowth.' },
  },
  {
    id: 'wraith',
    name: 'Wraith',
    description:
      "He lives in the corners light forgets and moves through them like smoke. The Wraith carries a hook on a chain of shadow and drags his enemies close before they know he is there. He is fast, quiet and almost impossible to land a hand on.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#020617', y: '#4c1d95', d: '#1e1b4b', e: '#c4b5fd' },
    stats: { maxHp: 4, moveMs: 120, attackCooldownMs: 230, attackDurationMs: 165, invulnS: 1.1, bulletSpeed: 11, passiveName: 'Haunting', passiveDesc: 'Fast and slippery, gone before you can strike back.' },
  },
  {
    id: 'seraphine',
    name: 'Seraphine',
    description:
      "She guards the dawn of every timeline, and her wings are made of the first light of morning. Seraphine fights with prisms that split her light into beams that bounce off every wall in the room. She is graceful, tough and very bright, in every sense.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#78350f', y: '#fef9c3', d: '#fde68a', e: '#78350f' },
    stats: { maxHp: 6, moveMs: 135, attackCooldownMs: 220, attackDurationMs: 160, invulnS: 1, bulletSpeed: 12, passiveName: 'Radiant Wings', passiveDesc: 'Graceful and resilient, bathed in light.' },
  },
  {
    id: 'weaver',
    name: 'Weaver',
    description:
      "They sit at the loom where time is spun and keep the threads from tangling. Weaver can tie space itself into a knot, opening a vortex that drags everything nearby into its centre. They are calm, precise, and capable of unravelling almost anyone.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#3b0764', y: '#e879f9', d: '#86198f', e: '#fdf4ff' },
    stats: { maxHp: 6, moveMs: 130, attackCooldownMs: 200, attackDurationMs: 150, invulnS: 1.2, bulletSpeed: 12, passiveName: 'Thread of Fate', passiveDesc: 'Every strand of time bends a little in their favour.' },
  },
  {
    id: 'vector',
    name: 'Vector',
    description:
      "He was built to maintain the machinery of every timeline, and he was built very, very well. Vector computes trajectories in an instant and throws a disc that ricochets from one target to the next. He is fast, durable and precise to the millimetre.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0f172a', y: '#38bdf8', d: '#1e293b', e: '#f43f5e' },
    stats: { maxHp: 7, moveMs: 105, attackCooldownMs: 170, attackDurationMs: 130, invulnS: 1.3, bulletSpeed: 15, passiveName: 'Overclocked Core', passiveDesc: 'A machine-perfect fighter, beyond any normal limit.' },
  },
  {
    id: 'parkster',
    name: 'Parkster',
    description:
      "He grew up running the rooftops of a city that was stuck in one endless rush hour, vaulting fences and clearing gaps before anyone could tell him to stop. When the crystal broke, the city froze mid-step, and Parkster is the only one still moving. He is faster than anyone alive, almost impossible to pin down, and when he lets fly, bombs go every way at once and each one sets off the next. Few ever meet him.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c1917', y: '#f97316', d: '#9a3412', e: '#fef3c7' },
    stats: { maxHp: 10, moveMs: 90, attackCooldownMs: 140, attackDurationMs: 105, invulnS: 2, bulletSpeed: 18, passiveName: 'Free Runner', passiveDesc: 'A very fast runner with a lot of health and a 2-second recovery window. He carries no gun: Parkour Blitz leaps him from enemy to enemy. In Player Fights he also double-jumps, runs up walls and dashes.' },
  },
  {
    id: 'ovenhead',
    name: 'Ovenhead',
    description:
      "He was the baker of a little town at the edge of time, and one morning he leaned too close to his own oven and simply became it. Nobody minded: the bread has never been better. When the crystal broke, every oven in the world went cold except his. Ovenhead is slow to get going but very hard to put out, and anyone who touches him gets burned.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c1917', y: '#d6d3d1', d: '#78716c', e: '#f59e0b' },
    stats: { maxHp: 7, moveMs: 165, attackCooldownMs: 260, attackDurationMs: 180, invulnS: 1, bulletSpeed: 9, passiveName: 'Slow Roast', passiveDesc: 'Tough and toasty; takes a while to get going.' },
  },
  {
    id: 'gamer',
    name: 'Gamer',
    description:
      "He has finished every game in every timeline on the hardest setting, and he was halfway through a world-record run when the crystal shattered and the screen went dark. Gamer treats the broken timeline like one more level to beat: learn the patterns, find the shortcuts, and never, ever stop to read the tutorial.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#052e16', y: '#22c55e', d: '#15803d', e: '#f0fdf4' },
    stats: { maxHp: 6, moveMs: 125, attackCooldownMs: 160, attackDurationMs: 120, invulnS: 1.1, bulletSpeed: 16, passiveName: 'Speedrun', passiveDesc: 'Quick hands, a sharp eye for shortcuts, and combos that never drop.' },
  },
  {
    id: 'jbsoo',
    name: 'JBSoo',
    description:
      "He trained in a mountain dojo where every morning began with a thousand kicks before breakfast. When the crystal broke, his masters were frozen mid-lesson, and JBSoo came down the mountain to finish their teaching himself. He is calm, quick and balanced, and his flying kick sends a whole line of enemies sprawling.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0c1a3a', y: '#f8fafc', d: '#38bdf8', e: '#0c1a3a' },
    stats: { maxHp: 5, moveMs: 135, attackCooldownMs: 230, attackDurationMs: 160, invulnS: 0.9, bulletSpeed: 10, passiveName: 'Dojo Discipline', passiveDesc: 'Balanced and light on his feet.' },
  },
  {
    id: 'leboro',
    name: 'Leboro',
    description:
      "He was born in the heart of a volcano that has been erupting since the first second of time, and he has never once felt cold. When the crystal broke, the volcano went silent, and Leboro climbed out to find out who had dared to put out his home. He hits hard, burns long, and never backs down from a fight.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#450a0a', y: '#dc2626', d: '#7f1d1d', e: '#fde047' },
    stats: { maxHp: 6, moveMs: 140, attackCooldownMs: 210, attackDurationMs: 150, invulnS: 1, bulletSpeed: 12, passiveName: 'Molten Heart', passiveDesc: 'Hits hard and keeps the heat on.' },
  },
  {
    id: 'bunny',
    name: 'Bunny',
    description:
      "He lives in a meadow at the edge of every timeline, where the clover never stops growing and the carrots are always in season. Nobody knows where he came from, and he is not telling. Bunny is the fastest thing on four paws or two, and he only shows himself to travellers who are very, very lucky.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#4a044e', y: '#fbcfe8', d: '#f472b6', e: '#4a044e' },
    stats: { maxHp: 6, moveMs: 75, attackCooldownMs: 170, attackDurationMs: 125, invulnS: 2, bulletSpeed: 14, passiveName: 'Hop Skip', passiveDesc: 'The fastest feet in any timeline.' },
  },
  {
    id: 'nimbus',
    name: 'Nimbus',
    description:
      "She drifts above the timelines as a small grey cloud with a very large opinion about the weather. When the crystal broke, the skies cracked open with it, and Nimbus came down to stitch them shut. She is slow to anger and slower to move, but nothing ruins an enemy's day quite like a personal rain cloud.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1e293b', y: '#e2e8f0', d: '#93c5fd', e: '#1e3a8a' },
    stats: { maxHp: 4, moveMs: 165, attackCooldownMs: 280, attackDurationMs: 190, invulnS: 0.8, bulletSpeed: 9, passiveName: 'Silver Lining', passiveDesc: 'Drifts along gently: a little slow and easily blown about.' },
  },
  {
    id: 'glitch',
    name: 'Glitch',
    description:
      "He is a mistake in the code of time: a flicker that should have been patched out long ago. When the crystal shattered, Glitch slipped through the cracks and found he could walk through walls, skip frames and be in two places at once. He moves and shoots like the rules don't apply to him, because they mostly don't.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#2e1065', y: '#e879f9', d: '#22d3ee', e: '#f0abfc' },
    stats: { maxHp: 5, moveMs: 115, attackCooldownMs: 170, attackDurationMs: 130, invulnS: 1.1, bulletSpeed: 16, passiveName: 'Frame Skip', passiveDesc: 'Moves and shoots like the rules don’t apply.' },
  },
  {
    id: 'debug',
    name: 'Debug',
    description:
      "He is Glitch's brother, and like Glitch he is a child of the Mage, raised between the shelves of the Temporal Archive. Where his brother is the mistake in the code of time, Debug is the one who finds it, traces it and fixes it. When the crystal shattered he read the error logs of the whole world, and he walked out with a patch in one hand and a very long list of things to repair. He is steady, careful and hard to rattle.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#042f2e', y: '#2dd4bf', d: '#0f766e', e: '#fef08a' },
    stats: { maxHp: 10, moveMs: 95, attackCooldownMs: 135, attackDurationMs: 100, invulnS: 1.9, bulletSpeed: 17, passiveName: 'Stack Trace', passiveDesc: 'The best of every stat: tough, fast, quick to shoot, slow to be hurt. Spots hidden things and shrugs off trouble.' },
  },
  {
    id: 'gambler',
    name: 'Gambler',
    description:
      "She is Gamer's oldest friend, and the only person who has ever beaten him at a game he did not know she was playing. She bets on everything: the weather, the next jump, which of them reaches the first shard. When the crystal broke she bet Gamer she would find it before he did, and she has not stopped grinning since. Her dice are loaded, her luck is not, and every shot she fires is a gamble that sometimes pays off enormously.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c0a0a', y: '#e11d48', d: '#881337', e: '#fde68a' },
    stats: { maxHp: 4, moveMs: 145, attackCooldownMs: 210, attackDurationMs: 150, invulnS: 0.9, bulletSpeed: 12, passiveName: 'Lucky Streak', passiveDesc: 'Every shot is a gamble: sometimes it hits big.' },
  },
  {
    id: 'error',
    name: 'Error',
    description:
      "He is a child of the Mage and brother to Glitch, Debug, Hacker and Gameover. Where Glitch slips through the rules, Error breaks them loudly: the world stops, shows a red warning and waits for him to say what happens next. When the crystal shattered, every clock in the Temporal Archive flashed his name. He is blunt, fearless and impossible to ignore.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#2b0505', y: '#ef4444', d: '#991b1b', e: '#fef2f2' },
    stats: { maxHp: 6, moveMs: 135, attackCooldownMs: 200, attackDurationMs: 150, invulnS: 1.2, bulletSpeed: 13, passiveName: 'Fatal Exception', passiveDesc: 'Loud, tough and very hard to ignore.' },
  },
  {
    id: 'hacker',
    name: 'Hacker',
    description:
      "She is a child of the Mage and sister to Glitch, Debug, Error and Gameover. Her mother taught her to read the mathematics of time, and she taught herself to rewrite it. No door in any timeline stays locked to her for long. When the crystal shattered, she was already inside its code, looking for the way back. She is quiet, quick and always three steps ahead.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#020617', y: '#1f2937', d: '#052e16', e: '#4ade80' },
    stats: { maxHp: 4, moveMs: 120, attackCooldownMs: 175, attackDurationMs: 130, invulnS: 1, bulletSpeed: 16, passiveName: 'Root Access', passiveDesc: 'Quick feet and quicker fingers.' },
  },
  {
    id: 'gameover',
    name: 'Gameover',
    description:
      "She is a child of the Mage and sister to Glitch, Debug, Error and Hacker. She is the last screen anyone sees: when Gameover arrives, the fight is finished. She does not like how heavy that is, so she always offers one more try before she ends anything. When the crystal shattered, she refused to let time itself end that way. She is calm, patient and hits very hard.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#030712', y: '#4c1d95', d: '#1e1b4b', e: '#f87171' },
    stats: { maxHp: 8, moveMs: 160, attackCooldownMs: 240, attackDurationMs: 170, invulnS: 1.3, bulletSpeed: 12, passiveName: 'Final Screen', passiveDesc: 'Slow and sturdy. When she swings, it is over.' },
  },
  {
    id: 'techawave',
    name: 'Techawave',
    description:
      "He counts the year in Cyber Mondays. While the rest of the world sleeps off the weekend, Techawave is awake at midnight with forty tabs open, riding the biggest wave of data of the year. When the crystal shattered, it happened one second before the sale of the century, and every checkout in every timeline froze. He has taken that very personally. He is fast-talking, generous, and an expert at finding exactly what everyone else missed.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#042f3a', y: '#06b6d4', d: '#7c3aed', e: '#e0f2fe' },
    stats: { maxHp: 7, moveMs: 110, attackCooldownMs: 165, attackDurationMs: 120, invulnS: 1.3, bulletSpeed: 17, passiveName: 'Flash Sale', passiveDesc: 'Everything about him is on fast delivery.' },
  },
  {
    id: 'avcooon',
    name: 'Avcooon',
    description:
      "He was an ordinary raccoon rummaging behind the Temporal Archive until the night the crystal shattered and a splinter fell into the bin he was in. When he climbed out, he could see the fourth direction: the one that isn't left, up or forward. He can fold the forest, the sky and the space between them into a single point, and open it again. He is curious, greedy for snacks, fiercely loyal to the woods, and very nearly too powerful.",
    sprite: RACCOON_SPRITE,
    palette: { o: '#111827', g: '#9ca3af', k: '#1f2937', w: '#f1f5f9', e: '#a7f3d0', p: '#fb7185', y: '#22c55e', d: '#4b5563' },
    stats: { maxHp: 14, moveMs: 68, attackCooldownMs: 95, attackDurationMs: 80, invulnS: 3, bulletSpeed: 20, passiveName: 'Fourth Dimension', passiveDesc: 'Nearly twice anyone’s health, the quickest paws there are, and a three-second recovery window.' },
  },
  {
    id: 'pennywhistle',
    name: 'Pennywhistle',
    description:
      "She delivers the Archive’s messages and has never once walked when she could run. Her tin whistle was meant for calling the post cart. Since the crystal broke, one hard blow of it sends a ring of sound that knocks enemies off their feet.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#3b2f1e', y: '#fbbf24', d: '#b45309', e: '#fef3c7' },
    stats: { maxHp: 5, moveMs: 125, attackCooldownMs: 210, attackDurationMs: 120, invulnS: 1, bulletSpeed: 12, passiveName: 'Special Delivery', passiveDesc: 'Light on her feet.' },
  },
  {
    id: 'lanternjack',
    name: 'Lanternjack',
    description:
      "He looked after a lighthouse on a coast that no longer exists. He still carries its lamp, because ships from other timelines keep asking him the way. Open the shutters and three beams of light cut through the dark.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#1c1917', y: '#f59e0b', d: '#78350f', e: '#fffbeb' },
    stats: { maxHp: 6, moveMs: 145, attackCooldownMs: 220, attackDurationMs: 130, invulnS: 1.1, bulletSpeed: 12, passiveName: 'Keeper of the Light', passiveDesc: 'Sturdy and patient.' },
  },
  {
    id: 'magpie',
    name: 'Magpie',
    description:
      "She collects shiny things, and a broken time crystal is the shiniest thing there has ever been. She means to return the pieces. Probably. Her steel feathers always come back to her hand, usually with something in them.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#020617', y: '#1e3a8a', d: '#e2e8f0', e: '#67e8f9' },
    stats: { maxHp: 5, moveMs: 110, attackCooldownMs: 190, attackDurationMs: 110, invulnS: 1.1, bulletSpeed: 14, passiveName: 'Light Fingers', passiveDesc: 'Quick to take and quicker to leave.' },
  },
  {
    id: 'ironbloom',
    name: 'Ironbloom',
    description:
      "A gardener who was tending a greenhouse when the crystal broke, and watched a thousand years pass over it in an afternoon. Her flowers turned to iron, and they still grow when she asks: straight up through whatever is standing there.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#14251a', y: '#10b981', d: '#6b7280', e: '#fbcfe8' },
    stats: { maxHp: 8, moveMs: 135, attackCooldownMs: 200, attackDurationMs: 120, invulnS: 1.4, bulletSpeed: 12, passiveName: 'Deep Roots', passiveDesc: 'Very hard to move and hard to hurt.' },
  },
  {
    id: 'starforger',
    name: 'Starforger',
    description:
      "He makes stars, and has done since before there was a calendar to say when. The broken crystal has put some of his old ones back in the sky at the wrong time, so now he calls them down, one at a time, onto whoever deserves it.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#0b1026', y: '#6366f1', d: '#f59e0b', e: '#fef9c3' },
    stats: { maxHp: 7, moveMs: 125, attackCooldownMs: 180, attackDurationMs: 120, invulnS: 1.3, bulletSpeed: 14, passiveName: 'Old Light', passiveDesc: 'Strong, fast and well protected.' },
  },
  {
    id: 'cipher',
    name: 'Cipher',
    description:
      "Nobody knows their real name, which they consider their finest piece of work. Cipher speaks in codes, leaves answers where questions have not been asked yet, and sends out a message that finds every enemy it was meant for.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#052e2b', y: '#0f766e', d: '#111827', e: '#5eead4' },
    stats: { maxHp: 7, moveMs: 105, attackCooldownMs: 155, attackDurationMs: 110, invulnS: 1.5, bulletSpeed: 16, passiveName: 'Encrypted', passiveDesc: 'Hard to read and harder to catch.' },
  },
  {
    id: 'unknown',
    name: 'Unknown',
    description:
      "The father of the Arcane family: the Mage’s husband, and father to Glitch, Debug, Error, Hacker and Gameover. He vanished the day the crystal broke. Some said he was lost in another timeline, others that he had died. Then one day he walked back through the door, stronger than anyone remembered, with one promotional Secret card to give away.",
    sprite: PLAYER_SPRITE,
    palette: { o: '#000000', y: '#312e81', d: '#0f0a1f', e: '#f5f3ff' },
    stats: { maxHp: 13, moveMs: 78, attackCooldownMs: 105, attackDurationMs: 85, invulnS: 2.7, bulletSpeed: 19, passiveName: 'Return From Nowhere', passiveDesc: 'Enormous health, great speed and a long recovery window.' },
  },
  // The World Tour heroes (see worldTour.ts).
  ...WORLD_HEROES.map((w) => ({ id: w.id, name: w.name, description: w.description, sprite: PLAYER_SPRITE, palette: w.palette, stats: w.stats })),
];

// Same stat budget for everyone in a tier; see balanceStats. Parkster's numbers are fixed by design
// (30% faster than the baseline, a 2.1s recovery window) and skip the scaling.
// Debug's numbers are fixed too: he is the strongest Secret hero by design.
const FIXED_STATS = new Set(['parkster', 'debug', 'nimbus', 'avcooon', 'unknown']); // (Nimbus's are fixed below her tier's budget)
export const CHARACTERS: CharacterDef[] = RAW_CHARACTERS.map((c) => (FIXED_STATS.has(c.id) ? c : { ...c, stats: balanceStats(c.stats, rarityOf(c.id)) }));

// Human look (story mode). Each character gets a unique 16×16 sprite assembled from layers:
// a body build, a face, hair and gear. Presentation follows the pronouns in their description.
// Palette keys: o outline, y/d clothing (from the character), s skin, h/k hair, e eyes,
// a accent, m metal, v shadow, w white, l lips, r red.
const HUMAN_SIZE = 16;
type Layer = Record<number, string>;

function compose(layers: Layer[]): PixelGrid {
  const rows: string[][] = Array.from({ length: HUMAN_SIZE }, () => Array(HUMAN_SIZE).fill('.'));
  for (const layer of layers) {
    for (const [y, row] of Object.entries(layer)) {
      for (let x = 0; x < HUMAN_SIZE; x++) {
        const ch = row[x];
        if (ch && ch !== '.') rows[Number(y)][x] = ch;
      }
    }
  }
  return rows.map((r) => r.join(''));
}

const HEAD: Layer = {
  2: '.....oooooo.....',
  3: '....osssssso....',
  4: '....osesseso....',
  5: '....osssssso....',
  6: '.....osssso.....',
  7: '......osso......',
};

// Builds
const BROAD: Layer = {
  8: '..oyyyyyyyyyyo..',
  9: '.oyyoyyyyyyoyyo.',
  10: '.oyyoyyyyyyoyyo.',
  11: '.oyyoddddddoyyo.',
  12: '.ossoyyyyyyosso.',
  13: '....oddooddo....',
  14: '....oddooddo....',
  15: '...oooo..oooo...',
};
const BULKY: Layer = {
  8: '.ommmyyyyyymmmo.',
  9: '.ommoyyyyyyommo.',
  10: 'oyyyoyyyyyyoyyyo',
  11: 'oyyyoddddddoyyyo',
  12: 'osssoyyyyyyossso',
  13: '...odddoodddo...',
  14: '...odddoodddo...',
  15: '..ooooo..ooooo..',
};
const SLIM: Layer = {
  8: '...oyyyyyyyyo...',
  9: '..oyoyyyyyyoyo..',
  10: '..oyoyyyyyyoyo..',
  11: '..oyooyyyyooyo..',
  12: '..osoddddddoso..',
  13: '....oddooddo....',
  14: '....oddooddo....',
  15: '...oooo..oooo...',
};
const DRESS: Layer = {
  8: '...oyyyyyyyyo...',
  9: '..oyoyyyyyyoyo..',
  10: '..oyoyyyyyyoyo..',
  11: '..oyooyyyyooyo..',
  12: '..osoyyyyyyoso..',
  13: '...oyyyyyyyyo...',
  14: '..oddddddddddo..',
  15: '.....oo..oo.....',
};
const NEUTRAL: Layer = {
  8: '...oyyyyyyyyo...',
  9: '..oyoyyyyyyoyo..',
  10: '..oyoyyyyyyoyo..',
  11: '..oyoddddddoyo..',
  12: '..osoyyyyyyoso..',
  13: '....oddooddo....',
  14: '....oddooddo....',
  15: '...oooo..oooo...',
};
const ROBE: Layer = {
  8: '...oyyyyyyyyo...',
  9: '..oyyoyddyoyyo..',
  10: '..oyyoyddyoyyo..',
  11: '..ossoyddyosso..',
  12: '...oyyyddyyyo...',
  13: '...oyyyddyyyo...',
  14: '..oyyyyddyyyyo..',
  15: '..oooooooooooo..',
};
const FLOAT: Layer = {
  8: '...oyyyyyyyyo...',
  9: '..oyoyyyyyyoyo..',
  10: '..oyoyyyyyyoyo..',
  11: '..osoyyyyyyoso..',
  12: '...oyyyyyyyyo...',
  13: '....oyyyyyyo....',
  14: '.....oyo.oyo....',
  15: '......o...o.....',
};

// Face details
const LIPS: Layer = { 5: '.......ll.......' };
const BEARD: Layer = { 5: '.....k....k.....', 6: '.....khhhhk.....', 7: '......khhk......' };
const BARE_ARMS: Layer = { 9: '..ss........ss..', 10: '..ss........ss..', 11: '..ss........ss..' };
const MARKS: Layer = { 5: '......a..a......' };

// Hair
const SHORT: Layer = { 1: '.....kkkkkk.....', 2: '....khhhhhhk....', 3: '....khhhhssk....' };
const SPIKY: Layer = { 0: '....k..kk..k....', 1: '...khkkhhkkhk...', 2: '...khhhhhhhhk...', 3: '....khhhhhhk....' };
const LONG: Layer = {
  1: '.....kkkkkk.....',
  2: '....khhhhhhk....',
  3: '...khhhsshhhk...',
  4: '...kh......hk...',
  5: '...kh......hk...',
  6: '...kh......hk...',
  7: '...khh....hhk...',
  8: '...khh....hhk...',
  9: '....kh....hk....',
};
const PONYTAIL: Layer = {
  1: '.....kkkkkk.....',
  2: '....khhhhhhkk...',
  3: '....khhhhhhkhk..',
  4: '...........khk..',
  5: '............hk..',
  6: '............hk..',
  7: '............k...',
};
const BUN: Layer = { 0: '......kkkk......', 1: '.....khhhhk.....', 2: '....khhhhhhk....', 3: '....khhsshhk....', 4: '....k......k....' };
const BOB: Layer = {
  1: '.....kkkkkk.....',
  2: '....khhhhhhk....',
  3: '...khhhhhhhhk...',
  4: '...kh......hk...',
  5: '...kh......hk...',
  6: '...khh....hhk...',
  7: '....kk....kk....',
};
const PIGTAILS: Layer = {
  1: '.....kkkkkk.....',
  2: '....khhhhhhk....',
  3: '....khhhhhhk....',
  4: '..kh........hk..',
  5: '.khh........hhk.',
  6: '.khh........hhk.',
  7: '..k..........k..',
};
const MEDIUM: Layer = {
  1: '.....kkkkkk.....',
  2: '....khhhhhhk....',
  3: '...khhhhhssk....',
  4: '...kh......k....',
  5: '...kh...........',
  6: '....k...........',
};
const MESSY: Layer = {
  0: '......k..k......',
  1: '....kkhkkhkk....',
  2: '...khhhhhhhhk...',
  3: '...khhhshhhhk...',
  4: '...kh......hk...',
  5: '....k......k....',
};

// Gear
const WIZARD_HAT: Layer = { 0: '.......oyo......', 1: '......oyyyo.....', 2: '.....oaaaaao....', 3: '..oyyyyyyyyyyo..' };
const PLUMED_HELM: Layer = {
  0: '......aaaa......',
  1: '.....oooooo.....',
  2: '....ommmmmmo....',
  3: '...ommmmmmmmo...',
  4: '...omoooooomo...',
  5: '...ommmmmmmmo...',
  6: '....ommmmmmo....',
  7: '.....oooooo.....',
};
const GREAT_HELM: Layer = {
  1: '.....oooooo.....',
  2: '....ommmmmmo....',
  3: '...ommmmmmmmo...',
  4: '...omoooooomo...',
  5: '...ommmoommmo...',
  6: '...ommmmmmmmo...',
  7: '....oooooooo....',
};
const OPEN_HELM: Layer = {
  1: '.....oooooo.....',
  2: '....ommmmmmo....',
  3: '...ommmmmmmmo...',
  4: '...om..mm..mo...',
  5: '...om......mo...',
  6: '....o......o....',
};
const HORNED_HELM: Layer = { 0: '.oa..........ao.', 1: '.oa..oooooo..ao.', 2: '..oaommmmmmoao..', 3: '...ommmmmmmmo...' };
const WINGED_HELM: Layer = { 0: '.w............w.', 1: '.ww..oooooo..ww.', 2: '..wwommmmmmoww..', 3: '....ommmmmmo....' };
const FEATHER_CAP: Layer = { 0: '..........a.....', 1: '.....oyyyyoa....', 2: '....oyyyyyyo....', 3: '...odddddddddo..' };
const TOP_HAT: Layer = { 0: '.....oooooo.....', 1: '.....oddddo.....', 2: '.....oaaaao.....', 3: '...oddddddddo...' };
const CROWN: Layer = { 0: '....a.a..a.a....', 1: '....aaaaaaaa....' };
const SMALL_HORNS: Layer = { 0: '...a........a...', 1: '....a......a....' };
const BLINDFOLD: Layer = { 4: '....aaaaaaaa....', 5: '...a............', 6: '..a.............' };
const EYE_GOGGLES: Layer = { 4: '....oaaooaao....' };
const MONOCLE: Layer = { 4: '........oao.....' };
// A whole oven where the head should be: metal box, glowing window.
const OVEN_HEAD: Layer = {
  1: '....mmmmmmmm....',
  2: '...mmooooooomm..',
  3: '...moaaaaaaaom..',
  4: '...moaarraaaom..',
  5: '...moaaaaaaaom..',
  6: '...mmooooooomm..',
  7: '....mm....mm....',
};
const BUNNY_EARS: Layer = { 0: '....owo..owo....', 1: '....oao..oao....' };
const HEADSET: Layer = { 1: '....oaaaaaao....', 3: '...aa......aa...', 4: '...aa......aa...', 5: '....a...........' };
const CLOUD: Layer = { 0: '...wwww.wwww....', 1: '..wwwwwwwwwwww..' };
const MUSTACHE: Layer = { 5: '......kkkk......' };
const STORM_CROWN: Layer = { 0: '..a..a....a..a..', 1: '...aa.aaaa.aa...' };
const SPECTACLES: Layer = { 4: '....owewwewo....' };
const QUILL_FEATHER: Layer = { 0: '...........aa...', 1: '..........aa....', 2: '.........a......' };
const EYEPATCH: Layer = { 4: '.....vvv........' };
const THIRD_EYE: Layer = { 3: '.......aa.......' };
const ANTENNAE: Layer = { 0: '....a......a....', 1: '.....a....a.....' };
const GLOW_FACE: Layer = { 4: '.....wawwaw.....', 5: '.....wwwwww.....', 6: '......wwww......' };
const TRICORN: Layer = { 1: '....oddddddo....', 2: '.ooddddddddddoo.', 3: '...oaaaaaaaao...' };
const SKULL_FACE: Layer = { 3: '.....wwwwww.....', 4: '.....wawwaw.....', 5: '.....wwvvww.....', 6: '......wwww......' };
const SUN_CROWN: Layer = { 0: '.a..a.a..a.a..a.', 1: '..a.aaaaaaaa.a..' };
const AURORA_TIARA: Layer = { 0: '....a.w..w.a....', 1: '....awaaaawa....' };
const HALO: Layer = { 0: '.....aaaaaa.....' };
const BIRD: Layer = { 6: '.aa.............', 7: 'aaaa............', 8: '.aa.............' };
const HARD_HAT: Layer = { 1: '.....aaaaaa.....', 2: '....aaaaaaaa....', 3: '...aaaaaaaaaa...' };
const LUTE: Layer = { 9: '............dd..', 10: '...........dad..', 11: '..........dad...', 12: '.........dd.....' };
const TOPKNOT: Layer = { 0: '.......kk.......', 1: '.....kkkkkk.....', 2: '....khhhhhhk....', 3: '....khhsshhk....' };
const CREST_HELM: Layer = { 0: '.....aaaaaa.....', 1: '....oaaaaaao....', 2: '....ommmmmmo....', 3: '....ommmmmmo....' };
const STRINGS: Layer = { 8: '.a............a.', 9: '.a............a.', 10: '.a............a.', 11: '.a............a.' };
const ROBOT_FACE: Layer = { 2: '.....oooooo.....', 3: '....ommmmmmo....', 4: '....omammamo....', 5: '....ommmmmmo....', 6: '.....ommmmo.....', 7: '......ommo......' };
const WINGS: Layer = { 8: 'w..............w', 9: 'ww............ww', 10: 'www..........www', 11: '.ww..........ww.' };
const BLANK_FACE: Layer = { 4: '.....ssssss.....' };
const LEAF_CROWN: Layer = { 0: '....a.a..a.a....', 1: '.....aaaaaa.....' };
const APRON: Layer = { 9: '......dddd......', 10: '.....dddddd.....', 11: '.....dadadd.....', 12: '.....dddddd.....' };
const HOOD: Layer = {
  0: '......oooo......',
  1: '.....oddddo.....',
  2: '....oddddddo....',
  3: '...oddddddddo...',
  4: '...od......do...',
  5: '...od......do...',
  6: '...odd....ddo...',
  7: '...oddd..dddo...',
  8: '..oddddddddddo..',
};
const SHADOW_FACE: Layer = { 4: '.....vavvav.....', 5: '.....vvvvvv.....', 6: '......vvvv......' };
const FACE_WRAP: Layer = { 5: '.....aaaaaa.....', 6: '......aaaa......' };
const HALF_MASK: Layer = { 3: '.....www........', 4: '.....wew........', 5: '.....www........', 6: '......w.........' };
const SCARF: Layer = { 7: '....oaaaaaao....', 8: '...oaaaaaaaao...', 9: '.........oao....', 10: '.........oao....' };
const JESTER_HAT: Layer = { 0: '.a............a.', 1: '.oyo........odo.', 2: '..oyyo....oddo..', 3: '...oyyyyddddo...' };
const DOMINO: Layer = { 4: '.....vwvvwv.....' };
const GOGGLES: Layer = { 3: '...oaaommoaao...' };
const BANDANA: Layer = { 3: '...oaaaaaaaao...', 4: '..aa............', 5: '..a.............' };
const CIRCLET: Layer = { 3: '....mmmaammm....' };
const BRIM_HAT: Layer = { 0: '.....oooooo.....', 1: '....oddddddo....', 2: '....oaaaaaao....', 3: 'oddddddddddddddo' };
const FLAME_TIPS: Layer = { 0: '....a.a..a.a....' };
const VISOR: Layer = { 4: '....aaaaaaaa....' };
const CROSS: Layer = { 9: '.......rr.......', 10: '......rrrr......', 11: '.......rr.......' };

interface HumanLook {
  layers: Layer[];
  s: string; // skin
  h: string; // hair
  a: string; // accent
}

const HUMAN_LOOKS: Record<string, HumanLook> = {
  // they
  wanderer: { layers: [NEUTRAL, HEAD, MESSY, SCARF], s: '#e0ac69', h: '#4a2c17', a: '#dc2626' },
  phantom: { layers: [NEUTRAL, HEAD, MEDIUM, HALF_MASK], s: '#e2e8f0', h: '#0e7490', a: '#f0f9ff' },
  trickster: { layers: [NEUTRAL, HEAD, JESTER_HAT, DOMINO], s: '#f1c27d', h: '#7e22ce', a: '#facc15' },
  shade: { layers: [ROBE, HEAD, HOOD, SHADOW_FACE], s: '#a8a29e', h: '#030712', a: '#a5f3fc' },
  specter: { layers: [FLOAT, HEAD, MEDIUM], s: '#f5f3ff', h: '#a78bfa', a: '#ede9fe' },
  ghost: { layers: [NEUTRAL, HEAD, HOOD, FACE_WRAP], s: '#f8fafc', h: '#bae6fd', a: '#0369a1' },
  titan: { layers: [BULKY, HEAD, HORNED_HELM], s: '#5c3a21', h: '#7c2d12', a: '#fed7aa' },
  // she
  mage: { layers: [DRESS, HEAD, LIPS, LONG, WIZARD_HAT], s: '#f1c27d', h: '#e5e7eb', a: '#fde047' },
  scout: { layers: [SLIM, HEAD, LIPS, PIGTAILS, BANDANA], s: '#ffdbac', h: '#b45309', a: '#facc15' },
  sage: { layers: [ROBE, HEAD, LIPS, BUN], s: '#8d5524', h: '#f8fafc', a: '#fef3c7' },
  chronomancer: { layers: [SLIM, HEAD, LIPS, BOB, GOGGLES], s: '#e0ac69', h: '#134e4a', a: '#5eead4' },
  drifter: { layers: [SLIM, HEAD, LIPS, BOB, BRIM_HAT], s: '#d4a373', h: '#78350f', a: '#fbbf24' },
  viper: { layers: [SLIM, HEAD, LIPS, MARKS, PONYTAIL], s: '#ffdbac', h: '#166534', a: '#a3e635' },
  ember: { layers: [SLIM, HEAD, LIPS, LONG, FLAME_TIPS], s: '#e0ac69', h: '#ea580c', a: '#fde047' },
  rift: { layers: [DRESS, HEAD, LIPS, LONG, CIRCLET], s: '#f1c27d', h: '#312e81', a: '#22d3ee' },
  // he
  knight: { layers: [BROAD, HEAD, PLUMED_HELM], s: '#c68642', h: '#1f2937', a: '#38bdf8' },
  berserker: { layers: [BROAD, BARE_ARMS, HEAD, BEARD, SPIKY], s: '#d4a373', h: '#991b1b', a: '#fde047' },
  warden: { layers: [BULKY, HEAD, BEARD, OPEN_HELM], s: '#5c3a21', h: '#111827', a: '#bfdbfe' },
  templar: { layers: [BROAD, CROSS, HEAD, BEARD, SHORT], s: '#c68642', h: '#fbbf24', a: '#fafaf9' },
  ironclad: { layers: [BULKY, HEAD, GREAT_HELM], s: '#8d5524', h: '#374151', a: '#6b7280' },
  null: { layers: [BROAD, HEAD, SHORT, VISOR], s: '#d6d3d1', h: '#0f172a', a: '#ef4444' },
  // new characters
  oracle: { layers: [ROBE, HEAD, LIPS, LONG, BLINDFOLD], s: '#8d5524', h: '#1e1b4b', a: '#f0abfc' },
  ranger: { layers: [BROAD, HEAD, BEARD, FEATHER_CAP], s: '#e0ac69', h: '#713f12', a: '#ef4444' },
  tinker: { layers: [NEUTRAL, APRON, HEAD, MESSY, EYE_GOGGLES], s: '#c68642', h: '#57534e', a: '#fbbf24' },
  valkyrie: { layers: [SLIM, HEAD, LIPS, LONG, WINGED_HELM], s: '#ffdbac', h: '#fcd34d', a: '#fde68a' },
  grimsby: { layers: [BULKY, HEAD, BEARD, MESSY], s: '#c68642', h: '#3f3f46', a: '#fde047' },
  corsair: { layers: [SLIM, HEAD, LIPS, LONG, TRICORN], s: '#c68642', h: '#7f1d1d', a: '#f8fafc' },
  revenant: { layers: [NEUTRAL, HEAD, HOOD, SKULL_FACE], s: '#a8a29e', h: '#022c22', a: '#34d399' },
  solaris: { layers: [BROAD, HEAD, BEARD, SHORT, SUN_CROWN], s: '#8d5524', h: '#fbbf24', a: '#fde047' },
  aurora: { layers: [DRESS, HEAD, LIPS, LONG, AURORA_TIARA], s: '#ffdbac', h: '#f0fdfa', a: '#a78bfa' },
  paradox: { layers: [NEUTRAL, HEAD, MEDIUM, HALF_MASK, HALO], s: '#d6d3d1', h: '#f8fafc', a: '#f43f5e' },
  falconer: { layers: [SLIM, HEAD, LIPS, PONYTAIL, FEATHER_CAP, BIRD], s: '#e0ac69', h: '#422006', a: '#d6d3d1' },
  prospector: { layers: [BROAD, HEAD, BEARD, HARD_HAT], s: '#d4a373', h: '#78716c', a: '#facc15' },
  bard: { layers: [NEUTRAL, HEAD, MEDIUM, LUTE], s: '#f1c27d', h: '#be185d', a: '#fde047' },
  alchemist: { layers: [ROBE, HEAD, LIPS, BOB, EYE_GOGGLES], s: '#8d5524', h: '#1c1917', a: '#6ee7b7' },
  ronin: { layers: [BROAD, HEAD, TOPKNOT], s: '#f1c27d', h: '#0c0a09', a: '#e2e8f0' },
  gladiator: { layers: [SLIM, BARE_ARMS, HEAD, LIPS, CREST_HELM], s: '#c68642', h: '#451a03', a: '#ef4444' },
  puppeteer: { layers: [NEUTRAL, HEAD, MESSY, DOMINO, STRINGS], s: '#e2e8f0', h: '#312e81', a: '#e0e7ff' },
  dragoon: { layers: [SLIM, HEAD, LIPS, LONG, HORNED_HELM], s: '#ffdbac', h: '#b91c1c', a: '#fdba74' },
  tidecaller: { layers: [BROAD, HEAD, BEARD, LONG, LEAF_CROWN], s: '#5c3a21', h: '#67e8f9', a: '#22d3ee' },
  automaton: { layers: [BULKY, HEAD, ROBOT_FACE], s: '#a1a1aa', h: '#3f3f46', a: '#fbbf24' },
  celestia: { layers: [DRESS, HEAD, LIPS, LONG, HALO], s: '#5c3a21', h: '#e0e7ff', a: '#fde047' },
  archon: { layers: [BULKY, WINGS, HEAD, BEARD, SHORT, HALO], s: '#e0ac69', h: '#f8fafc', a: '#fbbf24' },
  genesis: { layers: [FLOAT, HEAD, LIPS, LONG, LEAF_CROWN], s: '#c68642', h: '#166534', a: '#86efac' },
  oblivion: { layers: [BROAD, HEAD, SHADOW_FACE, CROWN], s: '#27272a', h: '#000000', a: '#f43f5e' },
  cinder: { layers: [SLIM, HEAD, LIPS, SPIKY, FLAME_TIPS], s: '#f1c27d', h: '#dc2626', a: '#fde047' },
  glacius: { layers: [BULKY, HEAD, BEARD, CREST_HELM], s: '#e0f2fe', h: '#e0f2fe', a: '#38bdf8' },
  tempest: { layers: [NEUTRAL, HEAD, MESSY, GOGGLES], s: '#c68642', h: '#fde047', a: '#38bdf8' },
  terra: { layers: [SLIM, HEAD, LIPS, BUN, LEAF_CROWN], s: '#8d5524', h: '#422006', a: '#a3e635' },
  briar: { layers: [NEUTRAL, HEAD, LONG, LEAF_CROWN], s: '#d4a373', h: '#15803d', a: '#f472b6' },
  wraith: { layers: [BROAD, HEAD, SKULL_FACE, CROWN], s: '#cbd5e1', h: '#020617', a: '#a78bfa' },
  seraphine: { layers: [DRESS, WINGS, HEAD, LIPS, BOB, HALO], s: '#ffdbac', h: '#fde68a', a: '#fde047' },
  weaver: { layers: [ROBE, HEAD, MESSY, THIRD_EYE, STRINGS], s: '#e0ac69', h: '#a21caf', a: '#f0abfc' },
  vector: { layers: [BROAD, APRON, HEAD, SPIKY, EYE_GOGGLES], s: '#c68642', h: '#0f172a', a: '#38bdf8' },
  parkster: { layers: [BROAD, HEAD, SPIKY, BANDANA], s: '#8d5524', h: '#1c1917', a: '#f97316' },
  ovenhead: { layers: [BULKY, APRON, HEAD, OVEN_HEAD], s: '#e0ac69', h: '#78716c', a: '#f59e0b' },
  gamer: { layers: [BROAD, HEAD, MESSY, HEADSET], s: '#f1c27d', h: '#1e3a8a', a: '#22c55e' },
  jbsoo: { layers: [BROAD, BARE_ARMS, HEAD, SHORT, BANDANA], s: '#f1c27d', h: '#0c0a09', a: '#38bdf8' },
  leboro: { layers: [BROAD, BARE_ARMS, HEAD, BEARD, SPIKY, FLAME_TIPS], s: '#c68642', h: '#7f1d1d', a: '#fde047' },
  bunny: { layers: [BROAD, HEAD, MESSY, BUNNY_EARS], s: '#ffdbac', h: '#f8fafc', a: '#f9a8d4' },
  nimbus: { layers: [FLOAT, HEAD, LIPS, LONG, CLOUD], s: '#e2e8f0', h: '#94a3b8', a: '#f8fafc' },
  glitch: { layers: [BROAD, HEAD, SPIKY, VISOR], s: '#d6d3d1', h: '#a21caf', a: '#22d3ee' },
  debug: { layers: [BROAD, HEAD, SHORT, SPECTACLES], s: '#d6d3d1', h: '#0f766e', a: '#2dd4bf' },
  error: { layers: [BROAD, HEAD, SHORT, VISOR], s: '#d6d3d1', h: '#b91c1c', a: '#fecaca' },
  hacker: { layers: [SLIM, HEAD, LIPS, HOOD, SPECTACLES], s: '#d6d3d1', h: '#111827', a: '#4ade80' },
  gameover: { layers: [DRESS, HEAD, LIPS, HOOD], s: '#a8a29e', h: '#1e1b4b', a: '#f87171' },
  // World Tour
  meilin: { layers: [SLIM, HEAD, LIPS, BUN], s: '#f1c27d', h: '#111827', a: '#fbbf24' },
  longwei: { layers: [BROAD, HEAD, SHORT], s: '#f1c27d', h: '#111827', a: '#facc15' },
  luz: { layers: [SLIM, HEAD, LIPS, PONYTAIL, BANDANA], s: '#c68642', h: '#1c1917', a: '#fde047' },
  ace: { layers: [BROAD, HEAD, SHORT, TOP_HAT], s: '#8d5524', h: '#111827', a: '#fbbf24' },
  haru: { layers: [DRESS, HEAD, LIPS, BOB], s: '#ffdbac', h: '#1c1917', a: '#fbbf24' },
  matilda: { layers: [SLIM, HEAD, LIPS, PONYTAIL, EYE_GOGGLES], s: '#e0ac69', h: '#b45309', a: '#38bdf8' },
  tunde: { layers: [BROAD, HEAD, SHORT, SCARF], s: '#5c3a21', h: '#111827', a: '#fde047' },
  misha: { layers: [BROAD, HEAD, SHORT, SPECTACLES], s: '#ffdbac', h: '#a16207', a: '#38bdf8' },
  rosa: { layers: [SLIM, HEAD, LIPS, MEDIUM, EYE_GOGGLES], s: '#c68642', h: '#292524', a: '#fef08a' },
  greta: { layers: [DRESS, HEAD, LIPS, PIGTAILS, SPECTACLES], s: '#ffdbac', h: '#d97706', a: '#fef3c7' },
  faris: { layers: [ROBE, HEAD, BEARD, HOOD], s: '#c68642', h: '#1c1917', a: '#166534' },
  giulia: { layers: [DRESS, HEAD, LIPS, LONG], s: '#e0ac69', h: '#451a03', a: '#67e8f9' },
  arthur: { layers: [BROAD, HEAD, SHORT, MONOCLE, MUSTACHE], s: '#ffdbac', h: '#78350f', a: '#fcd34d' },
  camille: { layers: [SLIM, HEAD, LIPS, PONYTAIL], s: '#f1c27d', h: '#7c2d12', a: '#ef4444' },
  mateo: { layers: [BROAD, HEAD, MEDIUM, SCARF], s: '#e0ac69', h: '#111827', a: '#dc2626' },
  yasmin: { layers: [DRESS, HEAD, LIPS, HOOD], s: '#c68642', h: '#115e59', a: '#fef3c7' },
  amira: { layers: [SLIM, HEAD, LIPS, MEDIUM, BANDANA], s: '#c68642', h: '#1c1917', a: '#1d4ed8' },
  techawave: { layers: [BROAD, HEAD, SPIKY, HEADSET], s: '#c68642', h: '#0891b2', a: '#f0abfc' },
  pennywhistle: { layers: [SLIM, HEAD, LIPS, PIGTAILS, FEATHER_CAP], s: '#f1c27d', h: '#92400e', a: '#ef4444' },
  lanternjack: { layers: [BULKY, HEAD, SHORT, MUSTACHE, TRICORN], s: '#e0ac69', h: '#57534e', a: '#fbbf24' },
  magpie: { layers: [SLIM, HEAD, LIPS, PONYTAIL, EYE_GOGGLES], s: '#c68642', h: '#0f172a', a: '#67e8f9' },
  ironbloom: { layers: [BROAD, HEAD, LIPS, BUN, AURORA_TIARA], s: '#8d5524', h: '#111827', a: '#f472b6' },
  starforger: { layers: [ROBE, HEAD, LONG, BEARD, SUN_CROWN], s: '#c68642', h: '#e2e8f0', a: '#fde047' },
  cipher: { layers: [NEUTRAL, HEAD, MEDIUM, BLINDFOLD], s: '#f1c27d', h: '#134e4a', a: '#5eead4' },
  unknown: { layers: [ROBE, HEAD, GLOW_FACE, STORM_CROWN], s: '#1e1b4b', h: '#020617', a: '#c4b5fd' },
  gambler: { layers: [SLIM, HEAD, LIPS, BOB, TOP_HAT], s: '#f1c27d', h: '#111827', a: '#facc15' },
};

const DEFAULT_HUMAN: HumanLook = HUMAN_LOOKS.wanderer;

function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

const humanSpriteCache = new Map<string, PixelGrid>();

export type Appearance = 'original' | 'human';
export interface Look {
  sprite: PixelGrid;
  palette: Palette;
}

interface Clothes {
  o: string;
  y: string;
  d: string;
}

function humanLook(cacheKey: string, look: HumanLook, clothes: Clothes, eyes = '#0b1330'): Look {
  let sprite = humanSpriteCache.get(cacheKey);
  if (!sprite) {
    sprite = compose(look.layers);
    humanSpriteCache.set(cacheKey, sprite);
  }
  return {
    sprite,
    palette: {
      o: clothes.o,
      y: clothes.y,
      d: clothes.d,
      e: eyes,
      s: look.s,
      h: look.h,
      k: darken(look.h, 0.35),
      a: look.a,
      m: '#cbd5e1',
      v: '#0b1330',
      w: '#f8fafc',
      l: '#be185d',
      r: '#dc2626',
    },
  };
}

export function getCharacterLook(char: CharacterDef, appearance: Appearance): Look {
  // A raccoon stays a raccoon in both looks.
  if (appearance === 'original' || char.id === 'avcooon') return { sprite: char.sprite, palette: char.palette };
  const { o, y, d } = char.palette;
  return humanLook(char.id, HUMAN_LOOKS[char.id] ?? DEFAULT_HUMAN, { o, y, d });
}

// Body, hair and gear parts, for building other characters (the Cup of Unity's players) in the same style.
export const LOOK_PARTS = {
  HEAD, BROAD, BULKY, SLIM, DRESS, NEUTRAL, ROBE, LIPS, BEARD, MUSTACHE, SHORT, SPIKY, LONG, PONYTAIL, BUN, BOB, PIGTAILS, MEDIUM, MESSY,
  SCARF, BANDANA, HOOD, TOP_HAT, CROWN, FEATHER_CAP, WIZARD_HAT, OPEN_HELM, HORNED_HELM, WINGED_HELM, SPECTACLES, EYE_GOGGLES, MONOCLE, HEADSET, EYEPATCH, TRICORN,
};
export type LookPart = keyof typeof LOOK_PARTS;
export function composeHumanLook(key: string, parts: LookPart[], tones: { s: string; h: string; a: string }, clothes: { o: string; y: string; d: string }): Look {
  return humanLook(key, { layers: parts.map((p) => LOOK_PARTS[p]), ...tones }, clothes);
}

// Enemies: in human form the pink minions are women and the boss is a man.
const ENEMY_HUMAN: HumanLook = { layers: [DRESS, HEAD, LIPS, BOB, SMALL_HORNS], s: '#fde2e4', h: '#fbcfe8', a: '#831843' };
const ENEMY_FROZEN_HUMAN: HumanLook = { ...ENEMY_HUMAN, s: '#e0f2fe', h: '#eff6ff', a: '#1e3a5f' };
const BOSS_HUMAN: HumanLook = { layers: [BULKY, HEAD, BEARD, SHORT, CROWN], s: '#d6d3d1', h: '#1f2937', a: '#fde047' };

export type EnemyKind = 'enemy' | 'frozen' | 'boss';

export function getEnemyLook(kind: EnemyKind, appearance: Appearance): Look {
  if (appearance === 'original') {
    if (kind === 'boss') return { sprite: BOSS_SPRITE, palette: BOSS_PALETTE };
    return { sprite: ENEMY_SPRITE, palette: kind === 'frozen' ? ENEMY_FROZEN_PALETTE : ENEMY_PALETTE };
  }
  if (kind === 'boss') return humanLook('boss', BOSS_HUMAN, { o: '#450a0a', y: '#dc2626', d: '#7f1d1d' }, '#fde047');
  if (kind === 'frozen') return humanLook('enemyFrozen', ENEMY_FROZEN_HUMAN, { o: '#1e3a5f', y: '#93c5fd', d: '#3b82f6' });
  return humanLook('enemy', ENEMY_HUMAN, { o: '#831843', y: '#f472b6', d: '#be185d' });
}

// Story actors: the guide, the Guardian (boss) and each hero's nemesis.
// One nemesis per hero. Bad characters (nemeses + the Guardian) are 27 women, 27 men and 9 they.
export type VillainId =
  // women
  | 'lag' | 'rime' | 'zero' | 'vex' | 'sorrow' | 'ashen' | 'morrigan' | 'quill' | 'cassia' | 'ledger' | 'maren' | 'selene' | 'sable' | 'breach' | 'moth' | 'grave' | 'eclipse' | 'vein' | 'kuro' | 'strings' | 'maris' | 'seraph' | 'aurelia' | 'thaw' | 'blight' | 'lumen' | 'knot'
  // men
  | 'bollard' | 'grudge' | 'snare' | 'kestrel' | 'tick' | 'brand' | 'halden' | 'voss' | 'rustbelly' | 'vance' | 'thorne' | 'mallus' | 'ringmaster' | 'rocco' | 'gale' | 'frostjaw' | 'harrow' | 'ichor' | 'crassus' | 'kael' | 'krell' | 'omega' | 'smog' | 'bram' | 'dusk' | 'rook'
  // they
  | 'crumb' | 'drought' | 'hollow' | 'mirror' | 'lantern' | 'unmaker' | 'silence' | 'voidmaw' | 'static';
export type ActorId = 'oren' | 'guardian' | VillainId;

interface ActorDef {
  clothes: Clothes;
  human: HumanLook;
  original: Look;
}

const enemyPalette = (o: string, p: string, l: string, e = '#0b1330'): Palette => ({ o, p, l, e });

// clothes [outline, main, shade], human layers, skin, hair, accent, original-look [outline, body, light]
function villain(clothes: [string, string, string], layers: Layer[], s: string, h: string, a: string, orig: [string, string, string], eyes?: string): ActorDef {
  return {
    clothes: { o: clothes[0], y: clothes[1], d: clothes[2] },
    human: { layers, s, h, a },
    original: { sprite: ENEMY_SPRITE, palette: enemyPalette(orig[0], orig[1], orig[2], eyes) },
  };
}

const ACTORS: Record<Exclude<ActorId, 'guardian' | 'mirror'>, ActorDef> = {
  oren: {
    clothes: { o: '#0c1a3a', y: '#2563eb', d: '#1e3a8a' },
    human: { layers: [ROBE, HEAD, BEARD, SHORT], s: '#e0ac69', h: '#e5e7eb', a: '#67e8f9' },
    original: { sprite: PLAYER_SPRITE, palette: { o: '#0c1a3a', y: '#60a5fa', d: '#2563eb', e: '#f8fafc' } },
  },
  // women
  vex: villain(['#052e16', '#15803d', '#14532d'], [DRESS, HEAD, LIPS, LONG, WIZARD_HAT], '#d6d3d1', '#0f172a', '#a3e635', ['#052e16', '#22c55e', '#bbf7d0']),
  sorrow: villain(['#1e0b2e', '#4c1d95', '#2e1065'], [ROBE, HEAD, LIPS, BUN], '#e2e8f0', '#a1a1aa', '#c4b5fd', ['#2e1065', '#7c3aed', '#ddd6fe']),
  ashen: villain(['#0c0a09', '#57534e', '#292524'], [DRESS, HEAD, LIPS, LONG, CROWN], '#d6d3d1', '#e7e5e4', '#f97316', ['#1c1917', '#78716c', '#f97316']),
  morrigan: villain(['#020617', '#1e3a8a', '#172554'], [DRESS, HEAD, LIPS, LONG, STORM_CROWN], '#c68642', '#0f172a', '#facc15', ['#172554', '#3b82f6', '#fde047']),
  quill: villain(['#0c0a09', '#f5f5f4', '#1c1917'], [ROBE, HEAD, LIPS, BUN, SPECTACLES, QUILL_FEATHER], '#ffdbac', '#78350f', '#1d4ed8', ['#1c1917', '#e7e5e4', '#1d4ed8']),
  cassia: villain(['#3b0764', '#c026d3', '#701a75'], [ROBE, HEAD, LIPS, LONG, THIRD_EYE], '#e0ac69', '#fde047', '#22d3ee', ['#4a044e', '#d946ef', '#fde047']),
  ledger: villain(['#052e16', '#166534', '#0f172a'], [SLIM, HEAD, LIPS, BOB, SPECTACLES], '#f1c27d', '#292524', '#fbbf24', ['#052e16', '#16a34a', '#fde68a']),
  maren: villain(['#1c0505', '#991b1b', '#450a0a'], [ROBE, HEAD, LIPS, HOOD], '#ffdbac', '#1c1917', '#fecaca', ['#450a0a', '#b91c1c', '#fde68a']),
  selene: villain(['#0f172a', '#cbd5e1', '#64748b'], [DRESS, HEAD, LIPS, PONYTAIL, CIRCLET], '#8d5524', '#f8fafc', '#a5f3fc', ['#1e293b', '#cbd5e1', '#a5f3fc']),
  sable: villain(['#020617', '#0f766e', '#111827'], [SLIM, HEAD, LIPS, PONYTAIL, VISOR], '#c68642', '#111827', '#2dd4bf', ['#042f2e', '#0f766e', '#5eead4']),
  breach: villain(['#0c0a09', '#3f3f46', '#18181b'], [SLIM, HEAD, LIPS, BOB, DOMINO], '#ffdbac', '#7c3aed', '#a78bfa', ['#18181b', '#52525b', '#c4b5fd']),
  moth: villain(['#1c1917', '#78716c', '#44403c'], [DRESS, HEAD, LIPS, LONG, ANTENNAE], '#e2e8f0', '#d6d3d1', '#fde68a', ['#292524', '#a8a29e', '#fde68a']),
  grave: villain(['#022c22', '#1f2937', '#064e3b'], [DRESS, HEAD, LIPS, PIGTAILS], '#d6d3d1', '#111827', '#6ee7b7', ['#022c22', '#374151', '#6ee7b7']),
  eclipse: villain(['#020617', '#312e81', '#0f0a1e'], [DRESS, HEAD, LIPS, LONG, SUN_CROWN], '#5c3a21', '#0f0a1e', '#1e1b4b', ['#0f0a1e', '#4338ca', '#c7d2fe']),
  vein: villain(['#1c1917', '#57534e', '#292524'], [SLIM, HEAD, LIPS, BOB, HARD_HAT], '#d4a373', '#7f1d1d', '#a8a29e', ['#1c1917', '#78716c', '#fde047']),
  kuro: villain(['#000000', '#18181b', '#7f1d1d'], [DRESS, HEAD, LIPS, TOPKNOT], '#f5f5f4', '#000000', '#dc2626', ['#000000', '#3f3f46', '#fecaca']),
  strings: villain(['#2e1065', '#a21caf', '#4a044e'], [DRESS, HEAD, LIPS, BUN, STRINGS], '#fef3c7', '#fda4af', '#f5d0fe', ['#4a044e', '#c026d3', '#f5d0fe']),
  maris: villain(['#042f2e', '#0f766e', '#134e4a'], [DRESS, HEAD, LIPS, LONG, SCARF], '#99f6e4', '#134e4a', '#5eead4', ['#042f2e', '#14b8a6', '#99f6e4']),
  seraph: villain(['#3f3f46', '#f4f4f5', '#a1a1aa'], [ROBE, WINGS, HEAD, LIPS, LONG, HALO], '#ffdbac', '#fde047', '#facc15', ['#52525b', '#f4f4f5', '#fde047']),
  aurelia: villain(['#451a03', '#fef3c7', '#d97706'], [DRESS, HEAD, LIPS, BUN, HALO], '#8d5524', '#422006', '#fbbf24', ['#78350f', '#fde68a', '#fffbeb']),
  thaw: villain(['#7c2d12', '#f97316', '#9a3412'], [DRESS, HEAD, LIPS, LONG, CIRCLET], '#ffdbac', '#7dd3fc', '#f97316', ['#7c2d12', '#f97316', '#bae6fd']),
  blight: villain(['#1a2e05', '#65a30d', '#3f6212'], [ROBE, HEAD, LIPS, LONG, SMALL_HORNS], '#d9f99d', '#3f6212', '#a855f7', ['#1a2e05', '#4d7c0f', '#d8b4fe']),
  lumen: villain(['#78716c', '#fafaf9', '#d6d3d1'], [ROBE, HEAD, LIPS, HOOD, HALO], '#ffdbac', '#78716c', '#fde047', ['#57534e', '#fafaf9', '#fde047']),
  knot: villain(['#450a0a', '#b91c1c', '#0c0a09'], [SLIM, HEAD, LIPS, PIGTAILS, DOMINO], '#f1c27d', '#7f1d1d', '#fecaca', ['#450a0a', '#dc2626', '#0c0a09']),
  lag: villain(['#1e1b4b', '#6366f1', '#312e81'], [SLIM, HEAD, LIPS, BOB, GOGGLES], '#e0ac69', '#1e1b4b', '#a5b4fc', ['#1e1b4b', '#818cf8', '#e0e7ff']),
  rime: villain(['#082f49', '#e0f2fe', '#0ea5e9'], [DRESS, HEAD, LIPS, LONG, CROWN], '#f0f9ff', '#bae6fd', '#38bdf8', ['#0c4a6e', '#bae6fd', '#f0f9ff']),
  zero: villain(['#0f172a', '#f8fafc', '#475569'], [DRESS, HEAD, LIPS, BUN, VISOR], '#ffdbac', '#0f172a', '#22d3ee', ['#0f172a', '#e2e8f0', '#22d3ee'], '#22d3ee'),
  // men
  harrow: villain(['#1c0a0a', '#7f1d1d', '#292524'], [BROAD, HEAD, BEARD, FEATHER_CAP], '#ffdbac', '#44403c', '#fde047', ['#450a0a', '#991b1b', '#fde047']),
  ichor: villain(['#052e16', '#3f6212', '#1a2e05'], [ROBE, HEAD, MUSTACHE, MESSY, EYE_GOGGLES], '#d9f99d', '#1a2e05', '#a3e635', ['#1a2e05', '#84cc16', '#ecfccb']),
  crassus: villain(['#450a0a', '#f8fafc', '#a21caf'], [BULKY, HEAD, SHORT, LEAF_CROWN], '#e0ac69', '#1c1917', '#facc15', ['#581c87', '#e9d5ff', '#facc15']),
  kael: villain(['#1c0500', '#7c2d12', '#431407'], [BULKY, HEAD, BEARD, HORNED_HELM], '#c68642', '#7f1d1d', '#fb923c', ['#431407', '#c2410c', '#fb923c']),
  krell: villain(['#1c1917', '#a16207', '#57534e'], [BROAD, APRON, HEAD, MUSTACHE, HARD_HAT], '#f1c27d', '#292524', '#fbbf24', ['#422006', '#ca8a04', '#fef08a']),
  omega: villain(['#000000', '#1e293b', '#0f172a'], [BULKY, HEAD, SHORT, VISOR], '#94a3b8', '#000000', '#38bdf8', ['#0f172a', '#334155', '#38bdf8'], '#38bdf8'),
  smog: villain(['#1c1917', '#44403c', '#292524'], [BULKY, HEAD, MUSTACHE, SHORT, GOGGLES], '#a8a29e', '#1c1917', '#84cc16', ['#1c1917', '#57534e', '#a3e635']),
  bram: villain(['#422006', '#a16207', '#78350f'], [BULKY, HEAD, BEARD, HARD_HAT], '#c68642', '#78350f', '#facc15', ['#422006', '#a16207', '#fde68a']),
  dusk: villain(['#1e1b4b', '#4c1d95', '#0f0a1e'], [BROAD, HEAD, BEARD, CROWN], '#8d5524', '#312e81', '#c4b5fd', ['#1e1b4b', '#6d28d9', '#c4b5fd']),
  rook: villain(['#0f172a', '#64748b', '#334155'], [BROAD, HEAD, OPEN_HELM, VISOR], '#94a3b8', '#0f172a', '#ef4444', ['#0f172a', '#64748b', '#ef4444'], '#ef4444'),
  gale: villain(['#0c1a3a', '#1e3a8a', '#fbbf24'], [BROAD, HEAD, BEARD, TRICORN], '#ffdbac', '#e5e7eb', '#fbbf24', ['#172554', '#1d4ed8', '#fde68a']),
  frostjaw: villain(['#082f49', '#bae6fd', '#0369a1'], [BULKY, HEAD, BEARD, SPIKY], '#e0f2fe', '#f8fafc', '#7dd3fc', ['#0c4a6e', '#7dd3fc', '#f0f9ff']),
  kestrel: villain(['#1c0a0a', '#7f1d1d', '#450a0a'], [BROAD, HEAD, BEARD, OPEN_HELM], '#e0ac69', '#57534e', '#fca5a5', ['#450a0a', '#b91c1c', '#fecaca']),
  tick: villain(['#1c1917', '#b45309', '#78350f'], [BROAD, HEAD, MUSTACHE, MONOCLE, TOP_HAT], '#ffdbac', '#44403c', '#fbbf24', ['#451a03', '#d97706', '#fde68a']),
  brand: villain(['#1c0a00', '#78350f', '#451a03'], [BROAD, HEAD, MUSTACHE, EYEPATCH, BRIM_HAT], '#8d5524', '#292524', '#dc2626', ['#451a03', '#92400e', '#fca5a5']),
  halden: villain(['#042f2e', '#115e59', '#134e4a'], [ROBE, HEAD, BEARD, MONOCLE], '#f1c27d', '#e5e7eb', '#5eead4', ['#042f2e', '#14b8a6', '#ccfbf1']),
  voss: villain(['#1e293b', '#f1f5f9', '#94a3b8'], [BROAD, APRON, HEAD, MUSTACHE, SHORT, EYE_GOGGLES], '#ffdbac', '#78716c', '#4ade80', ['#334155', '#e2e8f0', '#4ade80']),
  rustbelly: villain(['#1c0a00', '#c2410c', '#7c2d12'], [BULKY, HEAD, BEARD, BANDANA, EYEPATCH], '#d4a373', '#7c2d12', '#78716c', ['#431407', '#ea580c', '#fdba74']),
  vance: villain(['#1c0505', '#dc2626', '#f8fafc'], [BROAD, HEAD, SPIKY, GOGGLES], '#e0ac69', '#facc15', '#38bdf8', ['#450a0a', '#ef4444', '#f8fafc']),
  thorne: villain(['#052e16', '#3f6212', '#1a2e05'], [BROAD, HEAD, BEARD, HOOD], '#c68642', '#422006', '#a3e635', ['#1a2e05', '#4d7c0f', '#d9f99d']),
  mallus: villain(['#1a2e05', '#4d7c0f', '#365314'], [BULKY, HEAD, MUSTACHE, SHORT], '#8d5524', '#d6d3d1', '#fde047', ['#1a2e05', '#65a30d', '#fde047']),
  ringmaster: villain(['#450a0a', '#dc2626', '#fde047'], [BROAD, HEAD, MUSTACHE, TOP_HAT], '#f1c27d', '#1c1917', '#fde047', ['#7f1d1d', '#f87171', '#fde047']),
  bollard: villain(['#0c0a09', '#facc15', '#1c1917'], [BULKY, HEAD, MUSTACHE, OPEN_HELM], '#e0ac69', '#44403c', '#facc15', ['#1c1917', '#eab308', '#fef08a']),
  grudge: villain(['#1c0a0a', '#f8fafc', '#7f1d1d'], [BROAD, BARE_ARMS, HEAD, BEARD, TOPKNOT], '#d4a373', '#0c0a09', '#dc2626', ['#450a0a', '#e5e7eb', '#dc2626']),
  snare: villain(['#1a2e05', '#78350f', '#3f6212'], [BROAD, HEAD, BEARD, BRIM_HAT], '#c68642', '#422006', '#a16207', ['#1a2e05', '#854d0e', '#fde68a']),
  rocco: villain(['#0c0a09', '#7c3aed', '#3b0764'], [BULKY, HEAD, MUSTACHE, SHORT, SCARF], '#5c3a21', '#0c0a09', '#facc15', ['#2e1065', '#8b5cf6', '#facc15']),
  // they
  hollow: villain(['#020617', '#1f2937', '#111827'], [FLOAT, HEAD, HOOD, SHADOW_FACE], '#64748b', '#020617', '#ef4444', ['#020617', '#334155', '#94a3b8'], '#ef4444'),
  silence: villain(['#000000', '#e5e7eb', '#9ca3af'], [FLOAT, HEAD, HOOD, BLANK_FACE], '#f3f4f6', '#000000', '#f3f4f6', ['#374151', '#e5e7eb', '#ffffff'], '#e5e7eb'),
  voidmaw: villain(['#000000', '#1e1b4b', '#020617'], [FLOAT, HEAD, SHADOW_FACE, SMALL_HORNS], '#1e1b4b', '#000000', '#a855f7', ['#020617', '#312e81', '#a855f7'], '#a855f7'),
  crumb: villain(['#0f172a', '#e2e8f0', '#64748b'], [NEUTRAL, HEAD, SPECTACLES, BRIM_HAT], '#f1c27d', '#475569', '#ef4444', ['#1e293b', '#cbd5e1', '#ef4444']),
  drought: villain(['#431407', '#fdba74', '#c2410c'], [FLOAT, HEAD, MESSY, BLANK_FACE], '#fed7aa', '#9a3412', '#f97316', ['#431407', '#fb923c', '#ffedd5'], '#f97316'),
  static: villain(['#18181b', '#a1a1aa', '#3f3f46'], [FLOAT, HEAD, BLANK_FACE, ANTENNAE], '#e4e4e7', '#18181b', '#facc15', ['#27272a', '#a1a1aa', '#facc15'], '#facc15'),
  unmaker: villain(['#000000', '#18181b', '#450a0a'], [FLOAT, HEAD, MESSY, VISOR], '#71717a', '#09090b', '#ef4444', ['#000000', '#27272a', '#ef4444'], '#ef4444'),
  lantern: villain(['#422006', '#fde68a', '#f59e0b'], [FLOAT, HEAD, HOOD, GLOW_FACE], '#fef3c7', '#fde68a', '#fb923c', ['#78350f', '#fde68a', '#fffbeb'], '#fb923c'),
};

// `hero` is needed for the Mirror, which is a dark copy of whoever it is haunting.
export function getActorLook(id: ActorId, appearance: Appearance, hero: CharacterDef): Look {
  if (id === 'guardian') return getEnemyLook('boss', appearance);
  if (id === 'mirror') {
    const base = getCharacterLook(hero, appearance);
    const palette: Palette = {};
    for (const [key, color] of Object.entries(base.palette)) palette[key] = darken(color, 0.6);
    palette.e = '#ef4444';
    return { sprite: base.sprite, palette };
  }
  const actor = ACTORS[id];
  return appearance === 'original' ? actor.original : humanLook(`actor:${id}`, actor.human, actor.clothes);
}
