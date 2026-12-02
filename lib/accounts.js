// חשבונות משתמשים בצד השרת: אימייל → שם + כל הנתונים (JSON).
// עם Supabase – בטבלה app_users (supabase/migrations/007_app_users.sql). בלי – בקובץ (לא נשמר לאורך זמן ב-Vercel).

import { readFile, writeFile } from 'fs/promises';
import { dataFile } from './storage.js';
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
    const rows = await sb('GET', 'app_users', { query: `?select=email,name,data,updated_at&email=eq.${encodeURIComponent(email)}&limit=1` });
    const r = rows?.[0];
    return r ? { email: r.email, name: r.name, data: r.data || {}, updatedAt: Date.parse(r.updated_at) } : null;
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
    all[email] = { name, data, updatedAt: now.getTime() };
    await writeFileAll(all);
  }
  return now.getTime();
}
