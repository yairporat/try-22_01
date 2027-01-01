'use client';

// ספר פתוח שמדפדפים בו. רואים רק את העמוד השמאלי, גדול: הקפל בקצה הימני של המסך, והעמוד הימני ממשיך מחוץ למסך.
// הדף מתכופף, עובר מעל הקפל ויוצא מהמסך (ספר בעברית: הדף הבא עובר משמאל לימין).
// גרירה ימינה או לחיצה על חצי העמוד השמאלי = קדימה. גרירה שמאלה או לחיצה על החצי הימני = אחורה. יש גם כפתורים ומקשי חצים.
// עמוד 0 הוא הכריכה.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { playPage } from '../lib/sounds';

const TURN_MS = 900;
const STRIPS = 6; // הדף בנוי מרצועות, וכל אחת נוטה קצת יותר מהקודמת – כך הוא נראה מתכופף
const BEND = 30;
const LEFT = 9; // הכריכה שמציצה משמאל
const PEEK = 16; // כמה רואים מהעמוד הימני, מעבר לקפל
const calm = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

// index / onIndex: העמוד הפתוח. renderPage(i, key): התוכן שלו. cover: הכריכה. children: מה שבין החצים שמתחת לספר
export default function FlipBook({ count, index, start = 0, onIndex, renderPage, cover, label, children }) {
  const [turn, setTurn] = useState(null); // { from, to } בזמן דפדוף
  const [w, setW] = useState(0); // רוחב עמוד אחד, בפיקסלים שלמים (שלא יהיו חריצים בין הרצועות)
  const box = useRef(null);
  const strips = useRef([]);
  const shadeL = useRef(null);
  const shadeR = useRef(null);
  const angle = useRef(0); // 0 = הדף בצד שמאל, 180 = עבר לימין
  const drag = useRef(null);
  const raf = useRef(0);

  useLayoutEffect(() => {
    const fit = () => setW(Math.floor((box.current.clientWidth - LEFT - PEEK) / STRIPS) * STRIPS);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const paint = useCallback((a, lo) => {
    angle.current = a;
    const n = lo === 0 ? 1 : STRIPS; // הכריכה קשה ולא מתכופפת
    const b = n > 1 ? BEND * Math.sin((a * Math.PI) / 180) : 0;
    let at = 0;
    for (let k = 0; k < n; k++) {
      const el = strips.current[k];
      if (!el) continue;
      const step = k === 0 ? a - b : (2 * b) / (n - 1);
      at += step;
      el.style.transform = `rotateY(${step}deg)`;
      // אור וצל לפי הנטייה של כל רצועה
      const tilt = Math.sin((at * Math.PI) / 180);
      el.style.setProperty('--dark', (tilt * 0.3).toFixed(3));
    }
    if (shadeL.current) shadeL.current.style.opacity = String(Math.max(0, 1 - a / 120));
    if (shadeR.current) shadeR.current.style.opacity = String(Math.max(0, (a - 60) / 120) * (a < 180 ? 1 : 0));
  }, []);

  const settle = useCallback(
    (t, done) => {
      // done: הדפדוף הושלם (עוברים ל-to) או בוטל (חוזרים ל-from)
      const lo = Math.min(t.from, t.to);
      const start = angle.current;
      const end = (done ? t.to : t.from) > lo ? 180 : 0;
      const ms = Math.max(220, (Math.abs(end - start) / 180) * TURN_MS);
      const t0 = performance.now();
      if (done) playPage();
      cancelAnimationFrame(raf.current);
      const frame = (now) => {
        const x = Math.min(1, Math.max(0, (now - t0) / ms));
        paint(start + (end - start) * ease(x), lo);
        if (x < 1) raf.current = requestAnimationFrame(frame);
        else {
          setTurn(null);
          if (done) onIndex(t.to);
        }
      };
      raf.current = requestAnimationFrame(frame);
    },
    [onIndex, paint],
  );

  // הדף שמסתובב נכנס למסך: שמים אותו במקום ההתחלתי לפני שמציירים
  useLayoutEffect(() => {
    if (!turn) return paint(index === 0 ? 0 : 180, index === 0 ? 0 : 1);
    const lo = Math.min(turn.from, turn.to);
    if (drag.current?.on) return paint(drag.current.angle, lo);
    paint(turn.to > turn.from ? 0 : 180, lo);
    return settle(turn, true);
  }, [turn, w]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!turn) paint(index === 0 ? 0 : 180, index === 0 ? 0 : 1);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const go = useCallback(
    (to) => {
      if (turn || to === index || to < 0 || to >= count) return;
      if (calm()) {
        playPage();
        return onIndex(to);
      }
      setTurn({ from: index, to });
    },
    [turn, index, count, onIndex],
  );

  // נכנסים לספר: הכריכה נפתחת לבד לעמוד של start
  const opened = useRef(false);
  useEffect(() => {
    if (!w || opened.current || !start) return undefined;
    const t = setTimeout(() => {
      if (opened.current) return; // כבר התחילו לדפדף
      opened.current = true;
      go(start);
    }, 650);
    return () => clearTimeout(t);
  }, [w, start]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- גרירה עם האצבע ----
  function down(e) {
    opened.current = true;
    if (turn || (e.pointerType === 'mouse' && e.button)) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: Date.now(), on: false };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      const to = index + (dx > 0 ? 1 : -1);
      if (Math.abs(dy) > Math.abs(dx) || to < 0 || to >= count || calm()) {
        drag.current = null; // גלילה למעלה / למטה, או שאין עוד עמודים
        return;
      }
      d.on = true;
      d.turn = { from: index, to };
      try {
        box.current.setPointerCapture(e.pointerId);
      } catch {}
      d.angle = dx > 0 ? 0 : 180;
      setTurn(d.turn);
    }
    const fwd = d.turn.to > d.turn.from;
    d.part = Math.min(1, Math.max(0, (fwd ? dx : -dx) / (w * 0.85)));
    d.angle = fwd ? d.part * 180 : 180 - d.part * 180;
    paint(d.angle, Math.min(d.turn.from, d.turn.to));
  }
  function up(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on) {
      // לחיצה על עמוד
      if (e.type !== 'pointerup' || Date.now() - d.at > 400) return;
      const r = box.current.getBoundingClientRect();
      go(index === 0 || e.clientX < r.left + r.width / 2 ? index + 1 : index - 1);
      return;
    }
    const flick = Date.now() - d.at < 350 && d.part > 0.06;
    settle(d.turn, e.type === 'pointerup' && (flick || d.part > 0.35));
  }

  const lo = turn ? Math.min(turn.from, turn.to) : index;
  const hi = turn ? Math.max(turn.from, turn.to) : index;
  const n = lo === 0 ? 1 : STRIPS;
  const s = w / n;
  // חלון לתוך שני העמודים: מראה רק את הקטע שמתחיל ב-x. העמוד הימני (גב הדף) הוא נייר חלק
  const slice = (i, x, key) => (
    <div className="thv-fbSpread" style={{ width: w * 2, left: -x }}>
      {x < w ? <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: w }}>{i === 0 ? cover : renderPage(i, key)}</div> : null}
      {i === 0 ? null : <div className="thv-fbPaper" />}
    </div>
  );
  const strip = (k) =>
    k >= n ? null : (
      <div
        ref={(el) => {
          strips.current[k] = el;
        }}
        className="thv-fbStrip"
        style={{ width: s, ...(k === 0 ? { left: w - s } : { left: -s }) }}
      >
        <div className={`thv-fbSide${n === 1 ? ' board' : ''}`} style={{ left: k === n - 1 ? 0 : -0.6 }}>
          {slice(lo, w - (k + 1) * s - (k === n - 1 ? 0 : 0.6), `f${k}`)}
          <i className="thv-fbDark" />
        </div>
        <div className={`thv-fbSide back${n === 1 ? ' board' : ''}`} style={{ left: k === n - 1 ? 0 : -0.6 }}>
          {slice(hi, w + k * s, `b${k}`)}
          <i className="thv-fbDark" />
        </div>
        {strip(k + 1)}
      </div>
    );
  const edge = (x) => Math.min(6, x) * 1.1; // עובי ערימת הדפים בכל צד
  const open = lo > 0;

  return (
    <div className="l-fb" style={{ display: 'grid', gap: 12 }}>
      <div
        ref={box}
        className="thv-fb"
        data-noswipe
        role="group"
        aria-roledescription="ספר"
        aria-label={label(index)}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDragStart={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'ArrowLeft') go(index + 1);
          if (e.key === 'ArrowRight') go(index - 1);
        }}
      >
        {w ? (
          <div className="thv-fbBook" style={{ width: w * 2 }}>
            <div className="thv-fbBoard" style={{ left: -9, width: open ? w * 2 + 18 : w + 12, ...(open ? null : { background: '#9A4A18' }) }} />
            <div className="thv-fbEdges" style={{ left: -edge(count - 1 - hi), width: 8 }} />
            {/* מה שמתחת לדף שמסתובב: שמאל = הכפולה הבאה, ימין = הנוכחית */}
            <div className="thv-fbHalf l" style={{ width: w }}>
              {slice(hi, 0, 'l')}
              {turn ? <div ref={shadeL} className="thv-fbShade l" /> : null}
            </div>
            {open ? (
              <div className="thv-fbHalf r" style={{ width: w, left: w }} aria-hidden="true">
                {slice(lo, w, 'r')}
                {turn ? <div ref={shadeR} className="thv-fbShade r" /> : null}
              </div>
            ) : null}
            {turn ? (
              <div className="thv-fbLeaf" style={{ width: w }} aria-hidden="true">
                {strip(0)}
              </div>
            ) : null}
            {open ? <div className="thv-fbSpine" /> : null}
          </div>
        ) : null}
      </div>
      <nav className="thv-fbNav" aria-label="דפדוף בספר">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="לעמוד הקודם">
          ›
        </button>
        <span aria-live="polite" className="thv-fbSay">
          {label(index)}
        </span>
        {children}
        <button type="button" onClick={() => go(index + 1)} disabled={index === count - 1} aria-label="לעמוד הבא">
          ‹
        </button>
      </nav>
      <style>{`
        .thv-fb { position: relative; margin-right: -14px; height: clamp(400px, calc(100dvh - 270px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)), 530px); touch-action: pan-y; cursor: grab; outline: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
        .thv-fb:focus-visible { box-shadow: 0 0 0 3px #F3B27E; border-radius: 14px; }
        .thv-fbBook { position: absolute; top: 10px; bottom: 10px; left: ${LEFT}px; direction: ltr; perspective: 1700px; perspective-origin: 27% 45%; }
        .thv-fbBoard { position: absolute; top: -9px; bottom: -9px; border-radius: 10px; background: linear-gradient(90deg, #B4602A, #9A4A18 48%, #6E3312 50%, #9A4A18 52%, #B4602A); box-shadow: 0 18px 30px rgba(74,40,14,.32), 0 3px 6px rgba(74,40,14,.25); }
        .thv-fbEdges { position: absolute; top: 3px; bottom: 3px; border-radius: 4px; background: repeating-linear-gradient(90deg, #FBF3E2 0 1.2px, #D3C09D 1.2px 2.2px); }
        .thv-fbHalf { position: absolute; top: 0; bottom: 0; left: 0; overflow: hidden; background: #FFFBF2; }
        .thv-fbHalf.l { border-radius: 7px 0 0 7px; }
        .thv-fbHalf.r { border-radius: 0 7px 7px 0; }
        .thv-fbSpread { position: absolute; top: 0; bottom: 0; direction: rtl; }
        /* הנייר: כל עמוד מתעגל אל הקפל שבאמצע */
        .thv-fbPaper { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(90deg, rgba(120,80,35,.14) 0, rgba(120,80,35,0) 7%, rgba(120,80,35,0) 32%, rgba(255,255,255,.1) 39%, rgba(90,55,20,.10) 45%, rgba(70,40,12,.46) 50%, rgba(90,55,20,.10) 55%, rgba(255,255,255,.1) 61%, rgba(120,80,35,0) 68%, rgba(120,80,35,0) 93%, rgba(120,80,35,.14) 100%); }
        .thv-fbSpine { position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; margin-left: -1px; pointer-events: none; background: linear-gradient(rgba(60,30,8,.65), rgba(60,30,8,.35) 12%, rgba(60,30,8,.35) 88%, rgba(60,30,8,.65)); }
        .thv-fbLeaf { position: absolute; top: 0; bottom: 0; left: 0; transform-style: preserve-3d; }
        .thv-fbStrip { position: absolute; top: 0; bottom: 0; transform-origin: 100% 50%; transform-style: preserve-3d; will-change: transform; }
        .thv-fbSide { position: absolute; top: 0; bottom: 0; right: 0; overflow: hidden; background: #FFFBF2; -webkit-backface-visibility: hidden; backface-visibility: hidden; }
        .thv-fbSide.back { transform: rotateY(180deg); }
        .thv-fbSide.board { box-shadow: 0 0 0 9px #9A4A18; }
        .thv-fbDark { position: absolute; inset: 0; pointer-events: none; background: #3C210A; opacity: var(--dark, 0); }
        .thv-fbShade { position: absolute; inset: 0; pointer-events: none; opacity: 0; }
        .thv-fbShade.l { background: linear-gradient(270deg, rgba(50,28,8,.5), rgba(50,28,8,.12)); }
        .thv-fbShade.r { background: linear-gradient(90deg, rgba(50,28,8,.5), rgba(50,28,8,.08)); }
        .thv-fbNav { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-weight: 700; font-size: 14px; color: #6B6157; }
        .thv-fbSay { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
        .thv-fbNav > button { width: 46px; height: 46px; border-radius: 50%; border: 0; background: #E8782A; color: #3B1C05; font-size: 26px; line-height: 1; cursor: pointer; font-family: inherit; }
        .thv-fbNav > button:disabled { background: #EDE4D8; color: #B7AA9A; cursor: default; }
      `}</style>
    </div>
  );
}
