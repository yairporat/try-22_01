// טלפון ששוכב על הצד. max-height – רק טלפון (לא טאבלט ולא מחשב).
// min-width – שמקלדת פתוחה בטלפון זקוף לא תיחשב "שוכב".
export const LYING = '(orientation: landscape) and (pointer: coarse) and (max-height: 500px) and (min-width: 540px)';
export const isLying = () => typeof window !== 'undefined' && window.matchMedia(LYING).matches;
