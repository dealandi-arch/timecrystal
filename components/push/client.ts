'use client';

// Turning notifications on and off in this browser.
export type PushState = 'unsupported' | 'denied' | 'off' | 'on';
export const ASK_KEY = 'timeCrystalNotifyAskedAt';
export const ASK_EVERY_MS = 5 * 24 * 3600_000; // asked again 5 days after saying "not now"

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function registration() {
  return navigator.serviceWorker.register('/sw.js');
}
const toKey = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

// asks the browser (needs a tap), then signs this browser up
export async function enablePush(): Promise<{ ok: boolean; message: string }> {
  if (!pushSupported()) return { ok: false, message: 'This browser can’t show notifications. On an iPhone, add the site to your Home Screen first.' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, message: permission === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser’s site settings.' : 'Notifications weren’t turned on.' };
  return syncPush();
}

// makes sure this browser is signed up (when permission was already given)
export async function syncPush(): Promise<{ ok: boolean; message: string }> {
  try {
    const reg = await registration();
    await navigator.serviceWorker.ready;
    const { publicKey } = await fetch('/api/push', { cache: 'no-store' }).then((r) => r.json());
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) });
    const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'subscribe', subscription: sub.toJSON() }) });
    const d = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, message: '🔔 Notifications are on.' } : { ok: false, message: d?.error ?? 'Couldn’t turn notifications on.' };
  } catch {
    return { ok: false, message: 'Couldn’t turn notifications on in this browser.' };
  }
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'unsubscribe', endpoint: sub.endpoint }) }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}
