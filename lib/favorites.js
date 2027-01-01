// הרפתקאות מועדפות (כפתור הלב). נשמרות במכשיר; עם Supabase – בטבלה favorites.
const KEY = 'thv-favorites';

export function loadFavorites() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}
export const isFavorite = (key) => loadFavorites().some((f) => f.key === key);

// fav: { key, title, href, region, stops }
export function toggleFavorite(fav) {
  const all = loadFavorites();
  const next = all.some((f) => f.key === fav.key) ? all.filter((f) => f.key !== fav.key) : [{ ...fav, savedAt: Date.now() }, ...all];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next.some((f) => f.key === fav.key);
}

export function dropFavorite(key) {
  const all = loadFavorites();
  if (!all.some((f) => f.key === key)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(all.filter((f) => f.key !== key)));
  } catch {}
}

// שינו תחנה בהרפתקה שסומנה בלב: הלב עובר לגרסה החדשה, ולא נשאר על הישנה.
// רק כשזו באמת אותה הרפתקה (הוספה, הסרה או החלפה של תחנה אחת)
const ids = (key) => key.replace(/^stops:/, '').split(',');
export function moveFavorite(oldKey, item) {
  const all = loadFavorites();
  const i = all.findIndex((f) => f.key === oldKey);
  if (i < 0 || oldKey === item.key) return;
  const a = ids(oldKey);
  const b = ids(item.key);
  if (a.filter((x) => !b.includes(x)).length > 1 || b.filter((x) => !a.includes(x)).length > 1) return;
  const next = all.filter((f) => f.key !== item.key).map((f) => (f.key === oldKey ? { ...item, savedAt: f.savedAt } : f));
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}
