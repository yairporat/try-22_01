import { regionOf } from './regions.js';
// המקומות שביקרתי בהם. נשמרים במכשיר (localStorage).
// כל מקום: { id, name, region, type, lat, lng, visits: [{ date, adventure }] }

const KEY = 'thv-visited';

export function loadVisited() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

// נקרא כשמגיעים לתחנה (אימות במיקום או אישור ידני)
export function recordVisit(stop, adventureTitle) {
  const all = loadVisited();
  const prev = all[stop.id];
  all[stop.id] = {
    id: stop.id,
    name: stop.name,
    region: stop.region,
    type: stop.type,
    lat: stop.lat,
    lng: stop.lng,
    visits: [...(prev?.visits || []), { date: Date.now(), adventure: adventureTitle }],
    ...(prev?.pin ? { pin: prev.pin } : null), // הדמות שבחרו למקום במפה
    ...(prev?.photos?.length ? { photos: prev.photos } : null), // חזרה למקום לא מוחקת את התמונות ממנו
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
  return all;
}

// תמונות שהמטייל העלה במקום – נשמרות עם הביקור, ומוצגות כשלוחצים על הציפור במפה
export function addVisitPhotos(id, photos = []) {
  if (!photos.length) return;
  const all = loadVisited();
  if (!all[id]) return;
  all[id] = { ...all[id], photos: [...new Set([...(all[id].photos || []), ...photos])].slice(-40) };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

// הדמות שעומדת על המקום במפה (components/BirdPicker.jsx)
export function setVisitPin(id, pin) {
  const all = loadVisited();
  if (!all[id]) return all;
  all[id] = { ...all[id], pin };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
  return all;
}

// רשימה מסודרת: הביקור האחרון קודם
export function visitedList(all = loadVisited()) {
  // אזור לפי החלוקה החדשה (מקומות שנשמרו לפני השינוי – לפי המיקום שלהם)
  return Object.values(all)
    .map((p) => ({ ...p, region: regionOf(p) }))
    .sort((a, b) => lastVisit(b) - lastVisit(a));
}
export const lastVisit = (p) => Math.max(...p.visits.map((v) => v.date));

export function formatDate(ms) {
  return new Date(ms).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
}
