// תת-אזורים: חלוקה מדויקת יותר של האזורים, כדי שהרפתקה תחבר רק מקומות קרובים באמת
// (ולא מקום אחד בדרום הגולן ושני בצפון הגולן).
// לכל תת-אזור: האזורים שהוא שייך אליהם, מרכז משוער (לניחוש אוטומטי לפי מיקום), ותת-אזורים צמודים.
// כדי לשנות: עורכים כאן את הרשימה. במנהל בוחרים לכל מקום תת-אזור; בלי בחירה – ניחוש לפי המיקום.

export const SUBREGIONS = [
  // גולן
  { name: 'צפון הגולן', regions: ['גולן'], lat: 33.24, lng: 35.77, near: ['מרכז הגולן', 'אצבע הגליל ועמק החולה'] },
  { name: 'מרכז הגולן', regions: ['גולן'], lat: 33.05, lng: 35.75, near: ['צפון הגולן', 'דרום הגולן'] },
  { name: 'דרום הגולן', regions: ['גולן'], lat: 32.82, lng: 35.73, near: ['מרכז הגולן', 'כנרת'] },
  // גליל עליון
  { name: 'אצבע הגליל ועמק החולה', regions: ['גליל עליון', 'גולן'], lat: 33.15, lng: 35.6, near: ['צפון הגולן', 'גליל עליון מזרחי'] },
  { name: 'גליל עליון מזרחי', regions: ['גליל עליון'], lat: 32.98, lng: 35.46, near: ['אצבע הגליל ועמק החולה', 'גליל עליון מערבי', 'כנרת'] },
  { name: 'גליל עליון מערבי', regions: ['גליל עליון'], lat: 33.05, lng: 35.2, near: ['גליל עליון מזרחי'] },
  // כנרת – תת-אזור עצמאי
  { name: 'כנרת', regions: ['גליל תחתון', 'גולן', 'גליל עליון'], lat: 32.82, lng: 35.58, near: ['דרום הגולן', 'גליל עליון מזרחי', 'גליל תחתון מזרחי'] },
  // גליל תחתון
  { name: 'גליל תחתון מזרחי', regions: ['גליל תחתון'], lat: 32.69, lng: 35.45, near: ['כנרת', 'עמק המעיינות ובית שאן', 'גליל תחתון מערבי'] },
  { name: 'גליל תחתון מערבי', regions: ['גליל תחתון'], lat: 32.74, lng: 35.27, near: ['גליל תחתון מזרחי', 'עמק יזרעאל והגלבוע'] },
  { name: 'עמק יזרעאל והגלבוע', regions: ['גליל תחתון'], lat: 32.58, lng: 35.33, near: ['גליל תחתון מערבי', 'עמק המעיינות ובית שאן'] },
  { name: 'עמק המעיינות ובית שאן', regions: ['גליל תחתון'], lat: 32.5, lng: 35.48, near: ['עמק יזרעאל והגלבוע', 'גליל תחתון מזרחי'] },
  // מרכז
  { name: 'כרמל ורמת מנשה', regions: ['מרכז'], lat: 32.68, lng: 35.05, near: ['השרון וחוף השרון'] },
  { name: 'השרון וחוף השרון', regions: ['מרכז'], lat: 32.3, lng: 34.88, near: ['כרמל ורמת מנשה', 'גוש דן'] },
  { name: 'גוש דן', regions: ['מרכז'], lat: 32.07, lng: 34.8, near: ['השרון וחוף השרון', 'ירושלים והרי ירושלים'] },
  { name: 'ירושלים והרי ירושלים', regions: ['מרכז'], lat: 31.78, lng: 35.15, near: ['גוש דן', 'שפלת יהודה', 'עמק האלה ובית שמש', 'הרי מדבר יהודה'] },
  // שפלה
  { name: 'שפלת יהודה', regions: ['שפלה'], lat: 31.6, lng: 34.9, near: ['עמק האלה ובית שמש', 'ירושלים והרי ירושלים', 'שפלה מערבית'] },
  { name: 'עמק האלה ובית שמש', regions: ['שפלה'], lat: 31.72, lng: 34.98, near: ['שפלת יהודה', 'ירושלים והרי ירושלים'] },
  { name: 'שפלה מערבית', regions: ['שפלה'], lat: 31.83, lng: 34.75, near: ['שפלת יהודה'] },
  // מדבר יהודה
  { name: 'צפון ים המלח', regions: ['מדבר יהודה'], lat: 31.72, lng: 35.45, near: ['הרי מדבר יהודה', 'עין גדי ומצדה'] },
  { name: 'הרי מדבר יהודה', regions: ['מדבר יהודה'], lat: 31.75, lng: 35.33, near: ['צפון ים המלח', 'ירושלים והרי ירושלים'] },
  { name: 'עין גדי ומצדה', regions: ['מדבר יהודה'], lat: 31.4, lng: 35.38, near: ['צפון ים המלח', 'דרום ים המלח'] },
  { name: 'דרום ים המלח', regions: ['מדבר יהודה'], lat: 31.15, lng: 35.38, near: ['עין גדי ומצדה', 'הר הנגב'] },
  // נגב
  { name: 'צפון הנגב', regions: ['נגב'], lat: 31.3, lng: 34.85, near: ['נגב מערבי', 'הר הנגב'] },
  { name: 'נגב מערבי', regions: ['נגב'], lat: 31.35, lng: 34.5, near: ['צפון הנגב'] },
  { name: 'הר הנגב', regions: ['נגב'], lat: 30.7, lng: 34.85, near: ['צפון הנגב', 'הערבה', 'דרום ים המלח'] },
  { name: 'הערבה', regions: ['נגב'], lat: 30.4, lng: 35.15, near: ['הר הנגב', 'אילת והרי אילת'] },
  { name: 'אילת והרי אילת', regions: ['נגב'], lat: 29.6, lng: 34.95, near: ['הערבה'] },
];

const BY_NAME = Object.fromEntries(SUBREGIONS.map((s) => [s.name, s]));
export const subregionNames = SUBREGIONS.map((s) => s.name);

// מקומות ידועים שהמיקום לבד לא מסדר נכון (בניאס – באצבע הגליל, לא בצפון הגולן)
const BY_PLACE = [[/בניאס|banias/i, 'אצבע הגליל ועמק החולה']];

const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180));

// התת-אזור של מקום: מה שהמנהל בחר, אחרת ניחוש לפי המיקום (בין התת-אזורים של האזור שלו)
export function subregionOf(p) {
  if (!p) return null;
  if (p.subregion && BY_NAME[p.subregion]) return p.subregion;
  const fixed = BY_PLACE.find(([re]) => re.test(`${p.name || ''} ${p.id || ''}`));
  if (fixed) return fixed[1];
  if (typeof p.lat !== 'number' || typeof p.lng !== 'number') return null;
  const options = SUBREGIONS.filter((s) => !p.region || s.regions.includes(p.region));
  let best = null;
  for (const s of options.length ? options : SUBREGIONS) {
    const d = km(p, s);
    if (!best || d < best.d) best = { name: s.name, d };
  }
  return best ? best.name : null;
}

// האם שני מקומות יכולים להיות באותה הרפתקה: אותו תת-אזור או תת-אזורים צמודים.
// אם לאחד מהם אין תת-אזור (בלי מיקום ובלי בחירה) – לא חוסמים.
export function subregionsFit(a, b) {
  const A = subregionOf(a);
  const B = subregionOf(b);
  if (!A || !B || A === B) return true;
  return (BY_NAME[A]?.near || []).includes(B) || (BY_NAME[B]?.near || []).includes(A);
}

export const sameSubregion = (a, b) => {
  const A = subregionOf(a);
  return !!A && A === subregionOf(b);
};
