// כניסה / הרשמה עם Google (OAuth). צריך שני משתני סביבה מ-Google Cloud: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET.
// בלי המשתנים – הכפתור פשוט לא מוצג. ההוראות ב-README ("כניסה עם Google").
export const googleReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const STATE_COOKIE = 'thv_google';
export const redirectUri = (request) => `${request.nextUrl.origin}/api/auth/google/callback`;

// לאן חוזרים אחרי הכניסה – רק דף באתר עצמו
export const safeNext = (v) => (/^\/(?![/\\])[^\s\\]*$/.test(v || '') ? v : '/');

export const stateCookie = (value, maxAge) =>
  `${STATE_COOKIE}=${value}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
