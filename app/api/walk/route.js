// שביל ההליכה של מקום: מהחניה (lat/lng) אל המקום עצמו (spotLat/spotLng).
// 1. שביל שהמנהל העלה (GPX) – כמו שהוא.
// 2. אחרת – מחושב לבד לפי שבילים ודרכי עפר מסומנים: OpenRouteService "foot-hiking" (אם יש ORS_API_KEY),
//    ואם אין – שרת המסלולים החינמי של OpenStreetMap (הליכה).
// ?id=<מקום> → { points: [[lat,lng]...], km, minutes, source } או { points: [] } כשאין שביל
import { loadPlaces } from '../../../lib/places';

export const dynamic = 'force-dynamic';
const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
const kmBetween = (a, b) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
const lengthKm = (pts) => pts.slice(1).reduce((n, p, i) => n + kmBetween(pts[i], p), 0);
// בערך 3.5 קמ"ש בשביל (קצת לאט מהליכה בעיר)
const walkMinutes = (km) => Math.max(1, Math.round((km / 3.5) * 60));

async function hiking(from, to) {
  const key = process.env.ORS_API_KEY;
  if (key) {
    try {
      const res = await fetch('https://api.openrouteservice.org/v2/directions/foot-hiking/geojson', {
        method: 'POST',
        headers: { Authorization: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ coordinates: [[from.lng, from.lat], [to.lng, to.lat]] }),
        signal: AbortSignal.timeout(8000),
        next: { revalidate: 60 * 60 * 24 * 7 },
      });
      if (res.ok) {
        const f = (await res.json()).features?.[0];
        const pts = (f?.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
        if (pts.length > 1) return { points: pts, source: 'ors' };
      }
    } catch {}
  }
  try {
    const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), next: { revalidate: 60 * 60 * 24 * 7 } });
    if (res.ok) {
      const pts = ((await res.json()).routes?.[0]?.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
      if (pts.length > 1) return { points: pts, source: 'osm' };
    }
  } catch {}
  return null;
}

export async function GET(request) {
  const id = request.nextUrl.searchParams.get('id');
  const places = await loadPlaces().catch(() => []);
  const p = places.find((x) => x.id === id);
  if (!p) return Response.json({ points: [] }, { status: 404 });
  // שביל שהמנהל העלה
  if (Array.isArray(p.walkPath) && p.walkPath.length > 1) {
    const pts = p.walkPath.filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]));
    const km = lengthKm(pts);
    return Response.json({ points: pts, km: Math.round(km * 100) / 100, minutes: walkMinutes(km), source: 'admin' });
  }
  const from = ok(p) ? { lat: p.lat, lng: p.lng } : null;
  const to = Number.isFinite(p.spotLat) ? { lat: p.spotLat, lng: p.spotLng } : null;
  // צריך גם חניה וגם נקודה, ושיהיה ביניהן יותר מ-80 מטר
  if (!from || !to || kmBetween([from.lat, from.lng], [to.lat, to.lng]) < 0.08) return Response.json({ points: [] });
  const r = await hiking(from, to);
  if (!r) return Response.json({ points: [], failed: true });
  // השביל המחושב מתחיל ונגמר בדרך הקרובה – מחברים בקו ישר לחניה ולנקודה עצמן
  const pts = [[from.lat, from.lng], ...r.points, [to.lat, to.lng]];
  const km = lengthKm(pts);
  return Response.json({ points: pts, km: Math.round(km * 100) / 100, minutes: walkMinutes(km), source: r.source });
}
