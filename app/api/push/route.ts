import { NextRequest, NextResponse } from 'next/server';
import { getSupabase, isBackendConfigured } from '../../../lib/supabase';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../../../lib/session';
import { DEFAULT_PREFS, cleanPrefs, pushTo, vapidPublicKey } from '../../../lib/push';

export const dynamic = 'force-dynamic';

// Notifications on your phone or computer.
//   GET                                  the key browsers need, your choices, and how many of your devices are on
//   POST { action: 'subscribe', subscription }   this browser says yes
//   POST { action: 'unsubscribe', endpoint }     this browser says no more
//   POST { action: 'prefs', prefs }      which kinds you want (for all your devices)
//   POST { action: 'test' }              send yourself one
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const notReady = () => bad('Notifications aren’t set up yet. The site owner has to run the new SQL.', 503);

export async function GET(req: NextRequest) {
  const session = verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  const publicKey = vapidPublicKey();
  if (!session || !isBackendConfigured()) return NextResponse.json({ publicKey, prefs: DEFAULT_PREFS, devices: 0 });
  const { data, error } = await getSupabase().from('push_subscriptions').select('prefs').eq('profile_id', session.id);
  if (error) return NextResponse.json({ publicKey, prefs: DEFAULT_PREFS, devices: 0, notReady: true });
  const rows = (data ?? []) as { prefs: unknown }[];
  return NextResponse.json({ publicKey, prefs: rows.length ? cleanPrefs(rows[0].prefs) : DEFAULT_PREFS, devices: rows.length });
}

export async function POST(req: NextRequest) {
  if (!isBackendConfigured()) return notReady();
  const session = verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!session) return bad('Sign in to get notifications.', 401);
  const body = await req.json().catch(() => null);
  const supabase = getSupabase();
  const action = String(body?.action ?? '');

  if (action === 'subscribe') {
    const sub = body?.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : '';
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000) return bad('That browser can’t take notifications.');
    // a new device starts with the choices you already made
    const { data: had, error } = await supabase.from('push_subscriptions').select('prefs').eq('profile_id', session.id).limit(1);
    if (error) return notReady();
    const prefs = had?.length ? cleanPrefs((had[0] as { prefs: unknown }).prefs) : body?.prefs ? cleanPrefs(body.prefs) : DEFAULT_PREFS;
    const { error: e2 } = await supabase.from('push_subscriptions').upsert({ endpoint, profile_id: session.id, p256dh: String(sub?.keys?.p256dh ?? ''), auth: String(sub?.keys?.auth ?? ''), prefs, site: req.nextUrl.origin, created_at: new Date().toISOString() });
    if (e2) return notReady();
    return NextResponse.json({ ok: true, prefs });
  }
  if (action === 'unsubscribe') {
    await supabase.from('push_subscriptions').delete().eq('endpoint', String(body?.endpoint ?? '')).eq('profile_id', session.id);
    return NextResponse.json({ ok: true });
  }
  if (action === 'prefs') {
    const prefs = cleanPrefs(body?.prefs);
    const { error } = await supabase.from('push_subscriptions').update({ prefs }).eq('profile_id', session.id);
    if (error) return notReady();
    return NextResponse.json({ ok: true, prefs });
  }
  if (action === 'test') {
    const sent = await pushTo([session.id], 'other', { title: '🔔 Notifications are on', body: 'This is how Time Crystal will tell you about challenges, finals, chat and notices.', url: '/settings' }, { force: true });
    return sent ? NextResponse.json({ ok: true, message: 'Sent! It should pop up in a moment.' }) : bad('Nothing was sent. Turn notifications on in this browser first.');
  }
  return bad('Unknown action.');
}
