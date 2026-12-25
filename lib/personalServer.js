// הרפתקאות אישיות: המנהל שולח למשתמש אחד הרפתקה שמתאימה לו.
// נשמר בפרופיל שלו בשרת (profile.personal), כמו מתנות המטבעות – בלי טבלה חדשה.
// כל הרפתקה: { id, title, stops: [ids], note, date, seenAt?, openedAt?, hidden? }
import crypto from 'crypto';
import { accountsToSend, accountsWithPersonal, getAccount, writeProfileRaw } from './accounts.js';
import { getRunsSince } from './runs.js';
import { findAdventure, PICK_TYPES, setLearning, setTripEnd, setTripPath } from './adventure.js';
import { getLearning } from './learning.js';
import { CITIES } from './origin.js';
import { airKm } from './travel.js';

const MAX = 10;
const parse = (v, d) => {
  try {
    return JSON.parse(v) ?? d;
  } catch {
    return d;
  }
};

export const personalOf = (account) => (Array.isArray(account?.profile?.personal) ? account.profile.personal : []);
export const visitedOf = (account) => Object.keys(parse(account?.data?.['thv-visited'], {}));

async function save(account, list) {
  await writeProfileRaw(account.email, { ...(account.profile || {}), personal: list.slice(-MAX) });
}

export async function sendPersonal(email, { title, stops, note }, places) {
  const a = await getAccount(email);
  if (!a) throw new Error('המשתמש לא נמצא');
  if (a.blocked) throw new Error('המשתמש חסום');
  const ids = [...new Set((Array.isArray(stops) ? stops : []).map(String))].filter((id) => places.some((p) => p.id === id)).slice(0, 6);
  if (!ids.length) throw new Error('בחרו לפחות תחנה אחת');
  const name = String(title || '').trim().slice(0, 60);
  if (!name) throw new Error('כתבו שם להרפתקה');
  const item = { id: crypto.randomUUID().slice(0, 12), title: name, stops: ids, note: String(note || '').trim().slice(0, 300), date: Date.now() };
  const list = [...personalOf(a), item];
  await save(a, list);
  return list.slice(-MAX);
}

export async function cancelPersonal(email, id) {
  const a = await getAccount(email);
  if (!a) throw new Error('המשתמש לא נמצא');
  const list = personalOf(a).filter((x) => x.id !== id);
  await save(a, list);
  return list;
}

// מוסיף לכל הרפתקה את המצב שלה: ראה / פתח / יצא / השלים.
// יציאה = הרפתקה שהמשתמש התחיל אחרי השליחה, עם אותן תחנות בדיוק.
const stopsKey = (ids) => [...(ids || [])].map(String).sort().join(',');
const DAY = 24 * 3600 * 1000;
export async function withStatus(rows) {
  if (!rows.length) return [];
  const runs = await getRunsSince(Math.min(...rows.map((x) => x.date)));
  return rows.map((x) => {
    const key = stopsKey(x.stops);
    // אותה הרפתקה נשלחה לו שוב? יציאה שייכת לשליחה האחרונה שלפניה
    const again = Math.min(...rows.filter((y) => y.email === x.email && y.date > x.date && stopsKey(y.stops) === key).map((y) => y.date));
    const mine = runs.filter((r) => {
      const at = Date.parse(r.started_at);
      return r.user_email.toLowerCase() === x.email && at >= x.date && at < again && stopsKey(r.stop_ids) === key;
    });
    const run = mine.find((r) => r.status === 'completed') || mine[0]; // יצא כמה פעמים – מראים את זו שהושלמה, או האחרונה
    if (!run) return { ...x, state: x.openedAt ? 'opened' : x.seenAt ? 'seen' : 'new' };
    const state = run.status === 'completed' ? 'done' : run.finished_at ? 'early' : Date.now() - Date.parse(run.started_at) < DAY ? 'out' : 'left';
    return {
      ...x,
      state,
      startedAt: Date.parse(run.started_at),
      finishedAt: run.finished_at ? Date.parse(run.finished_at) : null,
      reached: (run.stop_reviews || []).length,
      rating: run.final_rating || null,
      why: state === 'early' ? run.early_end_reason || '' : '',
    };
  });
}

// כל מה ששלחתי, לכל המשתמשים – מהחדש לישן
export async function allSent(places) {
  const rows = (await accountsWithPersonal()).flatMap((a) =>
    personalOf(a).map((x) => ({ ...x, email: a.email, user: { name: a.name, username: a.username, avatar: a.avatar }, stopNames: x.stops.map((id) => places.find((p) => p.id === id)?.name || 'מקום שנמחק') })),
  );
  return (await withStatus(rows)).sort((a, b) => b.date - a.date);
}

// למי אפשר לשלוח הרפתקה קיימת: כל משתמש, האם כבר קיבל אותה ובכמה מהתחנות שלה כבר היה
export async function recipientsFor(stops) {
  const key = stopsKey(stops);
  return (await accountsToSend()).map((a) => {
    const been = new Set(visitedOf(a));
    return { email: a.email, name: a.name, username: a.username, avatar: a.profile.avatar || '', got: personalOf(a).some((x) => stopsKey(x.stops) === key), been: stops.filter((id) => been.has(id)).length };
  });
}

// שליחת אותה הרפתקה לכמה אנשים. מחזיר למי נשלח ולמי לא
export async function sendToMany(emails, item, places) {
  const ok = [];
  const failed = [];
  for (const email of [...new Set(emails)].slice(0, 100)) {
    try {
      await sendPersonal(email, item, places);
      ok.push(email);
    } catch (e) {
      failed.push({ email, error: e.message });
    }
  }
  if (!ok.length) throw new Error(failed[0]?.error || 'בחרו למי לשלוח');
  return { ok, failed };
}
export const sentWithStatus = (email, list) => withStatus(list.map((x) => ({ ...x, email })));

// המשתמש ראה את ההודעה / פתח את ההרפתקה / הסיר אותה מהמסך שלו
export async function markPersonal(email, id, action) {
  const field = { seen: 'seenAt', open: 'openedAt', hide: 'hidden' }[action];
  if (!field) return;
  const a = await getAccount(email);
  const list = personalOf(a);
  const i = list.findIndex((x) => x.id === id);
  if (i < 0 || list[i][field]) return;
  const now = Date.now();
  const next = { ...list[i], seenAt: list[i].seenAt || now, [field]: now };
  await save(a, list.map((x, j) => (j === i ? next : x)));
}

// מה שהמשתמש רואה: בלי שמות התחנות (הן נחשפות כשפותחים את ההרפתקה)
export function forUser(account, places) {
  return personalOf(account)
    .filter((x) => !x.hidden)
    .map((x) => {
      const stops = x.stops.map((id) => places.find((p) => p.id === id)).filter(Boolean);
      if (!stops.length) return null;
      return {
        id: x.id,
        title: x.title,
        note: x.note || '',
        seen: !!x.seenAt,
        stops: stops.map((s) => s.id),
        regions: [...new Set(stops.map((s) => s.region))],
        types: [...new Set(stops.map((s) => s.type))],
        image: stops.find((s) => s.image)?.image || '',
      };
    })
    .filter(Boolean)
    .reverse();
}

// הצעה אוטומטית שמתאימה למשתמש: מהעיר שלו, הסוגים שהוא אוהב, ברמה של המקומות שכבר היה בהם,
// ורק מקומות שעוד לא היה בהם. avoid – הצעות קודמות (כדי ש"הצעה אחרת" באמת תהיה אחרת)
export async function suggestFor(account, places, avoid = []) {
  setTripEnd(null);
  setTripPath(null);
  setLearning(await getLearning(places).catch(() => null));
  const visited = visitedOf(account);
  const seen = new Set(visited);
  const sent = personalOf(account).flatMap((x) => x.stops);
  const p = account.profile || {};
  const city = p.city?.name ? (Number.isFinite(p.city.lat) && Number.isFinite(p.city.lng) ? p.city : CITIES.find((c) => c.name === p.city.name)) : null;
  const origin = city ? { lat: city.lat, lng: city.lng, label: city.name } : null;
  const types = (p.likes || []).filter((t) => PICK_TYPES.includes(t));
  // הסגנון: הרמה הנפוצה במקומות שכבר היה בהם
  const levels = places.filter((x) => seen.has(x.id)).map((x) => x.difficulty);
  const count = (l) => levels.filter((x) => x === l).length;
  const style = !levels.length ? 'קצת מזיעים' : count('מאתגר') >= levels.length * 0.4 ? 'באים לעבוד' : count('קל') > levels.length * 0.6 ? 'ברגוע' : 'קצת מזיעים';

  const skip = [...new Set([...visited, ...sent])];
  // יציאה בבוקר, ולא בשעה שבה המנהל במקרה יושב לשלוח
  const day = new Date();
  day.setUTCHours(6, 30, 0, 0);
  const tries = [
    { types, style, duration: 'חצי יום' },
    { types, style, duration: 'יום שלם' },
    { types, style: 'ברגוע', duration: 'יום שלם' },
    { types: [], style: 'קצת מזיעים', duration: 'יום שלם' },
  ];
  const old = new Set(avoid);
  // האזורים לפי הקרבה לעיר של המשתמש (בלי עיר – בסדר אקראי). "הצעה אחרת" מתקדמת לאזור הבא
  const spots = places.filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng));
  const regions = [...new Set(spots.map((x) => x.region))]
    .map((r) => ({ r, d: origin ? Math.min(...spots.filter((x) => x.region === r).map((x) => airKm(origin, x))) : Math.random() }))
    .sort((x, y) => x.d - y.d)
    .map((x) => x.r);
  let backup = null;
  for (const t of tries) {
    for (const region of [...regions, ...regions]) {
      const a = findAdventure(places, { mode: 'custom', ...t, region, origin, departAt: day.toISOString(), exclude: skip, noSuggestion: true, noFallback: true });
      if (a.noFresh || !a.stops?.length || (origin && !a.fit?.fits)) continue;
      const out = {
        title: a.title,
        stops: a.stops.map((s) => s.id),
        style: t.style,
        duration: t.duration,
        totalMinutes: origin ? a.plan.totalMinutes : null,
        reasons: [
          origin ? `יוצאים מ${origin.label}` : null,
          t.types.length ? `אוהב/ת: ${t.types.join(', ')}` : null,
          levels.length && t.style === style ? `סגנון: ${style}` : null,
          visited.length ? 'רק מקומות חדשים בשבילו/ה' : null,
        ].filter(Boolean),
      };
      if (old.has([...out.stops].sort().join(','))) {
        backup = backup || out;
        continue;
      }
      if (out.stops.length > 1) return out;
      backup = backup || out;
    }
  }
  return backup;
}
