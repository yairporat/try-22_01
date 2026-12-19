'use client';

// עמוד "המפה שלי": מפה אמיתית (אפשר להגדיל ולהזיז) בעיצוב של משחק, עם פניקס על כל מקום שהגעתי אליו,
// וההתקדמות בכל אזור (אזור שעוד לא ביקרתי בו – נעול).
// מתחת: רשימת המקומות שביקרתי בהם (לחיצה פותחת את כל הפרטים והניווט) והרפתקאות שסיימתי.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import VisitedMap from '../../components/VisitedMap';
import { REGIONS } from '../../lib/regions';
import TabBar from '../../components/TabBar';
import { formatDate, lastVisit, loadVisited, visitedList } from '../../lib/visited';
import { loadDoneAdventures } from '../../lib/history';
import { loadWallet } from '../../lib/profile';
import PlaceSheet from '../../components/PlaceSheet';
import Icon from '../../components/Icon';
import { buildPuzzle, freshPieces } from '../../lib/puzzle';

export default function MapPage() {
  const router = useRouter();
  const mapRef = useRef(null);
  const [visited, setVisited] = useState(null);
  const [total, setTotal] = useState(null);
  const [allPlaces, setAllPlaces] = useState([]); // כל המקומות – בשביל ההתקדמות בכל אזור
  const [selected, setSelected] = useState(null);
  const [open, setOpen] = useState(null); // המקום שהפרטים שלו פתוחים
  const [done, setDone] = useState([]);
  const [ratings, setRatings] = useState({ places: {} });
  const [shownRegion, setShownRegion] = useState(null); // האזור שמסומן על המפה
  const [fresh, setFresh] = useState([]); // חלקי פאזל שנחשפו מאז הפעם הקודמת
  // הפאזל: חלק לכל מקום באפליקציה, נחשף כשמבקרים בו
  const puzzle = useMemo(() => (allPlaces.length && visited ? buildPuzzle(allPlaces, Object.fromEntries(visited.map((p) => [p.id, true]))) : null), [allPlaces, visited]);
  useEffect(() => {
    if (!puzzle) return;
    setFresh(freshPieces(puzzle.pieces.features.filter((f) => f.properties.done).map((f) => f.properties.id)));
  }, [puzzle]);

  useEffect(() => {
    setVisited(visitedList(loadVisited()));
    // הרפתקאות שסיימתי; הרפתקאות ישנות (לפני שהתחלנו לשמור) – מתוך היסטוריית המטבעות
    const list = loadDoneAdventures();
    const old = (loadWallet().history || [])
      .filter((h) => h.tripId && !list.some((a) => a.key === String(h.tripId)))
      .map((h) => ({ key: String(h.tripId), title: h.reason, date: h.date, status: 'completed', stops: [] }));
    setDone([...list, ...old].sort((a, b) => b.date - a.date));
    fetch('/api/ratings').then((r) => r.json()).then(setRatings).catch(() => {});
    fetch('/api/places?all=1')
      .then((r) => r.json())
      .then((all) => {
        setTotal(all.length);
        setAllPlaces(Array.isArray(all) ? all : []);
      })
      .catch(() => {});
  }, []);

  if (visited === null) return <main dir="rtl" style={st.page} />;

  const regions = new Set(visited.map((p) => p.region)).size;
  // לכל אזור: כמה מקומות ביקרתי מתוך כמה יש. קודם האזורים שהתחלתי, לפי ההתקדמות
  const regionStats = REGIONS.map((name) => {
      const totalR = allPlaces.filter((p) => p.region === name).length;
      const seen = visited.filter((p) => p.region === name).length;
      return { name, total: totalR, seen, pct: totalR ? Math.min(100, Math.round((seen / totalR) * 100)) : 0 };
    })
    .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name, 'he'));
  const visits = visited.reduce((n, p) => n + p.visits.length, 0);

  return (
    <div dir="rtl" style={st.app}>
      <main style={st.page} className="thv-page thv-wide">
        <header>
          <p style={st.hi}>המפה שלי</p>
          <h1 style={st.title}>המקומות שהייתי בהם</h1>
          <a href="/users" style={st.others}>מפות של אחרים</a>
        </header>

        {visited.length > 0 && (
          <>
            <div style={st.stats}>
              <div style={st.stat}>
                <b style={st.statBig}>
                  {visited.length}
                  {total ? <span style={st.statOf}>/{total}</span> : null}
                </b>
                <span style={st.statLabel}>מקומות</span>
              </div>
              <div style={st.stat}>
                <b style={st.statBig}>{regions}/{REGIONS.length}</b>
                <span style={st.statLabel}>אזורים</span>
              </div>
              <div style={st.stat}>
                <b style={st.statBig}>{done.length}</b>
                <span style={st.statLabel}>הרפתקאות</span>
              </div>
            </div>
            {total ? (
              <div style={st.bar} aria-label={`ביקרת ב-${visited.length} מתוך ${total} מקומות`}>
                <span style={{ ...st.barFill, width: `${Math.min(100, (visited.length / total) * 100)}%` }} />
              </div>
            ) : null}
          </>
        )}

        {puzzle ? (
          <div style={st.puzzleCard} aria-label={`הפאזל: ${puzzle.done} מתוך ${puzzle.total} חלקים`}>
            <span style={st.puzzleIcon}><Icon name="map" size={22} /></span>
            <span style={{ flex: 1, display: 'grid', gap: 4 }}>
              <b style={{ fontSize: 15 }}>
                הפאזל של הארץ · <bdi dir="ltr">{puzzle.done}/{puzzle.total}</bdi> חלקים
              </b>
              <span style={st.bar}>
                <span style={{ ...st.barFill, width: `${puzzle.total ? Math.max(2, (puzzle.done / puzzle.total) * 100) : 0}%` }} />
              </span>
              <small style={{ color: '#6B6157', fontSize: 12 }}>
                {fresh.length ? `נחשף${fresh.length > 1 ? 'ו' : ''} ${fresh.length === 1 ? 'חלק חדש' : `${fresh.length} חלקים חדשים`}: ${fresh.map((id) => allPlaces.find((p) => String(p.id) === id)?.name).filter(Boolean).slice(0, 3).join(', ')}` : 'כל מקום שמגיעים אליו משלים חלק בפאזל'}
              </small>
            </span>
          </div>
        ) : null}

        <VisitedMap
          ref={mapRef}
          puzzle={puzzle}
          fresh={fresh}
          places={visited}
          onSelect={(id) => {
            setSelected(id);
            setOpen(id);
          }}
        />

        {/* ההתקדמות בכל אזור. אזור שעוד לא ביקרתי בו – נעול */}
        {regionStats.length ? (
          <>
            <h2 style={st.listTitle}>האזורים</h2>
            <ul style={st.regions}>
              {regionStats.map((r) => (
                <li key={r.name}>
                  {/* לחיצה על אזור – מסמנת אותו על המפה */}
                  <button
                    type="button"
                    aria-pressed={shownRegion === r.name}
                    onClick={() => {
                      const next = shownRegion === r.name ? null : r.name;
                      setShownRegion(next);
                      mapRef.current?.showRegion(next, next ? allPlaces.filter((p) => p.region === next) : []);
                      if (next) window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    style={{ ...st.region, ...(r.seen ? null : st.regionLocked), ...(shownRegion === r.name ? st.regionOn : null) }}
                  >
                  <span style={st.regionIcon} aria-hidden="true"><Icon name={r.seen ? (r.pct >= 100 ? 'trophy' : 'mountain') : 'lock'} size={20} /></span>
                  <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 5 }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <b style={{ fontSize: '1.02rem' }}>{r.name}</b>
                      <span style={{ fontWeight: 700, color: r.seen ? '#2F8F3E' : '#8796A5', fontVariantNumeric: 'tabular-nums' }}>
                        {r.seen ? `${r.pct}%` : 'עוד לא גיליתם'}
                      </span>
                    </span>
                    {r.seen ? (
                      <span style={st.rBar} aria-label={`${r.seen} מתוך ${r.total} מקומות`}>
                        <span style={{ ...st.rFill, width: `${Math.max(4, r.pct)}%` }} />
                      </span>
                    ) : null}
                  </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <h2 style={st.listTitle}>מקומות שביקרתי בהם ({visited.length})</h2>
        {visited.length === 0 ? (
          <section style={st.empty}>
            <p style={st.emptyText}>עוד אין. בכל פעם שתגיעו לתחנה בהרפתקה, יופיע עליה פניקס במפה והיא תיכנס לרשימה הזו.</p>
            <button type="button" style={st.go} onClick={() => router.push('/new')}>
              יוצאים להרפתקה
            </button>
          </section>
        ) : (
          <ul style={st.list}>
            {visited.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  style={{ ...st.item, ...(selected === p.id ? st.itemOn : null) }}
                  onClick={() => {
                    setSelected(p.id);
                    mapRef.current?.focus(p.id);
                    setOpen(p.id);
                  }}
                >
                  <span style={st.check} aria-hidden="true">✓</span>
                  <img src="/phoenix-pin.png" alt="" style={st.itemBird} />
                  <span style={st.itemText}>
                    <b style={st.itemName}>{p.name}</b>
                    <span style={st.itemMeta}>
                      {p.region} · {p.type} · {formatDate(lastVisit(p))}
                      {p.visits.length > 1 ? ` · ${p.visits.length} ביקורים` : ''}
                    </span>
                  </span>
                  <span style={st.chev} aria-hidden="true">‹</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <h2 style={st.listTitle}>ההרפתקאות שלי ({done.length})</h2>
        {done.length === 0 ? (
          <p style={st.emptyText}>עוד לא סיימתם הרפתקה.</p>
        ) : (
          <ul style={st.list}>
            {done.map((a) => (
              <li key={a.key} style={st.advItem}>
                <span style={{ ...st.advIcon, background: a.status === 'completed' ? '#22A06B' : '#B9C3CF' }} aria-hidden="true">
                  <Icon name={a.status === 'completed' ? 'trophy' : 'flag'} size={20} />
                </span>
                <span style={st.itemText}>
                  <b style={st.itemName}>{a.title}</b>
                  <span style={st.itemMeta}>
                    {formatDate(a.date)}
                    {a.stops?.length ? ` · ${a.stops.filter((x) => x.done).length}/${a.stops.length} תחנות` : ''}
                    {a.status === 'completed' ? ' · הושלמה' : ''}
                  </span>
                  {a.stops?.length ? <span style={st.itemMeta}>{a.stops.map((x) => x.name).join(' ← ')}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </main>

      {open && (
        <PlaceSheet
          id={open}
          visit={visited.find((p) => p.id === open)}
          rating={ratings.places?.[open]}
          onClose={() => setOpen(null)}
        />
      )}

      <TabBar active="map" />
    </div>
  );
}

// אותם צבעים כמו מסך הבית
const BLUE = '#EE7A16';
const INK = '#1F2A33';
const MUTED = '#6b7b88';
const LINE = '#e3e9ef';

const st = {
  puzzleCard: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 16, padding: '12px 14px' },
  puzzleIcon: { width: 42, height: 42, borderRadius: 12, background: '#FFF4EA', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  app: { minHeight: '100dvh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", "Assistant", system-ui, -apple-system, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: '22px 18px 120px', boxSizing: 'border-box', display: 'grid', gap: 14 },
  hi: { margin: 0, color: MUTED, fontSize: '0.95rem' },
  others: { display: 'inline-block', marginTop: 8, padding: '8px 14px', borderRadius: 999, background: '#e6f1f8', color: BLUE, fontWeight: 700, fontSize: 14, textDecoration: 'none' },
  title: { margin: 0, fontSize: '1.7rem', fontWeight: 800, lineHeight: 1.15 },
  stats: { display: 'flex', gap: 10 },
  stat: { flex: 1, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 6px', display: 'grid', justifyItems: 'center', gap: 2 },
  statBig: { fontSize: '1.4rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' },
  statOf: { fontSize: '0.95rem', color: MUTED, fontWeight: 700 },
  statLabel: { fontSize: '0.8rem', color: MUTED },
  bar: { height: 10, borderRadius: 5, background: LINE, overflow: 'hidden' },
  barFill: { display: 'block', height: '100%', borderRadius: 5, background: 'linear-gradient(90deg, #ee6a1f, #f6b93b)', marginInlineStart: 0 },
  regions: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 },
  region: { width: '100%', textAlign: 'start', cursor: 'pointer', font: 'inherit', color: 'inherit', display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 14px' },
  regionOn: { borderColor: '#F26B1D', boxShadow: '0 0 0 3px #FFE2C2' },
  regionLocked: { background: '#EEF2F6', color: '#6b7b88' },
  regionIcon: { width: 40, height: 40, borderRadius: 12, background: '#EAF6EC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: '0 0 auto' },
  rBar: { height: 10, borderRadius: 5, background: '#E4ECF2', overflow: 'hidden' },
  rFill: { display: 'block', height: '100%', borderRadius: 5, background: 'linear-gradient(90deg, #5BBF4A, #9AD84A)' },
  listTitle: { margin: '8px 0 0', fontSize: '1.05rem', fontWeight: 800, color: INK },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 },
  item: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 12px', cursor: 'pointer', font: 'inherit', color: 'inherit' },
  itemOn: { borderColor: BLUE },
  itemBird: { width: 40, height: 40, objectFit: 'contain', flex: '0 0 auto' },
  check: { width: 24, height: 24, borderRadius: '50%', background: '#22A06B', color: '#fff', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  chev: { marginInlineStart: 'auto', color: '#9AA8B8', fontSize: 20 },
  advItem: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 12px' },
  advIcon: { width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: '0 0 auto' },
  itemText: { display: 'grid', gap: 2, minWidth: 0 },
  itemName: { fontSize: '1.05rem', fontWeight: 800 },
  itemMeta: { fontSize: '0.82rem', color: MUTED },
  empty: { background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 22, padding: '28px 20px', display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center' },
  emptyBird: { width: 110, height: 110, objectFit: 'contain', filter: 'grayscale(1)', opacity: 0.4 },
  emptyTitle: { margin: 0, fontSize: '1.3rem', fontWeight: 800 },
  emptyText: { margin: 0, color: MUTED, lineHeight: 1.5 },
  go: { marginTop: 8, width: '100%', padding: 16, fontSize: '1.1rem', fontWeight: 800, color: '#fff', background: '#E8782A', border: 0, boxShadow: 'none', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit' },
};
