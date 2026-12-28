// שליחת תמונה של מטייל לשרת, אחרי שהוקטנה בטלפון (וכך גם נמחק ממנה המיקום – lib/img.js). מחזיר קישור
export async function sendPhoto(file) {
  const fd = new FormData();
  fd.append('file', file);
  let res;
  try {
    res = await fetch('/api/photos', { method: 'POST', body: fd });
  } catch {
    throw new Error('ההעלאה נכשלה. בודקים את החיבור לאינטרנט ומנסים שוב.');
  }
  const j = await res.json().catch(() => ({}));
  if (res.ok && j.url) return j.url;
  const e = new Error(j.error || 'ההעלאה נכשלה. נסו שוב.');
  e.final = res.status === 401 || res.status === 403; // ניסיון נוסף לא יעזור
  throw e;
}
