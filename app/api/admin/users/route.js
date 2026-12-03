// למנהל: כל המשתמשים והפרטים שלהם, וחסימה / שחרור של משתמש.
import { requireAdmin } from '../../../../lib/admin';
import { listUsers, setBlocked } from '../../../../lib/accounts';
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

// { email, blocked }
export async function POST(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const b = await request.json();
    await setBlocked(String(b.email || '').toLowerCase(), !!b.blocked);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: /blocked/.test(e.message) ? 'צריך להריץ קודם את פקודת ה-SQL החדשה (010) ב-Supabase' : safeError(e) }, { status: 500 });
  }
}
