// הדמויות שמשתתפים בוחרים בהרפתקה קבוצתית (כל דמות – למשתתף אחד בכל הרפתקה).
// face – עיגול קטן (ליד התחנות), full – הדמות המלאה (בבחירה)
export const AVATARS = [
  { id: 'hiker', name: 'המטייל' },
  { id: 'surfer', name: 'הגולש' },
  { id: 'climber', name: 'המטפס' },
  { id: 'coffee', name: 'חובב הקפה' },
  { id: 'photo', name: 'הצלם' },
  { id: 'biker', name: 'הרוכב' },
  { id: 'camper', name: 'איש המדורה' },
];
export const isAvatar = (id) => AVATARS.some((a) => a.id === id);
// תמונת הפרופיל של המשתתף (קטנה, data:image) – זה הסימון שלו בהרפתקה. בלי תמונה – null (מציגים את האות הראשונה)
export const isPhoto = (a) => typeof a === 'string' && a.startsWith('data:image/') && a.length < 30000;
export const avatarFace = (a) => (isPhoto(a) ? a : isAvatar(a) ? `/avatars/${a}-face.png` : null);
export const avatarFull = (id) => `/avatars/${isAvatar(id) ? id : 'hiker'}.png`;
export const avatarName = (id) => AVATARS.find((a) => a.id === id)?.name || '';

// בונוס כשכל המשתתפים סיימו את ההרפתקה
export const GROUP_BONUS = 100;
