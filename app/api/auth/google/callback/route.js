// שלב 2 בכניסה עם Google: חוזרים מ-Google עם קוד, מחליפים אותו בפרטי המשתמש, ונכנסים לחשבון (או פותחים חדש).
// אימייל שכבר רשום – נכנסים לאותו חשבון, עם כל המטבעות וההיסטוריה.
import crypto from 'crypto';
import { ensureAccount, getAccount, touchLogin, updateAccountInfo, usernameTaken } from '../../../../../lib/accounts';
import { sessionResponse } from '../../../../../lib/session';
import { googleReady, redirectUri, safeNext, stateCookie, STATE_COOKIE } from '../../../../../lib/google';

export const dynamic = 'force-dynamic';

function go(request, path, cookies = []) {
  const headers = new Headers({ Location: new URL(path, request.nextUrl.origin).toString() });
  for (const c of [...cookies, stateCookie('', 0)]) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

// שם משתמש ראשוני מתוך האימייל (אפשר לשנות אחר כך בפרופיל)
async function freeUsername(email) {
  const base = (email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 15) || 'thv').padEnd(3, '0');
  for (let i = 0; i < 6; i++) {
    const u = i ? `${base}${crypto.randomInt(10, 9999)}` : base;
    if (!(await usernameTaken(u, email))) return u;
  }
  return '';
}

export async function GET(request) {
  const q = request.nextUrl.searchParams;
  let saved = {};
  try {
    saved = JSON.parse(Buffer.from(request.cookies.get(STATE_COOKIE)?.value || '', 'base64url').toString('utf8'));
  } catch {}
  const next = encodeURIComponent(safeNext(saved.next));
  const fail = (why) => go(request, `/profile?mode=signup&google=${why}&next=${next}`);
  if (q.get('error')) return fail('cancel');
  if (!googleReady() || !saved.state || q.get('state') !== saved.state || !q.get('code')) return fail('error');
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: q.get('code'),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(request),
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10000),
    });
    const j = await res.json();
    if (!res.ok || !j.id_token) throw new Error(`token ${res.status} ${j.error || ''}`);
    // ה-id_token הגיע ישירות מ-Google בחיבור מאובטח, לכן מספיק לבדוק למי הוא נועד ושהוא בתוקף
    const who = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url').toString('utf8'));
    if (who.aud !== process.env.GOOGLE_CLIENT_ID || !/^(https:\/\/)?accounts\.google\.com$/.test(who.iss) || who.exp * 1000 < Date.now()) throw new Error('bad token');
    const email = String(who.email || '').trim().toLowerCase();
    if (!email || email.length > 120 || who.email_verified !== true) throw new Error('email not verified');

    let account = await getAccount(email);
    if (account?.blocked) return go(request, '/welcome?blocked=1');
    const isNew = !account;
    if (isNew) {
      const name = String(who.name || email.split('@')[0]).trim().slice(0, 60);
      account = await ensureAccount(email, name);
      await updateAccountInfo(email, { username: await freeUsername(email) });
    }
    await touchLogin(email);
    const cookie = sessionResponse({ ...account, email }).headers.get('Set-Cookie');
    return go(request, `/profile?google=${isNew ? 'new' : 'ok'}&next=${next}`, [cookie]);
  } catch (e) {
    console.error('auth/google:', e.message);
    return fail('error');
  }
}
