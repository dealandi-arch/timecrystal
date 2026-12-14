import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { logAdmin, requireAdmin } from '../../../../lib/admin';
import { addNotification } from '../../../../lib/notify';
import { crystalsOf, loadWorld, movePlayerTo, saveWorld, teamsEvent } from '../../../../lib/worldServer';
import { SECRET_SHRINE, TOWNS, WORLD_HALF } from '../../../../components/world/atlas';
import { shownNameOf } from '../../../../lib/profileFields';
import { TELEPORT_ISLANDS, islandLanding } from '../../../../components/world/teleport';

export const dynamic = 'force-dynamic';

// The island's admin tools.
//   Any admin:       let a player onto the island, or take them off the list.
//   Co-Godly/Godly:  teleport yourself or anyone, give a one-time Secret Isle pass, give yourself island currencies,
//                    and start a new Teams Battle season.
//   GET   the access list, who's on the island right now, and the Teams Battle
//   POST  { action: 'grant' | 'revoke', player }
//         { action: 'teleport', target: 'me' | id, to: { x, z } | { player: id } | { island: id } | { town: id } | { secret: true } }
//         { action: 'pass', target: 'me' | id }      { action: 'give', coins, crystals }      { action: 'season' }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('The island’s admin tables aren’t set up yet. Run the new SQL (world_access, world_settings, world_teams).', 503);
const MAX_GIVE = 10_000_000;

async function findPlayer(who: unknown): Promise<{ id: string; name: string } | null> {
  const text = String(who ?? '').trim().replace(/^#/, '');
  if (!text || text.length > 40) return null;
  const supabase = getSupabase();
  const q = /^\d+$/.test(text) ? supabase.from('profiles').select('id, nickname, display_name').eq('id', text) : supabase.from('profiles').select('id, nickname, display_name').ilike('nickname', text.replace(/[%_]/g, ''));
  const { data } = await q.limit(1).maybeSingle();
  const row = data as { id: string; nickname: string; display_name?: string | null } | null;
  return row ? { id: row.id, name: shownNameOf(row) } : null;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const supabase = getSupabase();
  const { data: list, error } = await supabase.from('world_access').select('profile_id, at').order('at', { ascending: false }).limit(500);
  const ids = ((list ?? []) as { profile_id: string }[]).map((r) => r.profile_id);
  const { data: names } = ids.length ? await supabase.from('profiles').select('id, nickname, display_name').in('id', ids) : { data: [] };
  const nameOf = new Map(((names ?? []) as { id: string; nickname: string; display_name?: string | null }[]).map((r) => [r.id, shownNameOf(r)]));
  const { data: online } = await supabase.from('world_players').select('profile_id, name, x, z').gte('updated_at', new Date(Date.now() - 15000).toISOString()).limit(200);
  return NextResponse.json({
    tier: admin.tier,
    ready: !error,
    access: ((list ?? []) as { profile_id: string; at: string }[]).map((r) => ({ id: r.profile_id, name: nameOf.get(r.profile_id) ?? r.profile_id, at: r.at })),
    online: ((online ?? []) as { profile_id: string; name: string; x: number; z: number }[]).map((p) => ({ id: p.profile_id, name: p.name, x: Math.round(p.x), z: Math.round(p.z) })),
    event: await teamsEvent(),
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  const needs = action === 'grant' || action === 'revoke' ? 'admin' : 'co';
  const admin = await requireAdmin(req, needs);
  if (!admin.ok) return admin.response;
  const me = admin.adminId;
  const supabase = getSupabase();

  if (action === 'grant' || action === 'revoke') {
    const player = await findPlayer(body?.player);
    if (!player) return bad('No player found with that name or #ID.', 404);
    if (action === 'grant') {
      const { error } = await supabase.from('world_access').upsert({ profile_id: player.id, granted_by: me });
      if (error) return notReady();
      await addNotification(player.id, 'info', '🏝 You’re invited to the Island!', 'An admin has let you onto the 3D island world. Open the Island to play.');
    } else {
      const { error } = await supabase.from('world_access').delete().eq('profile_id', player.id);
      if (error) return notReady();
    }
    await logAdmin(me, player.id, action === 'grant' ? 'worldGrant' : 'worldRevoke', `${action === 'grant' ? 'let onto' : 'took off'} the island: ${player.name}`);
    return NextResponse.json({ message: action === 'grant' ? `${player.name} can now play on the island.` : `${player.name} can no longer play on the island.` });
  }

  if (action === 'teleport') {
    const target = body?.target === 'me' || !body?.target ? { id: me, name: 'you' } : await findPlayer(body?.target);
    if (!target) return bad('No player found with that name or #ID.', 404);
    const to = body?.to ?? {};
    let x: number | null = null;
    let z: number | null = null;
    let y: number | undefined;
    let place = '';
    if (to.island) {
      const land = islandLanding(String(to.island));
      if (!land) return bad('Unknown island.');
      x = land.x;
      z = land.z;
      y = land.y;
      place = TELEPORT_ISLANDS.find((i) => i.id === to.island)?.name ?? '';
    } else if (to.player) {
      const other = await findPlayer(to.player);
      const { data } = other ? await supabase.from('world_players').select('x, z').eq('profile_id', other.id).maybeSingle() : { data: null };
      const at = data as { x: number; z: number } | null;
      if (!at) return bad('That player isn’t on the island right now.');
      x = at.x + 3;
      z = at.z + 3;
    } else if (to.town) {
      const town = TOWNS.find((t) => t.id === to.town);
      if (!town) return bad('Unknown town.');
      x = town.x;
      z = town.z + 3;
    } else if (to.secret) {
      x = SECRET_SHRINE.x;
      z = SECRET_SHRINE.z + 6;
    } else if (Number.isFinite(Number(to.x)) && Number.isFinite(Number(to.z))) {
      x = Math.max(-WORLD_HALF + 10, Math.min(WORLD_HALF - 10, Number(to.x)));
      z = Math.max(-WORLD_HALF + 10, Math.min(WORLD_HALF - 10, Number(to.z)));
    }
    if (x === null || z === null) return bad('Where to?');
    await movePlayerTo(target.id, x, z, target.id === me ? `You teleported${place ? ` to ${place}` : ''}.` : `An admin teleported you${place ? ` to ${place}` : ''}.`, y);
    if (to.secret) {
      // a trip to the Secret Isle opens the mist for a while
      const { world } = await loadWorld(target.id);
      await saveWorld(target.id, { ...world, secretUntil: Date.now() + 2 * 3600_000, pos: { x, z, at: Date.now() } });
    }
    if (target.id !== me) await logAdmin(me, target.id, 'worldTeleport', `teleported ${target.name} to ${place || `${Math.round(x)}, ${Math.round(z)}`}`);
    return NextResponse.json({ message: `Teleported ${target.name}${place ? ` to ${place}` : ''}.`, x, z, y, self: target.id === me });
  }

  if (action === 'pass') {
    const target = body?.target === 'me' || !body?.target ? { id: me, name: 'you' } : await findPlayer(body?.target);
    if (!target) return bad('No player found with that name or #ID.', 404);
    for (let attempt = 0; attempt < 3; attempt++) {
      const { world } = await loadWorld(target.id);
      if (await saveWorld(target.id, { ...world, secretPasses: (world.secretPasses ?? 0) + 1 })) {
        if (target.id !== me) {
          await addNotification(target.id, 'info', '✨ A pass to the Secret Isle', 'You were given a one-time pass to the Secret Isle. Use it from the 📈 panel on the Island, any time.');
          await logAdmin(me, target.id, 'worldPass', `gave ${target.name} a Secret Isle pass`);
        }
        return NextResponse.json({ message: `Gave ${target.name} a one-time Secret Isle pass.` });
      }
    }
    return bad('Busy. Try again.', 409);
  }

  if (action === 'give') {
    // only to yourself
    const coins = Math.max(0, Math.min(MAX_GIVE, Math.floor(Number(body?.coins) || 0)));
    const crystals = Math.max(0, Math.min(MAX_GIVE, Math.floor(Number(body?.crystals) || 0)));
    if (!coins && !crystals) return bad('Give how much?');
    for (let attempt = 0; attempt < 3; attempt++) {
      const { world } = await loadWorld(me);
      const next = { ...world, coins: (world.coins ?? 0) + coins, crystals: crystalsOf(world) + crystals };
      if (await saveWorld(me, next)) {
        await logAdmin(me, me, 'worldGive', `gave themselves 🪙${coins} and 💠${crystals}`);
        return NextResponse.json({ message: `Added 🪙${coins.toLocaleString()} and 💠${crystals.toLocaleString()}.`, coins: next.coins, crystals: next.crystals });
      }
    }
    return bad('Busy. Try again.', 409);
  }

  if (action === 'season') {
    const event = await teamsEvent();
    const next = { season: event.season + 1, active: body?.active !== false, startedAt: Date.now() };
    const { error } = await supabase.from('world_settings').upsert({ id: 'teams', data: next });
    if (error) return notReady();
    await logAdmin(me, null, 'worldSeason', `started Teams Battle season ${next.season}`);
    return NextResponse.json({ message: `Teams Battle season ${next.season} has started: everyone picks a team again.`, event: next });
  }
  return bad('Unknown action.');
}
