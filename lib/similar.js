// "לא נמצאה הרפתקה" – ותמיד יש המלצה: ההרפתקה הכי דומה למה שביקשו.
// משנים כמה שפחות: קודם סגנון קל יותר, זמן שכן או סוגי מקומות אחרים, אחר כך אזור סמוך, ורק בסוף אזור רחוק.
import { REGIONS, areaOf, inRegion } from './regions.js';
import { DURATIONS, STYLES, SHORT, normalizeDuration, styleFrom } from './adventure.js';
import { formatMinutes, hasCoords } from './travel.js';

const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * 0.85) * 111;
const centerOf = (places, r) => {
  const ps = places.filter((p) => p.region === r && hasCoords(p));
  return ps.length ? { lat: ps.reduce((n, p) => n + p.lat, 0) / ps.length, lng: ps.reduce((n, p) => n + p.lng, 0) / ps.length } : null;
};
export const keyOf = (a) => a.stops.map((s) => s.id).sort().join(',');
const inTime = (a) => !!a.stops?.length && !!a.fit?.fits;

// build(choice) – בונה הרפתקה (findAdventure עם כל ההגדרות של הטיול, בלי מקומות מסוכנים).
// regions – האזורים שביקשו (אחד, או כל תתי-האזורים). oneWay – טיול לנקודת סיום אחרת: אין אזור.
// timeFirst – האזור רחוק מדי לזמן שבחרו: שומרים על הזמן, ומחפשים אזור קרוב יותר.
// מחזיר עד count הרפתקאות: [{ a, diffs }], הכי דומה קודם. diffs – מה שונה ממה שביקשו
export function similarAdventures({ places, choice, regions = [], count = 1, oneWay = false, timeFirst = false, skip = [], dead = new Set(), build }) {
  const wanted = {
    duration: DURATIONS.includes(normalizeDuration(choice.duration)) ? normalizeDuration(choice.duration) : 'חצי יום',
    style: styleFrom(choice.style, choice.level) || 'קצת מזיעים',
    types: choice.types || [],
  };
  const asked = regions.filter(Boolean);
  const from = asked.map((r) => centerOf(places, r)).find(Boolean) || choice.origin || null;
  // האזורים: מה שביקשו, אחר כך הסמוכים באותו חלק של הארץ, ואז השאר – הקרובים קודם
  const withPlaces = REGIONS.filter((r) => places.some((p) => p.region === r));
  const dist = (r, to) => (to && centerOf(places, r) ? km(to, centerOf(places, r)) : 0);
  const areas = new Set(asked.map(areaOf));
  const others = withPlaces.filter((r) => !asked.includes(r));
  const near = others.filter((r) => areas.has(areaOf(r))).sort((a, b) => dist(a, from) - dist(b, from));
  const far = others.filter((r) => !near.includes(r)).sort((a, b) => dist(a, choice.origin || from) - dist(b, choice.origin || from));
  const where = oneWay
    ? [{ region: null, cost: 0 }, { region: null, corridorKm: 40, cost: 3 }]
    : [
        ...withPlaces.filter((r) => asked.includes(r)).map((region) => ({ region, cost: 0 })),
        ...near.map((region, i) => ({ region, cost: 4 + i * 0.4 })),
        ...far.map((region, i) => ({ region, cost: asked.length ? 8 + i * 0.3 : i * 0.3 })),
      ];
  const di = DURATIONS.indexOf(wanted.duration);
  const si = STYLES.indexOf(wanted.style);
  const specs = [];
  for (const w of where)
    for (const [i, duration] of DURATIONS.entries())
      for (const [j, style] of STYLES.entries())
        for (const types of wanted.types.length ? [wanted.types, []] : [[]])
          for (const visited of choice.exclude?.length ? [false, true] : [false])
            specs.push({
              ...w, duration, style, types, visited,
              // סגנון קשה יותר ממה שביקשו, ומקומות שכבר היו בהם – רק כשאין ברירה
              cost: w.cost + Math.abs(i - di) * (timeFirst ? 12 : 2.5) + (j < si ? (si - j) * 2 : (j - si) * 9) + (wanted.types.length && !types.length ? 2.2 : 0) + (visited ? 25 : 0),
            });
  specs.sort((a, b) => a.cost - b.cost);

  const make = (s) => build({
    ...choice, mode: 'custom', placeId: null, untimed: false, level: null, region: s.region, duration: s.duration, style: s.style, types: s.types,
    exclude: s.visited ? [] : choice.exclude, noSuggestion: true, noFallback: true, ...(s.corridorKm ? { corridorKm: s.corridorKm } : null),
  });
  const describe = (a, s) => {
    const seen = new Set(choice.exclude || []);
    return [
      !oneWay && asked.length && !asked.includes(a.region) ? `${inRegion(a.region)}${near.includes(a.region) ? ' (אזור סמוך)' : ''}` : null,
      s.duration !== wanted.duration ? (s.duration === SHORT ? s.duration : `הרפתקה של ${s.duration}`) : null,
      a.style !== wanted.style ? `בסגנון "${a.style}"` : null,
      wanted.types.length && a.stops.some((x) => !wanted.types.includes(x.type)) ? 'עם סוגי מקומות אחרים' : null,
      s.visited && a.stops.some((x) => seen.has(x.id)) ? 'עם מקומות שכבר הייתם בהם' : null,
    ].filter(Boolean);
  };

  const out = [];
  const have = new Set(skip); // skip: צירופים שכבר נפסלו (keyOf)
  const usedStops = new Set();
  let shortest = null; // אם שום דבר לא נכנס בזמן: ההרפתקה הכי קצרה מכולן
  for (const s of specs) {
    if (out.length >= count) break;
    const sig = [s.region, s.corridorKm, s.duration, s.style, s.types.length, s.visited].join('|');
    if (dead.has(sig)) continue; // כבר ניסינו, וקצר יותר בטח לא יעזור
    const a = make(s);
    if (!inTime(a)) dead.add(sig);
    if (!a.stops?.length) continue;
    if (have.has(keyOf(a))) continue;
    if (!inTime(a)) {
      if (!shortest || a.plan.totalMinutes < shortest.a.plan.totalMinutes) shortest = { a, s };
      continue;
    }
    // כמה המלצות: שונות באמת זו מזו (לא אותו מקום ראשי)
    if (a.stops.some((x) => usedStops.has(x.id))) continue;
    have.add(keyOf(a));
    a.stops.forEach((x) => usedStops.add(x.id));
    out.push({ a, diffs: describe(a, s) });
  }
  if (!out.length && shortest) {
    const { a, s } = shortest;
    out.push({ a, diffs: [...describe(a, s).filter((d) => d !== s.duration && !d.startsWith('הרפתקה של')), `כ-${formatMinutes(a.plan.totalMinutes)} כולל נסיעות`] });
  }
  return out;
}

// ההמלצה בצורה שחלון ההודעה מציג (FitNotice / NoFreshModal)
export function asSuggestion({ a, diffs }, extra = {}) {
  return {
    kind: 'similar', region: a.region, duration: a.duration, style: a.style, level: a.style,
    change: diffs.length ? `מה שונה: ${diffs.join(' · ')}` : '',
    title: a.title, totalMinutes: a.plan?.origin ? a.plan.totalMinutes : a.totalMinutes, stops: a.stops.length,
    stopIds: a.stops.map((x) => x.id), names: a.stops.map((x) => x.name), canAddMore: a.canAddMore, ...extra,
  };
}
