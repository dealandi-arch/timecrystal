// The Kerbe Der Vija Copa: in the Time Crystal tongue, "the Cup of Unity". A team battle card game.
// These characters live only in the KDV database: they are NOT heroes in the main game.
// 20 teams play in a league: yours plus the 19 below. Each AI team has 7 players, one per position (133 cards).

// Words of the Time Crystal language used in the club names.
export const KDV_WORDS: [string, string][] = [
  ['Der', 'of the'], ['Copa', 'cup'], ['Unia', 'united'], ['Kluba', 'club'], ['FK / SK', 'football-style club, sporting club'], ['Atletik', 'athletic'],
  ['Reja', 'royal'], ['Kastra', 'citadel'], ['Leones', 'lions'], ['Lupos', 'wolves'], ['Korvos', 'ravens'], ['Oro', 'gold'], ['Glasa', 'ice'], ['Nokta', 'night'],
  ['Sablo', 'sand'], ['Stela', 'star'], ['Fyra', 'fire'], ['Forja', 'forge'], ['Ondaro', 'tide'], ['Altaro', 'rooftops'], ['Petra', 'stone'], ['Vilda', 'wild'], ['Kor', 'heart'],
];

export const KDV_NAME = 'Kerbe Der Vija Copa';
export const KDV_MEANING = '“The Cup of Unity” in the Time Crystal tongue';

export type Position = 'GRD' | 'WRD' | 'BRK' | 'STR' | 'WVR' | 'MND' | 'SEE';

export const POSITIONS: { id: Position; name: string; icon: string; role: string }[] = [
  { id: 'GRD', name: 'Guardian', icon: '🛡️', role: 'Extra health, and often steps in front of attacks aimed at teammates.' },
  { id: 'WRD', name: 'Warden', icon: '🧱', role: 'While standing, the whole team takes 8% less damage.' },
  { id: 'BRK', name: 'Breaker', icon: '🔨', role: 'One very heavy hit each round.' },
  { id: 'STR', name: 'Striker', icon: '⚔️', role: 'Strikes twice each round.' },
  { id: 'WVR', name: 'Weaver', icon: '🧵', role: 'While standing, the whole team hits 8% harder.' },
  { id: 'MND', name: 'Mender', icon: '💚', role: 'Heals the most hurt teammate each round, and hits lightly.' },
  { id: 'SEE', name: 'Seer', icon: '🔮', role: 'Lands more big hits, and helps the team dodge.' },
];
export const POSITION_BY_ID = Object.fromEntries(POSITIONS.map((p) => [p.id, p])) as Record<Position, (typeof POSITIONS)[number]>;

export interface KdvTeam {
  id: string;
  name: string; // in the Time Crystal language
  meaning: string; // what the name says
  crest: string;
  color: string;
  motto: string;
  rating: number; // how strong the squad is on average
  players: string[]; // in POSITIONS order
}

export const KDV_TEAMS: KdvTeam[] = [
  { id: 'aurum', name: 'Leones Der Oro', meaning: 'Lions of Gold', crest: '🦁', color: '#d97706', motto: 'The pride never scatters.', rating: 120, players: ['Baraka Goldmane', 'Isolde Amberfield', 'Roan Sunhammer', 'Zuri Dashpelt', 'Cassian Honeyloom', 'Nala Brightbalm', 'Oriel Dawnsight'] },
  { id: 'citadel', name: 'Reja Kastra FK', meaning: 'Royal Citadel', crest: '🏰', color: '#1d4ed8', motto: 'No gate falls twice.', rating: 114, players: ['Sir Aldric Vane', 'Dame Rosalind Keep', 'Godfrey Ironhand', 'Elowen Swiftlance', 'Percival Thread', 'Sister Maud Lowell', 'Merewen the Watchful'] },
  { id: 'frostpeak', name: 'Lupos Der Glasa', meaning: 'Wolves of the Ice', crest: '🐺', color: '#38bdf8', motto: 'Cold hunts together.', rating: 109, players: ['Torvald Icewall', 'Sunniva Rimeguard', 'Brannoc Avalanche', 'Ylva Snowstep', 'Eirik Frostknot', 'Liv Hearthglow', 'Varg Whiteeye'] },
  { id: 'starfall', name: 'Atletik Stelavista', meaning: 'Star-Watch Athletic', crest: '🔭', color: '#6d28d9', motto: 'We saw you coming.', rating: 105, players: ['Orson Meridian', 'Vesper Quill', 'Atlas Kepler-Rhee', 'Lyra Cometfoot', 'Caelum Strand', 'Selene Ashgrove', 'Io Starling'] },
  { id: 'emberforge', name: 'Unia Fyraforja', meaning: 'Emberforge United', crest: '🔥', color: '#dc2626', motto: 'Shaped in the heat.', rating: 101, players: ['Bram Anvilback', 'Hesta Coalridge', 'Ignus Redmaul', 'Cinda Sparkrun', 'Wendel Bellows', 'Ashra Emberwell', 'Pyra Smokesight'] },
  { id: 'thunder', name: 'Tronaval SK', meaning: 'Thunder Valley', crest: '⚡', color: '#eab308', motto: 'You hear us after.', rating: 98, players: ['Gunnar Stormgate', 'Teale Rainshield', 'Odo Thunderfist', 'Zephyra Bolt', 'Rhys Gustweaver', 'Marit Cloudmend', 'Tempe Skyreader'] },
  { id: 'tidecrest', name: 'Marinos Der Ondaro', meaning: 'Mariners of the Tide', crest: '🌊', color: '#0891b2', motto: 'The tide always returns.', rating: 96, players: ['Captain Ewan Breakwater', 'Marisol Deepkeel', 'Hollis Anchorson', 'Kai Spraydancer', 'Nerida Netweaver', 'Coralie Saltsong', 'Old Finnian Gull'] },
  { id: 'clockwork', name: 'Horlamek Atletik', meaning: 'Clockwork Athletic', crest: '⚙️', color: '#a16207', motto: 'Right on time.', rating: 94, players: ['Unit Bastion', 'Ada Springcoil', 'Piston Magnus', 'Tick Veloce', 'Cog Harmony', 'Doctor Wren Oilcan', 'The Pendulum'] },
  { id: 'nightveil', name: 'Korvos Der Nokta', meaning: 'Ravens of the Night', crest: '🦅', color: '#4c1d95', motto: 'Quiet wings, sharp beaks.', rating: 92, players: ['Corvin Blackdoor', 'Nyx Umberwall', 'Draven Hollowblow', 'Sable Fleetshade', 'Morwen Inkthread', 'Isra Moonsalve', 'Crow Mother Agatha'] },
  { id: 'neon', name: 'Neonika Zirkva FK', meaning: 'Neon Circuit', crest: '💾', color: '#db2777', motto: 'Lag is for other people.', rating: 90, players: ['Firewall Fenn', 'Proxy Vale', 'Overclock Jax', 'Pixel Rushworth', 'Linka Mesh', 'Patch Nakamura-Cole', 'Query Quinn'] },
  { id: 'verdant', name: 'Verdaguarda SK', meaning: 'Green Guardians', crest: '🌿', color: '#16a34a', motto: 'Roots before branches.', rating: 88, players: ['Oakley Barkshield', 'Fern Willowby', 'Bramble Tusk', 'Hazel Leapfrond', 'Ivy Vinecraft', 'Sorrel Greenhand', 'Moss Elderglen'] },
  { id: 'sandstorm', name: 'Nomadas Der Sablo', meaning: 'Nomads of the Sand', crest: '🐪', color: '#ca8a04', motto: 'The desert keeps score.', rating: 86, players: ['Rashid Dunewall', 'Samira Windbreak', 'Tamsin Rockjaw', 'Idris Sandrunner', 'Leila Tentweaver', 'Yusra Oasis', 'Zahir Mirage'] },
  { id: 'lantern', name: 'Portu Lantera FK', meaning: 'Lantern Harbour', crest: '🏮', color: '#ea580c', motto: 'Leave a light on.', rating: 84, players: ['Dockmaster Hale', 'Pim Rushlight', 'Barnaby Winch', 'Suki Glowstep', 'Odile Wicklow', 'Nurse Tilly Marsh', 'The Lamplighter'] },
  { id: 'moonlit', name: 'Lunadanza Kluba', meaning: 'Moon Dancers Club', crest: '🌙', color: '#8b5cf6', motto: 'Every step is planned.', rating: 82, players: ['Alonzo Stillpose', 'Celestine Veil', 'Dario Spinfall', 'Pirouette Anais', 'Ribbon Esme', 'Luna Softstep', 'Madame Orla'] },
  { id: 'reef', name: 'Koralis Rovra', meaning: 'Coral Reef Rovers', crest: '🐠', color: '#0d9488', motto: 'Small fish, big shoal.', rating: 80, players: ['Shelly Clampett', 'Reef Okafor', 'Manta Brooks', 'Dart Pufferton', 'Anemone Joy', 'Pearl Tidewater', 'Octavia Eightsight'] },
  { id: 'scrolls', name: 'Skrolas Antika', meaning: 'Ancient Scrolls', crest: '📜', color: '#b45309', motto: 'It has been written.', rating: 78, players: ['Keeper Thaddeus', 'Vellum Priya', 'Tome Ruggiero', 'Quickink Mara', 'Binder Josephat', 'Archivist Nell', 'The Footnote'] },
  { id: 'comets', name: 'Kometas Der Altaro', meaning: 'Comets of the Rooftops', crest: '☄️', color: '#2563eb', motto: 'Roofs are roads.', rating: 76, players: ['Brick Delacroix', 'Girder Sunny', 'Wrecker Mo', 'Vaulta Reyes', 'Zipline Teo', 'Doc Parapet', 'Antenna June'] },
  { id: 'miners', name: 'Petramina Unia', meaning: 'Stone-Mine United', crest: '⛏️', color: '#64748b', motto: 'One more swing.', rating: 73, players: ['Boulder Brigid', 'Pitprop Evan', 'Hammer Hollis', 'Nugget Faraday', 'Rope Lindqvist', 'Canary Dot', 'Lamp Osei'] },
  { id: 'circus', name: 'Sirka Vildakor', meaning: 'Wildheart Circus', crest: '🎪', color: '#e11d48', motto: 'Expect anything.', rating: 70, players: ['Strongman Otto', 'Netta Safety', 'Cannonball Remy', 'Flip Marigold', 'Juggler Santi', 'Clover the Clown', 'Fortune Delphine'] },
];

export interface KdvPlayer {
  id: string;
  name: string;
  pos: Position;
  ovr: number; // 60-140
  teamId: string;
}

export const OVR_MIN = 60;
export const OVR_MAX = 140;

// A card's overall is its team's rating, shifted by a fixed amount per player (the same for everyone, forever).
function spread(teamIndex: number, posIndex: number): number {
  let a = (teamIndex * 2654435761 + posIndex * 40503 + 977) >>> 0;
  a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0;
  a = Math.imul(a ^ (a >>> 13), 3266489917) >>> 0;
  return ((a ^ (a >>> 16)) >>> 0) % 29 - 12; // -12 .. +16
}

// Two cards sit at the very ends of the scale.
const FIXED_OVR: Record<string, number> = { 'aurum-STR': OVR_MAX, 'circus-MND': OVR_MIN };

export const KDV_PLAYERS: KdvPlayer[] = KDV_TEAMS.flatMap((team, t) =>
  team.players.map((name, i) => {
    const pos = POSITIONS[i].id;
    const id = `${team.id}-${pos}`;
    return { id, name, pos, teamId: team.id, ovr: FIXED_OVR[id] ?? Math.max(OVR_MIN + 1, Math.min(OVR_MAX - 3, team.rating + spread(t, i))) };
  })
);

export const KDV_PLAYER_BY_ID = new Map(KDV_PLAYERS.map((p) => [p.id, p]));
export const KDV_TEAM_BY_ID = new Map(KDV_TEAMS.map((t) => [t.id, t]));

export type CardTier = 'bronze' | 'silver' | 'gold' | 'crystal';
export const tierOf = (ovr: number): CardTier => (ovr >= 120 ? 'crystal' : ovr >= 100 ? 'gold' : ovr >= 80 ? 'silver' : 'bronze');

// AI teams bring 3 academy reserves to the bench. They aren't cards: you can't draw them.
export function makeReserve(team: KdvTeam, i: number): KdvPlayer {
  const pos: Position = (['STR', 'WRD', 'MND'] as const)[i % 3];
  return { id: `${team.id}-res${i}`, name: `${team.name} reserve ${i + 1}`, pos, teamId: team.id, ovr: Math.max(OVR_MIN, team.rating - 16) };
}
