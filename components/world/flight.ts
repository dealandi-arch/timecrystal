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
  gear: Gear; // what you can see on them while they fly
}
export type Gear = 'fold' | 'glider' | 'void' | 'glitch' | 'jetpack' | 'board' | 'cloud' | 'wings' | 'swift' | 'eagle';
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
  avcooon: { name: 'Space Fold', icon: '🌌', speed: 40, stamina: 320, climb: 18, gear: 'fold' },
  parkster: { name: 'Parkour Glide', icon: '🪂', speed: 34, stamina: 150, climb: 15, gear: 'glider' },
  unknown: { name: 'Void Drift', icon: '🕳️', speed: 32, stamina: 260, climb: 14, gear: 'void' },
  debug: { name: 'Glitch Hop', icon: '👾', speed: 31, stamina: 200, climb: 14, gear: 'glitch' },
  gamer: { name: 'Jetpack', icon: '🚀', speed: 30, stamina: 180, climb: 16, gear: 'jetpack' },
  techawave: { name: 'Cyber Surf', icon: '🏄', speed: 29, stamina: 220, climb: 12, gear: 'board' },
  nimbus: { name: 'Cloud Rider', icon: '☁️', speed: 26, stamina: 300, climb: 11, gear: 'cloud' },
};

export function flightOf(heroId: string): FlightStyle {
  const own = SIGNATURE[heroId];
  if (own) return own;
  const base = BY_RARITY[rarityOf(heroId)] ?? BY_RARITY.common;
  const moveMs = CHARACTERS.find((c) => c.id === heroId)?.stats.moveMs ?? 150;
  // quick on foot: quicker in the air but tires sooner; slow and sturdy: slower, but flies for longer
  const quick = moveMs < 125;
  const sturdy = moveMs > 180;
  // some ordinary heroes strap on a jetpack instead of wings
  const rare = !quick && !sturdy && heroId.length % 3 === 0;
  return {
    name: quick ? 'Swift Wings' : sturdy ? 'Steady Wings' : 'Wings',
    icon: quick ? '🪽' : sturdy ? '🦅' : '🕊',
    speed: Math.round(base.speed * (quick ? 1.15 : sturdy ? 0.85 : 1)),
    stamina: Math.round(base.stamina * (quick ? 0.9 : sturdy ? 1.25 : 1)),
    climb: base.climb,
    gear: quick ? 'swift' : sturdy ? 'eagle' : rare ? 'jetpack' : 'wings',
  };
}

// One second of flying: up (jump held), down (descend held, or out of stamina) or straight on.
export type FlightMode = 'up' | 'down' | 'straight';
export function flightStep(stamina: number, max: number, mode: FlightMode, dt: number): number {
  if (mode === 'down') return Math.min(max, stamina + REGAIN * dt);
  return Math.max(0, stamina - DRAIN * dt);
}

// ----- the Flight skill: it grows as you fly, and a Sky Trainer can train it for coins -----
// Flight XP is seconds spent flying. Every level gives more stamina, a little more speed and a faster climb.
export const FLIGHT_LEVELS = [0, 60, 180, 400, 750, 1250, 2000, 3000, 4500, 6500, 9000];
export const MAX_FLIGHT = FLIGHT_LEVELS.length - 1;
export function flightLevel(xp: number): number {
  let l = 0;
  while (l < MAX_FLIGHT && xp >= FLIGHT_LEVELS[l + 1]) l++;
  return l;
}
export const flightBoost = (level: number) => ({ stamina: 1 + 0.12 * level, speed: 1 + 0.03 * level, climb: 1 + 0.05 * level });
export const trainCost = (level: number) => Math.round(150 * Math.pow(level + 1, 1.7)); // coins for the next level
// your flying, with your Flight skill on top of your hero's own style
export function flightFor(heroId: string, flightXp = 0, agility = 0): FlightStyle & { level: number } {
  const s = flightOf(heroId);
  const level = flightLevel(flightXp);
  const b = flightBoost(level);
  return { ...s, level, speed: s.speed * b.speed, stamina: Math.round(s.stamina * b.stamina) + Math.min(100, agility * 2), climb: s.climb * b.climb };
}

// ----- one frame of flying, as a pure function (so it can be tested) -----
// Hold jump: go up. Hold drop: come down fast. Neither: fly straight on (and hover). Up and straight use stamina at
// the same rate; dropping gives it back. Running out doesn't make you plummet: you glide down gently, getting
// stamina back, and can climb again once you have a good part of it back.
export const GLIDE_SPEED = 4; // how fast you sink when out of stamina
export const RESUME_SHARE = 0.4; // out of stamina, you can climb again with this much of it back
export const TAKEOFF_SHARE = 0.25; // you need this much to take off
export const SKY_CEILING = 140; // the highest anyone can fly, the same everywhere
export interface FlightState {
  energy: number;
  vy: number;
  outOfStamina: boolean;
}
export function stepFlight(s: FlightState, input: { up: boolean; down: boolean }, dt: number, climb: number, max: number): FlightState & { mode: FlightMode } {
  let out = s.outOfStamina;
  if (s.energy <= 0) out = true;
  if (out && s.energy >= max * RESUME_SHARE) out = false;
  const mode: FlightMode = out || input.down ? 'down' : input.up ? 'up' : 'straight';
  const vy = mode === 'up' ? climb : mode === 'down' ? (input.down ? -DROP_SPEED : -GLIDE_SPEED) : s.vy * Math.max(0, 1 - dt * 8);
  return { energy: flightStep(s.energy, max, mode, dt), vy, outOfStamina: out, mode };
}
export const canTakeOff = (energy: number, max: number) => energy >= Math.max(START_COST, max * TAKEOFF_SHARE);
