import { NextRequest, NextResponse } from 'next/server';
import { hashPassword, likeExact, passwordProblem } from '../../../../lib/passwords';
import { getSupabase, isBackendConfigured } from '../../../../lib/supabase';
import { createSessionToken, SESSION_COOKIE_NAME, SESSION_MAX_AGE_S } from '../../../../lib/session';
import { generateProfileId, validateAvatarColor, validateNickname } from '../../../../lib/profileValidation';
import { enrollNewAccount } from '../../../../lib/leagueServer';

export async function POST(req: NextRequest) {
  if (!isBackendConfigured()) {
    return NextResponse.json({ error: 'Profiles are not set up on this server yet.' }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const nickname = validateNickname(body?.nickname);
  const avatarColor = validateAvatarColor(body?.avatarColor) ?? '#5865f2';

  if (!nickname) return NextResponse.json({ error: 'Pick a nickname of 3 to 20 letters or numbers.' }, { status: 400 });
  const problem = passwordProblem(body?.password, nickname);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const password = String(body.password);

  const supabase = getSupabase();

  const { data: existing } = await supabase.from('profiles').select('id').ilike('nickname', likeExact(nickname)).maybeSingle();
  if (existing) return NextResponse.json({ error: 'That nickname is already taken.' }, { status: 409 });

  const passwordHash = await hashPassword(password);

  let id = generateProfileId();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { error } = await supabase.from('profiles').insert({
      id,
      nickname,
      password_hash: passwordHash,
      avatar_color: avatarColor
    });
    if (!error) break;
    if (error.code === '23505' && attempt < 4) {
      id = generateProfileId();
      continue;
    }
    return NextResponse.json({ error: 'Could not create profile. Try again.' }, { status: 500 });
  }

  // Everyone is in a division: a new account starts in the lowest one.
  await enrollNewAccount();

  const token = createSessionToken({ id, nickname });
  const res = NextResponse.json({ profile: { id, nickname, displayName: nickname, nameChangedAt: null, avatarColor, avatarPixels: null } });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_S
  });
  return res;
}
