'use client';

// המסע (התיבה בסרגל): שביל של מקומות שהמנהל בחר. כל מקום נעול עד שמגיעים לקודם.
// הציפור עומדת על התחנה הנוכחית; כשמאמתים שהגעתם (לפי המיקום, ואפשר גם להוסיף תמונה) – היא עפה לתחנה הבאה.
// בסוף השביל – תיבת אוצר והודעת "כל הכבוד".

import ProfileButton from '../../components/ProfileButton';
import { thumb, shrinkPhoto } from '../../lib/img';
import Icon, { typeIcon, achIcon } from '../../components/Icon';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import FlyingLoader from '../../components/FlyingLoader';
import { cachedQuest, fetchQuest, questIds } from '../../lib/questPlaces';
import TabBar from '../../components/TabBar';
import { useSite } from '../../components/Site';
import { playArrive } from '../../lib/sounds';
import { arrivalCheck, arrivalOf } from '../../lib/arrival';
import { estimateDrive, formatMinutes, hasCoords, osrmDrive } from '../../lib/travel';
import { recordVisit } from '../../lib/visited';
import { loadProfile } from '../../lib/profile';
import { ACHIEVEMENT_REWARD, checkAchievements } from '../../lib/achievements';
import PhoenixRating from '../../components/PhoenixRating';
import PlaceInfo from '../../components/PlaceInfo';

const postJson = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

const KEY = 'thv-quest';
const NODE = 92; // גודל עיגול
const BIRD_KEY = 'thv-quest-bird'; // באיזו תחנה הציפור הייתה בפעם האחרונה (כדי לעוף משם לתחנה החדשה)

// הפניקס על השביל: מרחף בכנפיים פתוחות מעל התחנה. אם מאז הפעם הקודמת התקדמו – מתחיל בתחנה הקודמת
// ועף (בתנועת מעוף מהצד, פונה לכיוון הטיסה) לתחנה החדשה
function QuestBird({ index, pos, k = 1, onAt }) {
  const [at, setAt] = useState(index);
  const [flying, setFlying] = useState(false);
  const [faceLeft, setFaceLeft] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    let prev = null;
    try {
      prev = Number(localStorage.getItem(BIRD_KEY));
    } catch {}
    try {
      localStorage.setItem(BIRD_KEY, String(index));
    } catch {}
    if (!Number.isFinite(prev) || prev === null || prev >= index || prev < 0) {
      setAt(index);
      return undefined;
    }
    setAt(prev);
    const t1 = setTimeout(() => {
      setFaceLeft(pos(index).x < pos(prev).x);
      setFlying(true);
      setAt(index);
    }, 900);
    const t2 = setTimeout(() => setFlying(false), 900 + 2300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  // הלוח "עולה" יחד עם הציפור (בזמן המעוף – לאט, באותו קצב)
  useEffect(() => {
    onAt?.(at, flying);
  }, [at, flying, Math.round(pos(at).y)]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = pos(at);
  const W = flying ? 104 : 112;
  const Hh = flying ? 79 : 77;
  return (
    <span ref={ref} aria-hidden="true" className="thv-qbird" style={{ left: p.x - W / 2, top: p.y - (NODE * k) / 2 - Hh + 4, width: W, height: Hh, transform: `scale(${k})`, transformOrigin: '50% 100%' }}>
      <span className={flying ? 'thv-qfly' : 'thv-qhover'} style={flying && faceLeft ? { transform: 'scaleX(-1)' } : null} />
      <style>{`
        .thv-qbird { position: absolute; z-index: 4; pointer-events: none; transition: left 2.2s ease-in-out, top 2.2s ease-in-out; }
        .thv-qhover { display: block; width: 112px; height: 77px; background: url(/bird/quest-hover.webp) 0 0 / 2240px 77px no-repeat; animation: thvQh .833s steps(20) infinite, thvQy 2.2s ease-in-out infinite; }
        .thv-qfly { display: block; width: 104px; height: 79px; background: url(/bird/quest-fly.webp) 0 0 / 1456px 79px no-repeat; animation: thvQf .62s steps(14) infinite; }
        @keyframes thvQh { to { background-position: -2240px 0; } }
        @keyframes thvQf { to { background-position: -1456px 0; } }
        @keyframes thvQy { 0%, 100% { translate: 0 2px; } 50% { translate: 0 -5px; } }
        @media (prefers-reduced-motion: reduce) { .thv-qbird { transition: none; } .thv-qhover, .thv-qfly { animation: none; } }
      `}</style>
    </span>
  );
}
const GAP = 175; // מרחק בין תחנות (גובה)
const XS = [0.3, 0.7, 0.3, 0.7, 0.3, 0.7]; // איפה כל תחנה לרוחב (זיגזג)
// אייקון לפי סוג המקום (בתחנה שכבר הגעתם אליה)
// צבעים לתחנות שהושלמו – כל תחנה בצבע משלה, כמו במשחק
const DONE_COLORS = [
  ['#2EA8F5', '#1A86CC'],
  ['#B27BF2', '#8E55D6'],
  ['#FF9F43', '#E07A1F'],
  ['#FF7A6B', '#E0564A'],
];

// הנוף של המסע: יער ירוק עם שביל רחב ומתפתל, עצים צבעוניים, שיחים, פטריות ונחל בתחתית (בלי מפה)
function ForestScene({ width, height, d, pos, n }) {
  const tree = (x, y, s, color, k) => (
    <g key={`t${k}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="2" rx="16" ry="5" fill="#5DAE3A" opacity=".5" />
      <rect x="-2.5" y="-30" width="5" height="32" rx="2" fill="#B86B3C" />
      <path d="M0 -92 C 22 -92 24 -60 22 -44 C 20 -28 10 -22 0 -22 C -10 -22 -20 -28 -22 -44 C -24 -60 -22 -92 0 -92 Z" fill={color} />
      <path d="M0 -84 V -30 M0 -60 L 10 -70 M0 -48 L -9 -58" stroke="#B86B3C" strokeWidth="2.5" strokeLinecap="round" opacity=".55" fill="none" />
    </g>
  );
  const bush = (x, y, s, k) => (
    <g key={`b${k}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 C -4 -20 -14 -26 -18 -30 C -8 -26 -4 -18 -2 -10 C -2 -24 2 -34 8 -40 C 4 -28 4 -16 4 -8 C 8 -18 16 -24 22 -26 C 14 -18 8 -8 6 0 Z" fill="#2F9E6A" />
    </g>
  );
  const mushroom = (x, y, k) => (
    <g key={`m${k}`} transform={`translate(${x} ${y})`}>
      <rect x="-3" y="-10" width="6" height="11" rx="2" fill="#F4E6C8" />
      <path d="M-12 -9 C -12 -22 12 -22 12 -9 Z" fill="#E0563F" />
      <circle cx="-4" cy="-15" r="2" fill="#fff" />
      <circle cx="5" cy="-13" r="1.6" fill="#fff" />
    </g>
  );
  const COLORS = ['#F08A7A', '#F2C46B', '#F5A35C'];
  const deco = [];
  for (let i = 0; i <= n; i++) {
    const p = pos(i);
    const other = p.x < width / 2 ? width * 0.8 : width * 0.18; // בצד השני של השביל
    deco.push(tree(other, p.y + 40, i % 2 ? 0.85 : 1, COLORS[i % 3], i));
    deco.push(bush(other + (p.x < width / 2 ? -46 : 44), p.y + 58, 0.9, i));
    if (i % 2 === 0) deco.push(mushroom(p.x < width / 2 ? width * 0.93 : width * 0.07, p.y - 70, i));
    deco.push(<ellipse key={`p${i}`} cx={p.x < width / 2 ? width * 0.9 : width * 0.1} cy={p.y + 10} rx="22" ry="7" fill="#6FC04A" opacity=".6" />);
  }
  return (
    <svg width={width} height={height} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
      <defs>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ED65A" />
          <stop offset="1" stopColor="#7CCB48" />
        </linearGradient>
      </defs>
      <rect width={width} height={height} fill="url(#grass)" />
      {/* כתמי דשא כהים */}
      {Array.from({ length: Math.ceil(height / 220) }, (_, i) => (
        <rect key={`g${i}`} x={i % 2 ? width * 0.08 : width * 0.42} y={i * 220 + 70} width={width * 0.5} height="56" rx="28" fill="#74C042" opacity=".55" />
      ))}
      {/* השביל: קצה ירוק-בהיר, ואז שביל בהיר */}
      <path d={d} fill="none" stroke="#B8E27E" strokeWidth="48" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#E6F7B0" strokeWidth="36" strokeLinecap="round" />
      {deco}
      {/* נחל בתחתית */}
      <path d={`M 0 ${height - 70} C ${width * 0.3} ${height - 40}, ${width * 0.6} ${height - 95}, ${width} ${height - 55} L ${width} ${height} L 0 ${height} Z`} fill="#2FA4E7" />
      <path d={`M 0 ${height - 70} C ${width * 0.3} ${height - 40}, ${width * 0.6} ${height - 95}, ${width} ${height - 55}`} fill="none" stroke="#3C8F3A" strokeWidth="8" />
      <path d={`M 0 ${height - 40} C ${width * 0.3} ${height - 18}, ${width * 0.6} ${height - 62}, ${width} ${height - 28} L ${width} ${height} L 0 ${height} Z`} fill="#1E86CC" />
    </svg>
  );
}

const loadQuest = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { done: {} };
  } catch {
    return { done: {} };
  }
};

export default function QuestPage() {
  const { t, admin, ready } = useSite();
  const [places, setPlaces] = useState(null);
  const [quest, setQuest] = useState({ done: {} });
  const [open, setOpen] = useState(null); // התחנה שנפתחה
  const [finished, setFinished] = useState(false);
  const [newAch, setNewAch] = useState([]); // הישגים שהתקבלו עכשיו (למשל "המסע הראשון")
  const [width, setWidth] = useState(360);
  const box = useRef(null);
  const scroller = useRef(null);
  const anim = useRef(null);
  // "מצלמה": הלוח נגלל כך שהציפור תהיה בערך באמצע המסך (קצת מתחת). בזמן מעוף – גלילה איטית יחד איתה
  function follow(y, slow) {
    const el = scroller.current;
    if (!el) return;
    const target = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, y - el.clientHeight * 0.58));
    cancelAnimationFrame(anim.current);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!slow || reduce) {
      el.scrollTop = target;
      return;
    }
    const from = el.scrollTop;
    const t0 = performance.now();
    const step = (now) => {
      const q = Math.min(1, (now - t0) / 2200);
      const e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
      el.scrollTop = from + (target - from) * e;
      if (q < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }

  const ids = useMemo(() => questIds(t('quest.places')), [t]);

  useEffect(() => setQuest(loadQuest()), []);
  // הגובה הפנוי ללוח: מהמקום שבו הוא מתחיל ועד סרגל הלשוניות
  // הלוח על כל המסך; הכותרת מעליו. התחנות נכנסות בין הכותרת לסרגל הלשוניות
  const [availH, setAvailH] = useState(700);
  const [headH, setHeadH] = useState(170);
  const headRef = useRef(null);
  useEffect(() => {
    const measure = () => {
      setAvailH(Math.max(480, window.innerHeight));
      if (headRef.current) setHeadH(headRef.current.getBoundingClientRect().height + 8);
    };
    measure();
    const t = setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', measure);
    };
  }, [places]);
  // הסבר על המסך: בפעם הראשונה – לבד; אחר כך בכפתור "?"
  const [help, setHelp] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem('thv-quest-help')) setHelp(true);
    } catch {}
  }, []);
  const closeHelp = () => {
    setHelp(false);
    try {
      localStorage.setItem('thv-quest-help', '1');
    } catch {}
  };
  // רוחב הלוח (אחרי שהמקומות נטענו והלוח מוצג)
  useEffect(() => {
    const w = () => box.current && setWidth(box.current.clientWidth);
    w();
    window.addEventListener('resize', w);
    return () => window.removeEventListener('resize', w);
  }, [places]);

  // קודם מה ששמור במכשיר (מיד, בלי לחכות לרשת), ואז בודקים ברקע אם המנהל שינה משהו
  useLayoutEffect(() => {
    const c = cachedQuest();
    if (c) setPlaces(c.places);
  }, []);
  useEffect(() => {
    if (!ready) return undefined;
    if (!ids.length) return setPlaces([]);
    let alive = true;
    fetchQuest(ids)
      .then((fresh) => alive && setPlaces((old) => (JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh)))
      .catch(() => alive && setPlaces((old) => old || [])); // אין רשת – נשארים עם מה ששמור
    return () => {
      alive = false;
    };
  }, [ready, ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (q) => {
    setQuest(q);
    try {
      localStorage.setItem(KEY, JSON.stringify(q));
    } catch {}
  };

  if (places === null) return <FlyingLoader text="טוענים את המסע..." />;

  const n = places.length;
  const current = places.findIndex((p) => !quest.done[p.id]); // -1 = הכל הושלם
  const allDone = n > 0 && current === -1;
  // מיקום כל תחנה על המסך: התחנה הראשונה למטה, והשביל עולה למעלה. התיבה בראש
  // הלוח נכנס בגובה המסך (בלי לגלול): המרווח בין התחנות והגודל שלהן מותאמים לגובה הפנוי
  const BOTTOM = 150 + 92; // נחל + שם התחנה הראשונה + סרגל הלשוניות
  const TOP = 84 + headH; // התיבה, מתחת לכותרת
  // התמונה תמיד בגובה המסך בדיוק – בלי גלילה. כשיש הרבה תחנות הן מתקרבות וקטנות
  // הלוח גבוה מהמסך: רואים רק חלק מהשביל, והוא עולה כל פעם שהציפור מתקדמת
  const gap = GAP;
  const k = 1;
  const H = Math.max(availH, TOP + BOTTOM + n * gap);
  const pos = (i) => ({ x: XS[i % XS.length] * width, y: H - BOTTOM - i * gap }); // i === n → התיבה
  const path = Array.from({ length: n + 1 }, (_, i) => pos(i));
  const d = path.reduce((acc, p, i) => {
    if (!i) return `M ${p.x} ${p.y}`;
    const a = path[i - 1];
    const my = (a.y + p.y) / 2;
    return `${acc} C ${a.x} ${my}, ${p.x} ${my}, ${p.x} ${p.y}`;
  }, '');

  return (
    <div dir="rtl" style={st.app}>
      {help ? (
        <div style={st.helpBack} role="dialog" aria-modal="true" aria-label="הסבר על המסע">
          <div style={st.helpCard}>
            <img src="/phoenix-pin-2.png" alt="" style={{ width: 84, height: 94, objectFit: 'contain', justifySelf: 'center' }} />
            <h2 style={{ margin: 0, fontSize: 22, textAlign: 'center' }}>איך זה עובד?</h2>
            <p style={st.helpP}>{t('quest.sub')}</p>
            <ul style={st.helpList}>
              <li>השביל מתחיל למטה ועולה למעלה. כל עיגול הוא תחנה – מקום אמיתי בארץ.</li>
              <li>התחנה הבאה מסומנת בסימן שאלה, והפניקס מרחף מעליה. השאר נעולות.</li>
              <li>לוחצים על התחנה כדי לראות איפה היא ואיך מגיעים.</li>
              <li>כשמגיעים למקום לוחצים ״הגעתי – אימות מיקום״. התחנה נפתחת, השם שלה נחשף, והפניקס עף לתחנה הבאה.</li>
              <li>בסוף השביל מחכה תיבת אוצר עם מטבעות.</li>
            </ul>
            <button type="button" style={st.helpOk} onClick={closeHelp}>
              קיבלתי
            </button>
          </div>
        </div>
      ) : null}
      <main style={st.fullPage}>
        <header ref={headRef} style={st.headOverlay}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <ProfileButton size={36} />
            <button type="button" style={st.helpBtn} onClick={() => setHelp(true)} aria-label="הסבר על המסע">
              ?
            </button>
          </div>
          {admin && n ? (
            <button
              type="button"
              style={st.adminBtn}
              onClick={() => {
                if (!window.confirm('לאפס את המסע? הכל יימחק – ההתקדמות וגם "סיימת את המסע".')) return;
                save({ ...quest, done: {}, runId: null, completed: [] });
                setFinished(false);
              }}
            >
              איפוס המסע (מנהל)
            </button>
          ) : null}
          {quest.completed?.length ? <p style={st.doneChip}>סיימת את המסע {quest.completed.length > 1 ? `${quest.completed.length} פעמים` : ''}</p> : null}
          {n ? (
            <div style={st.progressWrap}>
              <div style={st.progress} role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={places.filter((p) => quest.done[p.id]).length} aria-label="התקדמות במסע">
                <div style={{ ...st.progressFill, width: `${(places.filter((p) => quest.done[p.id]).length / n) * 100}%` }} />
              </div>
              <b style={st.progressNum}>
                <bdi dir="ltr">
                  {places.filter((p) => quest.done[p.id]).length}/{n}
                </bdi>
              </b>
            </div>
          ) : null}
          {/* התחנה שאני בה עכשיו – עם כפתור לכל הפרטים על המקום (בלי לחפש אותה על השביל) */}
          {n && !allDone && places[current] ? (
            <button type="button" style={st.curCard} onClick={() => setOpen(current)}>
              <span style={{ ...st.curImg, ...(places[current].image ? { backgroundImage: `url(${thumb(places[current].image, 384)})` } : null) }} aria-hidden="true">
                {places[current].image ? null : <Icon name="pin" size={24} />}
              </span>
              <span style={{ display: 'grid', flex: 1, minWidth: 0, textAlign: 'right' }}>
                <small style={{ color: '#E07A1F', fontWeight: 900 }}>התחנה הנוכחית · {current + 1}/{n}</small>
                <b style={{ fontSize: 17, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{places[current].name}</b>
              </span>
              <span style={st.curBtn}>פרטי המקום</span>
            </button>
          ) : null}
        </header>

        {!n ? (
          <p style={{ ...st.sub, padding: '140px 20px 0', textAlign: 'center', color: '#fff', fontWeight: 700 }}>המסע עוד לא מוכן. בקרוב!</p>
        ) : (
          <div ref={scroller} style={st.scroller}>
          <div ref={box} style={{ ...st.board, ...st.boardFull, height: H, overflow: 'hidden' }}>
            <style>{CHEST_CSS}</style>
            <ForestScene width={width} height={H} d={d} pos={pos} n={n} />
            {places.map((p, i) => {
              const { x, y } = pos(i);
              const done = !!quest.done[p.id];
              const isCur = i === current;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setOpen(i)}
                  className={isCur ? 'thv-node-cur' : ''}
                  style={{ ...st.node, width: NODE * k, height: NODE * k, borderWidth: Math.max(3, 5 * k), left: x - (NODE * k) / 2, top: y - (NODE * k) / 2, ...(done ? { background: DONE_COLORS[i % 4][0], boxShadow: '0 0 0 8px rgba(230,247,176,.7)' } : isCur ? st.nodeCur : st.nodeLocked) }}
                  aria-label={`${i + 1}. ${done ? p.name : isCur ? 'התחנה הבאה' : 'נעול'}${done ? ' – הושלם' : ''}`}
                >
                  <Icon name={done ? typeIcon(p.type) : isCur ? 'question' : 'lock'} size={Math.round(34 * k)} stroke={2.2} />
                  {done ? (
                    <span style={st.star} aria-hidden="true">
                      <Icon name="check" size={16} stroke={3} />
                    </span>
                  ) : null}
                  {/* השם נחשף רק אחרי שמגיעים למקום */}
                  <small style={st.nodeLabel}>{done ? p.name : `תחנה ${i + 1}`}</small>
                </button>
              );
            })}
            {/* תיבת האוצר */}
            {(() => {
              const { x, y } = pos(n);
              return (
                <button
                  type="button"
                  onClick={() => allDone && setFinished(true)}
                  className={allDone ? 'thv-chest-ready' : ''}
                  style={{ ...st.chestBtn, left: x - 60, top: y - 62, transform: `scale(${Math.max(0.75, k)})` }}
                  aria-label={allDone ? 'תיבת האוצר – לחצו לפתיחה' : 'תיבת האוצר – נעולה'}
                >
                  <img src="/art/chest.png" alt="" style={{ ...st.chestImg, ...(allDone ? null : st.chestLocked) }} />
                  {allDone ? null : (
                    <span style={st.chestLock} aria-hidden="true">
                      <Icon name="lock" size={16} />
                    </span>
                  )}
                </button>
              );
            })()}
            {/* הפניקס מרחף מעל התחנה הנוכחית. כשמסיימים תחנה – הוא עף לתחנה הבאה */}
            <QuestBird index={allDone ? n : Math.max(0, current)} pos={pos} k={k} onAt={(i, flying) => follow(pos(i).y, flying)} />
          </div>
          </div>
        )}
      </main>

      {open !== null && places[open] && (
        <StopSheet
          place={places[open]}
          index={open}
          state={quest.done[places[open].id] ? 'done' : open === current ? 'current' : 'locked'}
          prevName={open > 0 ? (quest.done[places[open - 1].id] ? places[open - 1].name : `תחנה ${open}`) : ''}
          admin={admin}
          doneInfo={quest.done[places[open].id]}
          onClose={() => setOpen(null)}
          onVerified={async (info) => {
            const p = places[open];
            const { rating, review, share, ...rest } = info;
            let q = { ...quest, done: { ...quest.done, [p.id]: { ...rest, rating: rating || null } } };
            // סיימו את כל התחנות – נשמר בחשבון ("סיימתי את המסע")
            if (places.every((x) => q.done[x.id])) q = { ...q, completed: [...(q.completed || []), { at: Date.now(), title: t('quest.title'), places: places.length }] };
            save(q);
            try {
              recordVisit(p, t('quest.title'));
              setNewAch(checkAchievements()); // "המסע הראשון", וגם מקומות/אזורים
            } catch {}
            setOpen(null);
            if (q.completed?.length !== quest.completed?.length) setTimeout(() => setFinished(true), 1200);
            // הדירוג והתמונה נשמרים כמו בהרפתקה (מופיעים בעמוד המקום ובדירוגים אצל המנהל)
            try {
              let runId = q.runId;
              if (!runId) {
                const me = loadProfile() || {};
                runId = (await postJson('/api/runs', { adventure_title: t('quest.title'), adventure_ref: 'quest', stop_ids: places.map((x) => x.id), user_name: me.name, user_email: me.email })).id;
                if (runId) save({ ...q, runId });
              }
              if (runId) {
                await postJson(`/api/runs/${runId}/stop`, { place_id: p.id, rating: rating || null, review: review || '', photos: rest.photo ? [rest.photo] : [], is_public: share !== false, verified_by: rest.by === 'admin' ? 'admin' : 'gps', verified_at: new Date(rest.at).toISOString() });
              }
            } catch {}
          }}
        />
      )}

      {/* סיום: התיבה גדלה, רועדת, המכסה נפתח עם אור – ואז ההודעה */}
      {finished && (
        <div role="dialog" aria-modal="true" aria-label="סיימת את המסע" style={st.celebrate}>
          <style>{CHEST_CSS}</style>
          <div className="thv-burst" aria-hidden="true" />
          <div className="thv-chest-anim" aria-hidden="true">
            <div className="thv-chest-shake">
              <img src="/art/chest.png" alt="" className="thv-chest-body" />
              <img src="/art/chest.png" alt="" className="thv-chest-lid" />
            </div>
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="thv-spark" style={{ '--a': `${i * 45 - 160}deg`, animationDelay: `${1.55 + (i % 4) * 0.06}s` }}>
                <img src="/coin.png" alt="" style={{ width: i % 2 ? 22 : 16, height: i % 2 ? 22 : 16, display: 'block' }} />
              </span>
            ))}
          </div>
          <div className="thv-done-card" style={st.modal}>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>{t('quest.done')}</h2>
            <p style={st.sub}>הגעת לכל {n} המקומות במסע.</p>
            {newAch.map((a) => (
              <p key={a.id} style={{ margin: 0, fontWeight: 800, color: '#C2520F' }}>
                <Icon name={achIcon(a.icon)} size={18} style={{ verticalAlign: '-3px' }} /> הישג חדש: {a.title} · <bdi dir="ltr">+{ACHIEVEMENT_REWARD}</bdi> נקודות
              </p>
            ))}
            <button type="button" style={st.primary} onClick={() => setFinished(false)}>
              יש!
            </button>
          </div>
        </div>
      )}

      <TabBar active="quest" />
    </div>
  );
}

// חלון של תחנה: פרטים, ניווט, אימות לפי מיקום ותמונה
function StopSheet({ place, index, state, prevName, doneInfo, admin = false, onClose, onVerified }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [photo, setPhoto] = useState(doneInfo?.photo || '');
  const [here, setHere] = useState(false); // המיקום אומת
  const base = useSite().t('arrival.radius'); // רדיוס האימות הכללי מהניהול
  const [drive, setDrive] = useState(null); // זמן נסיעה מהמקום שלך

  useEffect(() => {
    if (state === 'done' || !hasCoords(place) || !navigator.geolocation) return;
    let off = false;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        let d = estimateDrive(me, place);
        try {
          d = await osrmDrive(me, place);
        } catch {}
        if (!off) setDrive(d);
      },
      () => {},
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 },
    );
    return () => {
      off = true;
    };
  }, [place, state]);

  function verify() {
    if (!arrivalOf(place).point) return setMsg('למקום הזה עוד אין מיקום מדויק.');
    if (!navigator.geolocation) return setMsg('הטלפון לא מאפשר לבדוק מיקום.');
    setBusy(true);
    setMsg('בודקים איפה אתם...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        const r = arrivalCheck({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }, place, base); // במקום עצמו, לא בחניה
        const m = Math.round(r.meters);
        if (r.inside) {
          setHere(true);
          playArrive(); // צליל הצלחה
          setMsg('אתם במקום! אפשר להוסיף תמונה, ואז להתקדם.');
        } else setMsg(`אתם עוד לא שם – בערך ${m >= 1000 ? `${(m / 1000).toFixed(1)} ק"מ` : `${m} מטר`} מהמקום.`);
      },
      () => {
        setBusy(false);
        setMsg('לא הצלחנו לקבל את המיקום. אשרו לאתר גישה למיקום ונסו שוב.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  async function addPhoto(file) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', new File([await shrinkPhoto(file)], 'photo.jpg', { type: 'image/jpeg' }));
      const res = await fetch('/api/photos', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setPhoto(j.url);
    } catch (e) {
      setMsg(e.message || 'ההעלאה נכשלה');
    }
    setBusy(false);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={place.name} style={st.overlay} onClick={onClose}>
      <div style={st.sheet} onClick={(e) => e.stopPropagation()}>
        {state === 'locked' ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', color: '#7A6E60' }} aria-hidden="true"><Icon name="lock" size={44} stroke={1.8} /></div>
            <h2 style={st.sheetTitle}>תחנה {index + 1} נעולה</h2>
            <p style={{ ...st.sub, textAlign: 'center' }}>כדי לפתוח אותה, הגיעו קודם ל{prevName}.</p>
          </>
        ) : (
          <>
            {place.image ? <div style={{ ...st.sheetImg, backgroundImage: `url(${thumb(place.image, 828)})` }} /> : null}
            {/* בכרטיס התחנה – השם המלא. על המפה – רק "תחנה N" עד שמסיימים */}
            <h2 style={st.sheetTitle}>{`${index + 1}. ${place.name}`}</h2>
            <p style={{ ...st.sub, margin: 0 }}>
              {place.type} · {place.region}
              {state !== 'done' && drive ? ` · ${drive.minutes <= 3 ? 'אתם כמעט שם' : `כ-${formatMinutes(drive.minutes)} נסיעה`}` : ''}
            </p>
            {/* כל הפרטים – כמו בתחנה בהרפתקה רגילה */}
            <PlaceInfo place={place} showSpot />
            {state === 'done' ? (
              <>
                <p style={{ margin: 0, color: '#1C8B5A', fontWeight: 700 }}>
                  הגעת לכאן {doneInfo?.at ? `ב-${new Date(doneInfo.at).toLocaleDateString('he-IL')}` : ''}
                  {doneInfo?.rating ? ` · דירגת ${doneInfo.rating}/5` : ''}
                </p>
                {doneInfo?.photo ? <img src={thumb(doneInfo.photo, 1080)} alt={`תמונה מ${place.name}`} style={{ width: '100%', borderRadius: 16 }} /> : null}
              </>
            ) : (
              <>
                {!here ? (
                  <>
                    <button type="button" style={st.primary} disabled={busy} onClick={verify}>
                      {busy ? 'בודקים...' : 'הגעתי – אימות מיקום'}
                    </button>
                    {/* מנהל: אימות בלי לבדוק מיקום (לבדיקות) */}
                    {admin ? (
                      <button
                        type="button"
                        style={st.adminBtn}
                        disabled={busy}
                        onClick={() => {
                          setHere(true);
          playArrive(); // צליל הצלחה
                          setMsg('אומת על ידי מנהל');
                        }}
                      >
                        אימות מנהל (בלי מיקום)
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    {photo ? <img src={thumb(photo, 1080)} alt="התמונה שלך" style={{ width: '100%', borderRadius: 16 }} /> : null}
                    <label style={st.photoBtn}>
                      {photo ? 'החלפת התמונה' : 'הוספת תמונה (לא חובה)'}
                      <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} disabled={busy} onChange={(e) => e.target.files?.[0] && addPhoto(e.target.files[0])} />
                    </label>
                    <p style={{ margin: 0, textAlign: 'center', fontWeight: 800, fontSize: 18 }}>הגעת ל{place.name}!</p>
                    {/* דירוג המקום, ואז מתקדמים */}
                    <PhoenixRating
                      share
                      title="איך היה במקום?"
                      submitLabel="שמירה והתקדמות"
                      busy={busy}
                      onSubmit={(r) => onVerified({ at: Date.now(), photo, by: msg.includes('מנהל') ? 'admin' : 'gps', ...r })}
                    />
                  </>
                )}
                {msg ? <p style={{ margin: 0, textAlign: 'center', color: here ? '#1C8B5A' : '#5B6677' }} role="status">{msg}</p> : null}
              </>
            )}
          </>
        )}
        <button type="button" style={st.close} onClick={onClose}>
          סגירה
        </button>
      </div>
    </div>
  );
}

// אנימציית פתיחת התיבה. המכסה = החלק העליון של אותה תמונה (עד ~46% מהגובה), הגוף = החלק התחתון
const CHEST_CSS = `
@keyframes thvGrow { 0% { transform: scale(.25); opacity: 0 } 60% { transform: scale(1.12); opacity: 1 } 100% { transform: scale(1) } }
@keyframes thvShake { 0%,100% { transform: rotate(0) } 20% { transform: rotate(-6deg) } 40% { transform: rotate(6deg) } 60% { transform: rotate(-4deg) } 80% { transform: rotate(4deg) } }
@keyframes thvLid { 0% { transform: translateY(0) rotate(0) } 100% { transform: translateY(-12%) rotate(-12deg) } }
@keyframes thvBurst { 0% { opacity: 0; transform: scale(.3) } 100% { opacity: 1; transform: scale(1) } }
@keyframes thvSpark { 0% { opacity: 0; transform: translate(-50%, 0) scale(.4) } 30% { opacity: 1 } 100% { opacity: 0; transform: translate(-50%, 0) rotate(var(--a)) translateY(-170px) scale(1.2) } }
@keyframes thvCard { 0% { opacity: 0; transform: translateY(30px) } 100% { opacity: 1; transform: translateY(0) } }
@keyframes thvGlow { 0%,100% { filter: drop-shadow(0 0 6px rgba(255,200,60,.6)) } 50% { filter: drop-shadow(0 0 18px rgba(255,200,60,1)) } }
.thv-chest-anim { position: relative; width: min(70vw, 300px); aspect-ratio: 475 / 520; animation: thvGrow .9s cubic-bezier(.2,1.4,.4,1) both; }
.thv-chest-shake { position: absolute; inset: 0; animation: thvShake .5s ease-in-out .9s 1 both; transform-origin: 50% 90%; }
.thv-chest-body, .thv-chest-lid { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.thv-chest-body { clip-path: inset(46% 0 0 0); }
.thv-chest-lid { clip-path: inset(0 0 54% 0); transform-origin: 15% 46%; animation: thvLid .55s cubic-bezier(.3,1.6,.5,1) 1.45s both; }
.thv-burst { position: absolute; width: 520px; height: 520px; left: 50%; top: 42%; margin: -260px 0 0 -260px; border-radius: 50%; background: radial-gradient(circle, rgba(255,230,120,.95) 0%, rgba(255,190,60,.45) 35%, rgba(255,190,60,0) 70%); animation: thvBurst .6s ease-out 1.45s both; pointer-events: none; }
.thv-spark { position: absolute; left: 50%; top: 40%; font-size: 30px; opacity: 0; animation: thvSpark 1.1s ease-out both; }
.thv-done-card { animation: thvCard .5s ease-out 2.2s both; }
.thv-chest-ready img { animation: thvGlow 1.6s ease-in-out infinite; }
@keyframes thvPulse { 0%,100% { box-shadow: 0 0 0 6px rgba(255,214,90,.55), 0 0 22px 6px rgba(255,200,40,.8), 0 8px 0 rgba(0,0,0,.15) } 50% { box-shadow: 0 0 0 10px rgba(255,214,90,.35), 0 0 40px 14px rgba(255,200,40,1), 0 8px 0 rgba(0,0,0,.15) } }
.thv-node-cur { animation: thvPulse 1.8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .thv-chest-anim, .thv-chest-shake, .thv-chest-lid, .thv-burst, .thv-spark, .thv-done-card { animation-duration: .01s !important; animation-delay: 0s !important; } }
`;

const INK = '#1F2A33';
const st = {
  scroller: { position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' },
  fullPage: { position: 'relative', maxWidth: 520, margin: '0 auto', height: '100dvh', overflow: 'hidden' },
  // שכבה שקופה מעל התמונה: רק פרופיל, עזרה, קו התקדמות והתחנה הנוכחית – בלי כותרת ובלי רקע שמסתיר את התמונה
  headOverlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5, display: 'grid', gap: 8, padding: 'calc(10px + env(safe-area-inset-top, 0px)) 12px 10px', background: 'none' },
  progressWrap: { display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,.92)', borderRadius: 999, padding: '6px 12px', boxShadow: '0 4px 14px rgba(20,60,10,.18)' },
  progressNum: { fontSize: 14, fontWeight: 900, color: '#C2520F', fontVariantNumeric: 'tabular-nums', flex: '0 0 auto' },
  doneChip: { margin: 0, justifySelf: 'center', background: 'rgba(255,255,255,.92)', color: '#0E7A5C', fontWeight: 800, fontSize: 14, borderRadius: 999, padding: '4px 12px', boxShadow: '0 4px 14px rgba(20,60,10,.18)' },
  boardFull: { borderRadius: 0, border: 0, boxShadow: 'none' },
  chestBtn: { position: 'absolute', width: 120, height: 124, border: 0, background: 'none', padding: 0, cursor: 'pointer' },
  chestImg: { width: '100%', height: '100%', objectFit: 'contain', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,.3))' },
  chestLocked: { filter: 'grayscale(.55) brightness(.85) drop-shadow(0 8px 10px rgba(0,0,0,.3))' },
  chestLock: { position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', background: '#fff', borderRadius: 999, padding: '2px 8px', fontSize: 16, boxShadow: '0 3px 8px rgba(0,0,0,.2)' },
  celebrate: { position: 'fixed', inset: 0, zIndex: 2100, background: 'rgba(14,22,44,.82)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, padding: 20, overflow: 'hidden' },
  app: { height: '100dvh', overflow: 'hidden', background: '#7CCB48', color: INK, fontFamily: '"Rubik", "Heebo", system-ui, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 14px 104px', boxSizing: 'border-box', display: 'grid', gap: 10, alignContent: 'start' },
  helpBtn: { width: 36, height: 36, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 800, fontSize: 18, cursor: 'pointer', fontFamily: 'inherit', flex: '0 0 auto' },
  helpBack: { position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(31,42,51,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 },
  helpCard: { width: '100%', maxWidth: 420, maxHeight: '86dvh', overflowY: 'auto', background: '#FBF8F3', borderRadius: 22, padding: '20px 18px 16px', display: 'grid', gap: 10, boxSizing: 'border-box', direction: 'rtl' },
  helpP: { margin: 0, textAlign: 'center', color: '#6B6157', lineHeight: 1.5 },
  helpList: { margin: 0, paddingInlineStart: 20, display: 'grid', gap: 6, lineHeight: 1.5, fontSize: 15 },
  helpOk: { marginTop: 6, border: 0, borderRadius: 14, background: '#E8782A', color: '#fff', fontWeight: 700, fontSize: 17, padding: '14px 0', cursor: 'pointer', fontFamily: 'inherit' },
  title: { margin: 0, fontSize: 26, fontWeight: 800 },
  sub: { margin: 0, color: '#5B6677', lineHeight: 1.5 },
  progress: { flex: 1, height: 12, borderRadius: 999, background: '#EFE8DC', overflow: 'hidden' },
  progressFill: { height: '100%', background: 'linear-gradient(90deg,#FFC24A,#E8782A)', borderRadius: 999, transition: 'width .6s' },
  // היער מצויר ב-ForestScene – הלוח רק מסגרת
  curCard: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', background: '#fff', border: '2px solid #E8782A', boxShadow: '0 6px 18px rgba(20,60,10,.22)', borderRadius: 20, padding: 8, cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33' },
  curImg: { width: 56, height: 56, flex: '0 0 auto', borderRadius: 14, background: '#FFF0DF center / cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 },
  curBtn: { flex: '0 0 auto', background: '#E8782A', color: '#fff', borderRadius: 12, padding: '8px 12px', fontWeight: 900, fontSize: 14, boxShadow: 'none' },
  here: { position: 'absolute', zIndex: 4, width: 68, textAlign: 'center', background: '#1F2A33', color: '#fff', fontSize: 12, fontWeight: 700, borderRadius: 10, padding: '5px 0', boxShadow: '0 3px 10px rgba(0,0,0,.2)', pointerEvents: 'none' },
  board: { position: 'relative', borderRadius: 32, background: '#7CCB48', overflow: 'hidden', border: '3px solid #fff', boxShadow: '0 14px 30px rgba(40,100,20,.18)' },
  // תחנה: עיגול גדול עם הילה בהירה (כמו בשביל של משחק); השם מתחת לעיגול
  node: { position: 'absolute', width: NODE, height: NODE, borderRadius: '50%', border: '5px solid rgba(255,255,255,.95)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxSizing: 'border-box', fontFamily: 'inherit', color: '#fff', padding: 0 },
  // נעולה: ירוקה, עם מנעול. הנוכחית: כתום, גדולה ובוהקת. שהושלמה: צבעונית עם ✓ (DONE_COLORS)
  nodeLocked: { background: '#9BDB6E', color: '#fff', boxShadow: '0 0 0 9px rgba(230,247,176,.6)' },
  nodeCur: { background: '#E8782A', transform: 'scale(1.18)', zIndex: 2, boxShadow: '0 0 0 9px rgba(255,255,255,.55)' },
  nodeLabel: { position: 'absolute', top: '100%', marginTop: 6, left: '50%', transform: 'translateX(-50%)', width: 130, fontSize: 15, fontWeight: 900, lineHeight: 1.15, textAlign: 'center', color: '#fff', textShadow: '0 2px 0 rgba(40,100,20,.75), 0 0 10px rgba(40,100,20,.5)', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' },
  star: { position: 'absolute', top: -10, left: -8, width: 32, height: 32, borderRadius: '50%', background: '#FFC93C', border: '3px solid #fff', color: '#7A4A00', fontSize: 16, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'none' },
  bird: { position: 'absolute', width: 64, height: 64, objectFit: 'contain', transition: 'left 1.2s ease-in-out, top 1.2s ease-in-out', pointerEvents: 'none', filter: 'drop-shadow(0 6px 8px rgba(0,0,0,.3))' },
  overlay: { position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(20,33,61,.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', width: '100%', maxWidth: 480, maxHeight: '88dvh', overflowY: 'auto', borderRadius: '28px 28px 0 0', padding: '20px 18px calc(20px + env(safe-area-inset-bottom))', display: 'grid', gap: 10, boxSizing: 'border-box' },
  sheetImg: { height: 170, borderRadius: 18, background: '#EEF1F5 center/cover no-repeat' },
  sheetTitle: { margin: 0, fontSize: 22, fontWeight: 800 },
  navBtn: { display: 'block', textAlign: 'center', padding: '12px 0', borderRadius: 999, background: '#33CCFF', color: '#fff', fontWeight: 800, textDecoration: 'none' },
  photoBtn: { display: 'block', textAlign: 'center', padding: '11px 0', borderRadius: 999, border: '2px dashed #B9C6D6', color: '#EE7A16', fontWeight: 700, cursor: 'pointer' },
  primary: { border: 0, borderRadius: 18, background: '#E8782A', color: '#fff', fontWeight: 900, fontSize: 17, padding: '14px 0', boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit' },
  adminBtn: { border: '2px dashed #8A63D2', borderRadius: 999, background: '#F4EEFF', color: '#5B3FA8', fontWeight: 800, fontSize: 15, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' },
  close: { border: 0, background: 'none', color: '#5B6677', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: 8 },
  modal: { background: '#fff', borderRadius: 28, padding: '22px 22px', maxWidth: 340, width: '100%', textAlign: 'center', display: 'grid', gap: 10, position: 'relative', zIndex: 1, boxSizing: 'border-box' },
};
