// חשבונות משתמשים בצד השרת: אימייל → שם + כל הנתונים (JSON).
// עם Supabase – בטבלה app_users (supabase/migrations/007_app_users.sql). בלי – בקובץ (לא נשמר לאורך זמן ב-Vercel).

import { readFile, writeFile } from 'fs/promises';
import { dataFile } from './storage.js';
import crypto from 'crypto';
import { hasSupabase, sb } from './db.js';

const MAX_DATA = 400_000; // גבול לגודל הנתונים של משתמש אחד

async function readFileAll() {
  try {
    return JSON.parse(await readFile(await dataFile('accounts.json'), 'utf8'));
  } catch {
    return {};
  }
}
async function writeFileAll(all) {
  await writeFile(await dataFile('accounts.json'), JSON.stringify(all));
}

export async function getAccount(email) {
  if (hasSupabase) {
    const rows = await sb('GET', 'app_users', { query: `?select=*&email=eq.${encodeURIComponent(email)}&limit=1` });
    const r = rows?.[0];
    return r ? { email: r.email, name: r.name, username: r.username || '', profile: r.profile || {}, data: r.data || {}, updatedAt: Date.parse(r.updated_at), passwordHash: r.password_hash || '', blocked: !!r.blocked } : null;
  }
  const a = (await readFileAll())[email];
  return a ? { email, ...a } : null;
}

// יוצר חשבון אם אין (בלי לדרוס נתונים קיימים). מחזיר את החשבון.
export async function ensureAccount(email, name) {
  const found = await getAccount(email);
  if (found) return found;
  const now = Date.now();
  if (hasSupabase) {
    await sb('POST', 'app_users', { body: { email, name, data: {} }, prefer: 'return=minimal,resolution=ignore-duplicates' });
  } else {
    const all = await readFileAll();
    all[email] = { name, data: {}, updatedAt: now };
    await writeFileAll(all);
  }
  return { email, name, data: {}, updatedAt: 0 };
}

export async function saveAccountData(email, name, data) {
  const json = JSON.stringify(data || {});
  if (json.length > MAX_DATA) throw new Error('too big');
  const now = new Date();
  if (hasSupabase) {
    await sb('POST', 'app_users', { body: { email, name, data, updated_at: now.toISOString() }, prefer: 'return=minimal,resolution=merge-duplicates' });
  } else {
    const all = await readFileAll();
    all[email] = { ...(all[email] || {}), name, data, updatedAt: now.getTime() };
    await writeFileAll(all);
  }
  return now.getTime();
}

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

// האם שם המשתמש תפוס (על ידי מישהו אחר)
export async function usernameTaken(username, email) {
  if (!username) return false;
  if (hasSupabase) {
    const rows = await sb('GET', 'app_users', { query: `?select=email&username=eq.${encodeURIComponent(username)}&limit=1` });
    return !!rows?.[0] && rows[0].email !== email;
  }
  const all = await readFileAll();
  return Object.entries(all).some(([e, a]) => a.username === username && e !== email);
}

// פרטי הפרופיל שמותר לשמור (בלי תמונה גדולה מדי)
export function cleanProfile(p = {}) {
  const out = {};
  const y = Number(p.birthYear);
  if (y >= 1920 && y <= new Date().getFullYear()) out.birthYear = y;
  if (p.city && typeof p.city === 'object' && p.city.name) {
    out.city = { name: String(p.city.name).slice(0, 60) };
    if (Number.isFinite(p.city.lat) && Number.isFinite(p.city.lng)) Object.assign(out.city, { lat: p.city.lat, lng: p.city.lng });
  }
  if (Array.isArray(p.likes)) out.likes = p.likes.filter((t) => ['מעיין', 'תצפית', 'מסלול'].includes(t));
  if (typeof p.avatar === 'string' && p.avatar.startsWith('data:image/') && p.avatar.length < 90_000) out.avatar = p.avatar;
  if (p.mapHidden === true) out.mapHidden = true; // "להסתיר את המפה שלי" (ברירת מחדל: גלויה לכולם)
  return out;
}

// עדכון שם / שם משתמש / פרופיל (בלי לגעת בנתונים)
export async function updateAccountInfo(email, { name, username, profile }) {
  const patch = {};
  if (name) patch.name = String(name).slice(0, 60);
  if (username !== undefined) patch.username = username || null;
  if (profile) {
    // מתנות מטבעות, הרפתקאות אישיות והצעות למקומות – נשארות גם כשהטלפון שומר את הפרופיל שלו
    const cur = await getAccount(email).catch(() => null);
    patch.profile = { ...profile };
    for (const k of ['coinGifts', 'personal', 'suggestions']) if (cur?.profile?.[k]?.length) patch.profile[k] = cur.profile[k];
  }
  if (hasSupabase) {
    await sb('PATCH', 'app_users', { query: `?email=eq.${encodeURIComponent(email)}`, body: patch, prefer: 'return=minimal' });
    return;
  }
  const all = await readFileAll();
  all[email] = { ...(all[email] || { data: {}, updatedAt: 0 }), ...patch };
  await writeFileAll(all);
}

// ---- סיסמאות (scrypt עם salt; לא שומרים את הסיסמה עצמה) ----
export const okPassword = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 100;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${h}`;
}

export function checkPassword(password, stored) {
  if (!stored || typeof password !== 'string') return false;
  const [, salt, h] = stored.split('$');
  if (!salt || !h) return false;
  const got = crypto.scryptSync(password, salt, 32);
  const want = Buffer.from(h, 'hex');
  return want.length === got.length && crypto.timingSafeEqual(got, want);
}

export async function setPassword(email, password) {
  const password_hash = hashPassword(password);
  if (hasSupabase) {
    await sb('PATCH', 'app_users', { query: `?email=eq.${encodeURIComponent(email)}`, body: { password_hash }, prefer: 'return=minimal' });
    return;
  }
  const all = await readFileAll();
  if (all[email]) all[email].passwordHash = password_hash;
  await writeFileAll(all);
}

// כניסה עם אימייל או שם משתמש: מחזיר את האימייל של החשבון (או את מה שהוקלד, אם זה אימייל)
export async function resolveLogin(identifier) {
  const id = String(identifier || '').trim().toLowerCase().replace(/^@/, '').slice(0, 120);
  if (id.includes('@')) return id;
  if (!USERNAME_RE.test(id)) return '';
  if (hasSupabase) {
    const rows = await sb('GET', 'app_users', { query: `?select=email&username=eq.${encodeURIComponent(id)}&limit=1` });
    return rows?.[0]?.email || '';
  }
  const all = await readFileAll();
  return Object.entries(all).find(([, a]) => a.username === id)?.[0] || '';
}

// "da***@gmail.com" – להצגה בלי לחשוף את כל האימייל
export const maskEmail = (e) => e.replace(/^(.{2}).*(@.*)$/, '$1***$2');

// ---- מפות ציבוריות: חיפוש משתמשים והמפה של משתמש ----
const publicVisited = (data) => {
  let v = {};
  try {
    v = JSON.parse(data?.['thv-visited'] || '{}') || {};
  } catch {}
  // רק המקומות – בלי תאריכים ובלי שמות ההרפתקאות
  return Object.values(v)
    .filter((p) => p && p.id)
    .map((p) => ({ id: p.id, name: p.name, region: p.region, type: p.type, lat: p.lat, lng: p.lng, visits: (p.visits || []).map(() => ({})) }));
};
const doneCount = (data) => {
  try {
    return (JSON.parse(data?.['thv-adventures-done'] || '[]') || []).filter((a) => a.status !== 'partial').length;
  } catch {
    return 0;
  }
};

export async function searchUsers(q, limit = 20) {
  const term = String(q || '').trim().toLowerCase().replace(/^@/, '').replace(/[*,()%]/g, '').slice(0, 40);
  let rows = [];
  if (hasSupabase) {
    const filter = term ? `&or=(username.ilike.*${encodeURIComponent(term)}*,name.ilike.*${encodeURIComponent(term)}*)` : '';
    rows = (await sb('GET', 'app_users', { query: `?select=name,username,profile,data&username=not.is.null${filter}&order=updated_at.desc&limit=${limit * 2}` })) || [];
  } else {
    rows = Object.values(await readFileAll()).filter((a) => a.username && (!term || a.username.includes(term) || (a.name || '').toLowerCase().includes(term)));
  }
  return rows
    .filter((r) => !r.profile?.mapHidden)
    .slice(0, limit)
    .map((r) => ({ name: r.name, username: r.username, avatar: r.profile?.avatar || '', city: r.profile?.city?.name || '', places: publicVisited(r.data).length }));
}

export async function publicProfile(username) {
  const u = String(username || '').trim().toLowerCase().replace(/^@/, '');
  if (!USERNAME_RE.test(u)) return null;
  let r = null;
  if (hasSupabase) r = (await sb('GET', 'app_users', { query: `?select=name,username,profile,data,created_at&username=eq.${encodeURIComponent(u)}&limit=1` }))?.[0];
  else r = Object.values(await readFileAll()).find((a) => a.username === u);
  if (!r) return null;
  if (r.profile?.mapHidden) return { name: r.name, username: r.username, hidden: true };
  return {
    name: r.name,
    username: r.username,
    avatar: r.profile?.avatar || '',
    city: r.profile?.city?.name || '',
    likes: r.profile?.likes || [],
    places: publicVisited(r.data),
    adventures: doneCount(r.data),
  };
}

// ---- ניהול משתמשים (למנהל) ----
export async function setBlocked(email, blocked) {
  if (hasSupabase) return sb('PATCH', 'app_users', { query: `?email=eq.${encodeURIComponent(email)}`, body: { blocked: !!blocked }, prefer: 'return=minimal' });
  const all = await readFileAll();
  if (all[email]) all[email].blocked = !!blocked;
  await writeFileAll(all);
}

// מתי המשתמש נכנס לאחרונה (אם אין עדיין עמודה – לא נורא)
export async function touchLogin(email) {
  try {
    if (hasSupabase) await sb('PATCH', 'app_users', { query: `?email=eq.${encodeURIComponent(email)}`, body: { last_login: new Date().toISOString() }, prefer: 'return=minimal' });
  } catch {}
}

const parse = (v, d) => {
  try {
    return JSON.parse(v) ?? d;
  } catch {
    return d;
  }
};

export async function listUsers() {
  let rows;
  if (hasSupabase) {
    try {
      rows = await sb('GET', 'app_users', { query: '?select=email,name,username,profile,data,created_at,updated_at,blocked,last_login&order=created_at.desc&limit=1000' });
    } catch {
      rows = await sb('GET', 'app_users', { query: '?select=email,name,username,profile,data,created_at,updated_at&order=created_at.desc&limit=1000' });
    }
  } else rows = Object.entries(await readFileAll()).map(([email, a]) => ({ email, ...a }));
  return rows.map((r) => {
    const d = r.data || {};
    const wallet = parse(d['thv-wallet'], null);
    const p = r.profile || {};
    return {
      email: r.email,
      name: r.name,
      username: r.username || '',
      avatar: p.avatar || '',
      city: p.city?.name || '',
      birthYear: p.birthYear || null,
      likes: p.likes || [],
      mapHidden: !!p.mapHidden,
      coins: wallet ? wallet.coins : null,
      pendingCoins: (p.coinGifts || []).reduce((x, g) => x + (g.amount || 0), 0),
      adventures: parse(d['thv-adventures-done'], []).filter((a) => a.status !== 'partial').length,
      places: Object.keys(parse(d['thv-visited'], {})).length,
      quests: (parse(d['thv-quest'], {}).completed || []).length,
      createdAt: r.created_at || null,
      updatedAt: r.updated_at || null,
      lastLogin: r.last_login || null,
      blocked: !!r.blocked,
    };
  });
}

// מנהל: הוספת (או הורדת, במספר שלילי) מטבעות למשתמש.
// נשמר כ"מתנה שמחכה" בפרופיל בשרת. בפעם הבאה שהמשתמש פותח את האפליקציה: המטבעות נכנסים לארנק שלו
// וקופצת לו הודעה "קיבלת X מטבעות". (כך זה לא נמחק אם הטלפון שלו ישלח נתונים ישנים יותר)
export async function addCoins(email, amount, reason = '') {
  const n = Math.round(Number(amount)) || 0;
  if (!n) throw new Error('כתבו כמה מטבעות');
  const a = await getAccount(email);
  if (!a) throw new Error('המשתמש לא נמצא');
  const gift = { id: crypto.randomUUID().slice(0, 12), amount: n, reason: String(reason || '').slice(0, 80), date: Date.now() };
  const profile = { ...(a.profile || {}), coinGifts: [...(a.profile?.coinGifts || []), gift].slice(-20) };
  await writeProfileRaw(email, profile);
  const wallet = parse(a.data?.['thv-wallet'], null);
  return { coins: wallet ? wallet.coins : null, pending: profile.coinGifts.reduce((x, g) => x + g.amount, 0) };
}

// המשתמש קיבל את המתנות (המטבעות נכנסו לארנק שלו) – מוחקים אותן
export async function ackGifts(email, ids) {
  const a = await getAccount(email);
  if (!a?.profile?.coinGifts?.length) return;
  const profile = { ...a.profile, coinGifts: a.profile.coinGifts.filter((g) => !ids.includes(g.id)) };
  await writeProfileRaw(email, profile);
}

export async function writeProfileRaw(email, profile) {
  if (hasSupabase) return sb('PATCH', 'app_users', { query: `?email=eq.${encodeURIComponent(email)}`, body: { profile }, prefer: 'return=minimal' });
  const all = await readFileAll();
  if (all[email]) all[email].profile = profile;
  await writeFileAll(all);
}

// כל המשתמשים שהמנהל שלח להם הרפתקה אישית
export async function accountsWithPersonal() {
  let rows;
  if (hasSupabase) rows = await sb('GET', 'app_users', { query: '?select=email,name,username,profile&profile->personal=not.is.null&limit=1000' });
  else rows = Object.entries(await readFileAll()).map(([email, a]) => ({ email, ...a }));
  return (rows || []).filter((r) => r.profile?.personal?.length).map((r) => ({ email: r.email, name: r.name, username: r.username || '', avatar: r.profile.avatar || '', profile: r.profile }));
}

// כל המשתמשים שהציעו מקומות
export async function accountsWithSuggestions() {
  let rows;
  if (hasSupabase) rows = await sb('GET', 'app_users', { query: '?select=email,name,username,profile&profile->suggestions=not.is.null&limit=1000' });
  else rows = Object.entries(await readFileAll()).map(([email, a]) => ({ email, ...a }));
  return (rows || []).filter((r) => r.profile?.suggestions?.length).map((r) => ({ email: r.email, name: r.name, username: r.username || '', avatar: r.profile.avatar || '', profile: r.profile }));
}

// לבחירת נמענים בניהול: כל המשתמשים שלא נחסמו, עם המקומות שהיו בהם וההרפתקאות שכבר נשלחו להם
export async function accountsToSend() {
  let rows;
  if (hasSupabase) {
    const q = (cols) => sb('GET', 'app_users', { query: `?select=${cols}&order=name.asc&limit=1000` });
    rows = await q('email,name,username,profile,data,blocked').catch(() => q('email,name,username,profile,data'));
  } else rows = Object.entries(await readFileAll()).map(([email, a]) => ({ email, ...a }));
  return (rows || []).filter((r) => !r.blocked).map((r) => ({ email: r.email, name: r.name, username: r.username || '', profile: r.profile || {}, data: r.data || {} }));
}
