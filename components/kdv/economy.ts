import { KDV_PLAYER_BY_ID, OVR_MAX, type KdvPlayer } from './database';

// Maromono (Ⓜ): the Cup of Unity's own money. It is only earned by playing: it can't be bought with real money.
// It pays for player cards, upgrades, evolutions, one-match boosts and club merch.

export const MARO = 'Ⓜ';
export const WELCOME_MAROMONO = 100;

// ----- earning -----
export const LEAGUE_REWARD = { win: 40, draw: 18, loss: 10 }; // simulating the rest of a match pays half
export const TOURNAMENT_REWARD = { win: 60, draw: 30, loss: 15 };
export function seasonReward(place: number): number {
  if (place === 1) return 600;
  if (place <= 3) return 350;
  if (place <= 6) return 220;
  if (place <= 10) return 140;
  return 60;
}

// ----- the currency exchange -----
// Every trade goes through Maromono, and swapping there and back always loses some, so it can't be used to make money.
export type Currency = 'maromono' | 'shards' | 'aizodon';
export const CURRENCY_INFO: Record<Currency, { name: string; icon: string }> = {
  maromono: { name: 'Maromono', icon: MARO },
  shards: { name: 'Emerald Shards', icon: '💎' },
  aizodon: { name: 'Aizodon', icon: '⬡' },
};
export const EXCHANGES: { id: string; give: Currency; giveAmount: number; get: Currency; getAmount: number }[] = [
  { id: 'maromono-shards', give: 'maromono', giveAmount: 25, get: 'shards', getAmount: 1 },
  { id: 'maromono-aizodon', give: 'maromono', giveAmount: 20, get: 'aizodon', getAmount: 10 },
  { id: 'shards-maromono', give: 'shards', giveAmount: 1, get: 'maromono', getAmount: 15 },
  { id: 'aizodon-maromono', give: 'aizodon', giveAmount: 10, get: 'maromono', getAmount: 10 },
];
export const MAX_MAROMONO_FROM_EXCHANGE_PER_DAY = 500;

// ----- your cards -----
export interface CardProgress {
  level: number; // upgrades bought, 0-5
  evo: number; // evolution stage, 0-3
  matches: number; // matches this card has played in for you
  wins: number;
}
export const freshCard = (): CardProgress => ({ level: 0, evo: 0, matches: 0, wins: 0 });

export const MAX_UPGRADE = 5;
export const OVR_PER_UPGRADE = 2;
export const UPGRADE_COSTS = [60, 100, 150, 220, 300]; // for upgrade 1, 2, 3, 4, 5

export interface EvoStage {
  stage: number;
  name: string;
  cost: number;
  matches: number; // matches the card must have played for you
  wins: number;
  ovr: number; // overall added by this stage
  trait: string;
}
export const EVOS: EvoStage[] = [
  { stage: 1, name: 'Rising', cost: 150, matches: 3, wins: 0, ovr: 4, trait: '8% more health' },
  { stage: 2, name: 'Elite', cost: 350, matches: 8, wins: 3, ovr: 5, trait: 'hits 8% harder' },
  { stage: 3, name: 'Unity Legend', cost: 800, matches: 15, wins: 8, ovr: 7, trait: 'can be unleashed twice in a match' },
];

export function boostedOvr(base: number, card: CardProgress | undefined): number {
  const evo = EVOS.filter((e) => e.stage <= (card?.evo ?? 0)).reduce((n, e) => n + e.ovr, 0);
  return Math.min(OVR_MAX, base + (card?.level ?? 0) * OVR_PER_UPGRADE + evo); // cards never go above 140
}

// A card with your upgrades and evolution applied, ready for battle.
export interface BattleCard extends KdvPlayer {
  evo?: number;
}
export function battleCard(id: string, cards: Record<string, CardProgress> | undefined): BattleCard {
  const base = KDV_PLAYER_BY_ID.get(id)!;
  const card = cards?.[id];
  return { ...base, ovr: boostedOvr(base.ovr, card), evo: card?.evo ?? 0 };
}

// ----- transfer market: buy exactly the card you want -----
export function cardPrice(ovr: number): number {
  return Math.round((60 + Math.pow(Math.max(0, ovr - 60), 2) * 0.28) / 5) * 5; // 60 → Ⓜ60 ... 100 → Ⓜ510 ... 140 → Ⓜ1855
}

// ----- boosts: used up by one league match -----
export interface Boost {
  id: 'energy' | 'drums' | 'charm';
  name: string;
  icon: string;
  cost: number;
  effect: string;
  health: number; // multipliers for your whole team
  attack: number;
  crit: number; // added chance of a big hit
}
export const BOOSTS: Boost[] = [
  { id: 'energy', name: 'Crystal Energy', icon: '🧃', cost: 70, effect: 'Your whole team gets 10% more health for one match.', health: 1.1, attack: 1, crit: 0 },
  { id: 'drums', name: 'War Drums', icon: '🥁', cost: 90, effect: 'Your whole team hits 8% harder for one match.', health: 1, attack: 1.08, crit: 0 },
  { id: 'charm', name: 'Lucky Charm', icon: '🍀', cost: 80, effect: 'Your team lands big hits more often for one match.', health: 1, attack: 1, crit: 0.08 },
];

// ----- club merch: looks only, it never changes a match -----
export type MerchKind = 'crest' | 'banner' | 'frame' | 'title';
export interface Merch {
  id: string;
  kind: MerchKind;
  name: string;
  cost: number;
  value: string; // crest: an emoji; banner and frame: a style name; title: the words
}
export const MERCH_KINDS: { id: MerchKind; name: string; about: string }[] = [
  { id: 'crest', name: 'Club crests', about: 'Your badge in the league table and in battles.' },
  { id: 'banner', name: 'Team banners', about: 'The backdrop behind your team.' },
  { id: 'frame', name: 'Card frames', about: 'A special border on your squad’s cards.' },
  { id: 'title', name: 'Manager titles', about: 'Words shown beside your team name.' },
];
export const MERCH: Merch[] = [
  { id: 'crest-dragon', kind: 'crest', name: 'Dragon crest', cost: 150, value: '🐉' },
  { id: 'crest-unicorn', kind: 'crest', name: 'Unicorn crest', cost: 150, value: '🦄' },
  { id: 'crest-fox', kind: 'crest', name: 'Fox crest', cost: 100, value: '🦊' },
  { id: 'crest-crown', kind: 'crest', name: 'Crown crest', cost: 400, value: '👑' },
  { id: 'banner-sunset', kind: 'banner', name: 'Sunset banner', cost: 120, value: 'sunset' },
  { id: 'banner-ocean', kind: 'banner', name: 'Ocean banner', cost: 120, value: 'ocean' },
  { id: 'banner-aurora', kind: 'banner', name: 'Aurora banner', cost: 300, value: 'aurora' },
  { id: 'frame-flame', kind: 'frame', name: 'Flame frame', cost: 220, value: 'flame' },
  { id: 'frame-frost', kind: 'frame', name: 'Frost frame', cost: 220, value: 'frost' },
  { id: 'frame-royal', kind: 'frame', name: 'Royal frame', cost: 450, value: 'royal' },
  { id: 'title-captain', kind: 'title', name: '“Unity Captain”', cost: 80, value: 'Unity Captain' },
  { id: 'title-tactician', kind: 'title', name: '“Master Tactician”', cost: 250, value: 'Master Tactician' },
  { id: 'title-legend', kind: 'title', name: '“Cup Legend”', cost: 700, value: 'Cup Legend' },
];
export const MERCH_BY_ID = new Map(MERCH.map((m) => [m.id, m]));

export type Equipped = Partial<Record<MerchKind, string>>; // merch ids
export const merchValue = (equipped: Equipped | undefined, kind: MerchKind): string | undefined => {
  const item = MERCH_BY_ID.get(equipped?.[kind] ?? '');
  return item?.kind === kind ? item.value : undefined;
};
