// חישוב מרחק וזמן נסיעה בין שתי נקודות.

export const hasCoords = (p) => p && typeof p.lat === 'number' && typeof p.lng === 'number';

// מרחק בקו אווירי בק"מ
export function airKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// הערכה בלי אינטרנט: הכביש ארוך בערך פי 1.35 מהקו האווירי.
// המהירות הממוצעת עולה עם המרחק: כ-45 קמ"ש בנסיעה קצרה, ועד 80 קמ"ש בכבישים מהירים.
export function estimateDrive(a, b) {
  const km = airKm(a, b) * 1.35;
  const speed = 40 + Math.min(40, km / 3);
  return { km, minutes: Math.max(2, Math.round((km / speed) * 60)), estimated: true };
}

// זמן נסיעה לפי הכבישים, בלי פקקים (שירות OSRM החינמי)
export async function osrmDrive(a, b) {
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  const data = await res.json();
  const route = data.routes && data.routes[0];
  if (!route) throw new Error('no route');
  return { km: route.distance / 1000, minutes: Math.max(1, Math.round(route.duration / 60)), estimated: false };
}

// זמן נסיעה כולל עומסי תנועה. בדפדפן – דרך השרת (app/api/drive), שמחשב לפי הכבישים והפקקים.
// at: מתי יוצאים לנסיעה (ברירת מחדל: עכשיו). אם אין חיבור – חוזרים להערכה עם העומס הצפוי.
const cache = new Map();
export async function driveTime(a, b, at = null) {
  const when = at ? new Date(at) : new Date();
  const slot = Math.floor(when.getTime() / (15 * 60000)); // אותה רבע שעה = אותה תשובה
  const key = [a.lat, a.lng, b.lat, b.lng].map((n) => n.toFixed(4)).join(',') + `@${slot}`;
  if (cache.has(key)) return cache.get(key);
  try {
    const q = new URLSearchParams({ from: `${a.lat},${a.lng}`, to: `${b.lat},${b.lng}`, at: String(when.getTime()) });
    const res = await fetch(`/api/drive?${q}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('drive api');
    const result = await res.json();
    cache.set(key, result);
    return result;
  } catch {
    const { withTraffic } = await import('./traffic.js');
    const e = estimateDrive(a, b);
    return { ...e, minutes: withTraffic(e.minutes, when), traffic: true };
  }
}

export function formatMinutes(m) {
  const all = Math.round(m);
  if (all < 60) return `${all} דק'`;
  const h = Math.floor(all / 60);
  const r = all % 60;
  if (r) return `${h}:${String(r).padStart(2, '0')} שעות`;
  return h === 1 ? 'שעה' : `${h} שעות`;
}

export const formatKm = (km) => (km < 10 ? km.toFixed(1) : Math.round(km)) + ' ק"מ';

// קישור לניווט ב-Waze
export const wazeLink = (p) => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;

// ---- ניווט באפליקציות ----
// WGS84 → רשת ישראל החדשה (ITM, EPSG:2039) – בשביל "עמוד ענן", שמקבל רק נ"צ ישראלי.
// הטלת מרקטור רוחבית על אליפסואיד GRS80 (בלי הסטת דטום – סטייה של עשרות מטרים, מספיק כדי לפתוח את המפה בנקודה)
export function toITM(lat, lng) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 1.0000067;
  const lat0 = (31.7343936111111 * Math.PI) / 180, lon0 = (35.2045169444444 * Math.PI) / 180;
  const FE = 219529.584, FN = 626907.39;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const M = (phi) =>
    a * ((1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256) * phi - ((3 * e2) / 8 + (3 * e2 * e2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) + ((15 * e2 * e2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const phi = (lat * Math.PI) / 180, lam = (lng * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = (lam - lon0) * Math.cos(phi);
  const x = FE + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120);
  const y = FN + k0 * (M(phi) - M(lat0) + N * Math.tan(phi) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));
  return { x, y };
}

// אפשרויות ניווט: ברכב (לחניה) – Waze / Google Maps / Apple Maps (רק באייפון). ברגל (לנקודה) – Google Maps / עמוד ענן.
// לכל אפשרות: app – קישור שפותח ישר את האפליקציה בטלפון, href – האתר (אם האפליקציה לא מותקנת)
const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '');
export const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/.test(ua()) && typeof document !== 'undefined' && 'ontouchend' in document);
export const isAndroid = () => /Android/i.test(ua());

export function driveApps(p) {
  if (!hasCoords(p)) return p?.mapsLink ? [{ id: 'gmaps', name: 'Google Maps', href: p.mapsLink }] : [];
  const ll = `${p.lat},${p.lng}`;
  const ios = isIOS(), android = isAndroid();
  const gWeb = `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`;
  const list = [
    { id: 'waze', name: 'Waze', href: wazeLink(p), app: ios ? `waze://?ll=${ll}&navigate=yes` : android ? `intent://?ll=${ll}&navigate=yes#Intent;scheme=waze;package=com.waze;S.browser_fallback_url=${encodeURIComponent(wazeLink(p))};end` : '' },
    { id: 'gmaps', name: 'Google Maps', href: gWeb, app: ios ? `comgooglemaps://?daddr=${ll}&directionsmode=driving` : android ? `google.navigation:q=${ll}&mode=d` : '' },
  ];
  if (ios || !android) list.push({ id: 'apple', name: 'Apple Maps', href: `https://maps.apple.com/?daddr=${ll}&dirflg=d`, app: ios ? `maps://?daddr=${ll}&dirflg=d` : '' });
  return list;
}
export function walkApps(pt, link = '') {
  if (!hasCoords(pt)) return link ? [{ id: 'gmaps', name: 'Google Maps', href: link }] : [];
  const ll = `${pt.lat},${pt.lng}`;
  const ios = isIOS(), android = isAndroid();
  const { x, y } = toITM(pt.lat, pt.lng);
  return [
    { id: 'gmaps', name: 'Google Maps', href: `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=walking`, app: ios ? `comgooglemaps://?daddr=${ll}&directionsmode=walking` : android ? `google.navigation:q=${ll}&mode=w` : '' },
    // לעמוד ענן אין קישור ציבורי שפותח את האפליקציה – נפתח האתר שלהם, במקום הנכון
    { id: 'amudanan', name: 'עמוד ענן', href: `https://amudanan.co.il/?zoom=15#lat=${y.toFixed(2)}&lon=${x.toFixed(2)}` },
  ];
}

// פותח את האפליקציה עצמה. אם היא לא מותקנת (הדף נשאר גלוי אחרי רגע) – פותח את האתר במקומה
export function openNavApp(a) {
  if (typeof window === 'undefined') return;
  if (!a.app) {
    window.location.href = a.href;
    return;
  }
  let left = false;
  const onHide = () => {
    if (document.visibilityState === 'hidden') left = true;
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', onHide);
  window.location.href = a.app;
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
    if (!left && document.visibilityState === 'visible') window.location.href = a.href;
  }, 1600);
}
