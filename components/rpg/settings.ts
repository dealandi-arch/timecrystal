// Player preferences, kept in this browser.
export interface GameSettings {
  autoSpeciality: boolean; // activate the hero's speciality as soon as they are chosen
  autoWeapon: boolean; // start every level holding the signature weapon instead of the basic gun
  musicOn: boolean;
  sfxOn: boolean;
  animations: boolean; // special-attack cinematics, the loading screen and moving page effects
}

// the speciality and the special weapon are on unless you turn them off
export const DEFAULT_SETTINGS: GameSettings = { autoSpeciality: true, autoWeapon: true, musicOn: true, sfxOn: true, animations: true };
// settings saved before version 2 had both off by default, so they start on again once
const VERSION = 2;

const STORAGE_KEY = 'timeCrystalSettings';

export function loadSettings(): GameSettings {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    const fresh = parsed?.v !== VERSION;
    return {
      autoSpeciality: fresh || parsed?.autoSpeciality !== false,
      autoWeapon: fresh || parsed?.autoWeapon !== false,
      musicOn: parsed?.musicOn !== false,
      sfxOn: parsed?.sfxOn !== false,
      animations: parsed?.animations !== false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

// the whole page stands still when animations are off (see .tc-still in globals.css)
export function applyAnimations(on: boolean) {
  if (typeof document !== 'undefined') document.documentElement.classList?.toggle('tc-still', !on);
}

export function persistSettings(settings: GameSettings) {
  applyAnimations(settings.animations);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, v: VERSION }));
  } catch {
    /* storage unavailable: settings last for this visit only */
  }
}
