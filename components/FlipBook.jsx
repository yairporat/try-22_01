'use client';

// ספר שמדפדפים בו: עמוד מסתובב סביב הכריכה (בצד ימין, כמו ספר בעברית).
// אצבע ימינה = לעמוד הבא (הדף נגרר עם האצבע), שמאלה = לעמוד הקודם. יש גם כפתורים ומקשי חצים.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const TURN_MS = 720;
const calm = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// index / onIndex: העמוד הפתוח. renderPage(i): התוכן של העמוד. labels(i): שם העמוד לקורא מסך
export default function FlipBook({ count, index, onIndex, renderPage, label }) {
  // turn: { from, to } בזמן דפדוף. הדף שמסתובב הוא תמיד הנמוך מבין השניים
  const [turn, setTurn] = useState(null);
  const box = useRef(null);
  const leaf = useRef(null);
  const shade = useRef(null);
  const back = useRef(null);
  const angle = useRef(0); // 0 = הדף מונח, 180 = הדף עבר לצד השני
  const drag = useRef(null);
  const timer = useRef(null);

  const paint = useCallback((a, ms = 0) => {
    angle.current = a;
    const ease = ms ? `${ms}ms cubic-bezier(.35,.1,.25,1)` : '0s';
    if (leaf.current) {
      leaf.current.style.transition = `transform ${ease}`;
      leaf.current.style.transform = `rotateY(${a}deg)`;
    }
    if (shade.current) {
      // צל על העמוד שמתחת: נעלם ככל שהדף מתרחק
      shade.current.style.transition = `opacity ${ease}`;
      shade.current.style.opacity = String(Math.max(0, 1 - a / 150));
    }
    if (back.current) {
      back.current.style.transition = `opacity ${ease}`;
      back.current.style.opacity = String(Math.min(1, a / 70));
    }
  }, []);

  const settle = useCallback(
    (t, done) => {
      // done: הדפדוף הושלם (עוברים ל-to) או בוטל (נשארים ב-from)
      const target = done ? t.to : t.from;
      const end = target > Math.min(t.from, t.to) ? 180 : 0;
      const ms = Math.max(180, (Math.abs(end - angle.current) / 180) * TURN_MS);
      paint(end, ms);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        setTurn(null);
        if (done) onIndex(t.to);
      }, ms + 20);
    },
    [onIndex, paint],
  );

  // הדף שמסתובב נכנס למסך – שמים אותו במקום ההתחלתי לפני שמציירים
  useLayoutEffect(() => {
    if (!turn) return;
    const forward = turn.to > turn.from;
    if (drag.current?.on) return paint(drag.current.angle);
    paint(forward ? 0 : 180);
    leaf.current?.getBoundingClientRect(); // שהדפדפן ירשום את המצב ההתחלתי, ואז האנימציה
    settle(turn, true);
  }, [turn]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const go = useCallback(
    (to) => {
      if (turn || to === index || to < 0 || to >= count) return;
      if (calm()) return onIndex(to);
      setTurn({ from: index, to });
    },
    [turn, index, count, onIndex],
  );

  // ---- גרירה עם האצבע ----
  function down(e) {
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
        // גלילה למעלה / למטה, או שאין עוד עמודים (בלי אנימציות – החלפה בהרמת האצבע)
        if (!calm() || Math.abs(dy) > Math.abs(dx)) drag.current = null;
        return;
      }
      d.on = true;
      d.turn = { from: index, to };
      d.w = box.current.offsetWidth;
      try {
        box.current.setPointerCapture(e.pointerId);
      } catch {}
      d.angle = dx > 0 ? 0 : 180;
      setTurn(d.turn);
    }
    const fwd = d.turn.to > d.turn.from;
    const part = Math.min(1, Math.max(0, (fwd ? dx : -dx) / (d.w * 0.9)));
    d.angle = fwd ? part * 180 : 180 - part * 180;
    d.part = part;
    paint(d.angle);
  }
  function up(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (calm() && e.type === 'pointerup' && Math.abs(dx) > 50) go(index + (dx > 0 ? 1 : -1));
      return;
    }
    const flick = Date.now() - d.at < 350 && d.part > 0.06;
    settle(d.turn, e.type === 'pointerup' && (flick || d.part > 0.35));
  }

  const lo = turn ? Math.min(turn.from, turn.to) : index;
  const pages = turn ? [Math.max(turn.from, turn.to), lo] : [index];
  const left = Math.min(count - 1 - index, 5); // קצות הדפים שנשארו, בצד שמאל

  return (
    <div style={{ display: 'grid', gap: 12 }}>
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
        <div className="thv-fbCover" />
        {Array.from({ length: left }, (_, i) => (
          <div key={i} className="thv-fbEdge" style={{ left: 7 - (i + 1) * 1.6 + 6, top: 8 + i * 0.4, bottom: 8 + i * 0.4, zIndex: 0 }} />
        ))}
        {pages.map((i) => {
          const turning = turn && i === lo;
          return (
            <div key={i} ref={turning ? leaf : null} className={`thv-fbPage${turning ? ' turning' : ''}`} style={turning ? null : { transform: 'none', transition: 'none' }} aria-hidden={turn ? true : undefined}>
              <div className="thv-fbFace">
                {renderPage(i)}
                <div className="thv-fbGutter" />
                {turn && !turning ? <div ref={shade} className="thv-fbShade" /> : null}
                {turning ? <div ref={back} className="thv-fbCurl" /> : null}
              </div>
              {turning ? <div className="thv-fbBack" /> : null}
            </div>
          );
        })}
      </div>
      <nav className="thv-fbNav" aria-label="דפדוף בספר">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="לעמוד הקודם">
          ›
        </button>
        <span aria-live="polite">{label(index)}</span>
        <button type="button" onClick={() => go(index + 1)} disabled={index === count - 1} aria-label="לעמוד הבא">
          ‹
        </button>
      </nav>
      <style>{`
        .thv-fb { position: relative; height: clamp(430px, calc(100dvh - 262px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)), 640px); perspective: 1700px; perspective-origin: 50% 45%; touch-action: pan-y; cursor: grab; outline: none; -webkit-user-select: none; user-select: none; }
        .thv-fb:focus-visible { box-shadow: 0 0 0 3px #F3B27E; border-radius: 14px; }
        .thv-fbCover { position: absolute; inset: 0; border-radius: 12px 6px 6px 12px; background: linear-gradient(270deg, #6E3312 0, #8E4518 14px, #A8561F 22px, #A8561F 100%); box-shadow: 0 16px 30px rgba(74,40,14,.28); }
        .thv-fbEdge { position: absolute; width: 12px; background: #F6EDDC; border-left: 1px solid #D8C7A8; border-radius: 6px 0 0 6px; }
        .thv-fbPage { position: absolute; top: 8px; bottom: 8px; left: 14px; right: 10px; z-index: 1; transform-style: preserve-3d; transform-origin: 100% 50%; }
        .thv-fbPage.turning { z-index: 3; will-change: transform; }
        .thv-fbFace, .thv-fbBack { position: absolute; inset: 0; border-radius: 10px 2px 2px 10px; overflow: hidden; background: #FFFBF2; -webkit-backface-visibility: hidden; backface-visibility: hidden; }
        .thv-fbBack { transform: rotateY(180deg); background: linear-gradient(90deg, #E9DCC4, #FBF4E6 30%, #F4E9D4); }
        .thv-fbGutter { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(270deg, rgba(90,55,20,.24) 0, rgba(90,55,20,.09) 12px, rgba(90,55,20,0) 34px); }
        .thv-fbShade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(270deg, rgba(60,35,10,.42), rgba(60,35,10,.12)); }
        .thv-fbCurl { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: linear-gradient(90deg, rgba(60,35,10,.3) 0, rgba(255,255,255,.55) 16%, rgba(60,35,10,.05) 38%, rgba(60,35,10,.3) 100%); }
        .thv-fbNav { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-weight: 700; font-size: 14px; color: #6B6157; }
        .thv-fbNav button { width: 46px; height: 46px; border-radius: 50%; border: 0; background: #E8782A; color: #fff; font-size: 26px; line-height: 1; cursor: pointer; font-family: inherit; }
        .thv-fbNav button:disabled { background: #EDE4D8; color: #B7AA9A; cursor: default; }
      `}</style>
    </div>
  );
}
