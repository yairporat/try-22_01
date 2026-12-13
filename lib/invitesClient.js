// הזמנת משתתפים (צד הדפדפן): יצירת הזמנה, הודעת וואטסאפ מוכנה, ופתיחת וואטסאפ עצמו
import { formatMinutes, openNavApp } from './travel';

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

export async function createInviteLink(adventure, dateStr) {
  const res = await fetch('/api/invites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adventure: { ...adventure, link: window.location.pathname + window.location.search }, date: dateStr }),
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
