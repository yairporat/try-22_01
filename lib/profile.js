// פרופיל המשתמש והמטבעות. נשמרים במכשיר (localStorage), ומסונכרנים לשרת כדי לעבור בין מכשירים (lib/sync.js).

import { applyData, hasUnsent, installSync, pullOnce, pushNow, wipeDevice } from './sync.js';

const PROFILE_KEY = 'thv-profile';
const WALLET_KEY = 'thv-wallet';

export const START_COINS = 100;
export const ADVENTURE_REWARD = 25; // ישן – היום הניקוד לפי התחנות (adventurePoints)

// ניקוד הרפתקה: לפי התחנות שבה. תחנה ברגוע (קל) = 20, קצת מזיעים (בינוני) = 30, באים לעבוד (מאתגר) = 40.
// מורידים או מחליפים תחנה – הניקוד משתנה.
export const STOP_POINTS = { 'קל': 20, 'בינוני': 30, 'מאתגר': 40 };
// noCoins – הרפתקה שבנו ממקומות שכבר היו בהם: על המקומות האלה לא מקבלים מטבעות שוב
export const stopPoints = (s) => (s?.noCoins ? 0 : STOP_POINTS[s?.difficulty] || 20);
export const adventurePoints = (stops = []) => stops.reduce((n, s) => n + stopPoints(s), 0);

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// ---- פרופיל ----
export const loadProfile = () => read(PROFILE_KEY);

export function register({ name, email }) {
  const profile = { name: name.trim(), email: email.trim().toLowerCase(), createdAt: Date.now() };
  write(PROFILE_KEY, profile);
  remember(profile);
  return profile;
}

// עוגייה לשנה בשרת, כדי לזכור את המשתמש גם אם הדפדפן מחק את הנתונים במכשיר
function remember(profile) {
  try {
    fetch('/api/remember', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: profile.name, email: profile.email }) }).catch(() => {});
  } catch {}
}

// מחזיר את הפרופיל: מהמכשיר, ואם נמחק – משחזר מהעוגייה. null = משתמש חדש באמת
// (וגם מושך מהשרת נתונים חדשים יותר, אם שיחקו במכשיר אחר)
export async function restoreProfile() {
  installSync();
  const local = loadProfile();
  if (local) {
    remember(local);
    await Promise.race([pullOnce(), new Promise((r) => setTimeout(r, 2500))]);
    return local;
  }
  try {
    const { user } = await (await fetch('/api/remember', { cache: 'no-store' })).json();
    if (!user) return null;
    const profile = { name: user.name, email: user.email, createdAt: Date.now() };
    write(PROFILE_KEY, profile);
    await Promise.race([pullOnce(), new Promise((r) => setTimeout(r, 2500))]);
    return profile;
  } catch {
    return null;
  }
}

// כניסה / הרשמה בשני שלבים: 1) שולחים קוד למייל  2) מקלידים את הקוד ונכנסים לחשבון (מכל מכשיר)
// startAuth → { codeSent, existing } או { error, field, notFound }
export async function startAuth({ email, mode, username = '' }) {
  try {
    const res = await fetch('/api/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, mode, username }) });
    const j = await res.json();
    if (!res.ok) return { error: j.error || 'משהו השתבש', field: j.field, notFound: !!j.notFound };
    return j;
  } catch {
    return { error: 'אין חיבור לשרת. נסו שוב בעוד רגע.' };
  }
}

// verifyAuth → { profile, isNew } או { error }
export async function verifyAuth({ email, code = '', mode, name = '', username = '', profile: extra = null, newPassword = '' }) {
  installSync();
  let j = {};
  try {
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, mode, name, username, profile: extra, newPassword }),
    });
    j = await res.json();
    if (!res.ok) return { error: j.error || 'משהו השתבש', reason: j.reason };
  } catch {
    return { error: 'אין חיבור לשרת. נסו שוב בעוד רגע.' };
  }
  return applyLogin(j);
}

// אחרי כניסה מוצלחת: שומרים את הפרופיל וטוענים את הנתונים של החשבון למכשיר
function applyLogin(j) {
  const profile = { name: j.name, email: j.email, username: j.username || '', ...(j.profile || {}), createdAt: Date.now() };
  const hasServerData = j.data && Object.keys(j.data).length > 0;
  const prev = loadProfile() || read(LAST_KEY);
  const sameUser = prev?.email === j.email;
  const keepLocal = sameUser && hasUnsent(); // אותו משתמש, עם שינויים שעוד לא נשלחו – שומרים אותם ושולחים
  if (keepLocal) {
    write(PROFILE_KEY, profile);
    pushNow();
    return { profile, isNew: !!j.isNew };
  }
  if (hasServerData) applyData(j.data, j.updatedAt); // החשבון מהשרת – עם המטבעות, ההיסטוריה והמועדפים
  else if (!sameUser) applyData({}, 0); // חשבון חדש במכשיר שהיה בו משתמש אחר – מתחילים נקי
  write(PROFILE_KEY, profile);
  if (!hasServerData) pushNow();
  return { profile, isNew: !!j.isNew };
}

// עדכון הפרופיל במכשיר ובשרת. מחזיר את הפרופיל, או { error } אם השרת סירב (למשל שם משתמש תפוס)
export async function saveProfileInfo(changes) {
  const cur = loadProfile() || {};
  const next = { ...cur, ...changes };
  try {
    const res = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cur.email,
        info: { name: next.name, username: next.username, profile: { birthYear: next.birthYear, city: next.city, likes: next.likes, avatar: next.avatar, mapHidden: !!next.mapHidden } },
      }),
    });
    if (res.status === 400 || res.status === 409) return { error: (await res.json()).error };
  } catch {}
  write(PROFILE_KEY, next);
  return next;
}

export function updateProfile(changes) {
  const profile = { ...loadProfile(), ...changes };
  write(PROFILE_KEY, profile);
  saveProfileInfo(changes);
  return profile;
}

// כניסה עם אימייל וסיסמה → { profile } או { error, needsCode, notFound }
export async function passwordLogin({ email, password }) {
  installSync();
  try {
    const res = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const j = await res.json();
    if (!res.ok) return { error: j.error || 'משהו השתבש', needsCode: !!j.needsCode, notFound: !!j.notFound };
    return applyLogin(j);
  } catch {
    return { error: 'אין חיבור לשרת. נסו שוב בעוד רגע.' };
  }
}

// חזרנו מ-Google: השרת כבר שמר את עוגיית הכניסה – טוענים את החשבון למכשיר → { profile, isNew } או { error }
export async function googleLogin(isNew) {
  installSync();
  try {
    const res = await fetch('/api/account', { cache: 'no-store' });
    const { account, error } = await res.json();
    if (!res.ok || !account) return { error: error || 'הכניסה עם Google לא הצליחה. נסו שוב.' };
    const r = applyLogin({ ...account, isNew });
    if (isNew) fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: account.name, email: account.email }) }).catch(() => {});
    return r;
  } catch {
    return { error: 'אין חיבור לשרת. נסו שוב בעוד רגע.' };
  }
}

// גיל לפי שנת לידה
export const ageFrom = (birthYear) => (birthYear ? new Date().getFullYear() - birthYear : null);

// בהתנתקות שומרים את השם והאימייל, כדי להציע אותם במילוי אוטומטי בהרשמה הבאה
const LAST_KEY = 'thv-last-details';
export function logout() {
  const p = loadProfile();
  pushNow(); // שולחים לשרת את מה שעוד לא נשלח, לפני היציאה
  if (p) write(LAST_KEY, { name: p.name, email: p.email });
  write(PROFILE_KEY, null);
  try {
    fetch('/api/remember', { method: 'DELETE' }).catch(() => {});
  } catch {}
}

// מחיקת החשבון לצמיתות, בשרת ובמכשיר הזה. מחזיר { error } אם לא הצליח
export async function deleteAccount() {
  const p = loadProfile();
  try {
    const res = await fetch('/api/account', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'delete', email: p?.email }) });
    if (!res.ok) return { error: (await res.json().catch(() => ({}))).error || 'המחיקה לא הצליחה. נסו שוב.' };
  } catch {
    return { error: 'אין חיבור לשרת. נסו שוב בעוד רגע.' };
  }
  try {
    // מפסיקים גם את ההתראות לטלפון הזה
    const reg = await navigator.serviceWorker?.getRegistration();
    await (await reg?.pushManager?.getSubscription())?.unsubscribe();
  } catch {}
  wipeDevice();
  return {};
}
export const loadLastDetails = () => read(LAST_KEY);

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

// ---- מטבעות ----
// history: [{ date, amount, reason }]
export function loadWallet() {
  return read(WALLET_KEY) || { coins: START_COINS, history: [] };
}
export const saveWallet = (wallet) => write(WALLET_KEY, wallet);

// מוסיף מטבעות על סיום הרפתקה. tripId מונע זיכוי כפול של אותה הרפתקה.
export function awardAdventure(tripId, title, amount = ADVENTURE_REWARD) {
  const wallet = loadWallet();
  if (wallet.history.some((h) => h.tripId === tripId)) return wallet;
  const next = {
    coins: wallet.coins + amount,
    history: [{ date: Date.now(), amount, reason: title, tripId }, ...wallet.history],
  };
  write(WALLET_KEY, next);
  return next;
}

// מנהל: הוספה (או הורדה, במספר שלילי) של מטבעות במכשיר הזה, בלי לסיים הרפתקה
export function adjustCoins(amount, reason = 'עדכון ידני של המנהל') {
  const wallet = loadWallet();
  const n = Math.round(Number(amount)) || 0;
  const next = {
    coins: Math.max(0, wallet.coins + n),
    history: [{ date: Date.now(), amount: n, reason }, ...wallet.history],
  };
  write(WALLET_KEY, next);
  return next;
}
