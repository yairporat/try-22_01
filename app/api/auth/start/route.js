// שלב 1 בכניסה / הרשמה: שולחים קוד בן 6 ספרות למייל.
// { email, mode: 'login' | 'signup', username? }
// אם אין שירות מיילים מוגדר – { codeSent: false } והכניסה עם אימייל בלבד.

import { getAccount, maskEmail, resolveLogin, usernameTaken, USERNAME_RE } from '../../../../lib/accounts';
import { newCode, saveCode } from '../../../../lib/codes';
import { sendLoginCode } from '../../../../lib/mail';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';
const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export async function POST(request) {
  let b = {};
  try {
    b = await request.json();
  } catch {}
  const mode = b.mode === 'signup' ? 'signup' : 'login';
  // בכניסה ("שכחתי סיסמה") אפשר גם שם משתמש
  const email = mode === 'login' ? await resolveLogin(b.email).catch(() => '') : String(b.email || '').trim().toLowerCase().slice(0, 120);
  if (mode === 'login' && !email) return Response.json({ error: 'לא מצאנו חשבון עם האימייל או שם המשתמש הזה.', notFound: true }, { status: 404 });
  const username = String(b.username || '').trim().toLowerCase();
  if (!okEmail(email)) return Response.json({ error: 'כתבו כתובת אימייל תקינה' }, { status: 400 });
  try {
    const account = await getAccount(email);
    if (account?.blocked) return Response.json({ error: 'החשבון הזה חסום. לפרטים פנו למנהל האתר.', blocked: true }, { status: 403 });
    if (mode === 'login' && !account) return Response.json({ error: 'לא מצאנו חשבון עם האימייל הזה. אפשר להירשם בחינם.', notFound: true }, { status: 404 });
    if (mode === 'signup' && !account && username) {
      if (!USERNAME_RE.test(username)) return Response.json({ error: 'שם משתמש: 3–20 אותיות באנגלית, ספרות, נקודה או קו תחתון', field: 'username' }, { status: 400 });
      if (await usernameTaken(username, email)) return Response.json({ error: 'שם המשתמש הזה כבר תפוס. נסו שם אחר.', field: 'username' }, { status: 409 });
    }
    const code = newCode();
    const mail = await sendLoginCode(email, code);
    await saveCode(email, code, !mail.sent);
    return Response.json({ shownEmail: maskEmail(email), codeSent: mail.sent, mailProblem: mail.sent ? undefined : mail.why, existing: !!account, hasPassword: !!account?.passwordHash });
  } catch (e) {
    console.error('auth/start:', e.message);
    return Response.json({ error: 'משהו השתבש. נסו שוב בעוד רגע.', detail: safeError(e) }, { status: 500 });
  }
}
