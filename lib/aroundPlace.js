// הרפתקה שכוללת מקום מסוים (לחיצה על מקום מומלץ): המקום תמיד בפנים, ואיתו עוד תחנה או שתיים בסביבה.
// קודם לפי הכללים הרגילים של המנוע; אם יצאה תחנה אחת בלבד – מרחיבים בהדרגה, ובסוף מצרפים מקום קרוב.
import { buildCurated } from './adventure.js';
import { estimateDrive, hasCoords } from './travel.js';

const NEAR_MIN = 25; // דקות נסיעה (הערכה) בין המקום לתחנה שמצרפים

// build(choice, avoid): המנוע. risky – לא מציעים אף פעם, unpleasant – רק אם אין טוב יותר, tried – כבר הוצעו ("הרפתקה אחרת")
export function aroundPlace(places, place, { base, build, risky = [], unpleasant = [], tried = [], random = Math.random }) {
  const twin = places.filter((p) => p.id !== place.id && p.name.trim() === place.name.trim()).map((p) => p.id); // אותו מקום שנרשם פעמיים
  const never = [...risky, ...twin];
  const good = (a) => a?.stops?.length >= 2 && a.stops.some((s) => s.id === place.id);
  let first = null;
  for (const avoid of [[...never, ...unpleasant, ...tried], [...never, ...tried], [...never, ...unpleasant], never])
    for (const style of [base.style, 'קצת מזיעים'])
      for (let i = 0; i < 2; i++) {
        const a = build({ ...base, style, noSuggestion: true }, avoid);
        if (good(a)) return a;
        if (!first && a?.stops?.some((s) => s.id === place.id)) first = a;
      }
  if (!hasCoords(place)) return first;
  // מצרפים מקום קרוב, גם אם הוא באזור הסמוך: לא מאתגר, לא ארוך, ועדיף סוג אחר
  const near = (skip) =>
    places
      .filter((p) => p.id !== place.id && !skip.includes(p.id) && hasCoords(p) && p.difficulty !== 'מאתגר' && (p.visitMinutes || 60) <= 120)
      .map((p) => ({ p, min: estimateDrive(place, p).minutes }))
      .filter((x) => x.min <= NEAR_MIN)
      .sort((x, y) => x.min + (x.p.type === place.type ? 6 : 0) - (y.min + (y.p.type === place.type ? 6 : 0)));
  const pool = [[...never, ...unpleasant, ...tried], [...never, ...tried], never].map(near).find((l) => l.length);
  if (!pool) return first;
  const mate = pool[Math.floor(random() * Math.min(3, pool.length))].p;
  const from = base.origin;
  const order = hasCoords(from) && estimateDrive(from, mate).km < estimateDrive(from, place).km ? [mate, place] : [place, mate];
  const a = buildCurated(places, { id: `around-${order.map((p) => p.id).join('-')}`, name: first?.title || `הרפתקה סביב ${place.name}`, stops: order.map((p) => p.id) }, from, base.departAt);
  return {
    ...a,
    curatedId: null,
    untimed: true,
    region: place.region,
    style: first?.style || a.difficulty,
    duration: first?.duration || a.duration,
    fit: { fits: true, reason: 'time', overMinutes: 0, totalMinutes: a.plan.totalMinutes, suggestion: null },
  };
}
