// "עצירות בדרך": מקומות שנמצאים על הדרך – מנקודת היציאה אל התחנות ובין התחנות – באותו אזור או באזור סמוך.
// הם לא נכנסים להרפתקה לבד – האפליקציה מציעה אותם ("אפשר לעצור בדרך"), והמשתמש מוסיף אם רוצה.
//
// איך יודעים שמקום "על הדרך":
// - ליד התחנות (עד 20 דקות נסיעה מאחת מהן): העיקוף אליו מהמסלול (יציאה מהכביש וחזרה) הוא עד 10 דקות נסיעה.
// - מחוץ לאזור: רק אם הוא ממש על המסלול (עד ק"מ וחצי מהכביש).
// המסלול בכבישים – מגוגל מפס (GOOGLE_MAPS_API_KEY), או מ-OpenRouteService (ORS_API_KEY), אחרת מ-OSRM.
// אם אין חיבור לשירות המסלולים – לפי קו אווירי, ורק מקומות ליד התחנות. המסלול כולל גם את הדרך חזרה הביתה.

import { estimateDrive, hasCoords } from './travel.js';

const MAX_DETOUR_MIN = 10;
const ON_ROUTE_KM = 1.5; // מחוץ לאזור ההרפתקה – רק ממש על הדרך
const ROAD_FACTOR = 1.3; // דרך בכבישים ארוכה בערך פי 1.3 מקו אווירי
const SPEED_KMH = 50; // מהירות ממוצעת ביציאה מהכביש הראשי
// כמה דקות לוקח לצאת מהמסלול אל המקום ולחזור (off = מרחק המקום מהמסלול בק"מ)
export const detourMinutes = (off) => Math.round((off * 2 * ROAD_FACTOR * 60) / SPEED_KMH);

const km = (a, b) => {
  const dLat = (a.lat - b.lat) * 111;
  const dLng = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
};

// מרחק מנקודה לקטע (ק"מ), בהטלה שטוחה – מספיק מדויק למרחקים כאלה
function toSegment(p, a, b) {
  const kx = 111 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 111;
  const ax = (a.lng - p.lng) * kx, ay = (a.lat - p.lat) * ky;
  const bx = (b.lng - p.lng) * kx, by = (b.lat - p.lat) * ky;
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
const toLine = (p, line) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, toSegment(p, line[i - 1], line[i]));
  return best;
};

// מספרי הכבישים מטקסט כמו "כביש 6, 90 ו-77" → ['6','90','77']
export const roadNumbers = (text) => [...new Set(String(text || '').match(/\d{1,4}/g) || [])];

// פענוח polyline של גוגל לרשימת נקודות
function decodePolyline(str) {
  const pts = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d;
      else lng += d;
    }
    pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return pts;
}

const cache = new Map();
// המסלול בכבישים דרך כל הנקודות (יציאה, תחנה 1, תחנה 2...): הקו על המפה ומספרי הכבישים שבדרך
export async function routeThrough(points) {
  const key = points.map((p) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`).join(';');
  if (cache.has(key)) return cache.get(key);
  let out = null;
  const gkey = process.env.GOOGLE_MAPS_API_KEY;
  if (gkey) {
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/directions/json');
      const ll = (p) => `${p.lat},${p.lng}`;
      url.searchParams.set('origin', ll(points[0]));
      url.searchParams.set('destination', ll(points[points.length - 1]));
      if (points.length > 2) url.searchParams.set('waypoints', points.slice(1, -1).map(ll).join('|'));
      url.searchParams.set('language', 'he');
      url.searchParams.set('region', 'il');
      url.searchParams.set('key', gkey);
      const data = await (await fetch(url, { signal: AbortSignal.timeout(5000) })).json();
      const route = data.routes?.[0];
      if (route) {
        const refs = new Set();
        for (const leg of route.legs || [])
          for (const st of leg.steps || []) for (const m of String(st.html_instructions || '').matchAll(/(?:כביש|Route|Rte|Hwy|Highway|road)\s*(\d{1,4})/gi)) refs.add(m[1]);
        out = { line: decodePolyline(route.overview_polyline.points), refs };
      }
    } catch {}
  }
  const okey = process.env.ORS_API_KEY;
  if (!out && okey) {
    try {
      const res = await fetch('https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson', {
        method: 'POST',
        headers: { Authorization: okey, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
        body: JSON.stringify({ coordinates: points.map((p) => [p.lng, p.lat]), language: 'en', instructions: true, radiuses: points.map(() => 2000) }),
        signal: AbortSignal.timeout(6000),
      });
      const f = res.ok ? (await res.json()).features?.[0] : null;
      if (f?.geometry?.coordinates?.length) {
        const refs = new Set();
        for (const seg of f.properties?.segments || []) for (const st of seg.steps || []) roadNumbers(st.name).forEach((r) => refs.add(r));
        out = { line: f.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })), refs };
      }
    } catch {}
  }
  if (!out) {
    const coords = points.map((p) => `${p.lng},${p.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=simplified&geometries=geojson&steps=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    const route = (await res.json()).routes?.[0];
    if (!route) throw new Error('no route');
    const refs = new Set();
    for (const leg of route.legs || []) for (const st of leg.steps || []) roadNumbers(st.ref).forEach((r) => refs.add(r));
    out = { line: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })), refs };
  }
  if (cache.size > 300) cache.clear();
  cache.set(key, out);
  return out;
}

// איפה להכניס עצירה: לפני התחנה שהעיקוף אליה הכי קטן (0 = לפני הראשונה)
export function bestInsertAt(p, origin, stops) {
  let best = { at: stops.length, cost: Infinity };
  for (let k = 0; k <= stops.length; k++) {
    const prev = k === 0 ? origin : stops[k - 1];
    const next = k < stops.length ? stops[k] : null;
    if (!prev || !hasCoords(prev)) continue;
    const cost = next && hasCoords(next) ? km(prev, p) + km(p, next) - km(prev, next) : km(prev, p) * 1.5;
    if (cost < best.cost) best = { at: k, cost };
  }
  return best.at;
}

/**
 * עד max מקומות "על הדרך": מנקודת היציאה אל התחנות ובין התחנות.
 * stops: התחנות לפי הסדר. skip: מזהים שלא להציע (התחנות עצמן, מקומות שביקרתי בהם כשמסומן "רק חדשים").
 * לכל מקום: insertAt – לפני איזו תחנה להכניס אותו.
 */
// oneWay: רק הדרך מ-origin אל התחנות (בלי חזרה ל-origin) – לדרך הביתה אחרי הרפתקה
// end: נקודת סיום אחרת (טיול בכיוון אחד) – הדרך "חזרה" היא אליה
// minFromOrigin: לא עוצרים בשליש הראשון של הנסיעה – מקום שקרוב לנקודת היציאה פחות מזה (בדקות) לא מוצע
export async function findWayStops(places, { origin, stops, skip = [], max = 2, oneWay = false, end = null, minFromOrigin = 0 }) {
  const last = hasCoords(end) ? end : origin;
  const pts = stops.filter(hasCoords);
  if (!hasCoords(origin) || !pts.length) return [];
  const skipSet = new Set(skip);
  let route = null;
  try {
    // כולל הדרך חזרה הביתה – עצירה בדרך חזרה זה מעולה
    route = await routeThrough(oneWay ? [origin, ...pts] : [origin, ...pts, last]);
  } catch {}
  // קו אווירי בין הנקודות, אם אין מסלול
  const airLine = oneWay ? [origin, ...pts] : [origin, ...pts, last];
  const regions = new Set(stops.map((x) => x.region));
  // "באזור של המקום הראשי": עד 20 דקות נסיעה מאחת התחנות (לא כל האזור הגדול)
  // בדרך הביתה: "ליד התחנות" = ליד המקום שבו נמצאים עכשיו
  const nearStops = (p) => (oneWay ? [origin] : pts).some((q) => estimateDrive(q, p).minutes <= 20);

  const found = [];
  for (const p of places) {
    if (skipSet.has(p.id) || !hasCoords(p)) continue;
    // עצירה בדרך היא עצירה קצרה – תצפית או מעיין, עד שעה, לא מאתגרת. לא מסלולים ולא מקומות גדולים
    if (!['תצפית', 'מעיין'].includes(p.type) || p.visitMinutes > 60 || p.difficulty === 'מאתגר') continue;
    if (km(origin, p) < 8) continue; // לא ממש ליד הבית
    if (minFromOrigin && estimateDrive(origin, p).minutes < minFromOrigin) continue; // לא בשליש הראשון של הנסיעה
    const off = route ? toLine(p, route.line) : toLine(p, airLine);
    const inArea = nearStops(p);
    if (route) {
      // ליד התחנות: עיקוף של עד 10 דקות. בשאר הדרך (הלוך או חזור): רק ממש על הכביש
      if (inArea ? detourMinutes(off) > MAX_DETOUR_MIN : off > ON_ROUTE_KM) continue;
    } else if (!inArea || detourMinutes(off + 0.5) > MAX_DETOUR_MIN) continue; // בלי מסלול בכבישים – רק באזור, עם מרווח ביטחון
    const roads = roadNumbers(p.roads);
    const why = !route ? 'air' : p.wayStop && roads.some((r) => route.refs.has(r)) ? 'road' : p.wayStop ? 'marked' : 'auto';
    found.push({
      id: p.id,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      region: p.region,
      type: p.type,
      difficulty: p.difficulty,
      image: p.image || '',
      visitMinutes: p.visitMinutes,
      marked: !!p.wayStop,
      roads: p.roads || '',
      sameRegion: regions.has(p.region),
      why,
      offKm: Math.max(0, Math.round(off * 10) / 10),
      insertAt: bestInsertAt(p, origin, stops),
      // בערך כמה דקות העצירה מוסיפה: הביקור + יציאה מהכביש וחזרה
      extraMinutes: p.visitMinutes + detourMinutes(off) + 5,
    detourMinutes: detourMinutes(off) + 5, // רק הנסיעה, בלי הביקור
    description: (p.description || '').slice(0, 220),
    });
  }
  // קודם מקומות באזור ההרפתקה, אחר כך מה שהמנהל סימן, ואז הקרובים ביותר לדרך
  found.sort((a, b) => Number(b.sameRegion) - Number(a.sameRegion) || Number(b.marked) - Number(a.marked) || a.offKm - b.offKm || a.visitMinutes - b.visitMinutes);
  return found.slice(0, max);
}

// ---- עצירת התרעננות בנסיעה ארוכה ----
// נסיעה של יותר משעה וחצי (לתחנה הראשונה, בין תחנות או הביתה): מקום קצר בערך באמצע הדרך,
// קרוב לכביש (עד ~4 ק"מ). מחזיר מקום אחד או null.
export const LONG_DRIVE_MIN = 90;

export async function findBreakStop(places, { from, to, skip = [] }) {
  if (!hasCoords(from) || !hasCoords(to)) return null;
  let line = null;
  try {
    line = (await routeThrough([from, to])).line;
  } catch {}
  if (!line || line.length < 2) line = [from, to];
  // מרחק מצטבר לאורך הדרך – כדי לדעת איפה "האמצע"
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + km(line[i - 1], line[i]));
  const total = cum[cum.length - 1] || 1;
  const skipSet = new Set(skip);
  let best = null;
  for (const p of places) {
    if (skipSet.has(p.id) || !hasCoords(p)) continue;
    if (p.visitMinutes > 60 || p.difficulty === 'מאתגר' || p.type === 'מסלול') continue;
    // הנקודה הכי קרובה על הדרך, וכמה רחוק המקום ממנה
    let off = Infinity;
    let at = 0;
    for (let i = 1; i < line.length; i++) {
      const d = toSegment(p, line[i - 1], line[i]);
      if (d < off) {
        off = d;
        // כמה מתוך הקטע עברנו עד הנקודה הקרובה (לפי המרחק מתחילת הקטע)
        const seg = cum[i] - cum[i - 1];
        const fromStart = Math.sqrt(Math.max(0, km(line[i - 1], p) ** 2 - d * d));
        at = cum[i - 1] + Math.min(seg, fromStart);
      }
    }
    if (off > 4) continue;
    const frac = at / total;
    if (frac < 1 / 3 || frac > 0.75) continue; // בערך באמצע – לא בשליש הראשון של הנסיעה, ולא ממש בסוף
    const score = Math.abs(frac - 0.5) * 10 + off + (p.wayStop ? -1 : 0);
    if (!best || score < best.score) best = { p, off, score };
  }
  if (!best) return null;
  const { p, off } = best;
  return {
    id: p.id,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    region: p.region,
    type: p.type,
    difficulty: p.difficulty,
    image: p.image || '',
    visitMinutes: p.visitMinutes,
    roads: p.roads || '',
    offKm: Math.round(off * 10) / 10,
    extraMinutes: p.visitMinutes + detourMinutes(off) + 5,
    detourMinutes: detourMinutes(off) + 5, // רק הנסיעה, בלי הביקור
    description: (p.description || '').slice(0, 220),
    breakStop: true,
  };
}
