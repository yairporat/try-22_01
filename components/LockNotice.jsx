'use client';

// מציג את ההרפתקה הפעילה על מסך הנעילה (lib/lockNotice.js), מכל מסך באפליקציה
import { useEffect } from 'react';
import { hideNotice, prepareNotice, showNotice } from '../lib/lockNotice';

export default function LockNotice() {
  useEffect(() => {
    prepareNotice();
    const onVis = () => (document.visibilityState === 'hidden' ? showNotice() : hideNotice());
    const t = setTimeout(() => document.visibilityState === 'visible' && hideNotice(), 1500); // נפתחה מחדש מתוך ההתראה
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return null;
}
