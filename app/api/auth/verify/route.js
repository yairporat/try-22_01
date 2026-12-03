// שלב 2 בכניסה / הרשמה: בודקים את הקוד, נכנסים לחשבון (או יוצרים אותו) ושומרים עוגיית "לזכור אותי".
// { email, code, mode, name?, username?, profile?, newPassword? } – newPassword: קובעים סיסמה (הרשמה / שכחתי סיסמה)
// מחזיר את החשבון: שם, שם משתמש, פרופיל וכל הנתונים (מטבעות, היסטוריה...).

import { cleanProfile, ensureAccount, getAccount, okPassword, resolveLogin, setPassword, touchLogin, updateAccountInfo, usernameTaken, USERNAME_RE } from '../../../../lib/accounts';
import { sessionResponse } from '../../../../lib/session';
import { checkCode } from '../../../../lib/codes';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

const WHY = {
  wrong: 'הקוד לא נכון. בדקו את המייל ונסו שוב.',
  expired: 'הקוד פג תוקף. שלחו קוד חדש.',
  missing: 'לא נשלח קוד לאימייל הזה. שלחו קוד חדש.',
  locked: 'יותר מדי ניסיונות. שלחו קוד חדש.',
};

export async function POST(request) {
  let b = {};
  try {
    b = await request.json();
  } catch {}
  try {
    const email = b.mode === 'login' ? await resolveLogin(b.email) : String(b.email || '').trim().toLowerCase().slice(0, 120);
    const result = await checkCode(email, b.code);
    if (result !== 'ok' && result !== 'ok-nomail') return Response.json({ error: WHY[result], reason: result }, { status: 401 });

    let account = await getAccount(email);
    if (account?.blocked) return Response.json({ error: 'החשבון הזה חסום. לפרטים פנו למנהל האתר.', blocked: true }, { status: 403 });
    // בלי מייל אי אפשר לוודא שזה בעל החשבון – לחשבון עם סיסמה נכנסים רק עם הסיסמה
    if (result === 'ok-nomail' && account?.passwordHash) {
      return Response.json({ error: 'לא הצלחנו לשלוח קוד למייל. היכנסו עם הסיסמה.', reason: 'nomail' }, { status: 401 });
    }
    if (!account) {
      const name = String(b.name || '').trim().slice(0, 60);
      if (b.mode !== 'signup' || !name) return Response.json({ error: 'לא מצאנו חשבון עם האימייל הזה. אפשר להירשם בחינם.', notFound: true }, { status: 404 });
      account = await ensureAccount(email, name);
      let username = String(b.username || '').trim().toLowerCase();
      if (!USERNAME_RE.test(username) || (await usernameTaken(username, email))) username = '';
      const profile = cleanProfile(b.profile);
      await updateAccountInfo(email, { username, profile });
      account = { ...account, username, profile, isNew: true };
    }
    if (okPassword(b.newPassword)) {
      await setPassword(email, b.newPassword);
      account.passwordHash = 'set';
    }
    await touchLogin(email);
    return sessionResponse({ ...account, email });
  } catch (e) {
    console.error('auth/verify:', e.message);
    return Response.json({ error: 'משהו השתבש. נסו שוב בעוד רגע.', detail: safeError(e) }, { status: 500 });
  }
}
