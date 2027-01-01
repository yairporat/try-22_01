'use client';

// רשימת מקומות שמשנים בה את הסדר בגרירה: מניחים אצבע על מקום וגוררים למעלה או למטה, והשאר זזים לפנות מקום.
// במקלדת: חיצים למעלה / למטה על ידית הגרירה.
import { useRef, useState } from 'react';
import { haptic } from '../lib/haptics';

const ROW = 56;

export default function SortList({ items, onChange, onRemove }) {
  const [drag, setDrag] = useState(null); // { from, to, dy, drop }
  const live = useRef(null);
  const put = (d) => {
    live.current = d;
    setDrag(d);
  };
  const reorder = (from, to) => {
    const ids = items.map((p) => p.id);
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    onChange(ids);
  };

  const down = (e, i) => {
    if (items.length < 2 || live.current || (e.button ?? 0) !== 0 || e.target.closest('[data-x]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    put({ from: i, to: i, dy: 0, y: e.clientY, id: e.pointerId });
  };
  const move = (e) => {
    const d = live.current;
    if (!d || d.drop || d.id !== e.pointerId) return;
    const dy = Math.max(-d.from * ROW - 12, Math.min((items.length - 1 - d.from) * ROW + 12, e.clientY - d.y));
    const to = Math.max(0, Math.min(items.length - 1, Math.round(d.from + dy / ROW)));
    if (to !== d.to) haptic();
    put({ ...d, dy, to });
  };
  const up = (e) => {
    const d = live.current;
    if (!d || d.drop || d.id !== e.pointerId) return;
    // קודם השורה מתיישבת במקום החדש, ואז הסדר נשמר
    put({ ...d, dy: (d.to - d.from) * ROW, drop: true });
    setTimeout(() => {
      put(null);
      if (d.to !== d.from) reorder(d.from, d.to);
    }, 160);
  };
  const cancel = (e) => {
    if (live.current && !live.current.drop && live.current.id === e.pointerId) put(null);
  };
  const key = (e, i) => {
    const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
    if (to === i || to < 0 || to >= items.length) return;
    e.preventDefault();
    reorder(i, to);
  };

  return (
    <ol style={s.list} data-noswipe="">
      {items.map((p, i) => {
        const mine = drag?.from === i;
        // שורות שהנגררת עברה אותן – זזות שורה אחת
        const shift = !drag || mine ? 0 : i > drag.from && i <= drag.to ? -ROW : i < drag.from && i >= drag.to ? ROW : 0;
        const at = !drag ? i : mine ? drag.to : i + shift / ROW;
        return (
          <li
            key={p.id}
            onPointerDown={(e) => down(e, i)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
            style={{
              ...s.row,
              cursor: items.length > 1 ? 'grab' : 'default',
              touchAction: items.length > 1 ? 'none' : 'auto',
              transform: `translateY(${mine ? drag.dy : shift}px)`,
              transition: drag && (!mine || drag.drop) ? 'transform .16s ease' : 'none',
              ...(mine ? s.held : null),
            }}
          >
            <span style={s.num}>{at + 1}</span>
            <b style={s.name}>{p.name}</b>
            <button type="button" data-x="" style={s.x} onClick={() => onRemove(p.id)} aria-label={`להסיר את ${p.name}`}>✕</button>
            {items.length > 1 ? (
              <button type="button" style={s.grip} onKeyDown={(e) => key(e, i)} aria-label={`לשנות את המקום של ${p.name} בסדר: חץ למעלה או חץ למטה`}>
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

const s = {
  list: { listStyle: 'none', margin: '0 -6px', padding: 0 },
  row: { position: 'relative', display: 'flex', alignItems: 'center', height: ROW, boxSizing: 'border-box', padding: '0 6px', borderRadius: 14, background: '#fff', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' },
  held: { zIndex: 2, background: '#FFF4EA', boxShadow: '0 6px 18px rgba(31,42,51,.18)', cursor: 'grabbing' },
  num: { width: 26, height: 26, borderRadius: '50%', background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', marginInlineEnd: 10 },
  name: { flex: 1, minWidth: 0, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  x: { width: 44, height: 44, border: 0, background: 'none', color: '#6B6157', fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', flex: '0 0 auto' },
  grip: { width: 40, height: 44, border: 0, padding: 0, background: 'none', color: '#8A7F72', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'inherit', touchAction: 'none', flex: '0 0 auto' },
};
