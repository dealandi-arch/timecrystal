import { type LookPart, composeHumanLook } from '../rpg/pixelArt';
import { KDV_PLAYER_BY_ID, KDV_TEAM_BY_ID, type Position } from './database';

// Every Cup player's pixel-art look, built from the same parts as the game's heroes and worn in their club's colour.
// The same player always looks the same. (They are not heroes in the main game.)

function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const SKIN = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
const HAIR = ['#111827', '#451a03', '#92400e', '#d97706', '#fbbf24', '#e5e7eb', '#7c2d12', '#1e3a8a', '#6d28d9', '#065f46'];
const BUILDS: Record<Position, LookPart[]> = {
  GRD: ['BULKY', 'BROAD'],
  WRD: ['BROAD', 'BULKY', 'NEUTRAL'],
  BRK: ['BULKY', 'BROAD'],
  STR: ['SLIM', 'NEUTRAL', 'BROAD'],
  WVR: ['NEUTRAL', 'SLIM'],
  MND: ['DRESS', 'NEUTRAL', 'ROBE'],
  SEE: ['ROBE', 'NEUTRAL', 'DRESS'],
};
// Gear that suits the job. An empty string means bare-headed.
const GEAR: Record<Position, (LookPart | '')[]> = {
  GRD: ['OPEN_HELM', 'HORNED_HELM', '', 'BANDANA'],
  WRD: ['OPEN_HELM', 'BANDANA', 'SCARF', ''],
  BRK: ['HORNED_HELM', 'BANDANA', 'EYEPATCH', ''],
  STR: ['BANDANA', 'WINGED_HELM', 'SCARF', ''],
  WVR: ['FEATHER_CAP', 'HEADSET', 'SCARF', 'SPECTACLES'],
  MND: ['BANDANA', 'SPECTACLES', 'SCARF', ''],
  SEE: ['HOOD', 'WIZARD_HAT', 'MONOCLE', 'CROWN'],
};
const SHORT_HAIR: LookPart[] = ['SHORT', 'SPIKY', 'MESSY', 'MEDIUM'];
const LONG_HAIR: LookPart[] = ['LONG', 'PONYTAIL', 'BUN', 'BOB', 'PIGTAILS', 'MEDIUM'];
// Names that carry a title decide the look; everyone else is picked from the name.
const TITLED_LONG = /^(Dame|Sister|Madame|Nurse|Crow Mother)\b/;
const TITLED_SHORT = /^(Sir|Captain|Old|Dockmaster|Strongman|Keeper|Doctor Wren)\b/;

function darker(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const part = (v: number) => Math.round(v * 0.62).toString(16).padStart(2, '0');
  return `#${part((n >> 16) & 255)}${part((n >> 8) & 255)}${part(n & 255)}`;
}

export function kdvLookParts(playerId: string) {
  const player = KDV_PLAYER_BY_ID.get(playerId);
  // AI reserves (not cards) wear their club's colour too.
  const teamId = player?.teamId ?? playerId.split('-')[0];
  const pos: Position = player?.pos ?? 'STR';
  const name = player?.name ?? playerId;
  const team = KDV_TEAM_BY_ID.get(teamId);
  const h = hashOf(playerId);
  const pick = <T,>(list: T[], shift: number): T => list[(h >>> shift) % list.length];
  const long = TITLED_LONG.test(name) || (!TITLED_SHORT.test(name) && ((h >>> 3) & 1) === 1);
  const gear = pick(GEAR[pos], 7);
  const parts: LookPart[] = [pick(BUILDS[pos], 1), 'HEAD'];
  if (long) parts.push('LIPS');
  else if ((h >>> 19) % 4 === 0) parts.push((h >>> 21) % 2 ? 'BEARD' : 'MUSTACHE');
  parts.push(pick(long ? LONG_HAIR : SHORT_HAIR, 11));
  if (gear) parts.push(gear);
  const kit = team?.color ?? '#64748b';
  return {
    parts,
    tones: { s: pick(SKIN, 13), h: pick(HAIR, 17), a: pick(['#fde047', '#f8fafc', '#38bdf8', '#f472b6', '#4ade80'], 23) },
    clothes: { o: '#0b1020', y: kit, d: darker(kit) },
  };
}

export function kdvLook(playerId: string) {
  const { parts, tones, clothes } = kdvLookParts(playerId);
  return composeHumanLook(`kdv-${playerId}`, parts, tones, clothes);
}
