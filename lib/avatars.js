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
export const avatarFace = (id) => `/avatars/${isAvatar(id) ? id : 'hiker'}-face.png`;
export const avatarFull = (id) => `/avatars/${isAvatar(id) ? id : 'hiker'}.png`;
export const avatarName = (id) => AVATARS.find((a) => a.id === id)?.name || '';

// בונוס כשכל המשתתפים סיימו את ההרפתקה
export const GROUP_BONUS = 100;
