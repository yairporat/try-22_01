// מקומות שמטיילים מציעים. נשמר בפרופיל של המציע בשרת (profile.suggestions), כמו ההרפתקאות האישיות – בלי טבלה חדשה,
// ולכן נמחק יחד עם החשבון. שום הצעה לא מופיעה באפליקציה לפני שהמנהל פתח אותה, בדק ושמר אותה כמקום.
// כל הצעה: { id, name, type, location, lat, lng, region, description, difficulty, photos, date, status: 'new' | 'added' | 'no', placeId?, reward?: 'due' | 'paid' }
import crypto from 'crypto';
import { accountsWithSuggestions, getAccount, writeProfileRaw } from './accounts.js';
import { storagePath } from './db.js';
import { loadPlaces } from './places.js';
import { regionOf } from './regions.js';
import { isUrl, parseLatLng, resolveShortLink } from './sheet.js';

const MAX_OPEN = 10; // כמה הצעות יכולות לחכות לבדיקה
const MAX_KEEP = 40;
export const SUGGEST_REWARD = 50; // מטבעות על מקום שנכנס לאפליקציה
export const SUGGEST_TYPES = ['מעיין', 'תצפית', 'מסלול', 'היסטוריה'];
const LEVELS = ['קל', 'בינוני', 'מאתגר'];
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const inIsrael = (p) => p && p.lat > 29.3 && p.lat < 33.6 && p.lng > 34.1 && p.lng < 36;

export const suggestionsOf = (account) => (Array.isArray(account?.profile?.suggestions) ? account.profile.suggestions : []);
const save = (account, list) => writeProfileRaw(account.email, { ...(account.profile || {}), suggestions: list });
// רק מפות גוגל: את הקישור השרת פותח בעצמו, ולכן לא פותחים כתובת אחרת
const isMaps = (u) => {
  try {
    const { protocol, hostname, pathname } = new URL(u);
    if (hostname === 'goo.gl') return protocol === 'https:' && pathname.startsWith('/maps/');
    return protocol === 'https:' && /^(maps\.app\.goo\.gl|maps\.google\.com|(www\.)?google\.(com|co\.il))$/.test(hostname);
  } catch {
    return false;
  }
};

export async function addSuggestion(email, b) {
  const a = await getAccount(email);
  if (!a) throw new Error('צריך להתחבר מחדש');
  if (a.blocked) throw new Error('החשבון חסום');
  const list = suggestionsOf(a);
  if (list.filter((x) => x.status === 'new').length >= MAX_OPEN) throw new Error('יש לך כבר 10 הצעות שמחכות לבדיקה. אחרי שנבדוק אותן אפשר להציע עוד.');
  const name = str(b.name, 80);
  if (!name) throw new Error('כתבו את שם המקום');
  const type = SUGGEST_TYPES.includes(b.type) ? b.type : '';
  if (!type) throw new Error('בחרו סוג מקום');
  let location = str(b.location, 500);
  let at = Number.isFinite(b.lat) && Number.isFinite(b.lng) ? { lat: b.lat, lng: b.lng } : null;
  if (at) location = `https://www.google.com/maps?q=${at.lat.toFixed(6)},${at.lng.toFixed(6)}`;
  else {
    if (isUrl(location) && !isMaps(location)) throw new Error('הדביקו קישור מגוגל מפות');
    at = parseLatLng(location) || (isMaps(location) ? await resolveShortLink(location) : null);
  }
  if (!at) throw new Error('לא זיהינו את המיקום. הדביקו קישור שיתוף מגוגל מפות, או לחצו "אני נמצא שם עכשיו".');
  if (!inIsrael(at)) throw new Error('המיקום הזה מחוץ לאזור של האפליקציה');
  const item = {
    id: crypto.randomUUID().slice(0, 12),
    name,
    type,
    location,
    lat: at.lat,
    lng: at.lng,
    region: regionOf({ name, lat: at.lat, lng: at.lng }) || '',
    description: str(b.description, 1000),
    difficulty: LEVELS.includes(b.difficulty) ? b.difficulty : '',
    photos: (Array.isArray(b.photos) ? b.photos : []).map((x) => str(x, 400)).filter((u) => storagePath(u) || /^\/uploads\//.test(u)).slice(0, 4),
    date: Date.now(),
    status: 'new',
  };
  const next = [...list, item].slice(-MAX_KEEP);
  await save(a, next);
  return next;
}

// המציע מתחרט – רק כל עוד לא בדקו את ההצעה
export async function dropSuggestion(email, id) {
  const a = await getAccount(email);
  const next = suggestionsOf(a).filter((x) => !(x.id === id && x.status === 'new'));
  if (a) await save(a, next);
  return next;
}

export const forSuggester = (list) => [...list].reverse().map(({ id, name, type, region, date, status, reward }) => ({ id, name, type, region, date, status: reward === 'due' ? 'soon' : status }));

export async function allSuggestions() {
  const rows = (await accountsWithSuggestions()).flatMap((a) => suggestionsOf(a).map((x) => ({ ...x, email: a.email, user: { name: a.name, username: a.username, avatar: a.avatar } })));
  return rows.sort((x, y) => (x.status === 'new' ? 0 : 1) - (y.status === 'new' ? 0 : 1) || y.date - x.date);
}

export async function markSuggestion(email, id, status, placeId = '') {
  if (!['new', 'added', 'no'].includes(status)) throw new Error('בקשה לא תקינה');
  const a = await getAccount(email);
  if (!a) throw new Error('המשתמש לא נמצא');
  const list = suggestionsOf(a).map((x) => (x.id === id ? { ...x, status, ...(placeId ? { placeId } : null), ...(status === 'added' && !x.reward ? { reward: 'due' } : null) } : x));
  const paid = await payRewards(a, list);
  if (!paid) await save(a, list);
}

// מקום שאושר ומופיע באפליקציה: 50 מטבעות והודעה למי שהציע (מתנה שמחכה, כמו מטבעות מהמנהל – components/SyncAgent.jsx).
// פעם אחת לכל הצעה. מקום שנשמר מוסתר – ההודעה יוצאת רק כשהוא נפתח לכולם. מחזיר את הפרופיל החדש, או null אם אין מה לשלוח.
export async function payRewards(account, list = suggestionsOf(account)) {
  const due = list.filter((x) => x.reward === 'due' && x.placeId);
  if (!due.length || account.blocked) return null;
  const places = new Map((await loadPlaces()).map((p) => [p.id, p])); // בלי המוסתרים
  const ready = due.filter((x) => places.has(x.placeId));
  if (!ready.length) return null;
  const gifts = ready.map((x) => {
    const p = places.get(x.placeId);
    return { id: `place-${x.id}`, amount: SUGGEST_REWARD, reason: `המקום שהצעת נוסף: ${p.name}`.slice(0, 120), date: Date.now(), place: { name: p.name, image: p.image || x.photos?.[0] || '' } };
  });
  const profile = {
    ...(account.profile || {}),
    suggestions: list.map((x) => (ready.includes(x) ? { ...x, reward: 'paid' } : x)),
    coinGifts: [...(account.profile?.coinGifts || []).filter((g) => !gifts.some((n) => n.id === g.id)), ...gifts].slice(-20),
  };
  await writeProfileRaw(account.email, profile);
  return profile;
}
