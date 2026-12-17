// הזמנות להרפתקה (צד השרת): יצירה, הצטרפות, ומי הצטרף. טבלאות: adventure_invites, invite_members (migration 013)
import crypto from 'crypto';
import { sb } from './db.js';
import { isPhoto } from './avatars.js';

// הסימון של משתתף = תמונת הפרופיל שלו (קטנה). בלי תמונה – ריק, ומציגים את האות הראשונה של השם
export const cleanAvatar = (a) => (isPhoto(a) ? a : '');

const enc = encodeURIComponent;

export function cookieUser(request) {
  try {
    const u = JSON.parse(Buffer.from(request.cookies.get('thv_user')?.value || '', 'base64url').toString('utf8'));
    return u?.email ? { email: String(u.email).toLowerCase(), name: u.name || '' } : null;
  } catch {
    return null;
  }
}

// צילום מצב קטן של ההרפתקה – מה שהמוזמנים צריכים לראות (בלי כל הנתונים הפנימיים)
export function snapshot(a = {}) {
  const stops = (a.stops || []).slice(0, 8).map((s) => ({
    id: String(s.id || ''),
    name: String(s.name || '').slice(0, 80),
    type: String(s.type || '').slice(0, 30),
    region: String(s.region || '').slice(0, 40),
    difficulty: String(s.difficulty || '').slice(0, 20),
    visitMinutes: Number(s.visitMinutes) || 0,
    image: typeof s.image === 'string' && s.image.startsWith('http') ? s.image.slice(0, 400) : '',
  }));
  return {
    title: String(a.title || 'הרפתקה').slice(0, 120),
    region: String(a.region || '').slice(0, 40),
    style: String(a.style || '').slice(0, 30),
    totalMinutes: Number(a.plan?.totalMinutes || a.totalMinutes) || 0,
    departAt: typeof a.plan?.departAt === 'string' ? a.plan.departAt : '',
    origin: a.origin?.label ? String(a.origin.label).slice(0, 80) : '',
    stops,
    link: typeof a.link === 'string' && a.link.startsWith('/adventure') ? a.link.slice(0, 1500) : '',
  };
}

export async function createInvite(owner, adventure, tripDate, avatar = '') {
  const id = crypto.randomBytes(6).toString('base64url');
  const snap = snapshot(adventure);
  await sb('POST', 'adventure_invites', {
    body: { id, owner_email: owner.email, owner_name: owner.name || '', title: snap.title, trip_date: tripDate || '', adventure: snap },
    prefer: 'return=minimal',
  });
  // גם מי שהזמין הוא משתתף (עם דמות), כדי שיופיע ליד התחנות ושיקבל את הבונוס
  await sb('POST', 'invite_members', {
    body: { invite_id: id, email: owner.email, name: owner.name || '', seen: true, is_owner: true, avatar: cleanAvatar(avatar) },
    prefer: 'return=minimal,resolution=ignore-duplicates',
  }).catch(() => {});
  return id;
}

export async function getInvite(id) {
  const rows = await sb('GET', 'adventure_invites', { query: `?id=eq.${enc(id)}&select=*` });
  const inv = rows?.[0];
  if (!inv) return null;
  // בלי העדכון 014 ב-Supabase אין עדיין עמודות של דמויות והתקדמות – אז לפחות השמות
  const members =
    (await sb('GET', 'invite_members', {
      query: `?invite_id=eq.${enc(id)}&select=name,email,joined_at,avatar,reached,at_stop,finished_at,is_owner,status,loc_lat,loc_lng,loc_at&order=joined_at.asc`,
    })
      // בלי העדכון 016 – בלי מיקום
      .catch(() => sb('GET', 'invite_members', { query: `?invite_id=eq.${enc(id)}&select=name,email,joined_at,avatar,reached,at_stop,finished_at,is_owner,status&order=joined_at.asc` }))
      .catch(() =>
        sb('GET', 'invite_members', { query: `?invite_id=eq.${enc(id)}&select=name,email,joined_at,avatar,reached,at_stop,finished_at,is_owner&order=joined_at.asc` }),
      )
      .catch(() => sb('GET', 'invite_members', { query: `?invite_id=eq.${enc(id)}&select=name,email,joined_at&order=joined_at.asc` }))) || [];
  members.forEach((m) => (m.status = m.status || 'approved'));
  return { inv, members };
}

// מזהה קצר למשתתף (בלי לחשוף את האימייל) – כדי שמי שיצר את ההרפתקה יאשר או ידחה אותו
export const memberKey = (email) => crypto.createHash('sha256').update(String(email)).digest('hex').slice(0, 12);

// בקשה להצטרף עם דמות (שעוד לא נבחרה) – מחכה לאישור של מי שיצר את ההרפתקה.
// משתתף קיים יכול להחליף דמות. מי שנדחה – מבקש שוב
export async function joinInvite(id, user, avatar, members, { approved = false } = {}) {
  const mine = members.find((m) => m.email === user.email);
  if (mine) {
    const body = { avatar };
    if (mine.status === 'declined') Object.assign(body, { status: 'pending', seen: false });
    await sb('PATCH', 'invite_members', { query: `?invite_id=eq.${enc(id)}&email=eq.${enc(user.email)}`, body, prefer: 'return=minimal' });
    return;
  }
  const row = { invite_id: id, email: user.email, name: user.name || '', seen: approved, avatar, status: approved ? 'approved' : 'pending' };
  await sb('POST', 'invite_members', { body: row, prefer: 'return=minimal,resolution=ignore-duplicates' }).catch(async (e) => {
    // בלי העדכון 015 אין עמודת status – מצטרפים בלי אישור (כמו קודם)
    if (!/status/.test(e.message)) throw e;
    delete row.status;
    await sb('POST', 'invite_members', { body: row, prefer: 'return=minimal,resolution=ignore-duplicates' });
  });
}

// מי שיצר את ההרפתקה מאשר או דוחה בקשה להצטרף
export async function decideMember(id, key, approve, members) {
  const m = members.find((x) => memberKey(x.email) === key);
  if (!m) return false;
  await sb('PATCH', 'invite_members', { query: `?invite_id=eq.${enc(id)}&email=eq.${enc(m.email)}`, body: { status: approve ? 'approved' : 'declined', seen: true }, prefer: 'return=minimal' });
  return true;
}

// ההרפתקה הסתיימה (מי שיצר אותה סיים) – אי אפשר יותר להצטרף או להמשיך בה
export async function endInvite(id) {
  await sb('PATCH', 'adventure_invites', { query: `?id=eq.${enc(id)}&ended_at=is.null`, body: { ended_at: new Date().toISOString() }, prefer: 'return=minimal' });
}

// ההרפתקה התחילה (מי שהזמין יצא לדרך) – מעכשיו אי אפשר להצטרף
export async function startInvite(id) {
  await sb('PATCH', 'adventure_invites', { query: `?id=eq.${enc(id)}&started_at=is.null`, body: { started_at: new Date().toISOString() }, prefer: 'return=minimal' });
}

// ההתקדמות של משתתף: לאילו תחנות הגיע, באיזו תחנה הוא עכשיו, והאם סיים
export async function saveProgress(id, user, { reached, atStop, finished }) {
  const body = { updated_at: new Date().toISOString() };
  if (Array.isArray(reached)) body.reached = reached.map(String).slice(0, 20);
  if (Number.isInteger(atStop)) body.at_stop = atStop;
  if (finished) body.finished_at = new Date().toISOString();
  await sb('PATCH', 'invite_members', { query: `?invite_id=eq.${enc(id)}&email=eq.${enc(user.email)}`, body, prefer: 'return=minimal' });
}

// המיקום שלי בזמן ההרפתקה (רק כשבחרתי לשתף). null – מפסיקים לשתף ומוחקים את המיקום
export async function saveLocation(id, user, loc) {
  const ok = loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng) && Math.abs(loc.lat) <= 90 && Math.abs(loc.lng) <= 180;
  const body = ok ? { loc_lat: Math.round(loc.lat * 1e5) / 1e5, loc_lng: Math.round(loc.lng * 1e5) / 1e5, loc_at: new Date().toISOString() } : { loc_lat: null, loc_lng: null, loc_at: null };
  await sb('PATCH', 'invite_members', { query: `?invite_id=eq.${enc(id)}&email=eq.${enc(user.email)}`, body, prefer: 'return=minimal' });
}

export async function leaveInvite(id, user) {
  await sb('DELETE', 'invite_members', { query: `?invite_id=eq.${enc(id)}&email=eq.${enc(user.email)}`, prefer: 'return=minimal' });
}

// מצטרפים חדשים שמי שהזמין עוד לא ראה (להתראה בצד המסך)
export async function unseenJoins(owner) {
  const invites = (await sb('GET', 'adventure_invites', { query: `?owner_email=eq.${enc(owner.email)}&select=id,title,trip_date&order=created_at.desc&limit=30` })) || [];
  if (!invites.length) return [];
  const ids = invites.map((i) => `"${i.id}"`).join(',');
  const q = `?invite_id=in.(${enc(ids)})&seen=eq.false&order=joined_at.desc&select=invite_id,name,email,joined_at`;
  const joins = (await sb('GET', 'invite_members', { query: `${q},avatar,status` }).catch(() => sb('GET', 'invite_members', { query: q }))) || [];
  return joins
    .filter((j) => j.email !== owner.email)
    .map((j) => ({ ...j, status: j.status || 'approved', key: memberKey(j.email), title: invites.find((i) => i.id === j.invite_id)?.title || '' }));
}

export async function markSeen(owner, inviteIds) {
  for (const id of inviteIds.slice(0, 30)) {
    const own = await sb('GET', 'adventure_invites', { query: `?id=eq.${enc(id)}&owner_email=eq.${enc(owner.email)}&select=id` });
    if (own?.length)
      await sb('PATCH', 'invite_members', { query: `?invite_id=eq.${enc(id)}&status=neq.pending`, body: { seen: true }, prefer: 'return=minimal' }).catch(() =>
        sb('PATCH', 'invite_members', { query: `?invite_id=eq.${enc(id)}`, body: { seen: true }, prefer: 'return=minimal' }),
      );
  }
}
