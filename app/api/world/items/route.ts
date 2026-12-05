import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { type Effects, loadWorld, saveWorld } from '../../../../lib/worldServer';
import { HOUSE_BY_ID, TOWNS, cellOf, decodeSeen, isSeen } from '../../../../components/world/atlas';
import { ITEM_BY_ID, ITEMS, PICKUP_REACH, SPAWN_LIFE_MS, SPAWN_TARGET, type Spawned, pickItem, randomSpot, usesOf } from '../../../../components/world/items';

export const dynamic = 'force-dynamic';

// Item cards. Each card can only be owned by so many players, and has a few uses. Items lie out on the islands and
// move every few minutes.
//   GET                               the catalog (how many own each card), your cards with their uses left, and the items lying out
//   POST { action: 'pick', id, x, z } pick up an item you're standing at. If you already have that card, it flies off
//                                     somewhere else instead (no extra uses)
//   POST { action: 'use', item, to? } use one of your cards (a Warp Crystal needs 'to': a town you've found, or 'house'). When its uses run out it leaves your inventory and goes back
//                                     out into the world
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Items aren’t set up yet. The site owner has to run the new SQL.', 503);
const REACH_SLACK = 6; // positions are a moment old

interface Owner {
  item_id: string;
  profile_id: string;
  uses: number | null;
}
interface SpawnRow {
  id: number;
  item_id: string;
  x: number;
  z: number;
  expires_at: string;
}

async function owners(): Promise<Owner[] | null> {
  const out: Owner[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await getSupabase().from('world_item_owners').select('item_id, profile_id, uses').order('item_id', { ascending: true }).range(from, from + 999);
    if (error) return null;
    out.push(...((data ?? []) as Owner[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}
const lifeMs = () => SPAWN_LIFE_MS[0] + Math.random() * (SPAWN_LIFE_MS[1] - SPAWN_LIFE_MS[0]);
async function putOut(itemId: string) {
  const spot = randomSpot();
  await getSupabase().from('world_spawns').insert({ item_id: itemId, x: spot.x, z: spot.z, expires_at: new Date(Date.now() + lifeMs()).toISOString() });
}

// Items that have been out too long move somewhere else, and the world is topped up to its usual number.
async function keepSpawns(all: Owner[]): Promise<SpawnRow[] | null> {
  const supabase = getSupabase();
  const now = new Date();
  const { data: old } = await supabase.from('world_spawns').select('*').lt('expires_at', now.toISOString());
  for (const s of (old ?? []) as SpawnRow[]) {
    const { data: gone } = await supabase.from('world_spawns').delete().eq('id', s.id).select('id');
    if (gone?.length) await putOut(s.item_id); // it moves rather than vanishing
  }
  const { data, error } = await supabase.from('world_spawns').select('*').limit(500);
  if (error) return null;
  let rows = (data ?? []) as SpawnRow[];
  if (rows.length < SPAWN_TARGET) {
    const supply = new Map<string, number>();
    for (const o of all) supply.set(o.item_id, (supply.get(o.item_id) ?? 0) + 1);
    for (const s of rows) supply.set(s.item_id, (supply.get(s.item_id) ?? 0) + 1);
    for (let i = rows.length; i < SPAWN_TARGET; i++) {
      const item = pickItem((id) => (supply.get(id) ?? 0) < (ITEM_BY_ID.get(id)?.cap ?? 0));
      if (!item) break;
      supply.set(item.id, (supply.get(item.id) ?? 0) + 1);
      await putOut(item.id);
    }
    rows = ((await supabase.from('world_spawns').select('*').limit(500)).data ?? []) as SpawnRow[];
  }
  return rows;
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const all = await owners();
  if (!all) return notReady();
  const spawns = await keepSpawns(all);
  if (!spawns) return notReady();
  const counts = new Map<string, number>();
  for (const o of all) counts.set(o.item_id, (counts.get(o.item_id) ?? 0) + 1);
  return NextResponse.json({
    catalog: ITEMS.map((i) => ({ id: i.id, owners: counts.get(i.id) ?? 0, cap: i.cap, uses: usesOf(i) })),
    mine: all.filter((o) => o.profile_id === auth.profileId).map((o) => ({ id: o.item_id, uses: o.uses ?? usesOf(ITEM_BY_ID.get(o.item_id)!) })),
    spawns: spawns.map((s): Spawned => ({ id: s.id, item: s.item_id, x: s.x, z: s.z })),
  });
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const now = Date.now();

  if (body?.action === 'pick') {
    const { data: found } = await supabase.from('world_spawns').select('*').eq('id', Number(body?.id)).maybeSingle();
    const spawn = found as SpawnRow | null;
    if (!spawn) return bad('It’s gone.', 404);
    const x = Number(body?.x);
    const z = Number(body?.z);
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x - spawn.x, z - spawn.z) > PICKUP_REACH + REACH_SLACK) return bad('You’re too far from it.');
    const item = ITEM_BY_ID.get(spawn.item_id);
    if (!item) return bad('It’s gone.', 404);
    // whoever's request takes it off the ground first gets it
    const { data: taken } = await supabase.from('world_spawns').delete().eq('id', spawn.id).select('id');
    if (!taken?.length) return bad('Someone else got it first.', 409);
    const { data: have } = await supabase.from('world_item_owners').select('item_id').eq('profile_id', me).eq('item_id', item.id).maybeSingle();
    if (have) {
      await putOut(item.id);
      return NextResponse.json({ item: item.id, moved: true, message: `You already have ${item.name}, so it flew off somewhere else.` });
    }
    const { error } = await supabase.from('world_item_owners').insert({ item_id: item.id, profile_id: me, uses: usesOf(item) });
    if (error) return notReady();
    return NextResponse.json({ item: item.id, uses: usesOf(item), new: true });
  }

  if (body?.action === 'use') {
    const item = ITEM_BY_ID.get(String(body?.item ?? ''));
    if (!item) return bad('Unknown item.');
    const { data: own } = await supabase.from('world_item_owners').select('uses').eq('profile_id', me).eq('item_id', item.id).maybeSingle();
    if (!own) return bad('You don’t have that card.', 403);
    // the Warp Crystal: the only warp there is, and only to a town you've been to (or your own house)
    let warpTo: { x: number; z: number; name: string } | null = null;
    if (item.effect === 'warp') {
      const to = String(body?.to ?? '');
      if (to === 'house') {
        const { data: h } = await supabase.from('world_houses').select('house_id').eq('profile_id', me).maybeSingle();
        const found = h ? HOUSE_BY_ID.get((h as { house_id: string }).house_id) : null;
        if (found) warpTo = { x: found.house.x + Math.sin(found.house.yaw) * 4.5, z: found.house.z + Math.cos(found.house.yaw) * 4.5, name: 'your house' };
      } else {
        const town = TOWNS.find((t) => t.id === to);
        const { world } = await loadWorld(me);
        if (town && isSeen(decodeSeen(world.seen), cellOf(town.x, town.z))) warpTo = { x: town.x, z: town.z + 3, name: town.name };
      }
      if (!warpTo) return bad('You can only warp to a town you’ve found, or your house.');
    }
    const { data: row } = await supabase.from('world_players').select('effects').eq('profile_id', me).maybeSingle();
    if (!row) return bad('Enter the world first.', 400);
    const effects: Effects = { ...((row as { effects?: Effects | null }).effects ?? {}) };
    const cd = { ...(effects.cd ?? {}) };
    if ((cd[item.id] ?? 0) > now) return bad(`Still cooling down (${Math.ceil((cd[item.id] - now) / 1000)}s).`, 429);
    const left = ((own as { uses: number | null }).uses ?? usesOf(item)) - 1;
    // the last use: the card leaves your inventory and goes back out into the world
    if (left <= 0) {
      const { data: gone } = await supabase.from('world_item_owners').delete().eq('profile_id', me).eq('item_id', item.id).select('item_id');
      if (!gone?.length) return bad('Busy. Try again.', 409);
      await putOut(item.id);
    } else {
      const { data: done } = await supabase.from('world_item_owners').update({ uses: left }).eq('profile_id', me).eq('item_id', item.id).select('item_id');
      if (!done?.length) return bad('Busy. Try again.', 409);
    }
    cd[item.id] = now + item.cooldown * 1000;
    const until = now + item.seconds * 1000;
    if (item.effect === 'pvpDamage') effects.pvpDamage = until;
    if (item.effect === 'pvpGuard') effects.pvpGuard = until;
    if (item.effect === 'fireGuard') effects.guard = until;
    effects.cd = item.effect === 'reset' ? {} : cd;
    await supabase.from('world_players').update({ effects, ...(warpTo ? { x: warpTo.x, z: warpTo.z } : {}) }).eq('profile_id', me);
    if (warpTo) {
      // your saved position moves too, so the anti-warp check knows this jump was allowed
      for (let attempt = 0; attempt < 3; attempt++) {
        const { world } = await loadWorld(me);
        if (await saveWorld(me, { ...world, pos: { x: warpTo.x, z: warpTo.z, at: Date.now() } })) break;
      }
    }
    return NextResponse.json({ ok: true, item: item.id, uses: Math.max(0, left), gone: left <= 0, until, ...(warpTo ? { warp: warpTo } : {}), ...(left <= 0 ? { message: `That was ${item.name}’s last use. It’s gone back out into the world.` } : {}) });
  }
  return bad('Unknown action.');
}
