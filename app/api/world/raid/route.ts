import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { addProficiency, addTeamPoints, crystalsOf, loadWorld, saveWorld, requireWorld } from '../../../../lib/worldServer';
import { TEAM_POINTS } from '../../../../components/world/teams';
import { RAIDS, RAID_BY_ID, RAID_DPS_CAP, RAID_REACH, RAID_RESPAWN_MS, RAID_REWARD, earnedShare } from '../../../../components/world/raids';

export const dynamic = 'force-dynamic';

// Boss raids, shared by everyone: one health bar per boss, kept here.
//   GET                          every raid: health, round, when it comes back, and how much you've done
//   POST { action: 'hit', raid, damage }   your damage since your last report (counted up to a sensible rate)
//   POST { action: 'claim', raid }         collect your reward once it's beaten
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Raids aren’t set up yet. The site owner has to run the new SQL (world_raids).', 503);

interface Row {
  id: string;
  hp: number;
  max_hp: number;
  round: number;
  defeated_at: string | null;
  damage: Record<string, { d: number; at: number }> | null;
}

// Make sure every raid has a row, and bring back the ones that have been beaten long enough.
async function rows(): Promise<Row[] | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('world_raids').select('*');
  if (error) return null;
  const have = new Map(((data ?? []) as Row[]).map((r) => [r.id, r]));
  const now = Date.now();
  for (const raid of RAIDS) {
    const r = have.get(raid.id);
    if (!r) {
      const fresh = { id: raid.id, hp: raid.hp, max_hp: raid.hp, round: 1, defeated_at: null, damage: {} };
      await supabase.from('world_raids').upsert(fresh, { onConflict: 'id', ignoreDuplicates: true });
      have.set(raid.id, fresh);
    } else if (r.defeated_at && now - new Date(r.defeated_at).getTime() > RAID_RESPAWN_MS) {
      const back = { hp: raid.hp, max_hp: raid.hp, round: r.round + 1, defeated_at: null, damage: {} };
      const { data: done } = await supabase.from('world_raids').update(back).eq('id', r.id).eq('round', r.round).select('*');
      have.set(raid.id, ((done ?? [])[0] as Row) ?? { ...r, ...back });
    }
  }
  return RAIDS.map((raid) => have.get(raid.id)!);
}

const view = (r: Row, me: string, claimed: string[]) => {
  const mine = r.damage?.[me]?.d ?? 0;
  return {
    id: r.id,
    hp: Math.max(0, r.hp),
    max: r.max_hp,
    round: r.round,
    defeatedAt: r.defeated_at,
    backAt: r.defeated_at ? new Date(r.defeated_at).getTime() + RAID_RESPAWN_MS : null,
    mine,
    fighters: Object.keys(r.damage ?? {}).length,
    claimable: !!r.defeated_at && earnedShare(mine, r.max_hp) && !claimed.includes(`${r.id}:${r.round}`),
  };
};

export async function GET(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const list = await rows();
  if (!list) return notReady();
  const { world } = await loadWorld(auth.profileId);
  return NextResponse.json({ raids: list.map((r) => view(r, auth.profileId, world.raidsClaimed ?? [])) });
}

export async function POST(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const raid = RAID_BY_ID.get(String(body?.raid ?? ''));
  if (!raid) return bad('Unknown raid.');
  const supabase = getSupabase();
  const list = await rows();
  if (!list) return notReady();

  if (body?.action === 'hit') {
    // you have to be at the raid (your position from the world)
    const { data: pos } = await supabase.from('world_players').select('x, z').eq('profile_id', me).maybeSingle();
    const at = pos as { x: number; z: number } | null;
    const near = !!at && Math.hypot(at.x - raid.x, at.z - raid.z) <= RAID_REACH;
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data } = await supabase.from('world_raids').select('*').eq('id', raid.id).maybeSingle();
      const r = data as Row | null;
      if (!r) return notReady();
      const { world } = await loadWorld(me);
      if (r.defeated_at || r.hp <= 0 || !near) return NextResponse.json({ raid: view(r, me, world.raidsClaimed ?? []), counted: 0 });
      const now = Date.now();
      const mine = r.damage?.[me];
      // damage counts up to a sensible rate since your last report: anything over is quietly left out
      const seconds = Math.min(6, Math.max(0.5, mine ? (now - mine.at) / 1000 : 2));
      const counted = Math.max(0, Math.min(Math.round(Number(body?.damage) || 0), Math.round(RAID_DPS_CAP * seconds), r.hp));
      const hp = r.hp - counted;
      const damage = { ...(r.damage ?? {}), [me]: { d: (mine?.d ?? 0) + counted, at: now } };
      const next = { hp, damage, ...(hp <= 0 ? { defeated_at: new Date(now).toISOString() } : {}) };
      const { data: done } = await supabase.from('world_raids').update(next).eq('id', r.id).eq('round', r.round).eq('hp', r.hp).select('*');
      if (done?.length) {
        if (counted >= TEAM_POINTS.raidDamage) await addTeamPoints(me, Math.floor(counted / TEAM_POINTS.raidDamage));
        return NextResponse.json({ raid: view(done[0] as Row, me, world.raidsClaimed ?? []), counted, beaten: hp <= 0 });
      }
    }
    return bad('Busy. Try again.', 409);
  }

  if (body?.action === 'claim') {
    const r = list.find((x) => x.id === raid.id)!;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { world } = await loadWorld(me);
      const key = `${r.id}:${r.round}`;
      if ((world.raidsClaimed ?? []).includes(key)) return bad('You’ve already collected this one.');
      if (!r.defeated_at) return bad('It isn’t beaten yet.');
      if (!earnedShare(r.damage?.[me]?.d ?? 0, r.max_hp)) return bad('You didn’t help enough to share this one. Hit it harder next time!');
      const w = JSON.parse(JSON.stringify(world));
      w.coins = (w.coins ?? 0) + RAID_REWARD.coins;
      w.crystals = crystalsOf(w) + RAID_REWARD.crystals;
      w.xp = (w.xp ?? 0) + RAID_REWARD.xp;
      w.bonusPoints = (w.bonusPoints ?? 0) + RAID_REWARD.points;
      addProficiency(w, w.hero, RAID_REWARD.proficiency);
      w.raidsClaimed = [...(w.raidsClaimed ?? []).slice(-60), key];
      if (await saveWorld(me, w))
        return NextResponse.json({
          message: `${raid.icon} ${raid.name} beaten! 🪙${RAID_REWARD.coins.toLocaleString()}, 💠${RAID_REWARD.crystals}, ${RAID_REWARD.xp.toLocaleString()} XP, +${RAID_REWARD.points} stat points and +${RAID_REWARD.proficiency.toLocaleString()} ✦`,
          coins: w.coins,
          crystals: crystalsOf(w),
          xp: w.xp,
          bonusPoints: w.bonusPoints,
          mastery: w.mastery ?? {},
        });
    }
    return bad('Busy. Try again.', 409);
  }
  return bad('Unknown action.');
}
