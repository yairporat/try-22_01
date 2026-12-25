// ההרפתקה על מסך הנעילה. GET – המפתח להרשמה להתראות.
// POST { sub, notice } – נשלח ברגע שהטלפון ננעל; השרת מחזיר התראה לאותו טלפון, גם כשהאתר כבר קפוא. לא נשמר כלום.
import { cookieUser } from '../../../lib/session';
import { pushEndpoint, pushPublicKey, sendPush } from '../../../lib/webPush';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return Response.json({ key: cookieUser(request) ? pushPublicKey() : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request) {
  if (!cookieUser(request)) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  try {
    const { sub, notice } = await request.json();
    if (!pushEndpoint(sub?.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth || !notice?.title) return Response.json({ error: 'bad request' }, { status: 400 });
    await new Promise((r) => setTimeout(r, 1500)); // שהמסך יספיק להינעל, אחרת ההתראה קופצת על מסך פתוח
    const image = String(notice.image || '');
    const status = await sendPush(
      sub,
      { title: String(notice.title).slice(0, 120), body: String(notice.body || '').slice(0, 400), image: image.startsWith('https://') && image.length < 600 ? image : undefined },
      new URL(request.url).origin
    );
    return Response.json({ ok: status < 300, status });
  } catch (e) {
    console.error('lock-notice', e?.message);
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}
