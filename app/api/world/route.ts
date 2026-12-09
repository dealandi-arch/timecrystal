import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { addTeamPoints, crystalsOf, loadWorld, mergeWorld, saveWorld, requireWorld } from '../../../lib/worldServer';
import { MONSTER_BY_ID } from '../../../components/world/monsters';
import { TEAM_POINTS } from '../../../components/world/teams';
import { allowedGain, levelFromXp } from '../../../components/world/rules';

export const dynamic = 'force-dynamic';

// The open world: your progress, kept on your profile.
//   GET                                   your XP, explored map, monster catalog, items and house
//   POST { gained, seen, monsters, bar }  adds XP (the server only allows so much so fast), the map you've explored
//                                         (it only ever grows), monsters you've defeated and your hotbar

async function extras(me: string) {
  const supabase = getSupabase();
  const [owned, house] = await Promise.all([supabase.from('world_item_owners').select('item_id').eq('profile_id', me), supabase.from('world_houses').select('house_id').eq('profile_id', me).maybeSingle()]);
  return { items: ((owned.data ?? []) as { item_id: string }[]).map((r) => r.item_id), house: (house.data as { house_id: string } | null)?.house_id ?? null };
}

export async function GET(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const { ready, world, name } = await loadWorld(auth.profileId);
  return NextResponse.json({ xp: world.xp ?? 0, level: levelFromXp(world.xp ?? 0), seen: world.seen ?? '', monsters: world.monsters ?? {}, bar: world.bar ?? [], name, saved: ready, coins: world.coins ?? 0, crystals: crystalsOf(world), inv: world.inv ?? {}, smith: world.smith ?? 0, stats: world.stats ?? {}, hero: world.hero ?? null, mastery: world.mastery ?? {}, flight: world.flight ?? { level: 0, xp: 0 }, bonusPoints: world.bonusPoints ?? 0, met: world.met ?? [], secretPasses: world.secretPasses ?? 0, secretUntil: world.secretUntil ?? 0, found: world.found ?? [], quests: world.quests ?? {}, questsDone: world.questsDone ?? [], tier: auth.tier, arts: world.arts ?? {}, look: world.look ?? null, bounty: world.bounty ?? null, bountyDone: world.bountyDone ?? [], relics: world.relics ?? [], secretDone: !!world.secretDone, pos: world.pos ?? null, ...(await extras(auth.profileId).catch(() => ({ items: [], house: null }))) });
}

export async function POST(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  for (let attempt = 0; attempt < 3; attempt++) {
    const { ready, world } = await loadWorld(auth.profileId);
    if (!ready) return NextResponse.json({ xp: 0, level: 1, saved: false });
    const now = Date.now();
    // The first claim has nothing to compare with, so it only gets the small starting allowance.
    const gain = allowedGain(body?.gained, world.at ? (now - world.at) / 1000 : 0);
    const next = mergeWorld(world, { gain, seen: body?.seen, monsters: body?.monsters, bar: body?.bar, hero: world.hero, pos: body?.pos, flown: body?.flown }, now);
    if (await saveWorld(auth.profileId, next)) {
      // Teams Battle: points for the monsters beaten (no more than the XP earned allows)
      let pts = 0;
      if (body?.monsters && typeof body.monsters === 'object') for (const [id, n] of Object.entries(body.monsters as Record<string, unknown>)) pts += Math.min(300, Math.max(0, Math.floor(Number(n) || 0))) * TEAM_POINTS.kill(MONSTER_BY_ID.get(id)?.level ?? 0);
      await addTeamPoints(auth.profileId, Math.min(pts, Math.floor(gain / 8) + 5));
      return NextResponse.json({ xp: next.xp, level: levelFromXp(next.xp ?? 0), saved: true, added: gain, coins: next.coins ?? 0, crystals: crystalsOf(next), mastery: next.mastery ?? {}, flight: next.flight ?? { level: 0, xp: 0 } });
    }
  }
  return NextResponse.json({ error: 'Could not save your progress. Try again.' }, { status: 409 });
}
