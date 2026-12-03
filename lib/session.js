// תשובת כניסה: החשבון + עוגיית "לזכור אותי" לשנה
const COOKIE = 'thv_user';
const YEAR = 60 * 60 * 24 * 365;

export function sessionResponse(account, extra = {}) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const value = Buffer.from(JSON.stringify({ name: account.name, email: account.email }), 'utf8').toString('base64url');
  return Response.json(
    {
      name: account.name,
      email: account.email,
      username: account.username || '',
      profile: account.profile || {},
      data: account.data || {},
      updatedAt: account.updatedAt || 0,
      isNew: !!account.isNew,
      hasPassword: !!account.passwordHash,
      ...extra,
    },
    { headers: { 'Set-Cookie': `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${YEAR}${secure}` } }
  );
}
