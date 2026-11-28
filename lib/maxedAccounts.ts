import { GODLY_NICKNAME } from '../components/admin/tiers';
import { UNLOCKABLE_CHARACTERS } from '../components/rpg/gacha';
import { CHARACTERS } from '../components/rpg/pixelArt';
import { MAX_HERO_LEVEL } from '../components/rpg/progression';

// The Godly Admin's account has every hero, each at the max level, for good. It's worked out whenever the
// account is read (not written once to the database), so heroes added later are included automatically.

export const hasEverything = (nickname: string | null | undefined) => nickname?.toLowerCase() === GODLY_NICKNAME;

export const allOwnedHeroes = (): string[] => [...UNLOCKABLE_CHARACTERS];

export const allMaxedLevels = (): Record<string, number> => Object.fromEntries(CHARACTERS.map((c) => [c.id, MAX_HERO_LEVEL]));
