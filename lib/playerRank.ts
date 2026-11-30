import { CHARACTERS } from '../components/rpg/pixelArt';
import { rarityOf } from '../components/rpg/gacha';
import { overallPower } from '../components/rpg/progression';

// Player ranks, from New to Universive God. A player's rank comes from their Total OVRL: the power of every hero
// they have, added together. Getting new heroes and levelling them up moves you up.

export interface PlayerRank {
  name: string;
  from: number; // Total OVRL needed
  color: string;
  icon: string;
}

export const PLAYER_RANKS: PlayerRank[] = [
  { name: 'New', from: 0, color: '#94a3b8', icon: '🌱' },
  { name: 'Beginner', from: 10000, color: '#a3a3a3', icon: '🔹' },
  { name: 'Amateur', from: 11500, color: '#84cc16', icon: '🔸' },
  { name: 'Junior', from: 13500, color: '#22c55e', icon: '🥉' },
  { name: 'Intermediate', from: 16000, color: '#14b8a6', icon: '🥈' },
  { name: 'Pre-Elite', from: 19000, color: '#06b6d4', icon: '🥇' },
  { name: 'Elite', from: 22500, color: '#38bdf8', icon: '⭐' },
  { name: 'Post-Elite', from: 26500, color: '#60a5fa', icon: '🌟' },
  { name: 'Pro', from: 31000, color: '#818cf8', icon: '🏅' },
  { name: 'Legend', from: 36000, color: '#f59e0b', icon: '🏆' },
  { name: 'Post-Legend', from: 41500, color: '#f97316', icon: '🔥' },
  { name: 'Minor God', from: 47500, color: '#fb7185', icon: '⚡' },
  { name: 'Mid God', from: 54000, color: '#f43f5e', icon: '🌩️' },
  { name: 'God', from: 60000, color: '#e879f9', icon: '👑' },
  { name: 'Super God', from: 66000, color: '#c084fc', icon: '💫' },
  { name: 'Universive God', from: 72000, color: '#fde047', icon: '🌌' },
];

// Every common hero is everyone's; the others have to be unlocked.
export function totalPower(owned: string[], levelOf: (heroId: string) => number): number {
  const mine = new Set(owned);
  return CHARACTERS.reduce((sum, c) => {
    const rarity = rarityOf(c.id);
    return rarity === 'common' || mine.has(c.id) ? sum + overallPower(rarity, levelOf(c.id)) : sum;
  }, 0);
}

export function rankIndex(power: number): number {
  let i = 0;
  while (i + 1 < PLAYER_RANKS.length && power >= PLAYER_RANKS[i + 1].from) i++;
  return i;
}
export const rankFor = (power: number): PlayerRank => PLAYER_RANKS[rankIndex(power)];

// How far you are towards the next rank (0 to 1), or null at the top.
export function rankProgress(power: number): { next: PlayerRank; needed: number; share: number } | null {
  const i = rankIndex(power);
  const next = PLAYER_RANKS[i + 1];
  if (!next) return null;
  const base = PLAYER_RANKS[i].from;
  return { next, needed: next.from - power, share: Math.max(0, Math.min(1, (power - base) / (next.from - base))) };
}
