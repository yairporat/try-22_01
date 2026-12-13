// יצירת הזמנה להרפתקה. POST { adventure, date } → { id }. רק למשתמש מחובר (מי שמזמין)
import { cookieUser, createInvite } from '../../../lib/invites';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const user = cookieUser(request);
  if (!user) return Response.json({ error: 'צריך להתחבר כדי להזמין' }, { status: 401 });
  try {
    const { adventure, date, avatar } = await request.json();
    if (!adventure?.stops?.length) return Response.json({ error: 'אין הרפתקה לשתף' }, { status: 400 });
    const id = await createInvite(user, adventure, /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : '', avatar);
    return Response.json({ id });
  } catch (e) {
    console.error('invite create', e.message);
    return Response.json({ error: 'לא הצלחתי ליצור הזמנה. אולי עוד לא הורץ העדכון 013 ב-Supabase?' }, { status: 500 });
  }
}
