import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { loadWorld, levelOfWorld, requireWorld, teamsEvent } from '../../../../lib/worldServer';
import { CHARACTERS } from '../../../../components/rpg/pixelArt';
import { WORLD_HALF } from '../../../../components/world/atlas';

export const dynamic = 'force-dynamic';

// Everyone on the island shares one world. About once a second each player sends where they are and gets back the
// players near them, and any damage another player did to them.
//   POST { x, z, yaw, hp, maxHp, hero, pvp }  →  { others: [...], hurt }
const NEAR = 280;
const FRESH_MS = 10000;
const num = (v: unknown, lo: number, hi: number, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export async function POST(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const { ready, world, name } = await loadWorld(me);
  if (!ready) return NextResponse.json({ others: [], hurt: 0, saved: false });
  const hero = CHARACTERS.some((c) => c.id === body?.hero) ? String(body.hero) : 'wanderer';
  const x = num(body?.x, -WORLD_HALF, WORLD_HALF);
  const z = num(body?.z, -WORLD_HALF, WORLD_HALF);
  const maxHp = Math.round(num(body?.maxHp, 1, 5000, 100));

  // the damage other players did to me since last time, then back to zero
  const { data: row } = await supabase.from('world_players').select('pending, effects').eq('profile_id', me).maybeSingle();
  const hurt = Math.max(0, Math.floor(Number((row as { pending?: number } | null)?.pending ?? 0)));
  // a teleport waiting for you (an admin, or the server)
  const effects = { ...(((row as { effects?: Record<string, unknown> } | null)?.effects ?? {}) as Record<string, unknown>) };
  const tp = effects.tp as { x: number; z: number; why: string; at: number } | undefined;
  if (tp) delete effects.tp;
  await supabase.from('world_players').upsert({
    profile_id: me,
    name,
    hero,
    x,
    z,
    yaw: num(body?.yaw, -10, 10),
    hp: Math.round(num(body?.hp, 0, maxHp, maxHp)),
    max_hp: maxHp,
    level: levelOfWorld(world),
    pvp: !!body?.pvp,
    vx: num(body?.vx, -40, 40),
    vz: num(body?.vz, -40, 40),
    look: world.look ?? null,
    pending: 0,
    ...(tp ? { effects, x: tp.x, z: tp.z } : {}),
    updated_at: new Date().toISOString(),
  });
  const since = new Date(Date.now() - FRESH_MS).toISOString();
  const { data } = await supabase.from('world_players').select('profile_id, name, hero, x, z, yaw, hp, max_hp, level, pvp, vx, vz, look').gte('updated_at', since).neq('profile_id', me).limit(120);
  const others = ((data ?? []) as { profile_id: string; name: string; hero: string; x: number; z: number; yaw: number; hp: number; max_hp: number; level: number; pvp: boolean; vx?: number; vz?: number; look?: unknown }[])
    .filter((p) => Math.hypot(p.x - x, p.z - z) <= NEAR)
    .slice(0, 40)
    .map((p) => ({ id: p.profile_id, name: p.name, hero: p.hero, x: p.x, z: p.z, yaw: p.yaw, hp: p.hp, maxHp: p.max_hp, level: p.level, pvp: p.pvp, vx: p.vx ?? 0, vz: p.vz ?? 0, look: p.look ?? null }));
  // team colours (Teams Battle)
  const event = await teamsEvent();
  const { data: teamRows } = await supabase.from('world_teams').select('profile_id, team').eq('season', event.season).in('profile_id', [me, ...others.map((o) => o.id)]);
  const teamOf = new Map(((teamRows ?? []) as { profile_id: string; team: string }[]).map((r) => [r.profile_id, r.team]));
  return NextResponse.json({ others: others.map((o) => ({ ...o, team: teamOf.get(o.id) ?? null })), hurt, saved: true, team: teamOf.get(me) ?? null, tp: tp ?? null });
}

// Leaving the world takes you off everyone else's screen.
export async function DELETE(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  await getSupabase().from('world_players').delete().eq('profile_id', auth.profileId);
  return NextResponse.json({ ok: true });
}
