// שליחת קוד כניסה למייל של המשתמש.
// 1. Resend – אם יש RESEND_API_KEY וגם EMAIL_FROM מדומיין מאומת ב-Resend.
// 2. אחרת – דרך סקריפט Google (GOOGLE_SCRIPT_URL), שולח מחשבון ה-Gmail שפרס את הסקריפט.
//    צריך את הגרסה החדשה של scripts/google-apps-script.gs (עם doGet). סקריפט ישן לא יאשר – ואז אין שליחה.
// מחזיר true אם המייל נשלח.

import { GOOGLE_SCRIPT_URL } from './config.js';

export async function sendLoginCode(to, code) {
  const subject = `קוד הכניסה שלך ל-THV: ${code}`;
  const text = `הקוד שלך לכניסה ל-THV הוא: ${code}\n\nהקוד בתוקף ל-10 דקות. אם לא ביקשת קוד – אפשר להתעלם מהמייל.`;
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;color:#14213D">
<p>הקוד שלך לכניסה ל-THV:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:12px 0">${code}</p>
<p style="color:#5B6677">הקוד בתוקף ל-10 דקות. אם לא ביקשת קוד – אפשר להתעלם מהמייל.</p></div>`;

  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (key && from) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) return true;
      console.error('Resend:', res.status, (await res.text()).slice(0, 200));
    } catch (e) {
      console.error('Resend:', e.message);
    }
  }
  if (GOOGLE_SCRIPT_URL) {
    try {
      const url = new URL(GOOGLE_SCRIPT_URL);
      url.searchParams.set('kind', 'login-code');
      url.searchParams.set('to', to);
      url.searchParams.set('code', code);
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(12000) });
      const j = await res.json().catch(() => null);
      if (j?.sent === true) return true;
    } catch (e) {
      console.error('Google script:', e.message);
    }
  }
  return false;
}
