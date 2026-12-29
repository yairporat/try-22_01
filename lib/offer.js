// מה לא מציעים בהרפתקאות: מקומות שנוצרו לבדיקה, ומקומות שכתובים להם חודשים מסוימים ("אוקטובר עד נובמבר") והתאריך לא ביניהם.
// המקומות עצמם נשארים בניהול, במפה ובהרפתקאות שבונים ביד.
import { closedThatDay } from './daylight.js';

const TEST_PLACES = ['place-53493124', 'place-a6b85cde']; // הבית של יקי, הבית של שלום

const MONTHS = ['ינואר', 'פברואר', 'מרץ|מרס', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const SEASONS = { 'חורף': [12, 1, 2, 3], 'אביב': [3, 4, 5], 'קיץ': [6, 7, 8, 9], 'סתיו': [9, 10, 11] };

// חודשים (1–12) שכתובים בשדה "עונה / זמן מומלץ". null = לא כתוב משהו שאפשר להבין ממנו חודשים
export function seasonMonths(text = '') {
  if (!text || /כל השנה|כל עונה|(^|\s)(לא|חוץ|למעט|פחות)(\s|$)/.test(text)) return null;
  const found = MONTHS.flatMap((re, i) => [...text.matchAll(new RegExp(re, 'g'))].map((m) => ({ n: i + 1, at: m.index, end: m.index + m[0].length }))).sort((a, b) => a.at - b.at);
  if (!found.length) return null;
  const out = new Set(found.map((f) => f.n));
  for (let i = 1; i < found.length; i++) {
    // "אוקטובר עד מרץ", "מרץ-מאי": כל החודשים שביניהם, גם דרך סוף השנה
    if (!/^\s*(עד|ל|[-–־])\s*(ל|סוף|אמצע|תחילת)?\s*-?$/.test(text.slice(found[i - 1].end, found[i].at))) continue;
    for (let m = found[i - 1].n; m !== found[i].n; m = (m % 12) + 1) out.add(m);
  }
  return [...out];
}

const monthOf = (date) => Number(new Date(date).toLocaleString('en-US', { month: 'numeric', timeZone: 'Asia/Jerusalem' }));

// never: לא מציעים. later: כתובה עונה כללית אחרת ("אביב") – רק אם אין משהו מתאים יותר
export function notOffered(places, date) {
  const month = monthOf(date);
  const never = [];
  const later = [];
  for (const p of places) {
    const months = seasonMonths(p.season);
    if (TEST_PLACES.includes(p.id) || closedThatDay(p, date) || (months && !months.includes(month))) never.push(p.id);
    else if (!months && p.season && !/כל השנה|(^|\s)(לא|חוץ|למעט|פחות)(\s|$)/.test(p.season)) {
      const s = Object.keys(SEASONS).filter((k) => p.season.includes(k));
      if (s.length && !s.some((k) => SEASONS[k].includes(month))) later.push(p.id);
    }
  }
  return { never, later };
}
