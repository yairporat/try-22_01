'use client';

// מסך הפתיחה (הציפור ו-THV) מוצג מיד כשהאפליקציה נפתחת, ונעלם בעדינות כשהמסך מוכן
import { useEffect } from 'react';

export default function SplashHide() {
  useEffect(() => {
    const el = document.getElementById('thv-splash');
    if (!el) return undefined;
    // לא מוחקים את האלמנט (React מנהל אותו) – רק מסתירים
    const t = setTimeout(() => el.classList.add('gone'), 450);
    return () => clearTimeout(t);
  }, []);
  return null;
}
