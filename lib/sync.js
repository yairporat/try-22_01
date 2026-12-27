// סנכרון הנתונים של המשתמש בין מכשירים.
// הנתונים נשמרים במכשיר (localStorage) כמו קודם, ובכל שינוי נשלחים גם לשרת (אחרי שנייה וחצי).
// בכניסה לאפליקציה (או התחברות ממכשיר אחר) – אם בשרת יש גרסה חדשה יותר, היא נטענת למכשיר.

// מה עובר בין מכשירים
export const SYNC_KEYS = [
  'thv-wallet', // מטבעות והיסטוריית זיכויים
  'thv-favorites',
  'thv-saved-adventures',
  'thv-adventures-done',
  'thv-visited',
  'thv-surprise-history',
  'thv-origin',
  'thv-origin-custom',
  'thv-current-adventure',
  'thv-trip', // הרפתקה באמצע
  'thv-quest', // ההתקדמות במסע (התיבה)
];
const AT_KEY = 'thv-sync-at'; // מתי הנתונים במכשיר הזה עודכנו מהשרת / נשלחו אליו
const DIRTY_KEY = 'thv-sync-dirty'; // יש שינויים שעוד לא נשלחו
const PROFILE_KEY = 'thv-profile';

let installed = false;
let applying = false;
let timer = null;

const ls = () => (typeof window !== 'undefined' ? window.localStorage : null);
const rawSet = (k, v) => Storage.prototype.setItem.call(ls(), k, v);
const rawRemove = (k) => Storage.prototype.removeItem.call(ls(), k);

function profile() {
  try {
    return JSON.parse(ls().getItem(PROFILE_KEY));
  } catch {
    return null;
  }
}

export function collect() {
  const data = {};
  for (const k of SYNC_KEYS) {
    const v = ls().getItem(k);
    if (v !== null) data[k] = v;
  }
  return data;
}

// טוען את הנתונים מהשרת למכשיר (מחליף את מה שיש)
export function applyData(data, updatedAt) {
  applying = true;
  try {
    for (const k of SYNC_KEYS) {
      if (data && typeof data[k] === 'string') rawSet(k, data[k]);
      else rawRemove(k);
    }
    rawSet(AT_KEY, String(updatedAt || Date.now()));
    rawRemove(DIRTY_KEY);
  } finally {
    applying = false;
  }
}

// החשבון נמחק: מנקים מהמכשיר הזה את כל מה שהאפליקציה שמרה בו
export function wipeDevice() {
  applying = true; // שלא יישלח שום דבר לשרת
  if (timer) clearTimeout(timer);
  timer = null;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      for (const k of Object.keys(store)) if (k.startsWith('thv')) Storage.prototype.removeItem.call(store, k);
    } catch {}
  }
}
function accountGone() {
  wipeDevice();
  window.location.replace('/welcome?deleted=1');
  return new Promise(() => {}); // עוברים מסך – לא ממשיכים מכאן
}

export async function pushNow() {
  const p = profile();
  if (!p?.email) return undefined;
  try {
    const res = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: p.email, name: p.name, data: collect() }),
      keepalive: true,
    });
    if (res.status === 401) return 401;
    if (res.status === 410) return accountGone();
    const j = await res.json();
    if (res.ok && j.updatedAt) {
      rawSet(AT_KEY, String(j.updatedAt));
      rawRemove(DIRTY_KEY);
    }
  } catch {}
  return undefined;
}

function schedulePush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    pushNow();
  }, 1500);
}

// מתקין "האזנה" לשינויים במכשיר: כל שמירה של נתון שעובר בין מכשירים – נשלחת לשרת
export function installSync() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const mark = (k) => {
    if (applying || !SYNC_KEYS.includes(k)) return;
    try {
      rawSet(DIRTY_KEY, '1');
    } catch {}
    schedulePush();
  };
  const origSet = Storage.prototype.setItem;
  const origRemove = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) {
    origSet.call(this, k, v);
    if (this === window.localStorage) mark(k);
  };
  Storage.prototype.removeItem = function (k) {
    origRemove.call(this, k);
    if (this === window.localStorage) mark(k);
  };
  // יוצאים מהאפליקציה – שולחים מיד מה שלא נשלח
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && (timer || ls().getItem(DIRTY_KEY))) {
      if (timer) clearTimeout(timer);
      timer = null;
      pushNow();
    }
  });
}

// השרת לא מזהה את הכניסה (למשל אחרי עדכון אבטחה) – מתחברים שוב פעם אחת.
// הנתונים במכשיר (מטבעות, היסטוריה, הרפתקה באמצע) נשארים, ונשלחים לשרת אחרי הכניסה.
function loginAgain() {
  const p = profile();
  rawSet('thv-last-details', JSON.stringify({ name: p?.name, email: p?.email }));
  rawRemove(PROFILE_KEY);
  const here = window.location;
  const q = new URLSearchParams(here.search);
  const next = here.pathname === '/profile' ? q.get('next') || '/profile' : /^\/(welcome|intro|tour)/.test(here.pathname) ? '/' : here.pathname + here.search;
  here.replace(`/profile?mode=login&again=1&next=${encodeURIComponent(next)}`);
  return new Promise(() => {}); // עוברים מסך – לא ממשיכים מכאן
}

// הנתונים במכשיר שייכים למשתמש הזה ויש בהם שינויים שעוד לא נשלחו
export const hasUnsent = () => !!ls().getItem(DIRTY_KEY);

// בכניסה לאפליקציה: אם בשרת יש גרסה חדשה יותר – טוענים אותה. אם במכשיר יש שינויים שלא נשלחו – שולחים.
let pulling = null;
export function pullOnce() {
  if (pulling) return pulling;
  pulling = (async () => {
    if (!profile()?.email) return false;
    if (ls().getItem(DIRTY_KEY)) {
      if ((await pushNow()) === 401) return loginAgain();
      return false;
    }
    try {
      const res = await fetch('/api/account', { cache: 'no-store' });
      if (res.status === 401) return loginAgain();
      if (res.status === 403) {
        // החשבון נחסם על ידי המנהל – מתנתקים
        const j = await res.json().catch(() => ({}));
        if (j.blocked) {
          rawRemove(PROFILE_KEY);
          await fetch('/api/remember', { method: 'DELETE' }).catch(() => {});
          window.location.replace('/welcome?blocked=1');
        }
        return false;
      }
      if (!res.ok) return false;
      const { account } = await res.json();
      if (account === null) return accountGone(); // נמחק ממכשיר אחר. רק תשובה מפורשת: תשובה משובשת לא מוחקת כלום מהטלפון
      if (!account?.email) return false;
      // פרטי הפרופיל (שם, שם משתמש, עיר, תמונה...) – תמיד מהשרת
      try {
        const p = profile();
        if (p) rawSet(PROFILE_KEY, JSON.stringify({ ...p, name: account.name || p.name, username: account.username || p.username || '', ...(account.profile || {}) }));
      } catch {}
      const localAt = Number(ls().getItem(AT_KEY)) || 0;
      if (account.updatedAt > localAt && account.data && Object.keys(account.data).length) {
        applyData(account.data, account.updatedAt);
        return true;
      }
      if (!localAt) await pushNow();
    } catch {}
    return false;
  })();
  return pulling;
}
