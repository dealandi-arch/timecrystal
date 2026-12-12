// Time Crystal's service worker: shows notifications (challenges, finals, chat, notices) even when the site is closed.
// Pushes arrive empty; this asks the site what each one is about.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let msg = { title: 'Time Crystal', body: 'Something new is waiting for you.', url: '/' };
      try {
        const sub = await self.registration.pushManager.getSubscription();
        if (sub) {
          const r = await fetch('/api/push/latest?endpoint=' + encodeURIComponent(sub.endpoint), { cache: 'no-store' });
          if (r.ok) {
            const d = await r.json();
            if (d && d.title) msg = d;
          }
        }
      } catch (e) {
        /* show the general one */
      }
      await self.registration.showNotification(msg.title, { body: msg.body, tag: msg.tag, data: { url: msg.url || '/' } });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) {
        if ('focus' in c) {
          await c.focus();
          if ('navigate' in c) await c.navigate(url).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
