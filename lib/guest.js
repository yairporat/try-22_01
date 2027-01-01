// אורח: מי שלחץ "בואו נתחיל" במסך הפתיחה ועוד לא נרשם. יכול לבחור ולראות הרפתקה.
// כשהוא רוצה לצאת אליה, לשמור או להזמין – נרשמים, וחוזרים בדיוק לאותה הרפתקה.
import { saveCurrent } from './currentAdventure';
import { loadProfile } from './profile';

const FLAG = 'thv-guest';
const KEY = 'thv-guest-adventure'; // לא ברשימת הסנכרון: ההרשמה מנקה את המכשיר, וזה צריך לשרוד אותה
const MAX_AGE = 24 * 60 * 60 * 1000;
const ORIGIN = ['thv-origin', 'thv-origin-custom'];

export function startGuest() {
  try {
    localStorage.setItem(FLAG, '1');
  } catch {}
}
export function isGuest() {
  try {
    return !loadProfile() && localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

// שומרים את ההרפתקה שעל המסך (עם השינויים שעשו בה), ומחזירים את הכתובת של ההרשמה
export function holdAdventure(query, { adventure, removed = [], origin = null }) {
  const href = `/adventure${query ? `?${query}` : ''}`;
  try {
    const choice = {};
    for (const k of ORIGIN) if (localStorage.getItem(k) !== null) choice[k] = localStorage.getItem(k);
    localStorage.setItem(KEY, JSON.stringify({ query, href, adventure, removed, origin, choice, at: Date.now() }));
  } catch {}
  return `/profile?mode=signup&next=${encodeURIComponent(href)}`;
}
export function heldAdventure() {
  try {
    const h = JSON.parse(localStorage.getItem(KEY));
    return h?.adventure?.stops?.length && Date.now() - h.at < MAX_AGE ? h : null;
  } catch {
    return null;
  }
}
// נכנסו לחשבון: ההרפתקה נפתחת עכשיו, שלמה. מחזיר את הכתובת שלה (או null אם לא חיכתה הרפתקה)
export function claimAdventure(to, isNew) {
  const h = heldAdventure();
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(FLAG);
    if (!h || h.href !== to) return null;
    if (isNew) for (const [k, v] of Object.entries(h.choice || {})) localStorage.setItem(k, v); // נקודת היציאה שבחרו לפני ההרשמה
  } catch {
    return null;
  }
  saveCurrent(h.query, { adventure: { ...h.adventure, purchased: true }, removed: h.removed, origin: h.origin });
  return h.href;
}
