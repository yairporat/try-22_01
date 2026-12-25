// Service worker של האפליקציה: מאפשר התקנה, ושומר קבצים קבועים (קוד, תמונות) כדי שהאפליקציה תיפתח מהר.
// דפים ונתונים – תמיד מהרשת (כדי שלא יוצג תוכן ישן). בלי רשת – מסך "אין חיבור".
const CACHE = 'thv-v5'; // מספר גרסה – משנים כשמחליפים תמונות קבועות (למשל הציפור), כדי שהטלפון יוריד מחדש
const OFFLINE = '/offline.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, '/icons/icon-192.png', '/bird/fly.webp'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // קבצים שלא משתנים (קוד של Next, תמונות, אייקונים) – מהזיכרון, ואם אין – מהרשת ושומרים
  if (url.pathname.startsWith('/_next/static/') || /^\/(places|bird|icons|avatars|art)\//.test(url.pathname) || /\.(png|jpg|jpeg|webp|svg|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }
  // מעבר בין מסכים – מהרשת; בלי חיבור – מסך "אין חיבור"
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
  }
});

// התראה מהשרת (api/lock-notice): ההרפתקה על מסך הנעילה. אם כבר חזרו לאפליקציה – היא נסגרת מיד
self.addEventListener('push', (e) => {
  let n = {};
  try {
    n = e.data.json();
  } catch {}
  e.waitUntil(
    self.registration
      .getNotifications({ tag: 'thv-trip' })
      .then((old) => old.forEach((x) => x.close())) // לא משאירים התראה קודמת לידה
      .catch(() => {})
      .then(() => self.registration.showNotification(n.title || 'ההרפתקה שלכם פעילה', { body: n.body || '', image: n.image, icon: '/icons/icon-192.png', tag: 'thv-trip', silent: true, requireInteraction: true, dir: 'rtl', lang: 'he', data: { url: '/adventure/go' } }))
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then(async (list) => {
        if (!list.some((c) => c.visibilityState === 'visible')) return;
        (await self.registration.getNotifications({ tag: 'thv-trip' })).forEach((x) => x.close());
      }),
  );
});

// לחיצה על התראה (ההרפתקה על מסך הנעילה) – חוזרים להרפתקה
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      const open = list.find((c) => c.url.startsWith(self.location.origin));
      if (!open) return self.clients.openWindow(url);
      await open.focus().catch(() => {});
      if (!open.url.startsWith(url)) await open.navigate(url).catch(() => self.clients.openWindow(url));
    }),
  );
});
