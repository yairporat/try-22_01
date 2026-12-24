// רטט בטלפון. אנדרואיד: navigator.vibrate.
// אייפון (iOS 18 ומעלה) לא תומך ב-vibrate – אז לוחצים על מתג switch נסתר, שמפעיל רטט של המערכת.
// באייפון זה עובד רק בתוך לחיצה של המשתמש (לא מטיימר).
let label = null;

export function canVibrate() {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function haptic(ms = 30) {
  try {
    if (canVibrate()) return void navigator.vibrate(ms);
    if (typeof document === 'undefined') return;
    if (!label || !label.isConnected) {
      label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9999px;top:0';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      label.appendChild(input);
      document.body.appendChild(label);
    }
    label.click();
  } catch {}
}

// רטט חזק לרגעים גדולים (יציאה להרפתקה / סיום): באנדרואיד – תבנית ארוכה, באייפון – שני "טיקים" רצופים
export function hapticBig() {
  try {
    if (canVibrate()) return void navigator.vibrate([90, 60, 160]);
    haptic();
    haptic();
  } catch {}
}
