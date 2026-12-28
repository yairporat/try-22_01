// הזמנת משתתפים (צד הדפדפן): יצירת הזמנה, הודעת וואטסאפ מוכנה, ופתיחת וואטסאפ עצמו
import { formatMinutes, openNavApp } from './travel';
import { loadProfile } from './profile';

export function formatTripDate(dateStr) {
  const d = dateStr ? new Date(`${dateStr}T12:00:00`) : new Date();
  return d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
}

// ההודעה: מה ההרפתקה, מתי, כמה זמן, התחנות, וקישור להצטרפות
export function inviteMessage(adventure, dateStr, url, ownerName = '') {
  const stops = (adventure.stops || []).map((s, i) => `${i + 1}. ${s.name}${s.type ? ` (${s.type}` : ''}${s.visitMinutes ? `, ${formatMinutes(s.visitMinutes)})` : s.type ? ')' : ''}`);
  const dep = adventure.plan?.departAt ? new Date(adventure.plan.departAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }) : '';
  const total = adventure.plan?.totalMinutes || adventure.totalMinutes;
  return [
    `🌄 ${ownerName ? `${ownerName} מזמין/ה אותך` : 'בואו'} להרפתקה!`,
    `*${adventure.title}*`,
    '',
    `📅 ${formatTripDate(dateStr)}${dep ? ` · יציאה ב-${dep}` : ''}`,
    total ? `⏱️ בערך ${formatMinutes(total)}` : '',
    adventure.origin?.label ? `🚗 יוצאים מ${adventure.origin.label}` : '',
    '',
    '📍 התחנות:',
    ...stops,
    '',
    `להצטרפות 👇`,
    url,
  ]
    .filter((x, i, arr) => x !== '' || arr[i - 1] !== '')
    .join('\n');
}

export async function createInviteLink(adventure, dateStr, avatar = '') {
  const res = await fetch('/api/invites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adventure: { ...adventure, link: window.location.pathname + window.location.search }, date: dateStr, avatar }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'לא הצלחתי ליצור הזמנה');
  return { id: data.id, url: `${window.location.origin}/join/${data.id}` };
}

// פותח את וואטסאפ עצמו עם ההודעה מוכנה (בוחרים למי לשלוח). אם וואטסאפ לא מותקן – האתר שלו
export function openWhatsApp(text) {
  const t = encodeURIComponent(text);
  openNavApp({ app: `whatsapp://send?text=${t}`, href: `https://wa.me/?text=${t}` });
}

// ---- הרפתקה קבוצתית ----
const GROUPS = 'thv-groups'; // { [id]: { title, bonus } } – ההרפתקאות הקבוצתיות שלי (לבדיקת הבונוס)
export function rememberGroup(id, title) {
  try {
    const all = JSON.parse(localStorage.getItem(GROUPS) || '{}');
    if (!all[id]) all[id] = { title: title || '', bonus: false, at: Date.now() };
    localStorage.setItem(GROUPS, JSON.stringify(all));
  } catch {}
}
export function myGroups() {
  try {
    return JSON.parse(localStorage.getItem(GROUPS) || '{}');
  } catch {
    return {};
  }
}
export function markGroupBonus(id) {
  try {
    const all = myGroups();
    if (all[id]) all[id].bonus = true;
    localStorage.setItem(GROUPS, JSON.stringify(all));
  } catch {}
}

// הקישור להרפתקה עצמה (אותן תחנות באותו סדר) – למי שהצטרף
export function groupAdventureLink(id, data) {
  const a = data?.adventure || {};
  const q = new URLSearchParams();
  q.set('stops', (a.stops || []).map((s) => s.id).join(','));
  if (a.title) q.set('title', a.title);
  q.set('invite', id);
  if (data?.date) q.set('date', data.date);
  return `/adventure?${q}`;
}

export const groupPost = (id, body) =>
  fetch(`/api/invites/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
export const groupGet = (id) =>
  fetch(`/api/invites/${encodeURIComponent(id)}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);

// קבוצתית באמת: יש עוד מישהו חוץ ממי שיצר אותה (או שמישהו ביקש להצטרף ומחכה לאישור).
// רק שלחו קישור ואף אחד לא הצטרף – הרפתקה רגילה
export const hasOthers = (g) => (g?.members?.length || 0) > 1 || (g?.pending?.length || 0) > 0;

// איזו הזמנה שייכת להרפתקה שעל המסך (לפי התחנות), אצל מי שהזמין
const INV = 'thv-invites';
const stopsKey = (a) => (a?.stops || []).map((s) => s.id).join('+');
export function inviteFor(a) {
  try {
    return JSON.parse(localStorage.getItem(INV) || '{}')[stopsKey(a)] || null;
  } catch {
    return null;
  }
}
export function saveInviteFor(a, id) {
  try {
    const all = JSON.parse(localStorage.getItem(INV) || '{}');
    all[stopsKey(a)] = id;
    localStorage.setItem(INV, JSON.stringify(all));
  } catch {}
}
// הסימון שלי בהרפתקה = תמונת הפרופיל שלי, מוקטנת (96 פיקסלים), כדי שתעבור מהר לכל המשתתפים.
// בלי תמונת פרופיל – '' (מציגים את האות הראשונה של השם)
export function myPhoto() {
  const src = loadProfile()?.avatar;
  if (typeof src !== 'string' || !src.startsWith('data:image/')) return Promise.resolve('');
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 96;
        const k = Math.max(96 / img.width, 96 / img.height);
        const w = img.width * k, h = img.height * k;
        c.getContext('2d').drawImage(img, (96 - w) / 2, (96 - h) / 2, w, h);
        resolve(c.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = src;
  });
}
