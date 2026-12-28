'use client';

// מסך שמירה: עיגול מסתובב סביב ציפור אפורה. כשהשמירה מסתיימת (done) העיגול נסגר, הציפור נצבעת עם צליל הצלחה, ואז ממשיכים (onEnd).
import { useEffect, useRef, useState } from 'react';
import { haptic } from '../lib/haptics';
import { playSaved } from '../lib/sounds';

const MIN = 850; // גם אם נשמר מיד – שהעין תספיק לראות את העיגול
const SHOW = 850; // כמה זמן רואים את הציפור הצבעונית
const LEN = 2 * Math.PI * 70;

export default function SaveRing({ done, onEnd, text = 'שומרים...', doneText = 'נשמר!' }) {
  const [full, setFull] = useState(false);
  const from = useRef(0);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    from.current = Date.now();
  }, []);
  useEffect(() => {
    if (!done) return undefined;
    let t = setTimeout(() => {
      setFull(true);
      playSaved();
      haptic(30);
      t = setTimeout(() => end.current?.(), SHOW);
    }, Math.max(0, MIN - (Date.now() - from.current)));
    return () => clearTimeout(t);
  }, [done]);

  return (
    <div role="status" aria-live="polite" dir="rtl" style={s.page}>
      <div className={`thv-save${full ? ' full' : ''}`} style={s.ring}>
        <svg className="thv-saveSpin" viewBox="0 0 160 160" width="168" height="168" aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
          <circle cx="80" cy="80" r="70" fill="none" stroke="#EDE4D8" strokeWidth="9" />
          <circle className="thv-saveArc" cx="80" cy="80" r="70" fill="none" stroke="#E8782A" strokeWidth="9" strokeLinecap="round" />
        </svg>
        <img className="thv-saveBird" src="/phoenix-pin-2.png" alt="" style={s.bird} />
      </div>
      <b style={{ fontSize: 20 }}>{full ? doneText : text}</b>
      <style>{`
        .thv-saveSpin { animation: thvSaveSpin .95s linear infinite; }
        .thv-saveArc { stroke-dasharray: ${LEN * 0.27} ${LEN}; transition: stroke-dasharray .42s cubic-bezier(.4,0,.2,1); }
        .thv-save.full .thv-saveArc { stroke-dasharray: ${LEN} ${LEN}; }
        .thv-saveBird { filter: grayscale(1); opacity: .45; transform: scale(.92); transition: filter .45s ease .12s, opacity .45s ease .12s; }
        .thv-save.full .thv-saveBird { filter: none; opacity: 1; transform: scale(1); animation: thvSavePop .55s cubic-bezier(.3,1.5,.5,1) .12s backwards; }
        @keyframes thvSaveSpin { to { transform: rotate(360deg); } }
        @keyframes thvSavePop { from { transform: scale(.92); } 45% { transform: scale(1.16); } to { transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) { .thv-saveSpin { animation-duration: 2.4s; } .thv-save.full .thv-saveBird { animation: none; } }
      `}</style>
    </div>
  );
}

const s = {
  page: { position: 'fixed', inset: 0, zIndex: 3600, background: '#FBF8F3', color: '#1F2A33', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 20, fontFamily: '"Rubik", system-ui, sans-serif' },
  ring: { position: 'relative', width: 168, height: 168, display: 'grid', placeItems: 'center' },
  bird: { width: 104, height: 104, objectFit: 'contain' },
};
