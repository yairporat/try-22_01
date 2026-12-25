// שליחת התראה לטלפון מהשרת (Web Push), בלי ספרייה חיצונית: הצפנה לפי RFC 8291 וחתימת VAPID לפי RFC 8292.
import crypto from 'crypto';

const b64 = (b) => Buffer.from(b).toString('base64url');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

// זוג המפתחות של האפליקציה נגזר מהמפתח הסודי של השרת, כך שאין מה להגדיר. אם הסוד משתנה – הטלפונים נרשמים מחדש לבד
const source = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || crypto.randomBytes(32).toString('hex');
let keys = null;
function vapid() {
  for (let i = 0; !keys; i++) {
    const d = hmac(source, `thv-web-push-v1:${i}`);
    const ec = crypto.createECDH('prime256v1');
    try {
      ec.setPrivateKey(d);
    } catch {
      continue; // מספר מחוץ לטווח של העקומה (כמעט לא קורה)
    }
    const pub = ec.getPublicKey();
    const jwk = { kty: 'EC', crv: 'P-256', d: b64(d), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) };
    keys = { pub: b64(pub), key: crypto.createPrivateKey({ key: jwk, format: 'jwk' }) };
  }
  return keys;
}
export const pushPublicKey = () => vapid().pub;

// רק שירותי ההתראות של הדפדפנים, כדי שלא יהיה אפשר לגרום לשרת לפנות לכתובת אחרת
export function pushEndpoint(s) {
  try {
    const u = new URL(s);
    const ok = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname);
    return ok && u.protocol === 'https:' && !u.port && !u.username ? u : null;
  } catch {
    return null;
  }
}

export function encrypt(text, { p256dh, auth }, salt = crypto.randomBytes(16), priv = null) {
  const ec = crypto.createECDH('prime256v1');
  if (priv) ec.setPrivateKey(priv);
  else ec.generateKeys();
  const mine = ec.getPublicKey();
  const theirs = Buffer.from(p256dh, 'base64url');
  const secret = hmac(Buffer.from(auth, 'base64url'), ec.computeSecret(theirs));
  const ikm = hmac(secret, Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16);
  const nonce = hmac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const data = Buffer.concat([c.update(text, 'utf8'), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(5);
  head.writeUInt32BE(4096, 0);
  head[4] = mine.length;
  return Buffer.concat([salt, head, mine, data]);
}

export function vapidHeader(endpoint, site) {
  const { pub, key } = vapid();
  const part = (o) => b64(JSON.stringify(o));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: endpoint.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: site })}`;
  const sig = crypto.sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${body}.${b64(sig)}, k=${pub}`;
}

// מחזיר את קוד התשובה של שירות ההתראות (201 = התקבל)
export async function sendPush(sub, message, site) {
  const endpoint = pushEndpoint(sub?.endpoint);
  if (!endpoint) throw new Error('bad endpoint');
  const res = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
    headers: { Authorization: vapidHeader(endpoint, site), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '120', Urgency: 'high', Topic: 'thv-trip' },
    body: encrypt(JSON.stringify(message), sub.keys),
  });
  if (!res.ok) console.error('lock-notice push', endpoint.hostname, res.status, (await res.text().catch(() => '')).slice(0, 200));
  return res.status;
}
