'use client';

// ספר ההרפתקאות: ספר שמדפדפים בו. כל עמוד = פאזל עם תמונה ושם משלו.
// כל הרפתקה שהושלמה עד הסוף = עוד חלק. הספר נפתח בפאזל שבונים עכשיו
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
    setPage(currentPuzzle(list.length));
  }, []);
  const onIndex = useCallback((i) => setPage(i), []);
  if (trips === null) return <main className="thv-page" dir="rtl" style={st.page} />;

  const done = trips.length;
  const current = currentPuzzle(done);
  const finished = current - 1;
  const count = Math.max(PUZZLE_COUNT, current + 1) + 1; // הכריכה + כל הפאזלים

  const cover = (
    <div style={st.cover}>
      <span style={st.coverFrame} aria-hidden="true" />
      <img src="/phoenix-pin-2.png" alt="" style={{ width: 108, height: 'auto' }} />
      <h2 style={{ margin: 0, fontSize: 30, fontWeight: 900, lineHeight: 1.15 }}>ספר ההרפתקאות</h2>
      <p style={{ margin: 0, fontSize: 15, opacity: 0.9 }}>
        {done} {done === 1 ? 'הרפתקה' : 'הרפתקאות'} · {finished} {finished === 1 ? 'פאזל שלם' : 'פאזלים שלמים'}
      </p>
    </div>
  );

  function puzzlePage(k) {
    const pieces = trips.slice((k - 1) * PZ_TOTAL, k * PZ_TOTAL);
    const have = pieces.length;
    const full = have === PZ_TOTAL;
    const left = PZ_TOTAL - have;
    return (
      <div style={st.sheet}>
        <header style={{ textAlign: 'center' }}>
          <small style={{ color: '#A5673A', fontWeight: 700 }}>פאזל {k}</small>
          <h2 style={st.title}>{puzzleTheme(k).name}</h2>
        </header>
        <div style={st.frame}>
          <PuzzleBoard have={have} n={k} idPrefix={`bk${k}-`} />
        </div>
        <p style={{ margin: 0, textAlign: 'center', fontSize: 14, color: full ? '#17784F' : MUTED, fontWeight: full ? 800 : 500 }}>
          {full
            ? `הושלם ב-${formatDate(pieces[have - 1].date)}`
            : k > current
              ? `נפתח אחרי ״${puzzleTheme(k - 1).name}״`
              : have
                ? `${have} מתוך ${PZ_TOTAL} · עוד ${left} ${left === 1 ? 'הרפתקה' : 'הרפתקאות'} והתמונה שלמה`
                : 'כל הרפתקה שתסיים עד הסוף תוסיף חלק לתמונה'}
        </p>
        {have ? (
          <ol style={st.pieces}>
            {pieces.map((t, i) => (
              <li key={t.tripId} style={st.piece}>
                <span style={st.pieceNum}>{i + 1}</span>
                <b style={st.pieceTitle}>{t.reason || 'הרפתקה'}</b>
                <small style={{ color: MUTED, flex: '0 0 auto' }}>{formatDate(t.date)}</small>
              </li>
            ))}
          </ol>
        ) : null}
        {k === current ? (
          <button type="button" style={{ ...BTN, minHeight: 48, padding: '10px 18px', marginTop: 'auto', flex: '0 0 auto' }} onClick={() => router.push('/new')}>
            {done ? 'להרפתקה הבאה' : 'להרפתקה הראשונה'}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <main className="thv-page" dir="rtl" style={st.page}>
      <header style={st.head}>
        <button type="button" style={st.back} onClick={() => navBack(router)} aria-label="חזרה">
          ›
        </button>
        <h1 style={st.h1}>ספר ההרפתקאות</h1>
      </header>
      <FlipBook
        count={count}
        index={page}
        onIndex={onIndex}
        renderPage={(i) => (i === 0 ? cover : puzzlePage(i))}
        label={(i) => (i === 0 ? 'כריכה' : `עמוד ${i} מתוך ${count - 1}`)}
      />
      <TabBar active="profile" />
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
  cover: { position: 'absolute', inset: 0, background: 'linear-gradient(160deg,#C96A28,#9A4A18)', color: '#FFF3DE', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center', padding: 24, boxSizing: 'border-box' },
  coverFrame: { position: 'absolute', inset: 14, border: '2px solid rgba(255,226,170,.6)', borderRadius: 8, pointerEvents: 'none' },
  sheet: { position: 'absolute', inset: 0, padding: '14px 22px 14px 14px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 },
  title: { margin: 0, fontSize: 23, fontWeight: 900, lineHeight: 1.2 },
  frame: { flex: '0 0 auto', width: '100%', maxWidth: 'min(420px, 38dvh)', alignSelf: 'center' },
  pieces: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 5, alignContent: 'start', flex: '1 1 0', minHeight: 0, overflowY: 'auto', touchAction: 'pan-y' },
  piece: { display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px dashed #E3D5BC', padding: '5px 2px' },
  pieceNum: { width: 22, height: 22, borderRadius: 7, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  pieceTitle: { flex: 1, minWidth: 0, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
};
