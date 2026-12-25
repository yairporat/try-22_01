// ההרפתקה על מסך הנעילה. GET – המפתח להרשמה להתראות.
// POST { sub, notice } – נשלח ברגע שהטלפון ננעל; השרת מחזיר התראה לאותו טלפון, גם כשהאתר כבר קפוא. לא נשמר כלום.
import { after } from 'next/server';
import { cookieUser } from '../../../lib/session';
import { pushEndpoint, pushPublicKey, sendPush } from '../../../lib/webPush';

export const dynamic = 'force-dynamic';

// הטלפון עלול לשלוח את אותה בקשה פעמיים (או משני חלונות פתוחים): לכל טלפון – התראה אחת בכל 4 שניות
const recent = new Map();
function again(...marks) {
  const now = Date.now();
  for (const [k, at] of recent) if (now - at > 60000) recent.delete(k);
  const [id, phone] = marks;
  if ((id && recent.has(id)) || now - (recent.get(phone) || 0) < 4000) return true;
  if (id) recent.set(id, now);
  recent.set(phone, now);
  return false;
}

export async function GET(request) {
  return Response.json({ key: cookieUser(request) ? pushPublicKey() : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  if (!cookieUser(request)) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  try {
    const { id, sub, notice } = await request.json();
    if (!pushEndpoint(sub?.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth || !notice?.title) return Response.json({ error: 'bad request' }, { status: 400 });
    if (again(String(id || '').slice(0, 60), sub.endpoint)) return Response.json({ ok: true, repeat: true });
    const image = String(notice.image || '');
    const message = { title: String(notice.title).slice(0, 120), body: String(notice.body || '').slice(0, 400), image: image.startsWith('https://') && image.length < 600 ? image : undefined };
    const site = new URL(request.url).origin;
    // עונים מיד, כדי שהטלפון לא ישלח שוב, והשליחה עצמה אחרי שהמסך הספיק להינעל
    after(async () => {
      await new Promise((r) => setTimeout(r, 1500));
      await sendPush(sub, message, site).catch((e) => console.error('lock-notice', e?.message));
    });
    return Response.json({ ok: true });
  } catch (e) {
    console.error('lock-notice', e?.message);
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}
