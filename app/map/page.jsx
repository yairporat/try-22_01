'use client';

// עמוד "המפה שלי": מפה אמיתית (אפשר להגדיל ולהזיז) בעיצוב של משחק, עם פניקס על כל מקום שהגעתי אליו,
// וההתקדמות בכל אזור (אזור שעוד לא ביקרתי בו – נעול).
// מתחת: רשימת המקומות שביקרתי בהם (לחיצה פותחת את כל הפרטים והניווט) והרפתקאות שסיימתי.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from '../../lib/slideRouter';
import BirdPicker from '../../components/BirdPicker';
import VisitedMap from '../../components/VisitedMap';
import { REGIONS, inRegion } from '../../lib/regions';
import TabBar from '../../components/TabBar';
import { formatDate, lastVisit, loadVisited, setVisitPin, visitedList } from '../../lib/visited';
import { loadDoneAdventures } from '../../lib/history';
import { loadWallet } from '../../lib/profile';
import PlaceSheet from '../../components/PlaceSheet';
import Icon from '../../components/Icon';
import ProfileButton from '../../components/ProfileButton';
import { achievementStatus } from '../../lib/achievements';
import { thumb } from '../../lib/img';
import { PUZZLE_COUNT, PZ_TOTAL, withBirds, wonBirds } from '../../components/Puzzle';
import SpotTips, { useTips } from '../../components/SpotTips';

// ההסבר בכניסה הראשונה: המפה עצמה, המספרים, הרשימה ומפות של אחרים
const TIPS = [
  { n: 1, area: (w, h) => ({ x: Math.max(10, (w - 500) / 2), y: Math.round(h * 0.2), w: Math.min(w - 20, 500), h: Math.round(h * 0.34) }) },
  { n: 2, at: '[data-tip="stats"]' },
  { n: 3, at: '[data-tip="lists"]' },
  { n: 4, at: '[data-tip="others"]' },
];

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
  const [puzzles, setPuzzles] = useState(0); // כמה פאזלים השלמתי (הרפתקה שהושלמה = חלק)
  const [editBirds, setEditBirds] = useState(false); // עריכת הדמויות במפה
  const [picking, setPicking] = useState(null); // המקומות שלחצו עליהם בעריכה
  const [lists, setLists] = useState(false); // חלון "המקומות וההרפתקאות שלי"
  const [regionList, setRegionList] = useState(false); // רשימת כל המקומות באזור שנבחר
  const [tips, openTips, closeTips] = useTips('map', visited !== null);
  const [ach, setAch] = useState({ earned: 0, total: 0 });
  useEffect(() => {
    try {
      const a = achievementStatus();
      setAch({ earned: a.filter((x) => x.earnedAt).length, total: a.length });
    } catch {}
  }, []);

  useEffect(() => {
    refreshBirds();
    setPuzzles(Math.floor((loadWallet().history || []).filter((h) => h.tripId).length / PZ_TOTAL));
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

  function refreshBirds() {
    setVisited(withBirds(visitedList(loadVisited()), loadWallet().history || []));
  }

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
      <main className="l-map" style={st.full}>
        {/* המפה על כל המסך; הכותרת והמספרים מעליה */}
        <VisitedMap
          ref={mapRef}
          places={visited}
          height="100dvh"
          bare
          controlsBottom={160}
          areas={regionStats.map((r) => ({ name: r.name, pct: r.pct, seen: r.seen }))}
          shownArea={shownRegion}
          onEdit={editBirds ? setPicking : null}
          onArea={(name) => {
            if (editBirds) return;
            const next = shownRegion === name ? null : name;
            setShownRegion(next);
            mapRef.current?.showRegion(next, next ? allPlaces.filter((p) => p.region === next) : []);
          }}
          onSelect={(id) => {
            setSelected(id);
            setOpen(id);
          }}
        />

        <div className="l-top" style={st.topOverlay}>
          <div style={st.head}>
            <ProfileButton />
            <h1 style={st.title}>המפה שלי</h1>
            <a href="/users" data-tip="others" className="thv-hit" style={st.others}>מפות של אחרים</a>
            <button type="button" className="thv-hit" style={st.helpBtn} onClick={openTips} aria-label="הסבר על המפה">?</button>
          </div>
          <div style={st.stats} data-tip="stats">
            <div style={st.stat}>
              <b style={st.statBig}>
                {visited.length}
                {total ? <span style={st.statOf}>/{total}</span> : null}
              </b>
              <span style={st.statLabel}>מקומות</span>
            </div>
            <div style={st.stat}>
              <b style={st.statBig}>
                {ach.earned}
                {ach.total ? <span style={st.statOf}>/{ach.total}</span> : null}
              </b>
              <span style={st.statLabel}>הישגים</span>
            </div>
            <button type="button" style={{ ...st.stat, ...st.statBtn }} onClick={() => router.push('/book')} aria-label={`השלמתי ${puzzles} פאזלים. לספר הפאזלים`}>
              <b style={st.statBig}>
                {puzzles}
                <span style={st.statOf}>/{PUZZLE_COUNT}</span>
              </b>
              <span style={{ ...st.statLabel, color: '#B4561B', fontWeight: 700 }}>פאזלים ‹</span>
            </button>
          </div>
          {editBirds ? null : (
            <button type="button" style={st.suggest} onClick={() => router.push('/suggest')}>
              + להציע מקום חדש
            </button>
          )}
        </div>

        {/* לחיצה על אזור במפה: חלון קטן עם השם, כמה מקומות ביקרת מתוך כמה, ורשימת כל המקומות */}
        {shownRegion
          ? (() => {
              const r = regionStats.find((x) => x.name === shownRegion) || { seen: 0, total: 0, pct: 0 };
              return (
                <div className="l-region" style={st.regionCard} role="dialog" aria-label={shownRegion}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <b style={{ flex: 1, fontSize: 17 }}>{shownRegion}</b>
                    <b style={st.regionPct}>
                      <bdi dir="ltr">{r.pct}%</bdi>
                    </b>
                    <button
                      type="button"
                      style={st.sheetX}
                      aria-label="סגירה"
                      onClick={() => {
                        setShownRegion(null);
                        mapRef.current?.showRegion(null, []);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  <div style={st.regionBar} aria-hidden="true">
                    <span style={{ ...st.regionFill, width: `${r.pct}%` }} />
                  </div>
                  <span style={st.itemMeta}>
                    {r.seen ? `ביקרתם ב-${r.seen} מתוך ${r.total} מקומות באזור` : `עוד לא ביקרתם כאן · ${r.total} מקומות באזור`}
                  </span>
                  {r.seen ? (
                    <button type="button" style={st.regionListBtn} onClick={() => setRegionList(true)}>
                      צפייה במקומות שביקרתי ({r.seen})
                    </button>
                  ) : null}
                </div>
              );
            })()
          : null}

        {editBirds ? (
          <div className="l-lists" style={{ ...st.listsBtn, ...st.listsFloat, cursor: 'default', borderColor: '#E8782A' }}>
            <span style={{ flex: 1, fontWeight: 600, lineHeight: 1.35 }}>לחצו על ציפור במפה ובחרו לה דמות</span>
            <button type="button" style={st.editDone} onClick={() => setEditBirds(false)}>
              סיום
            </button>
          </div>
        ) : null}
        {!editBirds && visited.length && !shownRegion ? (
          <button type="button" className="l-editBirds" style={st.editBtn} onClick={() => setEditBirds(true)}>
            <img src={visited.find((p) => p.bird)?.bird || '/phoenix-pin-2.png'} alt="" style={{ width: 28, height: 30, objectFit: 'contain' }} />
            עריכת הדמויות
          </button>
        ) : null}
        {editBirds ? null : <button type="button" data-tip="lists" className="l-lists" style={{ ...st.listsBtn, ...st.listsFloat }} onClick={() => setLists(true)}>
          <Icon name="pin" size={18} /> המקומות שלי ({visited.length}) · ההרפתקאות ({done.length})
        </button>}
      </main>

      {lists ? (
        <div style={st.sheetBack} role="dialog" aria-modal="true" aria-label="המקומות וההרפתקאות שלי" onClick={() => setLists(false)}>
          <div style={st.sheet} onClick={(e) => e.stopPropagation()}>
            <div className="thv-grip" aria-hidden="true" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <b style={{ flex: 1, fontSize: 17 }}>המקומות וההרפתקאות שלי</b>
              <button type="button" style={st.sheetX} onClick={() => setLists(false)} aria-label="סגירה">
                ✕
              </button>
            </div>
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
                    setLists(false);
                    mapRef.current?.focus(p.id);
                    setOpen(p.id);
                  }}
                >
                  <span style={st.check} aria-hidden="true">✓</span>
                  <img src={p.bird || '/phoenix-pin-2.png'} alt="" style={st.itemBird} />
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
                <span style={{ ...st.advIcon, background: a.status === 'completed' ? '#2F8F3E' : '#B9C3CF' }} aria-hidden="true">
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
          </div>
        </div>
      ) : null}

      {regionList && shownRegion ? (
        <div style={st.sheetBack} role="dialog" aria-modal="true" aria-label={`המקומות שביקרתי ב${shownRegion}`} onClick={() => setRegionList(false)}>
          <div style={st.sheet} onClick={(e) => e.stopPropagation()}>
            <div className="thv-grip" aria-hidden="true" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <b style={{ flex: 1, fontSize: 17 }}>המקומות שביקרתי {inRegion(shownRegion)}</b>
              <button type="button" style={st.sheetX} onClick={() => setRegionList(false)} aria-label="סגירה">
                ✕
              </button>
            </div>
            <ul style={st.list}>
              {/* רק המקומות שביקרתי בהם באזור – האחרון קודם */}
              {visited
                .filter((v) => v.region === shownRegion)
                .map((v) => ({ ...(allPlaces.find((p) => p.id === v.id) || {}), ...v, image: allPlaces.find((p) => p.id === v.id)?.image, v }))
                .map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      style={st.item}
                      onClick={() => {
                        setRegionList(false);
                        setOpen(p.id);
                      }}
                    >
                      <span style={{ ...st.check, ...(p.v ? null : { background: '#E6DED2', color: '#6B6157' }) }} aria-hidden="true">
                        {p.v ? '✓' : ''}
                      </span>
                      <span style={{ ...st.regionThumb, ...(p.image ? { backgroundImage: `url(${thumb(p.image, 384)})` } : null) }} aria-hidden="true" />
                      <span style={st.itemText}>
                        <b style={st.itemName}>{p.name}</b>
                        <span style={st.itemMeta}>
                          {p.type}
                          {p.v ? ` · ביקרתם ${formatDate(lastVisit(p.v))}` : ' · עוד לא ביקרתם'}
                        </span>
                      </span>
                      <span style={st.chev} aria-hidden="true">
                        ‹
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      ) : null}

      {open && (
        <PlaceSheet
          id={open}
          visit={visited.find((p) => p.id === open)}
          rating={ratings.places?.[open]}
          onClose={() => setOpen(null)}
        />
      )}

      {picking ? (
        <BirdPicker
          places={visited.filter((p) => picking.includes(p.id))}
          won={wonBirds(puzzles)}
          onSet={(id, pin) => {
            setVisitPin(id, pin);
            refreshBirds();
          }}
          onClose={() => setPicking(null)}
        />
      ) : null}

      {tips ? <SpotTips id="map" steps={TIPS} onClose={closeTips} /> : null}

      <TabBar active="map" />
    </div>
  );
}

// אותם צבעים כמו מסך הבית
const BLUE = '#E8782A';
const INK = '#1F2A33';
const MUTED = '#6B6157';
const LINE = '#E6DED2';

const st = {
  regionCard: { position: 'absolute', left: 12, right: 12, bottom: 'calc(150px + env(safe-area-inset-bottom, 0px))', zIndex: 650, maxWidth: 496, margin: '0 auto', background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: '12px 14px', display: 'grid', gap: 8, boxShadow: '0 8px 22px rgba(31,42,51,.18)', direction: 'rtl' },
  regionPct: { color: '#2F8F3E', fontSize: 20, fontVariantNumeric: 'tabular-nums' },
  regionBar: { height: 10, borderRadius: 99, background: '#E6DED2', overflow: 'hidden', display: 'flex' },
  regionFill: { display: 'block', height: '100%', background: 'linear-gradient(90deg,#7CCB48,#2F8F3E)', borderRadius: 99 },
  regionListBtn: { border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 15, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' },
  regionThumb: { width: 44, height: 44, borderRadius: 12, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat' },
  head: { display: 'flex', alignItems: 'center', gap: 10, pointerEvents: 'auto' },
  full: { position: 'relative', height: '100dvh', overflow: 'hidden' },
  topOverlay: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 600, padding: 'calc(10px + env(safe-area-inset-top, 0px)) 12px 0', display: 'grid', gap: 8, pointerEvents: 'none', maxWidth: 520, margin: '0 auto' },
  editBtn: { position: 'absolute', left: 12, bottom: 'calc(160px + env(safe-area-inset-bottom, 0px))', zIndex: 600, display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 48, padding: '6px 16px 6px 12px', borderRadius: 999, border: '1.5px solid #E6DED2', background: '#FFF4EA', color: '#B4561B', fontWeight: 800, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer', boxShadow: '0 4px 12px rgba(31,42,51,.16)' },
  editDone: { border: 0, borderRadius: 12, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 15, padding: '9px 20px', cursor: 'pointer', fontFamily: 'inherit' },
  listsFloat: { position: 'absolute', left: 12, right: 12, bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))', width: 'auto', zIndex: 600, maxWidth: 496, margin: '0 auto', boxShadow: '0 4px 14px rgba(31,42,51,.16)' },
  listsBtn: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', border: '1.5px solid #E6DED2', background: '#fff', borderRadius: 14, padding: '12px 14px', fontSize: 15, fontWeight: 700, color: '#1F2A33', cursor: 'pointer', fontFamily: 'inherit' },
  sheetBack: { position: 'fixed', inset: 0, zIndex: 2800, background: 'rgba(31,42,51,.4)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '82dvh', overflowY: 'auto', background: '#FBF8F3', borderRadius: '22px 22px 0 0', padding: '16px 16px calc(20px + env(safe-area-inset-bottom, 0px))', display: 'grid', gap: 10, boxSizing: 'border-box', direction: 'rtl' },
  sheetX: { flex: '0 0 auto', width: 44, height: 44, border: '1.5px solid #E6DED2', borderRadius: '50%', background: '#fff', color: '#1F2A33', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: 0 },
  puzzleCard: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 16, padding: '12px 14px' },
  puzzleIcon: { width: 42, height: 42, borderRadius: 12, background: '#FFF4EA', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  app: { minHeight: '100dvh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", "Assistant", system-ui, -apple-system, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: '22px 18px 120px', boxSizing: 'border-box', display: 'grid', gap: 14 },
  hi: { margin: 0, color: MUTED, fontSize: 15 },
  others: { display: 'inline-block', padding: '7px 12px', borderRadius: 999, background: 'rgba(255,255,255,.92)', color: '#B4561B', fontWeight: 700, fontSize: 13, textDecoration: 'none', boxShadow: '0 2px 8px rgba(31,42,51,.12)' },
  suggest: { pointerEvents: 'auto', justifySelf: 'start', alignSelf: 'flex-start', minHeight: 44, border: '1.5px solid #E6DED2', background: 'rgba(255,255,255,.95)', color: '#B4561B', borderRadius: 999, padding: '0 16px', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 2px 8px rgba(31,42,51,.12)' },
  helpBtn: { width: 36, height: 36, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 800, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit', padding: 0, flex: '0 0 auto' },
  title: { margin: 0, flex: 1, fontSize: 24, fontWeight: 800, lineHeight: 1.15, textShadow: '0 1px 0 rgba(255,255,255,.8)' },
  stats: { display: 'flex', gap: 6, pointerEvents: 'auto' },
  stat: { flex: 1, background: 'rgba(255,255,255,.92)', borderRadius: 12, padding: '5px 4px', display: 'grid', justifyItems: 'center', gap: 0, boxShadow: '0 2px 8px rgba(31,42,51,.12)' },
  statBtn: { border: '2px solid #E8782A', padding: '3px 4px', font: 'inherit', color: 'inherit', cursor: 'pointer' },
  statBig: { fontSize: 17, fontWeight: 800, fontVariantNumeric: 'tabular-nums' },
  statOf: { fontSize: 15, color: MUTED, fontWeight: 700 },
  statLabel: { fontSize: 13, color: MUTED },
  bar: { height: 10, borderRadius: 5, background: LINE, overflow: 'hidden' },
  barFill: { display: 'block', height: '100%', borderRadius: 5, background: 'linear-gradient(90deg, #E8782A, #f6b93b)', marginInlineStart: 0 },
  regions: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 },
  region: { width: '100%', textAlign: 'start', cursor: 'pointer', font: 'inherit', color: 'inherit', display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 14px' },
  regionOn: { borderColor: '#E8782A', boxShadow: '0 0 0 3px #FFE2C2' },
  regionLocked: { background: '#F3EDE4', color: '#6B6157' },
  regionIcon: { width: 40, height: 40, borderRadius: 12, background: '#E6F6EE', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: '0 0 auto' },
  rBar: { height: 10, borderRadius: 5, background: '#E6DED2', overflow: 'hidden' },
  rFill: { display: 'block', height: '100%', borderRadius: 5, background: 'linear-gradient(90deg, #5BBF4A, #9AD84A)' },
  listTitle: { margin: '8px 0 0', fontSize: 17, fontWeight: 800, color: INK },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 },
  item: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 12px', cursor: 'pointer', font: 'inherit', color: 'inherit' },
  itemOn: { borderColor: BLUE },
  itemBird: { width: 40, height: 40, objectFit: 'contain', flex: '0 0 auto' },
  check: { width: 24, height: 24, borderRadius: '50%', background: '#2F8F3E', color: '#fff', fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  chev: { marginInlineStart: 'auto', color: '#6B6157', fontSize: 20 },
  advItem: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 12px' },
  advIcon: { width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flex: '0 0 auto' },
  itemText: { display: 'grid', gap: 2, minWidth: 0 },
  itemName: { fontSize: 17, fontWeight: 800 },
  itemMeta: { fontSize: 13, color: MUTED },
  empty: { background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 22, padding: '28px 20px', display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center' },
  emptyBird: { width: 110, height: 110, objectFit: 'contain', filter: 'grayscale(1)', opacity: 0.4 },
  emptyTitle: { margin: 0, fontSize: 20, fontWeight: 800 },
  emptyText: { margin: 0, color: MUTED, lineHeight: 1.5 },
  go: { marginTop: 8, width: '100%', padding: 16, fontSize: 17, fontWeight: 800, color: '#3B1C05', background: '#E8782A', border: 0, boxShadow: 'none', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit' },
};
