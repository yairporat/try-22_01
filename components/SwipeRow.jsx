'use client';

// שורה ברשימה:
// - החלקה הצידה (ימינה או שמאלה) מסירה. מאחורי השורה מופיע "הסרה" באדום; החלקה של יותר מ-100 פיקסלים מסירה.
// - לחיצה ארוכה "תופסת" את השורה, ואז גוררים אותה למעלה או למטה כדי לשנות את הסדר (onDragMove / onDragEnd).

import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 420;

// disabled: בלי החלקה וגרירה (למשל בהרפתקה מומלצת שאי אפשר לשנות)
// shift: בכמה פיקסלים להזיז את השורה למעלה/למטה (כששורה אחרת נגררת מעליה)
export default function SwipeRow({ children, onRemove, onClick, selected, label, disabled = false, canDrag = false, onDragMove, onDragEnd, shift = 0 }) {
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const start = useRef(null);
  const dir = useRef(null); // 'h' | 'v' | 'd' (גרירה) | null
  const moved = useRef(false);
  const timer = useRef(null);
  const li = useRef(null);
  const dragRef = useRef(false);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  // בזמן גרירה – לא לגלול את המסך (צריך מאזין שאינו passive)
  useEffect(() => {
    const el = li.current;
    if (!el) return undefined;
    const block = (e) => {
      if (dragRef.current) e.preventDefault();
    };
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, []);

  const onTouchStart = (e) => {
    if (disabled || e.target.closest('[data-grip]')) return; // הידית גוררת בעצמה (DragOrder)
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY };
    dir.current = null;
    moved.current = false;
    clearTimer();
    if (canDrag) {
      timer.current = setTimeout(() => {
        timer.current = null;
        if (dir.current) return; // כבר התחילו להחליק/לגלול
        dir.current = 'd';
        dragRef.current = true;
        moved.current = true;
        setDragging(true);
        try {
          navigator.vibrate?.(15);
        } catch {}
      }, HOLD_MS);
    }
  };
  const onTouchMove = (e) => {
    if (!start.current) return;
    const t = e.touches[0];
    const x = t.clientX - start.current.x;
    const y = t.clientY - start.current.y;
    if (dir.current === 'd') {
      setDy(y);
      onDragMove?.(y, li.current?.offsetHeight || 70);
      return;
    }
    if (!dir.current && (Math.abs(x) > 10 || Math.abs(y) > 10)) {
      dir.current = Math.abs(x) > Math.abs(y) ? 'h' : 'v';
      clearTimer();
    }
    if (dir.current === 'h') {
      moved.current = true;
      setDx(x);
    }
  };
  const onTouchEnd = () => {
    clearTimer();
    if (dir.current === 'd') {
      dragRef.current = false;
      setDragging(false);
      setDy(0);
      onDragEnd?.();
    } else if (dir.current === 'h' && Math.abs(dx) > 100) {
      setLeaving(true);
      setDx(dx > 0 ? 500 : -500);
      setTimeout(() => {
        onRemove();
        setLeaving(false);
        setDx(0);
      }, 180);
    } else setDx(0);
    start.current = null;
  };

  return (
    <li
      ref={li}
      data-noswipe=""
      style={{
        ...s.wrap,
        transform: `translateY(${dragging ? dy : shift}px)${dragging ? ' scale(1.03)' : ''}`,
        transition: dragging ? 'none' : 'transform .18s ease-out',
        zIndex: dragging ? 5 : 'auto',
        boxShadow: dragging ? '0 14px 30px rgba(20,33,61,.25)' : 'none',
      }}
    >
      <div style={{ ...s.under, justifyContent: dx > 0 ? 'flex-start' : 'flex-end', opacity: dragging ? 0 : Math.min(1, Math.abs(dx) / 80) }} aria-hidden="true">
        הסרה
      </div>
      <div
        style={{
          ...s.row,
          ...(selected ? s.on : null),
          ...(dragging ? s.drag : null),
          transform: `translateX(${dx}px)`,
          transition: start.current && !leaving ? 'none' : 'transform .18s ease-out',
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onContextMenu={(e) => canDrag && e.preventDefault()}
        onClick={() => !moved.current && onClick && onClick()}
        aria-label={label}
      >
        {children}
      </div>
    </li>
  );
}

const s = {
  wrap: { position: 'relative', borderRadius: 18, overflow: 'hidden', listStyle: 'none' },
  under: { position: 'absolute', inset: 0, background: '#E5484D', color: '#fff', fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', padding: '0 18px', borderRadius: 18 },
  row: { position: 'relative', display: 'flex', alignItems: 'center', gap: 10, background: '#fff', borderRadius: 18, padding: 8, boxShadow: '0 4px 14px rgba(20,33,61,.06)', border: '2px solid transparent', cursor: 'pointer', touchAction: 'pan-y', WebkitUserSelect: 'none', userSelect: 'none', WebkitTouchCallout: 'none' },
  on: { borderColor: '#E8782A' },
  drag: { borderColor: '#E8782A' },
};
