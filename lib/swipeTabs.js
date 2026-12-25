// מעבר בין לשוניות בהחלקה: הדף זז יחד עם האצבע, והדף הבא נכנס מהצד. עוזבים באמצע – חוזר למקום.
import { slideNav } from './slide';

const START = 12; // אחרי כמה פיקסלים מחליטים שזו החלקה הצידה ולא גלילה

// nav: הסרגל התחתון (נשאר במקום; כל מה שלידו בעמוד זז). neighbor(1 | -1): { href, label, icon } או null
export function installTabSwipe({ nav, neighbor, blocked, router }) {
  let s = null;
  let peek = null;

  const movers = () => [...(nav.parentElement?.children || [])].filter((el) => el !== nav && el.tagName !== 'STYLE');
  const place = (dx, ms = 0) => {
    const w = window.innerWidth;
    const ease = ms ? `translate ${ms}ms cubic-bezier(.25,.8,.3,1)` : 'none';
    for (const el of s.els) {
      el.style.transition = ease;
      el.style.translate = dx ? `${dx}px 0` : '';
    }
    peek.style.transition = ease;
    peek.style.translate = `${dx + (s.dir > 0 ? -w : w)}px 0`;
  };
  const clear = (els) => {
    for (const el of els) {
      el.style.transition = '';
      el.style.translate = '';
    }
    peek?.remove();
    peek = null;
    document.documentElement.style.overflowX = '';
  };

  function down(e) {
    if (peek) return;
    const p = e.touches[0];
    s = e.touches.length > 1 || blocked(e.target) ? null : { x: p.clientX, y: p.clientY, at: Date.now(), dir: 0, dx: 0 };
  }
  function move(e) {
    if (!s || s.done) return;
    const p = e.touches[0];
    const dx = p.clientX - s.x;
    const dy = p.clientY - s.y;
    if (!s.dir) {
      if (Math.abs(dy) > START && Math.abs(dy) >= Math.abs(dx)) return void (s = null); // גלילה רגילה
      if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      const dir = dx > 0 ? 1 : -1; // אצבע ימינה → הדף הבא (הסרגל נקרא מימין לשמאל)
      const to = neighbor(dir);
      if (!to || !e.cancelable) return void (s = null);
      Object.assign(s, { dir, to, els: movers() });
      document.documentElement.style.overflowX = 'clip';
      peek = document.createElement('div');
      peek.setAttribute('aria-hidden', 'true');
      peek.style.cssText = `position:fixed;inset:0;z-index:900;background:#FBF8F3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#D9691C;font:700 20px Rubik,system-ui,sans-serif;box-shadow:0 0 28px rgba(60,40,20,.2);will-change:translate`;
      if (to.icon) {
        const svg = to.icon.cloneNode(true);
        svg.setAttribute('width', '52');
        svg.setAttribute('height', '52');
        svg.setAttribute('stroke', 'currentColor');
        peek.append(svg);
      }
      peek.append(Object.assign(document.createElement('span'), { textContent: to.label || '' }));
      document.body.append(peek);
    }
    e.preventDefault(); // לא לגלול למעלה / למטה בזמן ההחלקה
    s.dx = s.dir > 0 ? Math.max(0, dx) : Math.min(0, dx);
    place(s.dx);
  }
  function up(e) {
    if (!s) return;
    if (!s.dir) return void (s = null);
    const cur = s;
    const far = Math.abs(cur.dx) > window.innerWidth * 0.28;
    const flick = Date.now() - cur.at < 350 && Math.abs(cur.dx) > 40;
    if (e.type !== 'touchend' || (!far && !flick)) {
      place(0, 220);
      s.done = true;
      setTimeout(() => {
        clear(cur.els);
        s = null;
      }, 230);
      return;
    }
    s = null;
    slideNav(cur.to.href, () => router.push(cur.to.href), cur.dir > 0 ? 'fwd' : 'back', {
      dx: cur.dx,
      onReady: () => clear(cur.els),
      // דפדפן בלי View Transitions: מסיימים את התנועה, ואז עוברים
      finish: (then) => {
        s = cur;
        place(cur.dir * window.innerWidth, 200);
        s = null;
        setTimeout(then, 200);
      },
    });
  }

  window.addEventListener('touchstart', down, { passive: true });
  window.addEventListener('touchmove', move, { passive: false });
  window.addEventListener('touchend', up, { passive: true });
  window.addEventListener('touchcancel', up, { passive: true });
  return () => {
    window.removeEventListener('touchstart', down);
    window.removeEventListener('touchmove', move);
    window.removeEventListener('touchend', up);
    window.removeEventListener('touchcancel', up);
  };
}
