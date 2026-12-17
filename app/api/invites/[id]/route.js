// הרפתקה קבוצתית אחת.
// GET – ההרפתקה, מי הזמין, המשתתפים (שם, דמות, לאילו תחנות הגיעו, איפה הם עכשיו, מי סיים), האם התחילה.
// POST { action }:
//   'join' { avatar } – בקשה להצטרף עם דמות (רק לפני שההרפתקה התחילה) – מחכה לאישור של מי שיצר. גם להחלפת דמות
//   'approve' / 'decline' { key } – מי שיצר את ההרפתקה מאשר / דוחה בקשה
//   'end' – מי שיצר את ההרפתקה סיים אותה: אי אפשר יותר להצטרף או להמשיך
//   'leave' – יוצאים (רק לפני שהתחילה)
//   'start' – מי שהזמין יצא לדרך: מעכשיו אי אפשר להצטרף
//   'progress' { reached, atStop, finished } – ההתקדמות שלי בהרפתקה
import { cookieUser, decideMember, endInvite, getInvite, joinInvite, leaveInvite, memberKey, saveLocation, saveProgress, startInvite } from '../../../../lib/invites';
import { cleanAvatar } from '../../../../lib/invites';

export const dynamic = 'force-dynamic';

const publicMember = (m) => ({
  key: memberKey(m.email),
  status: m.status || 'approved',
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
    const isOwner = !!user && user.email === inv.owner_email;
    const active = members.filter((m) => m.status === 'approved');
    const all = active.map(publicMember); // בלי אימיילים
    return Response.json({
      id,
      owner: inv.owner_name || '',
      date: inv.trip_date || '',
      adventure: inv.adventure,
      started: !!inv.started_at,
      ended: !!inv.ended_at,
      members: all,
      // איפה כולם עכשיו – רק למשתתפים בהרפתקה, ורק מי שבחר לשתף (מיקום מהשעה האחרונה)
      locations:
        (me && me.status === 'approved') || isOwner
          ? active
              .filter((m) => m.loc_at && Date.now() - new Date(m.loc_at).getTime() < 60 * 60 * 1000 && Number.isFinite(m.loc_lat))
              .map((m) => ({ name: m.name || '', avatar: m.avatar || '', lat: m.loc_lat, lng: m.loc_lng, at: m.loc_at, me: m.email === user?.email }))
          : [],
      // בקשות שמחכות לאישור – רק מי שיצר את ההרפתקה רואה אותן
      pending: isOwner ? members.filter((m) => m.status === 'pending').map(publicMember) : [],
      myAvatar: me?.avatar || null,
      myName: me?.name || user?.name || '',
      myStatus: me ? me.status : null,
      isOwner,
      joined: !!me && me.status === 'approved',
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
    const mine = members.find((m) => m.email === user.email);
    const member = !!mine && mine.status === 'approved';

    if (body.action === 'approve' || body.action === 'decline') {
      if (!isOwner) return Response.json({ error: 'רק מי שיצר את ההרפתקה מאשר משתתפים' }, { status: 403 });
      if (inv.ended_at) return Response.json({ error: 'ההרפתקה כבר הסתיימה' }, { status: 409 });
      await decideMember(id, String(body.key || ''), body.action === 'approve', members);
    } else if (body.action === 'end') {
      if (!isOwner) return Response.json({ error: 'רק מי שיצר את ההרפתקה מסיים אותה' }, { status: 403 });
      await endInvite(id);
    } else if (body.action === 'start') {
      if (!isOwner) return Response.json({ error: 'רק מי שיצר את ההרפתקה מתחיל אותה' }, { status: 403 });
      await startInvite(id);
    } else if (body.action === 'progress') {
      if (!member && !isOwner) return Response.json({ error: 'לא הצטרפת להרפתקה הזו' }, { status: 403 });
      if (inv.ended_at) return Response.json({ error: 'ההרפתקה הסתיימה', ended: true }, { status: 409 });
      // הזמנה ישנה: מי שיצר אותה עוד לא רשום כמשתתף – מוסיפים אותו (עם התמונה שלו, אם נשלחה)
      if (!mine) await joinInvite(id, user, cleanAvatar(body.avatar), members, { approved: true });
      await saveProgress(id, user, body);
    } else if (body.action === 'loc') {
      // שיתוף המיקום שלי עם הקבוצה (או הפסקת השיתוף: loc: null)
      if (!member && !isOwner) return Response.json({ error: 'לא הצטרפת להרפתקה הזו' }, { status: 403 });
      if (inv.ended_at && body.loc) return Response.json({ error: 'ההרפתקה הסתיימה', ended: true }, { status: 409 });
      await saveLocation(id, user, body.loc || null);
    } else if (body.action === 'leave') {
      if (isOwner) return Response.json({ error: 'מי שיצר את ההרפתקה לא יכול לצאת ממנה' }, { status: 400 });
      if (inv.started_at) return Response.json({ error: 'ההרפתקה כבר התחילה' }, { status: 409 });
      await leaveInvite(id, user);
    } else {
      // join
      if (inv.ended_at && !member) return Response.json({ error: 'ההרפתקה כבר הסתיימה', ended: true }, { status: 409 });
      if (inv.started_at && !member) return Response.json({ error: 'נראה שההרפתקה כבר התחילה', started: true }, { status: 409 });
      await joinInvite(id, user, cleanAvatar(body.avatar), members, { approved: isOwner });
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error('invite post', e.message);
    return Response.json({ error: e.status === 409 ? e.message : 'משהו השתבש' }, { status: e.status || 500 });
  }
}
