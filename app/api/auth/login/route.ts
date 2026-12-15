import { NextRequest, NextResponse } from 'next/server';
import { checkPassword, hashPassword, ipOf, likeExact, lockedFor, loginPassword, needsRehash, noteFailure, noteSuccess } from '../../../../lib/passwords';
import { getSupabase, isBackendConfigured } from '../../../../lib/supabase';
import { createSessionToken, SESSION_COOKIE_NAME, sessionCookieOptions } from '../../../../lib/session';
import { selectWithFallback } from '../../../../lib/profileFields';
import { adminTierOf } from '../../../../lib/admin';

export async function POST(req: NextRequest) {
  if (!isBackendConfigured()) {
    return NextResponse.json({ error: 'Profiles are not set up on this server yet.' }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const nickname = typeof body?.nickname === 'string' ? body.nickname.trim().slice(0, 40) : '';
  const password = loginPassword(body?.password);
  if (!nickname || !password) return NextResponse.json({ error: 'Enter your nickname and password.' }, { status: 400 });
  const ip = ipOf(req.headers);
  const wait = await lockedFor(nickname, ip);
  if (wait > 0) return NextResponse.json({ error: `Too many wrong tries. Wait ${Math.ceil(wait / 60000)} min and try again.` }, { status: 429 });

  const supabase = getSupabase();
  const { data, error, upToDate } = await selectWithFallback(
    (columns) => supabase.from('profiles').select(columns).ilike('nickname', likeExact(nickname)).maybeSingle(),
    'id, nickname, password_hash, avatar_color, avatar_pixels, last_seen_at, display_name, display_name_changed_at, is_admin, email',
    'id, nickname, password_hash, avatar_color, avatar_pixels, last_seen_at, display_name, display_name_changed_at, is_admin',
    'id, nickname, password_hash, avatar_color, avatar_pixels, last_seen_at, display_name, display_name_changed_at',
    'id, nickname, password_hash, avatar_color, avatar_pixels, last_seen_at',
    'id, nickname, password_hash, avatar_color'
  );
  // the database didn't answer: say so, and don't count it as a wrong password
  if (error) return NextResponse.json({ error: 'The server is busy. Your password wasn’t checked: try again in a moment.' }, { status: 503 });
  const profile = data as unknown as { id: string; nickname: string; is_admin?: boolean; email?: string | null; display_name?: string | null; display_name_changed_at?: string | null; password_hash: string; avatar_color: string; avatar_pixels?: string | null } | null;

  const ok = await checkPassword(password, profile?.password_hash);
  if (!profile || !ok) {
    await noteFailure(nickname, ip);
    return NextResponse.json({ error: 'Nickname or password is incorrect.' }, { status: 401 });
  }
  await noteSuccess(nickname, ip);
  // older accounts get the stronger hash the next time they log in
  if (needsRehash(profile.password_hash)) await supabase.from('profiles').update({ password_hash: await hashPassword(password) }).eq('id', profile.id);

  if (upToDate || (profile && 'last_seen_at' in profile)) await supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', profile.id);

  const token = createSessionToken({ id: profile.id, nickname: profile.nickname });
  const tier = await adminTierOf(profile.id);
  const res = NextResponse.json({
    profile: { id: profile.id, nickname: profile.nickname, displayName: profile.display_name?.trim() || profile.nickname, nameChangedAt: profile.display_name_changed_at ?? null, isAdmin: tier !== null, adminTier: tier, email: profile.email ?? null, avatarColor: profile.avatar_color, avatarPixels: profile.avatar_pixels ?? null }
  });
  res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(req));
  return res;
}
