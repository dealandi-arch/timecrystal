import type { LevelDef } from './levels';
import { eventLevel } from './paths';
import { WORLD_HEROES, worldLevelId } from './worldTour';

// The first LEVEL_THEMES entry that belongs to the World Tour (one per country, in order).
const FIRST_WORLD_THEME = 16;

let cached: LevelDef[] | null = null;

// One level per country, the same map for everyone. They get a little harder as the tour goes on.
export function worldTourLevels(): LevelDef[] {
  if (!cached) {
    cached = WORLD_HEROES.map((w, i) => eventLevel(worldLevelId(w.id), `World Tour · ${w.country}: ${w.levelName}`, w.style, FIRST_WORLD_THEME + i, 1 + Math.floor(i * 0.5)));
  }
  return cached;
}

export const worldTourLevel = (heroId: string) => worldTourLevels().find((l) => l.id === worldLevelId(heroId));
