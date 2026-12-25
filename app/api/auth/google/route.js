// שלב 1 בכניסה עם Google: שולחים את המשתמש לבחור חשבון. ?check=1 – האם הכניסה עם Google מוגדרת
import crypto from 'crypto';
import { googleReady, redirectUri, safeNext, stateCookie } from '../../../../lib/google';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const q = request.nextUrl.searchParams;
  if (q.get('check')) return Response.json({ enabled: googleReady() });
  if (!googleReady()) return Response.redirect(new URL('/profile?mode=signup&google=error', request.nextUrl.origin));
  const state = crypto.randomBytes(24).toString('base64url');
  const saved = Buffer.from(JSON.stringify({ state, next: safeNext(q.get('next')) }), 'utf8').toString('base64url');
  const to = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  to.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(request),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  }).toString();
  return new Response(null, { status: 302, headers: { Location: to.toString(), 'Set-Cookie': stateCookie(saved, 600) } });
}
