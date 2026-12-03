import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { loadWorld, levelOfWorld } from '../../../../lib/worldServer';
import { HOUSE_BY_ID } from '../../../../components/world/atlas';

export const dynamic = 'force-dynamic';

// Houses in the towns. Move into one and your name is on the door, and it's where you wake up. One house each.
//   GET                           who lives where
//   POST { action: 'occupy', house }   move in (you need the town's level)
//   POST { action: 'leave' }           move out
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Houses aren’t set up yet. The site owner has to run the new SQL.', 503);

async function everyone(me: string) {
  const { data, error } = await getSupabase().from('world_houses').select('house_id, profile_id, name').limit(2000);
  if (error) return null;
  const rows = (data ?? []) as { house_id: string; profile_id: string; name: string }[];
  return { houses: Object.fromEntries(rows.map((r) => [r.house_id, r.name])), mine: rows.find((r) => r.profile_id === me)?.house_id ?? null };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const out = await everyone(auth.profileId);
  return out ? NextResponse.json(out) : notReady();
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const { ready, world, name } = await loadWorld(me);
  if (!ready) return notReady();

  if (body?.action === 'leave') {
    await supabase.from('world_houses').delete().eq('profile_id', me);
    const out = await everyone(me);
    return out ? NextResponse.json({ ...out, message: 'You moved out.' }) : notReady();
  }
  if (body?.action !== 'occupy') return bad('Unknown action.');
  const found = HOUSE_BY_ID.get(String(body?.house ?? ''));
  if (!found) return bad('That house doesn’t exist.', 404);
  if (levelOfWorld(world) < found.town.minLevel) return bad(`${found.town.name} needs world level ${found.town.minLevel}. You’re level ${levelOfWorld(world)}.`, 403);
  const { data: taken } = await supabase.from('world_houses').select('profile_id').eq('house_id', found.house.id).maybeSingle();
  if (taken && (taken as { profile_id: string }).profile_id !== me) return bad('Someone already lives there.', 409);
  // one house each: moving in somewhere new moves you out of the old one
  const { data: old } = await supabase.from('world_houses').select('house_id').eq('profile_id', me).maybeSingle();
  if (old) await supabase.from('world_houses').delete().eq('profile_id', me);
  const { error } = await supabase.from('world_houses').insert({ house_id: found.house.id, profile_id: me, name });
  if (error) {
    if (old) await supabase.from('world_houses').insert({ house_id: (old as { house_id: string }).house_id, profile_id: me, name });
    return bad('Someone just moved in there.', 409);
  }
  const out = await everyone(me);
  return out ? NextResponse.json({ ...out, message: `You live in ${found.town.name} now.` }) : notReady();
}
