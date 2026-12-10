// למידה מהמשוב של המטיילים: אילו מקומות ואילו שילובים עובדים טוב, ואילו פחות.
// מקורות: דירוג כל תחנה (אחרי שמגיעים), הדירוג הסופי של ההרפתקה, והאם סיימו אותה או עצרו באמצע ולמה.
// כל ציון "מתכווץ" לכיוון הממוצע עד שיש מספיק דירוגים – כדי שדירוג בודד לא ישנה הכל.
import { getLearningData } from './runs';

const PRIOR = 3.6; // דירוג "רגיל"
const K = 4; // כמה דירוגים צריך עד שהציון באמת זז
// עצירה באמצע בגלל המקומות עצמם – משוב שלילי על המקומות שלא הגיעו אליהם
const BAD_REASONS = ['לא מצאנו את המקומות', 'המקומות היו סגורים או עמוסים'];

function shrink(list) {
  const n = list.length;
  const sum = list.reduce((a, b) => a + b, 0);
  const score = (sum + PRIOR * K) / (n + K);
  return { bonus: Math.round((score - PRIOR) * 100) / 100, n }; // בערך בין -2 ל-+1.3
}

export function computeLearning({ runs = [], reviews = [] }, places = []) {
  const typeOf = new Map(places.map((p) => [p.id, p.type]));
  const placeR = {};
  const pairR = {};
  const comboR = {};
  const farR = {}; // "האם הנסיעה הייתה שווה?" כשנסעו רחוק (שעה ומעלה לכל כיוון)
  const add = (m, k, v) => (m[k] ||= []).push(v);
  for (const r of reviews) if (r.rating) add(placeR, r.place_id, Number(r.rating));
  const reviewed = new Map();
  for (const r of reviews) (reviewed.get(r.run_id) || reviewed.set(r.run_id, new Set()).get(r.run_id)).add(r.place_id);
  for (const run of runs) {
    const ids = (run.stop_ids || []).filter(Boolean);
    let rating = Number(run.final_rating) || null;
    if (!rating && run.status === 'ended_early' && BAD_REASONS.some((b) => String(run.early_end_reason || '').startsWith(b))) {
      rating = 2;
      const seen = reviewed.get(run.id) || new Set();
      for (const id of ids) if (!seen.has(id)) add(placeR, id, 2); // המקום שלא הצליחו להגיע אליו / היה סגור
    }
    // נסיעה ארוכה: האם היא הייתה שווה – לכל מקום בהרפתקה
    if (run.worth_drive && Number(run.drive_minutes) >= 120) {
      const v = { 3: 5, 2: 3.5, 1: 1.5 }[run.worth_drive];
      if (v) for (const id of ids) add(farR, id, v);
    }
    if (!rating || ids.length < 1) continue;
    // שילובים: כל זוג מקומות, וצירוף סוגי המקומות (למשל מעיין+תצפית)
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) add(pairR, [ids[i], ids[j]].sort().join('|'), rating);
    const types = [...new Set(ids.map((id) => typeOf.get(id)).filter(Boolean))].sort().join('+');
    if (types) add(comboR, types, rating);
  }
  const map = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, shrink(v)]));
  return { places: map(placeR), pairs: map(pairR), combos: map(comboR), far: map(farR), at: Date.now() };
}

let cache = null;
export async function getLearning(places) {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache;
  try {
    cache = computeLearning(await getLearningData(), places);
  } catch {
    cache = cache || { places: {}, pairs: {}, combos: {}, far: {}, at: Date.now() };
  }
  return cache;
}
