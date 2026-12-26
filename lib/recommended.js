// הנתונים של מסך "מומלצים". נשמרים בטלפון, כדי שהמסך ייפתח מיד עם מה שהיה בפעם הקודמת, ומתעדכנים ברקע.
import { thumb } from './img';

const KEY = 'thv-rec-cache';
const FRESH_MS = 5 * 60 * 1000;
let memory = null;
let loading = null;

export function cachedRecommended() {
  if (memory) return memory;
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(c?.curated) && Array.isArray(c?.places)) memory = c;
  } catch {}
  return memory;
}

function keep(next) {
  memory = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}

const json = (url, bad) =>
  fetch(url)
    .then((r) => (r.ok ? r.json() : bad))
    .catch(() => bad);

// טוען מהשרת ושומר. אם השרת לא ענה (או החזיר רשימה ריקה בגלל תקלה) – נשאר מה שהיה
export function loadRecommended() {
  loading ||= Promise.all([json('/api/curated', []), json('/api/places', []), json('/api/ratings', null)])
    .then(([curated, places, ratings]) => {
      const old = cachedRecommended();
      const list = (fresh, prev) => (Array.isArray(fresh) && fresh.length ? fresh : prev || []);
      const next = {
        at: Date.now(),
        // הזמן "מכאן" מגיע בבקשה נפרדת: עד אז נשאר הזמן הקודם
        curated: list(curated, old?.curated).map((c) => ({ ...c, totalMinutes: c.totalMinutes || old?.curated.find((x) => x.id === c.id)?.totalMinutes || null })),
        places: list(places, old?.places),
        ratings: ratings?.places ? ratings : old?.ratings || { places: {}, adventures: {} },
      };
      keep(next);
      return next;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

// הזמנים מנקודת היציאה של המשתמש
export async function loadRecommendedTimes(origin) {
  const d = await json(`/api/curated?olat=${origin.lat.toFixed(5)}&olng=${origin.lng.toFixed(5)}`, []);
  if (!Array.isArray(d) || !d.length) return null;
  if (memory) keep({ ...memory, curated: d });
  return d;
}

// מכינים מראש, ברקע, כשנמצאים במסך אחר: גם הנתונים וגם התמונות
export function warmRecommended() {
  if (Date.now() - (cachedRecommended()?.at || 0) < FRESH_MS) return;
  loadRecommended().then((d) => {
    for (const c of d.curated.slice(0, 3)) if (c.image) new Image().src = thumb(c.image, 828);
  });
}
