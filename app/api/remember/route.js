// "לזכור אותי": אחרי הרשמה או התחברות נשמרת עוגייה חתומה לשנה (lib/session.js).
// כך, גם אם הדפדפן מחק את הנתונים במכשיר (ספארי מוחק אחרי כמה ימים בלי שימוש), מי שכבר נרשם
// נכנס ישר למסך הבית ולא צריך להירשם שוב.

import { ensureAccount } from '../../../lib/accounts';
import { clearSessionCookie, cookieUser, sessionCookie } from '../../../lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = cookieUser(request);
  if (!user) return Response.json({ user: null });
  // מאריכים לעוד שנה בכל כניסה
  return Response.json({ user }, { headers: { 'Set-Cookie': sessionCookie(user) } });
}

export async function POST(request) {
  let b = {};
  try {
    b = await request.json();
  } catch {}
  const name = String(b.name || '').trim().slice(0, 60);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return Response.json({ error: 'שם או אימייל לא תקינים' }, { status: 400 });
  // רק מרעננים עוגייה קיימת של אותו משתמש. עוגייה חדשה נוצרת רק בכניסה אמיתית (סיסמה / קוד / Google)
  if (cookieUser(request)?.email !== email) return Response.json({ error: 'צריך להתחבר' }, { status: 401 });
  try {
    await ensureAccount(email, name);
  } catch {}
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': sessionCookie({ name, email }) } });
}

export async function DELETE() {
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie() } });
}
