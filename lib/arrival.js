// לאן צריך להגיע כדי לאמת תחנה: המקום עצמו (המעיין, התצפית) – ולא החניה.
// רק אם המנהל עוד לא הזין את הנקודה המדויקת, או שהמקום צמוד לרכב, בודקים לפי הנקודה שאליה מנווטים.
import { airKm, hasCoords } from './travel.js';

export const SPOT_RADIUS = 150; // ליד המעיין / התצפית, אם המנהל לא קבע רדיוס כללי אחר (ניהול → מקומות)
const PARK_RADIUS = 400; // כשיש רק את נקודת הניווט

// הרדיוס הכללי מהניהול (טקסט 'arrival.radius'), או ברירת המחדל
export const baseRadius = (v) => (Number(v) >= 20 ? Math.min(Number(v), 2000) : SPOT_RADIUS);

// הרדיוס: מה שהמנהל קבע למקום הזה – בדיוק. לא קבע – הרדיוס הכללי (base), בלי להגיע עד החניה
export function arrivalOf(place, base) {
  const spot = { lat: place?.spotLat, lng: place?.spotLng };
  if (place?.atCar || !hasCoords(spot)) return { point: hasCoords(place) ? { lat: place.lat, lng: place.lng } : null, radius: place?.radius || PARK_RADIUS, slack: 1000, exact: false };
  let radius = place.radius;
  if (!radius) {
    const walk = walkMeters(place);
    radius = baseRadius(base);
    if (walk !== null) radius = Math.min(radius, Math.max(walk * 0.6, 50));
  }
  return { point: spot, radius, slack: Math.min(radius / 2, 100), exact: true };
}

// me: { lat, lng, accuracy } → { meters, inside } או null כשאין מיקום למקום. slack = כמה מתחשבים באי-דיוק של ה-GPS
export function arrivalCheck(me, place, base) {
  const a = arrivalOf(place, base);
  if (!me || !a.point) return null;
  const meters = airKm(me, a.point) * 1000;
  return { meters, inside: meters - Math.min(me.accuracy || 0, a.slack) <= a.radius };
}

// מקום שצריך להשלים לו את הנקודה המדויקת
export const missingSpot = (p) => !p.atCar && !hasCoords({ lat: p.spotLat, lng: p.spotLng });

// כמה מטרים (בקו ישר) מהחניה למקום עצמו, או null
export function walkMeters(p) {
  const spot = { lat: p?.spotLat, lng: p?.spotLng };
  return hasCoords(p) && hasCoords(spot) ? airKm(p, spot) * 1000 : null;
}
// הרדיוס שנקבע למקום מגיע עד החניה – אפשר יהיה לאמת מהרכב
export const reachesParking = (p) => !p.atCar && Number(p.radius) > 0 && walkMeters(p) !== null && Number(p.radius) >= walkMeters(p);
