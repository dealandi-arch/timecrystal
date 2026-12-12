// Nations: a shared map game. Everyone joins a nation, does a few deeds a day, and together they grow their nation's
// score, level up its cities and chart the unknown. The map starts with the south-east corner of the continent
// (Konavolo and its neighbours); the rest is uncharted and dim, and Shravea, an island sealed by storms, opens
// once everyone together has explored enough.

export type NationId = 'konavolo' | 'nakinea' | 'halvah' | 'yore' | 'eastyre' | 'shravea';
export interface Nation {
  id: NationId;
  name: string;
  emblem: string;
  color: string;
  blurb: string;
  shape: [number, number][]; // map outline (x right, y down), the map is 1000 × 720
  label: [number, number];
  neighbours: NationId[];
  locked?: boolean; // Shravea: sealed until it's opened
}
export const MAP_W = 1000;
export const MAP_H = 720;

export const NATIONS: Nation[] = [
  {
    id: 'konavolo',
    name: 'Konavolo',
    emblem: '🦁',
    color: '#f59e0b',
    blurb: 'The great kingdom of the south-east, from the walls of Rahafaar in the north to the harbour of Okofaar in the south.',
    shape: [[700, 380], [800, 360], [900, 390], [960, 450], [950, 560], [880, 620], [780, 640], [700, 600], [680, 500]],
    label: [830, 500],
    neighbours: ['nakinea', 'yore', 'eastyre', 'shravea'],
  },
  {
    id: 'nakinea',
    name: 'Nakinea',
    emblem: '🌿',
    color: '#22c55e',
    blurb: 'A green realm of rivers and old forests on Konavolo’s western border.',
    shape: [[560, 420], [700, 380], [680, 500], [700, 600], [620, 630], [540, 580], [520, 500]],
    label: [615, 510],
    neighbours: ['konavolo', 'halvah'],
  },
  {
    id: 'halvah',
    name: 'Halvah',
    emblem: '🏔',
    color: '#a78bfa',
    blurb: 'Mountain land beyond Nakinea, at the very edge of the charted map.',
    shape: [[420, 440], [560, 420], [520, 500], [540, 580], [460, 610], [390, 560], [380, 490]],
    label: [465, 515],
    neighbours: ['nakinea'],
  },
  {
    id: 'yore',
    name: 'Yore',
    emblem: '📜',
    color: '#38bdf8',
    blurb: 'The oldest of the nations. Its scholars remember everything, and argue about the rest.',
    shape: [[640, 260], [760, 240], [800, 360], [700, 380], [640, 340]],
    label: [715, 305],
    neighbours: ['eastyre', 'konavolo'],
  },
  {
    id: 'eastyre',
    name: 'East Yore',
    emblem: '⚓',
    color: '#ef4444',
    blurb: 'Yore’s restless sister nation: sailors, traders and storytellers.',
    shape: [[760, 240], [880, 250], [940, 320], [900, 390], [800, 360]],
    label: [855, 315],
    neighbours: ['yore', 'konavolo'],
  },
  {
    id: 'shravea',
    name: 'Shravea',
    emblem: '🌊',
    color: '#14b8a6',
    blurb: 'An island wrapped in storms off Konavolo’s coast. When the nations have explored enough, the storms will clear.',
    shape: [[915, 640], [975, 628], [992, 668], [962, 700], [920, 688]],
    label: [955, 668],
    neighbours: ['konavolo'],
    locked: true,
  },
];
export const NATION_BY_ID = new Map(NATIONS.map((n) => [n.id, n]));
export const isNation = (v: unknown): v is NationId => typeof v === 'string' && NATION_BY_ID.has(v as NationId);

// the rest of the continent: uncharted for now
export const UNCHARTED: [number, number][] = [[60, 140], [300, 70], [620, 80], [880, 140], [880, 250], [760, 240], [640, 260], [640, 340], [560, 420], [420, 440], [380, 490], [390, 560], [300, 610], [170, 570], [80, 430]];

// Cities: building in a city raises its level. Konavolo has two, each with something special.
export interface City {
  id: string;
  name: string;
  nation: NationId;
  at: [number, number];
  icon: string;
  special: string;
  bonus?: 'trade' | 'defend'; // counts double here
}
export const CITIES: City[] = [
  { id: 'rahafaar', name: 'Rahafaar', nation: 'konavolo', at: [815, 405], icon: '🏰', bonus: 'defend', special: 'The walled city of the north, facing Yore and East Yore. Defending here counts double.' },
  { id: 'okofaar', name: 'Okofaar', nation: 'konavolo', at: [820, 600], icon: '⚓', bonus: 'trade', special: 'The harbour city of the south, looking out to Shravea. Trading from here counts double.' },
  { id: 'verdanth', name: 'Verdanth', nation: 'nakinea', at: [610, 470], icon: '🌳', special: 'Nakinea’s capital, a city built round one enormous tree.' },
  { id: 'kragmoor', name: 'Kragmoor', nation: 'halvah', at: [455, 560], icon: '⛰', special: 'Halvah’s capital, carved into the mountainside.' },
  { id: 'oldyore', name: 'Old Yore', nation: 'yore', at: [700, 290], icon: '📚', special: 'Yore’s capital, home of the Great Library.' },
  { id: 'portyre', name: 'Port Yore', nation: 'eastyre', at: [890, 300], icon: '⛵', special: 'East Yore’s capital, its docks always busy.' },
  { id: 'tidehold', name: 'Tidehold', nation: 'shravea', at: [952, 652], icon: '🐚', special: 'Shravea’s only town, hidden for a hundred years behind the storms.' },
];
export const CITY_BY_ID = new Map(CITIES.map((c) => [c.id, c]));
export const cityLevelNeeds = (level: number) => 10 * level; // builds to reach the next level

// Deeds: a few a day. Each scores for your nation.
export type DeedId = 'build' | 'trade' | 'explore' | 'defend' | 'festival';
export interface Deed {
  id: DeedId;
  name: string;
  icon: string;
  points: number;
  blurb: string;
}
export const DEEDS: Deed[] = [
  { id: 'build', name: 'Build', icon: '🏗', points: 3, blurb: 'Help build one of your nation’s cities. Enough builds level the city up.' },
  { id: 'trade', name: 'Trade', icon: '🤝', points: 2, blurb: 'Trade with a neighbouring nation: you score, and they score a little too.' },
  { id: 'explore', name: 'Explore', icon: '🧭', points: 1, blurb: 'Chart the unknown. Everyone’s exploring adds up and uncovers the map.' },
  { id: 'defend', name: 'Defend', icon: '🛡', points: 2, blurb: 'Guard your nation’s borders.' },
  { id: 'festival', name: 'Festival', icon: '🎉', points: 5, blurb: 'Once a day, after 3 other deeds: throw a festival, and everyone in your nation hears about it.' },
];
export const DEED_BY_ID = new Map(DEEDS.map((d) => [d.id, d]));
export const DEEDS_PER_DAY = 6;
export const FESTIVAL_AFTER = 3;
export const SWITCH_WAIT_MS = 24 * 3600_000;
// exploring together: these totals uncover the map (and the second one opens Shravea)
export const MILESTONES = [
  { at: 100, text: 'The first maps of the uncharted coast are drawn.' },
  { at: 300, text: 'The storms round Shravea clear: the island is open!', opens: 'shravea' as NationId },
  { at: 700, text: 'Explorers cross the northern mountains.' },
  { at: 1500, text: 'The whole continent is charted… almost.' },
];
export const dayNumber = (now: number) => Math.floor(now / 86400000);
