// מתנות מטבעות מהמנהל שמחכות למשתמש המחובר. GET – הרשימה. POST { ids } – "קיבלתי" (נמחקות מהשרת)
import { ackGifts, getAccount } from '../../../lib/accounts';
import { cookieUser } from '../../../lib/session';
import { payRewards } from '../../../lib/suggestServer';

export const dynamic = 'force-dynamic';

const cookieEmail = (request) => cookieUser(request)?.email || null;

export async function GET(request) {
  const email = cookieEmail(request);
  if (!email) return Response.json({ gifts: [] });
  try {
    const a = await getAccount(email);
    if (!a || a.blocked) return Response.json({ gifts: [] });
    const paid = await payRewards(a).catch(() => null); // מקום שהציעו, אושר מוסתר, ועכשיו פתוח לכולם
    return Response.json({ gifts: (paid || a.profile)?.coinGifts || [] });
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
