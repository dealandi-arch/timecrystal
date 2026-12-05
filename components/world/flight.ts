import { rarityOf } from '../rpg/gacha';
import { CHARACTERS } from '../rpg/pixelArt';

// How each hero flies in the island world. Rarer heroes fly faster and longer; quick heroes fly faster with less
// stamina, sturdy ones slower with more; some heroes have their own style. Avcooon flies best of all.
//
// Stamina: climbing and flying straight (charging along, or just hovering) both use it at the same rate. Dropping
// doesn't use any: it fills it back up.

export interface FlightStyle {
  name: string;
  icon: string;
  speed: number; // units a second while flying
  stamina: number; // the most flight stamina
  climb: number; // how fast you go up
}
export const DRAIN = 14; // stamina a second, going up or flying straight
export const REGAIN = 12; // stamina a second back while dropping
export const GROUND_REFILL = 30; // and on the ground
export const DROP_SPEED = 11; // how fast you drop
export const START_COST = 10; // you need this much to take off

const BY_RARITY: Record<string, { speed: number; stamina: number; climb: number }> = {
  common: { speed: 13, stamina: 100, climb: 8 },
  rare: { speed: 15, stamina: 120, climb: 9 },
  epic: { speed: 17, stamina: 140, climb: 10 },
  legendary: { speed: 19, stamina: 170, climb: 11 },
  mythic: { speed: 21, stamina: 200, climb: 12 },
  secret: { speed: 23, stamina: 220, climb: 12 },
  supersecret: { speed: 25, stamina: 240, climb: 13 },
  almostop: { speed: 27, stamina: 250, climb: 13 },
};
const SIGNATURE: Record<string, FlightStyle> = {
  avcooon: { name: 'Space Fold', icon: '🌌', speed: 40, stamina: 320, climb: 18 },
  parkster: { name: 'Parkour Glide', icon: '🪂', speed: 34, stamina: 150, climb: 15 },
  unknown: { name: 'Void Drift', icon: '🕳️', speed: 32, stamina: 260, climb: 14 },
  debug: { name: 'Glitch Hop', icon: '👾', speed: 31, stamina: 200, climb: 14 },
  gamer: { name: 'Jetpack', icon: '🚀', speed: 30, stamina: 180, climb: 16 },
  techawave: { name: 'Cyber Surf', icon: '🏄', speed: 29, stamina: 220, climb: 12 },
  nimbus: { name: 'Cloud Rider', icon: '☁️', speed: 26, stamina: 300, climb: 11 },
};

export function flightOf(heroId: string): FlightStyle {
  const own = SIGNATURE[heroId];
  if (own) return own;
  const base = BY_RARITY[rarityOf(heroId)] ?? BY_RARITY.common;
  const moveMs = CHARACTERS.find((c) => c.id === heroId)?.stats.moveMs ?? 150;
  // quick on foot: quicker in the air but tires sooner; slow and sturdy: slower, but flies for longer
  const quick = moveMs < 125;
  const sturdy = moveMs > 180;
  return {
    name: quick ? 'Swift Wings' : sturdy ? 'Steady Wings' : 'Wings',
    icon: quick ? '🪽' : sturdy ? '🦅' : '🕊',
    speed: Math.round(base.speed * (quick ? 1.15 : sturdy ? 0.85 : 1)),
    stamina: Math.round(base.stamina * (quick ? 0.9 : sturdy ? 1.25 : 1)),
    climb: base.climb,
  };
}

// One second of flying: up (jump held), down (descend held, or out of stamina) or straight on.
export type FlightMode = 'up' | 'down' | 'straight';
export function flightStep(stamina: number, max: number, mode: FlightMode, dt: number): number {
  if (mode === 'down') return Math.min(max, stamina + REGAIN * dt);
  return Math.max(0, stamina - DRAIN * dt);
}
