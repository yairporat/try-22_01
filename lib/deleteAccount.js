// מחיקת חשבון לצמיתות, לבקשת המשתמש: כל מה ששמור עליו בשרת.
// החשבון עצמו נמחק אחרון, כך שאם משהו נכשל באמצע – אפשר ללחוץ שוב ולהמשיך מאותו מקום.
import crypto from 'crypto';
import { readFile, writeFile } from 'fs/promises';
import { getAccount } from './accounts.js';
import { GOOGLE_SCRIPT_URL } from './config.js';
import { hasSupabase, removeFromStorage, sb, storagePath } from './db.js';
import { dataFile } from './storage.js';

const enc = encodeURIComponent;
// טבלה או עמודה שעוד לא נוצרה (מיגרציה שלא הורצה) – אין שם מה למחוק. כל שגיאה אחרת עוצרת את המחיקה
const missing = (e) => /PGRST20[45]|42P01|42703/.test(e.message);
const optional = (p, value = null) =>
  p.catch((e) => {
    if (missing(e)) return value;
    throw e;
  });

export async function deleteAccount(email) {
  if (hasSupabase) await deleteFromSupabase(email);
  else await deleteFromFiles(email);
  await forgetSignup(email);
}

async function deleteFromSupabase(email) {
  const account = await getAccount(email);
  const mine = `user_email=eq.${enc(email)}`;

  // 1. התמונות שהמשתמש העלה (מהדירוגים, מהמסע, למזכרת, ועם מקומות שהציע)
  const runs = (await optional(sb('GET', 'adventure_runs', { query: `?${mine}&select=id,stop_reviews(photos)&limit=5000` }), [])) || [];
  const photos = new Set(runs.flatMap((r) => r.stop_reviews || []).flatMap((r) => r.photos || []));
  for (const m of String(account?.data?.['thv-quest'] || '').matchAll(/"photo":"([^"]+)"/g)) photos.add(m[1]);
  try {
    for (const p of Object.values(JSON.parse(account?.data?.['thv-visited'] || '{}'))) for (const u of p?.photos || []) photos.add(u);
  } catch {}
  for (const x of account?.profile?.suggestions || []) for (const u of x.photos || []) photos.add(u);
  await removePhotos([...photos].filter((u) => storagePath(u)), new Set(runs.map((r) => r.id)));

  // 2. ההרפתקאות, ואיתן הדירוגים והביקורות (on delete cascade)
  await optional(sb('DELETE', 'adventure_runs', { query: `?${mine}`, prefer: 'return=minimal' }));

  // 3. הרפתקאות קבוצתיות: יוצאים מכולן. מה שהמשתמש יצר נסגר ונשאר לחברים בלי שם, אימייל או נקודת יציאה
  await optional(sb('DELETE', 'invite_members', { query: `?email=eq.${enc(email)}`, prefer: 'return=minimal' }));
  const owned = (await optional(sb('GET', 'adventure_invites', { query: `?owner_email=eq.${enc(email)}&select=*&limit=1000` }), [])) || [];
  for (const inv of owned) {
    const body = { owner_email: `deleted-${crypto.randomUUID()}`, owner_name: 'משתמש שנמחק', adventure: { ...(inv.adventure || {}), origin: '', link: '' } };
    if ('ended_at' in inv && !inv.ended_at) body.ended_at = new Date().toISOString();
    await sb('PATCH', 'adventure_invites', { query: `?id=eq.${enc(inv.id)}`, body, prefer: 'return=minimal' });
  }

  // 4. קוד כניסה, והחשבון עצמו (פרופיל, סיסמה, מטבעות, מפה, הרפתקאות אישיות)
  await optional(sb('DELETE', 'login_codes', { query: `?email=eq.${enc(email)}`, prefer: 'return=minimal' }));
  await sb('DELETE', 'app_users', { query: `?email=eq.${enc(email)}`, prefer: 'return=minimal' });
}

// הקישורים לתמונות הגיעו מהטלפון, ולכן לא סומכים עליהם: תמונה שמשמשת מקום באתר, טקסט או ביקורת של מישהו אחר – לא נמחקת
async function removePhotos(urls, myRuns) {
  if (!urls.length) return;
  const site = JSON.stringify(
    await Promise.all([
      optional(sb('GET', 'places', { query: '?select=image,gallery_images' }), []),
      optional(sb('GET', 'curated_adventures', { query: '?select=image,stops' }), []),
      optional(sb('GET', 'site_texts', { query: '?select=value' }), []),
    ])
  );
  const paths = [];
  for (const url of urls) {
    const path = storagePath(url);
    if (site.includes(path)) continue;
    const used = (await optional(sb('GET', 'stop_reviews', { query: `?select=run_id&photos=cs.${enc(`{"${url}"}`)}` }), [])) || [];
    if (used.every((r) => myRuns.has(r.run_id))) paths.push(path);
  }
  if (paths.length) await removeFromStorage(paths);
}

// בלי Supabase (הרצה במחשב): אותם נתונים בקבצים
async function deleteFromFiles(email) {
  const edit = async (name, fn) => {
    const file = await dataFile(name);
    let v;
    try {
      v = JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return;
    }
    await writeFile(file, JSON.stringify(fn(v)));
  };
  const without = (all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== email));
  await edit('runs.json', (s) => {
    const gone = new Set(s.runs.filter((r) => r.user_email === email).map((r) => r.id));
    return { ...s, runs: s.runs.filter((r) => !gone.has(r.id)), reviews: s.reviews.filter((r) => !gone.has(r.run_id)) };
  });
  await edit('login-codes.json', without);
  await edit('signups.json', (all) => all.filter((x) => x.email !== email));
  await edit('accounts.json', without);
}

// רשימת הנרשמים בגיליון Google של בעל האפליקציה. סקריפט ישן שלא מכיר את הבקשה – פשוט מתעלם ממנה
async function forgetSignup(email) {
  if (!GOOGLE_SCRIPT_URL) return;
  try {
    const url = new URL(GOOGLE_SCRIPT_URL);
    url.searchParams.set('kind', 'forget');
    url.searchParams.set('email', email);
    await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
  } catch (e) {
    console.error('forgetSignup:', e.message);
  }
}
