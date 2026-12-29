'use client';

// השלימו פאזל: מסך הצלחה. התמונה השלמה מופיעה, והדמות שבה קופצת החוצה, מסתובבת, נעצרת – וזוכים בה.
// n – מספר הפאזל. לחיצה על הדמות מסובבת אותה שוב
import { useEffect, useRef, useState } from 'react';
import { hapticBig } from '../lib/haptics';
import { playBirdWin } from '../lib/sounds';
import { BTN } from '../lib/ui';
import { PuzzleBoard, PZ_TOTAL, puzzleBird, puzzleTheme } from './Puzzle';

const PIC = 1100; // כמה זמן רואים את התמונה לפני שהדמות יוצאת
const SPIN = 1700;
const COLORS = ['#F2A93B', '#62B94A', '#4AA8E0', '#D9577A', '#E8782A'];

export default function BirdWin({ n, onClose }) {
  const bird = puzzleBird(n);
  const name = puzzleTheme(n).name;
  const [step, setStep] = useState(0); // 0 התמונה, 1 הדמות מסתובבת, 2 זכיתם
  const [again, setAgain] = useState(0);
  const box = useRef(null);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setStep(2);
      return undefined;
    }
    const img = new Image();
    const ids = [];
    let gone = false;
    // מחכים שתמונת הדמות תרד (ולא יותר מ-3 שניות), כדי שלא תסתובב דמות ריקה
    const ready = Promise.race([new Promise((r) => ((img.onload = r), (img.onerror = r))), new Promise((r) => setTimeout(r, 3000))]);
    img.src = bird.src;
    Promise.all([ready, new Promise((r) => setTimeout(r, PIC))]).then(() => {
      if (gone) return;
      setStep(1);
      playBirdWin(SPIN / 1000);
      ids.push(setTimeout(() => {
        setStep(2);
        hapticBig();
      }, SPIN));
    });
    return () => {
      gone = true;
      ids.forEach(clearTimeout);
    };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={bird.name ? `זכיתם בדמות: ${bird.name}` : 'הפאזל הושלם'} dir="rtl" className={`thv-win s${step}`} style={st.page} data-noswipe>
      <div className="thv-winRays" aria-hidden="true" />
      <div className="thv-winTop" style={st.top}>
        <b style={st.small}>הפאזל &quot;{name}&quot; הושלם!</b>
        <h2 className="thv-winTitle" style={st.title}>{bird.name ? 'זכיתם בדמות!' : 'כל הכבוד!'}</h2>
      </div>
      <div style={st.stage}>
        <div className="thv-winPic" aria-hidden="true">
          <PuzzleBoard have={PZ_TOTAL} n={n} idPrefix="win" fit />
        </div>
        <button type="button" className="thv-winBird" onClick={() => step === 2 && setAgain((x) => x + 1)} aria-label="לסובב את הדמות">
          <img key={again} className={again ? 'more' : ''} src={bird.src} alt={bird.name || 'הציפור'} draggable="false" />
        </button>
        {step === 2
          ? [...Array(34)].map((_, i) => (
              <i key={i} className="thv-winConf" aria-hidden="true" style={{ background: COLORS[i % 5], '--x': `${((i * 83) % 380) - 190}px`, '--y': `${((i * 59) % 420) - 260}px`, '--r': `${(i * 97) % 720}deg`, animationDelay: `${(i % 6) * 35}ms`, borderRadius: i % 3 ? 2 : 9 }} />
            ))
          : null}
      </div>
      <div className="thv-winEnd" style={st.end}>
        {bird.name ? <b style={{ fontSize: 24, fontWeight: 900 }}>{bird.name}</b> : null}
        <span style={{ fontSize: 15, color: '#6B6157' }}>{bird.name ? 'מעכשיו היא תסמן במפה כל מקום חדש שתגיעו אליו' : 'הפאזל הבא כבר מחכה לכם'}</span>
        <button type="button" style={{ ...BTN, width: '100%', maxWidth: 320, marginTop: 8 }} onClick={onClose}>
          קיבלתי!
        </button>
      </div>
      <style>{`
        .thv-win { outline: none; animation: thvWinIn .3s ease-out; }
        @keyframes thvWinIn { from { opacity: 0; } }
        .thv-winRays { position: absolute; left: 50%; top: 46%; width: 180vmax; height: 180vmax; margin: -90vmax 0 0 -90vmax; background: repeating-conic-gradient(rgba(255,178,30,.2) 0 10deg, transparent 10deg 20deg); -webkit-mask-image: radial-gradient(circle, #000 8%, transparent 52%); mask-image: radial-gradient(circle, #000 8%, transparent 52%); opacity: 0; transition: opacity .8s; animation: thvWinRays 40s linear infinite; pointer-events: none; }
        .s1 .thv-winRays, .s2 .thv-winRays { opacity: 1; }
        @keyframes thvWinRays { to { transform: rotate(360deg); } }
        .thv-winTitle { opacity: 0; transform: scale(.4); }
        .s2 .thv-winTitle { opacity: 1; transform: none; transition: transform .5s cubic-bezier(.3,1.7,.5,1), opacity .2s; }
        .thv-winPic { position: absolute; inset: 4% 8%; animation: thvWinPic .6s cubic-bezier(.3,1.4,.5,1); transition: opacity .55s ease .1s, transform .7s ease-in; }
        .s1 .thv-winPic, .s2 .thv-winPic { opacity: 0; transform: scale(1.18); }
        @keyframes thvWinPic { from { transform: scale(.7); opacity: 0; } }
        .thv-winBird { position: absolute; inset: 0; border: 0; padding: 0; background: none; perspective: 1100px; cursor: pointer; -webkit-tap-highlight-color: transparent; visibility: hidden; outline: none; }
        .s1 .thv-winBird, .s2 .thv-winBird { visibility: visible; }
        .s1 .thv-winBird { animation: thvWinHop ${SPIN}ms cubic-bezier(.3,.7,.4,1) both; }
        .s2 .thv-winBird { animation: thvWinFloat 3s ease-in-out .5s infinite; }
        .thv-winBird img { width: 100%; height: 100%; object-fit: contain; -webkit-user-select: none; user-select: none; pointer-events: none; }
        .s1 .thv-winBird img { animation: thvWinSpin ${SPIN}ms cubic-bezier(.16,.72,.3,1) both; }
        .s2 .thv-winBird img { filter: drop-shadow(0 12px 10px rgba(74,40,14,.22)); animation: thvWinLand .5s ease-out; }
        .s2 .thv-winBird img.more { animation: thvWinMore .9s cubic-bezier(.25,.8,.35,1); }
        @keyframes thvWinHop { 0% { transform: scale(.45); } 45% { transform: translateY(-9%) scale(1.02); } 100% { transform: none; } }
        @keyframes thvWinSpin { from { transform: rotateY(-1440deg); } to { transform: rotateY(0); } }
        @keyframes thvWinLand { 0% { transform: scale(1); } 35% { transform: scale(1.08,.94) translateY(3%); } 70% { transform: scale(.97,1.03); } 100% { transform: scale(1); } }
        @keyframes thvWinMore { from { transform: rotateY(-720deg); } to { transform: rotateY(0); } }
        @keyframes thvWinFloat { 50% { transform: translateY(-2.5%); } }
        .thv-winConf { position: absolute; left: 50%; top: 50%; width: 9px; height: 14px; pointer-events: none; animation: thvWinConf 1.9s cubic-bezier(.15,.7,.4,1) both; }
        @keyframes thvWinConf { 0% { transform: translate(-50%,-50%) scale(.3); opacity: 1; } 60% { opacity: 1; } 100% { transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y) + 120px)) rotate(var(--r)); opacity: 0; } }
        .thv-winEnd { opacity: 0; transform: translateY(18px); pointer-events: none; }
        .s2 .thv-winEnd { opacity: 1; transform: none; pointer-events: auto; transition: opacity .4s .45s, transform .4s .45s; }
        @media (prefers-reduced-motion: reduce) { .thv-win *, .thv-win { animation: none !important; transition: none !important; } .thv-winConf { display: none; } }
        @media (orientation: landscape) and (max-height: 520px) {
          .thv-win { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, 1fr) !important; column-gap: 24px; }
          .thv-win > div:nth-of-type(3) { grid-column: 1; grid-row: 1 / -1; }
          .thv-winTop { grid-column: 2; grid-row: 1; align-self: end; }
          .thv-winEnd { grid-column: 2; grid-row: 2; align-self: start; }
        }
      `}</style>
    </div>
  );
}

const st = {
  page: { position: 'fixed', inset: 0, zIndex: 3700, overflow: 'hidden', background: 'radial-gradient(circle at 50% 46%, #FFF6E2, #FBE7C8)', color: '#1F2A33', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', gap: 14, padding: 'calc(26px + env(safe-area-inset-top, 0px)) 20px calc(24px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box', fontFamily: '"Rubik", system-ui, sans-serif' },
  top: { position: 'relative', display: 'grid', justifyItems: 'center', gap: 4, textAlign: 'center' },
  small: { fontSize: 16, color: '#B4561B' },
  title: { margin: 0, fontSize: 36, fontWeight: 900, lineHeight: 1.1 },
  stage: { position: 'relative', minHeight: 0, width: '100%', maxWidth: 420, justifySelf: 'center' },
  end: { position: 'relative', display: 'grid', justifyItems: 'center', gap: 4, textAlign: 'center' },
};
