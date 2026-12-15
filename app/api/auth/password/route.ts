import { NextRequest, NextResponse } from 'next/server';
import { getSupabase, isBackendConfigured } from '../../../../lib/supabase';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../../lib/session';
import { checkPassword, hashPassword, ipOf, lockedFor, loginPassword, noteFailure, noteSuccess, passwordProblem } from '../../../../lib/passwords';

// Change your password from your profile: type the one you have now, then the new one.
//   POST { current, next }
export async function POST(req: NextRequest) {
  if (!isBackendConfigured()) return NextResponse.json({ error: 'Profiles are not set up on this server yet.' }, { status: 503 });
  const session = verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!session) return NextResponse.json({ error: 'Sign in to change your password.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const current = loginPassword(body?.current);
  if (!current) return NextResponse.json({ error: 'Type your current password.' }, { status: 400 });

  const supabase = getSupabase();
  const { data } = await supabase.from('profiles').select('nickname, password_hash').eq('id', session.id).maybeSingle();
  const row = data as { nickname: string; password_hash: string } | null;
  if (!row) return NextResponse.json({ error: 'Profile not found.' }, { status: 404 });

  // wrong guesses here count towards the same lock as logging in
  const ip = ipOf(req.headers);
  const wait = await lockedFor(row.nickname, ip);
  if (wait > 0) return NextResponse.json({ error: `Too many wrong tries. Wait ${Math.ceil(wait / 60000)} min and try again.` }, { status: 429 });
  if (!(await checkPassword(current, row.password_hash))) {
    await noteFailure(row.nickname, ip);
    return NextResponse.json({ error: 'Your current password isn’t right.' }, { status: 401 });
  }
  await noteSuccess(row.nickname, ip);

  const problem = passwordProblem(body?.next, row.nickname);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const next = String(body.next);
  if (next === current) return NextResponse.json({ error: 'That’s the password you have now. Pick a new one.' }, { status: 400 });
  const { error } = await supabase.from('profiles').update({ password_hash: await hashPassword(next) }).eq('id', session.id);
  if (error) return NextResponse.json({ error: 'Couldn’t save it. Try again.' }, { status: 500 });
  return NextResponse.json({ ok: true, message: 'Password changed. Use the new one next time you log in.' });
}
