// הכניסה לחשבון: עוגיית "לזכור אותי" לשנה, חתומה בשרת.
// החתימה (HMAC) מוודאת שהעוגייה נוצרה כאן, אחרי סיסמה / קוד למייל / Google – ולא הומצאה בדפדפן.
// עוגייה בלי חתימה תקינה = לא מחוברים.
import crypto from 'crypto';

const COOKIE = 'thv_user';
const YEAR = 60 * 60 * 24 * 365;

// המפתח חייב להיות ארוך ואקראי (לא סיסמת המנהל – שאפשר לנחש). SESSION_SECRET אם הוגדר, אחרת המפתח הסודי של Supabase.
// בלי שניהם (הרצה במחשב) – מפתח זמני, וצריך להתחבר מחדש אחרי הפעלה מחדש
const source = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || crypto.randomBytes(32).toString('hex');
const KEY = crypto.createHmac('sha256', source).update('thv-session-v1').digest();

const sign = (payload) => crypto.createHmac('sha256', KEY).update(payload).digest('base64url');
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';

export function sessionCookie({ name, email }) {
  const payload = Buffer.from(JSON.stringify({ name, email, at: Date.now() }), 'utf8').toString('base64url');
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure}`;
}
export const clearSessionCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

// המשתמש המחובר { name, email }, או null
export function cookieUser(request) {
  const [payload, sig, extra] = String(request.cookies.get(COOKIE)?.value || '').split('.');
  if (!payload || !sig || extra !== undefined) return null;
  const got = Buffer.from(sig);
  const want = Buffer.from(sign(payload));
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try {
    const u = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!u?.email || !(Date.now() - u.at < YEAR * 1000)) return null;
    return { name: u.name, email: u.email };
  } catch {
    return null;
  }
}

// תשובת כניסה: החשבון + העוגייה
export function sessionResponse(account, extra = {}) {
  const { coinGifts, personal, suggestions, ...profile } = account.profile || {}; // נשלחים בנפרד (api/gifts, api/personal, api/suggest)
  return Response.json(
    {
      name: account.name,
      email: account.email,
      username: account.username || '',
      profile,
      data: account.data || {},
      updatedAt: account.updatedAt || 0,
      isNew: !!account.isNew,
      hasPassword: !!account.passwordHash,
      ...extra,
    },
    { headers: { 'Set-Cookie': sessionCookie(account) } }
  );
}
