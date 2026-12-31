// שילוב של אזורים סמוכים: כשאין הרפתקה באזור שביקשו, המנוע מקבל את המקומות של האזור יחד עם מקומות
// במרחב שלו ובדרך אליו, כאילו הם אזור אחד. לא מוותרים על האזור עצמו: תמיד יש בהרפתקה לפחות תחנה אחת ממנו.
import { misplacedRegion } from './regions.js';
import { hasCoords } from './travel.js';

const NEAR_KM = 25; // במרחב: כמה רחוק מקום יכול להיות מהמקומות של האזור
const DETOUR_KM = 8; // בדרך: בכמה הוא מאריך את הדרך מנקודת היציאה לאזור
const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * 0.85) * 111;
const detour = (a, p, b) => km(a, p) + km(p, b) - km(a, b);

// המקומות של האזור, של המרחב שלו ושבדרך אליו. null – אין באזור אף מקום, או שאין מה לשלב
export function blendPool(places, region, origin = null) {
  const own = places.filter((p) => p.region === region && hasCoords(p) && !misplacedRegion(p));
  if (!own.length) return null;
  const joins = (p) => own.some((q) => km(p, q) <= NEAR_KM || (hasCoords(origin) && detour(origin, p, q) <= DETOUR_KM));
  const near = new Set(places.filter((p) => p.region !== region && hasCoords(p) && !misplacedRegion(p) && joins(p)));
  return near.size ? places.map((p) => (near.has(p) ? { ...p, region, blended: true } : p)) : null;
}

// רק שילוב אמיתי שנכנס בזמן: תחנה אחת לפחות מהאזור שביקשו, ואחת לפחות מאזור אחר. אחרת null
export function unblend(a, region, places) {
  if (!(a?.stops?.length > 1) || (a.fit && !a.fit.fits)) return null;
  const real = new Map(places.map((p) => [p.id, p.region]));
  const stops = a.stops.map((s) => ({ ...s, region: real.get(s.id) || s.region, onTheWay: false }));
  if (!stops.some((s) => s.region === region) || stops.every((s) => s.region === region)) return null;
  return { ...a, stops, region, mixed: true };
}

// נסיעה ארוכה בין שתי תחנות – רק כשאחת מהן בדרך מהבית (או חזרה הביתה), ולא סתם רחוקה
export function flows(a, maxHop) {
  const from = a.plan?.origin;
  return (a.plan?.between || []).every((l, i) => {
    if ((l?.minutes || 0) <= maxHop) return true;
    const [x, y] = [a.stops[i], a.stops[i + 1]];
    return hasCoords(from) && hasCoords(x) && hasCoords(y) && Math.min(detour(from, x, y), detour(from, y, x)) <= DETOUR_KM;
  });
}
