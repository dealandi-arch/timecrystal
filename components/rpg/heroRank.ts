import { CHARACTERS } from './pixelArt';
import { WORLD_HERO_IDS } from './worldTour';

// The only character ranking is the players' vote (/heroes). These are the heroes that can be voted for:
// everyone except the World Tour's country heroes.
export const RANKED_HEROES = CHARACTERS.filter((c) => !WORLD_HERO_IDS.includes(c.id));
