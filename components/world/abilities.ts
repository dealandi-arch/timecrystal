// The ability bar: six moves, each on its own key, each with its own cooldown.
export type AbilityId = 'attack' | 'special' | 'dash' | 'wave' | 'ult' | 'fly';
export interface Ability {
  id: AbilityId;
  key: string; // the keyboard key (shown on the bar)
  icon: string;
  name: string;
  blurb: string;
  cooldown?: number; // seconds (attack and special use the hero's own weapon)
  needsRank?: number; // a proficiency rank to unlock it
}
export const ABILITIES: Ability[] = [
  { id: 'attack', key: 'F', icon: '⚔', name: 'Attack', blurb: 'Your hero’s normal attack (or click).' },
  { id: 'special', key: 'R', icon: '✦', name: 'Special', blurb: 'Your hero’s own weapon, like in the normal game.' },
  { id: 'dash', key: 'G', icon: '💨', name: 'Dash Strike', blurb: 'Charge forward, hitting everything in your path.', cooldown: 5 },
  { id: 'wave', key: 'V', icon: '🌀', name: 'Shockwave', blurb: 'A blast all round you that throws enemies back.', cooldown: 9 },
  { id: 'ult', key: 'C', icon: '🌟', name: 'Ultimate', blurb: 'Your special at full power, widened, three times as hard.', cooldown: 40, needsRank: 3 },
  { id: 'fly', key: 'X', icon: '✈', name: 'Fly', blurb: 'Take off from anywhere (or land). Hold jump to climb, Shift to drop.', cooldown: 0.6 },
];
export const ABILITY_BY_KEY = new Map(ABILITIES.map((a) => [a.key.toLowerCase(), a]));
export const DASH_DISTANCE = 14;
export const WAVE_RADIUS = 11;
