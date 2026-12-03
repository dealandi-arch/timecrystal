import { getSupabase } from './supabase';
import { MAX_WORLD_LEVEL, levelFromXp, xpToReach } from '../components/world/rules';
import { decodeSeen, encodeSeen, mergeSeen } from '../components/world/atlas';

// What the open world keeps about you on your profile (profiles.world), and helpers the world's endpoints share.

export interface WorldSave {
  xp?: number;
  at?: number; // when XP was last added (ms)
  seen?: string; // the explored map
  monsters?: Record<string, number>; // how many of each monster you've defeated
  bar?: string[]; // the items on your hotbar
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

export function mergeWorld(old: WorldSave, add: { gain?: number; seen?: unknown; monsters?: unknown; bar?: unknown }, now: number): WorldSave {
  const next: WorldSave = { ...old, at: now };
  next.xp = Math.min(MAX_XP, (old.xp ?? 0) + (add.gain ?? 0));
  if (typeof add.seen === 'string') next.seen = encodeSeen(mergeSeen(decodeSeen(old.seen), decodeSeen(add.seen)));
  if (add.monsters && typeof add.monsters === 'object') {
    const kills = { ...(old.monsters ?? {}) };
    for (const [id, n] of Object.entries(add.monsters as Record<string, unknown>)) {
      const count = Math.min(300, Math.max(0, Math.floor(Number(n))));
      if (count && /^[a-z]{2,20}$/.test(id)) kills[id] = (kills[id] ?? 0) + count;
    }
    next.monsters = kills;
  }
  if (Array.isArray(add.bar)) next.bar = (add.bar as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 3);
  return next;
}

export interface Effects {
  pvpDamage?: number; // ms until
  pvpGuard?: number;
  guard?: number; // all damage reduced
  cd?: Record<string, number>; // item id → ms when it can be used again
}
export const active = (until: number | undefined, now: number) => typeof until === 'number' && until > now;
