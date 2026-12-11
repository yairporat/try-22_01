'use client';

// "העולם שלי" – מפת ישראל בסגנון משחק (low-poly, אי מרחף), עם פניקס על כל מקום שהגעתי אליו.
// לחיצה על פניקס פותחת את פרטי המקום.

import { useMemo } from 'react';
import { gameMap } from '../lib/gameMap';

export default function GameMap({ places = [], selected, onSelect }) {
  const map = useMemo(() => gameMap({ width: 300 }), []);
  const { viewBox: vb } = map;
  const pins = places
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map((p) => {
      const xy = map.project(p.lat, p.lng);
      return { ...p, left: ((xy.x - vb.x) / vb.w) * 100, top: ((xy.y - vb.y) / vb.h) * 100 };
    })
    .sort((a, b) => a.top - b.top); // מלמעלה למטה – כדי שהקרובים למטה יהיו מעל

  return (
    <div style={s.sky}>
      {/* עננים */}
      <span style={{ ...s.cloud, top: '8%', insetInlineStart: '6%' }} aria-hidden="true" />
      <span style={{ ...s.cloud, top: '38%', insetInlineEnd: '4%', transform: 'scale(.8)' }} aria-hidden="true" />
      <span style={{ ...s.cloud, top: '70%', insetInlineStart: '2%', transform: 'scale(.65)' }} aria-hidden="true" />
      <div style={s.wrap}>
        <div dangerouslySetInnerHTML={{ __html: map.svg }} />
        {pins.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect?.(p.id)}
            aria-label={`${p.name} – פרטים`}
            style={{ ...s.pin, left: `${p.left}%`, top: `${p.top}%`, ...(selected === p.id ? s.pinOn : null) }}
          >
            <img src="/phoenix-pin.png" alt="" style={s.bird} />
          </button>
        ))}
      </div>
    </div>
  );
}

const s = {
  sky: {
    position: 'relative', borderRadius: 28, overflow: 'hidden', padding: '18px 10px 6px',
    background: 'linear-gradient(180deg, #7cc8ee 0%, #b9e3f7 55%, #f6e6c2 100%)',
    boxShadow: 'inset 0 -30px 60px rgba(255,255,255,.25), 0 10px 26px rgba(18,50,74,.12)',
  },
  wrap: { position: 'relative', width: '100%', maxWidth: 330, margin: '0 auto' },
  cloud: {
    position: 'absolute', width: 86, height: 30, borderRadius: 30, background: '#fff', opacity: 0.9,
    boxShadow: '22px -12px 0 -2px #fff, -18px -6px 0 -6px #f2f7fb, 40px 2px 0 -8px #eef5fa',
  },
  pin: {
    position: 'absolute', transform: 'translate(-50%, -88%)', width: 40, height: 44, padding: 0, border: 0, background: 'none', cursor: 'pointer',
    filter: 'drop-shadow(0 3px 3px rgba(0,0,0,.35))', transition: 'transform .15s ease',
  },
  pinOn: { transform: 'translate(-50%, -88%) scale(1.35)', zIndex: 2 },
  bird: { width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' },
};
