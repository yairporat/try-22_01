'use client';

// שינוי סדר ברשימה בגרירה, אותו דבר בכל האפליקציה ובעמוד המנהל: ידית של שלושה פסים בכל שורה.
// מניחים אצבע (או עכבר) על הידית וגוררים. השורות האחרות זזות לפנות מקום, והמסך נגלל לבד ליד הקצוות.
// <DragGrip index={i} count={list.length} onMove={(from, to) => ...} name="..." /> בתוך <li>. הגבהים יכולים להיות שונים.
// במקלדת: חץ למעלה / למטה על הידית.
import { useEffect, useRef } from 'react';
import { haptic } from '../lib/haptics';

// מעבירים פריט ממקום למקום
export function moveItem(list, from, to) {
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export default function DragGrip({ index, count, onMove, name = '', disabled = false, style }) {
  const g = useRef(null);
  const moveRef = useRef(onMove);
  moveRef.current = onMove;

  // מחזירים לשורות את העיצוב שהיה להן לפני הגרירה
  const clear = () => {
    const d = g.current;
    g.current = null;
    if (!d) return;
    cancelAnimationFrame(d.raf);
    d.rows.forEach((r, i) => Object.assign(r.style, d.was[i]));
  };
  useEffect(() => clear, []); // eslint-disable-line react-hooks/exhaustive-deps

  const place = () => {
    const d = g.current;
    if (!d || d.drop) return;
    const dy = d.y - d.y0 + (window.scrollY - d.scroll0);
    const last = d.box.length - 1;
    const lo = d.box[0].top - d.box[d.from].top - 10;
    const hi = d.box[last].top + d.box[last].height - d.box[d.from].top - d.box[d.from].height + 10;
    const y = Math.max(lo, Math.min(hi, dy));
    // מספיק שהקצה של השורה עבר את האמצע של השכנה
    const up = d.box[d.from].top + y;
    const low = up + d.box[d.from].height;
    let to = d.from;
    d.box.forEach((b, i) => {
      if (i < d.from && up < b.top + b.height / 2) to = Math.min(to, i);
      if (i > d.from && low > b.top + b.height / 2) to = Math.max(to, i);
    });
    if (to !== d.to) haptic();
    d.to = to;
    const room = d.box[d.from].height + d.gap;
    d.rows.forEach((r, i) => {
      const shift = i === d.from ? y : i > d.from && i <= to ? -room : i < d.from && i >= to ? room : 0;
      r.style.transform = `translateY(${shift}px)`;
    });
  };

  const down = (e) => {
    if (disabled || count < 2 || g.current || (e.button ?? 0) !== 0) return;
    const li = e.currentTarget.closest('li');
    const rows = [...li.parentElement.children].filter((x) => x.querySelector('[data-grip]'));
    const from = rows.indexOf(li);
    if (from < 0 || rows.length < 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = rows.map((r) => r.getBoundingClientRect()).map((b) => ({ top: b.top, height: b.height }));
    const KEYS = ['transform', 'transition', 'zIndex', 'position', 'boxShadow', 'opacity'];
    g.current = { id: e.pointerId, rows, from, to: from, box, gap: box[1].top - box[0].top - box[0].height, y0: e.clientY, y: e.clientY, scroll0: window.scrollY, was: rows.map((r) => Object.fromEntries(KEYS.map((k) => [k, r.style[k]]))), raf: 0 };
    rows.forEach((r, i) => {
      if (i !== from) r.style.transition = 'transform .16s ease';
      else Object.assign(r.style, { transition: 'none', position: 'relative', zIndex: '5', boxShadow: '0 10px 26px rgba(31,42,51,.24)' });
    });
    haptic();
    // ליד הקצה למעלה או למטה – גוללים לאט
    const loop = () => {
      const d = g.current;
      if (!d || d.drop) return;
      const low = window.innerHeight - 150;
      const by = d.y < 90 && d.y < d.y0 - 12 ? -Math.min(10, (90 - d.y) / 6) : d.y > low && d.y > d.y0 + 12 ? Math.min(10, (d.y - low) / 8) : 0;
      if (by && d.moved) {
        window.scrollBy(0, by);
        place();
      }
      d.raf = requestAnimationFrame(loop);
    };
    g.current.raf = requestAnimationFrame(loop);
  };
  const move = (e) => {
    const d = g.current;
    if (!d || d.drop || d.id !== e.pointerId) return;
    d.y = e.clientY;
    d.moved = true;
    place();
  };
  const up = (e) => {
    const d = g.current;
    if (!d || d.drop || d.id !== e.pointerId) return;
    d.drop = true;
    // קודם השורה מתיישבת במקום החדש, ואז הסדר נשמר
    const room = d.to > d.from ? d.box[d.to].top + d.box[d.to].height - d.box[d.from].top - d.box[d.from].height : d.box[d.to].top - d.box[d.from].top;
    d.rows[d.from].style.transition = 'transform .16s ease';
    d.rows[d.from].style.transform = `translateY(${room}px)`;
    setTimeout(() => {
      clear();
      if (d.to !== d.from) moveRef.current(d.from, d.to);
    }, 170);
  };
  const cancel = (e) => {
    if (g.current && !g.current.drop && g.current.id === e.pointerId) clear();
  };
  const key = (e) => {
    const to = index + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
    if (to === index || to < 0 || to >= count || disabled) return;
    e.preventDefault();
    onMove(index, to);
  };

  const off = disabled || count < 2;
  return (
    <button
      type="button"
      data-grip=""
      disabled={off}
      style={{ ...s.grip, ...(off ? { opacity: 0.3, cursor: 'default' } : null), ...style }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={key}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`גרירה לשינוי המקום של ${name || `שורה ${index + 1}`}. במקלדת: חץ למעלה או למטה`}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

const s = {
  grip: { width: 44, height: 44, flex: '0 0 auto', border: 0, padding: 0, background: 'none', color: '#6B6157', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'grab', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' },
};
