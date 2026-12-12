// Regnum (Latin: "kingdom"). Rule your own kingdom: build on your land, put your people to work, fill your backpack,
// delve into the mines, step through portals, fight bandits and raiders, raid rivals, join an alliance, and win Glory
// that counts in the divisions. Every rule lives here (pure functions), shared by the server and the screen.

export type Res = 'wood' | 'stone' | 'ore' | 'gold' | 'food' | 'gems' | 'mana' | 'crowns';
export const RESOURCES: { id: Res; name: string; icon: string }[] = [
  { id: 'food', name: 'Food', icon: '🌾' },
  { id: 'wood', name: 'Wood', icon: '🪵' },
  { id: 'stone', name: 'Stone', icon: '🪨' },
  { id: 'ore', name: 'Iron ore', icon: '⛓' },
  { id: 'gold', name: 'Gold', icon: '🪙' },
  { id: 'gems', name: 'Gems', icon: '💎' },
  { id: 'mana', name: 'Mana', icon: '✨' },
  { id: 'crowns', name: 'Crowns', icon: '👑' }, // the currency for hiring people
];
export type Bag = Partial<Record<Res, number>>;

// ----- people -----
export type Job = 'farmer' | 'woodcutter' | 'quarrier' | 'miner' | 'merchant' | 'crafter' | 'soldier' | 'mage';
export const JOBS: { id: Job; name: string; icon: string; blurb: string }[] = [
  { id: 'farmer', name: 'Farmers', icon: '👩‍🌾', blurb: 'Work the farms.' },
  { id: 'woodcutter', name: 'Woodcutters', icon: '🪓', blurb: 'Work the lumber camps.' },
  { id: 'quarrier', name: 'Quarriers', icon: '🪨', blurb: 'Work the quarries.' },
  { id: 'miner', name: 'Miners', icon: '⛏', blurb: 'Work the mines: ore, and now and then a gem.' },
  { id: 'merchant', name: 'Merchants', icon: '💰', blurb: 'Run the markets for gold.' },
  { id: 'crafter', name: 'Crafters', icon: '🔨', blurb: 'Make goods in the workshop (gold), and let you craft better things.' },
  { id: 'soldier', name: 'Soldiers', icon: '🛡', blurb: 'Defend the kingdom and march with you. Need barracks.' },
  { id: 'mage', name: 'Mages', icon: '🔮', blurb: 'Gather mana in the mage tower.' },
];
export const FOOD_PER_PERSON = 1.5; // an hour
// People: houses give them somewhere to live, but you hire each one with Crowns. Each new hire costs a little more.
export const hireCost = (citizens: number) => 4 + citizens * 2;
export const START_CROWNS = 10;
export const START_CITIZENS = 3;

// ----- buildings -----
export type BuildingId = 'house' | 'farm' | 'lumber' | 'quarry' | 'mine' | 'market' | 'workshop' | 'barracks' | 'wall' | 'tower' | 'storehouse' | 'portal';
export interface BuildingDef {
  id: BuildingId;
  name: string;
  icon: string;
  blurb: string;
  cost: Bag; // for level 1; each level costs more
  makes?: Res; // what it produces
  rate?: number; // an hour, per level, with its workers in place
  job?: Job; // who works it (1 per level)
  max: number; // most of this kind on your land
}
export const BUILDINGS: BuildingDef[] = [
  { id: 'house', name: 'House', icon: '🏠', blurb: 'Room for 4 more people a level.', cost: { wood: 40, stone: 20 }, max: 12 },
  { id: 'farm', name: 'Farm', icon: '🌾', blurb: 'Grows food. Everybody eats!', cost: { wood: 30 }, makes: 'food', rate: 30, job: 'farmer', max: 8 },
  { id: 'lumber', name: 'Lumber camp', icon: '🪓', blurb: 'Cuts wood.', cost: { wood: 20, food: 10 }, makes: 'wood', rate: 28, job: 'woodcutter', max: 6 },
  { id: 'quarry', name: 'Quarry', icon: '🪨', blurb: 'Cuts stone.', cost: { wood: 35 }, makes: 'stone', rate: 22, job: 'quarrier', max: 6 },
  { id: 'mine', name: 'Mine', icon: '⛰', blurb: 'Digs iron ore, and its level is how deep you can delve.', cost: { wood: 60, stone: 40 }, makes: 'ore', rate: 14, job: 'miner', max: 4 },
  { id: 'market', name: 'Market', icon: '🏪', blurb: 'Trades for gold, and earns a few Crowns.', cost: { wood: 60, stone: 30 }, makes: 'gold', rate: 18, job: 'merchant', max: 4 },
  { id: 'workshop', name: 'Workshop', icon: '🔨', blurb: 'Where crafters make things. Its level unlocks better recipes.', cost: { wood: 80, stone: 40, ore: 10 }, makes: 'gold', rate: 8, job: 'crafter', max: 2 },
  { id: 'barracks', name: 'Barracks', icon: '⚔', blurb: 'Room for 5 soldiers a level.', cost: { wood: 80, stone: 60, ore: 20 }, max: 3 },
  { id: 'wall', name: 'Wall', icon: '🧱', blurb: 'Defence against raiders and rivals.', cost: { stone: 80 }, max: 4 },
  { id: 'tower', name: 'Mage tower', icon: '🔮', blurb: 'Mages gather mana here.', cost: { wood: 60, stone: 80, gems: 2 }, makes: 'mana', rate: 6, job: 'mage', max: 2 },
  { id: 'storehouse', name: 'Storehouse', icon: '📦', blurb: 'Keep more of everything.', cost: { wood: 70, stone: 50 }, max: 3 },
  { id: 'portal', name: 'Portal gate', icon: '🌀', blurb: 'Opens the way to other realms (you still need a key).', cost: { stone: 150, ore: 60, gems: 6, mana: 30 }, max: 1 },
];
export const BUILDING_BY_ID = new Map(BUILDINGS.map((b) => [b.id, b]));
export const MAX_LEVEL = 10;
export const LAND = 36; // a 6 × 6 land
export const costOf = (b: BuildingDef, level: number): Bag => Object.fromEntries(Object.entries(b.cost).map(([r, n]) => [r, Math.round((n as number) * Math.pow(1.6, level - 1))])) as Bag;

// ----- the backpack -----
export type Slot = 'weapon' | 'armor' | 'tool' | 'trinket';
export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  kind: 'weapon' | 'armor' | 'tool' | 'trinket' | 'potion' | 'food' | 'material' | 'key';
  atk?: number;
  def?: number;
  hp?: number; // heals in a fight (potion, food)
  dig?: number; // pickaxe tier
  luck?: number; // more loot
  blurb: string;
}
export const ITEMS: ItemDef[] = [
  // materials
  { id: 'plank', name: 'Plank', icon: '🪵', kind: 'material', blurb: 'Sawn wood.' },
  { id: 'brick', name: 'Brick', icon: '🧱', kind: 'material', blurb: 'Fired stone.' },
  { id: 'ironbar', name: 'Iron bar', icon: '🔩', kind: 'material', blurb: 'Smelted iron.' },
  { id: 'cutgem', name: 'Cut gem', icon: '💠', kind: 'material', blurb: 'A gem, polished.' },
  { id: 'leather', name: 'Leather', icon: '🟫', kind: 'material', blurb: 'From hunting bandits’ supplies.' },
  { id: 'manacrystal', name: 'Mana crystal', icon: '🔷', kind: 'material', blurb: 'Mana, solid.' },
  { id: 'embercore', name: 'Ember core', icon: '🔥', kind: 'material', blurb: 'From the Ember Realm.' },
  { id: 'frostshard', name: 'Frost shard', icon: '❄️', kind: 'material', blurb: 'From the Frost Realm.' },
  { id: 'shadowessence', name: 'Shadow essence', icon: '🌑', kind: 'material', blurb: 'From the Shadow Realm.' },
  { id: 'skyfeather', name: 'Sky feather', icon: '🪶', kind: 'material', blurb: 'From the Sky Realm.' },
  { id: 'dragonscale', name: 'Dragon scale', icon: '🐉', kind: 'material', blurb: 'From the deepest mines and realm bosses.' },
  { id: 'mithril', name: 'Mithril ore', icon: '⚪', kind: 'material', blurb: 'Only in the deep mines.' },
  // tools
  { id: 'woodpick', name: 'Wooden pickaxe', icon: '⛏', kind: 'tool', dig: 1, blurb: 'Delve to depth 3.' },
  { id: 'ironpick', name: 'Iron pickaxe', icon: '⛏', kind: 'tool', dig: 2, blurb: 'Delve to depth 6.' },
  { id: 'mithrilpick', name: 'Mithril pickaxe', icon: '⛏', kind: 'tool', dig: 3, blurb: 'Delve to depth 10.' },
  // weapons
  { id: 'club', name: 'Club', icon: '🏏', kind: 'weapon', atk: 4, blurb: 'Better than fists.' },
  { id: 'spear', name: 'Spear', icon: '🔱', kind: 'weapon', atk: 9, blurb: 'Keeps them at a distance.' },
  { id: 'sword', name: 'Iron sword', icon: '🗡', kind: 'weapon', atk: 14, blurb: 'A soldier’s blade.' },
  { id: 'bow', name: 'Longbow', icon: '🏹', kind: 'weapon', atk: 16, blurb: 'Strike first.' },
  { id: 'crystalblade', name: 'Crystal blade', icon: '⚔', kind: 'weapon', atk: 26, blurb: 'Gem-forged.' },
  { id: 'flamestaff', name: 'Flame staff', icon: '🪄', kind: 'weapon', atk: 34, blurb: 'Burns with ember cores.' },
  { id: 'frostbrand', name: 'Frostbrand', icon: '🗡', kind: 'weapon', atk: 40, blurb: 'Cold steel, literally.' },
  { id: 'voidedge', name: 'Void edge', icon: '🌘', kind: 'weapon', atk: 52, blurb: 'Cut from shadow.' },
  // armour
  { id: 'leatherarmor', name: 'Leather armour', icon: '🦺', kind: 'armor', def: 4, hp: 0, blurb: 'Light and simple.' },
  { id: 'ironarmor', name: 'Iron armour', icon: '🛡', kind: 'armor', def: 10, blurb: 'Heavy and safe.' },
  { id: 'gemarmor', name: 'Gem-studded armour', icon: '💠', kind: 'armor', def: 16, blurb: 'Pretty AND protective.' },
  { id: 'dragonarmor', name: 'Dragonscale armour', icon: '🐉', kind: 'armor', def: 26, blurb: 'Nothing gets through.' },
  // trinkets
  { id: 'luckycoin', name: 'Lucky coin', icon: '🪙', kind: 'trinket', luck: 0.15, blurb: '15% more loot.' },
  { id: 'banner', name: 'War banner', icon: '🚩', kind: 'trinket', atk: 6, def: 4, blurb: 'Your soldiers fight harder.' },
  { id: 'skycharm', name: 'Sky charm', icon: '🪶', kind: 'trinket', luck: 0.3, def: 6, blurb: '30% more loot, and a little lighter on your feet.' },
  { id: 'warhorn', name: 'War horn', icon: '📯', kind: 'trinket', atk: 12, blurb: 'Your whole army charges harder.' },
  // potions and food
  { id: 'bread', name: 'Bread', icon: '🍞', kind: 'food', hp: 25, blurb: 'Eaten in a fight when you’re hurt.' },
  { id: 'stew', name: 'Stew', icon: '🍲', kind: 'food', hp: 45, blurb: 'A proper meal.' },
  { id: 'honeycake', name: 'Honey cake', icon: '🍯', kind: 'food', hp: 35, blurb: 'Sweet, and it keeps for ages.' },
  { id: 'pie', name: 'Meat pie', icon: '🥧', kind: 'food', hp: 60, blurb: 'Fills you right up.' },
  { id: 'potion', name: 'Healing potion', icon: '🧪', kind: 'potion', hp: 80, blurb: 'Drunk in a fight when you’re hurt.' },
  { id: 'elixir', name: 'Great elixir', icon: '⚗️', kind: 'potion', hp: 160, blurb: 'A full recovery, nearly.' },
  // portal keys
  { id: 'emberkey', name: 'Ember key', icon: '🗝', kind: 'key', blurb: 'Opens the portal to the Ember Realm.' },
  { id: 'frostkey', name: 'Frost key', icon: '🗝', kind: 'key', blurb: 'Opens the portal to the Frost Realm.' },
  { id: 'shadowkey', name: 'Shadow key', icon: '🗝', kind: 'key', blurb: 'Opens the portal to the Shadow Realm.' },
  { id: 'skykey', name: 'Sky key', icon: '🗝', kind: 'key', blurb: 'Opens the portal to the Sky Realm.' },
];
export const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const BACKPACK_SLOTS = 40; // different things you can carry
export const STACK = 99;

// ----- recipes: crafters make these in the workshop -----
export interface Recipe {
  id: string; // the item it makes
  needs: Bag;
  items?: Record<string, number>; // items it uses up
  workshop: number; // workshop level needed
  makes?: number;
}
export const RECIPES: Recipe[] = [
  { id: 'plank', needs: { wood: 10 }, workshop: 1, makes: 2 },
  { id: 'brick', needs: { stone: 10 }, workshop: 1, makes: 2 },
  { id: 'ironbar', needs: { ore: 8, wood: 4 }, workshop: 1 },
  { id: 'cutgem', needs: { gems: 1, gold: 10 }, workshop: 2 },
  { id: 'manacrystal', needs: { mana: 15 }, workshop: 2 },
  { id: 'bread', needs: { food: 15 }, workshop: 1, makes: 2 },
  { id: 'stew', needs: { food: 30 }, items: { plank: 1 }, workshop: 2 },
  { id: 'potion', needs: { food: 20, mana: 10 }, workshop: 2 },
  { id: 'honeycake', needs: { food: 25, gold: 5 }, workshop: 1 },
  { id: 'pie', needs: { food: 40 }, items: { leather: 1 }, workshop: 2 },
  { id: 'warhorn', needs: { gold: 120 }, items: { ironbar: 2, leather: 2 }, workshop: 3 },
  { id: 'elixir', needs: { mana: 30, gems: 1 }, items: { potion: 2 }, workshop: 4 },
  { id: 'woodpick', needs: { wood: 20 }, items: { plank: 2 }, workshop: 1 },
  { id: 'ironpick', needs: {}, items: { ironbar: 4, plank: 2 }, workshop: 2 },
  { id: 'mithrilpick', needs: { gold: 200 }, items: { mithril: 4, ironbar: 4 }, workshop: 4 },
  { id: 'club', needs: { wood: 15 }, workshop: 1 },
  { id: 'spear', needs: { wood: 10 }, items: { ironbar: 1, plank: 1 }, workshop: 1 },
  { id: 'sword', needs: {}, items: { ironbar: 3, leather: 1 }, workshop: 2 },
  { id: 'bow', needs: { wood: 30 }, items: { plank: 3, leather: 1 }, workshop: 2 },
  { id: 'crystalblade', needs: { gold: 80 }, items: { ironbar: 3, cutgem: 2 }, workshop: 3 },
  { id: 'flamestaff', needs: { mana: 40 }, items: { embercore: 3, plank: 2 }, workshop: 3 },
  { id: 'frostbrand', needs: { gold: 120 }, items: { frostshard: 3, ironbar: 3 }, workshop: 4 },
  { id: 'voidedge', needs: { mana: 80 }, items: { shadowessence: 4, mithril: 2 }, workshop: 5 },
  { id: 'leatherarmor', needs: {}, items: { leather: 3 }, workshop: 1 },
  { id: 'ironarmor', needs: {}, items: { ironbar: 5, leather: 2 }, workshop: 2 },
  { id: 'gemarmor', needs: { gold: 100 }, items: { ironarmor: 1, cutgem: 3 }, workshop: 3 },
  { id: 'dragonarmor', needs: { gold: 300 }, items: { dragonscale: 4, ironbar: 4 }, workshop: 5 },
  { id: 'luckycoin', needs: { gold: 150, gems: 1 }, workshop: 2 },
  { id: 'banner', needs: { gold: 60 }, items: { leather: 2, plank: 2 }, workshop: 2 },
  { id: 'skycharm', needs: { mana: 50 }, items: { skyfeather: 3, cutgem: 1 }, workshop: 4 },
  { id: 'emberkey', needs: { mana: 25 }, items: { manacrystal: 1, ironbar: 1 }, workshop: 2 },
  { id: 'frostkey', needs: { mana: 35 }, items: { manacrystal: 2, embercore: 1 }, workshop: 3 },
  { id: 'shadowkey', needs: { mana: 50 }, items: { manacrystal: 2, frostshard: 2 }, workshop: 4 },
  { id: 'skykey', needs: { mana: 70 }, items: { manacrystal: 3, shadowessence: 2 }, workshop: 5 },
];
export const RECIPE_BY_ID = new Map(RECIPES.map((r) => [r.id, r]));

// ----- your kingdom -----
export interface Plot {
  b: BuildingId;
  lv: number;
}
export interface Kingdom {
  name: string;
  banner: string; // an emoji
  at: number; // when it was last brought up to date (ms)
  res: Record<Res, number>;
  land: (Plot | null)[]; // LAND plots
  jobs: Record<Job, number>;
  bag: Record<string, number>; // the backpack: item id → how many
  gear: Partial<Record<Slot, string>>;
  hp: number; // the ruler's health
  log: string[]; // what happened lately
  glory: number; // all-time
  wins: number;
  shieldUntil: number; // safe from rival raids until
  attacksDay: number;
  attacksToday: number;
  bestDepth: number;
  realms: string[]; // realms cleared
  citizens: number; // the people you've hired
}
export const START_NAME = 'New Kingdom';
export function newKingdom(now: number, name = START_NAME): Kingdom {
  const land: (Plot | null)[] = Array(LAND).fill(null);
  land[14] = { b: 'house', lv: 1 };
  land[15] = { b: 'farm', lv: 1 };
  land[20] = { b: 'lumber', lv: 1 };
  land[21] = { b: 'quarry', lv: 1 };
  return {
    name,
    banner: '🏰',
    at: now,
    res: { wood: 120, stone: 80, ore: 0, gold: 50, food: 100, gems: 0, mana: 0, crowns: START_CROWNS },
    land,
    jobs: { farmer: 1, woodcutter: 1, quarrier: 1, miner: 0, merchant: 0, crafter: 0, soldier: 0, mage: 0 },
    bag: { bread: 3, club: 1 },
    gear: { weapon: 'club' },
    hp: 100,
    log: ['👑 Your kingdom is founded!'],
    glory: 0,
    wins: 0,
    shieldUntil: now + 24 * 3600_000, // a day of peace to start
    attacksDay: 0,
    attacksToday: 0,
    bestDepth: 0,
    realms: [],
    citizens: START_CITIZENS,
  };
}

const levelsOf = (k: Kingdom, b: BuildingId) => k.land.filter((p) => p?.b === b).reduce((n, p) => n + (p?.lv ?? 0), 0);
const countOf = (k: Kingdom, b: BuildingId) => k.land.filter((p) => p?.b === b).length;
export const buildingLevels = levelsOf;
// room for people (from houses), and the people you've actually hired
export const housing = (k: Kingdom) => 3 + levelsOf(k, 'house') * 4;
export const population = (k: Kingdom) => Math.min(k.citizens ?? START_CITIZENS, housing(k));
export const employed = (k: Kingdom) => Object.values(k.jobs).reduce((n, v) => n + v, 0);
export const soldierRoom = (k: Kingdom) => levelsOf(k, 'barracks') * 5;
export const workshopLevel = (k: Kingdom) => Math.max(0, ...k.land.filter((p) => p?.b === 'workshop').map((p) => p!.lv));
export const mineDepth = (k: Kingdom) => Math.min(10, levelsOf(k, 'mine'));
export const portalLevel = (k: Kingdom) => Math.max(0, ...k.land.filter((p) => p?.b === 'portal').map((p) => p!.lv));
export const storeCap = (k: Kingdom) => 600 + levelsOf(k, 'storehouse') * 900 + levelsOf(k, 'house') * 40;
const MAX_LOG = 30;
const say = (k: Kingdom, line: string) => {
  k.log = [line, ...k.log].slice(0, MAX_LOG);
};

// What you make an hour, with the people you have in each job.
export function production(k: Kingdom): Record<Res, number> {
  const out: Record<Res, number> = { wood: 0, stone: 0, ore: 0, gold: 0, food: 0, gems: 0, mana: 0, crowns: 0 };
  for (const def of BUILDINGS) {
    if (!def.makes || !def.rate || !def.job) continue;
    const levels = levelsOf(k, def.id);
    if (!levels) continue;
    const staffed = Math.min(1, k.jobs[def.job] / levels);
    out[def.makes] += def.rate * levels * (0.25 + 0.75 * staffed); // even an empty farm grows a little
  }
  out.gems += levelsOf(k, 'mine') * 0.08 * Math.min(1, k.jobs.miner / Math.max(1, levelsOf(k, 'mine')));
  out.crowns += levelsOf(k, 'market') * 0.4 * Math.min(1, k.jobs.merchant / Math.max(1, levelsOf(k, 'market')));
  out.food -= population(k) * FOOD_PER_PERSON;
  return out;
}

// Bring the kingdom up to now: production for the time away (at most 12 hours), people eat, raiders may come.
export const MAX_AWAY_H = 12;
export function advance(k: Kingdom, now: number, random: () => number = Math.random): void {
  const hours = Math.min(MAX_AWAY_H, Math.max(0, (now - k.at) / 3600_000));
  k.at = now;
  if (hours <= 0) return;
  const rate = production(k);
  const cap = storeCap(k);
  const starving = k.res.food + rate.food * hours < 0;
  for (const r of RESOURCES) {
    const add = rate[r.id] * hours * (starving && r.id !== 'food' ? 0.5 : 1);
    k.res[r.id] = Math.max(0, r.id === 'crowns' ? k.res[r.id] + add : Math.min(r.id === 'gems' || r.id === 'mana' ? cap / 4 : cap, k.res[r.id] + add));
  }
  if (starving) say(k, '🍞 Food ran out! Your people worked at half pace. Build farms and put farmers on them.');
  k.hp = Math.min(maxHp(k), k.hp + hours * 30);
  // raiders: now and then while you were away
  if (hours >= 1 && random() < Math.min(0.5, hours * 0.06)) raiders(k, random);
}

// ----- strength -----
export const gearOf = (k: Kingdom, slot: Slot) => (k.gear[slot] ? ITEM_BY_ID.get(k.gear[slot]!) : undefined);
export const maxHp = (k: Kingdom) => 100 + levelsOf(k, 'house') * 6 + (gearOf(k, 'armor')?.def ?? 0) * 3;
export function attackOf(k: Kingdom): number {
  return 6 + (gearOf(k, 'weapon')?.atk ?? 0) + (gearOf(k, 'trinket')?.atk ?? 0);
}
export function defenceOf(k: Kingdom): number {
  return 2 + (gearOf(k, 'armor')?.def ?? 0) + (gearOf(k, 'trinket')?.def ?? 0);
}
export const armyOf = (k: Kingdom) => Math.min(k.jobs.soldier, soldierRoom(k)) * (8 + (gearOf(k, 'trinket')?.id === 'banner' ? 3 : 0));
export const wallOf = (k: Kingdom) => levelsOf(k, 'wall') * 30;
// one number for how strong a kingdom is (leaderboard, raids)
export function powerOf(k: Kingdom): number {
  const buildings = k.land.reduce((n, p) => n + (p ? p.lv * 10 : 0), 0);
  return Math.round(buildings + attackOf(k) * 4 + defenceOf(k) * 3 + armyOf(k) + wallOf(k) + population(k) * 2);
}
export const defencePower = (k: Kingdom) => Math.round(wallOf(k) + armyOf(k) * 1.4 + defenceOf(k) * 3 + attackOf(k));

// ----- fights: you and your army against an enemy, round by round -----
export interface Enemy {
  name: string;
  icon: string;
  hp: number;
  atk: number;
  def: number;
}
export interface FightResult {
  won: boolean;
  rounds: string[];
  hpLeft: number;
}
export function fight(k: Kingdom, enemy: Enemy, random: () => number = Math.random, withArmy = true): FightResult {
  let hp = k.hp;
  let foe = enemy.hp;
  const atk = attackOf(k) + (withArmy ? armyOf(k) * 0.35 : 0);
  const def = defenceOf(k);
  const rounds: string[] = [];
  for (let round = 1; round <= 20 && hp > 0 && foe > 0; round++) {
    const hit = Math.max(1, Math.round(atk * (0.8 + random() * 0.4) - enemy.def * 0.5));
    foe -= hit;
    let line = `Round ${round}: you hit ${enemy.name} for ${hit}`;
    if (foe > 0) {
      const back = Math.max(1, Math.round(enemy.atk * (0.8 + random() * 0.4) - def * 0.6));
      hp -= back;
      line += `, it hits back for ${back}`;
      // eat or drink when badly hurt
      if (hp < maxHp(k) * 0.35) {
        const heal = ['elixir', 'potion', 'pie', 'stew', 'honeycake', 'bread'].find((id) => (k.bag[id] ?? 0) > 0);
        if (heal) {
          k.bag[heal]--;
          if (!k.bag[heal]) delete k.bag[heal];
          const amount = ITEM_BY_ID.get(heal)!.hp ?? 0;
          hp = Math.min(maxHp(k), hp + amount);
          line += ` (you use ${ITEM_BY_ID.get(heal)!.icon} ${ITEM_BY_ID.get(heal)!.name}: +${amount})`;
        }
      }
    }
    rounds.push(line + '.');
  }
  k.hp = Math.max(1, Math.round(hp));
  return { won: foe <= 0 && hp > 0, rounds, hpLeft: k.hp };
}

// ----- loot -----
const luckOf = (k: Kingdom) => 1 + (gearOf(k, 'trinket')?.luck ?? 0);
function addItem(k: Kingdom, id: string, n = 1): boolean {
  if (!ITEM_BY_ID.has(id)) return false;
  if (!(id in k.bag) && Object.keys(k.bag).length >= BACKPACK_SLOTS) return false;
  k.bag[id] = Math.min(STACK, (k.bag[id] ?? 0) + n);
  return true;
}
function addRes(k: Kingdom, bag: Bag) {
  const cap = storeCap(k);
  for (const [r, n] of Object.entries(bag)) k.res[r as Res] = r === 'crowns' ? k.res[r as Res] + (n ?? 0) : Math.min(r === 'gems' || r === 'mana' ? cap / 4 : cap, k.res[r as Res] + (n ?? 0));
}
const describe = (bag: Bag, items: Record<string, number> = {}) =>
  [...Object.entries(bag).filter(([, n]) => n).map(([r, n]) => `${RESOURCES.find((x) => x.id === r)!.icon}${Math.round(n!)}`), ...Object.entries(items).map(([id, n]) => `${ITEM_BY_ID.get(id)?.icon}${ITEM_BY_ID.get(id)?.name}${n > 1 ? ` ×${n}` : ''}`)].join(' ');

// ----- what you can do -----
export type Outcome = { ok: true; message: string; glory: number; fight?: FightResult } | { ok: false; error: string };
const no = (error: string): Outcome => ({ ok: false, error });
export const canPay = (k: Kingdom, bag: Bag) => Object.entries(bag).every(([r, n]) => k.res[r as Res] >= (n ?? 0));
const pay = (k: Kingdom, bag: Bag) => {
  for (const [r, n] of Object.entries(bag)) k.res[r as Res] -= n ?? 0;
};
const needText = (bag: Bag) => describe(bag);

export function build(k: Kingdom, plot: number, building: BuildingId): Outcome {
  const def = BUILDING_BY_ID.get(building);
  if (!def || plot < 0 || plot >= LAND || !Number.isInteger(plot)) return no('You can’t build that there.');
  if (k.land[plot]) return no('Something is already built there.');
  if (countOf(k, building) >= def.max) return no(`You can have ${def.max} ${def.name.toLowerCase()}s at most.`);
  const cost = costOf(def, 1);
  if (!canPay(k, cost)) return no(`A ${def.name} needs ${needText(cost)}.`);
  pay(k, cost);
  k.land[plot] = { b: building, lv: 1 };
  say(k, `${def.icon} Built a ${def.name}.`);
  return { ok: true, message: `${def.icon} Built a ${def.name}!`, glory: 2 };
}
export function upgrade(k: Kingdom, plot: number): Outcome {
  const p = k.land[plot];
  if (!p) return no('Nothing to upgrade there.');
  const def = BUILDING_BY_ID.get(p.b)!;
  if (p.lv >= MAX_LEVEL) return no(`Your ${def.name} is as big as it gets.`);
  const cost = costOf(def, p.lv + 1);
  if (!canPay(k, cost)) return no(`Level ${p.lv + 1} needs ${needText(cost)}.`);
  pay(k, cost);
  p.lv++;
  say(k, `${def.icon} ${def.name} is now level ${p.lv}.`);
  return { ok: true, message: `${def.icon} ${def.name} → level ${p.lv}!`, glory: 2 + p.lv };
}
export function demolish(k: Kingdom, plot: number): Outcome {
  const p = k.land[plot];
  if (!p) return no('Nothing there.');
  k.land[plot] = null;
  fixJobs(k);
  return { ok: true, message: `Cleared the ${BUILDING_BY_ID.get(p.b)!.name}.`, glory: 0 };
}
// nobody works more jobs than there are people, and no more soldiers than the barracks hold
function fixJobs(k: Kingdom) {
  k.jobs.soldier = Math.min(k.jobs.soldier, soldierRoom(k));
  let over = employed(k) - population(k);
  for (const j of ['mage', 'crafter', 'merchant', 'miner', 'soldier', 'quarrier', 'woodcutter', 'farmer'] as Job[]) {
    while (over > 0 && k.jobs[j] > 0) {
      k.jobs[j]--;
      over--;
    }
  }
}
export function assign(k: Kingdom, jobs: Partial<Record<Job, number>>): Outcome {
  const next = { ...k.jobs };
  for (const j of JOBS) {
    const n = Math.floor(Number(jobs[j.id] ?? next[j.id]));
    if (!Number.isFinite(n) || n < 0) return no('That isn’t a number of people.');
    next[j.id] = n;
  }
  if (Object.values(next).reduce((a, b) => a + b, 0) > population(k)) return no(`You only have ${population(k)} people. Hire more with Crowns (and build houses for them).`);
  if (next.soldier > soldierRoom(k)) return no(`Your barracks hold ${soldierRoom(k)} soldiers.`);
  k.jobs = next;
  return { ok: true, message: 'Jobs given out.', glory: 0 };
}
export function hire(k: Kingdom, count = 1): Outcome {
  const n = Math.max(1, Math.min(10, Math.floor(count)));
  let cost = 0;
  for (let i = 0; i < n; i++) cost += hireCost(k.citizens + i);
  if (k.citizens + n > housing(k)) return no(`Your houses have room for ${housing(k)} people. Build or upgrade houses first.`);
  if (k.res.crowns < cost) return no(`Hiring ${n === 1 ? 'someone' : `${n} people`} costs 👑${cost}. You have 👑${Math.floor(k.res.crowns)}.`);
  k.res.crowns -= cost;
  k.citizens += n;
  say(k, `👑 ${n === 1 ? 'A new person joins' : `${n} new people join`} your kingdom.`);
  return { ok: true, message: `👑 Hired ${n === 1 ? 'one person' : `${n} people`} for 👑${cost}. Give them a job!`, glory: n };
}
export function craft(k: Kingdom, id: string, times = 1): Outcome {
  const r = RECIPE_BY_ID.get(id);
  const item = ITEM_BY_ID.get(id);
  if (!r || !item) return no('Nobody knows how to make that.');
  if (workshopLevel(k) < r.workshop) return no(`That needs a level ${r.workshop} workshop.`);
  if (k.jobs.crafter < 1) return no('Put at least one person to work as a crafter.');
  const n = Math.max(1, Math.min(10, Math.floor(times)));
  for (let i = 0; i < n; i++) {
    if (!canPay(k, r.needs) || Object.entries(r.items ?? {}).some(([it, c]) => (k.bag[it] ?? 0) < c)) {
      if (i === 0) return no(`${item.name} needs ${describe(r.needs, r.items)}.`);
      break;
    }
    if (!(id in k.bag) && Object.keys(k.bag).length >= BACKPACK_SLOTS) return no('Your backpack is full.');
    pay(k, r.needs);
    for (const [it, c] of Object.entries(r.items ?? {})) {
      k.bag[it] -= c;
      if (k.bag[it] <= 0) delete k.bag[it];
    }
    addItem(k, id, r.makes ?? 1);
  }
  return { ok: true, message: `🔨 Your crafters made ${item.icon} ${item.name}.`, glory: 1 };
}
export function equip(k: Kingdom, id: string | null, slot: Slot): Outcome {
  if (id === null) {
    delete k.gear[slot];
    return { ok: true, message: 'Taken off.', glory: 0 };
  }
  const item = ITEM_BY_ID.get(id);
  if (!item || !(k.bag[id] > 0) || item.kind !== slot) return no('You can’t wear that there.');
  k.gear[slot] = id;
  return { ok: true, message: `Equipped ${item.icon} ${item.name}.`, glory: 0 };
}
export function eat(k: Kingdom, id: string): Outcome {
  const item = ITEM_BY_ID.get(id);
  if (!item || !item.hp || !(k.bag[id] > 0) || (item.kind !== 'food' && item.kind !== 'potion')) return no('You can’t eat that.');
  k.bag[id]--;
  if (!k.bag[id]) delete k.bag[id];
  k.hp = Math.min(maxHp(k), k.hp + item.hp);
  return { ok: true, message: `${item.icon} +${item.hp} health.`, glory: 0 };
}

// The mines: the deeper you go, the better the loot and the tougher the monsters.
export const DELVE_FOOD = 15;
const CAVE: Enemy[] = [
  { name: 'Cave Rat', icon: '🐀', hp: 30, atk: 6, def: 1 },
  { name: 'Rock Crawler', icon: '🦂', hp: 60, atk: 10, def: 3 },
  { name: 'Mole King', icon: '🦔', hp: 110, atk: 15, def: 5 },
  { name: 'Crystal Golem', icon: '🗿', hp: 180, atk: 22, def: 9 },
  { name: 'Deep Wyrm', icon: '🐉', hp: 300, atk: 32, def: 12 },
];
export const pickTier = (k: Kingdom) => gearOf(k, 'tool')?.dig ?? 0;
export const maxDelve = (k: Kingdom) => Math.min(mineDepth(k), pickTier(k) === 0 ? 1 : pickTier(k) === 1 ? 3 : pickTier(k) === 2 ? 6 : 10);
export function delve(k: Kingdom, depth: number, random: () => number = Math.random): Outcome {
  const d = Math.floor(depth);
  if (mineDepth(k) < 1) return no('Build a mine first.');
  if (d < 1 || d > maxDelve(k)) return no(d > mineDepth(k) ? `Your mine only goes down to depth ${mineDepth(k)}. Upgrade it.` : 'You need a better pickaxe to go that deep (equip it as your tool).');
  if (k.res.food < DELVE_FOOD) return no(`Delving takes ${DELVE_FOOD} food for the trip.`);
  if (k.hp < maxHp(k) * 0.2) return no('You’re too hurt. Rest, or eat something.');
  k.res.food -= DELVE_FOOD;
  const luck = luckOf(k);
  const loot: Bag = { ore: Math.round((10 + d * 8) * (0.7 + random() * 0.6) * luck), stone: Math.round(8 * d * luck), crowns: Math.ceil(d / 2) };
  const items: Record<string, number> = {};
  if (random() < 0.15 + d * 0.06) loot.gems = Math.ceil(d / 3);
  if (d >= 6 && random() < 0.25 * luck) items.mithril = 1 + (d >= 9 ? 1 : 0);
  if (d >= 9 && random() < 0.12 * luck) items.dragonscale = 1;
  let result: FightResult | undefined;
  if (random() < 0.35 + d * 0.05) {
    const base = CAVE[Math.min(CAVE.length - 1, Math.floor((d - 1) / 2))];
    const enemy = { ...base, hp: Math.round(base.hp * (1 + (d % 2) * 0.3)), atk: Math.round(base.atk * (1 + (d % 2) * 0.2)) };
    result = fight(k, enemy, random, false);
    if (!result.won) {
      say(k, `⛏ Depth ${d}: a ${enemy.icon} ${enemy.name} chased you out.`);
      return { ok: true, message: `${enemy.icon} A ${enemy.name} chased you out of depth ${d}! You escaped with nothing.`, glory: 0, fight: result };
    }
  }
  addRes(k, loot);
  for (const [id, n] of Object.entries(items)) addItem(k, id, n);
  const deeper = d > k.bestDepth;
  k.bestDepth = Math.max(k.bestDepth, d);
  say(k, `⛏ Depth ${d}: ${describe(loot, items)}`);
  return { ok: true, message: `⛏ Depth ${d}: ${describe(loot, items)}${deeper ? ' (your deepest yet!)' : ''}`, glory: d + (deeper ? d * 3 : 0), fight: result };
}

// Portals: a key opens a realm; three waves of its creatures, a boss at the end, rare loot.
export interface Realm {
  id: string;
  name: string;
  icon: string;
  key: string;
  portal: number; // portal gate level needed
  material: string;
  waves: Enemy[];
}
export const REALMS: Realm[] = [
  { id: 'ember', name: 'Ember Realm', icon: '🔥', key: 'emberkey', portal: 1, material: 'embercore', waves: [{ name: 'Fire Imp', icon: '👺', hp: 90, atk: 14, def: 4 }, { name: 'Lava Hound', icon: '🐕', hp: 140, atk: 18, def: 6 }, { name: 'Ember Lord', icon: '👹', hp: 260, atk: 26, def: 9 }] },
  { id: 'frost', name: 'Frost Realm', icon: '❄️', key: 'frostkey', portal: 2, material: 'frostshard', waves: [{ name: 'Ice Wisp', icon: '💨', hp: 150, atk: 20, def: 7 }, { name: 'Frost Troll', icon: '🧌', hp: 230, atk: 26, def: 10 }, { name: 'Winter Queen', icon: '👸', hp: 400, atk: 34, def: 13 }] },
  { id: 'shadow', name: 'Shadow Realm', icon: '🌑', key: 'shadowkey', portal: 3, material: 'shadowessence', waves: [{ name: 'Shade', icon: '👤', hp: 220, atk: 28, def: 10 }, { name: 'Night Stalker', icon: '🦇', hp: 320, atk: 34, def: 13 }, { name: 'The Hollow King', icon: '💀', hp: 560, atk: 44, def: 16 }] },
  { id: 'sky', name: 'Sky Realm', icon: '☁️', key: 'skykey', portal: 4, material: 'skyfeather', waves: [{ name: 'Storm Hawk', icon: '🦅', hp: 300, atk: 36, def: 13 }, { name: 'Thunder Giant', icon: '⛈', hp: 450, atk: 44, def: 16 }, { name: 'The Sky Serpent', icon: '🐲', hp: 760, atk: 56, def: 20 }] },
];
export const REALM_BY_ID = new Map(REALMS.map((r) => [r.id, r]));
export function enterRealm(k: Kingdom, id: string, random: () => number = Math.random): Outcome {
  const realm = REALM_BY_ID.get(id);
  if (!realm) return no('There’s no such realm.');
  if (portalLevel(k) < realm.portal) return no(portalLevel(k) ? `The ${realm.name} needs a level ${realm.portal} portal gate.` : 'Build a portal gate first.');
  if (!(k.bag[realm.key] > 0)) return no(`You need a ${ITEM_BY_ID.get(realm.key)!.name}. Craft one in the workshop.`);
  k.bag[realm.key]--;
  if (!k.bag[realm.key]) delete k.bag[realm.key];
  const rounds: string[] = [];
  let cleared = 0;
  for (const wave of realm.waves) {
    const f = fight(k, wave, random, true);
    rounds.push(`— ${wave.icon} ${wave.name} —`, ...f.rounds);
    if (!f.won) break;
    cleared++;
  }
  const luck = luckOf(k);
  const items: Record<string, number> = {};
  const loot: Bag = { mana: Math.round(20 * cleared * luck), gold: Math.round(40 * cleared * luck), crowns: cleared * 3 * realm.portal };
  if (cleared) items[realm.material] = Math.round(cleared * luck + (cleared === 3 ? 1 : 0));
  if (cleared === 3 && random() < 0.35) items.dragonscale = 1;
  addRes(k, loot);
  for (const [it, n] of Object.entries(items)) addItem(k, it, n);
  const first = cleared === 3 && !k.realms.includes(realm.id);
  if (first) k.realms = [...k.realms, realm.id];
  const fightResult: FightResult = { won: cleared === 3, rounds, hpLeft: k.hp };
  say(k, `🌀 ${realm.name}: ${cleared}/3 waves. ${describe(loot, items)}`);
  return { ok: true, message: cleared === 3 ? `🌀 You conquered the ${realm.name}! ${describe(loot, items)}` : `🌀 The ${realm.name} drove you back after ${cleared} of 3 waves. ${describe(loot, items)}`, glory: cleared * 8 * realm.portal + (first ? 50 : 0), fight: fightResult };
}

// Bandit camps: the same few each day for everyone, tougher ones pay more.
export interface Camp extends Enemy {
  id: string;
  level: number;
  reward: Bag;
  drops: string[];
}
export function campsFor(day: number): Camp[] {
  const names = ['Bandit Hideout', 'Goblin Warren', 'Orc Outpost', 'Rogue Fort', 'Troll Bridge', 'Warlord’s Keep'];
  const icons = ['🏕', '👺', '👹', '🏚', '🧌', '🏯'];
  return names.map((name, i) => {
    const level = i + 1;
    const wobble = 1 + (((day * 7 + i * 13) % 10) - 5) / 50;
    return { id: `camp-${day}-${i}`, name, icon: icons[i], level, hp: Math.round((50 + level * level * 40) * wobble), atk: Math.round((7 + level * 6) * wobble), def: 2 + level * 2, reward: { gold: 30 * level * level, food: 20 * level, wood: 15 * level, crowns: level * 2 }, drops: [['leather'], ['leather', 'bread'], ['ironbar', 'leather'], ['ironbar', 'potion'], ['cutgem', 'potion'], ['cutgem', 'dragonscale']][i] };
  });
}
export const dayOf = (now: number) => Math.floor(now / 86400000);
export function attackCamp(k: Kingdom, camp: Camp, random: () => number = Math.random): Outcome {
  if (k.hp < maxHp(k) * 0.2) return no('You’re too hurt to fight. Rest, or eat something.');
  const f = fight(k, camp, random, true);
  if (!f.won) {
    say(k, `⚔ ${camp.icon} ${camp.name} beat you back.`);
    return { ok: true, message: `${camp.icon} The ${camp.name} beat you back. Get better gear, or more soldiers.`, glory: 0, fight: f };
  }
  const luck = luckOf(k);
  const reward = Object.fromEntries(Object.entries(camp.reward).map(([r, n]) => [r, Math.round((n ?? 0) * luck)])) as Bag;
  addRes(k, reward);
  const items: Record<string, number> = {};
  for (const d of camp.drops) if (random() < 0.6 * luck) items[d] = (items[d] ?? 0) + 1;
  for (const [id, n] of Object.entries(items)) addItem(k, id, n);
  k.wins++;
  say(k, `⚔ Beat the ${camp.icon} ${camp.name}: ${describe(reward, items)}`);
  return { ok: true, message: `⚔ Victory over the ${camp.icon} ${camp.name}! ${describe(reward, items)}`, glory: camp.level * 4, fight: f };
}

// Raiders: they come when you're away. Your walls, soldiers and gear decide how it goes.
export function raiders(k: Kingdom, random: () => number = Math.random): void {
  const strength = Math.round(powerOf(k) * (0.5 + random() * 0.8));
  const defence = defencePower(k) + 20;
  if (defence >= strength) {
    const gold = Math.round(10 + strength * 0.2);
    k.res.gold += gold;
    say(k, `🛡 Raiders attacked while you were away, and your defences drove them off! You took 🪙${gold} from them.`);
  } else {
    const share = Math.min(0.25, 0.08 + (strength - defence) / Math.max(1, strength) * 0.3);
    const lost: Bag = {};
    for (const r of ['food', 'wood', 'stone', 'gold'] as Res[]) {
      lost[r] = Math.round(k.res[r] * share);
      k.res[r] -= lost[r]!;
    }
    say(k, `🔥 Raiders broke in while you were away and took ${describe(lost)}. Build walls and train soldiers!`);
  }
}

// Raiding another player: your army and you, against their walls, army and ruler.
export const ATTACKS_PER_DAY = 5;
export const RAID_SHIELD_MS = 4 * 3600_000;
export function raidPlayer(me: Kingdom, them: Kingdom, now: number, random: () => number = Math.random): { outcome: Outcome; stolen: Bag; won: boolean } {
  if (them.shieldUntil > now) return { outcome: no(`${them.name} is shielded for now.`), stolen: {}, won: false };
  const today = dayOf(now);
  if (me.attacksDay !== today) {
    me.attacksDay = today;
    me.attacksToday = 0;
  }
  if (me.attacksToday >= ATTACKS_PER_DAY) return { outcome: no(`You can raid ${ATTACKS_PER_DAY} times a day.`), stolen: {}, won: false };
  if (me.hp < maxHp(me) * 0.2) return { outcome: no('You’re too hurt to lead a raid.'), stolen: {}, won: false };
  me.attacksToday++;
  const mine = attackOf(me) * 3 + armyOf(me) * 1.4 + defenceOf(me);
  const theirs = defencePower(them);
  const roll = mine * (0.8 + random() * 0.4);
  const won = roll > theirs;
  const stolen: Bag = {};
  if (won) {
    for (const r of ['gold', 'food', 'wood', 'stone', 'ore'] as Res[]) {
      stolen[r] = Math.round(them.res[r] * 0.12);
      them.res[r] -= stolen[r]!;
    }
    addRes(me, { ...stolen, crowns: 5 });
    me.wins++;
    say(me, `⚔ You raided ${them.banner} ${them.name} and took ${describe(stolen)}.`);
    say(them, `🔥 ${me.banner} ${me.name} raided you and took ${describe(stolen)}.`);
  } else {
    say(me, `⚔ ${them.banner} ${them.name}’s defences held against your raid.`);
    say(them, `🛡 ${me.banner} ${me.name} tried to raid you, and your defences held!`);
  }
  them.shieldUntil = now + RAID_SHIELD_MS;
  me.shieldUntil = 0; // attacking drops your own shield
  return { outcome: { ok: true, message: won ? `⚔ Your raid on ${them.name} succeeded! ${describe(stolen)}` : `⚔ ${them.name}’s defences held.`, glory: won ? 15 : 2 }, stolen, won };
}

// ----- alliances -----
export const ALLIANCE_COST: Bag = { gold: 300 };
export const ALLIANCE_MAX = 20;
export const ALLIANCE_BOSS_HP = 20000;
export const ALLIANCE_BANNERS = ['🦁', '🐺', '🦅', '🐉', '🦄', '🐻', '🦊', '🐍', '🌙', '☀️', '⚡', '🌊', '🔥', '🌲', '💀', '👑'];
// how much damage you do to the alliance boss in one attack (once a day)
export const bossHit = (k: Kingdom, random: () => number = Math.random) => Math.round((attackOf(k) * 6 + armyOf(k) * 2) * (0.8 + random() * 0.4));
export const BOSS_GLORY = 40;

// ----- Glory and the divisions -----
// Glory earned in a season adds Regnum points to your division table: 1 point per 25 Glory, up to a cap.
export const GLORY_PER_POINT = 1;
export const REGNUM_POINT_CAP = 40;
// your division points are the Glory you earned this season, one for one (GLORY_PER_POINT and REGNUM_POINT_CAP are
// kept for older pages, but nothing is divided or capped any more)
export const regnumPoints = (glory: number) => Math.floor(Math.max(0, glory));

// tidy up anything loaded from storage
export function cleanKingdom(raw: unknown, now: number): Kingdom {
  const base = newKingdom(now);
  const k = (raw && typeof raw === 'object' ? { ...base, ...(raw as Partial<Kingdom>) } : base) as Kingdom;
  k.res = { ...base.res, ...(k.res ?? {}) };
  k.jobs = { ...base.jobs, ...(k.jobs ?? {}) };
  k.land = Array.isArray(k.land) && k.land.length === LAND ? k.land : base.land;
  k.bag = k.bag && typeof k.bag === 'object' ? k.bag : {};
  k.gear = k.gear ?? {};
  k.log = Array.isArray(k.log) ? k.log : [];
  k.realms = Array.isArray(k.realms) ? k.realms : [];
  if (!Number.isFinite(k.citizens)) k.citizens = Math.max(START_CITIZENS, employed(k));
  return k;
}
