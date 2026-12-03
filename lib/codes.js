// קודי כניסה חד-פעמיים: 6 ספרות, 10 דקות, עד 5 ניסיונות.
// עם Supabase – בטבלה login_codes; בלי – בקובץ.

import crypto from 'crypto';
import { readFile, writeFile } from 'fs/promises';
import { dataFile } from './storage.js';
import { hasSupabase, sb } from './db.js';

const TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
const SECRET = process.env.LOGIN_CODE_SECRET || process.env.ADMIN_PASSWORD || process.env.SUPABASE_SERVICE_ROLE_KEY || 'thv';
const hash = (email, code) => crypto.createHmac('sha256', SECRET).update(`${email}|${code}`).digest('hex');
export const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

async function fileAll() {
  try {
    return JSON.parse(await readFile(await dataFile('login-codes.json'), 'utf8'));
  } catch {
    return {};
  }
}

export async function saveCode(email, code, noMail) {
  const row = { email, code_hash: hash(email, code), expires_at: new Date(Date.now() + TTL_MS).toISOString(), attempts: 0, no_mail: !!noMail };
  if (hasSupabase) return sb('POST', 'login_codes', { body: row, prefer: 'return=minimal,resolution=merge-duplicates' });
  const all = await fileAll();
  all[email] = row;
  await writeFile(await dataFile('login-codes.json'), JSON.stringify(all));
}

async function getRow(email) {
  if (hasSupabase) return (await sb('GET', 'login_codes', { query: `?select=*&email=eq.${encodeURIComponent(email)}&limit=1` }))?.[0] || null;
  return (await fileAll())[email] || null;
}
async function setAttempts(email, attempts) {
  if (hasSupabase) return sb('PATCH', 'login_codes', { query: `?email=eq.${encodeURIComponent(email)}`, body: { attempts }, prefer: 'return=minimal' });
  const all = await fileAll();
  if (all[email]) all[email].attempts = attempts;
  await writeFile(await dataFile('login-codes.json'), JSON.stringify(all));
}
async function removeRow(email) {
  if (hasSupabase) return sb('DELETE', 'login_codes', { query: `?email=eq.${encodeURIComponent(email)}`, prefer: 'return=minimal' });
  const all = await fileAll();
  delete all[email];
  await writeFile(await dataFile('login-codes.json'), JSON.stringify(all));
}

// 'ok' | 'ok-nomail' (לא נשלח מייל – אין שירות מיילים) | 'wrong' | 'expired' | 'missing' | 'locked'
export async function checkCode(email, code) {
  const row = await getRow(email);
  if (!row) return 'missing';
  if (Date.parse(row.expires_at) < Date.now()) return 'expired';
  if (row.attempts >= MAX_ATTEMPTS) return 'locked';
  // אין שירות מיילים – הכניסה עם אימייל בלבד (כמו קודם)
  if (row.no_mail) {
    await removeRow(email);
    return 'ok-nomail';
  }
  const good = crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hash(email, String(code || '').trim())));
  if (!good) {
    await setAttempts(email, row.attempts + 1);
    return row.attempts + 1 >= MAX_ATTEMPTS ? 'locked' : 'wrong';
  }
  await removeRow(email);
  return 'ok';
}
