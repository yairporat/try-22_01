// ההרפתקאות שסיימתי (נשמרות במכשיר). כל אחת: { key, title, region, date, status, stops: [{ id, name, done }] }
// נספרת רק הרפתקה שהושלמה – הגיעו לכל התחנות. הרפתקה שנעצרה באמצע או שדילגו בה על תחנות לא נכנסת לכאן;
// המקומות שכן ביקרו בהם נשמרים במפה האישית (lib/visited.js).

const KEY = 'thv-adventures-done';

export function loadDoneAdventures() {
  try {
    // (הרפתקאות חלקיות שנשמרו פעם – לא נספרות)
    return (JSON.parse(localStorage.getItem(KEY)) || []).filter((a) => a.status !== 'partial');
  } catch {
    return [];
  }
}

export function recordDoneAdventure(trip) {
  const list = loadDoneAdventures();
  const key = String(trip.startedAt || Date.now());
  if (list.some((a) => a.key === key)) return list;
  const stops = trip.adventure.stops.map((s) => ({ id: s.id, name: s.name, done: !!trip.verified?.[s.id] }));
  // רק כשהגיעו לכל התחנות
  if (!(trip.ended?.status === 'completed' && stops.every((s) => s.done))) return list;
  const entry = {
    key,
    title: trip.adventure.title,
    region: trip.adventure.region || '',
    date: Date.now(),
    status: trip.ended?.status === 'completed' && stops.every((s) => s.done) ? 'completed' : 'partial',
    stops,
  };
  const next = [entry, ...list].slice(0, 200);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
}

// התמונה למזכרת של הרפתקה שהסתיימה
export function setDonePhoto(startedAt, photo) {
  const list = loadDoneAdventures();
  const key = String(startedAt);
  if (!photo || !list.some((a) => a.key === key)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(list.map((a) => (a.key === key ? { ...a, photo } : a))));
  } catch {}
}

// הרפתקה פעילה שעצרתי באמצע (כדי להציע להמשיך)
export function activeTrip() {
  try {
    const t = JSON.parse(localStorage.getItem('thv-trip'));
    return t && t.adventure?.stops?.length && !t.ended ? t : null;
  } catch {
    return null;
  }
}
