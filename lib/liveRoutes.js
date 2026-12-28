// מסלולי נסיעה אמיתיים עם פקקים – צד השרת בלבד. TomTom (חינם: 2,500 בקשות ביום, בלי כרטיס אשראי).
// צריך משתנה סביבה TOMTOM_API_KEY ב-Vercel. בלי מפתח, או כשהמכסה נגמרה (TomTom מחזירים 429) –
// הפונקציות מחזירות null, והאפליקציה ממשיכה עם ההערכה הרגילה. אין חיוב בשום מקרה.
// TomTom מחשבים לפי הפקקים עכשיו, ולשעה עתידית – לפי הפקקים שהיו בעבר באותו יום ושעה.

const KEY = () => (process.env.TOMTOM_API_KEY || '').trim();
export const hasLiveRoutes = () => !!KEY();

const cache = new Map(); // תשובות אחרונות (חצי שעה) – כדי לחסוך בקשות
const TTL = 30 * 60 * 1000;
function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = fn().catch(() => null);
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return value;
}

const rk = (p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
const hourKey = (departAt) => Math.floor((departAt ? Date.parse(departAt) : Date.now()) / 3600000);
// זמן יציאה: עכשיו, או בעתיד (TomTom לא מקבלים זמן שעבר)
function departParam(departAt) {
  const t = departAt ? Date.parse(departAt) : 0;
  return t > Date.now() + 5 * 60000 ? new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z') : 'now';
}

// מסלול ברכב דרך כמה נקודות (לפחות 2). alternatives – כמה חלופות לבדוק (בוחרים את המהירה)
async function calculate(points, departAt, alternatives = 0, withPath = false) {
  const locs = points.map((p) => `${p.lat},${p.lng}`).join(':');
  const url = new URL(`https://api.tomtom.com/routing/1/calculateRoute/${locs}/json`);
  url.searchParams.set('key', KEY());
  url.searchParams.set('travelMode', 'car');
  url.searchParams.set('routeType', 'fastest');
  url.searchParams.set('traffic', 'true');
  url.searchParams.set('departAt', departParam(departAt));
  url.searchParams.set('routeRepresentation', withPath ? 'polyline' : 'summaryOnly');
  if (alternatives) url.searchParams.set('maxAlternatives', String(alternatives));
  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`tomtom ${res.status}`);
  const routes = (await res.json()).routes || [];
  if (!routes.length) return null;
  const best = routes.reduce((x, y) => (y.summary.travelTimeInSeconds < x.summary.travelTimeInSeconds ? y : x));
  return {
    minutes: Math.round(best.summary.travelTimeInSeconds / 60),
    trafficMinutes: Math.round((best.summary.trafficDelayInSeconds || 0) / 60),
    km: Math.round(best.summary.lengthInMeters / 100) / 10,
    points: withPath ? (best.legs || []).flatMap((l) => (l.points || []).map((x) => ({ lat: x.latitude, lng: x.longitude }))) : [],
  };
}

// הדרך הכי מהירה מ-A ל-B בשעת היציאה (כולל פקקים), מבין כמה חלופות. { minutes, km, points } או null
export function fastestRoute(a, b, departAt) {
  if (!hasLiveRoutes()) return Promise.resolve(null);
  return cached(`r|${rk(a)}|${rk(b)}|${hourKey(departAt)}`, () => calculate([a, b], departAt, 2, true));
}

// זמן נסיעה אחד (עם פקקים) – לציר הזמנים. { minutes, km, trafficMinutes } או null
export function driveLeg(a, b, departAt) {
  if (!hasLiveRoutes()) return Promise.resolve(null);
  return cached(`l|${rk(a)}|${rk(b)}|${hourKey(departAt)}`, () => calculate([a, b], departAt));
}

// בכמה דקות כל תחנה מאריכה את הדרך מ-A ל-B (בזמני נסיעה אמיתיים): { [id]: דקות }. בקשה אחת לכל תחנה
export async function stopDetours(a, b, stops, baseMinutes, departAt) {
  if (!hasLiveRoutes()) return {};
  const out = {};
  await Promise.all(
    stops
      .filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number')
      .slice(0, 5)
      .map(async (s) => {
        const r = await cached(`d|${rk(a)}|${rk(s)}|${rk(b)}|${hourKey(departAt)}`, () => calculate([a, s, b], departAt));
        if (r) out[s.id] = r.minutes - baseMinutes;
      }),
  );
  return out;
}

// הדרך עצמה (קו) דרך כמה נקודות. [{ lat, lng }] או null
export async function roadPath(points) {
  if (!hasLiveRoutes() || points.length < 2) return null;
  const r = await cached(`p|${points.map(rk).join('|')}`, () => calculate(points, null, 0, true));
  return r?.points?.length ? r.points : null;
}
