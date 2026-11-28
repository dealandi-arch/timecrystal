import { GODLY_NICKNAME } from '../components/admin/tiers';
import { UNLOCKABLE_CHARACTERS } from '../components/rpg/gacha';
import { CHARACTERS } from '../components/rpg/pixelArt';
import { MAX_HERO_LEVEL } from '../components/rpg/progression';
import { WORLD_HERO_IDS, worldTourOver } from '../components/rpg/worldTour';

// The Godly Admin's account has every hero, each at the max level. It's worked out whenever the account is read
// (not written once to the database), so heroes added later are included automatically.
// One exception: while the World Tour is running, its heroes have to be earned like everyone else's. When the
// event ends, any the account didn't get are added too.

export const hasEverything = (nickname: string | null | undefined) => nickname?.toLowerCase() === GODLY_NICKNAME;

const heldBack = (heroId: string) => !worldTourOver() && WORLD_HERO_IDS.includes(heroId);

// Everything the account has: all heroes that aren't held back, plus whatever it really owns.
export const godlyOwned = (stored: string[]): string[] => [...new Set([...UNLOCKABLE_CHARACTERS.filter((id) => !heldBack(id)), ...stored])];

export const godlyLevels = (stored: Record<string, number>): Record<string, number> => ({
  ...stored,
  ...Object.fromEntries(CHARACTERS.filter((c) => !heldBack(c.id)).map((c) => [c.id, MAX_HERO_LEVEL])),
});
