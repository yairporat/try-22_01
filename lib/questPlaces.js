// המקומות של "המסע": נשמרים במכשיר, כדי שהמסך ייפתח מיד. ברקע בודקים אם המנהל שינה משהו.
const KEY = 'thv-quest-places';

export function cachedQuest() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(c?.places) && c.places.length ? c : null;
  } catch {
    return null;
  }
}

let loading = null; // בקשה שכבר בדרך (הטעינה מראש והמסך עצמו – אותה בקשה)
export function fetchQuest(ids) {
  const key = ids.join(',');
  if (loading?.key === key) return loading.promise;
  const promise = fetch(`/api/places?ids=${encodeURIComponent(key)}`)
    .then((r) => r.json())
    .then((places) => {
      if (!Array.isArray(places)) throw new Error('bad');
      try {
        if (places.length) localStorage.setItem(KEY, JSON.stringify({ key, places }));
      } catch {}
      return places;
    })
    .finally(() => {
      loading = null;
    });
  loading = { key, promise };
  return promise;
}

export const questIds = (raw) => {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
