/*
  JR Sim Solutions – Flight Deck EFB · background notifications (Version 0.9.36)
  Copyright (c) 2026 JR Solutions Group / JR Sim Solutions. All rights reserved.
  Receives Web Push messages from ntfy and shows them as device notifications,
  also while the screen is off or the EFB is closed.
*/
const NS = new URL(self.location.href).searchParams.get('ns') || 'efb';  // jr-efb or va-cfg
const LABEL = { contactme: 'CONTACT ME', pm: 'PRIVATE MESSAGE', selcal: 'SELCAL' };
const VIBE = { contactme: [400, 150, 400, 150, 400, 150, 800], selcal: [300, 100, 300, 100, 600], pm: [200, 100, 200] };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function prefs() {
  try {
    const r = await (await caches.open(NS + '-push')).match('/__efb_prefs');
    return r ? await r.json() : {};
  } catch (e) { return {}; }
}

self.addEventListener('push', e => e.waitUntil((async () => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { message: { message: e.data ? e.data.text() : '' } }; }
  const scope = self.registration.scope;

  if (d.event === 'subscription_expiring') {
    return self.registration.showNotification('JR Sim EFB', {
      body: 'Open the EFB once to keep background notifications active.',
      tag: NS + '-expiring', icon: scope + 'icon-192.png', data: { url: scope }
    });
  }

  const m = d.message || d;
  if (m.event && m.event !== 'message') return; // delete/clear events from ntfy
  const tag = (m.tags || []).find(x => LABEL[x]) || 'pm';
  const p = await prefs();
  const off = p.on === false || (p.types && p.types[tag] === 0);
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const visible = wins.some(w => w.visibilityState === 'visible');
  const nt = NS + '-' + (m.id || Date.now());

  await self.registration.showNotification(m.title || LABEL[tag], {
    body: m.message || '',
    tag: nt,
    icon: scope + 'icon-192.png',
    badge: scope + 'icon-192.png',
    // The open EFB already plays its own sound; stay quiet then, or when this type is switched off.
    silent: off || visible,
    vibrate: off || visible ? undefined : (VIBE[tag] || VIBE.pm),
    requireInteraction: !off && (tag === 'contactme' || tag === 'selcal'),
    timestamp: (m.time || Date.now() / 1000) * 1000,
    data: { url: scope + '?notif=1' }
  });
  if (off) (await self.registration.getNotifications({ tag: nt })).forEach(n => n.close());
})()));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) { w.postMessage({ efb: 'notif' }); return w.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
