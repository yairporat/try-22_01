// התראות למי שהזמין: מי הצטרף להרפתקאות שלו ועוד לא ראה. POST { ids } – "קיבלתי" (מסמן שנראה)
import { cookieUser, markSeen, unseenJoins } from '../../../../lib/invites';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const user = cookieUser(request);
  if (!user) return Response.json({ joins: [] });
  try {
    const joins = await unseenJoins(user);
    return Response.json({ joins: joins.map(({ email, ...j }) => j) });
  } catch {
    return Response.json({ joins: [] });
  }
}

export async function POST(request) {
  const user = cookieUser(request);
  if (!user) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  try {
    const { ids } = await request.json();
    await markSeen(user, (Array.isArray(ids) ? ids : []).map(String));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}
