// הנתונים של המשתמש בשרת, כדי שיעברו בין מכשירים.
// GET – הנתונים של המשתמש המחובר (לפי עוגיית "לזכור אותי"). POST – שמירת הנתונים מהמכשיר.
// אפשר לקרוא ולשמור רק את החשבון של העוגייה – כלומר רק אחרי התחברות עם האימייל באותו מכשיר.

import { cleanProfile, getAccount, saveAccountData, updateAccountInfo, usernameTaken, USERNAME_RE } from '../../../lib/accounts';
import { safeError } from '../../../lib/db';

export const dynamic = 'force-dynamic';

function cookieUser(request) {
  const raw = request.cookies.get('thv_user')?.value;
  if (!raw) return null;
  try {
    const u = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    return u?.email ? u : null;
  } catch {
    return null;
  }
}

export async function GET(request) {
  const u = cookieUser(request);
  if (!u) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  try {
    const a = await getAccount(u.email);
    if (!a) return Response.json({ account: null });
    if (a.blocked) return Response.json({ error: 'החשבון חסום', blocked: true }, { status: 403 });
    return Response.json({ account: { name: a.name, email: a.email, username: a.username || '', profile: a.profile || {}, data: a.data, updatedAt: a.updatedAt } });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}

export async function POST(request) {
  const u = cookieUser(request);
  if (!u) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  let b = {};
  try {
    b = await request.json();
  } catch {}
  if (String(b.email || '').toLowerCase() !== u.email) return Response.json({ error: 'חשבון אחר' }, { status: 403 });
  try {
    if ((await getAccount(u.email))?.blocked) return Response.json({ error: 'החשבון חסום', blocked: true }, { status: 403 });
  } catch {}
  // עדכון פרטי פרופיל (שם, שם משתמש, עיר, תמונה...)
  if (b.info) {
    try {
      const username = b.info.username !== undefined ? String(b.info.username || '').trim().toLowerCase() : undefined;
      if (username && !USERNAME_RE.test(username)) return Response.json({ error: 'שם משתמש: 3–20 אותיות באנגלית, ספרות, נקודה או קו תחתון' }, { status: 400 });
      if (username && (await usernameTaken(username, u.email))) return Response.json({ error: 'שם המשתמש הזה כבר תפוס' }, { status: 409 });
      await updateAccountInfo(u.email, { name: b.info.name, username, profile: b.info.profile ? cleanProfile(b.info.profile) : undefined });
      return Response.json({ ok: true });
    } catch (e) {
      return Response.json({ error: safeError(e) }, { status: 500 });
    }
  }
  const data = b.data && typeof b.data === 'object' ? b.data : {};
  for (const [k, v] of Object.entries(data)) if (!k.startsWith('thv-') || typeof v !== 'string') delete data[k];
  try {
    const updatedAt = await saveAccountData(u.email, String(b.name || u.name || '').slice(0, 60) || u.name, data);
    return Response.json({ ok: true, updatedAt });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}
