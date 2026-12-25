// ההרפתקה על מסך הנעילה: כשיוצאים מהאפליקציה או נועלים את הטלפון באמצע הרפתקה – התראה שקטה עם התחנה הבאה.
// לחיצה עליה מחזירה להרפתקה (public/sw.js). כשחוזרים לאפליקציה – היא נעלמת.
// דפדפן לא יכול לעדכן את ההתראה כשהטלפון נעול, לכן היא מראה את המצב של רגע הנעילה.
// באייפון זה עובד רק כשהאפליקציה הותקנה במסך הבית.
import { activeTrip } from './history';

const TAG = 'thv-trip';

export const noticeSupported = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'showNotification' in ServiceWorkerRegistration.prototype;
export const noticeState = () => (noticeSupported() ? Notification.permission : 'none');

export async function askNotice() {
  try {
    return await Notification.requestPermission();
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

let ready = null; // הרישום מוכן מראש: ברגע הנעילה אין זמן לחכות
export function prepareNotice() {
  if (!ready && noticeSupported()) navigator.serviceWorker.ready.then((r) => (ready = r)).catch(() => {});
}

export function showNotice() {
  if (!ready || noticeState() !== 'granted') return;
  const n = noticeFor(activeTrip());
  if (!n) return;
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
