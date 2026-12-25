// ההרפתקה על מסך הנעילה: כשיוצאים מהאפליקציה או נועלים את הטלפון באמצע הרפתקה – התראה שקטה עם התחנה הבאה.
// לחיצה עליה מחזירה להרפתקה (public/sw.js). כשחוזרים לאפליקציה – היא נעלמת.
// את ההתראה שולח השרת (api/lock-notice): אייפון מקפיא את האתר ברגע הנעילה, והתראה מקומית הייתה יוצאת רק בפתיחה.
// בלי הרשמה לשרת (לא מחוברים / דפדפן ישן) – התראה מקומית.
// דפדפן לא יכול לעדכן את ההתראה כשהטלפון נעול, לכן היא מראה את המצב של רגע הנעילה.
// באייפון זה עובד רק כשהאפליקציה הותקנה במסך הבית.
import { activeTrip } from './history';
import { playerState } from './lockPlayer';

const TAG = 'thv-trip';

export const noticeSupported = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'showNotification' in ServiceWorkerRegistration.prototype;
export const noticeState = () => (noticeSupported() ? Notification.permission : 'none');

export async function askNotice() {
  try {
    const p = await Notification.requestPermission();
    subscribe();
    return p;
  } catch {
    return noticeState();
  }
}

export function noticeFor(trip) {
  if (!trip || trip.ended || trip.pausedAt || !trip.startedAt) return null;
  const stops = trip.adventure.stops;
  const open = stops.filter((s) => !trip.verified?.[s.id] && !trip.skipped?.[s.id]);
  const been = stops.filter((s) => trip.verified?.[s.id]).length;
  const next = open[0];
  const body = next
    ? `התחנה הבאה: ${next.name}\n${been} מתוך ${stops.length} תחנות${open[1] ? ` · אחריה: ${open[1].name}` : ' · זו התחנה האחרונה'}`
    : 'עברתם בכל התחנות. נשאר רק לסיים ולקבל את המטבעות!';
  return { title: `בהרפתקה: ${trip.adventure.title}`, body, image: next?.image?.startsWith('http') ? next.image : undefined };
}

let ready = null; // הכול מוכן מראש: ברגע הנעילה אין זמן לחכות
let sub = null; // ההרשמה של הטלפון הזה לקבלת התראות מהשרת
export function prepareNotice() {
  if (ready || !noticeSupported()) return;
  navigator.serviceWorker.ready
    .then((r) => {
      ready = r;
      return subscribe();
    })
    .catch(() => {});
}

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function subscribe() {
  try {
    if (sub || noticeState() !== 'granted') return;
    const r = ready || (ready = await navigator.serviceWorker.ready);
    if (!r.pushManager) return;
    const { key } = await (await fetch('/api/lock-notice', { cache: 'no-store' })).json();
    if (!key) return;
    const want = bytes(key);
    let s = await r.pushManager.getSubscription();
    const had = s?.options?.applicationServerKey;
    if (had && new Uint8Array(had).join() !== want.join()) {
      await s.unsubscribe(); // המפתח של השרת התחלף
      s = null;
    }
    sub = (s || (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want }))).toJSON();
  } catch {
    // נשארת ההתראה המקומית
  }
}

let lastAt = 0;
export function showNotice() {
  if (!ready || noticeState() !== 'granted') return;
  if (playerState() === 'on') return; // ההרפתקה כבר בנגן של מסך הנעילה
  const n = noticeFor(activeTrip());
  if (!n || Date.now() - lastAt < 4000) return; // יציאה אחת = התראה אחת, גם אם הדפדפן מדווח עליה פעמיים
  lastAt = Date.now();
  const id = `${lastAt}-${Math.random().toString(36).slice(2, 10)}`;
  // sendBeacon: הבקשה יוצאת גם אם האתר נעצר מיד אחריה
  if (sub && navigator.sendBeacon?.('/api/lock-notice', new Blob([JSON.stringify({ id, sub, notice: n })], { type: 'application/json' }))) return;
  ready
    .showNotification(n.title, { body: n.body, image: n.image, icon: '/icons/icon-192.png', tag: TAG, silent: true, requireInteraction: true, dir: 'rtl', lang: 'he', data: { url: '/adventure/go' } })
    .catch(() => {});
}

export function hideNotice() {
  if (!ready) return;
  ready
    .getNotifications({ tag: TAG })
    .then((l) => l.forEach((n) => n.close()))
    .catch(() => {});
}
