'use client';

// גלגלת בחירה (כמו בשעון של האייפון): גוללים, והפריט שבאמצע נבחר. על כל שורה שעוברת באמצע נשמע "תיק"
import { useEffect, useRef } from 'react';
import { playTick } from '../lib/sounds';

const ROW = 42;
const VISIBLE = 5;

export default function WheelPicker({ items, value, onChange, label, style }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const row = useRef(null); // השורה שבאמצע עכשיו
  const idx = Math.max(0, items.findIndex((x) => x.value === value));
  // גוללים לפריט שנבחר כשהגלגלת נפתחת / הרשימה משתנה
  useEffect(() => {
    row.current = idx; // הגלגלת זזה לבד – בלי צליל
    if (ref.current) ref.current.scrollTop = idx * ROW;
  }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const at = Math.min(items.length - 1, Math.max(0, Math.round((ref.current?.scrollTop || 0) / ROW)));
    if (at !== row.current) {
      row.current = at;
      playTick();
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
      if (items[i] && items[i].value !== value) onChange(items[i].value);
    }, 90);
  };
  return (
    <div style={{ position: 'relative', flex: 1, height: ROW * VISIBLE, ...style }}>
      {/* פס הבחירה באמצע */}
      <div aria-hidden="true" style={{ position: 'absolute', left: 4, right: 4, top: ROW * 2, height: ROW, borderRadius: 10, background: '#F3EDE4', pointerEvents: 'none' }} />
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        onScroll={onScroll}
        style={{ position: 'relative', height: '100%', overflowY: 'auto', scrollSnapType: 'y mandatory', scrollbarWidth: 'none', WebkitMaskImage: 'linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)', maskImage: 'linear-gradient(180deg, transparent, #000 30%, #000 70%, transparent)' }}
      >
        <div style={{ height: ROW * 2 }} />
        {items.map((it, i) => (
          <div
            key={it.value}
            role="option"
            aria-selected={i === idx}
            onClick={() => {
              ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' });
              onChange(it.value);
            }}
            style={{ height: ROW, scrollSnapAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: i === idx ? 700 : 500, color: i === idx ? '#1F2A33' : '#6B6157', cursor: 'pointer', userSelect: 'none' }}
          >
            {it.label}
          </div>
        ))}
        <div style={{ height: ROW * 2 }} />
      </div>
    </div>
  );
}
