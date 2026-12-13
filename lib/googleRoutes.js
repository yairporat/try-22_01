// מסלולי נסיעה אמיתיים עם פקקים (Google Routes API) – צד השרת בלבד.
// צריך משתנה סביבה GOOGLE_MAPS_API_KEY (ב-Vercel), עם "Routes API" מופעל בפרויקט ב-Google Cloud.
// בלי מפתח (או כשגוגל לא עונה) – הפונקציות מחזירות null, והאפליקציה ממשיכה עם ההערכה הרגילה.

const KEY = () => (process.env.GOOGLE_MAPS_API_KEY || '').trim();
export const hasGoogleRoutes = () => !!KEY();

const cache = new Map(); // תשובות אחרונות (חצי שעה) – כדי לא לשאול את גוגל שוב על אותה נסיעה
const TTL = 30 * 60 * 1000;
function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = fn().catch(() => null);
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return value;
}

const wp = (p) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
const sec = (d) => Number(String(d || '0s').replace('s', '')) || 0;
// זמן יציאה לגוגל: לא בעבר
const when = (departAt) => new Date(Math.max(Date.now() + 60000, departAt ? Date.parse(departAt) : 0)).toISOString();
const rk = (p) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
const hourKey = (departAt) => Math.floor((departAt ? Date.parse(departAt) : Date.now()) / 3600000);

// פענוח קו המסלול של גוגל (encoded polyline) לרשימת נקודות
export function decodePolyline(str) {
  const pts = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d;
      else lng += d;
    }
    pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return pts;
}

// הדרך הכי מהירה מ-A ל-B בשעת היציאה (כולל פקקים צפויים), מבין כמה חלופות.
// מחזיר { minutes, km, points } או null
export function fastestRoute(a, b, departAt) {
  if (!hasGoogleRoutes()) return Promise.resolve(null);
  return cached(`r|${rk(a)}|${rk(b)}|${hourKey(departAt)}`, async () => {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY(), 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline' },
      body: JSON.stringify({
        origin: wp(a),
        destination: wp(b),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
        departureTime: when(departAt),
        computeAlternativeRoutes: true,
        languageCode: 'he',
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw new Error(`routes ${res.status}`);
    const routes = (await res.json()).routes || [];
    if (!routes.length) return null;
    const best = routes.reduce((x, y) => (sec(y.duration) < sec(x.duration) ? y : x));
    return { minutes: Math.round(sec(best.duration) / 60), km: Math.round((best.distanceMeters || 0) / 100) / 10, points: decodePolyline(best.polyline?.encodedPolyline || '') };
  });
}

// זמני נסיעה (עם פקקים) מכל מוצא לכל יעד – טבלה אחת. מחזיר פונקציה t(i, j) בדקות, או null
export function driveMatrix(origins, destinations, departAt) {
  if (!hasGoogleRoutes() || !origins.length || !destinations.length) return Promise.resolve(null);
  const key = `m|${origins.map(rk).join(';')}|${destinations.map(rk).join(';')}|${hourKey(departAt)}`;
  return cached(key, async () => {
    const res = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY(), 'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,condition' },
      body: JSON.stringify({
        origins: origins.map((p) => ({ waypoint: wp(p) })),
        destinations: destinations.map((p) => ({ waypoint: wp(p) })),
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
        departureTime: when(departAt),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`matrix ${res.status}`);
    const rows = await res.json();
    const t = {};
    for (const r of Array.isArray(rows) ? rows : []) if (r.condition === 'ROUTE_EXISTS') t[`${r.originIndex}|${r.destinationIndex}`] = Math.round(sec(r.duration) / 60);
    return (i, j) => t[`${i}|${j}`] ?? null;
  });
}
