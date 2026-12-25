// ההרפתקה על מסך הנעילה: כשיוצאים מהאפליקציה או נועלים את הטלפון באמצע הרפתקה – התראה שקטה שמזכירה שההרפתקה פעילה.
// לחיצה עליה מחזירה להרפתקה (public/sw.js). כשחוזרים לאפליקציה – היא נעלמת.
// את ההתראה שולח השרת (api/lock-notice): אייפון מקפיא את האתר ברגע הנעילה, והתראה מקומית הייתה יוצאת רק בפתיחה.
// בלי הרשמה לשרת (לא מחוברים / דפדפן ישן) – התראה מקומית.
// באייפון זה עובד רק כשהאפליקציה הותקנה במסך הבית.
import { activeTrip } from './history';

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
  return { title: 'אל תשכח שאתה נמצא באמצע הרפתקה' };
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

let sent = false; // כבר נשלחה ביציאה הזו. מתאפס כשחוזרים לאפליקציה, ולכן כל נעילה מחדש שולחת שוב
export function showNotice() {
  if (!ready || noticeState() !== 'granted') return;
  const n = noticeFor(activeTrip());
  if (!n || sent) return; // יציאה אחת = התראה אחת, גם אם הדפדפן מדווח עליה פעמיים
  sent = true;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  // sendBeacon: הבקשה יוצאת גם אם האתר נעצר מיד אחריה
  if (sub && navigator.sendBeacon?.('/api/lock-notice', new Blob([JSON.stringify({ id, sub, notice: n })], { type: 'application/json' }))) return;
  ready
    .showNotification(n.title, { icon: '/icons/icon-192.png', tag: TAG, silent: true, requireInteraction: true, dir: 'rtl', lang: 'he', data: { url: '/adventure/go' } })
    .catch(() => {});
}

export function hideNotice() {
  sent = false;
  if (!ready) return;
  ready
    .getNotifications({ tag: TAG })
    .then((l) => l.forEach((n) => n.close()))
    .catch(() => {});
}
