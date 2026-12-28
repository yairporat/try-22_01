'use client';

// ספר ההרפתקאות: ספר פתוח שמדפדפים בו. כל עמוד = פאזל עם תמונה ושם משלו.
// כל הרפתקה שהושלמה עד הסוף = עוד חלק. נכנסים: הכריכה נפתחת לפאזל שבונים עכשיו
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../lib/slideRouter';
import TabBar from '../../components/TabBar';
import FlipBook from '../../components/FlipBook';
import { PuzzleBoard, PUZZLE_COUNT, PZ_TOTAL, puzzleState, puzzleTheme } from '../../components/Puzzle';
import { loadWallet } from '../../lib/profile';
import { formatDate } from '../../lib/visited';
import { navBack } from '../../lib/nav';
import { BTN } from '../../lib/ui';

const INK = '#1F2A33';
const MUTED = '#6B6157';
const LINE = '#E6DED2';

export default function BookPage() {
  const router = useRouter();
  const [trips, setTrips] = useState(null);
  const [page, setPage] = useState(0); // 0 = הכריכה, 1 = פאזל 1...
  useEffect(() => {
    let list = [];
    try {
      // הישנה קודם: החלק הראשון = ההרפתקה הראשונה
      list = loadWallet()
        .history.filter((h) => h.tripId)
        .reverse();
    } catch {}
    setTrips(list);
    setStart(currentPuzzle(list.length));
  }, []);
  const [start, setStart] = useState(0); // לכאן הספר נפתח
  const onIndex = useCallback((i) => setPage(i), []);
  if (trips === null) return <main className="thv-page l-book" dir="rtl" style={st.page} />;

  const done = trips.length;
  const current = currentPuzzle(done);
  const finished = current - 1;
  const count = Math.max(PUZZLE_COUNT, current + 1) + 1; // הכריכה + כל הפאזלים

  const cover = (
    <div style={st.cover}>
      <span style={st.coverFrame} aria-hidden="true" />
      <img src="/phoenix-pin-2.png" alt="" style={{ width: 170, height: 'auto' }} />
      <h2 style={{ margin: 0, fontSize: 34, fontWeight: 900, lineHeight: 1.15 }}>ספר ההרפתקאות</h2>
      <p style={{ margin: 0, fontSize: 15, opacity: 0.9 }}>
        {done} {done === 1 ? 'הרפתקה' : 'הרפתקאות'}
        <br />
        {finished} {finished === 1 ? 'פאזל שלם' : 'פאזלים שלמים'}
      </p>
    </div>
  );

  // עמוד: למעלה השם, באמצע כל הפאזל, מתחתיו כמה חלקים נשארו, ובתחתית מספר העמוד
  function puzzlePage(k, key) {
    const pieces = trips.slice((k - 1) * PZ_TOTAL, k * PZ_TOTAL);
    const have = pieces.length;
    const left = PZ_TOTAL - have;
    return (
      <div style={st.sheet}>
        <h2 style={st.title}>{puzzleTheme(k).name}</h2>
        <div style={st.frame}>
          <PuzzleBoard have={have} n={k} idPrefix={`bk${k}${key}-`} />
        </div>
        <div style={{ textAlign: 'center' }}>
          <b style={{ fontSize: 19, color: left ? INK : '#17784F' }}>{!left ? 'הפאזל הושלם!' : left === 1 ? 'נשאר חלק אחד להשלמה' : `נשארו ${left} חלקים להשלמה`}</b>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: MUTED }}>
            {!left ? formatDate(pieces[have - 1].date) : k > current ? `נפתח אחרי ״${puzzleTheme(k - 1).name}״` : 'כל הרפתקה שתשלימו מוסיפה חלק'}
          </p>
        </div>
        <span style={st.pageNum}>{k}</span>
      </div>
    );
  }

  return (
    <main className="thv-page l-book" dir="rtl" style={st.page}>
      <header style={st.head}>
        <button type="button" style={st.back} onClick={() => navBack(router)} aria-label="חזרה">
          ›
        </button>
        <h1 style={st.h1}>ספר ההרפתקאות</h1>
      </header>
      <FlipBook
        count={count}
        index={page}
        start={start}
        onIndex={onIndex}
        cover={cover}
        renderPage={puzzlePage}
        label={(i) => (i === 0 ? 'כריכה' : `עמוד ${i} מתוך ${count - 1}`)}
      >
        <button type="button" style={{ ...BTN, minHeight: 46, padding: '8px 16px', flex: 1, width: 'auto', height: 'auto', borderRadius: 14, fontSize: 16 }} onClick={() => router.push('/new')}>
          {done ? 'להרפתקה הבאה' : 'להרפתקה הראשונה'}
        </button>
      </FlipBook>
      <TabBar active="book" />
    </main>
  );
}

// הפאזל שבונים עכשיו (פאזל שהושלם – הבא כבר מחכה)
function currentPuzzle(done) {
  const { inPuzzle, n } = puzzleState(done);
  return done && inPuzzle === PZ_TOTAL ? n + 1 : n;
}

const st = {
  page: { minHeight: '100dvh', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 14px 110px', display: 'grid', gap: 12, alignContent: 'start', maxWidth: 520, margin: '0 auto', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', boxSizing: 'border-box', overflowX: 'clip' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 40, borderRadius: '50%', border: `1.5px solid ${LINE}`, background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: INK, flex: '0 0 auto' },
  h1: { margin: 0, fontSize: 22, fontWeight: 900 },
  cover: { position: 'absolute', inset: 0, background: 'linear-gradient(160deg,#C96A28,#9A4A18)', color: '#FFF3DE', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center', padding: 18, boxSizing: 'border-box' },
  coverFrame: { position: 'absolute', inset: 14, border: '2px solid rgba(255,226,170,.6)', borderRadius: 8, pointerEvents: 'none' },
  sheet: { position: 'absolute', inset: 0, padding: '22px 26px 12px 18px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', gap: 10, color: INK },
  title: { margin: 0, fontSize: 28, fontWeight: 900, lineHeight: 1.15, textAlign: 'center' },
  frame: { flex: '0 0 auto', width: '100%', maxWidth: '46dvh' },
  pageNum: { fontSize: 15, fontWeight: 700, color: '#A5673A', borderTop: '1.5px solid #E3D5BC', minWidth: 60, textAlign: 'center', paddingTop: 6 },
};
