// תמונות קטנות ומהירות: עוברות דרך מקטין התמונות של Next (באתר ב-Vercel) –
// מוקטנות לגודל שבאמת מוצג ונשלחות בפורמט קל (webp/avif), ונשמרות בזיכרון של הדפדפן.
// w: הרוחב בפיקסלים (חייב להיות אחד הגדלים שבהגדרות של Next).
const SIZES = [256, 384, 640, 828, 1080, 1200];

// תמונות שהועלו עכשיו מהמכשיר הזה: מציגים את העותק שכבר כאן, בלי להוריד אותן מהשרת
const LOCAL = new Map();
export function keepLocal(url, src) {
  if (!url || !src) return;
  LOCAL.set(url, src);
  if (LOCAL.size > 60) LOCAL.delete(LOCAL.keys().next().value);
}

export function thumb(src, w = 640) {
  if (!src || typeof src !== 'string') return src;
  if (LOCAL.has(src)) return LOCAL.get(src);
  if (src.startsWith('data:') || src.startsWith('blob:') || src.endsWith('.svg') || src.endsWith('.gif')) return src;
  const ok = src.startsWith('/') || /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\//.test(src);
  if (!ok || src.startsWith('/_next/')) return src;
  const width = SIZES.find((s) => s >= w) || 1200;
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=72`;
}

// מקטינים תמונה לפני העלאה. הציור מחדש גם מוחק את הפרטים הנסתרים שהמצלמה שמרה בקובץ (מיקום, דגם הטלפון)
export function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('no blob'))), 'image/jpeg', 0.82);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
