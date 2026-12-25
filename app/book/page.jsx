'use client';

// ספר ההרפתקאות: הפאזלים שלי. כל הרפתקה שהושלמה עד הסוף = עוד חלק בפאזל
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import TabBar from '../../components/TabBar';
import { PuzzleBoard, PZ_TOTAL, puzzleState, puzzleTheme } from '../../components/Puzzle';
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
  useEffect(() => {
    try {
      // הישנה קודם: החלק הראשון = ההרפתקה הראשונה
      setTrips(
        loadWallet()
          .history.filter((h) => h.tripId)
          .reverse(),
      );
    } catch {
      setTrips([]);
    }
  }, []);
  if (trips === null) return <main className="thv-page" dir="rtl" style={st.page} />;
  const done = trips.length;
  const { inPuzzle, n } = puzzleState(done);
  const current = done && inPuzzle === PZ_TOTAL ? n + 1 : n; // פאזל שהושלם – הבא כבר מחכה
  const haveNow = done && inPuzzle === PZ_TOTAL ? 0 : inPuzzle;
  const finished = Array.from({ length: current - 1 }, (_, i) => i + 1);
  const piecesOf = (k) => trips.slice((k - 1) * PZ_TOTAL, k * PZ_TOTAL);
  const left = PZ_TOTAL - haveNow;

  return (
    <main className="thv-page" dir="rtl" style={st.page}>
      <header style={st.head}>
        <button type="button" style={st.back} onClick={() => navBack(router)} aria-label="חזרה">
          ›
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={st.h1}>ספר ההרפתקאות</h1>
          <p style={st.sub}>
            {done} {done === 1 ? 'הרפתקה הושלמה' : 'הרפתקאות הושלמו'} · {finished.length} {finished.length === 1 ? 'פאזל שלם' : 'פאזלים שלמים'}
          </p>
        </div>
      </header>

      {/* הפאזל שבונים עכשיו */}
      <section style={st.card}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <b style={{ flex: 1, fontSize: 18 }}>
            פאזל {current} · {puzzleTheme(current).name}
          </b>
          <small style={{ color: MUTED }}>
            <bdi dir="ltr">
              {haveNow}/{PZ_TOTAL}
            </bdi>
          </small>
        </div>
        <PuzzleBoard have={haveNow} n={current} idPrefix="bk" />
        <div style={st.bar} aria-hidden="true">
          <span style={{ ...st.barFill, width: `${(haveNow / PZ_TOTAL) * 100}%` }} />
        </div>
        <p style={{ margin: 0, textAlign: 'center', color: MUTED }}>
          {haveNow ? `עוד ${left} ${left === 1 ? 'הרפתקה' : 'הרפתקאות'} והתמונה שלמה` : 'כל הרפתקה שתסיים עד הסוף תוסיף חלק לתמונה'}
        </p>
        {haveNow ? (
          <ol style={st.pieces}>
            {piecesOf(current).map((t, i) => (
              <li key={t.tripId} style={st.piece}>
                <span style={st.pieceNum}>{i + 1}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'grid' }}>
                  <b style={st.pieceTitle}>{t.reason || 'הרפתקה'}</b>
                  <small style={{ color: MUTED }}>{formatDate(t.date)}</small>
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        <button type="button" style={{ ...BTN, marginTop: 4 }} onClick={() => router.push('/new')}>
          {done ? 'להרפתקה הבאה' : 'להרפתקה הראשונה'}
        </button>
      </section>

      {/* פאזלים שהושלמו */}
      {finished.length ? (
        <section style={{ display: 'grid', gap: 10 }}>
          <h2 style={st.h2}>פאזלים שהשלמתי</h2>
          <div style={st.grid}>
            {finished
              .slice()
              .reverse()
              .map((k) => {
                const p = piecesOf(k);
                return (
                  <div key={k} style={st.doneCard}>
                    <PuzzleBoard have={PZ_TOTAL} n={k} idPrefix={`d${k}-`} />
                    <b style={{ fontSize: 14 }}>
                      פאזל {k} · {puzzleTheme(k).name}
                    </b>
                    <small style={{ color: MUTED }}>
                      {formatDate(p[0]?.date)} – {formatDate(p[p.length - 1]?.date)}
                    </small>
                  </div>
                );
              })}
          </div>
        </section>
      ) : null}
      <TabBar active="profile" />
    </main>
  );
}

const st = {
  page: { minHeight: '100dvh', padding: 'calc(16px + env(safe-area-inset-top, 0px)) 16px 120px', display: 'grid', gap: 14, alignContent: 'start', maxWidth: 520, margin: '0 auto', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', boxSizing: 'border-box' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 40, borderRadius: '50%', border: `1.5px solid ${LINE}`, background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: INK, flex: '0 0 auto' },
  h1: { margin: 0, fontSize: 24, fontWeight: 900 },
  h2: { margin: 0, fontSize: 18, fontWeight: 800 },
  sub: { margin: 0, color: MUTED, fontSize: 14 },
  card: { background: '#fff', borderRadius: 22, border: `1.5px solid ${LINE}`, padding: 14, display: 'grid', gap: 10 },
  bar: { height: 10, borderRadius: 99, background: '#EFE8DC', overflow: 'hidden', position: 'relative' },
  barFill: { position: 'absolute', top: 0, bottom: 0, right: 0, background: 'linear-gradient(90deg,#F2A93B,#E8782A)', borderRadius: 99 },
  pieces: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 },
  piece: { display: 'flex', alignItems: 'center', gap: 10, background: '#FBF6EE', borderRadius: 12, padding: '8px 10px' },
  pieceNum: { width: 26, height: 26, borderRadius: 8, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  pieceTitle: { fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 },
  doneCard: { background: '#fff', borderRadius: 18, border: `1.5px solid ${LINE}`, padding: 10, display: 'grid', gap: 4 },
};
