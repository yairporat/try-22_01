// הרפתקאות שבחרתי ("קניתי") ועוד לא סיימתי – נשמרות כדי שאפשר יהיה לחזור אליהן. מסונכרן עם החשבון (lib/sync.js)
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
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30)));
  } catch {}
}
// item: { key, title, href, region, stops }
export function saveAdventure(item, replaceKey = null) {
  const rest = loadSaved().filter((a) => a.key !== item.key && a.key !== replaceKey);
  write([{ ...item, savedAt: Date.now() }, ...rest]);
}
export function removeSaved(key) {
  write(loadSaved().filter((a) => a.key !== key));
}
