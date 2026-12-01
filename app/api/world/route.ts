import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../lib/supabase';
import { requireSession } from '../../../lib/collectionServer';
import { allowedGain, levelFromXp, xpToReach, MAX_WORLD_LEVEL } from '../../../components/world/rules';

export const dynamic = 'force-dynamic';

// The open world's XP, kept on your profile.
//   GET                 your XP and level
//   POST { gained }     adds the XP you earned since the last time (the server only allows so much so fast)
interface World {
  xp?: number;
  at?: number; // when XP was last added (ms)
}

const MAX_XP = xpToReach(MAX_WORLD_LEVEL) + 1000;
const view = (w: World) => ({ xp: w.xp ?? 0, level: levelFromXp(w.xp ?? 0) });

async function load(id: string): Promise<{ ready: boolean; world: World }> {
  const { data, error } = await getSupabase().from('profiles').select('world').eq('id', id).maybeSingle();
  return { ready: !error, world: ((data as { world?: World } | null)?.world ?? {}) as World };
}

export async function GET(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const { ready, world } = await load(auth.profileId);
  return NextResponse.json({ ...view(world), saved: ready });
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  for (let attempt = 0; attempt < 3; attempt++) {
    const { ready, world } = await load(auth.profileId);
    if (!ready) return NextResponse.json({ ...view(world), saved: false });
    const now = Date.now();
    // The first claim has nothing to compare with, so it only gets the small starting allowance.
    const gain = allowedGain(body?.gained, world.at ? (now - world.at) / 1000 : 0);
    const next: World = { xp: Math.min(MAX_XP, (world.xp ?? 0) + gain), at: now };
    // Only save if nobody else saved in between (two tabs).
    const { data } = await getSupabase().from('profiles').update({ world: next }).eq('id', auth.profileId).select('id');
    if (data?.length) return NextResponse.json({ ...view(next), saved: true, added: gain });
  }
  return NextResponse.json({ error: 'Could not save your XP. Try again.' }, { status: 409 });
}
