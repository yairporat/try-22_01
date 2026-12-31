'use client';

// צליל נקישה בכל לחיצה על כפתור, בכל האפליקציה. גלילה והחלקה לא משמיעות כלום, כי הן לא לחיצה
import { useEffect } from 'react';
import { playClick } from '../lib/sounds';

export default function ClickSound() {
  useEffect(() => {
    const onClick = (e) => {
      const el = e.target;
      if (!e.isTrusted || !(el instanceof Element)) return; // לחיצות שהקוד עושה בעצמו (למשל הרטט באייפון)
      if (el.closest('[data-noclick], [role="option"]')) return; // כפתור החזקה וגלגלת – יש להם צליל משלהם
      const pressable = el.closest('button, a[href], summary, select, [role="button"], input[type="checkbox"], input[type="radio"]') || getComputedStyle(el).cursor === 'pointer';
      if (pressable) setTimeout(playClick, 0); // אחרי הלחיצה עצמה: אם הכפתור ניגן צליל משלו, לא מוסיפים נקישה
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
