'use client';

// כשהמקלדת עולה, הדפדפן לא מקטין את הדף – והחלונות שצמודים לתחתית נשארים מאחוריה.
// כאן מודדים כמה המקלדת מכסה, וכל חלון תחתון (רקע קבוע עם align-items: flex-end) עולה מעליה ונכנס כולו לחלק שרואים.
import { useEffect, useRef } from 'react';

const SHEET = '[style*="fixed"][style*="align-items: flex-end"]';
const CSS = `
  html.thv-kb ${SHEET} { padding-bottom: var(--kb) !important; box-sizing: border-box; }
  html.thv-kb ${SHEET} > :only-child { max-height: calc(var(--kb-see) - 14px) !important; overflow-y: auto !important; padding-bottom: 14px !important; }
`;

export default function KeyboardRoom() {
  const probe = useRef(null); // גובה המסך כולו, בלי קשר למקלדת
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const root = document.documentElement;
    const measure = () => {
      const covered = Math.round((probe.current?.offsetHeight || 0) - vv.offsetTop - vv.height);
      const typing = document.activeElement?.matches?.('input, textarea, [contenteditable="true"]');
      // לא זום, ולא סרגל של הדפדפן. החלון יורד רק כשהמקלדת באמת נסגרה, ולא כשעוזבים את השדה –
      // אחרת הוא קופץ בדיוק כשלוחצים על תוצאה, והלחיצה הולכת לאיבוד
      const on = covered > 100 && vv.scale < 1.05 && (!!typing || root.classList.contains('thv-kb'));
      root.classList.toggle('thv-kb', on);
      if (!on) return;
      root.style.setProperty('--kb', `${covered}px`);
      root.style.setProperty('--kb-see', `${Math.round(vv.height)}px`);
    };
    vv.addEventListener('resize', measure);
    vv.addEventListener('scroll', measure);
    document.addEventListener('focusin', measure);
    return () => {
      vv.removeEventListener('resize', measure);
      vv.removeEventListener('scroll', measure);
      document.removeEventListener('focusin', measure);
      root.classList.remove('thv-kb');
    };
  }, []);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div ref={probe} aria-hidden="true" style={{ position: 'fixed', top: 0, bottom: 0, left: 0, width: 0, visibility: 'hidden', pointerEvents: 'none' }} />
    </>
  );
}
