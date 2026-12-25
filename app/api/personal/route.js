// ההרפתקאות האישיות של המשתמש המחובר. GET – הרשימה. POST { id, action: 'seen' | 'open' | 'hide' }
import { getAccount } from '../../../lib/accounts';
import { loadPlaces } from '../../../lib/places';
import { cookieUser } from '../../../lib/session';
import { forUser, markPersonal, personalOf } from '../../../lib/personalServer';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const u = cookieUser(request);
  if (!u) return Response.json({ list: [] });
  try {
    const a = await getAccount(u.email);
    if (!a || a.blocked || !personalOf(a).length) return Response.json({ list: [] });
    return Response.json({ list: forUser(a, await loadPlaces()) });
  } catch {
    return Response.json({ list: [] });
  }
}

export async function POST(request) {
  const u = cookieUser(request);
  if (!u) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  try {
    const b = await request.json();
    await markPersonal(u.email, String(b.id || ''), b.action);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}
