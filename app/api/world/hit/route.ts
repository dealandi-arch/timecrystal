import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { type Effects, active, addProficiency, addTeamPoints, loadWorld, levelOfWorld, saveWorld, requireWorld, teamOf } from '../../../../lib/worldServer';
import { TEAM_POINTS } from '../../../../components/world/teams';
import { playerDamage } from '../../../../components/world/rules';
import { PROFICIENCY_FOR, proficiencyBonus, smithBonus, statBonus } from '../../../../components/world/economy';
import { townAt } from '../../../../components/world/atlas';

export const dynamic = 'force-dynamic';

// A hit on another player. Both of you need PvP on, you both need to have been seen recently, and you can't be
// in a town (towns are safe). The server works out the damage from your level and your boosts: the client only
// says who it hit.
//   POST { target }  →  { damage }
const REACH = 36; // shots fly; and positions are about a second old
const MIN_GAP_MS = 320;
const FRESH_MS = 10000;

interface Row {
  profile_id: string;
  x: number;
  z: number;
  pvp: boolean;
  level: number;
  hero: string;
  effects: Effects | null;
  pending: number;
  last_hit_at: string | null;
  updated_at: string;
}

export async function POST(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const target = String(body?.target ?? '');
  if (!target || target === me) return NextResponse.json({ error: 'Pick another player.' }, { status: 400 });
  const supabase = getSupabase();
  const { data } = await supabase.from('world_players').select('*').in('profile_id', [me, target]);
  const rows = (data ?? []) as unknown as Row[];
  const mine = rows.find((r) => r.profile_id === me);
  const theirs = rows.find((r) => r.profile_id === target);
  const now = Date.now();
  if (!mine || !theirs) return NextResponse.json({ error: 'They’re not here.' }, { status: 404 });
  if (!mine.pvp || !theirs.pvp) return NextResponse.json({ error: 'Both players need PvP on.' }, { status: 403 });
  if (now - new Date(mine.updated_at).getTime() > FRESH_MS || now - new Date(theirs.updated_at).getTime() > FRESH_MS) return NextResponse.json({ error: 'That player left.' }, { status: 404 });
  if (townAt(mine.x, mine.z) || townAt(theirs.x, theirs.z)) return NextResponse.json({ error: 'Towns are safe.' }, { status: 403 });
  if (Math.hypot(mine.x - theirs.x, mine.z - theirs.z) > REACH) return NextResponse.json({ error: 'Too far away.' }, { status: 400 });
  if (mine.last_hit_at && now - new Date(mine.last_hit_at).getTime() < MIN_GAP_MS) return NextResponse.json({ damage: 0 });

  const { world } = await loadWorld(me);
  let damage = playerDamage(Math.max(1, levelOfWorld(world), mine.level)) * statBonus(world.stats ?? {}).damage * smithBonus(world.smith ?? 0) * proficiencyBonus(world.hero ? world.mastery?.[world.hero] ?? 0 : 0);
  if (active(mine.effects?.pvpDamage, now)) damage *= 1.5;
  if (active(theirs.effects?.pvpGuard, now)) damage *= 0.5;
  if (active(theirs.effects?.guard, now)) damage *= 0.4;
  damage = Math.max(1, Math.round(damage));
  await supabase.from('world_players').update({ last_hit_at: new Date(now).toISOString() }).eq('profile_id', me);
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: fresh } = await supabase.from('world_players').select('pending').eq('profile_id', target).maybeSingle();
    const before = Number((fresh as { pending?: number } | null)?.pending ?? 0);
    const { data: done } = await supabase.from('world_players').update({ pending: before + damage }).eq('profile_id', target).eq('pending', before).select('profile_id');
    if (done?.length) {
      // a landed hit in a real fight raises your hero's proficiency a little (best effort: a busy save is skipped)
      const w = JSON.parse(JSON.stringify(world));
      if (addProficiency(w, w.hero, PROFICIENCY_FOR.pvpHit)) await saveWorld(me, w).catch(() => false);
      // Teams Battle: a hit on someone from another team scores
      const [mine2, theirs2] = await Promise.all([teamOf(me), teamOf(target)]);
      if (mine2 && theirs2 && mine2.team !== theirs2.team) await addTeamPoints(me, TEAM_POINTS.pvpHit);
      return NextResponse.json({ damage });
    }
  }
  return NextResponse.json({ damage: 0 });
}
