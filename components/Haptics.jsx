'use client';

import { useEffect } from 'react';

// רטט קצר בכל לחיצה על כפתור / קישור / בחירה.
// אנדרואיד: navigator.vibrate. אייפון (iOS 18 ומעלה): לחיצה על מתג switch נסתר – שמפעיל רטט של המערכת.
const TAPPABLE = 'button, a, [role="button"], [role="tab"], label, input[type="checkbox"], input[type="radio"], select, summary';

export default function Haptics() {
  useEffect(() => {
    let label = null;
    const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    if (!canVibrate) {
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
    let last = 0;
    function onClick(e) {
      if (!e.isTrusted || !e.target?.closest) return;
      if (label && label.contains(e.target)) return;
      const el = e.target.closest(TAPPABLE);
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      const now = Date.now();
      if (now - last < 60) return;
      last = now;
      try {
        if (canVibrate) navigator.vibrate(12);
        else label.click();
      } catch {}
    }
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      label?.remove();
    };
  }, []);
  return null;
}
