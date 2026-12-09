import { BOUNCE_ISLAND, DOME, FIRST_NAMES, ISLANDS, LANDMARKS, SKY_ISLAND, TIER_INFO, TOWNS, type TownPlace, groundHeight, isLand, portOf, rngFrom } from './atlas';
import { type Look, randomLook } from './look';
import { MONSTER_BY_ID, SPAWNS } from './monsters';

// The people of the islands: 200 residents, each with their own name, job, look and things to say, living in the
// towns and out in the wild, plus a master at every landmark and city lighthouse. Meeting a master for the first time
// earns a reward. All of it is the same for everyone.

export type Role = 'fisher' | 'farmer' | 'bard' | 'guard' | 'merchant' | 'explorer' | 'scholar' | 'chef' | 'child' | 'elder' | 'miner' | 'gardener' | 'sailor' | 'painter' | 'hunter' | 'hermit' | 'traveller' | 'inventor' | 'dancer' | 'baker';
export const ROLES: Record<Role, { title: string; icon: string; lines: string[] }> = {
  fisher: { title: 'Fisher', icon: '🎣', lines: ['The fish bite best at dawn. And at dusk. And whenever I’m not looking.', 'Caught a fish this long once. It got away. Like the rest.', 'The sea’s calm today. Good day to swim to the next island.'] },
  farmer: { title: 'Farmer', icon: '🌾', lines: ['Rain tomorrow, my knees say.', 'Monsters trampled my carrots again. Could you have a word with them?', 'Fresh soil, fresh air, fresh start.'] },
  bard: { title: 'Bard', icon: '🎻', lines: ['♪ Over the sea where the crystals gleam… ♪', 'Do something heroic, I need new songs.', 'They say the mist hides a whole island. Great chorus material.'] },
  guard: { title: 'Guard', icon: '🛡️', lines: ['Town’s safe. Nothing gets past me.', 'Keep your weapons sheathed in town, traveller.', 'I hear the raid bosses are stirring again.'] },
  merchant: { title: 'Merchant', icon: '💰', lines: ['Everything has a price. Even advice. That one’s free, though.', 'The boats? Fifty thousand coins? Robbery, I call it.', 'Buy low, sell high, never sail on a Tuesday.'] },
  explorer: { title: 'Explorer', icon: '🧭', lines: ['I’ve seen islands you wouldn’t believe. Fifty-one of them, last count.', 'Climb the landmarks: the view is worth every jump.', 'Somewhere out there, three relics wait to be found.'] },
  scholar: { title: 'Scholar', icon: '📚', lines: ['Every monster has a habitat. Study it, and you’ll find them all.', 'The Time Crystal shattered across every timeline. Fascinating, really.', 'Proficiency comes from practice. Beat enough monsters and you’ll be a Legend.'] },
  chef: { title: 'Chef', icon: '🍲', lines: ['Secret ingredient? Monster-free vegetables.', 'Eat well, fly far. That’s my motto.', 'Smells good, doesn’t it? Not for sale, sorry.'] },
  child: { title: 'Kid', icon: '🧒', lines: ['Can you fly? Show me! Show me!', 'I’m going to be a hero when I grow up.', 'My friend says there’s a dragon on the volcano. Is it true?'] },
  elder: { title: 'Elder', icon: '👴', lines: ['In my day, we walked between islands. Uphill both ways.', 'Patience, young one. The world isn’t going anywhere.', 'I remember when the crystal was whole.'] },
  miner: { title: 'Miner', icon: '⛏️', lines: ['Dug for crystals all my life. Found mostly rocks.', 'The mountains hum at night. Don’t ask me why.', 'Deep down, everything’s made of stone. Even people, some days.'] },
  gardener: { title: 'Gardener', icon: '🌷', lines: ['Every flower here I planted myself.', 'Healing totems grow from seeds like these, you know.', 'Mind the petals.'] },
  sailor: { title: 'Sailor', icon: '⛵', lines: ['Wind’s good for sailing today.', 'The harbor master drives a hard bargain.', 'Sea legs, that’s what you need out here.'] },
  painter: { title: 'Painter', icon: '🎨', lines: ['Hold still, I’m painting the view.', 'The light on the water here is perfect.', 'I painted every lighthouse in the world. Twice.'] },
  hunter: { title: 'Hunter', icon: '🏹', lines: ['Tracks everywhere today. Something big passed through.', 'Find the habitat, find the beast.', 'Never fight a bear before breakfast.'] },
  hermit: { title: 'Hermit', icon: '🏕️', lines: ['Go away. Oh, it’s you. Fine, stay a moment.', 'Quiet out here. Just how I like it.', 'Towns are too loud. Too many people with names.'] },
  traveller: { title: 'Traveller', icon: '🎒', lines: ['Just passing through. Always just passing through.', 'Next stop: wherever the wind goes.', 'Have you tried the Warp Crystal? I hear they’re rare.'] },
  inventor: { title: 'Inventor', icon: '⚙️', lines: ['One day I’ll build a jetpack for everyone.', 'Gears, springs and a little crystal dust.', 'This? It’s a… well, I’m not sure yet.'] },
  dancer: { title: 'Dancer', icon: '💃', lines: ['Dance with me! No? Suit yourself.', 'Life’s a dance. Mostly a clumsy one.', 'Step, spin, jump. Same as fighting, really.'] },
  baker: { title: 'Baker', icon: '🥖', lines: ['Fresh bread! Warm from the oven!', 'Up before dawn every day. Bread doesn’t bake itself.', 'Flour on my nose? Occupational hazard.'] },
};
const ROLE_IDS = Object.keys(ROLES) as Role[];
// what kind of people live where
const CITY_ROLES: Role[] = ['guard', 'merchant', 'bard', 'chef', 'baker', 'scholar', 'painter', 'dancer', 'inventor', 'child', 'elder', 'sailor'];
const VILLAGE_ROLES: Role[] = ['farmer', 'fisher', 'elder', 'child', 'baker', 'gardener', 'hunter'];
const WILD_ROLES: Role[] = ['hermit', 'explorer', 'traveller', 'fisher', 'hunter', 'miner', 'painter'];
const SURNAMES = 'Ash Brook Cliff Dale Fairwind Gale Hart Holloway Ives Juniper Keel Lark Marsh Moor North Oakes Pike Quarry Reed Rook Sands Shore Stone Thorne Vale Wells West Wick Wren Yarrow'.split(' ');

export interface Person {
  id: string;
  name: string;
  title: string;
  icon: string;
  role: Role | 'master';
  x: number;
  z: number;
  home: string; // a town id, or the island id out in the wild
  lines: string[];
  look: Look;
  wander: number; // how far they stroll
  y?: number; // standing somewhere other than the ground (the sky island, the dome)
}

const RESIDENT_COUNT = 200;
function residentsFor(): Person[] {
  const out: Person[] = [];
  const random = rngFrom(2026);
  let n = 0;
  const make = (role: Role, x: number, z: number, home: string, place: string, wander: number): Person => {
    const i = n++;
    const first = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length];
    const last = SURNAMES[Math.floor((i * 7 + 3) / FIRST_NAMES.length + i) % SURNAMES.length];
    const info = ROLES[role];
    return { id: `p${i}`, name: `${first} ${last}`, title: info.title, icon: info.icon, role, x, z, home, lines: [...info.lines, `Welcome to ${place}.`], look: randomLook(random), wander };
  };
  // in towns: cities are busy, villages quiet
  const perTown = { city: 16, town: 9, village: 5 };
  for (const town of TOWNS) {
    const count = perTown[town.tier];
    const pool = town.tier === 'village' ? VILLAGE_ROLES : CITY_ROLES;
    const info = TIER_INFO[town.tier];
    const port = portOf(town);
    for (let k = 0; k < count && out.length < RESIDENT_COUNT; k++) {
      const role = port && k === 0 ? 'sailor' : port && k === 1 ? 'fisher' : pool[(k + town.name.length) % pool.length];
      // between the townspeople and the houses, or just outside them
      const a = random() * Math.PI * 2;
      const r = k % 2 ? info.npcRing + 1.8 + random() * 1.2 : info.ring + 4 + random() * Math.max(1, town.radius - info.ring - 5);
      out.push(make(role, town.x + Math.cos(a) * r, town.z + Math.sin(a) * r, town.id, town.name, 3));
    }
  }
  // out in the wild: on islands, beaches and near the landmarks, until there are 200
  let tries = 0;
  while (out.length < RESIDENT_COUNT && tries++ < 20000) {
    const island = ISLANDS[Math.floor(random() * ISLANDS.length)];
    const a = random() * Math.PI * 2;
    const r = island.r * (0.25 + random() * 0.6);
    const x = island.x + Math.cos(a) * r;
    const z = island.z + Math.sin(a) * r;
    if (!isLand(x, z) || TOWNS.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + 6) || LANDMARKS.some((l) => Math.hypot(l.x - x, l.z - z) < 24)) continue;
    out.push(make(WILD_ROLES[out.length % WILD_ROLES.length], x, z, island.id, island.name, 6));
  }
  return out;
}

// The masters: one at every landmark, and a Lighthouse Master at every city lighthouse. Each looks the part.
const MASTERS: Record<string, { title: string; icon: string; name: string[]; look: Partial<Look>; lines: string[] }> = {
  lighthouse: { title: 'Lighthouse Master', icon: '🗼', name: ['Old Barnaby', 'Captain Ilsa', 'Old Tobias', 'Mad Marta', 'Gentle Hob', 'Grandpa Otto', 'Keeper Wynn'], look: { hat: 12, hatColor: 2, shirt: 3, shirtColor: 30, hair: 0 }, lines: ['Forty years I’ve kept this light burning. Not one ship lost.', 'From the top, you can see three islands on a clear day.', 'Climb my lighthouse if you like. Mind the steps.'] },
  pyramid: { title: 'Pyramid Keeper', icon: '🔺', name: ['Neferet', 'Amunet', 'Khepri', 'Sobek-Ra'], look: { hat: 5, hatColor: 60, shirt: 6, shirtColor: 55 }, lines: ['Eight steps to the top. Each one a test.', 'The sand remembers everything.', 'The kings of old built this to touch the sky.'] },
  baobab: { title: 'Baobab Elder', icon: '🌳', name: ['Mother Ngozi', 'Father Kofi', 'Auntie Zuri', 'Old Jabari'], look: { hat: 10, shirt: 14, shirtColor: 120 }, lines: ['This tree is older than the crystal itself.', 'Climb gently. She’s earned her rest.', 'Under these branches, every quarrel ends.'] },
  spire: { title: 'Ice Hermit', icon: '❄️', name: ['Frostbeard', 'Hrimfaxi', 'Old Yeti', 'Snow-Eyes'], look: { hat: 2, hatColor: 200, shirt: 2, shirtColor: 210, hair: 22 }, lines: ['Cold? This is a warm day.', 'The spire sings when the wind is right.', 'Fly to the top, if you dare the wind.'] },
  temple: { title: 'Temple Monk', icon: '🛕', name: ['Brother Tenzin', 'Sister Mei', 'Abbot Kiran', 'Brother Juniper'], look: { hat: 0, hair: 0, shirt: 6, shirtColor: 40 }, lines: ['Breathe in. Breathe out. Then climb.', 'The temple steps teach patience.', 'Peace is the strongest shield.'] },
  shipwreck: { title: 'Wreck Diver', icon: '⚓', name: ['Salty Pim', 'Barnacle Bess', 'Deep Diver Dov', 'Old Anchor'], look: { hat: 11, hatColor: 170, shirt: 4, shirtColor: 175 }, lines: ['Found a gold coin in there once. Spent it on a sandwich.', 'The ship sank in a storm a hundred years ago.', 'Hold your breath and look under the hull.'] },
  sakura: { title: 'Blossom Gardener', icon: '🌸', name: ['Hanae', 'Sakuya', 'Momo', 'Grandmother Fuji'], look: { hat: 10, hatColor: 90, shirt: 14, shirtColor: 95 }, lines: ['The petals fall like snow every spring.', 'This tree bloomed the day the crystal broke.', 'Sit a while. Watch the petals.'] },
  arch: { title: 'Arch Watcher', icon: '🌉', name: ['Rhys of the Stones', 'Windsong', 'Old Cragg', 'Petra Highcliff'], look: { hat: 4, hatColor: 45, shirt: 3, shirtColor: 48 }, lines: ['Wind carved this arch over ten thousand years.', 'Fly through it. Everyone does, eventually.', 'From up there, you can see the whole island.'] },
};
export const MASTER_REWARD = { coins: 300, proficiency: 400 };

function mastersFor(): Person[] {
  const out: Person[] = [];
  const random = rngFrom(77);
  const seen: Record<string, number> = {};
  const nameOf = (kind: string) => MASTERS[kind].name[(seen[kind] = (seen[kind] ?? -1) + 1) % MASTERS[kind].name.length];
  for (const l of LANDMARKS) {
    const m = MASTERS[l.kind];
    if (!m) continue;
    // stand in front of it, on level ground
    let x = l.x;
    let z = l.z + 16;
    for (let a = 0; a < 12; a++) {
      const tx = l.x + Math.sin(a * 0.52) * 21;
      const tz = l.z + Math.cos(a * 0.52) * 21;
      if (isLand(tx, tz)) {
        x = tx;
        z = tz;
        break;
      }
    }
    out.push({ id: `master:${l.id}`, name: `${nameOf(l.kind)} the ${m.title}`, title: m.title, icon: m.icon, role: 'master', x, z, home: l.island, lines: m.lines, look: { ...randomLook(random), ...m.look }, wander: 0 });
  }
  // and a Lighthouse Master at each city's lighthouse
  for (const town of TOWNS) {
    const port = portOf(town);
    if (!port?.lighthouse) continue;
    const m = MASTERS.lighthouse;
    out.push({ id: `master:${town.id}:lighthouse`, name: `${nameOf('lighthouse')} the ${m.title}`, title: m.title, icon: m.icon, role: 'master', x: port.lighthouse.x - Math.sin(port.yaw) * 3.5, z: port.lighthouse.z - Math.cos(port.yaw) * 3.5, home: town.id, lines: [...m.lines, `${town.name}’s light guides every boat home.`], look: { ...randomLook(random), ...m.look }, wander: 0 });
  }
  // the keepers of the built islands
  out.push({ id: 'master:aetheria', name: 'Aeris the Cloud Keeper', title: 'Cloud Keeper', icon: '☁️', role: 'master', x: SKY_ISLAND.x - 6, z: SKY_ISLAND.z + 4, y: SKY_ISLAND.top, home: 'aetheria', lines: ['Welcome to Aetheria, the island that floats.', 'The updrafts round the edge fill your wings. Fly through them.', 'Mind the edge. It’s a long way down.'], look: { ...randomLook(random), hat: 6, hatColor: 200, shirt: 6, shirtColor: 210 }, wander: 0 });
  out.push({ id: 'master:abyssia', name: 'Coralie the Tide Keeper', title: 'Tide Keeper', icon: '🐚', role: 'master', x: DOME.x - 6, z: DOME.z + 4, y: DOME.floor, home: 'abyssia', lines: ['You walked into the sea and found us. Clever.', 'The dome keeps the water out. Mostly.', 'There’s a pearl cache somewhere down here…'], look: { ...randomLook(random), hat: 10, hatColor: 170, shirt: 7, shirtColor: 175 }, wander: 0 });
  out.push({ id: 'master:bouncia', name: 'Bop the Bounce Master', title: 'Bounce Master', icon: '🤸', role: 'master', x: BOUNCE_ISLAND.x + 6, z: BOUNCE_ISLAND.z + 6, home: 'bouncia', lines: ['Gravity? Never heard of her.', 'Stand on a purple pad and hold on to your hat!', 'The blue tiles make you zoom.'], look: { ...randomLook(random), hat: 15, hatColor: 120, shirt: 10, shirtColor: 130 }, wander: 0 });
  return out;
}

export const RESIDENTS: Person[] = residentsFor();
export const MASTERS_LIST: Person[] = mastersFor();
export const PEOPLE: Person[] = [...RESIDENTS, ...MASTERS_LIST];
export const PERSON_BY_ID = new Map(PEOPLE.map((p) => [p.id, p]));
export const PERSON_REACH = 4.5;
export const townOf = (p: Person): TownPlace | undefined => TOWNS.find((t) => t.id === p.home);
// ground under a person (for drawing)
export const personY = (p: Person) => p.y ?? groundHeight(p.x, p.z);
export { ROLE_IDS };

// ----- what you can do with the islanders -----
// Jobs: each islander has a small job each day: beat some of the monsters that live on their island.
export const islandOfPerson = (p: Person): string => TOWNS.find((t) => t.id === p.home)?.island ?? p.home;
const hashText = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
export interface Job {
  person: string;
  day: number;
  monster: string;
  need: number;
  coins: number;
  xp: number;
  proficiency: number;
}
export function jobFor(p: Person, day: number): Job | null {
  const island = islandOfPerson(p);
  const kinds = [...new Set(SPAWNS.filter((s) => s.island === island && s.kind !== 'warden').map((s) => s.kind))];
  if (!kinds.length) return null;
  const h = hashText(`${p.id}:${day}`);
  const monster = kinds[h % kinds.length];
  const level = MONSTER_BY_ID.get(monster)?.level ?? 5;
  return { person: p.id, day, monster, need: 3 + (h % 4), coins: 120 + level * 8, xp: 150 + level * 12, proficiency: 300 };
}
// Food and treats some islanders sell; each does something when you eat it.
export interface Food {
  id: string;
  name: string;
  icon: string;
  price: number;
  blurb: string;
}
export const FOODS: Record<string, Food> = {
  bread: { id: 'bread', name: 'Fresh Bread', icon: '🍞', price: 25, blurb: 'Heals 40% of your health.' },
  stew: { id: 'stew', name: 'Hearty Stew', icon: '🍲', price: 60, blurb: 'Hit 25% harder for a minute.' },
  charm: { id: 'charm', name: 'Lucky Charm', icon: '🍀', price: 80, blurb: '30% more XP for a minute.' },
  fish: { id: 'fish', name: 'Grilled Fish', icon: '🐟', price: 30, blurb: 'Heals 35% and you swim faster for a minute.' },
  apples: { id: 'apples', name: 'Apple Basket', icon: '🍎', price: 20, blurb: 'Heals 25% of your health.' },
  tea: { id: 'tea', name: 'Mountain Tea', icon: '🍵', price: 40, blurb: 'Refills your flight stamina at once.' },
};
export const FOODS_BY_ROLE: Partial<Record<Role, string[]>> = { baker: ['bread'], chef: ['stew', 'bread'], merchant: ['charm', 'tea'], fisher: ['fish'], farmer: ['apples'], sailor: ['fish'], elder: ['tea'] };
// Sparring: guards and hunters will find you a fighter to duel, for a fee.
export const SPAR_PRICE = 150;
export const SPAR_ROLES: Role[] = ['guard', 'hunter'];
