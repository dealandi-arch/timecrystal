import { CHARACTERS, type CharacterDef } from './pixelArt';
import { TIER_BASE_OVRL, overallPower, statPoints } from './progression';
import { rarityOf } from './gacha';
import { getSignatureWeapon } from './weapons';
import { getPerks } from './perks';
import { WORLD_HERO_IDS } from './worldTour';

// The Hero Power Ranking: every hero scored from what they actually bring.
//   tier   the hero's OVRL at level 1 (rarer tiers start higher)
//   stats  health, speed, attack rate and recovery above their tier's budget (only heroes with hand-set stats have any)
//   weapon what their signature weapon does per second (damage, shots, piercing, blasts, freezing...)
//   perks  25 points for each perk
// Shown on /heroes and on the hero cards.

export function weaponPower(heroId: string): number {
  const w = getSignatureWeapon(heroId);
  const reach = 1 + (w.pierce ? 0.4 : 0) + (w.chain ? 0.3 : 0) + (w.explode ? 0.3 : 0) + (w.poison ? 0.2 : 0) + (w.freezeMs ? 0.15 : 0) + (w.homing ? 0.15 : 0) + (w.bounce ? 0.1 : 0) + (w.ricochet ? 0.3 : 0);
  const perSecond = (w.damage * (w.count ?? 1) * reach) / (Math.max(150, w.cooldownMs) / 1000);
  return Math.min(220, Math.round(22 * Math.sqrt(perSecond)));
}

export interface HeroScore {
  hero: CharacterDef;
  score: number;
  tier: number;
  stats: number;
  weapon: number;
  perks: number;
  rank: number;
}

export function heroScore(hero: CharacterDef): Omit<HeroScore, 'rank'> {
  const rarity = rarityOf(hero.id);
  const tier = overallPower(rarity, 1);
  const stats = Math.max(0, Math.round(statPoints(hero.stats) - TIER_BASE_OVRL[rarity]));
  const weapon = weaponPower(hero.id);
  const perks = getPerks(hero.id, 20).length * 25;
  return { hero, tier, stats, weapon, perks, score: tier + stats + weapon + perks };
}

// The heroes that are ranked and can be voted for: everyone except the World Tour's country heroes.
export const RANKED_HEROES = CHARACTERS.filter((c) => !WORLD_HERO_IDS.includes(c.id));

export function heroRanking(): HeroScore[] {
  return RANKED_HEROES.map(heroScore)
    .sort((a, b) => b.score - a.score || a.hero.name.localeCompare(b.hero.name))
    .map((h, i) => ({ ...h, rank: i + 1 }));
}

export function powerRankOf(heroId: string): number | null {
  return heroRanking().find((h) => h.hero.id === heroId)?.rank ?? null;
}

let cached: Map<string, number> | null = null;
// Every hero's rank, worked out once.
export function powerRanks(): Map<string, number> {
  if (!cached) cached = new Map(heroRanking().map((h) => [h.hero.id, h.rank]));
  return cached;
}
