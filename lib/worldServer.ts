import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from './supabase';
import { requireSession } from './collectionServer';
import { adminTierOf } from './admin';
import type { AdminTier } from '../components/admin/tiers';
import { DEFAULT_EVENT, type TeamId, type TeamsEvent } from '../components/world/teams';
import { MAX_WORLD_LEVEL, levelFromXp, xpToReach } from '../components/world/rules';
import { TOWNS, decodeSeen, encodeSeen, islandAt, mergeSeen } from '../components/world/atlas';
import { QUIRK_COINS, quirkOf } from '../components/world/quirks';
import { COINS_PER_XP, START_CRYSTALS, type Stats, crystalsForMastery, masteryLevel, proficiencyFromKills } from '../components/world/economy';
import { MONSTER_BY_ID } from '../components/world/monsters';
import type { Look } from '../components/world/look';
import { CHARACTERS } from '../components/rpg/pixelArt';

// What the open world keeps about you on your profile (profiles.world), and helpers the world's endpoints share.

export interface WorldSave {
  xp?: number;
  at?: number; // when XP was last added (ms)
  seen?: string; // the explored map
  monsters?: Record<string, number>; // how many of each monster you've defeated
  bar?: string[]; // the items on your hotbar
  coins?: number;
  crystals?: number;
  inv?: Record<string, number>; // shop wares you're carrying
  smith?: number; // blacksmith upgrades
  stats?: Partial<Stats>;
  hero?: string; // the hero you play in the world
  mastery?: Record<string, number>; // mastery points per hero
  arts?: Record<string, string[]>; // mastery arts unlocked per hero
  look?: Look;
  bounty?: { town: string; day: number; base: number } | null;
  bountyDone?: string[]; // town:day
  relics?: string[];
  secretDone?: boolean;
  pos?: { x: number; z: number; at: number }; // where you were last
  bonusPoints?: number; // extra stat points (raid bosses)
  flight?: { level: number; xp: number }; // the Flight skill
  raidsClaimed?: string[]; // raid:round rewards collected
  met?: string[]; // the masters you have met
  secretPasses?: number; // one-time passes to the Secret Isle (given by the Godly or Co-Godly Admin)
  secretUntil?: number; // a pass in use lets you through the mist until then
  recallAt?: number; // when you last went home
  quests?: Record<string, { monster: string; need: number; base: number; day: number }>; // jobs from islanders
  questsDone?: string[]; // person:day
  found?: string[]; // secret places found
  portalAt?: number;
  served?: string[]; // svc:person:day, the islanders who did you a favour today
  dug?: string[]; // spot:day, the treasure you dug up
}
export const MAX_XP = xpToReach(MAX_WORLD_LEVEL) + 1000;

export async function loadWorld(profileId: string): Promise<{ ready: boolean; world: WorldSave; name: string }> {
  const { data, error } = await getSupabase().from('profiles').select('world, nickname, display_name').eq('id', profileId).maybeSingle();
  if (error) {
    // an older database without display names, or without the world column
    const second = await getSupabase().from('profiles').select('world, nickname').eq('id', profileId).maybeSingle();
    const row = second.data as { world?: WorldSave; nickname?: string } | null;
    return { ready: !second.error, world: row?.world ?? {}, name: row?.nickname ?? 'Player' };
  }
  const row = data as { world?: WorldSave; nickname?: string; display_name?: string | null } | null;
  return { ready: true, world: row?.world ?? {}, name: row?.display_name || row?.nickname || 'Player' };
}

export async function saveWorld(profileId: string, world: WorldSave): Promise<boolean> {
  const { data, error } = await getSupabase().from('profiles').update({ world }).eq('id', profileId).select('id');
  return !error && !!data?.length;
}

export const levelOfWorld = (w: WorldSave) => levelFromXp(w.xp ?? 0);

export const crystalsOf = (w: WorldSave) => w.crystals ?? START_CRYSTALS;

// XP also earns coins, and mastery for the hero you're playing (with crystals each time its mastery level rises).
// The fastest anyone can travel (a boat), with some room for lag. A saved position further than this from the last
// one is ignored, so nobody can warp by sending a made-up position.
// Add proficiency to a hero, paying 💠 Mastery Crystals for every new rank it reaches.
export function addProficiency(w: WorldSave, hero: string | null | undefined, points: number): number {
  if (!hero || !(points > 0)) return 0;
  const mastery = { ...(w.mastery ?? {}) };
  const before = masteryLevel(mastery[hero] ?? 0);
  mastery[hero] = (mastery[hero] ?? 0) + Math.round(points);
  const after = masteryLevel(mastery[hero]);
  let crystals = crystalsOf(w);
  for (let l = before + 1; l <= after; l++) crystals += crystalsForMastery(l);
  w.mastery = mastery;
  w.crystals = crystals;
  return Math.round(points);
}

export const MAX_TRAVEL_SPEED = 110; // the fastest flier, fully trained, with every speed boost, plus room
const FIRST_SAVE_REACH = 700;
export function mergeWorld(old: WorldSave, add: { gain?: number; seen?: unknown; monsters?: unknown; bar?: unknown; hero?: unknown; pos?: unknown; flown?: unknown }, now: number): WorldSave {
  const next: WorldSave = { ...old, at: now };
  // the Flight skill grows with time spent flying (never more than the time since the last save)
  const flown = Math.min(Math.max(0, Number(add.flown) || 0), old.at ? Math.max(0, (now - old.at) / 1000) + 5 : 30, 900);
  if (flown > 0) next.flight = { level: 0, ...(old.flight ?? {}), xp: Math.round(((old.flight?.xp ?? 0) + flown) * 10) / 10 };
  const gain = add.gain ?? 0;
  next.xp = Math.min(MAX_XP, (old.xp ?? 0) + gain);
  const hero = typeof add.hero === 'string' && CHARACTERS.some((c) => c.id === add.hero) ? add.hero : old.hero;
  if (hero && gain > 0) {
    const mastery = { ...(old.mastery ?? {}) };
    const before = masteryLevel(mastery[hero] ?? 0);
    // proficiency: the XP itself, plus what the monsters you beat are worth (capped by that XP)
    const kills: Record<string, number> = {};
    if (add.monsters && typeof add.monsters === 'object')
      for (const [id, n] of Object.entries(add.monsters as Record<string, unknown>)) kills[id] = Math.min(300, Math.max(0, Math.floor(Number(n)) || 0));
    mastery[hero] = (mastery[hero] ?? 0) + gain + proficiencyFromKills(kills, (id) => MONSTER_BY_ID.get(id)?.level, old.monsters ?? {}, gain);
    const after = masteryLevel(mastery[hero]);
    let crystals = crystalsOf(old);
    for (let l = before + 1; l <= after; l++) crystals += crystalsForMastery(l);
    next.mastery = mastery;
    next.crystals = crystals;
  }
  const p = add.pos as { x?: unknown; z?: unknown } | undefined;
  const px = Number(p?.x);
  const pz = Number(p?.z);
  if (Number.isFinite(px) && Number.isFinite(pz) && Math.abs(px) <= 3000 && Math.abs(pz) <= 3000) {
    const last = old.pos;
    // with no saved position yet, you start in a town (or your house, which is in one)
    const ok = last ? Math.hypot(px - last.x, pz - last.z) <= ((now - last.at) / 1000) * MAX_TRAVEL_SPEED + 120 : TOWNS.some((t) => Math.hypot(px - t.x, pz - t.z) <= FIRST_SAVE_REACH);
    if (ok) next.pos = { x: Math.round(px * 10) / 10, z: Math.round(pz * 10) / 10, at: now };
  }
  if (typeof add.seen === 'string') next.seen = encodeSeen(mergeSeen(decodeSeen(old.seen), decodeSeen(add.seen)));
  if (add.monsters && typeof add.monsters === 'object') {
    const kills = { ...(old.monsters ?? {}) };
    for (const [id, n] of Object.entries(add.monsters as Record<string, unknown>)) {
      const count = Math.min(300, Math.max(0, Math.floor(Number(n))));
      if (count && /^[a-z]{2,20}$/.test(id)) kills[id] = (kills[id] ?? 0) + count;
    }
    next.monsters = kills;
  }
  if (Array.isArray(add.bar)) next.bar = (add.bar as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 5);
  // coins come with XP; a Gold Rush island pays more
  next.coins = (old.coins ?? 0) + Math.floor(gain * COINS_PER_XP * coinBonusAt(next.pos ?? old.pos));
  return next;
}
export function coinBonusAt(pos: { x: number; z: number } | undefined | null): number {
  if (!pos) return 1;
  const spot = islandAt(pos.x, pos.z);
  const q = spot && spot.t < 1 ? quirkOf(spot.island.id) : null;
  return (q && QUIRK_COINS[q.id]) || 1;
}

export interface Effects {
  pvpDamage?: number; // ms until
  pvpGuard?: number;
  guard?: number; // all damage reduced
  cd?: Record<string, number>; // item id → ms when it can be used again
}
export const active = (until: number | undefined, now: number) => typeof until === 'number' && until > now;

// ----- who may play on the island: admins (every tier) and the players an admin lets in -----
export type WorldAuth = { ok: true; profileId: string; tier: AdminTier | null } | { ok: false; response: NextResponse };
export async function worldAccessOf(profileId: string): Promise<{ allowed: boolean; tier: AdminTier | null; listReady: boolean }> {
  const tier = await adminTierOf(profileId);
  const { data, error } = await getSupabase().from('world_access').select('profile_id').eq('profile_id', profileId).maybeSingle();
  return { allowed: !!tier || (!error && !!data), tier, listReady: !error };
}
export async function requireWorld(req: NextRequest): Promise<WorldAuth> {
  const auth = requireSession(req);
  if (!auth.ok) return auth;
  const access = await worldAccessOf(auth.profileId);
  if (!access.allowed) return { ok: false, response: NextResponse.json({ error: 'The island is invite-only: an admin has to let you in.', locked: true }, { status: 403 }) };
  return { ok: true, profileId: auth.profileId, tier: access.tier };
}

// ----- Teams Battle -----
export async function teamsEvent(): Promise<TeamsEvent> {
  const { data, error } = await getSupabase().from('world_settings').select('data').eq('id', 'teams').maybeSingle();
  if (error || !data) return DEFAULT_EVENT;
  return { ...DEFAULT_EVENT, ...((data as { data: Partial<TeamsEvent> }).data ?? {}) };
}
export async function teamOf(profileId: string, season?: number): Promise<{ team: TeamId; points: number } | null> {
  const s = season ?? (await teamsEvent()).season;
  const { data } = await getSupabase().from('world_teams').select('team, points, season').eq('profile_id', profileId).maybeSingle();
  const row = data as { team: TeamId; points: number; season: number } | null;
  return row && row.season === s ? { team: row.team, points: row.points } : null;
}
// Add points for someone's team (only while the event is on, and only if they've picked a team this season).
export async function addTeamPoints(profileId: string, points: number): Promise<void> {
  if (!(points > 0)) return;
  try {
    const event = await teamsEvent();
    if (!event.active) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data } = await getSupabase().from('world_teams').select('points, season').eq('profile_id', profileId).maybeSingle();
      const row = data as { points: number; season: number } | null;
      if (!row || row.season !== event.season) return;
      const { data: done } = await getSupabase().from('world_teams').update({ points: row.points + Math.round(points) }).eq('profile_id', profileId).eq('points', row.points).select('profile_id');
      if (done?.length) return;
    }
  } catch {
    /* the event tables aren't set up yet */
  }
}

// Move a player somewhere (an admin teleport, a portal, going home): their saved position and their place in the
// shared world both change, and their game is told to jump there.
export async function movePlayerTo(profileId: string, x: number, z: number, why: string, y?: number): Promise<boolean> {
  const supabase = getSupabase();
  let saved = false;
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    const { world } = await loadWorld(profileId);
    saved = await saveWorld(profileId, { ...world, pos: { x, z, at: Date.now() } });
  }
  const { data } = await supabase.from('world_players').select('effects').eq('profile_id', profileId).maybeSingle();
  const effects = { ...(((data as { effects?: Record<string, unknown> } | null)?.effects ?? {}) as Record<string, unknown>), tp: { x, z, ...(y !== undefined ? { y } : {}), why, at: Date.now() } };
  await supabase.from('world_players').update({ x, z, effects }).eq('profile_id', profileId);
  return saved;
}
