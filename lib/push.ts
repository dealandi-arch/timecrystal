import { createECDH, createHmac, createPrivateKey, sign, type KeyObject } from 'crypto';
import { getSupabase } from './supabase';

// Phone and computer notifications (Web Push), even when the site is closed.
//
// Each push is sent empty (no payload, so nothing to encrypt). The site's service worker wakes up, asks
// /api/push/latest what it was about, and shows it. The keys that sign pushes (VAPID) come from SESSION_SECRET,
// so there's nothing extra to set up. You can set VAPID_PRIVATE_KEY (32 bytes, base64url) to use your own.

export type Topic = 'chat' | 'challenge' | 'league' | 'notice' | 'other';
export const TOPICS: { id: Topic; icon: string; label: string; blurb: string }[] = [
  { id: 'challenge', icon: '⚔️', label: 'Battle challenges', blurb: 'Someone challenges you to a Player Fight or a race, or a Cup of Unity match is ready.' },
  { id: 'league', icon: '🏅', label: 'Divisions & finals', blurb: 'Promotions, finals to play, reminders and results.' },
  { id: 'notice', icon: '📣', label: 'Notices from the admins', blurb: 'News and notices for everyone.' },
  { id: 'chat', icon: '💬', label: 'Chat', blurb: 'New chat messages (at most one every 5 minutes).' },
  { id: 'other', icon: '🔔', label: 'Everything else', blurb: 'Rewards, warnings, the Island, trades and more.' },
];
export type Prefs = Record<Topic, boolean>;
export const DEFAULT_PREFS: Prefs = { chat: true, challenge: true, league: true, notice: true, other: true };
export const cleanPrefs = (raw: unknown): Prefs => {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(TOPICS.map((t) => [t.id, p[t.id] !== false])) as Prefs;
};
export const CHAT_GAP_MS = 5 * 60_000;

// what a notification is about, from its title, when the caller didn't say
export function topicOf(title: string): Topic {
  if (/challeng|duel|match is ready|tournament match/i.test(title)) return 'challenge';
  if (/division|finals?\b|final!|season|promot|relegat|champion|runner-up/i.test(title)) return 'league';
  if (/^📣|notice/i.test(title)) return 'notice';
  return 'other';
}

const b64u = (b: Buffer) => b.toString('base64url');
let keys: { publicKey: string; key: KeyObject } | null = null;
function vapid() {
  if (keys) return keys;
  const own = process.env.VAPID_PRIVATE_KEY;
  const secret = process.env.SESSION_SECRET;
  if (!own && !secret) throw new Error('set SESSION_SECRET');
  const d = own ? Buffer.from(own, 'base64url') : createHmac('sha256', secret!).update('time-crystal-vapid-v1').digest();
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey(); // 65 bytes: 0x04, x, y
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) }, format: 'jwk' });
  keys = { publicKey: b64u(pub), key };
  return keys;
}
export const vapidPublicKey = () => vapid().publicKey;

function vapidJwt(audience: string, subject: string): string {
  const head = b64u(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: vapid().key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64u(sig)}`;
}

// one empty push to one browser
export async function sendPush(endpoint: string, site: string | null): Promise<'ok' | 'gone' | 'fail'> {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') return 'gone';
    const subject = site && /^https:\/\//.test(site) ? site : 'mailto:push@timecrystal.invalid';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { TTL: '86400', Urgency: 'normal', Authorization: `vapid t=${vapidJwt(url.origin, subject)}, k=${vapid().publicKey}`, 'Content-Length': '0' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404 || res.status === 410) return 'gone';
    return res.ok ? 'ok' : 'fail';
  } catch {
    return 'fail';
  }
}

interface SubRow {
  endpoint: string;
  profile_id: string;
  prefs: unknown;
  site: string | null;
  chat_at: string | null;
}

// Tell these players' browsers (the ones that said yes, for this kind of thing).
export async function pushTo(profileIds: string[], topic: Topic, msg: { title: string; body: string; url?: string }, opts: { force?: boolean } = {}): Promise<number> {
  if (!profileIds.length) return 0;
  try {
    const supabase = getSupabase();
    const rows: SubRow[] = [];
    for (let i = 0; i < profileIds.length; i += 200) {
      const { data, error } = await supabase.from('push_subscriptions').select('endpoint, profile_id, prefs, site, chat_at').in('profile_id', profileIds.slice(i, i + 200));
      if (error) return 0; // not set up yet
      rows.push(...((data ?? []) as SubRow[]));
    }
    const now = Date.now();
    const wanted = rows.filter((r) => opts.force || (cleanPrefs(r.prefs)[topic] && (topic !== 'chat' || !r.chat_at || now - new Date(r.chat_at).getTime() > CHAT_GAP_MS)));
    let sent = 0;
    await Promise.all(
      wanted.map(async (r) => {
        const patch: Record<string, unknown> = { last_title: msg.title.slice(0, 120), last_body: msg.body.slice(0, 300), last_url: msg.url ?? '/', last_at: new Date(now).toISOString() };
        if (topic === 'chat') patch.chat_at = new Date(now).toISOString();
        await supabase.from('push_subscriptions').update(patch).eq('endpoint', r.endpoint);
        const result = await sendPush(r.endpoint, r.site);
        if (result === 'gone') await supabase.from('push_subscriptions').delete().eq('endpoint', r.endpoint);
        if (result === 'ok') sent++;
      })
    );
    return sent;
  } catch {
    return 0;
  }
}

// where a notification should open
export function urlFor(topic: Topic, title: string): string {
  if (topic === 'challenge') return /Cup of Unity|tournament/i.test(title) ? '/kdv' : '/pvp';
  if (topic === 'league') return '/league';
  if (topic === 'chat') return '/chat';
  if (/Island|world/i.test(title)) return '/world';
  return '/';
}

// Everyone who turned this kind on (a chat message), except whoever caused it.
export async function pushAll(topic: Topic, msg: { title: string; body: string; url?: string }, except?: string): Promise<number> {
  try {
    const ids = new Set<string>();
    for (let from = 0; from < 100000; from += 1000) {
      const { data, error } = await getSupabase().from('push_subscriptions').select('profile_id').range(from, from + 999);
      if (error) return 0;
      for (const r of (data ?? []) as { profile_id: string }[]) if (r.profile_id !== except) ids.add(r.profile_id);
      if ((data ?? []).length < 1000) break;
    }
    return await pushTo([...ids], topic, msg);
  } catch {
    return 0;
  }
}
