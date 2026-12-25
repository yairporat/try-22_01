// העלאת תמונה של מטייל (לדירוג תחנה). רק למשתמש מחובר שאינו חסום. מחזיר { url }
import { saveImage } from '../../../lib/content';
import { getAccount } from '../../../lib/accounts';
import { safeError } from '../../../lib/db';
import { cookieUser } from '../../../lib/session';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const user = cookieUser(request);
  if (!user?.email) return Response.json({ error: 'צריך להתחבר כדי להעלות תמונה' }, { status: 401 });
  try {
    if ((await getAccount(user.email))?.blocked) return Response.json({ error: 'החשבון חסום' }, { status: 403 });
  } catch {}
  try {
    const file = (await request.formData()).get('file');
    if (!file || typeof file === 'string') return Response.json({ error: 'לא נבחרה תמונה' }, { status: 400 });
    return Response.json({ url: await saveImage(file) });
  } catch (e) {
    console.error('⚠️ העלאת תמונה נכשלה:', e.message);
    return Response.json({ error: safeError(e) || 'ההעלאה נכשלה' }, { status: 500 });
  }
}
