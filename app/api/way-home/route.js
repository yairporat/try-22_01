// "עוד עצירה בדרך הביתה": אחרי סיום הרפתקה – מקומות קצרים על הדרך מהמקום שבו נמצאים הביתה.
// ?lat&lng (איפה אני עכשיו) &olat&olng (הבית / נקודת היציאה) &skip=a,b (מקומות שכבר ביקרו בהם)
// מחזיר עד 2 הצעות, כל אחת עם בכמה דקות היא מאריכה את הדרך הביתה (כולל הביקור).

import { loadPlaces } from '../../../lib/places';
import { findWayStops } from '../../../lib/waystops';
import { estimateDrive } from '../../../lib/travel';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const q = request.nextUrl.searchParams;
  const here = { lat: Number(q.get('lat')), lng: Number(q.get('lng')) };
  const home = { lat: Number(q.get('olat')), lng: Number(q.get('olng')) };
  if (![here.lat, here.lng, home.lat, home.lng].every(Number.isFinite)) return Response.json({ stops: [] });
  // כבר כמעט בבית – אין טעם
  if (estimateDrive(here, home).minutes < 15) return Response.json({ stops: [], nearHome: true });
  try {
    const places = await loadPlaces();
    const skip = (q.get('skip') || '').split(',').filter(Boolean).slice(0, 50);
    // המסלול: מהמקום שבו אני → הביתה (בלי הדרך חזרה למקום)
    const found = await findWayStops(places, { origin: here, stops: [home], skip, max: 2, oneWay: true });
    return Response.json({
      stops: found.map((w) => ({ id: w.id, name: w.name, type: w.type, region: w.region, image: w.image, lat: w.lat, lng: w.lng, visitMinutes: w.visitMinutes, extraMinutes: w.extraMinutes })),
    });
  } catch (e) {
    console.error('way-home:', e.message);
    return Response.json({ stops: [] });
  }
}
