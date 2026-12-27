// מזג האוויר בטיול – צד השרת בלבד. התחזית של MET Norway (api.met.no): חינם, בלי מפתח, לכ-9 ימים קדימה.
// הנתונים ברישיון CC BY 4.0 – חייבים להציג קרדיט (components/WeatherBox.jsx).
// אין תחזית (תאריך רחוק, או שהשירות לא ענה) – האפליקציה ממשיכה כרגיל, בלי להתחשב במזג האוויר.
import { hasCoords, airKm } from './travel';

const HOUR = 3600000;
const AGENT = 'TheHiddenValley/1.0 https://try-22-01-rho.vercel.app';
// תחזית כללית: אחת לכל ריבוע של כ-20 ק"מ, כדי לא לשלוח בקשה לכל מקום בארץ
const cellOf = (p) => `${(Math.round(p.lat * 5) / 5).toFixed(1)},${(Math.round(p.lng * 5) / 5).toFixed(1)}`;
// תחזית מדויקת: לנקודה של המקום עצמו (עד כקילומטר). על הר ובעמק שלידו מזג האוויר שונה
const spotOf = (p) => `${(Math.round(p.lat * 50) / 50).toFixed(2)},${(Math.round(p.lng * 50) / 50).toFixed(2)}`;
const cellPoint = (c) => ({ lat: Number(c.split(',')[0]), lng: Number(c.split(',')[1]) });

const cache = new Map(); // ריבוע → { at, value }
const TTL = 40 * 60 * 1000;
const RETRY = 5 * 60 * 1000; // לא הצליח – לא מנסים שוב 5 דקות, כדי לא לעכב כל חיפוש
const MAX_WAIT = 4000; // התחזית אף פעם לא מעכבת חיפוש ביותר מ-4 שניות

// מצמצם את התשובה: רשימה של קטעי זמן { t, h (שעות), temp, wind, rain, sym }
export function parseForecast(json) {
  const list = json?.properties?.timeseries || [];
  return list.map((x) => {
    const d = x.data || {};
    const next = d.next_1_hours || d.next_6_hours;
    return {
      t: Date.parse(x.time),
      h: d.next_1_hours ? 1 : d.next_6_hours ? 6 : 0,
      temp: d.instant?.details?.air_temperature,
      wind: d.instant?.details?.wind_speed,
      rain: next?.details?.precipitation_amount || 0,
      sym: next?.summary?.symbol_code || '',
    };
  }).filter((x) => Number.isFinite(x.t) && Number.isFinite(x.temp));
}

function forecast(cell) {
  const hit = cache.get(cell);
  if (hit && Date.now() - hit.at < (hit.failed ? RETRY : TTL)) return hit.value;
  const { lat, lng } = cellPoint(cell);
  const value = fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lng}`, {
    headers: { 'User-Agent': AGENT },
    signal: AbortSignal.timeout(3500),
    next: { revalidate: 2400 },
  }).then(async (r) => (r.ok ? parseForecast(await r.json()) : null)).catch(() => null);
  const entry = { at: Date.now(), value };
  cache.set(cell, entry);
  value.then((v) => { if (!v?.length) entry.failed = true; });
  return value;
}

// התחזית לכל הריבועים, עד 8 בקשות במקביל
async function forecasts(cells) {
  const out = new Map();
  const left = [...cells];
  let missed = 0;
  const all = Promise.all(Array.from({ length: 8 }, async () => {
    while (left.length && missed < 6) { // השירות לא עונה – מוותרים
      const c = left.shift();
      const f = await forecast(c);
      if (f?.length) out.set(c, f);
      else missed++;
    }
  }));
  let timer;
  await Promise.race([all, new Promise((r) => { timer = setTimeout(r, MAX_WAIT); })]);
  clearTimeout(timer);
  return new Map(out);
}

// מה צפוי בין שתי שעות. null – אין תחזית לזמן הזה
export function summarize(series, from, to) {
  if (!series?.length) return null;
  const blocks = series.filter((b) => b.h && b.t < to && b.t + b.h * HOUR > from);
  if (!blocks.length || blocks[blocks.length - 1].t + blocks[blocks.length - 1].h * HOUR < Math.min(to, from + HOUR)) return null;
  // קטע של 6 שעות שרק חלקו בזמן הטיול – חלק יחסי מהגשם
  const share = (b) => (Math.min(to, b.t + b.h * HOUR) - Math.max(from, b.t)) / (b.h * HOUR);
  const temps = blocks.map((b) => b.temp);
  const has = (w) => blocks.some((b) => b.sym.includes(w));
  return {
    max: Math.round(Math.max(...temps)),
    min: Math.round(Math.min(...temps)),
    wind: Math.max(...blocks.map((b) => b.wind || 0)),
    rain: Math.round(blocks.reduce((n, b) => n + b.rain * share(b), 0) * 10) / 10,
    rainAll: blocks.reduce((n, b) => n + b.rain, 0), // כל הגשם בקטעים האלה, גם מחוץ לשעות הטיול – לסכנת שיטפונות
    thunder: has('thunder'),
    snow: has('snow') || has('sleet'),
    fog: has('fog'),
    cloudy: blocks.filter((b) => /cloudy|rain/.test(b.sym) && !b.sym.startsWith('partly')).length * 2 >= blocks.length,
  };
}

const DESERT = ['ים המלח ומדבר יהודה', 'הנגב', 'הערבה', 'איו"ש'];
const open = (p) => p.type === 'תצפית' || p.type === 'היסטוריה';
// ערוץ של נחל: בגשם חזק הוא עלול להיות מוצף
const isStream = (p) => !open(p) && /נחל|מפל|קניון|ואדי|ערוץ|גבים|ירדן|שניר|חצבני|בניאס/.test(`${p.name} ${p.description || ''}`);
// מערה מוסדרת – מתאימה גם בגשם
const isSheltered = (p) => p.type === 'היסטוריה' && /מער/.test(p.name);
const isEffort = (p) => p.type === 'מסלול' || p.difficulty === 'מאתגר' || p.visitMinutes >= 150;

// 2 = מסוכן או לא מתאים, לא מציעים. 1 = פחות נעים, מציעים רק אם אין טוב יותר. 0 = בסדר
// w – התחזית לשעות הטיול. floodRain – הגשם הכי חזק באזור, גם בלילה שלפני (שיטפון מגיע גם מגשם שירד רחוק)
export function judge(p, w, floodRain = 0) {
  if (!w) return { level: 0, notes: [] };
  const hits = [];
  const add = (level, kind, text) => hits.push({ level, kind, text });
  const desert = DESERT.includes(p.region);
  if (!isSheltered(p)) {
    if (desert && !open(p) && floodRain >= 2) add(2, 'flood', 'סכנת שיטפונות: צפוי גשם באזור');
    else if (isStream(p) && floodRain >= 10) add(2, 'flood', 'סכנת שיטפונות: צפוי גשם חזק באזור הנחל');
    if (w.thunder) add(2, 'thunder', 'צפויה סופת רעמים');
    if (w.snow && w.max <= 6) add(2, 'snow', 'צפוי שלג');
    if (w.rain >= 8) add(2, 'rain', 'צפוי גשם חזק');
    else if (w.rain >= 1.5) add(1, 'rain', 'צפוי גשם');
    if (w.wind >= 15) add(2, 'wind', 'צפויה רוח חזקה מאוד');
    else if (w.wind >= 11 && (p.type === 'תצפית' || isEffort(p))) add(1, 'wind', 'צפויה רוח חזקה');
    if (w.max >= 36 && isEffort(p)) add(2, 'heat', `חם מדי למאמץ: עד ${w.max} מעלות`);
    else if (w.max >= 40 && p.type !== 'מעיין') add(2, 'heat', `חום כבד: עד ${w.max} מעלות`);
    else if (w.max >= 33 && p.type !== 'מעיין') add(1, 'heat', `חם: עד ${w.max} מעלות. קחו הרבה מים וכובע`);
  }
  return { level: Math.max(0, ...hits.map((h) => h.level)), notes: hits };
}

/**
 * מזג האוויר בכל מקום, בשעות הטיול. מחזיר Map: id → { level, notes, w }.
 * departAt – מתי יוצאים, minutes – כמה זמן נמשך הטיול.
 * exact(p) – באילו מקומות לקחת תחזית לנקודה המדויקת (האזור של ההרפתקה). בשאר – התחזית הכללית.
 */
export async function weatherFor(places, departAt, minutes = 480, exact = () => true) {
  const out = new Map();
  const from = Date.parse(departAt) || Date.now();
  const to = from + Math.max(120, Math.min(minutes || 480, 720)) * 60000;
  if (from > Date.now() + 10 * 24 * HOUR || to < Date.now()) return out;
  const spots = places.filter(hasCoords);
  const cells = new Set([...spots.filter(exact).map(spotOf), ...spots.filter((p) => !exact(p)).map(cellOf)]); // המדויקות קודם
  // מדבר: גם הגשם בהרים שבסביבה, שממנו מגיע השיטפון
  for (const p of spots) {
    if (!DESERT.includes(p.region)) continue;
    for (const [a, b] of [[0.2, 0], [-0.2, 0], [0, -0.2], [0, -0.4]]) cells.add(cellOf({ lat: p.lat + a, lng: p.lng + b }));
  }
  const found = await forecasts(cells);
  const flood = new Map([...found].map(([c, s]) => [c, summarize(s, from - 12 * HOUR, to)?.rainAll || 0]));
  for (const p of spots) {
    const w = summarize(found.get(spotOf(p)) || found.get(cellOf(p)), from, to);
    if (!w) continue;
    const reach = DESERT.includes(p.region) ? 45 : 16;
    const near = Math.max(0, ...[...flood].filter(([c]) => c === cellOf(p) || c === spotOf(p) || airKm(cellPoint(c), p) <= reach).map(([, r]) => r));
    out.set(p.id, { ...judge(p, w, near), w });
  }
  return out;
}

// סיכום לתצוגה, לכמה תחנות יחד. null – אין תחזית
export function weatherSummary(stops, wx) {
  const list = stops.map((s) => ({ s, x: wx.get(s.id) })).filter((o) => o.x?.w);
  if (!list.length) return null;
  const ws = list.map((o) => o.x.w);
  const rain = Math.max(...ws.map((w) => w.rain));
  const notes = [];
  for (const { s, x } of list) {
    for (const n of x.notes) {
      const same = notes.find((m) => m.kind === n.kind);
      if (same) {
        same.names.push(s.name);
        if (n.level > same.level) Object.assign(same, { level: n.level, text: n.text });
      } else notes.push({ ...n, names: [s.name] });
    }
  }
  // סכנת שיטפונות כבר אומרת שיש גשם
  const shown = notes.filter((n) => !(n.kind === 'rain' && notes.some((m) => m.kind === 'thunder' || m.kind === 'flood')));
  const some = (k) => ws.some((w) => w[k]);
  return {
    place: [...new Set(list.map((o) => o.s.region).filter(Boolean))].join(' · '), // לאיזה אזור התחזית
    max: Math.max(...ws.map((w) => w.max)),
    min: Math.min(...ws.map((w) => w.min)),
    rain,
    icon: some('thunder') ? 'storm' : rain >= 0.5 ? 'rain' : some('cloudy') || some('fog') ? 'cloud' : 'sun',
    label: some('thunder') ? 'סופת רעמים' : some('snow') ? 'שלג' : rain >= 8 ? 'גשם חזק' : rain >= 1.5 ? 'גשם' : rain >= 0.5 ? 'אולי טפטוף' : 'בלי גשם',
    level: Math.max(...list.map((o) => o.x.level)),
    notes: shown.sort((a, b) => b.level - a.level),
  };
}
