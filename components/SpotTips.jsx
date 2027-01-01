'use client';

// חלוניות הסבר על מסך: בכל שלב המסך מתכהה חוץ מהדבר שמסבירים עליו, ולידו חלונית עם הציפור.
// נפתחות לבד בכניסה הראשונה למסך (פעם אחת בכל מכשיר), ושוב בלחיצה על "?".
// הטקסטים ניתנים לעריכה בעמוד המנהל (קבוצה "חלוניות הסבר"): tips.<id>.<n>.title / text
import { isLying } from '../lib/lying';
import { useEffect, useRef, useState } from 'react';
import { useSite } from './Site';

const seenKey = (id) => `thv-tips-${id}`;
const PAD = 7;

// ready: המסך נטען ואפשר להתחיל. מחזיר [פתוח, פתיחה, סגירה]
export function useTips(id, ready) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready) return undefined;
    let seen = true;
    try {
      seen = !!localStorage.getItem(seenKey(id));
    } catch {}
    if (seen) return undefined;
    const t = setTimeout(() => setOpen(true), 700); // נותנים למסך להתייצב
    return () => clearTimeout(t);
  }, [id, ready]);
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(seenKey(id), '1');
    } catch {}
  };
  return [open, () => setOpen(true), close];
}

// steps: [{ n: מספר הטקסט, at: בורר CSS של מה שמדגישים, round?, up?, area?: (רוחב, גובה) => מלבן, img? }]
export default function SpotTips({ id, steps, onClose }) {
  const { t } = useSite();
  const [list, setList] = useState([]); // רק שלבים שיש להם על מה להצביע
  const [i, setI] = useState(0);
  const [r, setR] = useState(null);
  const next = useRef(null);

  useEffect(() => {
    const ok = steps.filter((x) => x.area || document.querySelector(x.at));
    if (ok.length) setList(ok);
    else onClose();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const step = list[i];
  useEffect(() => {
    if (!step) return undefined;
    // המסך יכול עוד לזוז (למשל הלוח של המסע שעולה עם הציפור) – ההדגשה נשארת צמודה
    let raf = 0;
    const follow = () => {
      raf = requestAnimationFrame(follow);
      const up = step.up || 0; // כמה להוסיף מעל (למשל הציפור שמעל התחנה)
      const b = step.area ? null : document.querySelector(step.at)?.getBoundingClientRect();
      const n = step.area ? (isLying() ? { x: 24, y: 70, w: window.innerWidth * 0.36, h: window.innerHeight - 160 } : step.area(window.innerWidth, window.innerHeight)) : b ? { x: b.left - PAD, y: b.top - PAD - up, w: b.width + PAD * 2, h: b.height + PAD * 2 + up } : null;
      if (n) setR((o) => (o && ['x', 'y', 'w', 'h'].every((k) => Math.abs(o[k] - n[k]) < 0.5) ? o : n));
    };
    follow();
    next.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(raf);
  }, [step]);

  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  if (!step || !r) return null;
  const last = i === list.length - 1;
  const H = window.innerHeight;
  // החלונית בצד שבו יש יותר מקום
  const below = H - (r.y + r.h) >= r.y;
  const place = below ? { top: Math.min(r.y + r.h + 14, H - 250) } : { bottom: Math.min(H - r.y + 14, H - 250) };

  // טלפון שוכב: אין גובה מעל ומתחת, אז החלונית עומדת לצד מה שמדגישים
  if (isLying()) {
    const W = window.innerWidth;
    const right = W - r.x - r.w;
    const wide = Math.max(r.x, right);
    if (wide > 330) {
      const width = Math.min(380, wide - 30);
      Object.assign(place, { top: 'auto', bottom: 'auto', left: r.x > right ? r.x - width - 14 : r.x + r.w + 14, right: 'auto', width, margin: 0, boxSizing: 'border-box' });
      place.top = Math.max(12, Math.min(r.y + r.h / 2 - 100, H - 240));
    }
  }

  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label={t(`tips.${id}.${step.n}.title`)} style={s.back} data-noswipe="">
      <span aria-hidden="true" className="thv-spot" style={{ ...s.hole, left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: step.round ? '50%' : 18 }} />
      <section key={i} className="thv-tip" style={{ ...s.card, ...place }} aria-live="polite">
        <div style={s.top}>
          <img src={step.img || '/phoenix-pin-2.png'} alt="" style={s.bird} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={s.title}>{t(`tips.${id}.${step.n}.title`)}</h2>
            <p style={s.text}>{t(`tips.${id}.${step.n}.text`)}</p>
          </div>
        </div>
        <div style={s.row}>
          <button ref={next} type="button" style={s.next} onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'הבנתי' : 'הבא'}
          </button>
          <span style={s.count}>{list.length > 1 ? `${i + 1} מתוך ${list.length}` : ''}</span>
          {last ? null : (
            <button type="button" style={s.skip} onClick={onClose}>דילוג</button>
          )}
        </div>
      </section>
      <style>{`.thv-spot { transition: left .3s ease, top .3s ease, width .3s ease, height .3s ease; }
        .thv-tip { animation: thvTip .3s ease-out both; }
        @keyframes thvTip { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .thv-spot { transition: none; } .thv-tip { animation: none; } }`}</style>
    </div>
  );
}

const s = {
  back: { position: 'fixed', inset: 0, zIndex: 2700, overflow: 'hidden', fontFamily: '"Rubik", "Heebo", system-ui, sans-serif', color: '#1F2A33', touchAction: 'none' },
  hole: { position: 'absolute', boxShadow: '0 0 0 3px #FFC38F, 0 0 0 200vmax rgba(20,28,36,.66)', pointerEvents: 'none' },
  card: { position: 'absolute', left: 14, right: 14, maxWidth: 440, margin: '0 auto', background: '#fff', borderRadius: 22, padding: 16, display: 'grid', gap: 14, boxShadow: '0 12px 30px rgba(0,0,0,.25)' },
  top: { display: 'flex', alignItems: 'flex-start', gap: 12 },
  bird: { width: 58, height: 62, objectFit: 'contain', flex: '0 0 auto' },
  title: { margin: 0, fontSize: 19, fontWeight: 800, lineHeight: 1.25 },
  text: { margin: '4px 0 0', fontSize: 15.5, lineHeight: 1.5, color: '#4C4A45' },
  row: { display: 'flex', alignItems: 'center', gap: 12 },
  next: { minHeight: 46, minWidth: 116, border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' },
  count: { flex: 1, color: '#6B6157', fontSize: 14, textAlign: 'center' },
  skip: { minHeight: 44, minWidth: 60, border: 0, background: 'none', color: '#6B6157', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
};
