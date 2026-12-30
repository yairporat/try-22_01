// שעות אור, ימים ושעות פתיחה: מתי מגיעים לכל תחנה, ומה לא מתאים לשעה הזו.
// הכלל: לא מסיימים במעיין או במסלול אחרי השקיעה, ולא מגיעים למקום סגור.
const TZ = 'Asia/Jerusalem';
const MIN = 60000;
const DAY = 86400000;

const parts = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', weekday: 'short', month: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), month: Number(p.month), minutes: Number(p.hour) * 60 + Number(p.minute) };
};
export const clockOf = (d) => new Date(d).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

// זריחה ושקיעה (חישוב אסטרונומי מקובל, מדויק בערך לדקה-שתיים). מחזיר אלפיות שנייה
export function sunTimes(date, lat = 32, lng = 35) {
  const rad = Math.PI / 180;
  const noonUtc = Date.parse(`${new Date(date).toLocaleDateString('en-CA', { timeZone: TZ })}T12:00:00Z`);
  const n = Math.round((noonUtc - Date.UTC(2000, 0, 1, 12)) / DAY);
  const j = n - lng / 360;
  const M = (357.5291 + 0.98560028 * j) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 282.9372) % 360;
  const transit = j + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const sinD = Math.sin(L * rad) * Math.sin(23.4397 * rad);
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * sinD) / (Math.cos(lat * rad) * Math.cos(Math.asin(sinD)));
  const h = Math.acos(cosH) / rad / 360;
  const at = (x) => Date.UTC(2000, 0, 1, 12) + x * DAY;
  return { sunrise: at(transit - h), sunset: at(transit + h) };
}

// מתי מגיעים לכל תחנה ומתי מסיימים בה. ההפסקות (אוכל) מתחלקות בין התחנות
export function timeline(stops, plan) {
  let t = Date.parse(plan?.departAt) || Date.now();
  t += (plan?.toStart?.minutes || 0) * MIN;
  const rest = stops.length > 1 ? ((plan?.breakMinutes || 0) * MIN) / stops.length : 0;
  return stops.map((s, i) => {
    const from = t;
    const to = from + (s.visitMinutes || 60) * MIN;
    t = to + (plan?.between?.[i]?.minutes || 0) * MIN + rest;
    return { from, to };
  });
}

// "בחורף 8:00–16:00, בקיץ 8:00–17:00. בימי שישי נסגר שעה קודם. הכניסה האחרונה כשעתיים וחצי לפני הסגירה."
// מחזיר { open, close, last } בדקות מחצות, או null כשלא כתובות שעות ("24/7", "אפשר תמיד")
export function hoursOn(text, date) {
  const s = String(text || '');
  const all = [...s.matchAll(/(\d{1,2})[:.](\d{2})\s*(?:[-–—־]|עד)\s*(\d{1,2})[:.](\d{2})/g)].map((m) => ({ at: m.index, open: +m[1] * 60 + +m[2], close: +m[3] * 60 + +m[4] }));
  if (!all.length) return null;
  const { day, month } = parts(date);
  const season = month >= 11 || month <= 3 ? 'חורף' : 'קיץ';
  const label = (r) => {
    const before = s.slice(all[all.indexOf(r) - 1]?.at ?? 0, r.at);
    return { season: ['חורף', 'קיץ'].find((k) => before.includes(k)), fri: /שישי|ערב(י)? חג|ו['׳]/.test(before), sat: /שבת/.test(before) };
  };
  const list = all.map((r) => ({ ...r, ...label(r) })).filter((r) => !r.season || r.season === season);
  const base = list.find((r) => !r.fri) || list[0];
  if (!base) return null;
  const today = (day === 5 && list.find((r) => r.fri)) || base;
  let { open, close } = today;
  if (day === 5 && today === base && /שישי[^.]*(נסגר|סגירה)[^.]*שעה (קודם|לפני|מוקדם)/.test(s)) close -= 60;
  const words = { 'שעתיים וחצי': 150, 'שעתיים': 120, 'שעה וחצי': 90, 'חצי שעה': 30, 'שעה': 60 };
  const lastText = /כניסה(?: ה)? ?אחרונה([^.]*)לפני/.exec(s.replace('הכניסה האחרונה', 'כניסה אחרונה'))?.[1] || '';
  const key = Object.keys(words).find((k) => lastText.includes(k));
  const last = lastText ? close - (key ? words[key] : Number(/(\d+)/.exec(lastText)?.[1]) || 0) : close;
  return { open, close, last };
}

// מקום שמותר רק בסופי שבוע (שטח אש): שישי ושבת
const WEEKEND = /רק ב?(סופי שבוע|סופ["״]?ש|סוף שבוע|סוף השבוע|שישי|שבת)/;
export const weekendOnly = (p) => [p.description, p.tips, p.notes, p.directions, p.season, p.hours].some((x) => WEEKEND.test(x || ''));
export const closedThatDay = (p, date) => weekendOnly(p) && ![5, 6].includes(parts(date).day);

// ההערה שמוצגת בהרפתקה: 'in' – יש תחנה בחושך. 'near' – התחנה האחרונה מסתיימת פחות מ-45 דקות לפני השקיעה
export function darkNote(stops, plan) {
  const last = timeline(stops, plan).at(-1);
  if (!last) return null;
  const { sunset } = sunTimes(plan?.departAt || last.from);
  const dark = dayProblems(stops, plan).some((x) => x.kind === 'dark') ? 'in' : last.to > sunset - 45 * MIN ? 'near' : null;
  return dark && { dark, sunset: clockOf(sunset) };
}

// הרפתקה שנכנסת לחושך: בלי מקומות מאתגרים, ובלי שמורות טבע וגנים לאומיים (סגורים בלילה)
export const notAtNight = (p) => p.difficulty === 'מאתגר' || [p.name, p.description, p.tips, p.notes, p.directions].some((x) => /שמור(ה|ת) |שמורת|שמורה|גן לאומי/.test(x || ''));

// בשעה הזו כבר אין מה לצאת: חשוך, או כמעט
export function tooLate(departAt) {
  const { sunrise, sunset } = sunTimes(departAt);
  const t = Date.parse(departAt);
  return t > sunset - 30 * MIN || t < sunrise - 240 * MIN;
}

// מה לא מתאים בהרפתקה: [{ id, kind: 'dark' | 'closed' }]. ריק – הכול בסדר.
// תצפית: מותר גם בשקיעה עצמה ומעט אחריה
export function dayProblems(stops, plan) {
  const times = timeline(stops, plan);
  return stops.flatMap((s, i) => {
    const { from, to } = times[i];
    const { sunrise, sunset } = sunTimes(from, s.lat ?? 32, s.lng ?? 35);
    const view = s.type === 'תצפית';
    if (from < sunrise - (view ? 40 : 15) * MIN || (view ? from > sunset + 10 * MIN || to > sunset + 60 * MIN : to > sunset + 5 * MIN)) return [{ id: s.id, kind: 'dark' }];
    if (closedThatDay(s, from)) return [{ id: s.id, kind: 'closed' }];
    const h = hoursOn(s.hours, from);
    if (!h) return [];
    const a = parts(from).minutes;
    return a < h.open - 10 || a > h.last || a + (s.visitMinutes || 60) > h.close + 5 ? [{ id: s.id, kind: 'closed' }] : [];
  });
}

export function dayWhy(departAt, kinds = ['dark']) {
  const { sunrise, sunset } = sunTimes(departAt);
  const t = Date.parse(departAt);
  if (t > sunset || t < sunrise - 60 * MIN) return `בשעה ${clockOf(departAt)} חשוך בחוץ, ואנחנו שולחים לטבע רק באור יום.`;
  if (kinds.includes('dark')) return `ביציאה ב-${clockOf(departAt)} לא נשאר מספיק אור יום. השקיעה היא ב-${clockOf(sunset)}.`;
  return `ביציאה ב-${clockOf(departAt)} מגיעים למקומות המתאימים אחרי שעת הסגירה.`;
}
