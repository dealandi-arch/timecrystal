import type { WeaponDef } from './weapons';
import type { Element } from './skills';
import type { PerkKind } from './perks';
import type { PathStyle } from './paths';

// The World Tour: a 15-day event. Each country has its own level and its own hero. Clearing a country's level
// earns one of that hero's cards; collect enough cards to keep the hero. Only data lives here (this file imports
// nothing at runtime), and the heroes are added to the rest of the game from it.

export const WORLD_TOUR_START = Date.parse('2026-11-28T00:00:00+11:00');
export const WORLD_TOUR_DAYS = 15;
export const WORLD_TOUR_END = WORLD_TOUR_START + WORLD_TOUR_DAYS * 86400000;
export const WORLD_TOUR_CARDS_NEEDED = 5;
export const WORLD_TOUR_CARDS_PER_DAY = 2; // per country
export const WORLD_TOUR_LEVEL_BASE = 2000; // level ids 2001, 2002, ...

export const worldTourOpen = (now = Date.now()) => now >= WORLD_TOUR_START && now < WORLD_TOUR_END;
export const worldTourOver = (now = Date.now()) => now >= WORLD_TOUR_END;
// Which day of the event it is (0 on the first day); the daily card limit resets when it changes.
export const worldTourDay = (now = Date.now()) => Math.floor((now - WORLD_TOUR_START) / 86400000);

export interface WorldHero {
  id: string;
  country: string;
  flag: string;
  name: string;
  levelName: string;
  story: string; // shown before the level
  style: PathStyle;
  floor: string; // level colours
  wall: string;
  description: string;
  palette: { o: string; y: string; d: string; e: string };
  stats: { maxHp: number; moveMs: number; attackCooldownMs: number; attackDurationMs: number; invulnS: number; bulletSpeed: number; passiveName: string; passiveDesc: string };
  element: Element;
  perks: PerkKind[];
  weapon: Omit<WeaponDef, 'id'>;
}

const stats = (maxHp: number, moveMs: number, attackCooldownMs: number, passiveName: string, passiveDesc: string) => ({
  maxHp, moveMs, attackCooldownMs, attackDurationMs: Math.round(attackCooldownMs * 0.75), invulnS: 1, bulletSpeed: 12, passiveName, passiveDesc,
});

export const WORLD_HEROES: WorldHero[] = [
  {
    id: 'meilin', country: 'Taiwan', flag: '🇹🇼', name: 'Mei-Lin', levelName: 'Lantern Night', style: 'rooms', floor: '#3b1020', wall: '#d97706',
    story: 'The night market is glowing, and hundreds of sky lanterns are waiting to rise. One of them is carrying a crystal shard.',
    description: 'She makes sky lanterns beside a night market in Taiwan, and every one carries a wish. When the crystal shattered, she wrote one wish of her own and followed the lantern that took it. She is warm, quick-witted and never loses her way in a crowd.',
    palette: { o: '#3b0a0a', y: '#f97316', d: '#b91c1c', e: '#fde68a' }, stats: stats(5, 130, 190, 'Wishlight', 'Light on her feet, with a steady aim.'),
    element: 'light', perks: ['shardSense', 'dodge', 'regen'],
    weapon: { name: 'Sky Lanterns', desc: 'Three glowing lanterns that drift toward enemies and burst softly.', kind: 'shot', color: '#fb923c', cooldownMs: 650, damage: 1, count: 3, spreadDeg: 30, speed: 8, range: 12, homing: 3, size: 6 },
  },
  {
    id: 'longwei', country: 'China', flag: '🇨🇳', name: 'Long Wei', levelName: 'The Great Wall Walk', style: 'serpentine', floor: '#2a1a12', wall: '#b91c1c',
    story: 'The wall winds over the mountains further than anyone can see. Somewhere along it, the shard is riding the wind.',
    description: 'He builds and flies dragon kites that are longer than a house. When the crystal shattered, he sent his greatest kite up to look for the pieces and ran after it along the mountain wall. He is patient, sharp-eyed and reads the wind like a book.',
    palette: { o: '#450a0a', y: '#dc2626', d: '#7f1d1d', e: '#facc15' }, stats: stats(5, 130, 200, 'Wind Reader', 'Moves with the wind.'),
    element: 'storm', perks: ['momentum', 'knockback', 'crystalSense'],
    weapon: { name: 'Dragon Kite', desc: 'A kite that sweeps out, cuts through every enemy and comes back.', kind: 'shot', color: '#ef4444', cooldownMs: 650, damage: 1.2, speed: 11, range: 7, returns: true, pierce: Infinity, size: 7 },
  },
  {
    id: 'luz', country: 'Philippines', flag: '🇵🇭', name: 'Luz', levelName: 'Island Hopping', style: 'islands', floor: '#0e4a5c', wall: '#facc15',
    story: 'Seven thousand islands, and the shard is hopping between them. Follow the star lanterns.',
    description: 'She paints jeepneys in every colour there is and folds star-shaped parol lanterns for her whole street. When the crystal shattered, she hung her brightest star on the front of her ride and set off. She is cheerful, generous and impossible to discourage.',
    palette: { o: '#1e1b4b', y: '#2563eb', d: '#dc2626', e: '#fde047' }, stats: stats(5, 125, 195, 'Bayanihan', 'Keeps going, and keeps others going.'),
    element: 'light', perks: ['regen', 'killHaste', 'magnet'],
    weapon: { name: 'Parol Burst', desc: 'A shining star bursts around her, reaching 3 tiles in every direction.', kind: 'pulse', color: '#fde047', cooldownMs: 1100, damage: 1, radius: 3 },
  },
  {
    id: 'ace', country: 'USA', flag: '🇺🇸', name: 'Ace', levelName: 'Jazz Quarter', style: 'rooms', floor: '#1c1633', wall: '#7c3aed',
    story: 'Music spills from every doorway in the old quarter. One note is out of tune: that is the shard.',
    description: 'He plays the trumpet in a New Orleans street band and has never played a song the same way twice. When the crystal shattered, time lost its rhythm, and Ace went looking for the beat. He is easygoing, inventive and very loud when it counts.',
    palette: { o: '#0f172a', y: '#1d4ed8', d: '#1e3a8a', e: '#fbbf24' }, stats: stats(5, 135, 190, 'Improviser', 'Never does the same thing twice.'),
    element: 'storm', perks: ['echoShot', 'stunTouch', 'overcharge'],
    weapon: { name: 'Blue Note', desc: 'A ring of sound rolls out and leaves enemies stunned.', kind: 'pulse', color: '#60a5fa', cooldownMs: 1100, damage: 1, radius: 3, freezeMs: 700 },
  },
  {
    id: 'haru', country: 'Japan', flag: '🇯🇵', name: 'Haru', levelName: 'Temple Gardens', style: 'organic', floor: '#1f3326', wall: '#be185d',
    story: 'Cherry petals drift across the temple gardens. The shard lies cracked somewhere among the paths, waiting to be mended.',
    description: 'She practises kintsugi, mending broken pottery with gold so the cracks become the most beautiful part. When the crystal shattered, she knew exactly what had to be done. She is calm, precise and believes nothing broken is ever finished.',
    palette: { o: '#2e1065', y: '#f9a8d4', d: '#9d174d', e: '#fbbf24' }, stats: stats(5, 130, 210, 'Golden Seams', 'Comes back stronger from every crack.'),
    element: 'arcane', perks: ['revive', 'regen', 'crit'],
    weapon: { name: 'Golden Seam', desc: 'A line of liquid gold flashes straight ahead through every enemy.', kind: 'beam', color: '#fbbf24', cooldownMs: 900, damage: 1.6, beams: 1 },
  },
  {
    id: 'matilda', country: 'Australia', flag: '🇦🇺', name: 'Matilda', levelName: 'Great Barrier Reef', style: 'islands', floor: '#0c4a6e', wall: '#f472b6',
    story: 'The reef is brighter than any city. Something among the coral is glowing a colour that should not exist.',
    description: 'She is a reef ranger who spends more hours underwater than on land. When the crystal shattered, a shard sank into her reef, and nobody was going to leave it there. She is fearless, practical and on first-name terms with a sea turtle.',
    palette: { o: '#082f49', y: '#0ea5e9', d: '#0369a1', e: '#fde68a' }, stats: stats(6, 130, 210, 'Reef Ranger', 'Tough and at home in any current.'),
    element: 'nature', perks: ['slowAura', 'thorns', 'shardSense'],
    weapon: { name: 'Tide Boomerang', desc: 'A carved boomerang that flies out, hits everything in its way and returns.', kind: 'shot', color: '#38bdf8', cooldownMs: 600, damage: 1.1, speed: 12, range: 6, returns: true, pierce: Infinity, size: 6 },
  },
  {
    id: 'tunde', country: 'Nigeria', flag: '🇳🇬', name: 'Tunde', levelName: 'Lagos Beat', style: 'organic', floor: '#3a2a10', wall: '#16a34a',
    story: 'The whole city moves to one rhythm tonight, and the shard is dancing to it. Keep up.',
    description: 'He plays the talking drum, which can rise and fall like a voice. When the crystal shattered, his drum was the only thing in the city still keeping time. He is joyful, bold and can get anyone on their feet.',
    palette: { o: '#052e16', y: '#16a34a', d: '#14532d', e: '#fde047' }, stats: stats(6, 130, 200, 'Talking Drum', 'Every beat hits home.'),
    element: 'earth', perks: ['frenzy', 'knockback', 'killHaste'],
    weapon: { name: 'Drum Quake', desc: 'One great beat shakes the ground in a cross, 3 tiles out, and pushes enemies back.', kind: 'nova', shape: 'cross', color: '#4ade80', cooldownMs: 1100, damage: 1.5, radius: 3, knockback: 1 },
  },
  {
    id: 'misha', country: 'Russia', flag: '🇷🇺', name: 'Misha', levelName: 'Winter Chessboard', style: 'rooms', floor: '#17324a', wall: '#e2e8f0',
    story: 'Snow covers a square as big as a chessboard. The shard moves like a knight, and you will need to think two moves ahead.',
    description: 'He is a chess player who practises in the park in the middle of winter. When the crystal shattered, he saw the pieces scatter and began working out where each would be next. He is quiet, thoughtful and very hard to surprise.',
    palette: { o: '#0f172a', y: '#e2e8f0', d: '#64748b', e: '#38bdf8' }, stats: stats(6, 145, 220, 'Two Moves Ahead', 'Slow to hurry, hard to catch out.'),
    element: 'frost', perks: ['frostOnHurt', 'crit', 'timeSlow'],
    weapon: { name: 'Frozen Gambit', desc: 'An icy bolt that bounces off walls three times and freezes what it hits.', kind: 'shot', color: '#bae6fd', cooldownMs: 550, damage: 1.1, speed: 13, range: 20, bounce: 3, freezeMs: 900, size: 5 },
  },
  {
    id: 'rosa', country: 'Panama', flag: '🇵🇦', name: 'Rosa', levelName: 'The Canal Locks', style: 'serpentine', floor: '#133a34', wall: '#64748b',
    story: 'Between two oceans, the great locks open one gate at a time. The shard is drifting through them.',
    description: 'She is an engineer on the canal that joins two oceans, and she knows every gate by its sound. When the crystal shattered, the water stopped mid-flow, and she set out to get it moving. She is steady, clever and always has the right tool.',
    palette: { o: '#042f2e', y: '#0d9488', d: '#115e59', e: '#fef08a' }, stats: stats(6, 140, 210, 'Lock Keeper', 'Holds the gate when it matters.'),
    element: 'tech', perks: ['shield', 'magnet', 'headstart'],
    weapon: { name: 'Floodgate', desc: 'Opens a surge of water that erupts in a line 6 tiles long.', kind: 'eruption', color: '#2dd4bf', cooldownMs: 950, damage: 1.5, range: 6 },
  },
  {
    id: 'greta', country: 'Germany', flag: '🇩🇪', name: 'Greta', levelName: 'Black Forest Clockworks', style: 'maze', floor: '#172416', wall: '#7c4a1e',
    story: 'Deep in the forest, a hundred cuckoo clocks all stopped at once. Their paths twist like gears.',
    description: 'She carves cuckoo clocks in a workshop at the edge of the Black Forest. When the crystal shattered, every clock she had made stopped at the same second, and she took that personally. She is exact, inventive and keeps spare springs in every pocket.',
    palette: { o: '#1c1917', y: '#a16207', d: '#713f12', e: '#fef3c7' }, stats: stats(6, 140, 210, 'Fine Mechanism', 'Everything works exactly as planned.'),
    element: 'tech', perks: ['overcharge', 'killShield', 'crystalSense'],
    weapon: { name: 'Cog Launcher', desc: 'Two brass cogs that bounce off walls twice.', kind: 'shot', color: '#d97706', cooldownMs: 480, damage: 0.9, count: 2, spreadDeg: 14, speed: 12, range: 16, bounce: 2, size: 6 },
  },
  {
    id: 'faris', country: 'Saudi Arabia', flag: '🇸🇦', name: 'Faris', levelName: 'Desert Stars', style: 'islands', floor: '#4a3418', wall: '#92400e',
    story: 'The desert night is so clear that every star has a shadow. One new star is not a star at all.',
    description: 'He is a desert navigator who can find his way by the stars alone, a skill handed down in his family. When the crystal shattered, a new light appeared in the sky, and he knew it did not belong there. He is courteous, wise and never lost.',
    palette: { o: '#1e1b4b', y: '#f8fafc', d: '#166534', e: '#fde68a' }, stats: stats(6, 135, 215, 'Star Navigator', 'Always knows where to go.'),
    element: 'light', perks: ['crystalSense', 'secretSight', 'crit'],
    weapon: { name: 'North Star', desc: 'A beam of starlight that fans into three.', kind: 'beam', color: '#fef9c3', cooldownMs: 1000, damage: 1, beams: 3 },
  },
  {
    id: 'giulia', country: 'Italy', flag: '🇮🇹', name: 'Giulia', levelName: 'Venice Canals', style: 'maze', floor: '#12344a', wall: '#c2410c',
    story: 'Narrow alleys and quiet canals fold into one another. The shard is somewhere in the reflections.',
    description: 'She blows glass in a Venetian workshop, shaping molten colour with her breath. When the crystal shattered, she recognised the sound of breaking glass and went to see who had been so careless. She is passionate, graceful and a perfectionist.',
    palette: { o: '#431407', y: '#ea580c', d: '#9a3412', e: '#a5f3fc' }, stats: stats(5, 135, 200, 'Molten Glass', 'Shapes the fight as she likes.'),
    element: 'fire', perks: ['deathBurst', 'frenzy', 'dodge'],
    weapon: { name: 'Glass Shards', desc: 'A fan of five bright shards at short range.', kind: 'shot', color: '#67e8f9', cooldownMs: 550, damage: 0.7, count: 5, spreadDeg: 46, speed: 11, range: 6, size: 4 },
  },
  {
    id: 'arthur', country: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', name: 'Arthur', levelName: 'Greenwich Meridian', style: 'rooms', floor: '#1f2937', wall: '#1d4ed8',
    story: 'This is the line the world sets its clocks by, and today it has gone crooked. Straighten it out.',
    description: 'He winds the great clocks at Greenwich, where the world’s time is counted from. When the crystal shattered, every one of them disagreed, which had never happened before. He is polite, punctual and extremely determined.',
    palette: { o: '#0f172a', y: '#334155', d: '#1e293b', e: '#fcd34d' }, stats: stats(6, 140, 210, 'Right On Time', 'Never early, never late.'),
    element: 'arcane', perks: ['timeSlow', 'shield', 'giantSlayer'],
    weapon: { name: 'Meridian Line', desc: 'An instant beam that freezes every enemy along it.', kind: 'beam', color: '#fcd34d', cooldownMs: 1000, damage: 1.1, beams: 1, freezeMs: 1200 },
  },
  {
    id: 'camille', country: 'France', flag: '🇫🇷', name: 'Camille', levelName: 'Paris Rooftops', style: 'organic', floor: '#26263a', wall: '#94a3b8',
    story: 'Zinc rooftops stretch to the tower. The shard leaps from chimney to chimney.',
    description: 'She is a fencing champion who trains on the rooftops when the halls are closed. When the crystal shattered, she saluted it, because she respects a worthy challenge. She is elegant, fast and always one step into your guard.',
    palette: { o: '#172554', y: '#f1f5f9', d: '#2563eb', e: '#ef4444' }, stats: stats(4, 115, 180, 'En Garde', 'Very quick on her feet.'),
    element: 'storm', perks: ['dodge', 'crit', 'momentum'],
    weapon: { name: 'Lunge', desc: 'A lightning-fast thrust that reaches two tiles ahead.', kind: 'melee', pattern: 'lunge', color: '#e2e8f0', cooldownMs: 330, damage: 1.5 },
  },
  {
    id: 'mateo', country: 'Spain', flag: '🇪🇸', name: 'Mateo', levelName: 'Flamenco Square', style: 'organic', floor: '#3d1a10', wall: '#eab308',
    story: 'The square is warm with evening light and the sound of clapping. The shard keeps the rhythm.',
    description: 'He plays flamenco guitar in a sunlit square in Seville. When the crystal shattered, the music stopped halfway through a song, and he intends to finish it. He is expressive, proud and plays with his whole heart.',
    palette: { o: '#1c0a0a', y: '#b91c1c', d: '#111827', e: '#fbbf24' }, stats: stats(5, 130, 195, 'Duende', 'Fights with fire in his heart.'),
    element: 'fire', perks: ['frenzy', 'lastStand', 'vampire'],
    weapon: { name: 'Rasgueado', desc: 'A whirlwind of sound and sparks that hits every tile around him.', kind: 'melee', pattern: 'spin', color: '#f59e0b', cooldownMs: 550, damage: 1.4 },
  },
  {
    id: 'yasmin', country: 'Morocco', flag: '🇲🇦', name: 'Yasmin', levelName: 'Medina Mosaics', style: 'maze', floor: '#40200f', wall: '#0d9488',
    story: 'The old medina is a maze of blue doors and bright tiles. One tile is missing, and it is made of crystal.',
    description: 'She cuts zellige tiles by hand and fits thousands of tiny pieces into perfect patterns. When the crystal shattered, she saw it as the hardest mosaic anyone had ever been given. She is creative, patient and misses no detail.',
    palette: { o: '#042f2e', y: '#14b8a6', d: '#b45309', e: '#fef3c7' }, stats: stats(5, 130, 200, 'Every Piece', 'Finds where everything fits.'),
    element: 'earth', perks: ['secretSight', 'magnet', 'thorns'],
    weapon: { name: 'Zellige Trap', desc: 'Lays a tile that bursts in bright pieces when an enemy steps near.', kind: 'mine', color: '#2dd4bf', cooldownMs: 700, damage: 1.7, radius: 1 },
  },
  {
    id: 'amira', country: 'Egypt', flag: '🇪🇬', name: 'Amira', levelName: 'Beneath the Pyramids', style: 'maze', floor: '#4a3a16', wall: '#ca8a04',
    story: 'A passage nobody has walked in thousands of years has just lit up. The last card of the tour is inside.',
    description: 'She is an archaeologist who reads ancient writing as easily as a newspaper. When the crystal shattered, an inscription she had studied for years suddenly made sense. She is curious, brave and always the first through a new doorway.',
    palette: { o: '#1c1917', y: '#d6a756', d: '#1e3a8a', e: '#fde047' }, stats: stats(6, 130, 210, 'First Through', 'Brave enough to open any door.'),
    element: 'arcane', perks: ['shardSense', 'revive', 'knockback'],
    weapon: { name: 'Sandstorm Seal', desc: 'Opens a whirl of sand 3 tiles ahead that drags enemies into it.', kind: 'vortex', color: '#fbbf24', cooldownMs: 1400, damage: 1, range: 3, radius: 2, durationMs: 2500 },
  },
];

export const WORLD_HERO_IDS = WORLD_HEROES.map((h) => h.id);
export const worldLevelId = (heroId: string) => WORLD_TOUR_LEVEL_BASE + WORLD_HERO_IDS.indexOf(heroId) + 1;
