// תמונות קטנות ומהירות: עוברות דרך מקטין התמונות של Next (באתר ב-Vercel) –
// מוקטנות לגודל שבאמת מוצג ונשלחות בפורמט קל (webp/avif), ונשמרות בזיכרון של הדפדפן.
// w: הרוחב בפיקסלים (חייב להיות אחד הגדלים שבהגדרות של Next).
const SIZES = [256, 384, 640, 828, 1080, 1200];

export function thumb(src, w = 640) {
  if (!src || typeof src !== 'string') return src;
  if (src.startsWith('data:') || src.startsWith('blob:') || src.endsWith('.svg') || src.endsWith('.gif')) return src;
  const ok = src.startsWith('/') || /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\//.test(src);
  if (!ok || src.startsWith('/_next/')) return src;
  const width = SIZES.find((s) => s >= w) || 1200;
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=72`;
}
