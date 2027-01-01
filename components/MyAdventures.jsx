'use client';

// "ההרפתקאות שלי" בפרופיל: רשימה אחת לכל מה ששמור, עם לב למועדפות.
// MyAdventures – הריבועים בפרופיל (עד 6). MyAdventuresList – הרשימה המלאה, עם סינון למועדפות

import { useEffect, useRef, useState } from 'react';
import { toggleFavorite } from '../lib/favorites';
import { loadSaved, myAdventures, removeMine, restoreMine, saveAdventure, snapshotMine } from '../lib/savedAdventures';
import { useRouter } from '../lib/slideRouter';
import Icon from './Icon';

const COLORS = ['#F0913C', '#5FB36A', '#4C93C9'];
const SHOW = 6;

function useMine() {
  const [list, setList] = useState([]);
  const [undo, setUndo] = useState(null);
  const timer = useRef(null);
  const reload = () => setList(myAdventures());
  useEffect(() => {
    reload();
    window.addEventListener('thv-mine', reload);
    return () => {
      window.removeEventListener('thv-mine', reload);
      clearTimeout(timer.current);
    };
  }, []);
  const changed = () => window.dispatchEvent(new Event('thv-mine'));
  const heart = (a) => {
    // מורידים את הלב – ההרפתקה נשארת ברשימה. להסרה יש ✕
    if (a.fav && !loadSaved().some((x) => x.key === a.key)) {
      const { fav, ...item } = a;
      saveAdventure({ ...item, kept: true });
    }
    toggleFavorite({ key: a.key, title: a.title, href: a.href, region: a.region, stops: a.stops });
    changed();
  };
  const remove = (a) => {
    setUndo({ title: a.title, before: snapshotMine() });
    removeMine(a.key);
    changed();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setUndo(null), 7000);
  };
  const back = () => {
    restoreMine(undo.before);
    setUndo(null);
    changed();
  };
  const note = undo ? (
    <div style={s.undo} role="status">
      <span style={{ flex: 1, minWidth: 0 }}>&quot;{undo.title}&quot; הוסרה</span>
      <button type="button" style={s.undoBtn} onClick={back}>
        ביטול
      </button>
    </div>
  ) : null;
  return { list, heart, remove, note };
}

const meta = (a) => [a.region, a.stops ? `${a.stops} תחנות` : ''].filter(Boolean).join(' · ');

function Heart({ a, onClick, style }) {
  return (
    <button type="button" style={{ ...s.icon, color: a.fav ? '#D3343F' : '#3B1C05', ...style }} aria-pressed={a.fav} aria-label={`${a.title}: סימון כמועדפת`} onClick={onClick}>
      <span aria-hidden="true" style={s.dot}>{a.fav ? '♥' : '♡'}</span>
    </button>
  );
}

export default function MyAdventures({ onAll }) {
  const router = useRouter();
  const { list, heart, remove, note } = useMine();
  return (
    <section style={{ display: 'grid', gap: 8 }}>
      <div style={s.head}>
        <h2 style={s.h2}>ההרפתקאות שלי</h2>
        {list.length ? (
          <button type="button" className="thv-hit" style={s.all} onClick={onAll}>
            לכולן ({list.length}) ›
          </button>
        ) : null}
      </div>
      {list.length ? (
        <div style={s.grid}>
          {list.slice(0, SHOW).map((a, i) => (
            <div key={a.key} style={s.tile}>
              <button type="button" style={s.open} onClick={() => router.push(a.href)}>
                <span style={{ ...s.top, background: COLORS[i % COLORS.length] }} aria-hidden="true">
                  <Icon name="route" size={22} />
                </span>
                <b style={s.title}>{a.title}</b>
                <small style={s.meta}>{a.stops ? `${a.stops} תחנות` : a.region || ''}</small>
              </button>
              <Heart a={a} style={{ position: 'absolute', top: 0, right: 0 }} onClick={() => heart(a)} />
              <button type="button" style={{ ...s.icon, position: 'absolute', top: 0, left: 0 }} aria-label={`הסרת ${a.title} מההרפתקאות שלי`} onClick={() => remove(a)}>
                <span aria-hidden="true" style={{ ...s.dot, fontSize: 13 }}>✕</span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <button type="button" style={s.empty} onClick={() => router.push('/new')}>
          <b style={{ fontSize: 15 }}>עוד אין כאן הרפתקאות</b>
          <span style={{ color: '#6B6157', fontSize: 15, fontWeight: 400 }}>כל הרפתקה שתקבלו תישמר כאן, עד שתצאו אליה ותסיימו אותה.</span>
          <span style={{ fontSize: 15, color: '#B4561B' }}>+ למצוא הרפתקה</span>
        </button>
      )}
      {note}
    </section>
  );
}

export function MyAdventuresList({ favOnly = false }) {
  const router = useRouter();
  const { list, heart, remove, note } = useMine();
  const [only, setOnly] = useState(favOnly);
  const favs = list.filter((a) => a.fav);
  const shown = only ? favs : list;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={s.tabs} role="group" aria-label="סינון">
        {[
          [false, `הכול (${list.length})`],
          [true, `♥ מועדפות (${favs.length})`],
        ].map(([v, label]) => (
          <button key={label} type="button" aria-pressed={only === v} style={{ ...s.tab, ...(only === v ? s.tabOn : null) }} onClick={() => setOnly(v)}>
            {label}
          </button>
        ))}
      </div>
      {note}
      {shown.length ? (
        <ul style={s.list} aria-label={only ? 'מועדפות' : 'ההרפתקאות שלי'}>
          {shown.map((a) => (
            <li key={a.key} style={s.row}>
              <button type="button" style={s.rowOpen} onClick={() => router.push(a.href)}>
                <b style={{ fontSize: 17 }}>{a.title}</b>
                <span style={{ fontSize: 13, color: '#6B6157' }}>{meta(a)}</span>
              </button>
              <Heart a={a} onClick={() => heart(a)} />
              <button type="button" style={s.icon} aria-label={`הסרת ${a.title} מההרפתקאות שלי`} onClick={() => remove(a)}>
                <span aria-hidden="true" style={{ ...s.dot, fontSize: 13 }}>✕</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p style={s.none}>{only ? 'עוד לא סימנתם מועדפות. לוחצים על ♡ ליד הרפתקה, והיא תופיע כאן.' : 'עוד אין כאן הרפתקאות.'}</p>
      )}
    </div>
  );
}

const s = {
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  h2: { margin: 0, fontSize: 17, fontWeight: 800 },
  all: { background: 'none', border: 0, color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit', padding: 0 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 },
  tile: { position: 'relative', background: '#fff', borderRadius: 18, border: '1.5px solid #E6DED2', overflow: 'hidden' },
  open: { display: 'grid', width: '100%', height: '100%', alignContent: 'start', padding: 0, border: 0, background: 'none', textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33' },
  top: { height: 58, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', color: '#fff', paddingBottom: 6, boxSizing: 'border-box' },
  title: { margin: '6px 8px 0', fontSize: 13, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 34 },
  meta: { margin: '0 8px 8px', fontSize: 13, color: '#6B6157' },
  icon: { width: 44, height: 44, flex: '0 0 auto', border: 0, background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', color: '#3B1C05', display: 'grid', placeItems: 'center' },
  dot: { width: 28, height: 28, borderRadius: '50%', background: 'rgba(255,255,255,.92)', display: 'grid', placeItems: 'center', fontSize: 17, fontWeight: 800, lineHeight: 1 },
  empty: { display: 'grid', gap: 6, justifyItems: 'center', textAlign: 'center', borderRadius: 18, border: '1.5px dashed #D9C8B4', background: 'transparent', padding: '18px 16px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 800, color: '#1F2A33', lineHeight: 1.45 },
  undo: { display: 'flex', alignItems: 'center', gap: 10, background: '#1F2A33', color: '#fff', borderRadius: 14, padding: '4px 14px', fontSize: 15, fontWeight: 600 },
  undoBtn: { minHeight: 44, minWidth: 44, border: 0, background: 'none', color: '#FFC58F', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  tabs: { display: 'flex', gap: 8 },
  tab: { flex: 1, minHeight: 44, borderRadius: 14, border: '1.5px solid #E6DED2', background: '#fff', color: '#1F2A33', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  tabOn: { borderColor: '#E8782A', background: '#FFF0DF', color: '#9A4A18' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  row: { display: 'flex', alignItems: 'center', background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: '4px 4px 4px 2px' },
  rowOpen: { flex: 1, minWidth: 0, display: 'grid', gap: 2, textAlign: 'right', background: 'none', border: 0, padding: '10px 12px', cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33' },
  none: { margin: 0, color: '#6B6157', background: '#fff', borderRadius: 18, padding: 18, lineHeight: 1.5, textAlign: 'center' },
};
