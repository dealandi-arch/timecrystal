import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { type Effects, loadWorld, mergeWorld, saveWorld } from '../../../../lib/worldServer';
import { ITEM_BY_ID, ITEMS, findChest } from '../../../../components/world/items';

export const dynamic = 'force-dynamic';

// Items. Every card can only be owned by so many players.
//   GET                                   the catalog with how many own each card, and your cards
//   POST { action: 'claim', key, x, z }   pick up a chest you're standing at
//   POST { action: 'use', item }          use a card you own (it then has to cool down)
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Items aren’t set up yet. The site owner has to run the new SQL.', 503);
const XP_FOR_DUPLICATE = 80;
const XP_FOR_FULL = 120;
const CHEST_REACH = 10;

async function ownerCounts(): Promise<Record<string, number> | null> {
  const supabase = getSupabase();
  const counts: Record<string, number> = {};
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await supabase.from('world_item_owners').select('item_id').order('item_id', { ascending: true }).range(from, from + 999);
    if (error) return null;
    for (const r of (data ?? []) as { item_id: string }[]) counts[r.item_id] = (counts[r.item_id] ?? 0) + 1;
    if ((data ?? []).length < 1000) break;
  }
  return counts;
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const counts = await ownerCounts();
  if (!counts) return notReady();
  const { data } = await getSupabase().from('world_item_owners').select('item_id').eq('profile_id', auth.profileId);
  return NextResponse.json({ catalog: ITEMS.map((i) => ({ id: i.id, owners: counts[i.id] ?? 0, cap: i.cap })), mine: ((data ?? []) as { item_id: string }[]).map((r) => r.item_id) });
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const now = Date.now();

  if (body?.action === 'claim') {
    const chest = findChest(String(body?.key ?? ''), now);
    if (!chest) return bad('That chest is gone.', 404);
    const x = Number(body?.x);
    const z = Number(body?.z);
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x - chest.x, z - chest.z) > CHEST_REACH) return bad('You’re too far from it.');
    const item = ITEM_BY_ID.get(chest.item)!;
    // Whoever's request is first gets the chest.
    const { error } = await supabase.from('world_claims').insert({ spawn_key: chest.key, profile_id: me, item_id: item.id });
    if (error) return bad('Someone else got it first.', 409);
    const { data: have } = await supabase.from('world_item_owners').select('item_id').eq('profile_id', me).eq('item_id', item.id).maybeSingle();
    let reward: { xp: number; why: string } | null = null;
    if (have) reward = { xp: XP_FOR_DUPLICATE, why: 'You already have it, so it’s turned into XP.' };
    else {
      const counts = await ownerCounts();
      if (!counts) return notReady();
      if ((counts[item.id] ?? 0) >= item.cap) reward = { xp: XP_FOR_FULL, why: `All ${item.cap} copies of this card are owned. It’s turned into XP.` };
      else {
        const { error: insertError } = await supabase.from('world_item_owners').insert({ item_id: item.id, profile_id: me });
        if (insertError) return notReady();
        // two people taking the last copy at once: only the cap's worth of owners keep it
        const after = await ownerCounts();
        if (after && (after[item.id] ?? 0) > item.cap) {
          await supabase.from('world_item_owners').delete().eq('item_id', item.id).eq('profile_id', me);
          reward = { xp: XP_FOR_FULL, why: 'Someone just took the last copy. It’s turned into XP.' };
        }
      }
    }
    if (reward) {
      const { world } = await loadWorld(me);
      await saveWorld(me, mergeWorld(world, { gain: reward.xp }, world.at ?? now));
    }
    return NextResponse.json({ item: item.id, new: !reward, ...(reward ? { xp: reward.xp, message: reward.why } : {}) });
  }

  if (body?.action === 'use') {
    const item = ITEM_BY_ID.get(String(body?.item ?? ''));
    if (!item) return bad('Unknown item.');
    const { data: have } = await supabase.from('world_item_owners').select('item_id').eq('profile_id', me).eq('item_id', item.id).maybeSingle();
    if (!have) return bad('You don’t have that card.', 403);
    const { data: row } = await supabase.from('world_players').select('effects').eq('profile_id', me).maybeSingle();
    if (!row) return bad('Enter the world first.', 400);
    const effects: Effects = { ...((row as { effects?: Effects | null }).effects ?? {}) };
    const cd = { ...(effects.cd ?? {}) };
    if ((cd[item.id] ?? 0) > now) return bad(`Still cooling down (${Math.ceil((cd[item.id] - now) / 1000)}s).`, 429);
    cd[item.id] = now + item.cooldown * 1000;
    // the effects other players depend on are kept here, so they can't be faked
    const until = now + item.seconds * 1000;
    if (item.effect === 'pvpDamage') effects.pvpDamage = until;
    if (item.effect === 'pvpGuard') effects.pvpGuard = until;
    if (item.effect === 'fireGuard') effects.guard = until;
    if (item.effect === 'reset') effects.cd = {};
    else effects.cd = cd;
    await supabase.from('world_players').update({ effects }).eq('profile_id', me);
    return NextResponse.json({ ok: true, item: item.id, until });
  }
  return bad('Unknown action.');
}
