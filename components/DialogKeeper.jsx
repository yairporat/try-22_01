'use client';

// כל החלונות הקופצים מתנהגים אותו דבר, ממקום אחד. חלון = role="dialog" aria-modal="true". כשחלון פתוח:
// - המסך שמאחוריו לא נגלל.
// - Escape סוגר את החלון העליון בלבד. חלון שעולה מלמטה נסגר גם במשיכה למטה.
// - Tab נשאר בתוך החלון, ובסגירה המיקוד חוזר לכפתור שפתח אותו.
// הסגירה עצמה היא לחיצה על כפתור הסגירה של החלון: data-close, או כפתור עם aria-label="סגירה".
// חלון בלי כפתור כזה הוא החלטה שחייבים לקבל, ולא נסגר מכאן.
import { useEffect } from 'react';

const MODAL = '[role="dialog"][aria-modal="true"]';
const FOCUS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
const CSS = `
  html.thv-modal, html.thv-modal body { overflow: hidden; }
  ${MODAL} { outline: none; overscroll-behavior: contain; }
  ${MODAL} > * { overscroll-behavior: contain; }
  .thv-grip { width: 44px; height: 5px; border-radius: 999px; background: #E6DED2; margin: -6px auto 0; flex: none; }
  .thv-x { flex: none; width: 44px; height: 44px; border: 1.5px solid #E6DED2; border-radius: 50%; background: #fff; color: #1F2A33; font-family: inherit; font-size: 15px; font-weight: 700; line-height: 1; cursor: pointer; padding: 0; }
`;

const top = () => {
  const all = [...document.querySelectorAll(MODAL)].filter((d) => d.getClientRects().length);
  return all[all.length - 1] || null;
};
const closer = (d) => d?.querySelector('[data-close]') || d?.querySelector('button[aria-label="סגירה"]') || null;
// יש דפדפנים שמחזירים flow-end במקום flex-end
const atBottom = (x) => /end$/.test(getComputedStyle(x).alignItems);
// הגיליון עצמו (החלק שזז), אם זה חלון שצמוד לתחתית
const sheetOf = (d) => {
  if (!d) return null;
  if (atBottom(d) && getComputedStyle(d).position === 'fixed') return [...d.children].filter((x) => x.tagName !== 'STYLE').pop() || null;
  const p = d.parentElement;
  return p && getComputedStyle(p).position === 'fixed' && atBottom(p) ? d : null;
};

export default function DialogKeeper() {
  useEffect(() => {
    const root = document.documentElement;
    const open = []; // [{ d, back }] – החלונות הפתוחים, ומה היה במיקוד לפני כל אחד
    let last = null; // הכפתור האחרון שלחצו עליו (באייפון כפתור שנלחץ לא מקבל מיקוד)
    const look = () => {
      for (let i = open.length - 1; i >= 0; i -= 1) {
        if (open[i].d.isConnected) continue;
        const [{ back }] = open.splice(i, 1);
        if (back?.isConnected && (!document.activeElement || document.activeElement === document.body)) back.focus({ preventScroll: true });
      }
      for (const d of document.querySelectorAll(MODAL)) {
        if (open.some((o) => o.d === d)) continue;
        const a = document.activeElement;
        open.push({ d, back: a && a !== document.body && !d.contains(a) ? a : last });
        if (!d.contains(a)) {
          if (!d.hasAttribute('tabindex')) d.setAttribute('tabindex', '-1');
          d.focus({ preventScroll: true });
        }
      }
      root.classList.toggle('thv-modal', open.length > 0);
    };
    const seen = new MutationObserver(look);
    seen.observe(document.body, { childList: true, subtree: true });
    look();

    const onClick = (e) => {
      last = e.target.closest?.('button, a, [role="button"]') || last;
    };
    const onKey = (e) => {
      const d = top();
      if (!d) return;
      if (e.key === 'Escape') {
        const x = closer(d);
        if (!x) return; // החלון מטפל בזה לבד, או שחייבים לבחור
        e.preventDefault();
        e.stopImmediatePropagation();
        x.click();
      }
      if (e.key === 'Tab') {
        const all = [...d.querySelectorAll(FOCUS)].filter((x) => x.getClientRects().length);
        if (!all.length) return e.preventDefault();
        const a = document.activeElement;
        const edge = e.shiftKey ? all[0] : all[all.length - 1];
        if (d.contains(a) && a !== d && a !== edge) return;
        if (a === d && !e.shiftKey) return; // ממשיכים לכפתור הראשון בחלון
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0]).focus();
      }
    };

    // משיכה למטה
    let g = null;
    const onStart = (e) => {
      g = null;
      if (e.touches.length !== 1 || root.classList.contains('thv-kb')) return;
      const d = top();
      const sheet = d?.contains(e.target) ? sheetOf(d) : null;
      if (!sheet || !sheet.contains(e.target) || !closer(d) || e.target.closest('[data-noswipe], textarea')) return;
      // בתוך רשימה או גלגל שנגללים – לא נוגעים. הגיליון עצמו: רק כשהוא בראש
      for (let x = e.target; x && x !== sheet.parentElement; x = x.parentElement) {
        if (x.scrollTop > 0) return;
        if (x !== sheet && x.scrollHeight > x.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(x).overflowY)) return;
      }
      g = { d, sheet, x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now(), dy: 0, on: false };
    };
    const onMove = (e) => {
      if (!g) return;
      const dx = e.touches[0].clientX - g.x;
      const dy = e.touches[0].clientY - g.y;
      if (!g.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (dy <= 0 || Math.abs(dx) > dy) return void (g = null);
        g.on = true;
        g.sheet.style.animation = 'none';
        g.sheet.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      g.dy = Math.max(0, dy);
      g.sheet.style.transform = `translateY(${g.dy}px)`;
    };
    const onEnd = () => {
      const k = g;
      g = null;
      if (!k?.on) return;
      const back = () => {
        k.sheet.style.transform = '';
      };
      k.sheet.style.transition = 'transform .18s ease-out';
      if (k.dy < 110 && !(k.dy > 40 && k.dy / (Date.now() - k.at) > 0.6)) return back();
      k.sheet.style.transform = 'translateY(100%)';
      setTimeout(() => {
        closer(k.d)?.click();
        setTimeout(() => k.sheet.isConnected && back(), 250); // לא נסגר (למשל באמצע שליחה) – חוזר למקום
      }, 170);
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      seen.disconnect();
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
      root.classList.remove('thv-modal');
    };
  }, []);
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}

// השורה העליונה של חלון: כותרת וכפתור סגירה
export function DialogX({ onClick, style }) {
  return (
    <button type="button" className="thv-x" style={style} onClick={onClick} aria-label="סגירה">
      ✕
    </button>
  );
}
