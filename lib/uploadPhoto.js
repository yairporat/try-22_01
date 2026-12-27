// העלאת תמונה של מטייל: מקטינים בטלפון (וכך גם נמחק ממנה המיקום) ומעלים. מחזיר קישור
import { shrinkPhoto } from './img';

export async function uploadPhoto(file) {
  let small;
  try {
    small = await shrinkPhoto(file);
  } catch {
    throw new Error('לא הצלחנו לפתוח את התמונה הזו. נסו תמונה אחרת.');
  }
  const fd = new FormData();
  fd.append('file', new File([small], 'photo.jpg', { type: 'image/jpeg' }));
  const res = await fetch('/api/photos', { method: 'POST', body: fd });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.url) throw new Error(j.error || 'ההעלאה נכשלה. נסו שוב.');
  return j.url;
}
