'use client';

// תמונות בחלון קטן במרכז המסך: מדפדפים בהחלקה או בחצים. סוגרים ב-✕, בלחיצה מחוץ לתמונה או בהחלקה למטה.
// names – שם המקום של כל תמונה (לא חובה)
import { thumb } from '../lib/img';
import { useEffect, useRef, useState } from 'react';

export default function GalleryModal({ images, names = null, start = 0, onClose }) {
  const strip = useRef(null);
  const touch = useRef(null);
  const [index, setIndex] = useState(start);
  const many = images.length > 1;

  const go = (i) => {
    const el = strip.current;
    if (el && i >= 0 && i < images.length) el.scrollTo({ left: -i * el.clientWidth, behavior: 'smooth' });
  };
  const now = useRef(start);
  now.current = index;
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollTo({ left: -start * el.clientWidth, behavior: 'instant' });
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') go(now.current + 1);
      if (e.key === 'ArrowRight') go(now.current - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      style={s.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="תמונות"
      dir="rtl"
      data-noswipe=""
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const a = touch.current;
        const b = e.changedTouches[0];
        if (a && b && b.clientY - a.y > 80 && Math.abs(b.clientX - a.x) < 60) onClose();
      }}
    >
      <div style={s.card} className="thv-pics" onClick={(e) => e.stopPropagation()}>
        <div
          ref={strip}
          style={s.strip}
          onScroll={(e) => setIndex(Math.min(images.length - 1, Math.round(Math.abs(e.currentTarget.scrollLeft) / e.currentTarget.clientWidth)))}
        >
          {images.map((src, i) => {
            const url = thumb(src, 1080);
            const near = Math.abs(i - index) < 2; // רק התמונה הנוכחית והשכנות יורדות
            return (
              <div key={src + i} style={s.slide}>
                {near ? (
                  <>
                    <span style={{ ...s.blur, backgroundImage: `url(${url})` }} aria-hidden="true" />
                    <img src={url} alt={names?.[i] || ''} draggable="false" style={s.img} />
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
        <button type="button" style={s.close} onClick={onClose} aria-label="סגירה">✕</button>
        {many && index > 0 ? <button type="button" style={{ ...s.arrow, right: 8 }} onClick={() => go(index - 1)} aria-label="התמונה הקודמת">‹</button> : null}
        {many && index < images.length - 1 ? <button type="button" style={{ ...s.arrow, left: 8 }} onClick={() => go(index + 1)} aria-label="התמונה הבאה">›</button> : null}
        {many || names?.[index] ? (
          <div style={s.foot}>
            <b style={s.name}>{names?.[index] || ''}</b>
            {many ? <span style={s.count} dir="ltr">{index + 1} / {images.length}</span> : null}
          </div>
        ) : null}
      </div>
      <style>{`
        .thv-pics { animation: thvPics .2s ease-out; }
        @keyframes thvPics { from { opacity: 0; transform: scale(.93); } }
        @media (prefers-reduced-motion: reduce) { .thv-pics { animation: none; } }
      `}</style>
    </div>
  );
}

const s = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(31,42,51,.45)', zIndex: 3000, display: 'grid', placeItems: 'center', padding: 24, boxSizing: 'border-box', fontFamily: '"Rubik", system-ui, sans-serif' },
  card: { position: 'relative', width: 'min(330px, 84vw, 62dvh)', background: '#fff', borderRadius: 24, overflow: 'hidden', boxShadow: '0 18px 50px rgba(20,30,40,.4)' },
  strip: { display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', aspectRatio: '1' },
  slide: { position: 'relative', flex: '0 0 100%', scrollSnapAlign: 'center', scrollSnapStop: 'always', overflow: 'hidden', background: '#E6DED2' },
  blur: { position: 'absolute', inset: -20, background: 'center/cover no-repeat', filter: 'blur(16px)', opacity: 0.6 },
  img: { position: 'relative', width: '100%', height: '100%', objectFit: 'contain', display: 'block' },
  close: { position: 'absolute', top: 10, left: 10, width: 44, height: 44, borderRadius: '50%', border: 0, background: '#fff', color: '#1F2A33', fontSize: 17, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 10px rgba(20,30,40,.3)', padding: 0 },
  arrow: { position: 'absolute', top: 'calc((100% - 44px) / 2)', marginTop: -20, width: 40, height: 40, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,.88)', color: '#B4561B', fontSize: 24, lineHeight: 1, fontWeight: 700, cursor: 'pointer', padding: '0 0 4px' },
  foot: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '0 16px', minHeight: 44, color: '#1F2A33' },
  name: { fontSize: 17, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  count: { flex: 'none', fontSize: 15, color: '#6B6157', fontVariantNumeric: 'tabular-nums' },
};
