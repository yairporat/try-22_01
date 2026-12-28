// הדרך בכבישים בין נקודות, לציור על המפה. POST { points: [[lat, lng], ...] } → { line: [[lat, lng], ...] | null }. לא נשמר כלום
import { routeLine } from '../../../lib/routeLine';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { points } = await request.json();
    const pts = (Array.isArray(points) ? points : []).map((p) => ({ lat: Number(p?.[0]), lng: Number(p?.[1]) }));
    // ישראל והסביבה בלבד
    if (pts.length < 2 || pts.length > 14 || pts.some((p) => !(p.lat > 29 && p.lat < 34 && p.lng > 34 && p.lng < 36.2))) return Response.json({ line: null }, { status: 400 });
    return Response.json({ line: await routeLine(null, pts) });
  } catch {
    return Response.json({ line: null }, { status: 400 });
  }
}
