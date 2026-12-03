// מפות של משתמשים אחרים.
// ?q=dana – חיפוש לפי שם משתמש או שם.  ?u=dana_hikes – הפרופיל והמפה של משתמש.
// לא מחזיר אימייל, מטבעות או תאריכי ביקור. מי שהסתיר את המפה שלו לא מופיע.

import { publicProfile, searchUsers } from '../../../lib/accounts';
import { safeError } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const p = request.nextUrl.searchParams;
  try {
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
