// מפות של משתמשים אחרים.
// ?q=dana – חיפוש לפי שם משתמש או שם.  ?u=dana_hikes – הפרופיל והמפה של משתמש.
// רק למי שמחובר: שמות, ערים ומקומות של משתמשים לא נחשפים למי שאין לו חשבון.
// לא מחזיר אימייל, מטבעות או תאריכי ביקור. מי שהסתיר את המפה שלו לא מופיע.

import { getAccount, publicProfile, searchUsers } from '../../../lib/accounts';
import { cookieUser } from '../../../lib/session';
import { safeError } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const me = cookieUser(request);
  if (!me) return Response.json({ error: 'צריך להתחבר כדי לראות מפות של אחרים' }, { status: 401 });
  const p = request.nextUrl.searchParams;
  try {
    const account = await getAccount(me.email);
    if (!account || account.blocked) return Response.json({ error: 'צריך להתחבר כדי לראות מפות של אחרים' }, { status: 401 });
    if (p.get('u')) {
      const user = await publicProfile(p.get('u'));
      if (!user) return Response.json({ error: 'לא מצאנו את המשתמש' }, { status: 404 });
      return Response.json({ user });
    }
    return Response.json({ users: await searchUsers(p.get('q')) });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}
