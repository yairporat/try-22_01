// למנהל: כל המשתמשים והפרטים שלהם, וחסימה / שחרור של משתמש.
import { requireAdmin } from '../../../../lib/admin';
import { addCoins, listUsers, setBlocked } from '../../../../lib/accounts';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    return Response.json({ users: await listUsers() });
  } catch (e) {
    return Response.json({ users: [], error: safeError(e) }, { status: 500 });
  }
}

// { email, blocked }  או  { email, addCoins: 50, reason }
export async function POST(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const b = await request.json();
    if (b.addCoins !== undefined) {
      const coins = await addCoins(String(b.email || '').toLowerCase(), b.addCoins, b.reason);
      return Response.json({ ok: true, coins });
    }
    await setBlocked(String(b.email || '').toLowerCase(), !!b.blocked);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: /blocked/.test(e.message) ? 'צריך להריץ קודם את פקודת ה-SQL החדשה (010) ב-Supabase' : safeError(e) }, { status: 500 });
  }
}
