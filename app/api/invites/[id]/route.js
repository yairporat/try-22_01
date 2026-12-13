// הרפתקה קבוצתית אחת.
// GET – ההרפתקה, מי הזמין, המשתתפים (שם, דמות, לאילו תחנות הגיעו, איפה הם עכשיו, מי סיים), האם התחילה.
// POST { action }:
//   'join' { avatar } – מצטרפים עם דמות (רק לפני שההרפתקה התחילה). גם להחלפת דמות
//   'leave' – יוצאים (רק לפני שהתחילה)
//   'start' – מי שהזמין יצא לדרך: מעכשיו אי אפשר להצטרף
//   'progress' { reached, atStop, finished } – ההתקדמות שלי בהרפתקה
import { cookieUser, getInvite, joinInvite, leaveInvite, saveProgress, startInvite } from '../../../../lib/invites';
import { AVATARS, isAvatar } from '../../../../lib/avatars';

export const dynamic = 'force-dynamic';

const publicMember = (m) => ({
  name: m.name || 'מטייל/ת',
  avatar: m.avatar || null,
  isOwner: !!m.is_owner,
  reached: Array.isArray(m.reached) ? m.reached : [],
  atStop: Number.isInteger(m.at_stop) ? m.at_stop : null,
  finished: !!m.finished_at,
  joinedAt: m.joined_at,
});

export async function GET(request, { params }) {
  const { id } = await params;
  const user = cookieUser(request);
  try {
    const found = await getInvite(id);
    if (!found) return Response.json({ error: 'ההזמנה לא נמצאה' }, { status: 404 });
    const { inv, members } = found;
    const me = user && members.find((m) => m.email === user.email);
    const all = members.map(publicMember); // בלי אימיילים
    return Response.json({
      id,
      owner: inv.owner_name || '',
      date: inv.trip_date || '',
      adventure: inv.adventure,
      started: !!inv.started_at,
      members: all,
      takenAvatars: members.filter((m) => m.avatar && m.email !== user?.email).map((m) => m.avatar),
      myAvatar: me?.avatar || null,
      isOwner: !!user && user.email === inv.owner_email,
      joined: !!me,
      loggedIn: !!user,
      // בונוס: כשיש לפחות שני משתתפים וכולם סיימו
      allFinished: all.length > 1 && all.every((m) => m.finished),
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
    const body = await request.json();
    const found = await getInvite(id);
    if (!found) return Response.json({ error: 'ההזמנה לא נמצאה' }, { status: 404 });
    const { inv, members } = found;
    const isOwner = user.email === inv.owner_email;
    const member = members.some((m) => m.email === user.email);

    if (body.action === 'start') {
      if (!isOwner) return Response.json({ error: 'רק מי שיצר את ההרפתקה מתחיל אותה' }, { status: 403 });
      await startInvite(id);
    } else if (body.action === 'progress') {
      if (!member && !isOwner) return Response.json({ error: 'לא הצטרפת להרפתקה הזו' }, { status: 403 });
      // הזמנה מלפני הדמויות: מי שיצר אותה עוד לא רשום כמשתתף – מוסיפים אותו עם דמות פנויה
      if (!member) {
        const free = AVATARS.find((a) => !members.some((m) => m.avatar === a.id))?.id || 'hiker';
        await joinInvite(id, user, free, members);
      }
      await saveProgress(id, user, body);
    } else if (body.action === 'leave') {
      if (isOwner) return Response.json({ error: 'מי שיצר את ההרפתקה לא יכול לצאת ממנה' }, { status: 400 });
      if (inv.started_at) return Response.json({ error: 'ההרפתקה כבר התחילה' }, { status: 409 });
      await leaveInvite(id, user);
    } else {
      // join
      if (inv.started_at && !member) return Response.json({ error: 'נראה שההרפתקה כבר התחילה', started: true }, { status: 409 });
      if (!isAvatar(body.avatar)) return Response.json({ error: 'בחרו דמות' }, { status: 400 });
      await joinInvite(id, user, body.avatar, members);
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error('invite post', e.message);
    return Response.json({ error: e.status === 409 ? e.message : 'משהו השתבש' }, { status: e.status || 500 });
  }
}
