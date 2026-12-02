import { ensureAccount, getAccount } from '../../../lib/accounts';
import { readFile } from 'fs/promises';
import { dataFile } from '../../../lib/storage';

const COOKIE = 'thv_user';
const YEAR = 60 * 60 * 24 * 365;
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

// התחברות / הרשמה מכל מכשיר. מחזיר את החשבון (שם + כל הנתונים) ושומר עוגיית "לזכור אותי".
// { email } – "כבר יש לי חשבון": מחפש לפי האימייל.
// { email, name, signup: true } – הרשמה: אם האימייל כבר רשום – נכנסים לאותו חשבון עם הנתונים שלו.
export async function POST(request) {
  let b = {};
  try {
    b = await request.json();
  } catch {}
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
  const name = String(b.name || '').trim().slice(0, 60);
  if (!okEmail(email)) return Response.json({ error: 'כתבו כתובת אימייל תקינה' }, { status: 400 });

  let account = null;
  try {
    account = await getAccount(email);
    if (!account) {
      // נרשמו לפני שהיו חשבונות בשרת – מהרשימה הישנה
      let old = null;
      try {
        old = JSON.parse(await readFile(await dataFile('signups.json'), 'utf8')).find((e) => e.email === email);
      } catch {}
      if (b.signup && name) account = await ensureAccount(email, name);
      else if (old) account = await ensureAccount(email, old.name);
    }
  } catch (e) {
    console.error('login:', e.message);
    // השרת לא זמין: בהרשמה ממשיכים בלי חשבון בשרת
    if (b.signup && name) account = { email, name, data: {}, updatedAt: 0, offline: true };
  }
  if (!account) return Response.json({ error: 'לא מצאנו חשבון עם האימייל הזה' }, { status: 404 });

  const value = Buffer.from(JSON.stringify({ name: account.name, email }), 'utf8').toString('base64url');
  return Response.json(
    { name: account.name, email, data: account.data || {}, updatedAt: account.updatedAt || 0, existing: !!account.updatedAt },
    { headers: { 'Set-Cookie': `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure}` } }
  );
}
