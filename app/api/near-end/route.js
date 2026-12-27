// טיול בכיוון אחד – לפני שמסיימים: המלצה על עוד מקום באזור של נקודת הסיום.
// ?lat&lng (נקודת הסיום) &skip=a,b (התחנות של ההרפתקה) – עד 2 מקומות, עד ~20 דקות נסיעה מנקודת הסיום
import { loadPlaces } from '../../../lib/places';
import { estimateDrive, hasCoords } from '../../../lib/travel';
import { getLearning } from '../../../lib/learning';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const q = request.nextUrl.searchParams;
  const end = { lat: Number(q.get('lat')), lng: Number(q.get('lng')) };
  if (!hasCoords(end)) return Response.json({ stops: [] });
  try {
    const places = await loadPlaces();
    const skip = new Set((q.get('skip') || '').split(',').filter(Boolean));
    const learn = await getLearning(places).catch(() => null);
    const found = places
      .filter((p) => hasCoords(p) && !skip.has(p.id) && (p.visitMinutes || 60) <= 120)
      .map((p) => ({ p, drive: estimateDrive(end, p).minutes }))
      .filter((x) => x.drive <= 20)
      .map((x) => ({ ...x, score: -x.drive / 5 + (x.p.recommended ? 1 : 0) + (learn?.places?.[x.p.id]?.bonus || 0) * 1.5 - (x.p.difficulty === 'מאתגר' ? 1 : 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);
    return Response.json({
      stops: found.map(({ p, drive }) => ({ id: p.id, name: p.name, type: p.type, region: p.region, image: p.image || '', lat: p.lat, lng: p.lng, spotLat: p.spotLat, spotLng: p.spotLng, visitMinutes: p.visitMinutes, driveMinutes: drive, difficulty: p.difficulty, description: (p.description || '').slice(0, 220) })),
    });
  } catch (e) {
    console.error('near-end:', e.message);
    return Response.json({ stops: [] });
  }
}
