// Gacha rules shared by the client UI and the server API routes (no React, no browser APIs).
import { WORLD_HERO_IDS } from './worldTour';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'secret' | 'supersecret' | 'almostop';
export type GachaRarity = Exclude<Rarity, 'common' | 'secret' | 'supersecret' | 'almostop'>;

export const RARITY_INFO: Record<Rarity, { name: string; color: string }> = {
  common: { name: 'Common', color: '#94a3b8' },
  rare: { name: 'Rare', color: '#38bdf8' },
  epic: { name: 'Epic', color: '#a855f7' },
  legendary: { name: 'Legendary', color: '#f59e0b' },
  mythic: { name: 'Mythic', color: '#f43f5e' },
  secret: { name: 'Secret', color: '#2dd4bf' },
  supersecret: { name: 'Super Secret', color: '#22d3ee' },
  almostop: { name: 'Almost OP', color: '#a3e635' },
};

export const GACHA_RARITIES: GachaRarity[] = ['rare', 'epic', 'legendary', 'mythic'];

// Characters not listed here are common: everyone has them from the start.
export const CHARACTER_RARITY: Record<string, GachaRarity> = {
  ghost: 'rare',
  grimsby: 'rare',
  gamer: 'mythic', // upgraded from Rare: a top-5 hero
  gambler: 'rare',
  ovenhead: 'rare',
  jbsoo: 'rare',
  leboro: 'legendary',
  corsair: 'rare',
  falconer: 'rare',
  prospector: 'rare',
  bard: 'rare',
  alchemist: 'rare',
  ronin: 'rare',
  gladiator: 'rare',
  briar: 'rare',
  wraith: 'rare',
  null: 'epic',
  revenant: 'epic',
  puppeteer: 'epic',
  dragoon: 'epic',
  tidecaller: 'epic',
  automaton: 'epic',
  seraphine: 'epic',
  solaris: 'legendary',
  aurora: 'legendary',
  celestia: 'legendary',
  archon: 'legendary',
  weaver: 'legendary',
  paradox: 'mythic',
  genesis: 'mythic',
  oblivion: 'mythic',
  vector: 'mythic',
  lanternjack: 'rare',
  magpie: 'epic',
  ironbloom: 'legendary',
  starforger: 'mythic',
};

// Secret heroes: never in the gacha or the shop. Every level you clear gives each Secret hero you don't have
// yet its own small chance; they stay hidden from the hero list until you've got one (or a trial).
export const SECRET_CHARACTERS = ['bunny', 'nimbus', 'glitch', 'debug', 'parkster', 'error', 'hacker', 'gameover', 'cipher'];
export const SECRET_DROP_CHANCES: Record<string, number> = { bunny: 0.003, glitch: 0.007, nimbus: 0.001, debug: 0.005, parkster: 0.002, error: 0.004, hacker: 0.003, gameover: 0.0015, cipher: 0.0025 }; // 0.3%, 0.7%, 0.1%, 0.5%, 0.2%, 0.4%, 0.3%, 0.15%, 0.25%

export function isSecret(characterId: string): boolean {
  return SECRET_CHARACTERS.includes(characterId);
}

// Super Secret and Almost OP heroes never drop and aren't in the gacha: they're given by the Godly Admin, or bought
// with a lot of Maromono earned in the Cup of Unity.
export const CUP_HEROES: { id: string; rarity: 'supersecret' | 'almostop'; price: number }[] = [
  { id: 'techawave', rarity: 'supersecret', price: 15000 },
  { id: 'avcooon', rarity: 'almostop', price: 40000 },
  { id: 'unknown', rarity: 'almostop', price: 40000 },
];
export const CUP_HERO_IDS = CUP_HEROES.map((h) => h.id);
// Hidden from the hero list until you have one.
export const isHidden = (characterId: string) => isSecret(characterId) || CUP_HERO_IDS.includes(characterId);

export function rarityOf(characterId: string): Rarity {
  const cup = CUP_HEROES.find((h) => h.id === characterId);
  if (cup) return cup.rarity;
  if (isSecret(characterId)) return 'secret';
  if (WORLD_HERO_IDS.includes(characterId)) return 'legendary'; // World Tour heroes (not in the gacha or shop)
  return CHARACTER_RARITY[characterId] ?? 'common';
}

export const GACHA_CHARACTERS = Object.keys(CHARACTER_RARITY);
// Everything that can be owned (and so saved on a profile).
export const UNLOCKABLE_CHARACTERS = [...GACHA_CHARACTERS, ...SECRET_CHARACTERS, ...WORLD_HERO_IDS, ...CUP_HERO_IDS];

// After clearing a level: each Secret hero you don't have yet rolls its own chance.
export function rollSecret(owned: string[], random: () => number = Math.random): string | null {
  for (const id of SECRET_CHARACTERS.filter((hero) => !owned.includes(hero))) {
    if (random() < (SECRET_DROP_CHANCES[id] ?? 0)) return id;
  }
  return null;
}

// Card gacha: each draw gives a card for one gacha hero, every hero equally likely.
// Collect enough cards for a hero to unlock them; rarer heroes need more cards.
export type DrawType = 'single' | 'ten';
export const DRAW_COST: Record<DrawType, number> = { single: 7, ten: 60 };
export const DRAW_COUNT: Record<DrawType, number> = { single: 1, ten: 10 };
export const CARDS_TO_UNLOCK: Record<GachaRarity, number> = { rare: 2, epic: 3, legendary: 5, mythic: 8 };
// A card for a hero you already own turns into Emerald Shards.
export const OWNED_CARD_REFUND = 1;

export type Cards = Record<string, number>;

export function cardsNeeded(characterId: string): number {
  const rarity = CHARACTER_RARITY[characterId];
  return rarity ? CARDS_TO_UNLOCK[rarity] : 0;
}

export interface CardDraw {
  characterId: string;
  rarity: GachaRarity;
  cards: number; // cards held for this hero after the draw
  needed: number;
  unlockedNow: boolean; // this card completed the set
  alreadyOwned: boolean; // turned into shards instead
}

// `random` returns a float in [0, 1). The server passes a crypto-backed source.
export function drawCards(type: DrawType, owned: string[], cards: Cards, random: () => number = Math.random): { draws: CardDraw[]; owned: string[]; cards: Cards; refund: number } {
  const nextOwned = [...owned];
  const nextCards: Cards = { ...cards };
  const draws: CardDraw[] = [];
  let refund = 0;
  for (let i = 0; i < DRAW_COUNT[type]; i++) {
    const characterId = GACHA_CHARACTERS[Math.floor(random() * GACHA_CHARACTERS.length)];
    const rarity = CHARACTER_RARITY[characterId];
    const needed = CARDS_TO_UNLOCK[rarity];
    if (nextOwned.includes(characterId)) {
      refund += OWNED_CARD_REFUND;
      draws.push({ characterId, rarity, cards: nextCards[characterId] ?? needed, needed, unlockedNow: false, alreadyOwned: true });
      continue;
    }
    nextCards[characterId] = (nextCards[characterId] ?? 0) + 1;
    const unlockedNow = nextCards[characterId] >= needed;
    if (unlockedNow) nextOwned.push(characterId);
    draws.push({ characterId, rarity, cards: nextCards[characterId], needed, unlockedNow, alreadyOwned: false });
  }
  return { draws, owned: nextOwned, cards: nextCards, refund };
}

// Keeps only real heroes and whole numbers.
export function cleanCards(raw: unknown): Cards {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(([id, n]) => id in CHARACTER_RARITY && Number.isInteger(n) && (n as number) > 0) as [string, number][]
  );
}

// Buying a specific character outright always costs more than drawing cards for them on average.
export const SHOP_PRICE: Record<GachaRarity, number> = { rare: 450, epic: 700, legendary: 1800, mythic: 7500 };

export const SHARDS_PER_LEVEL = 5;

