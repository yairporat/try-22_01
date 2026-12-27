// הצעת מקום חדש. GET – ההצעות שלי והמצב שלהן. POST – הצעה חדשה. DELETE ?id= – ביטול הצעה שעוד לא נבדקה
import { getAccount } from '../../../lib/accounts';
import { safeError } from '../../../lib/db';
import { cookieUser } from '../../../lib/session';
import { addSuggestion, dropSuggestion, forSuggester, suggestionsOf } from '../../../lib/suggestServer';

export const dynamic = 'force-dynamic';
const out = () => Response.json({ error: 'צריך להתחבר מחדש כדי להציע מקום', login: true }, { status: 401 });

export async function GET(request) {
  const u = cookieUser(request);
  if (!u) return Response.json({ list: [] });
  try {
    return Response.json({ list: forSuggester(suggestionsOf(await getAccount(u.email))) });
  } catch {
    return Response.json({ list: [] });
  }
}

export async function POST(request) {
  const u = cookieUser(request);
  if (!u) return out();
  try {
    return Response.json({ list: forSuggester(await addSuggestion(u.email, (await request.json()) || {})) });
  } catch (e) {
    return Response.json({ error: /[א-ת]/.test(e.message) ? safeError(e) : 'השליחה לא הצליחה. נסו שוב.' }, { status: 400 });
  }
}

export async function DELETE(request) {
  const u = cookieUser(request);
  if (!u) return out();
  try {
    return Response.json({ list: forSuggester(await dropSuggestion(u.email, request.nextUrl.searchParams.get('id'))) });
  } catch {
    return Response.json({ error: 'הביטול לא הצליח. נסו שוב.' }, { status: 500 });
  }
}
