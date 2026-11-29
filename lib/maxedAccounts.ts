import { GODLY_NICKNAME } from '../components/admin/tiers';
import { UNLOCKABLE_CHARACTERS } from '../components/rpg/gacha';
import { CHARACTERS } from '../components/rpg/pixelArt';
import { MAX_HERO_LEVEL } from '../components/rpg/progression';

// The Godly Admin's account has every hero, each at the max level, as soon as a hero is added (event heroes too).
// It's worked out whenever the account is read, not written once to the database.

export const hasEverything = (nickname: string | null | undefined) => nickname?.toLowerCase() === GODLY_NICKNAME;

// Everything the account has: every hero, plus whatever else it really owns.
export const godlyOwned = (stored: string[]): string[] => [...new Set([...UNLOCKABLE_CHARACTERS, ...stored])];

export const godlyLevels = (stored: Record<string, number>): Record<string, number> => ({
  ...stored,
  ...Object.fromEntries(CHARACTERS.map((c) => [c.id, MAX_HERO_LEVEL])),
});
