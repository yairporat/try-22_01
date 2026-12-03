// כניסה עם אימייל או שם משתמש, וסיסמה. { email (אימייל או שם משתמש), password }
// אין עדיין סיסמה לחשבון → { needsCode: true } (שולחים קוד למייל וקובעים סיסמה)

import { checkPassword, getAccount, resolveLogin, touchLogin } from '../../../../lib/accounts';
import { sessionResponse } from '../../../../lib/session';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  let b = {};
  try {
    b = await request.json();
  } catch {}
  try {
    const email = await resolveLogin(b.email);
    const account = email ? await getAccount(email) : null;
    if (!account) return Response.json({ error: 'לא מצאנו חשבון עם האימייל או שם המשתמש הזה. אפשר להירשם בחינם.', notFound: true }, { status: 404 });
    if (account?.blocked) return Response.json({ error: 'החשבון הזה חסום. לפרטים פנו למנהל האתר.', blocked: true }, { status: 403 });
    if (!account.passwordHash) return Response.json({ needsCode: true, error: 'לחשבון הזה עוד אין סיסמה. נשלח לכם קוד למייל כדי לקבוע סיסמה.' }, { status: 409 });
    if (!checkPassword(String(b.password || ''), account.passwordHash)) {
      await new Promise((r) => setTimeout(r, 600)); // מאט ניחושים
      return Response.json({ error: 'הסיסמה לא נכונה' }, { status: 401 });
    }
    await touchLogin(account.email);
    return sessionResponse(account);
  } catch (e) {
    console.error('auth/password:', e.message);
    return Response.json({ error: 'משהו השתבש. נסו שוב בעוד רגע.', detail: safeError(e) }, { status: 500 });
  }
}
