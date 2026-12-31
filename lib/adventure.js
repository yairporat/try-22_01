import { mapsLinkFor } from './sheet.js';
import { estimateDrive, hasCoords } from './travel.js';
import { withTraffic, breakMinutes, trafficFactor } from './traffic.js';
import { subregionsFit, sameSubregion, subregionOf } from './subregions.js';

// לוגיקת ההתאמה: מקבלת את רשימת המקומות ואת הבחירות של המשתמש,
// ומחזירה הרפתקה (רשימת תחנות מסודרת).

// האזורים (8, חלוקה חדשה) – ב-lib/regions.js. מקומות עם שם אזור ישן מקבלים את החדש לפי המיקום (lib/places.js)
import { adventureName } from './adventureNames.js';
import { OLD_TO_NEW, REGIONS, AREAS, REGION_SHAPES, areaOf, inRegion as regionIn, misplacedRegion } from './regions.js';
export { REGIONS };
// המשך הקצר: "שעתיים עד ארבע שעות" (פעם נקרא "שעתיים" – קישורים ישנים עדיין עובדים)
export const SHORT = 'שעתיים עד ארבע שעות';
export const DURATIONS = [SHORT, 'חצי יום', 'יום שלם'];
export const normalizeDuration = (d) => (d === 'שעתיים' ? SHORT : d);
export const LEVELS = ['קל', 'בינוני', 'מאתגר'];
export const TYPES = ['מעיין', 'תצפית', 'מסלול', 'היסטוריה'];
// הסוגים שאפשר לבחור בהתאמה אישית ("מה בא לכם?"). בלי בחירה – הכל
export const PICK_TYPES = ['מעיין', 'תצפית', 'מסלול'];

// סגנון ההרפתקה (במקום רמת קושי):
// ברגוע – רק מקומות קלים. קצת מזיעים – קלים, בינוניים או שילוב.
// באים לעבוד – לפחות: מקום מאתגר, או שני בינוניים. מעבר לזה אפשר להוסיף גם קלים או בינוניים.
export const STYLES = ['ברגוע', 'קצת מזיעים', 'באים לעבוד'];
const STYLE_LEVELS = { 'ברגוע': ['קל'], 'קצת מזיעים': ['קל', 'בינוני'], 'באים לעבוד': ['קל', 'בינוני', 'מאתגר'] };
// "באים לעבוד" תקין: יש מקום מאתגר, או לפחות שני בינוניים
const workOk = (stops) => stops.some((p) => p.difficulty === 'מאתגר') || stops.filter((p) => p.difficulty === 'בינוני').length >= 2;
// קישורים ישנים עם רמת קושי
const LEVEL_TO_STYLE = { 'קל': 'ברגוע', 'בינוני': 'קצת מזיעים', 'מאתגר': 'באים לעבוד' };
export const styleFrom = (style, level) => (STYLES.includes(style) ? style : LEVEL_TO_STYLE[level] || null);

// כמה דקות יש בכל משך הרפתקה
// משך: שעתיים עד 4 שעות · חצי יום 4–6 שעות · יום שלם 6–10 שעות (כולל נסיעות). המספר כאן הוא הגבול העליון
const DURATION_MINUTES = { [SHORT]: 240, 'חצי יום': 360, 'יום שלם': 600 };
// הגבול התחתון – כמה זמן ההרפתקה צריכה למלא לפחות (לבחירת מספר התחנות)
const DURATION_MIN = { [SHORT]: 120, 'חצי יום': 240, 'יום שלם': 360 };
// בכמה דקות לקצר את ההרפתקה: זמני הנסיעה האמיתיים יצאו ארוכים מההערכה, ובונים שוב בתוך פחות זמן (choice.slack)
let SLACK = 0;
const limitOf = (duration) => DURATION_MINUTES[duration] - SLACK;
export const durationLimit = (d) => DURATION_MINUTES[normalizeDuration(d)] || null;
// זמן נסיעה בין תחנות כשאין מיקום מדויק לאחת מהן
const TRAVEL_MINUTES = 25;
// זמן לחנות ולהגיע מהרכב לתחנה
const PARK_MINUTES = 5;

// מקום בלי מיקום מדויק נחשב כאילו הוא במרכז האזור שלו (לפי המקומות האחרים באזור)
let CENTROIDS = {};
function setCentroids(places) {
  CENTROIDS = {};
  for (const r of REGIONS) {
    const pts = places.filter((p) => p.region === r && hasCoords(p));
    if (pts.length) CENTROIDS[r] = { lat: pts.reduce((n, p) => n + p.lat, 0) / pts.length, lng: pts.reduce((n, p) => n + p.lng, 0) / pts.length };
  }
}
const where = (p) => (hasCoords(p) ? p : (p && CENTROIDS[p.region]) || null);

// שעת היציאה: לפיה מחושבים הפקקים בכל קטע נסיעה (קטע שמתחיל שעתיים אחרי היציאה – לפי השעה שלו)
let DEPART = new Date();
// נקודת הסיום של הטיול, אם היא לא נקודת היציאה (טיול בכיוון אחד). null = חוזרים לנקודת היציאה
let END = null;
export function setTripEnd(end) {
  END = hasCoords(end) ? end : null;
}
const endOf = (origin) => END || origin;
// טיול בכיוון אחד: בכמה ק"מ המקום מאריך את הדרך מנקודת היציאה לנקודת הסיום (0 = ממש על הדרך)
// טיול בכיוון אחד: תחנות רק באזורים שעוברים בהם – עד ~12 ק"מ הארכה של הדרך (בערך 10–15 דקות)
let CORRIDOR_KM = 12; // אם אין כלום – מרחיבים קצת (עד 20)
const inCorridor = (origin, p) => !END || !hasCoords(origin) || (hasCoords(p) && endDetour(origin, p) <= CORRIDOR_KM); // בלי מיקום מדויק – אי אפשר לדעת אם על הדרך
// טיול בכיוון אחד: בכמה דקות הנסיעה (בלי הביקורים) ארוכה מנסיעה ישירה לנקודת הסיום – כמה שפחות עיקופים
function oneWayExtra(stops, origin) {
  if (!END || !hasCoords(origin) || !stops.length) return 0;
  const ordered = orderByRoute(stops, origin);
  const pts = [origin, ...ordered.map(where), END];
  let drive = 0;
  for (let i = 1; i < pts.length; i++) drive += estimateDrive(pts[i - 1], pts[i]).minutes;
  return Math.max(0, drive - estimateDrive(origin, END).minutes) + (clusterCount(stops) - 1) * 15;
}
// טיול בכיוון אחד: כמה "אזורי עצירה" יש – קבוצות של תחנות קרובות זו לזו (עד ~20 דק' נסיעה)
function clusterCount(stops) {
  const groups = [];
  for (const p of stops) {
    const g = groups.find((grp) => grp.some((q) => estimateDrive(where(q), where(p)).minutes <= MAX_HOP_MIN));
    if (g) g.push(p);
    else groups.push([p]);
  }
  return groups.length;
}
function endDetour(origin, p) {
  const P = where(p);
  if (!END || !hasCoords(origin) || !P) return 0;
  // יש את הדרך האמיתית הכי מהירה (גוגל, עם פקקים): כמה צריך לסטות ממנה – הלוך וחזור אל המקום
  if (PATH) return 2 * distanceToPath(P);
  return Math.max(0, distanceKm(origin, P) + distanceKm(P, END) - distanceKm(origin, END));
}

// הדרך הכי מהירה בטיול בכיוון אחד (נקודות לאורך הכביש, מגוגל). בלי – קו ישר
let PATH = null;
export function setTripPath(points) {
  if (!Array.isArray(points) || points.length < 2) {
    PATH = null;
    return;
  }
  const step = Math.max(1, Math.ceil(points.length / 400));
  PATH = points.filter((_, i) => i % step === 0 || i === points.length - 1);
}
// מרחק (ק"מ) מנקודה אל הדרך
function distanceToPath(P) {
  const kx = 111 * Math.cos((P.lat * Math.PI) / 180), ky = 111;
  let best = Infinity;
  for (let i = 1; i < PATH.length; i++) {
    const ax = (PATH[i - 1].lng - P.lng) * kx, ay = (PATH[i - 1].lat - P.lat) * ky;
    const bx = (PATH[i].lng - P.lng) * kx, by = (PATH[i].lat - P.lat) * ky;
    const dx = bx - ax, dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
// מה שנלמד מהמשוב של המטיילים (lib/learning.js): בונוס/קנס למקומות, לזוגות מקומות ולשילובי סוגים
let LEARN = null;
export function setLearning(l) {
  LEARN = l || null;
}
// מקום רחוק (מעל שעה נסיעה מנקודת היציאה): גם מה שאמרו על "האם הנסיעה הייתה שווה"
let ORIGIN_NOW = null;
const placeBonus = (p) => (LEARN?.places?.[p.id]?.bonus || 0) + (LEARN?.far?.[p.id] && ORIGIN_NOW && estimateDrive(ORIGIN_NOW, where(p) || p).minutes > 60 ? LEARN.far[p.id].bonus : 0);
const pairBonus = (a, b) => LEARN?.pairs?.[[a.id, b.id].sort().join('|')]?.bonus || 0;
function comboBonus(stops) {
  if (!LEARN || !stops.length) return 0;
  const types = [...new Set(stops.map((p) => p.type))].sort().join('+');
  let pairs = 0;
  for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) pairs += pairBonus(stops[i], stops[j]);
  return stops.reduce((n, p) => n + placeBonus(p), 0) + pairs + (LEARN.combos?.[types]?.bonus || 0);
}
const clockAt = (offsetMinutes = 0) => new Date(DEPART.getTime() + offsetMinutes * 60000);

// זמן נסיעה משוער בין שתי נקודות (בדקות), כולל העומס הצפוי
// offset: כמה דקות אחרי היציאה מתחילים את הקטע הזה
function legMinutes(a, b, offset = 0) {
  const A = where(a), B = where(b);
  if (!A || !B) return withTraffic(TRAVEL_MINUTES, clockAt(offset));
  return withTraffic(estimateDrive(A, B).minutes, clockAt(offset)) + PARK_MINUTES;
}
function leg(a, b, offset = 0) {
  const A = where(a), B = where(b);
  const when = clockAt(offset);
  if (!A || !B) return { minutes: withTraffic(TRAVEL_MINUTES, when), km: null, estimated: true, traffic: trafficFactor(when) > 1 };
  const d = estimateDrive(A, B);
  const free = d.minutes;
  const busy = withTraffic(free, when);
  // כשאחת הנקודות בלי מיקום מדויק – לא מציגים מרחק
  const exact = hasCoords(a) && hasCoords(b);
  return { minutes: busy + PARK_MINUTES, km: exact ? Math.round(d.km * 10) / 10 : null, estimated: true, trafficMinutes: busy - free, at: when.toISOString() };
}
const MAX_STOPS = 5;

const TYPE_WORDS = { 'מעיין': 'מעיינות', 'תצפית': 'תצפיות', 'מסלול': 'מסלולים', 'היסטוריה': 'היסטוריה' };

// כמה דקות מעבר לזמן שבחרו עוד נחשבות "מתאים"
const FIT_TOLERANCE = 15;
// תחנות באותה הרפתקה: עד 20 דקות נסיעה מתחנה אחרת (או על הדרך מנקודת היציאה) – לא נוסעים עוד 45 דקות אחרי המסלול בשביל מעיין
const MAX_HOP_MIN = 20;
// שילוב של אזורים סמוכים שלא הצליח במרחקים הרגילים (lib/blend.js): מרחק כפול, ועד 35 דקות בין תחנות
let WIDE = false;
// לא נוסעים הרבה בשביל מקום אחד: תחנה יחידה שהנסיעה אליה מעל שעה – תמיד מצרפים לה עוד מקום
const LONELY_DRIVE_MIN = 60;
const COMPANION_TRY_MIN = 30; // מעל חצי שעה נסיעה לתחנה יחידה – מנסים לצרף עוד מקום (אם נכנס בזמן, גם בחריגה קטנה)
const COMPANION_DETOUR_KM = 5; // "על הדרך": עיקוף קטן מהדרך הכי מהירה (בערך 5–7 דקות)
// מקום נוסף לתחנה יחידה רחוקה: באזור (עד 20 דק' נסיעה ממנה) או על הדרך אליה. הכי קרוב, ועדיף מסוג אחר
function findCompanion(places, A0, origin, { allowed, typeOk, exclude }) {
  // תחנה בלי מיקום מדויק – לפי מרכז האזור שלה
  const A = hasCoords(A0) ? A0 : CENTROIDS[A0.region] ? { ...A0, ...CENTROIDS[A0.region] } : null;
  if (!A || !hasCoords(A)) return null;
  const base = distanceKm(origin, A);
  let best = null;
  for (const p of places) {
    if (p.id === A.id || !hasCoords(p) || !allowed.includes(p.difficulty) || !typeOk(p) || p.hidden) continue;
    if (exclude.has(p.id)) continue; // "רק מקומות שלא הייתי בהם" – אף פעם לא מקום שכבר ביקרו בו
    if (!inCorridor(origin, p)) continue; // טיול בכיוון אחד: רק לאורך הדרך
    if (isHeavy(p) && isHeavy(A)) continue;
    if (p.type === 'מסלול' && A.type === 'מסלול') continue;
    const near = estimateDrive(A, p).minutes <= MAX_HOP_MIN;
    const detour = distanceKm(origin, p) + distanceKm(p, A) - base;
    if (!near && detour > COMPANION_DETOUR_KM) continue;
    if (!near && (!pastFirstThird(origin, p, A) || detourMin(origin, p, A) > MAX_WAY_DETOUR_MIN)) continue; // לא עוצרים בשליש הראשון של הנסיעה
    const score = (p.type !== A.type ? 3 : 0) + (exclude.has(p.id) ? -2 : 0) - (near ? distanceKm(A, p) : detour) / 4 + (p.recommended ? 0.5 : 0);
    if (!best || score > best.score) best = { p, score };
  }
  return best?.p || null;
}
// בכמה דקות נסיעה מקום מאריך את הדרך מ-a אל b (סטייה מהדרך הכי מהירה)
const MAX_WAY_DETOUR_MIN = 10;
const detourMin = (a, p, b) => estimateDrive(a, p).minutes + estimateDrive(p, b).minutes - estimateDrive(a, b).minutes;
// עצירה בדרך אל התחנה הראשית – לא בשליש הראשון של הנסיעה (לא עוצרים כמעט מיד אחרי שיצאנו)
function pastFirstThird(origin, p, target) {
  if (!hasCoords(origin) || !hasCoords(p) || !target) return true;
  return estimateDrive(origin, p).minutes >= estimateDrive(origin, target).minutes / 3;
}
function tooFarFrom(p, list) {
  if (!hasCoords(p)) return false;
  const ref = list.filter(hasCoords);
  return ref.length > 0 && Math.min(...ref.map((q) => estimateDrive(q, p).minutes)) > (WIDE ? 35 : MAX_HOP_MIN);
}

const shapeCenter = (r) => {
  const pts = REGION_SHAPES[r];
  return pts ? { lat: pts.reduce((n, p) => n + p[0], 0) / pts.length, lng: pts.reduce((n, p) => n + p[1], 0) / pts.length } : null;
};

// דקות → "כ-7 שעות וחצי" / "40 דק'" (לחלון "לא נמצאה הרפתקה")
function minutesText(m) {
  const h = Math.floor(m / 60), r = Math.round((m % 60) / 15) * 15;
  if (!h) return `${Math.round(m)} דק'`;
  const hours = h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
  return r === 0 ? hours : r === 30 ? `${hours} וחצי` : r === 60 ? minutesText((h + 1) * 60) : `${hours} ו-${r} דק'`;
}

// למה לא נמצאה הרפתקה – הסיבה הראשונה שנכונה, לפי הסדר: אין מקומות → אין בסגנון → אין בסוגים → רחוק → ארוך מדי
function whyNoFit({ places, region, oneWay, origin, style, allowed, wantTypes, typeOk, fresh, start, work, far, lonelyFar, ordered, over, duration, limit, plan }) {
  if (start) return null;
  const where = oneWay ? 'לאורך הדרך' : regionIn(region);
  const here = places.filter((p) => (oneWay ? inCorridor(origin, p) : p.region === region));
  if (!here.length) return `עוד אין מקומות ${where}.`;
  const inStyle = here.filter((p) => allowed.includes(p.difficulty));
  if (!inStyle.length) return `אין ${where} מקומות שמתאימים לסגנון "${style}".`;
  if (wantTypes.length && !inStyle.some(typeOk)) return `אין ${where} ${wantTypes.map((t) => TYPE_WORDS[t]).join(' או ')} בסגנון "${style}".`;
  if (work && !workOk(fresh)) return `אין ${where} מקום מאתגר (או שני מקומות בינוניים) שמתאים לבחירה ושעוד לא ביקרתם בו.`;
  if (far && !lonelyFar) return `הנסיעה ${oneWay ? 'בדרך' : `ל${region.startsWith('ה') ? region.slice(1) : region}`} וחזרה ארוכה מדי ל${duration}.`;
  if (lonelyFar) return `${where} נכנס ב${duration} רק מקום אחד, והוא רחוק מדי בשביל לנסוע רק אליו (ואין לידו עוד מקום מתאים).`;
  if (work && ordered.length && !workOk(ordered)) return `מקום מאתגר ${where} לא נכנס ב${duration} יחד עם הנסיעות.`;
  if (ordered.length && over > 0)
    return `ההרפתקה הכי קצרה שמצאנו ${where} יוצאת כ-${minutesText(plan.totalMinutes)} כולל נסיעות ופקקים – יותר מ${duration} (עד ${minutesText(limit)}).`;
  return `לא מצאנו ${where} שילוב מקומות שמתאים לסגנון "${style}" ול${duration}.`;
}

// חלופה כשאין הרפתקה מתאימה (גם לא בסגנון אחד פחות – זה נוסה קודם, styleFallback):
// 1. אותו אזור, משך זמן שכן – קצת יותר או קצת פחות – באותו סגנון
// 2. אותו דבר בסגנון אחד פחות
// 3. אזור אחר, הקרוב ביותר שבו יש הרפתקה מתאימה
// בכל שלב בונים כמה אפשרויות ובוחרים אחת באקראי, ולא את אותו שילוב תחנות של ההרפתקה הנוכחית.
// (האזור רחוק מדי לזמן – הזמן קודם: ישר לאזור קרוב יותר אליכם, בלי להציע זמן ארוך יותר באותו אזור)
function suggestAlternative(places, { region, duration, style, origin, placeId, departAt, exclude, types, avoid = [], far }, random) {
  // האזור רחוק: קודם אזור אחר שההרפתקה בו באמת נכנסת בזמן. אם אין כזה – ממשיכים לזמן אחר באותו אזור
  if (far && !END) {
    const c = suggestCloser(places, { region, duration, style, origin, departAt, exclude, types }, random);
    if (c?.fits) return c;
  }
  const avoidKey = [...avoid].sort().join('+');
  // סדר החלופות (אחרי שכבר ניסו סגנון אחד פחות): משך זמן אחר – קצת יותר או קצת פחות – באותו אזור,
  // קודם בסגנון שבחרו ואז בסגנון אחד פחות. ואם אין – אזור אחר (suggestCloser)
  const easier = STYLES.slice(Math.max(0, STYLES.indexOf(style) - 1), STYLES.indexOf(style));
  const i = DURATIONS.indexOf(duration);
  // משך קרוב קודם (קצת יותר, קצת פחות), ואם אין – גם רחוק יותר
  const others = [DURATIONS[i + 1], DURATIONS[i - 1], DURATIONS[i + 2], DURATIONS[i - 2]].filter(Boolean);
  const tiers = [
    others.map((d) => ({ kind: 'duration', region, duration: d, style })),
    easier.flatMap((st) => others.map((d) => ({ kind: 'duration', region, duration: d, style: st }))),
  ];
  for (const tier of tiers) {
    const found = [];
    for (const c of tier) {
      for (let k = 0; k < 3 && found.length < 4; k++) {
        const a = findAdventure(places, { mode: 'custom', origin, departAt, exclude, types, ...c, noSuggestion: true }, random);
        if (!a.stops.length || !a.fit.fits) break;
        const key = a.stops.map((x) => x.id).sort().join('+');
        if (key === avoidKey || found.some((f) => f.key === key)) continue;
        found.push({ c, a, key });
      }
      if (found.length >= 4) break;
    }
    if (found.length) {
      const { c, a } = found[Math.floor(random() * found.length)];
      // ההרפתקה המלאה של המשך החדש – בלי להוריד תחנות (כדי לשמור על השילוב: מעיין + תצפית וכו')
      const full = a.stops.map((x) => places.find((p) => p.id === x.id)).filter(Boolean);
      const pick = { sub: full, total: a.plan.totalMinutes };
      const sub = orderByRoute(pick.sub, origin);
      return {
        kind: c.kind,
        region: c.region,
        duration: c.duration,
        style: c.style,
        level: c.style,
        // מה שונה מהבקשה (לחלון): זמן אחר, ואולי גם סגנון קל יותר
        change: `במקום ${duration}: ${c.duration}${c.style !== style ? `, בסגנון "${c.style}"` : ''} – באותו אזור`,
        title: a.title,
        totalMinutes: pick.total,
        stops: sub.length,
        stopIds: sub.map((x) => x.id),
        names: sub.map((x) => x.name),
        canAddMore: sub.length < full.length || pick.total < DURATION_MINUTES[c.duration] - 60, // יש זמן להוסיף תחנה
      };
    }
  }
  // שום משך זמן לא מתאים – מיקום אחר רלוונטי באותו אזור (צפון/מרכז/דרום), הכי סמוך לאזור שבחרו
  // (בטיול בכיוון אחד אין "אזור אחר" – הדרך קבועה)
  if (END) return null;
  const args = { region, duration, style, origin, departAt, exclude, types };
  // אם גם באזור הסמוך לא נכנס בזמן (למשל יוצאים מאוד רחוק) – אזור שקרוב אליכם ונכנס בזמן עדיף
  const nearby = suggestCloser(places, { ...args, nearby: true }, random);
  if (nearby?.fits) return nearby;
  const closer = suggestCloser(places, args, random);
  return closer?.fits ? closer : null; // הצעה שלא נכנסת בזמן שבחרו – עדיף בלי הצעה
}

// האזור שבחרו רחוק מדי לזמן (שעתיים-ארבע / חצי יום): הרפתקה באותו זמן, באזור הקרוב ביותר שבו היא נכנסת בזמן
// nearby: לא "הכי קרוב אליכם" אלא הכי סמוך לאזור שבחרו, ורק באותו אזור גדול (גולן → אצבע הגליל, כנרת, גליל עליון...)
function suggestCloser(places, { region, duration, style, origin, departAt, exclude, types, nearby = false }, random) {
  const center = CENTROIDS[region] || shapeCenter(region); // אזור בלי מקומות בכלל – לפי הקו שלו על המפה
  const from = nearby ? center || (hasCoords(origin) ? origin : null) : hasCoords(origin) ? origin : center; // בלי נקודת יציאה – לפי האזור שבחרו
  if (!from) return null;
  const sameArea = nearby ? AREAS[areaOf(region)] || REGIONS : REGIONS;
  const near = (r) => Math.min(...places.filter((p) => p.region === r && hasCoords(p)).map((p) => distanceKm(from, p)));
  const regions = sameArea.filter((r) => r !== region && places.some((p) => p.region === r))
    .map((r) => ({ r, d: near(r) }))
    .filter((x) => Number.isFinite(x.d))
    .sort((a, b) => a.d - b.d);
  // מהאזור הקרוב ביותר: הרפתקה שנכנסת בזמן (בסגנון שבחרו, ואם אין – בסגנון קל יותר). אם בשום אזור לא נכנס – הכי קצרה מבין הקרובים
  let best = null;
  for (const { r } of regions) {
    const a = findAdventure(places, { mode: 'custom', region: r, duration, style, origin, departAt, exclude, types, noSuggestion: true }, random);
    if (!a.stops.length || a.fit.lonely) continue; // לא מקום אחד רחוק
    if (!a.fit.fits) {
      if (!best || a.plan.totalMinutes < best.plan.totalMinutes) best = a;
      continue;
    }
    best = a;
    break;
  }
  if (best) {
    const a = best;
    const r = a.region;
    return {
      kind: nearby ? 'nearby' : 'closer',
      fits: !!a.fit.fits,
      region: r,
      duration,
      style: a.style,
      level: a.style,
      change: `${nearby ? 'באזור סמוך' : hasCoords(origin) && near(r) < near(region) ? 'באזור קרוב יותר אליכם' : 'באזור אחר'}: ${r}${a.style !== style ? `, בסגנון "${a.style}"` : ''}${a.fit.fits ? '' : ` (כ-${minutesText(a.plan.totalMinutes)})`}`,
      title: a.title,
      totalMinutes: a.plan.totalMinutes,
      stops: a.stops.length,
      stopIds: a.stops.map((x) => x.id),
      names: a.stops.map((x) => x.name),
      canAddMore: a.canAddMore,
    };
  }
  return null;
}

// בודקת שהקובץ תקין. מחזירה רשימת שגיאות בעברית (ריקה אם הכל תקין).
export function validatePlaces(places, label = (i) => `מקום מספר ${i + 1}`) {
  const errors = [];
  if (!Array.isArray(places)) return ['הקובץ צריך להיות רשימה שמתחילה ב-[ ומסתיימת ב-]'];
  const ids = new Set();
  places.forEach((p, i) => {
    const where = `${label(i)}${p && p.name ? ` (${p.name})` : ''}`;
    if (!p || typeof p !== 'object') return errors.push(`${where}: לא מקום תקין`);
    if (!p.id) errors.push(`${where}: חסר מזהה`);
    else if (ids.has(p.id)) errors.push(`${where}: המזהה "${p.id}" כבר קיים בשורה אחרת`);
    ids.add(p.id);
    if (!p.name) errors.push(`${where}: חסר שם המקום`);
    // אזור ישן בגיליון ("מרכז", "שפלה"...) תקין – הוא מומר לאזור מהרשימה לפי המיקום
    if (!REGIONS.includes(OLD_TO_NEW[p.region] || p.region)) errors.push(`${where}: אזור צריך להיות אחד מ: ${REGIONS.join(', ')}`);
    if (!TYPES.includes(p.type)) errors.push(`${where}: סוג צריך להיות אחד מ: ${TYPES.join(', ')}`);
    if (!LEVELS.includes(p.difficulty)) errors.push(`${where}: רמת קושי צריכה להיות אחד מ: ${LEVELS.join(', ')}`);
    if (!(p.visitMinutes > 0)) errors.push(`${where}: זמן ביקור צריך להיות מספר דקות, למשל 60`);
    if (!p.location) errors.push(`${where}: חסר מיקום בגוגל מפס (הדביקו קישור שיתוף מגוגל מפס, או כתבו שם מקום או כתובת)`);
  });
  return errors;
}

function distanceKm(a, b) {
  // מקום שלא הצלחנו לזהות את המיקום שלו נשלח לסוף המסלול
  if (!a || !b || typeof a.lat !== 'number' || typeof b.lat !== 'number') return Infinity;
  const dLat = (a.lat - b.lat) * 111;
  const dLng = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// מסדרת את התחנות כך שכל תחנה היא הקרובה ביותר לקודמת.
// עם נקודת יציאה (origin) – מתחילים בתחנה הקרובה אליה.
function orderByRoute(stops, origin = null) {
  if (stops.length < 2) return stops;
  // טיול בכיוון אחד: התחנות לפי ההתקדמות בדרך מנקודת היציאה לנקודת הסיום
  if (hasCoords(origin) && END) {
    const dx = END.lng - origin.lng;
    const dy = END.lat - origin.lat;
    const len = dx * dx + dy * dy || 1;
    const t = (p) => { const w = where(p); return ((w.lng - origin.lng) * dx + (w.lat - origin.lat) * dy) / len; };
    return [...stops].sort((a, b) => t(a) - t(b));
  }
  const left = [...stops];
  if (hasCoords(origin)) left.sort((a, b) => distanceKm(origin, where(a)) - distanceKm(origin, where(b)) || 0);
  const route = [left.shift()];
  while (left.length) {
    const last = route[route.length - 1];
    left.sort((a, b) => distanceKm(where(last), where(a)) - distanceKm(where(last), where(b)) || 0);
    route.push(left.shift());
  }
  return route;
}

// ---- הרכבת הרפתקה מאוזנת וזורמת ----
// "כבדה" = מסלול ארוך או תחנה מאתגרת. בהרפתקה אחת יש לכל היותר אחת כזו.
const isHeavy = (p) => p.difficulty === 'מאתגר' || (p.type === 'מסלול' && p.visitMinutes >= 90) || p.visitMinutes >= 150;
// כמה רחוק מותר להתרחק מהתחנה הראשונה, וכמה רחוקה יכולה להיות קפיצה בין תחנות (ק"מ, קו אווירי)
const SPAN_KM = { [SHORT]: 8, 'חצי יום': 14, 'יום שלם': 20 };
const HOP_KM = { [SHORT]: 6, 'חצי יום': 10, 'יום שלם': 15 };
// תחנה "על הדרך" מנקודת היציאה לתחנה הראשונה: עיקוף של עד כמה ק"מ
const DETOUR_KM = 4; // בערך 5–7 דקות סטייה מהדרך הכי מהירה

// בונה הרפתקה מתחנה ראשונה אחת: מוסיפים כל פעם את התחנה הטובה ביותר שעוד נכנסת בזמן –
// סוג שעוד אין (מעיין, תצפית, מסלול...), קרובה לתחנות שכבר נבחרו או על הדרך, ובלי שתי תחנות כבדות.
function buildFrom(anchor, { pool, budget, duration, style, region, origin, roundTrip, random, target = MAX_STOPS, pickRandom = false, distinctTypes = false, preferMedium = true }) {
  const stops = [anchor];
  let used = anchor.visitMinutes + roundTrip(anchor);
  const A = where(anchor);
  const base = origin && A ? distanceKm(origin, A) : null;
  const typeCount = (t) => stops.filter((x) => x.type === t).length;

  for (;;) {
    if (stops.length >= Math.min(MAX_STOPS, target)) break;
    let best = null;
    const options = [];
    for (const p of pool) {
      if (stops.includes(p)) continue;
      if (isHeavy(p) && stops.some(isHeavy)) continue; // לא שני מסלולים ארוכים/מאתגרים
      if (typeCount(p.type) >= 2) continue;
      if (p.type === 'מסלול' && typeCount('מסלול')) continue; // אף פעם לא שני מסלולים באותה הרפתקה
      if (distinctTypes && typeCount(p.type)) continue; // "הפתע אותי": כל תחנה מסוג אחר
      const P = where(p);
      const nearest = Math.min(...stops.map((q) => distanceKm(where(q), P)));
      const fromAnchor = A && P ? distanceKm(A, P) : 0;
      // זרימה: קרוב לתחנות שכבר נבחרו ובתוך האזור של ההרפתקה, או על הדרך מנקודת היציאה
      // (בטיול בכיוון אחד – גם על הדרך לנקודת הסיום)
      // על הדרך = סטייה קטנה מהדרך אל התחנה הראשית, ולא בשליש הראשון של הנסיעה
      const onTheWay = END ? inCorridor(origin, p) : base !== null && P && hasCoords(p) ? distanceKm(origin, P) + distanceKm(P, A) - base <= DETOUR_KM && detourMin(origin, P, A) <= MAX_WAY_DETOUR_MIN && pastFirstThird(origin, p, A) : false;
      if (END && !onTheWay) continue; // טיול בכיוון אחד: רק לאורך הדרך
      // ...ומרוכז: עד 2 אזורי עצירה ועד 2 אזורים – לא תחנה פה, תחנה שם ותחנה במקום שלישי
      if (END && (clusterCount([...stops, p]) > 2 || new Set([...stops, p].map((q) => q.region)).size > 2)) continue;
      // מחוץ לאזור שנבחר – רק אם המקום על הדרך מנקודת היציאה
      if (p.region !== region && !onTheWay) continue;
      // מקום שסומן "צריך לבוא עם עוד תחנה" – מוסיפים לו תחנה גם אם זה עובר את הזמן, ובמרחק קצת יותר גדול
      const mustPair = stops.length === 1 && anchor.needsMore;
      if (!onTheWay && !mustPair && (nearest > HOP_KM[duration] * (WIDE ? 2 : 1) || fromAnchor > SPAN_KM[duration] * (WIDE ? 2 : 1))) continue;
      if (mustPair && nearest > 35) continue; // גם להשלמה – לא רחוק מדי
      // באותו מרחב: עד 20 דקות נסיעה מהתחנה הראשית עצמה (לא שרשרת – תחנה ליד תחנה ליד תחנה)
      if (!onTheWay && tooFarFrom(p, [anchor])) continue;
      // תת-אזורים: רק אם המקום באותו תת-אזור או בתת-אזור צמוד לכל אחת מהתחנות שכבר נבחרו
      if (!WIDE && !stops.every((q) => subregionsFit(q, p))) continue;
      const travel = Math.min(...stops.map((q) => legMinutes(q, p, used)));
      const cost = p.visitMinutes + travel;
      if (used + cost > budget && !mustPair) continue;
      const score =
        (typeCount(p.type) ? -2 : 3) + // גיוון: סוג חדש עדיף
        // "קצת מזיעים": כל פעם שילוב אחר – פעם קל ובינוני, פעם רק קלים
        (style === 'קצת מזיעים' ? (preferMedium ? (p.difficulty === 'בינוני' && !stops.some((x) => x.difficulty === 'בינוני') ? 1.5 : 0) : p.difficulty === 'קל' ? 1.5 : 0) : 0) +
        // "באים לעבוד" שעוד לא תקין (אין מאתגר ואין שני בינוניים): קודם משלימים בבינוני/מאתגר
        (style === 'באים לעבוד' && !workOk(stops) && p.difficulty !== 'קל' ? 4 : 0) +
        (p.region === region ? 1 : 0) + // עדיף בתוך האזור
        (sameSubregion(anchor, p) ? 1 : 0) + // עדיף באותו תת-אזור
        (p.recommended ? 0.5 : 0) +
        // נלמד מהמשוב: מקום שאהבו, ושילוב עם התחנות שכבר נבחרו שעבד טוב
        placeBonus(p) * 1.5 +
        stops.reduce((n, q) => n + pairBonus(q, p), 0) -
        (END ? endDetour(origin, p) / 3 + nearest / 4 : 0) - // טיול בכיוון אחד: כמה שפחות מאריך את הדרך, וקרוב לתחנות שכבר נבחרו
        (hasCoords(p) ? 0 : 1.5) - // בלי מיקום מדויק אי אפשר לדעת אם הוא על הדרך – פחות עדיף
        nearest / 6 + // קרוב עדיף
        random() * 0.8; // קצת אקראיות, כדי לגוון
      options.push({ p, score, cost });
      if (!best || score > best.score) best = { p, score, cost };
    }
    if (!best) break;
    // ב"הפתע אותי": בחירה אקראית משוקללת מבין האפשרויות הטובות, ולא תמיד הטובה ביותר
    if (pickRandom) best = weightedPick(options.sort((a, b) => b.score - a.score).slice(0, 5), random);
    stops.push(best.p);
    used += best.cost;
  }
  const types = new Set(stops.map((x) => x.type)).size;
  // מקום שצריך לבוא עם עוד תחנה ונשאר לבד – הרפתקה פחות טובה
  const lonely = stops.length === 1 && anchor.needsMore ? 10 : 0;
  return { stops, score: types * 2 + stops.length + Math.min(used / budget, 1) * 2 - lonely };
}

// בחירה אקראית לפי משקל (ציון גבוה = סיכוי גבוה יותר)
function weightedPick(options, random) {
  if (!options.length) return null;
  const min = Math.min(...options.map((o) => o.score));
  const w = options.map((o) => o.score - min + 1);
  let r = random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= w[i];
    if (r <= 0) return options[i];
  }
  return options[options.length - 1];
}

// מנסים כמה תחנות פתיחה שונות ובוחרים את ההרפתקה הטובה ביותר (מגוונת, מלאה וזורמת)
function pickStops({ ranked, anchorPool, extra = [], start, budget, duration, style, region, origin, roundTrip, random, target = MAX_STOPS, minStops = 1 }) {
  const pool = [...(start ? [start] : []), ...ranked, ...extra];
  const ctx = { pool, budget, duration, style, region, origin, roundTrip, random, target, preferMedium: random() < 0.5 };
  if (start) return buildFrom(start, ctx).stops;
  let anchors = (anchorPool || ranked).filter((p) => p.visitMinutes + roundTrip(p) <= budget);
  // שעתיים עד ארבע שעות: מתחילים מהמקומות הכי קרובים לנקודת היציאה
  const nearFirst = duration === SHORT && origin;
  // מקומות שהמטיילים אהבו – יותר סיכוי להיות המקום המרכזי של ההרפתקה (עם אקראיות, כדי לגוון)
  if (LEARN) anchors = anchors.map((p) => ({ p, k: placeBonus(p) * 1.5 + random() * 2 })).sort((a, b) => b.k - a.k).map((x) => x.p);
  // טיול בכיוון אחד: המקום המרכזי – כמה שיותר קרוב לדרך מנקודת היציאה לנקודת הסיום
  if (END && hasCoords(origin)) anchors = anchors.map((p) => ({ p, k: endDetour(origin, p) + random() * 6 })).sort((a, b) => a.k - b.k).map((x) => x.p);
  anchors = nearFirst ? [...anchors].sort((a, b) => roundTrip(a) - roundTrip(b)).slice(0, 4) : anchors.slice(0, 8);
  const limit = limitOf(duration);
  let best = null;
  for (const a of anchors) {
    const r = buildFrom(a, ctx);
    // מה שבאמת ייכנס בזמן אחרי סידור המסלול: הרפתקה שנכנסת עדיפה, וכמה שיותר קרובה לזמן שבחרו
    const kept = trimToFit(r.stops, origin, limit);
    const plan = planFor(orderByRoute(kept, origin), origin);
    const total = plan.totalMinutes;
    const fits = total <= limit + FIT_TOLERANCE;
    // פחות תחנות מהמינימום לסגנון (למשל "באים לעבוד" עם תחנה אחת) – פחות טוב
    const badWork = style === 'באים לעבוד' && !workOk(kept); // לא תקין ב"באים לעבוד"
    const score = r.score + (fits ? 6 : -6) - Math.abs(limit - total) / 90 - (kept.length < minStops ? 5 : 0) - (badWork ? 30 : 0) - (nearFirst ? roundTrip(a) / 20 : 0) + comboBonus(kept) * 1.5 - (END ? oneWayExtra(kept, origin) / 8 : driveOver(plan) / 40); // (ויותר נסיעה מזמן במקומות – פחות טוב) + מה שנלמד מהמשוב, - הארכת הדרך בטיול בכיוון אחד
    if (!best || score > best.score) best = { stops: kept, score };
  }
  return best ? best.stops : [];
}

// בכמה דקות הנסיעה (הלוך, בין התחנות וחזור) ארוכה מהזמן במקומות עצמם
export const driveOver = (plan) => Math.max(0, (plan?.outsideMinutes || 0) + (plan?.betweenMinutes || 0) - (plan?.visitMinutes || 0));

// כמה ההרפתקה רחוקה ממה שרצינו (בדקות): יותר מדי נסיעה, או קצרה מהזמן שבחרו
export const misfit = (plan, duration) => driveOver(plan) + Math.max(0, (DURATION_MIN[normalizeDuration(duration)] || 0) - (plan?.totalMinutes || 0));

// הרפתקה קצרה מהזמן שבחרו, או שיש בה יותר נסיעה מזמן במקומות: מוסיפים תחנות קרובות כל עוד נכנסים בזמן
const FILL_STOPS = 4;
function fillTime(places, stops, { duration, style, region, origin, exclude, types }, random) {
  const tried = [];
  let anyRegion = false; // קודם באזור שבחרו, ואם אין שם עוד – מקום קרוב מעבר לגבול האזור
  for (let i = 0; i < 16 && stops.length < FILL_STOPS; i++) {
    const plan = planFor(orderByRoute(stops, origin), origin);
    // (רבע שעה מרווח: הנסיעה האמיתית יוצאת לפעמים קצרה מההערכה)
    if (plan.totalMinutes >= DURATION_MIN[duration] + 15 && !driveOver(plan)) break;
    const ids = addStop(places, { stopIds: stops.map((p) => p.id), style, region, duration, origin, exclude, tried, types, anyRegion }, random);
    if (!ids && anyRegion) break;
    if (!ids) {
      anyRegion = true;
      continue;
    }
    const extra = places.find((p) => ids.includes(p.id) && !stops.includes(p));
    if (planFor(orderByRoute([...stops, extra], origin), origin).totalMinutes <= limitOf(duration)) stops = [...stops, extra];
    else tried.push(extra.id);
  }
  return stops;
}

// מתוך תחנות של הרפתקה: השילוב (לפי סדר המסלול) שהזמן שלו הכי קרוב לזמן שבחרו –
// עדיף כזה שנכנס בזמן; אם אין – הכי קצר שאפשר. ככה ההמלצה לא "מתנפחת" לשלוש תחנות בלי צורך.
function closestSubset(stops, origin, limit, avoidKey = '') {
  const n = Math.min(stops.length, 6);
  let best = null;
  for (let mask = 1; mask < 1 << n; mask++) {
    const sub = stops.filter((_, i) => mask & (1 << i));
    if (sub.length === 1 && sub[0].needsMore && stops.length > 1) continue;
    // לא ממליצים על מקום אחד שהנסיעה אליו ארוכה
    if (sub.length === 1 && stops.length > 1 && sub[0].type !== 'מסלול' && hasCoords(origin) && leg(origin, sub[0], 0).minutes > COMPANION_TRY_MIN) continue;
    if (avoidKey && sub.map((x) => x.id).sort().join('+') === avoidKey) continue; // לא אותה הרפתקה שלא התאימה
    const total = planFor(orderByRoute(sub, origin), origin).totalMinutes;
    const fits = total <= limit + FIT_TOLERANCE;
    // נכנס: כמה שיותר קרוב לזמן (מלא). לא נכנס: כמה שיותר קצר
    const score = fits ? 1000 - (limit - total) : -total;
    if (!best || score > best.score) best = { sub, total, score };
  }
  return best;
}

// אם אחרי סידור המסלול ההרפתקה יוצאת ארוכה מהזמן שבחרו – מורידים תחנות מהסוף (התחנה הראשית נשארת)
function trimToFit(stops, origin, limit) {
  const s = [...stops];
  const min = s[0]?.needsMore ? 2 : 1; // מקום שצריך לבוא עם עוד תחנה – לא נשאר לבד
  while (s.length > min && planFor(orderByRoute(s, origin), origin).totalMinutes > limit + FIT_TOLERANCE) s.pop();
  return s;
}

/**
 * בונה הרפתקה.
 * choice: { mode: 'surprise' | 'custom', region, duration, level, placeId }
 * placeId: כשבוחרים הרפתקה מומלצת – ההרפתקה תיבנה סביב המקום הזה.
 * origin: { lat, lng, label } – מאיפה יוצאים (המיקום שלי או עיר). לפיו מחושבות הנסיעות הלוך וחזור.
 */
export function findAdventure(places, choice = {}, random = Math.random) {
  let { region, placeId } = choice;
  // טיול בכיוון אחד: האזור שנבחר קודם לא משנה – התחנות לאורך הדרך
  if (END) region = null;
  CORRIDOR_KM = choice.corridorKm || 12;
  let duration = normalizeDuration(choice.duration);
  let style = styleFrom(choice.style, choice.level);
  const origin = hasCoords(choice.origin) ? choice.origin : null;
  ORIGIN_NOW = origin;
  SLACK = choice.slack || 0;
  WIDE = !!choice.wide;
  setCentroids(places);
  DEPART = choice.departAt ? new Date(choice.departAt) : new Date();

  const start = placeId ? places.find((p) => p.id === placeId) : null;
  // מזג האוויר (lib/weather.js): מקומות שלא מתאימים לתחזית של היום הזה לא נכנסים
  const avoid = new Set(choice.avoid || []);
  const stormy = avoid.size ? places.filter((p) => avoid.has(p.id) && p !== start) : [];
  const everywhere = places;
  if (stormy.length) places = places.filter((p) => !stormy.includes(p));
  if (start) {
    region = start.region;
    style = style || LEVEL_TO_STYLE[start.difficulty];
  }
  // הרפתקה ממקום מומלץ (מסך "מומלצים"): לא תלויה בזמן שבחרו במסך "הרפתקה חדשה" –
  // 2–3 תחנות באזור, בלי בדיקה אם נכנס בזמן ובלי הודעת "לא נכנס בזמן"
  const untimed = !!(choice.untimed && start && !END);
  if (untimed) duration = 'יום שלם';

  // "הפתע אותי" (בלי מקום מסוים): בחירה אקראית ומגוונת שלא חוזרת על עצמה
  if (choice.mode === 'surprise' && !start && !END) {
    const s = surprise(places, { ...choice, origin }, random);
    if (s) return s;
  }

  if (choice.mode === 'surprise' || !region) {
    let withPlaces = REGIONS.filter((r) => places.some((p) => p.region === r));
    // כשיודעים מאיפה יוצאים – מעדיפים את האזורים הקרובים
    if (origin && !region) {
      const nearest = (r) => Math.min(...places.filter((p) => p.region === r && hasCoords(p)).map((p) => distanceKm(origin, p)));
      withPlaces = [...withPlaces].sort((a, b) => nearest(a) - nearest(b)).slice(0, duration === SHORT ? 1 : 2);
    }
    region = region || withPlaces[Math.floor(random() * withPlaces.length)];
  }
  duration = DURATIONS.includes(duration) ? duration : 'חצי יום';
  style = style || (choice.mode === 'surprise' ? 'קצת מזיעים' : 'ברגוע');
  const level = { 'ברגוע': 'קל', 'קצת מזיעים': 'בינוני', 'באים לעבוד': 'מאתגר' }[style];

  // מקומות באזור ברמות שהסגנון מאפשר
  const allowed = STYLE_LEVELS[style];
  const exclude = new Set(choice.exclude || []); // "רק מקומות שעוד לא ביקרתי בהם"
  // הסוגים שבחרו ("מה בא לכם?"): רק מקומות מהסוגים האלה
  const wantTypes = (choice.types || []).filter((t) => PICK_TYPES.includes(t));
  const typeOk = (p) => !wantTypes.length || wantTypes.includes(p.type);
  // טיול בכיוון אחד: לא לפי אזור, אלא כל המקומות שלאורך הדרך לנקודת הסיום (בסטייה קטנה)
  const oneWay = !!(END && origin);
  // מקום שהמיקום שלו רחוק מהאזור (טעות בנתונים) – לא נכנס להרפתקה באזור הזה
  const inRegion = places.filter((p) => (oneWay ? inCorridor(origin, p) : p.region === region && (p.blended || !misplacedRegion(p))) && allowed.includes(p.difficulty) && typeOk(p) && p.id !== start?.id);
  // אם אחרי הסינון לא נשארו מספיק מקומות חדשים – משתמשים גם במוכרים
  const fresh = inRegion.filter((p) => !exclude.has(p.id));
  // "רק מקומות שלא הייתי בהם" ואין אף מקום חדש שמתאים – לא מערבבים בשקט מקומות מוכרים: שואלים את המשתמש
  if (exclude.size && !fresh.length && inRegion.length && !stormy.some((p) => p.region === region && !exclude.has(p.id))) return { noFresh: true, region, stops: [], fit: { fits: false, reason: 'noFresh' }, plan: {} };
  const candidates = fresh;
  // מקומות מחוץ לאזור לא נכנסים לבד: הם מוצעים כ"עצירה בדרך" (lib/waystops.js)
  const extra = [];

  const ranked = shuffle(candidates, random);
  // "באים לעבוד": ההרפתקה נבנית סביב תחנה מאתגרת אחת (ואיתה קלות או בינוניות)
  // (ואם אין מאתגר שמתאים – שני בינוניים)
  const anchorPool = style === 'באים לעבוד' ? [...ranked.filter((p) => p.difficulty === 'מאתגר'), ...ranked.filter((p) => p.difficulty === 'בינוני')] : ranked;

  // שילוב של אזורים סמוכים: ההרפתקה נבנית סביב מקום מהאזור שביקשו, והסמוכים מצטרפים אליו
  const blended = ranked.some((p) => p.blended);
  // בחירת התחנות בתוך הזמן שבחרו. כשיודעים מאיפה יוצאים, הנסיעה הלוך וחזור נכללת.
  // מהזמן שבחרו מורידים זמן להפסקות (אוכל, עצירות בדרך) בהרפתקה ארוכה
  const budget = untimed ? 480 : limitOf(duration) - breakMinutes(limitOf(duration));
  // הלוך: לפי הפקקים בשעת היציאה. חזור: לפי השעה המשוערת שבה חוזרים
  const roundTrip = (p, used = 0) => (origin && !untimed ? legMinutes(origin, p, 0) + legMinutes(p, endOf(origin), used + p.visitMinutes + 30) : 0);
  // כמה תחנות: ברגוע בשעתיים-ארבע – תחנה אחת. ברגוע בחצי יום/יום שלם – לפחות שתיים.
  // קצת מזיעים / באים לעבוד – שתיים עד שלוש (כל פעם אחרת)
  const short = duration === SHORT;
  const work = style === 'באים לעבוד';
  const minStops = choice.moreStops ? 3 : (style === 'ברגוע' && short) || work ? 1 : 2;
  const target = untimed ? (random() < 0.5 ? 2 : 3) : choice.moreStops ? 3 : style === 'ברגוע' && short ? 1 : random() < 0.5 ? 2 : 3;
  const stops = pickStops({ ranked, anchorPool: blended ? anchorPool.filter((p) => !p.blended) : anchorPool, extra, start, budget, duration, style, region, origin, roundTrip, random, target, minStops });
  // אם שום מקום לא נכנס בזמן, לוקחים לפחות את זה שלוקח הכי פחות זמן
  const soloPool = work ? anchorPool.filter((p) => p.difficulty === 'מאתגר') : anchorPool; // באים לעבוד: לבד – רק מקום מאתגר
  if (!stops.length && soloPool.length) {
    const cost = (p) => p.visitMinutes + roundTrip(p);
    const cheapest = [...soloPool].sort((a, b) => cost(a) - cost(b)).slice(0, 3);
    stops.push(cheapest[Math.floor(random() * cheapest.length)]); // לא תמיד אותו מקום
  }

  let kept = untimed ? stops : trimToFit(stops, origin, limitOf(duration));
  // באים לעבוד: בלי מקום מאתגר ובלי שני בינוניים – אין הרפתקה מתאימה (ואז מציעים רמה אחת פחות)
  if (work && !workOk(kept)) kept = [];
  // תחנה אחת שהנסיעה אליה ארוכה – מצרפים עוד מקום (שכבר נבחר וירד בגלל הזמן, או מקום באזור / על הדרך).
  // אם אין שום מקום כזה – ההרפתקה לא מוצעת (ממליצים על אזור קרוב יותר)
  let lonelyFar = false;
  const soloDrive = kept.length === 1 && hasCoords(origin) ? leg(origin, kept[0], 0).minutes : 0;
  if (soloDrive > COMPANION_TRY_MIN && !start) {
    const comp = stops.find((p) => p !== kept[0]) || findCompanion(places, kept[0], origin, { allowed, typeOk, exclude });
    if (kept[0].type !== 'מסלול') {
      // מעיין/תצפית/מקום אחר לבד (מעל חצי שעה נסיעה): חייבים עוד מקום. אם אין – לא מציעים (מציעים חלופה קרובה יותר)
      if (comp) kept = [kept[0], comp];
      else lonelyFar = true;
    } else if (comp && planFor(orderByRoute([kept[0], comp], origin), origin).totalMinutes <= limitOf(duration) + (SLACK ? 0 : 45)) {
      kept = [kept[0], comp]; // מסלול לבד – בסדר; מוסיפים עוד מקום רק אם זה נכנס בזמן
    }
  }
  if (kept.length && !lonelyFar && !start && !oneWay) kept = fillTime(places, kept, { duration, style, region, origin, exclude: [...exclude], types: wantTypes }, random);
  const ordered = start ? [start, ...orderByRoute(kept.slice(1))] : orderByRoute(kept, origin);

  const plan = planFor(ordered, origin);
  const { visitMinutes, betweenMinutes } = plan;
  const types = [...new Set(ordered.map((p) => p.type))].map((t) => TYPE_WORDS[t]);
  const where_ = oneWay ? `בדרך ל${END.label || 'נקודת הסיום'}` : regionIn(region); // טיול בכיוון אחד – "בדרך ל..."
  // שם מקורי – כל פעם אחר (מחולל השמות)
  const title = adventureName({ types: ordered.map((p) => p.type), where: where_, style }, random);

  // טיול בכיוון אחד: האזור הוא זה שרוב התחנות בו
  const count = (r) => ordered.filter((p) => p.region === r).length;
  const shownRegion = oneWay && ordered.length ? [...ordered].sort((a, b) => count(b.region) - count(a.region))[0].region : region;

  // האם ההרפתקה (כולל הנסיעות) נכנסת בזמן שבחרו? אם לא – מחפשים חלופה שכן
  const limit = limitOf(duration);
  const over = plan.totalMinutes - limit; // בכמה דקות ההרפתקה חורגת מהזמן שבחרו
  // יום שלם: חריגה קטנה לא מוצגת – ההרפתקה כבר קוצרה (תחנה אחת פחות) כמה שאפשר
  const fits = !lonelyFar && ordered.length > 0 && (untimed || over <= FIT_TOLERANCE || (duration === 'יום שלם' && !SLACK && over <= 60));
  // שעתיים-ארבע / חצי יום: חריגה קטנה (עד 45 דק') – שואלים אם להישאר איתה או להחליף הרפתקה
  const slightlyOver = !lonelyFar && !fits && ordered.length > 0 && duration !== 'יום שלם' && over <= 45;
  // המלצה: אפשר להוסיף עוד תחנה (נשאר זמן, או שהורדנו תחנות כדי להיכנס בזמן)
  // המלצה להוסיף תחנה: פחות תחנות מהמינימום לסגנון, הורדנו תחנות כדי להיכנס בזמן, או שנשאר זמן
  const canAddMore = ordered.length > 0 && ordered.length < MAX_STOPS && (ordered.length < minStops || kept.length < stops.length || limit - plan.totalMinutes >= 60);
  // לא נמצאה הרפתקה בסגנון שבחרו (אין מקומות, או שלא נכנס בזמן): יורדים סגנון אחד – ואם גם שם אין, עוד אחד
  // טיול בכיוון אחד ולא נמצא כלום: מרחיבים קצת את "לאורך הדרך" לפני שמוותרים
  if (oneWay && !fits && !slightlyOver && CORRIDOR_KM < 20) {
    return findAdventure(everywhere, { ...choice, corridorKm: 20 }, random);
  }
  // שעתיים-ארבע / חצי יום: האם האזור פשוט רחוק מדי? (גם המקום הכי "זול" באזור – נסיעה הלוך וחזור וביקור – לא נכנס בזמן)
  // אז הזמן קודם למקום: ממליצים על הרפתקה באזור קרוב יותר
  let far = lonelyFar;
  if (!fits && !slightlyOver && origin && !start && duration !== 'יום שלם') {
    const costs = places.filter((p) => p.region === region && hasCoords(p)).map((p) => p.visitMinutes + roundTrip(p));
    far = lonelyFar || (costs.length > 0 && Math.min(...costs) > limit + FIT_TOLERANCE);
  }
  // למה לא נמצאה הרפתקה – משפט קצר בעברית שמוצג בחלון
  // (אם מקומות מתאימים ירדו בגלל התחזית – זו הסיבה)
  const byWeather = (!far || lonelyFar) && stormy.some((p) => (oneWay ? inCorridor(origin, p) : p.region === region) && allowed.includes(p.difficulty) && typeOk(p) && !exclude.has(p.id));
  const why = fits || slightlyOver ? null : byWeather ? `לפי תחזית מזג האוויר, יש מקומות ${oneWay ? 'לאורך הדרך' : regionIn(region)} שלא מתאימים לצאת אליהם ביום הזה. אפשר לנסות גם תאריך אחר.` : whyNoFit({ places: everywhere, region, oneWay, origin, style, allowed, wantTypes, typeOk, fresh, start, work, far, lonelyFar, ordered, over, duration, limit, plan });
  if (!fits && !slightlyOver && !start && !choice.noFallback && choice.mode !== 'surprise') {
    // רמה אחת פחות (באים לעבוד → קצת מזיעים). ב"באים לעבוד" – גם ברגוע, ועם יותר תחנות (3) כדי לפצות
    const work = style === 'באים לעבוד';
    const easier = work ? ['קצת מזיעים', 'ברגוע'] : STYLES.slice(Math.max(0, STYLES.indexOf(style) - 1), STYLES.indexOf(style));
    for (const s of easier) {
      let best = null;
      for (let k = 0; k < (work ? 4 : 1); k++) {
        const a = findAdventure(places, { ...choice, region, duration, style: s, level: null, noFallback: true, noSuggestion: true, moreStops: work }, random);
        if (!a.stops.length || !a.fit.fits) continue;
        if (!best || a.stops.length > best.stops.length) best = a;
        if (!work || a.stops.length >= 3) break;
      }
      if (best) return { ...best, styleFallback: { from: style, to: s, why } };
    }
  }
  const sugArgs = { region, duration, style, origin, placeId: start?.id, departAt: choice.departAt, exclude: choice.exclude, types: wantTypes, avoid: ordered.map((p) => p.id), far };
  const fit = {
    fits,
    why,
    reason: slightlyOver ? 'over' : oneWay ? 'corridor' : far ? 'far' : ordered.length ? 'time' : 'empty',
    lonely: lonelyFar,
    overMinutes: Math.max(0, over),
    limitMinutes: limit,
    totalMinutes: plan.totalMinutes,
    // אזור רחוק: ההמלצה תמיד באזור אחר, קרוב יותר. חריגה קטנה: בלי המלצה (להישאר או להחליף)
    // סגנון אחד פחות כבר נוסה (styleFallback). עכשיו: משך זמן אחר באותו אזור, ואם אין – אזור אחר
    // (טיול בכיוון אחד – בלי המלצה על אזור אחר: אין משמעות לאזור)
    // טיול בכיוון אחד: אותו סדר (סגנון אחד פחות כבר נוסה), ואז משך זמן אחר – בלי אזור אחר
    suggestion: fits || slightlyOver || choice.noSuggestion ? null : suggestAlternative(places, sugArgs, random),
  };

  return {
    title,
    fit,
    canAddMore,
    untimed,
    region: shownRegion,
    duration,
    style,
    difficulty: style,
    // זמן באזור ההרפתקה: ביקורים ונסיעות בין התחנות
    totalMinutes: visitMinutes + betweenMinutes,
    plan,
    stops: ordered.map((p) => stopOut(p, shownRegion)),
  };
}

// ---- "הפתע אותי" ----
// לא תלוי בזמן: הרפתקה אקראית לגמרי מבין הטובות, עם 1–3 תחנות.
// כל לחיצה: אזור אקראי (לא האזורים של ההפתעות האחרונות, אבל תמיד נשארות לפחות שתי אפשרויות),
// תחנה ראשית אקראית מבין המקומות הטובים באזור (לא אחת מהאחרונות), ועוד 0–2 תחנות קרובות לפי כללי האיזון.
// recent*: מההיסטוריה במכשיר (lib/surpriseHistory.js), כדי לא לחזור על אותו שילוב.
function surprise(places, choice, random) {
  const { origin } = choice;
  const exclude = new Set(choice.exclude || []);
  const recentAnchors = new Set(choice.recentAnchors || []);
  const recentCombos = new Set(choice.recentCombos || []);
  const fresh = (p) => !exclude.has(p.id);
  // משך (לא חובה): אם בחרו – ההרפתקה נכנסת בזמן הזה, כולל הנסיעות מנקודת היציאה
  const timed = DURATIONS.includes(choice.duration) ? choice.duration : null;
  const limit = timed ? limitOf(timed) : Infinity;
  const roundTrip = (p, used = 0) => (timed && origin ? legMinutes(origin, p, 0) + legMinutes(p, endOf(origin), used + p.visitMinutes + 30) : 0);
  // מקום "בהישג יד": גם עם הפסקות ופקקים נשאר בתוך הזמן (מרווח של 15%)
  const reachable = (p) => !timed || p.visitMinutes + roundTrip(p) <= limit * 0.85;
  let withPlaces = REGIONS.filter((r) => places.some((p) => p.region === r && fresh(p) && reachable(p)));
  if (!withPlaces.length) withPlaces = REGIONS.filter((r) => places.some((p) => p.region === r && fresh(p)));
  if (!withPlaces.length) return null;
  const recentList = (choice.recentRegions || []).filter((r) => withPlaces.includes(r)).slice(0, Math.max(0, withPlaces.length - 2));
  let regions = withPlaces.filter((r) => !recentList.includes(r));
  if (!regions.length) regions = withPlaces;

  // עם משך: כל הטיול מקצה לקצה (נסיעה הלוך, התחנות, נסיעה חזור) צריך להיות באמת בטווח שבחרו.
  // אם לא יצא בטווח – ממשיכים לנסות, ושומרים את הכי קרוב
  const minTotal = timed && origin ? DURATION_MIN[timed] : 0;
  let closest = null;
  // אוספים כמה הרפתקאות טובות ושונות מכמה אזורים, ורק אז מגרילים אחת מהן. אם לוקחים את הראשונה שהצליחה,
  // מנצח כמעט תמיד האזור שהכי קל להרכיב בו הרפתקה, ואותן שתי תחנות חוזרות שוב ושוב
  const good = new Map();
  let region = null;
  let tried = [];
  for (let attempt = 0; attempt < 60 && good.size < 12; attempt++) {
    if (good.size && attempt >= 48) break;
    // אזור אקראי; קרוב לנקודת היציאה – קצת יותר סיכוי, אבל כל אזור אפשרי
    if (attempt % 4 === 0) {
      if (tried.length >= regions.length) tried = [];
      const regionOpts = regions.filter((r) => !tried.includes(r)).map((r) => {
        const near = origin ? Math.min(...places.filter((p) => p.region === r && hasCoords(p)).map((p) => distanceKm(origin, p))) : 0;
        return { r, score: origin && Number.isFinite(near) ? Math.max(0, 1.5 - near / 100) : 1 };
      });
      region = weightedPick(regionOpts, random).r;
      tried.push(region);
    }
    let inRegion = places.filter((p) => p.region === region && fresh(p) && reachable(p));
    if (!inRegion.length) inRegion = places.filter((p) => p.region === region && fresh(p));
    // כמה תחנות: 2–3 באקראי, שונה מההפתעה הקודמת כשאפשר
    const lastCount = Number(choice.lastCount) || 0;
    // בדרך כלל מספר אחר מהפעם הקודמת, אבל לא תמיד (כדי שזה לא יהיה צפוי)
    let target = lastCount && random() < 0.7 ? (lastCount === 2 ? 3 : 2) : random() < 0.5 ? 2 : 3;
    if (timed === 'יום שלם') target = random() < 0.5 ? 3 : 4; // יום שלם – יותר תחנות
    // תחנה ראשית: מבין המקומות הטובים באזור, בלי אלה ששימשו לאחרונה
    const scoreOf = (p) => 1 + (p.recommended ? 1 : 0) + (hasCoords(p) ? 0.5 : 0) + (p.image ? 0.3 : 0);
    let anchors = inRegion.filter((p) => !recentAnchors.has(p.id));
    if (!anchors.length) anchors = inRegion;
    const top = anchors.map((p) => ({ p, score: scoreOf(p) + random() })).sort((a, b) => b.score - a.score).slice(0, 8);
    const anchor = weightedPick(top, random).p;
    const want = anchor.needsMore ? Math.max(2, target) : target;
    setCentroids(places);
    const built = buildFrom(anchor, {
      pool: shuffle(inRegion, random),
      budget: timed ? limit - breakMinutes(limit) : Infinity, // בלי משך – בלי מגבלת זמן
      duration: timed || 'יום שלם', // מרחקים בין התחנות כמו בהרפתקה של יום (עדיין קרובות זו לזו)
      style: 'קצת מזיעים',
      region,
      origin: timed ? origin : null,
      roundTrip,
      random,
      target: want,
      pickRandom: true,
      distinctTypes: true, // שילוב: מעיין ותצפית, מסלול ותצפית, מסלול ומעיין...
    });
    // עם משך: מורידים תחנות עד שנכנס בזמן
    let stops = timed ? trimToFit(built.stops, origin, limit) : built.stops;
    // לא נוסעים הרבה בשביל מקום אחד: תחנה יחידה רחוקה – מצרפים מקום באזור או על הדרך, ואם אין – מדלגים
    // (מעיין, תצפית וכו' לבד שנוסעים אליהם יותר מחצי שעה – עם עוד מקום. מסלול לבד – תמיד בסדר)
    if (stops.length === 1 && hasCoords(origin)) {
      const d = leg(origin, stops[0], 0).minutes; // כולל פקקים – כמו בלוח הזמנים
      if (d > COMPANION_TRY_MIN && stops[0].type !== 'מסלול') {
        const comp = findCompanion(places, stops[0], origin, { allowed: LEVELS, typeOk: () => true, exclude });
        // עם משך: התחנה הנוספת לא מוציאה את ההרפתקה מהזמן שבחרו (באג: "שעתיים עד ארבע" יצא 5+ שעות).
        // אם אין תחנה נוספת שנכנסת – בהתחלה מנסים תחנה ראשית אחרת, ובהמשך מסתפקים בתחנה אחת
        const fitsTime = comp && (!timed || planFor(orderByRoute([stops[0], comp], origin), origin).totalMinutes <= limit + FIT_TOLERANCE);
        if (fitsTime) stops = [stops[0], comp];
        else if (!timed || attempt < 40) continue;
      }
    }
    // לפחות שתי תחנות; אם יצאה אחת – מנסים תחנה ראשית אחרת (בניסיונות האחרונים מקבלים גם אחת).
    // בשעתיים-ארבע מקבלים תחנה אחת מוקדם יותר (לפעמים רק אחת נכנסת בזמן)
    if (stops.length < 2 && attempt < (timed === SHORT ? 32 : 48)) continue;
    const combo = stops.map((p) => p.id).sort().join('+');
    if (good.size && stops.length < 2) continue; // יש כבר הרפתקאות עם שתי תחנות ומעלה
    if (recentCombos.has(combo) && (good.size || attempt < 56)) continue;

    const ordered = orderByRoute(stops, origin);
    const plan = planFor(ordered, origin);
    if (stops.length && (minTotal || origin)) {
      const total = plan.totalMinutes;
      // בטווח הזמן שבחרו (אם בחרו)
      // חריגה מעל הזמן שבחרו – תמיד הכי גרועה; קצר מדי או יותר מדי נסיעה – פחות
      let miss = minTotal ? (total < minTotal ? minTotal - total : total > limit + FIT_TOLERANCE ? 1000 + (total - limit) : 0) : 0;
      // ולא יותר מחצי מהטיול בנסיעה הלוך-חזור
      const drive = (plan.toStart?.minutes || 0) + (plan.back?.minutes || 0);
      if (origin && drive > total * 0.5) miss += drive - total * 0.5;
      if (miss > 0) {
        if (!closest || miss < closest.miss) closest = { miss, anchor, stops, region, combo };
        continue;
      }
    }
    good.set(combo, { region, anchor, stops, combo });
  }
  if (good.size) {
    // קודם אזור ואז הרפתקה בתוכו, כדי שאזור עם הרבה מקומות לא ישתלט
    const list = [...good.values()];
    const rs = [...new Set(list.map((g) => g.region))];
    const n = (x) => list.filter((g) => g.region === x).length;
    const at = weightedPick(rs.map((x) => ({ r: x, score: Math.sqrt(n(x)) })), random).r;
    const inIt = list.filter((g) => g.region === at);
    return surpriseOut(inIt[Math.floor(random() * inIt.length)]);
  }
  // לא יצא בדיוק בטווח – הכי קרוב שמצאנו. ועדיין לא יותר מהזמן שבחרו: מורידים תחנות עד שנכנס
  if (closest && timed) closest.stops = trimToFit(closest.stops, origin, limit);
  // ועדיין ארוך מדי (לא הוגרל אזור קרוב מספיק) – המקומות שהכי מהר להגיע אליהם ולחזור, אחד אחרי השני, עד שאחד נכנס בזמן
  if (closest && timed && origin && planFor(orderByRoute(closest.stops, origin), origin).totalMinutes > limit + FIT_TOLERANCE) {
    const quick = places
      .filter((p) => fresh(p) && hasCoords(p) && !p.needsMore)
      .map((p) => ({ p, t: planFor([p], origin).totalMinutes }))
      .filter((x) => x.t <= limit + FIT_TOLERANCE)
      .sort((x, y) => x.t - y.t)
      .slice(0, 6);
    if (quick.length) {
      const pick = quick[Math.floor(random() * Math.min(3, quick.length))].p;
      closest = { miss: 0, anchor: pick, stops: [pick], region: pick.region, combo: null };
    }
  }
  return closest ? surpriseOut(closest) : null;

  function surpriseOut({ region, anchor, stops, combo }) {
    const ordered = orderByRoute(stops, origin);
    const plan = planFor(ordered, origin);
    const types = [...new Set(ordered.map((p) => p.type))].map((t) => TYPE_WORDS[t]);
    const style = STYLES[Math.max(0, Math.max(...ordered.map((p) => LEVELS.indexOf(p.difficulty))))];
    return {
      title: adventureName({ types: ordered.map((p) => p.type), where: regionIn(region), style }, random),
      fit: null, // "הפתע אותי" – בלי חלון "לא נכנס בזמן"
      surprise: { region, anchor: anchor.id, combo, count: stops.length },
      chosen: timed, // הזמן שבחרו (null = לא בחרו)
      region,
      duration: timed || durationLabel(plan.totalMinutes),
      style,
      difficulty: style,
      totalMinutes: plan.visitMinutes + plan.betweenMinutes,
      plan,
      stops: ordered.map((p) => stopOut(p, region)),
    };
  }
}

// לוח הזמנים: נסיעה אל התחנה הראשונה, ביקורים ונסיעות ביניהן, וחזרה.
// כל קטע נסיעה מחושב לפי הפקקים הצפויים בשעה שבה עוברים בו, ובהרפתקה ארוכה נוסף זמן להפסקות.
function planFor(ordered, origin) {
  let clock = 0;
  const toStart = origin && ordered.length ? leg(origin, ordered[0], clock) : null;
  clock += toStart?.minutes || 0;
  const between = [];
  ordered.forEach((p, i) => {
    clock += p.visitMinutes;
    if (i < ordered.length - 1) {
      const l = leg(p, ordered[i + 1], clock);
      between.push(l);
      clock += l.minutes;
    }
  });
  const back = origin && ordered.length ? leg(ordered[ordered.length - 1], endOf(origin), clock) : null;
  const visitMinutes = ordered.reduce((n, p) => n + p.visitMinutes, 0);
  const betweenMinutes = between.reduce((n, l) => n + l.minutes, 0);
  const outsideMinutes = (toStart?.minutes || 0) + (back?.minutes || 0);
  const moving = visitMinutes + betweenMinutes + outsideMinutes;
  const breaks = breakMinutes(moving);
  const trafficMinutes = [toStart, ...between, back].filter(Boolean).reduce((n, l) => n + (l.trafficMinutes || 0), 0);
  return {
    origin,
    end: origin && END ? END : null, // טיול בכיוון אחד – לאן מגיעים בסוף
    departAt: DEPART.toISOString(),
    toStart,
    between,
    back,
    visitMinutes,
    betweenMinutes,
    outsideMinutes,
    breakMinutes: breaks,
    trafficMinutes,
    totalMinutes: moving + breaks,
  };
}

// region: האזור שנבחר. תחנה מחוץ לו מסומנת "תחנה בדרך"
function stopOut(p, region = null) {
  return {
    onTheWay: !!(region && p.region !== region),
    id: p.id,
    wayStop: !!p.wayStop,
    roads: p.roads || '',
    subregion: subregionOf(p),
    needsMore: !!p.needsMore,
    name: p.name,
    type: p.type,
    difficulty: p.difficulty,
    image: p.image || '',
    gallery: p.gallery || [],
    radius: p.radius || null,
    description: p.description,
    visitMinutes: p.visitMinutes,
    visitTime: `${p.visitMinutes} דקות`,
    mapsLink: mapsLinkFor(p),
    lat: p.lat,
    lng: p.lng,
    hours: p.hours || '',
    tips: p.tips || '',
    parking: p.parking || '',
    equipment: p.equipment || '',
    directions: p.directions || '',
    season: p.season || '',
    notes: p.notes || '',
    // המקום עצמו (למשל המעיין) – מוצג רק בתוך ההרפתקה
    spotLink: p.spotLocation || (typeof p.spotLat === 'number' ? `https://www.google.com/maps/search/?api=1&query=${p.spotLat},${p.spotLng}` : ''),
    spotLat: p.spotLat,
    spotLng: p.spotLng,
    hasWalkPath: Array.isArray(p.walkPath) && p.walkPath.length > 1, // שביל הליכה שהמנהל העלה
    atCar: !!p.atCar, // המקום ליד הרכב – בלי ניווט ברגל
    region: p.region,
  };
}

// ---- הרפתקאות שבניתי בעצמי (לשונית "הרפתקאות" בטבלה) ----
// curated: { id, name, description, image, stops: [placeId, ...] } – התחנות בסדר שבחרתי

// משך לפי הזמן באזור (ביקורים + נסיעות בין התחנות)
function durationLabel(minutes) {
  if (minutes <= 240) return SHORT;
  if (minutes <= 360) return 'חצי יום';
  return 'יום שלם';
}
function regionLabel(stops) {
  const rs = [...new Set(stops.map((p) => p.region))];
  return rs.length <= 2 ? rs.join(' ו') : `${rs.slice(0, 2).join(', ')} ועוד`;
}

// origin (לא חובה): מאיפה יוצאים – ואז totalMinutes הוא כל הטיול מקצה לקצה, כולל הנסיעות
export function curatedSummary(places, curated, origin = null) {
  setCentroids(places);
  DEPART = new Date();
  const stops = curated.stops.map((id) => places.find((p) => p.id === id)).filter(Boolean);
  const plan = planFor(stops, null);
  const withOrigin = hasCoords(origin) ? planFor(orderByRoute(stops, origin), origin) : null;
  return {
    id: curated.id,
    name: curated.name,
    description: curated.description || '',
    image: curated.image || '',
    stopCount: stops.length,
    region: regionLabel(stops),
    duration: durationLabel(plan.visitMinutes + plan.betweenMinutes),
    difficulty: LEVELS[Math.max(0, ...stops.map((p) => LEVELS.indexOf(p.difficulty)))],
    areaMinutes: plan.visitMinutes + plan.betweenMinutes,
    totalMinutes: withOrigin ? withOrigin.totalMinutes : null,
  };
}

export function buildCurated(places, curated, origin = null, departAt = null) {
  setCentroids(places);
  DEPART = departAt ? new Date(departAt) : new Date();
  const o = hasCoords(origin) ? origin : null;
  const stops = curated.stops.map((id) => places.find((p) => p.id === id)).filter(Boolean);
  const sum = curatedSummary(places, curated);
  DEPART = departAt ? new Date(departAt) : new Date();
  const plan = planFor(stops, o);
  return {
    title: curated.name,
    description: curated.description || '',
    curatedId: curated.id,
    fit: null, // הרפתקה שבניתי – לא בודקים מול זמן שנבחר
    region: sum.region,
    duration: sum.duration,
    difficulty: sum.difficulty,
    totalMinutes: plan.visitMinutes + plan.betweenMinutes,
    plan,
    stops: stops.map((p) => stopOut(p)), // (לא map(stopOut) – אחרת המספר של התחנה נשלח בתור "אזור")
  };
}

// בודק את לשונית ההרפתקאות: כל תחנה צריכה להיות מקום שקיים ברשימה
export function validateCurated(curatedList, places, label = (i) => `הרפתקה ${i + 1}`) {
  const errors = [];
  curatedList.forEach((c, i) => {
    const where = `${label(i)}${c.name ? ` (${c.name})` : ''}`;
    if (!c.name) errors.push(`${where}: חסר שם להרפתקה`);
    if (!c.stops.length) errors.push(`${where}: צריך לפחות תחנה אחת`);
    (c.missing || []).forEach((n) => errors.push(`${where}: התחנה "${n}" לא נמצאה ברשימת המקומות`));
  });
  return errors;
}

// ---- החלפת תחנה לפני היציאה ----
// מחליפים את התחנה במקום index במקום אחר שמתאים להרפתקה: אותו אזור (או אזורי התחנות האחרות),
// לא קשה יותר, קרוב לשאר התחנות, בלי שתי תחנות כבדות, ונכנס בערך באותו זמן.
// מחזיר את רשימת המזהים החדשה (לפי סדר המסלול), או null אם אין חלופה.
export function replaceStop(places, { stopIds, index, level, style, region = null, onlyRegion = false, duration, origin = null, exclude = [], tried = [], types = [] }, random = Math.random) {
  const typeOk = (p) => !types.length || types.includes(p.type);
  setCentroids(places);
  const current = stopIds.map((id) => places.find((p) => p.id === id)).filter(Boolean);
  const out = current[index];
  if (!out) return null;
  const others = current.filter((_, i) => i !== index);
  const regions = new Set(region ? (onlyRegion ? [region] : [region, ...current.map((p) => p.region)]) : current.map((p) => p.region));
  const st = styleFrom(style, level);
  const maxLevel = st ? STYLE_LEVELS[st].length - 1 : Math.max(...current.map((p) => LEVELS.indexOf(p.difficulty)));
  // "באים לעבוד": אם מחליפים את התחנה המאתגרת – הבאה צריכה להיות מאתגרת גם היא
  const mustHard = st === 'באים לעבוד' && out.difficulty === 'מאתגר' && !others.some((x) => x.difficulty === 'מאתגר');
  const dur = DURATIONS.includes(normalizeDuration(duration)) ? normalizeDuration(duration) : 'יום שלם';
  const skip = new Set([...stopIds, ...tried]);
  const ex = new Set(exclude);
  const ref = others.length ? others : [out];
  const typeCount = (t) => others.filter((x) => x.type === t).length;

  const options = [];
  for (const p of places) {
    if (skip.has(p.id) || (END && hasCoords(origin) ? !inCorridor(origin, p) : !regions.has(p.region)) || LEVELS.indexOf(p.difficulty) > maxLevel) continue;
    if (ex.has(p.id)) continue; // "רק מקומות שלא הייתי בהם" – מחליפים רק למקום שלא ביקרו בו
    if (mustHard && p.difficulty !== 'מאתגר') continue;
    if (!typeOk(p)) continue;
    if (isHeavy(p) && others.some(isHeavy)) continue;
    if (typeCount(p.type) >= 2) continue;
    if (p.type === 'מסלול' && typeCount('מסלול')) continue; // לא שני מסלולים
    const P = where(p);
    const nearest = Math.min(...ref.map((q) => distanceKm(where(q), P)));
    if (nearest > HOP_KM[dur] * 1.3) continue;
    if (tooFarFrom(p, ref)) continue; // עד 20 דקות נסיעה מהתחנות האחרות
    if (!ref.every((q) => subregionsFit(q, p))) continue; // אותו תת-אזור או צמוד לכל התחנות
    // זמן דומה לתחנה שיוצאת (עד חצי שעה יותר)
    if (p.visitMinutes > out.visitMinutes + 30) continue;
    const score =
      (p.type !== out.type && !typeCount(p.type) ? 1.5 : 0) +
      (region && p.region === region ? 3 : 0) + // עדיף בתוך האזור שנבחר
      (ex.has(p.id) ? -3 : 0) +
      placeBonus(p) * 1.5 + // נלמד מהמשוב
      others.reduce((n, q) => n + pairBonus(q, p), 0) +
      (hasCoords(p) ? 0 : -1.5) -
      nearest / 6 +
      random() * 1.5;
    options.push({ p, score });
  }
  if (!options.length) return null;
  options.sort((a, b) => b.score - a.score);
  const pick = options[0].p;
  const next = [...others.slice(0, index), pick, ...others.slice(index)];
  return orderByRoute(next, hasCoords(origin) ? origin : null).map((p) => p.id);
}

// ---- הוספת תחנה ("אפשר להוסיף תחנה נוספת") ----
// מוסיפים מקום קרוב שמתאים להרפתקה: אותו אזור, תת-אזור צמוד לכל התחנות, בלי שתי תחנות כבדות,
// וסוג שעוד אין. מחזיר את רשימת המזהים החדשה (לפי סדר המסלול), או null אם אין.
export function addStop(places, { stopIds, style, level, region = null, duration, origin = null, exclude = [], tried = [], types = [], anyRegion = false }, random = Math.random) {
  setCentroids(places);
  const current = stopIds.map((id) => places.find((p) => p.id === id)).filter(Boolean);
  if (!current.length || current.length >= MAX_STOPS) return null;
  const st = styleFrom(style, level);
  const allowed = st ? STYLE_LEVELS[st] : LEVELS;
  const regions = new Set(region ? [region] : current.map((p) => p.region));
  const dur = DURATIONS.includes(normalizeDuration(duration)) ? normalizeDuration(duration) : 'יום שלם';
  const skip = new Set([...stopIds, ...tried]);
  const ex = new Set(exclude);
  const typeCount = (t) => current.filter((x) => x.type === t).length;
  const options = [];
  for (const p of places) {
    if (ex.has(p.id)) continue; // רק מקומות שלא ביקרו בהם (אם ביקשו)
    if (skip.has(p.id) || (END && hasCoords(origin) ? !inCorridor(origin, p) : !anyRegion && !regions.has(p.region)) || !allowed.includes(p.difficulty)) continue;
    if (types.length && !types.includes(p.type)) continue;
    if (isHeavy(p) && current.some(isHeavy)) continue;
    if (typeCount(p.type) >= 2) continue;
    if (p.type === 'מסלול' && typeCount('מסלול')) continue; // לא שני מסלולים
    if (!current.every((q) => subregionsFit(q, p))) continue;
    const P = where(p);
    const nearest = Math.min(...current.map((q) => distanceKm(where(q), P)));
    if (nearest > HOP_KM[dur] * 1.5) continue;
    if (tooFarFrom(p, current)) continue;
    const score = (typeCount(p.type) ? 0 : 2) + (ex.has(p.id) ? -3 : 0) + placeBonus(p) * 1.5 + (hasCoords(p) ? 0 : -1.5) - nearest / 6 - p.visitMinutes / 120 + random();
    options.push({ p, score });
  }
  if (!options.length) return null;
  options.sort((a, b) => b.score - a.score);
  return orderByRoute([...current, options[0].p], hasCoords(origin) ? origin : null).map((p) => p.id);
}
