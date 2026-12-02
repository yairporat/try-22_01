// שלב 2 בכניסה / הרשמה: בודקים את הקוד, נכנסים לחשבון (או יוצרים אותו) ושומרים עוגיית "לזכור אותי".
// { email, code, mode, name?, username?, profile? }
// מחזיר את החשבון: שם, שם משתמש, פרופיל וכל הנתונים (מטבעות, היסטוריה...).

import { cleanProfile, ensureAccount, getAccount, updateAccountInfo, usernameTaken, USERNAME_RE } from '../../../../lib/accounts';
import { checkCode } from '../../../../lib/codes';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';
const COOKIE = 'thv_user';
const YEAR = 60 * 60 * 24 * 365;
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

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
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
  try {
    const result = await checkCode(email, b.code);
    if (result !== 'ok') return Response.json({ error: WHY[result], reason: result }, { status: 401 });

    let account = await getAccount(email);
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
    const value = Buffer.from(JSON.stringify({ name: account.name, email }), 'utf8').toString('base64url');
    return Response.json(
      {
        name: account.name,
        email,
        username: account.username || '',
        profile: account.profile || {},
        data: account.data || {},
        updatedAt: account.updatedAt || 0,
        isNew: !!account.isNew,
      },
      { headers: { 'Set-Cookie': `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure}` } }
    );
  } catch (e) {
    console.error('auth/verify:', e.message);
    return Response.json({ error: 'משהו השתבש. נסו שוב בעוד רגע.', detail: safeError(e) }, { status: 500 });
  }
}
