// למנהל: הרפתקאות אישיות למשתמש אחד.
// GET                    – כל מה שנשלח לכולם, עם המצב (ראה / פתח / יצא / השלים)
// GET ?to=id1,id2        – למי אפשר לשלוח הרפתקה עם התחנות האלה
// GET ?email=            – המקומות, ההרפתקאות המוכנות, איפה המשתמש היה, מה כבר נשלח, והצעה שמתאימה לו
// GET ?email=&suggest=1&avoid=a,b|c,d – רק הצעה אחרת
// POST { email, title, stops, note } – שליחה. עם emails: [...] במקום email – לכמה אנשים.
//  DELETE ?email=&id= – ביטול
import { requireAdmin } from '../../../../lib/admin';
import { getAccount } from '../../../../lib/accounts';
import { loadCurated, loadPlaces } from '../../../../lib/places';
import { allSent, cancelPersonal, personalOf, recipientsFor, sendPersonal, sendToMany, sentWithStatus, suggestFor, visitedOf } from '../../../../lib/personalServer';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';
const mail = (v) => String(v || '').trim().toLowerCase();

export async function GET(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const q = request.nextUrl.searchParams;
  try {
    if (q.get('to')) return Response.json({ users: await recipientsFor(q.get('to').split(',').slice(0, 6)) });
    if (!q.get('email')) return Response.json({ all: await allSent(await loadPlaces()) });
    const [account, places] = await Promise.all([getAccount(mail(q.get('email'))), loadPlaces()]);
    if (!account) return Response.json({ error: 'המשתמש לא נמצא' }, { status: 404 });
    const avoid = (q.get('avoid') || '').split('|').filter(Boolean).slice(-30);
    const suggestion = await suggestFor(account, places, avoid).catch((e) => {
      console.error('personal suggest:', e.message);
      return null;
    });
    if (q.get('suggest')) return Response.json({ suggestion });
    const curated = (await loadCurated()).filter((c) => c.stops?.length).map((c) => ({ id: c.id, name: c.name, stops: c.stops.filter((id) => places.some((p) => p.id === id)) }));
    return Response.json({
      places: places.map((p) => ({ id: p.id, name: p.name, region: p.region, type: p.type })),
      curated,
      visited: visitedOf(account),
      sent: await sentWithStatus(account.email, personalOf(account)),
      suggestion,
    });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}

export async function POST(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const b = await request.json();
    if (Array.isArray(b.emails)) return Response.json(await sendToMany(b.emails.map(mail), b, await loadPlaces()));
    return Response.json({ sent: await sentWithStatus(mail(b.email), await sendPersonal(mail(b.email), b, await loadPlaces())) });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 400 });
  }
}

export async function DELETE(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const q = request.nextUrl.searchParams;
  try {
    return Response.json({ sent: await sentWithStatus(mail(q.get('email')), await cancelPersonal(mail(q.get('email')), q.get('id'))) });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 400 });
  }
}
