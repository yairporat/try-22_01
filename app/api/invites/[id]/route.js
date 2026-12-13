// הזמנה אחת: GET – ההרפתקה, מי הזמין ומי הצטרף. POST { action: 'join' | 'leave' } – מצטרפים / יוצאים
import { cookieUser, getInvite, joinInvite, leaveInvite } from '../../../../lib/invites';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  const { id } = await params;
  const user = cookieUser(request);
  try {
    const found = await getInvite(id);
    if (!found) return Response.json({ error: 'ההזמנה לא נמצאה' }, { status: 404 });
    const { inv, members } = found;
    return Response.json({
      id,
      owner: inv.owner_name || '',
      date: inv.trip_date || '',
      adventure: inv.adventure,
      members: members.map((m) => ({ name: m.name || 'מטייל/ת', joinedAt: m.joined_at })), // בלי אימיילים
      isOwner: !!user && user.email === inv.owner_email,
      joined: !!user && members.some((m) => m.email === user.email),
      loggedIn: !!user,
    });
  } catch (e) {
    console.error('invite get', e.message);
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  const { id } = await params;
  const user = cookieUser(request);
  if (!user) return Response.json({ error: 'צריך להירשם כדי להצטרף' }, { status: 401 });
  try {
    const { action } = await request.json();
    const found = await getInvite(id);
    if (!found) return Response.json({ error: 'ההזמנה לא נמצאה' }, { status: 404 });
    if (action === 'leave') await leaveInvite(id, user);
    else await joinInvite(id, user);
    return Response.json({ ok: true });
  } catch (e) {
    console.error('invite join', e.message);
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}
