// "ההרפתקאות שלי": הרפתקאות שקיבלתי או ששמרתי, ועוד לא סיימתי. מסונכרן עם החשבון (lib/sync.js)
// הלב (lib/favorites.js) הוא סימון על הרפתקה ברשימה. myAdventures מחברת את שניהם לרשימה אחת, בלי להעביר או למחוק נתונים
import { dropFavorite, loadFavorites } from './favorites';

const KEY = 'thv-saved-adventures';

export function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}
function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200)));
  } catch {}
}
// item: { key, title, href, region, stops, kept }. kept – לחצו על "שמירה להמשך"
export function saveAdventure(item, replaceKey = null) {
  const all = loadSaved();
  const before = all.find((a) => a.key === item.key) || all.find((a) => a.key === replaceKey);
  const rest = all.filter((a) => a.key !== item.key && a.key !== replaceKey);
  write([{ ...(before?.kept ? { kept: true } : null), ...item, savedAt: Date.now() }, ...rest]);
}
export function removeSaved(key) {
  write(loadSaved().filter((a) => a.key !== key));
}
export const isKept = (key) => loadSaved().some((a) => a.key === key && a.kept);

// הרשימה האחת: כל מה ששמור, וכל מה שסומן בלב. החדשות קודם
export function myAdventures() {
  const favs = loadFavorites();
  const saved = loadSaved();
  const list = saved.map((a) => ({ ...a, fav: favs.some((f) => f.key === a.key) }));
  for (const f of favs) if (!saved.some((a) => a.key === f.key)) list.push({ ...f, fav: true });
  return list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}
// הסרה מהרשימה: גם מהשמורות וגם מהלב
export function removeMine(key) {
  removeSaved(key);
  dropFavorite(key);
}
// ביטול של הסרה: מחזירים בדיוק את מה שהיה
export function snapshotMine() {
  return { saved: loadSaved(), favs: loadFavorites() };
}
export function restoreMine({ saved, favs }) {
  write(saved);
  try {
    localStorage.setItem('thv-favorites', JSON.stringify(favs));
  } catch {}
}
