import { BUILT_ISLANDS, BOUNCE_ISLAND, DOME, FIRST_NAMES, ISLANDS, LANDMARKS, SKY_ISLAND, TIER_INFO, TOWNS, type TownPlace, groundHeight, isLand, portOf, rngFrom } from './atlas';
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
  // and a keeper on each of the newer strange islands
  const KEEPERS: Record<string, { name: string; title: string; icon: string; lines: string[]; look: Partial<Look> }> = {
    giantsgarden: { name: 'Big Bertha', title: 'Garden Giant', icon: '🍄', lines: ['Mind my mushrooms, little one. Their caps are bouncy.', 'Everything grows big here. The monsters too.', 'Climb the shelf mushrooms up the stems to reach the caps.'], look: { hat: 10, hatColor: 0, shirt: 14, shirtColor: 110 } },
    glacia: { name: 'Sven the Ice Keeper', title: 'Ice Keeper', icon: '🧊', lines: ['Slide, don’t walk. The ice decides where you stop.', 'I carved every sculpture here with a spoon.', 'Start slowing down before you need to.'], look: { hat: 2, hatColor: 200, shirt: 2, shirtColor: 205 } },
    clockwork: { name: 'Tock the Tinkerer', title: 'Clock Keeper', icon: '⚙️', lines: ['Tick, tock. The whole island is one big clock.', 'Step on a steam vent for a ride up.', 'The conveyor tiles never stop. Neither do I.'], look: { hat: 4, hatColor: 30, shirt: 3, shirtColor: 28 } },
    candycove: { name: 'Taffy the Candy Keeper', title: 'Candy Keeper', icon: '🍬', lines: ['Don’t lick the candy canes. Well, maybe just one.', 'Bounce on the gumdrops! Zoom on the sugar tiles!', 'Everything here is sweet. Except the monsters.'], look: { hat: 15, hatColor: 130, shirt: 10, shirtColor: 125 } },
  };
  for (const island of BUILT_ISLANDS) {
    const k = KEEPERS[island.id];
    if (!k) continue;
    let x = island.x;
    let z = island.z + 4;
    for (let a = 0; a < 16 && !isLand(x, z); a++) {
      x = island.x + Math.cos(a) * (4 + a);
      z = island.z + Math.sin(a) * (4 + a);
    }
    out.push({ id: `master:${island.id}`, name: k.name, title: k.title, icon: k.icon, role: 'master', x, z, home: island.id, lines: k.lines, look: { ...randomLook(random), ...k.look }, wander: 0 });
  }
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

// ----- every kind of islander does something different for you, once a day each -----
export type ServiceEffect = 'heal' | 'fullheal' | 'power' | 'guard' | 'speed' | 'jump' | 'luck' | 'regen' | 'totem' | 'swim' | 'stamina' | 'reveal' | 'track' | 'island';
export interface Service {
  label: string; // what you ask
  price: number;
  coins?: number;
  xp?: number;
  proficiency?: number;
  crystals?: number;
  effect?: ServiceEffect;
  done: string; // what they say when it's done
}
export const SERVICES: Record<Role, Service> = {
  fisher: { label: '🎣 Go fishing together', price: 0, coins: 60, effect: 'heal', done: 'You caught a fat one! They let you keep the coins and you share a grilled fish (heals 30%).' },
  farmer: { label: '🌾 Help with the harvest', price: 0, coins: 80, xp: 40, done: 'A morning in the fields. Sore back, full pockets.' },
  bard: { label: '📜 Make a song about my deeds', price: 0, xp: 60, effect: 'luck', done: 'Your legend spreads! 30% more XP for two minutes.' },
  guard: { label: '🛡 Teach me the guard’s stance', price: 0, proficiency: 150, effect: 'guard', done: 'Feet apart, shield up. You take 30% less damage for two minutes.' },
  merchant: { label: '💎 Trade coins for a crystal (🪙300)', price: 300, crystals: 1, done: 'A fair deal, for once. One 💠 crystal.' },
  explorer: { label: '🗺 Let me copy your map', price: 0, proficiency: 100, effect: 'reveal', done: 'They sketch a far island onto your map.' },
  scholar: { label: '📖 Give me a lesson', price: 0, proficiency: 500, done: 'An hour of monster lore. +500 ✦ proficiency.' },
  chef: { label: '🍽 Cook me your special (🪙40)', price: 40, effect: 'fullheal', done: 'The chef’s special! Fully healed and stronger for a minute.' },
  child: { label: '🏃 Play tag!', price: 0, xp: 30, effect: 'speed', done: 'Tag, you’re it! All that running makes you 40% faster for a minute and a half.' },
  elder: { label: '🙏 Ask for a blessing', price: 0, proficiency: 120, effect: 'regen', done: 'The elder’s blessing: you heal a little every second for two minutes.' },
  miner: { label: '⛏ Dig with me', price: 0, coins: 110, done: 'Hours underground. You found a vein of silver ore and sold it.' },
  gardener: { label: '🌻 Plant a healing flower', price: 0, effect: 'totem', done: 'A healing flower blooms where you stand. Stay close to heal.' },
  sailor: { label: '🌊 Teach me the tides', price: 0, xp: 40, effect: 'swim', done: 'Kick with the current! You swim 80% faster for three minutes.' },
  painter: { label: '🖼 Paint my portrait', price: 0, xp: 200, done: 'A fine portrait. You look heroic. +200 XP.' },
  hunter: { label: '🐾 Track a monster for me', price: 0, proficiency: 80, effect: 'track', done: '' },
  hermit: { label: '🧘 Meditate with me', price: 0, proficiency: 200, effect: 'stamina', done: 'Calm mind, full wings. Your flight stamina is full.' },
  traveller: { label: '🧳 Tell me about a far island', price: 0, xp: 50, effect: 'island', done: '' },
  inventor: { label: '🔧 Let me try a gadget', price: 0, effect: 'jump', done: 'Spring boots! You jump much higher for two minutes.' },
  dancer: { label: '💃 Dance with me', price: 0, xp: 40, effect: 'power', done: 'Step, spin, strike! You hit 25% harder for a minute and a half.' },
  baker: { label: '🥐 Help bake the morning bread', price: 0, coins: 50, effect: 'heal', done: 'Warm bread for your trouble (heals 30%) and a few coins.' },
};
export const serviceKey = (personId: string, day: number) => `svc:${personId}:${day}`;
export const serviceOf = (p: Person): Service | null => (p.role === 'master' ? null : SERVICES[p.role]);

// ----- more things to talk about, different for every islander -----
const STORIES: Record<Role, string[]> = {
  fisher: ['My grandmother taught me to tie knots before I could walk.', 'I once sailed three islands chasing one silver fish. Worth it.'],
  farmer: ['These fields were rocks when my father came here. Now look at them.', 'I grow the biggest pumpkins on the island. Ask anyone.'],
  bard: ['I’ve played in every tavern from here to the sunset. Some twice. Some were not happy about it.', 'I write a new song every day. Most of them are about the sea.'],
  guard: ['Twelve years on watch. Never missed a shift. Well, once. There was cake.', 'I joined the guard after a monster ate my hat. Never again.'],
  merchant: ['I started with one apple. Traded it up to a ship. Then the ship sank.', 'Every coin has a story. Most of them are boring.'],
  explorer: ['I mapped half these islands myself, with a stick and a lot of patience.', 'Every island has something strange about it. Every single one.'],
  scholar: ['I study the shards of the Time Crystal. Each one hums a different note.', 'I’ve read every book on this island. All four of them.'],
  chef: ['I cooked for a king once. He asked for seconds. Then thirds.', 'The secret is butter. It’s always butter.'],
  child: ['I’m seven and three quarters! Almost eight!', 'I found a shiny rock today. It’s my best friend now.'],
  elder: ['I’ve watched this town grow from three huts.', 'When I was young, the monsters were bigger. Or I was smaller.'],
  miner: ['I can tell rock by its taste. Don’t ask how I learned.', 'Deepest tunnel I ever dug went all the way under the sea.'],
  gardener: ['Every plant here has a name. That one is Gerald.', 'Flowers heal more than the eyes, you know. Ask the healers.'],
  sailor: ['Born on a boat, I was. Land still makes me dizzy.', 'I’ve crossed the great sea forty times. Lost my hat thirty-nine.'],
  painter: ['I paint what I see. Mostly I see monsters, lately.', 'My best painting is of a sunset I made up.'],
  hunter: ['I know every monster by its footprint.', 'I track them, I don’t hunt them. Not always.'],
  hermit: ['I came out here for the quiet. Then you showed up.', 'I talk to the trees. They’re good listeners.'],
  traveller: ['I’ve slept on twenty islands this year.', 'Home is wherever my boots are.'],
  inventor: ['My last invention exploded. My next one will explode less.', 'I’m building a flying machine. It flies down very well so far.'],
  dancer: ['I dance to keep the rain away. It mostly works.', 'Every island has its own dance. I know all of them.'],
  baker: ['I bake four hundred loaves a day. My arms are very strong.', 'The trick is waking up before the sun. And the birds.'],
};
const JOKES = ['Why did the slime cross the road? It was too sticky to stay.', 'What do you call a crystal that tells jokes? A gem-dian.', 'I’d tell you a joke about the mist, but you wouldn’t see it coming.', 'What’s a pirate’s favourite letter? The sea.', 'Why don’t dragons tell secrets? They always blow them.', 'How does a mountain hide? It peaks around corners.'];
const FAVOURITE = ['the sound of waves at night', 'warm bread with honey', 'the view from the top of a landmark', 'a long nap in the sun', 'the first fish of the morning', 'a good song by the fire', 'when the boats come in', 'snow on the mountains'];
export function storyOf(p: Person): string {
  if (p.role === 'master') return p.lines[0];
  const s = STORIES[p.role];
  return s[hashText(p.id) % s.length];
}
export const jokeOf = (p: Person, day: number) => JOKES[hashText(`${p.id}:${day}:j`) % JOKES.length];
export const favouriteOf = (p: Person) => `My favourite thing in the whole world? ${FAVOURITE[hashText(`${p.id}:f`) % FAVOURITE.length].replace(/^./, (c) => c.toUpperCase())}.`;
export { hashText };
