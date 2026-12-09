import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { loadWorld, requireWorld } from '../../../../lib/worldServer';
import { SIGN_BY_ID } from '../../../../components/world/specials';

export const dynamic = 'force-dynamic';

// Guestbook signs: everyone who comes by a sign is written down, and anyone can read the list.
//   GET ?sign=id          who was here (most recent first) and how many
//   POST { sign }         sign the guestbook (you have to be at the sign)
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const sign = SIGN_BY_ID.get(req.nextUrl.searchParams.get('sign') ?? '');
  if (!sign) return bad('Unknown sign.');
  const supabase = getSupabase();
  const { data, error } = await supabase.from('world_visits').select('profile_id, name, at').eq('sign_id', sign.id).order('at', { ascending: false }).limit(200);
  if (error) return NextResponse.json({ sign: sign.name, visitors: [], count: 0, ready: false });
  const { count } = await supabase.from('world_visits').select('profile_id', { count: 'exact', head: true }).eq('sign_id', sign.id);
  return NextResponse.json({ sign: sign.name, count: count ?? (data ?? []).length, visitors: ((data ?? []) as { profile_id: string; name: string; at: string }[]).map((v) => ({ name: v.name, at: v.at, me: v.profile_id === auth.profileId })), ready: true });
}

export async function POST(req: NextRequest) {
  const auth = await requireWorld(req);
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  const sign = SIGN_BY_ID.get(String(body?.sign ?? ''));
  if (!sign) return bad('Unknown sign.');
  const supabase = getSupabase();
  const { data: pos } = await supabase.from('world_players').select('x, z').eq('profile_id', auth.profileId).maybeSingle();
  const at = pos as { x: number; z: number } | null;
  if (!at || Math.hypot(at.x - sign.x, at.z - sign.z) > 25) return bad('Walk up to the sign first.');
  const { name } = await loadWorld(auth.profileId);
  const { error } = await supabase.from('world_visits').upsert({ sign_id: sign.id, profile_id: auth.profileId, name, at: new Date().toISOString() });
  if (error) return bad('Guestbooks aren’t set up yet. The site owner has to run the new SQL.', 503);
  return NextResponse.json({ ok: true });
}
