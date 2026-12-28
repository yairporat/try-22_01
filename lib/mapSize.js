// המפה תמיד ממלאת את כל השטח שלה. ספריית המפה מודדת את עצמה ברגע שנוצרה, ובאמצע מעבר בין מסכים (או כשהאפליקציה חוזרת מהרקע)
// המידה הזו יכולה להיות קטנה מדי – ואז צד אחד של המפה נשאר ריק. כאן מודדים שוב בכל שינוי, וכמה פעמים בהתחלה.
// onFix: נקרא אחרי שהגודל תוקן (למשל כדי למרכז מחדש). מחזיר פונקציית ניקוי
export function keepMapSized(map, box, onFix) {
  let raf = 0;
  let width = box.clientWidth;
  const check = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      // גלילה "נסתרת" של המסגרת (הדפדפן מזיז אותה כשמשהו בתוכה מקבל מיקוד) מזיזה את כל המפה הצידה
      for (let e = box, i = 0; e && i < 4; e = e.parentElement, i++) {
        if (e.scrollLeft && getComputedStyle(e).overflowX !== 'auto') e.scrollLeft = 0;
        if (e.scrollTop && e !== document.scrollingElement && getComputedStyle(e).overflowY !== 'auto') e.scrollTop = 0;
      }
      const c = map.getCanvas?.();
      if (!c || !box.clientWidth) return;
      if (Math.abs(c.clientWidth - box.clientWidth) > 1 || Math.abs(c.clientHeight - box.clientHeight) > 1) {
        map.resize();
        width = box.clientWidth;
        onFix?.();
      } else if (width && Math.abs(width - box.clientWidth) > 60) {
        // סובבו את הטלפון, והמפה כבר מדדה את עצמה: רק ממרכזים מחדש
        width = box.clientWidth;
        onFix?.();
      } else width = box.clientWidth;
    });
  };
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
  ro?.observe(box);
  const timers = [120, 450, 1000, 2500].map((ms) => setTimeout(check, ms)); // אחרי ההחלקה בין המסכים
  const seen = () => document.visibilityState === 'visible' && check();
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('orientationchange', check);
  window.addEventListener('pageshow', check);
  return () => {
    cancelAnimationFrame(raf);
    ro?.disconnect();
    timers.forEach(clearTimeout);
    document.removeEventListener('visibilitychange', seen);
    window.removeEventListener('orientationchange', check);
    window.removeEventListener('pageshow', check);
  };
}
