// מתנות מטבעות מהמנהל שמחכות למשתמש המחובר. GET – הרשימה. POST { ids } – "קיבלתי" (נמחקות מהשרת)
import { ackGifts, getAccount } from '../../../lib/accounts';

export const dynamic = 'force-dynamic';

function cookieEmail(request) {
  try {
    return JSON.parse(Buffer.from(request.cookies.get('thv_user')?.value || '', 'base64url').toString('utf8'))?.email || null;
  } catch {
    return null;
  }
}

export async function GET(request) {
  const email = cookieEmail(request);
  if (!email) return Response.json({ gifts: [] });
  try {
    const a = await getAccount(email);
    return Response.json({ gifts: a?.blocked ? [] : a?.profile?.coinGifts || [] });
  } catch {
    return Response.json({ gifts: [] });
  }
}

export async function POST(request) {
  const email = cookieEmail(request);
  if (!email) return Response.json({ error: 'לא מחוברים' }, { status: 401 });
  try {
    const { ids } = await request.json();
    await ackGifts(email, (Array.isArray(ids) ? ids : []).map(String).slice(0, 50));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: 'משהו השתבש' }, { status: 500 });
  }
}
