'use client';

// בניית הרפתקה ממקומות שכבר ביקרתי בהם: בוחרים עד 6 מקומות, מסדרים, נותנים שם – ושומרים או יוצאים.
import { useEffect, useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { formatDate, lastVisit, loadVisited, visitedList } from '../../lib/visited';
import { loadProfile } from '../../lib/profile';
import { loadSaved, saveAdventure } from '../../lib/savedAdventures';
import { airKm, hasCoords } from '../../lib/travel';
import { navBack } from '../../lib/nav';
import { thumb } from '../../lib/img';
import { useRouter } from '../../lib/slideRouter';

const MAX = 6;

// הסדר הקצר ביותר בין המקומות (עד 6 – בודקים את כל האפשרויות)
function shortest(list) {
  if (list.length < 3 || !list.every(hasCoords)) return list;
  let best = { km: Infinity, order: list };
  const walk = (order, left, km) => {
    if (km >= best.km) return;
    if (!left.length) best = { km, order };
    left.forEach((p, i) => walk([...order, p], left.filter((_, j) => j !== i), km + (order.length ? airKm(order[order.length - 1], p) : 0)));
  };
  walk([], list, 0);
  return best.order;
}

export default function BuildPage() {
  const router = useRouter();
  const [places, setPlaces] = useState(null);
  const [picked, setPicked] = useState([]); // מזהים, לפי הסדר
  const [title, setTitle] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loadProfile()) return router.replace('/welcome');
    const mine = visitedList(loadVisited());
    // רק מקומות שעדיין קיימים באפליקציה
    fetch('/api/places?all=1')
      .then((r) => r.json())
      .then((all) => {
        if (!Array.isArray(all) || (!all.length && mine.length)) throw new Error('empty');
        const known = new Map(all.map((p) => [p.id, p]));
        setPlaces(mine.filter((p) => known.has(p.id)).map((p) => ({ ...p, name: known.get(p.id).name, image: p.photos?.[0] || known.get(p.id).image || '' })));
      })
      .catch(() => setError('לא הצלחנו לטעון את המקומות. בדקו את החיבור ונסו שוב.'));
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = useMemo(() => picked.map((id) => places?.find((p) => p.id === id)).filter(Boolean), [picked, places]);
  const far = chosen.length > 1 && chosen.every(hasCoords) ? Math.max(...chosen.slice(1).map((p, i) => airKm(chosen[i], p))) : 0;
  const change = (next) => {
    setSaved(false);
    setPicked(next);
  };
  const move = (i, d) => {
    const next = [...picked];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    change(next);
  };
  const name = title.trim() || 'ההרפתקה שלי';
  const href = () => {
    const q = new URLSearchParams({ pick: picked.join(','), title: name });
    if (chosen[0]?.region) q.set('region', chosen[0].region);
    return `/adventure?${q}`;
  };
  const open = () => router.push(href());
  const keep = () => {
    const key = `stops:${picked.join(',')}`;
    const list = loadSaved();
    // כבר יש 3 שמורות: מסך ההרפתקה שואל איזו להחליף
    if (list.length >= 3 && !list.some((a) => a.key === key)) return open();
    saveAdventure({ key, title: name, href: href(), region: chosen[0]?.region || '', stops: picked.length });
    setSaved(true);
    return undefined;
  };

  return (
    <main dir="rtl" className="thv-page" style={st.page}>
      <header style={st.head}>
        <button type="button" style={st.back} onClick={() => navBack(router)} aria-label="חזרה">›</button>
        <h1 style={st.h1}>בונים הרפתקה</h1>
      </header>
      <p style={st.lead}>בחרו עד {MAX} מקומות שכבר הייתם בהם. אפשר לחזור אליהם, או לקחת לשם חברים.</p>

      {error ? <p role="alert" style={st.err}>{error}</p> : null}
      {!places && !error ? <p style={st.lead}>טוען...</p> : null}
      {places && !places.length ? (
        <section style={st.empty}>
          <img src="/phoenix-pin-2.png" alt="" style={{ width: 84, height: 84, objectFit: 'contain' }} />
          <b style={{ fontSize: 18 }}>עוד אין מקומות לבנות מהם</b>
          <span style={st.lead}>כל תחנה שתגיעו אליה בהרפתקה תופיע כאן.</span>
          <button type="button" style={st.primary} onClick={() => router.push('/new')}>יוצאים להרפתקה</button>
        </section>
      ) : null}

      {chosen.length ? (
        <section style={st.box} aria-label="ההרפתקה שלי">
          <label style={st.label}>
            שם ההרפתקה
            <input value={title} onChange={(e) => { setTitle(e.target.value); setSaved(false); }} maxLength={50} placeholder="ההרפתקה שלי" style={st.input} />
          </label>
          <ol style={st.list}>
            {chosen.map((p, i) => (
              <li key={p.id} style={st.line}>
                <span style={st.num}>{i + 1}</span>
                <b style={st.lineName}>{p.name}</b>
                <button type="button" style={st.arrow} disabled={!i} onClick={() => move(i, -1)} aria-label={`להעלות את ${p.name}`}><span style={{ opacity: i ? 1 : 0.25 }}>↑</span></button>
                <button type="button" style={st.arrow} disabled={i === chosen.length - 1} onClick={() => move(i, 1)} aria-label={`להוריד את ${p.name}`}><span style={{ opacity: i < chosen.length - 1 ? 1 : 0.25 }}>↓</span></button>
                <button type="button" style={st.arrow} onClick={() => change(picked.filter((x) => x !== p.id))} aria-label={`להסיר את ${p.name}`}>✕</button>
              </li>
            ))}
          </ol>
          {chosen.length > 2 ? (
            <button type="button" style={st.soft} onClick={() => change(shortest(chosen).map((p) => p.id))}>
              <Icon name="route" size={18} /> לסדר לפי הדרך הקצרה
            </button>
          ) : null}
          {far > 45 ? <p style={st.warn}>שימו לב: יש כאן שתי תחנות במרחק של כ-{Math.round(far)} ק&quot;מ בקו ישר זו מזו, אז תהיה נסיעה ארוכה ביניהן.</p> : null}
        </section>
      ) : null}

      {places?.length ? (
        <ul style={st.grid} aria-label="המקומות שהייתי בהם">
          {places.map((p) => {
            const n = picked.indexOf(p.id);
            const full = n < 0 && picked.length >= MAX;
            return (
              <li key={p.id}>
                <button type="button" aria-pressed={n >= 0} disabled={full} style={{ ...st.place, ...(n >= 0 ? st.placeOn : null), opacity: full ? 0.45 : 1 }} onClick={() => change(n >= 0 ? picked.filter((x) => x !== p.id) : [...picked, p.id])}>
                  <span style={{ ...st.pic, ...(p.image ? { backgroundImage: `url(${thumb(p.image, 384)})` } : null) }}>
                    {n >= 0 ? <span style={st.badge}>{n + 1}</span> : null}
                  </span>
                  <b style={st.placeName}>{p.name}</b>
                  <small style={st.meta}>{p.region}</small>
                  <small style={st.meta}>{formatDate(lastVisit(p))}</small>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {chosen.length ? (
        <footer style={st.foot}>
          {saved ? <p role="status" style={st.ok}>נשמרה בפרופיל, תחת &quot;ההרפתקאות השמורות&quot;.</p> : null}
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" style={{ ...st.primary, flex: 1.5 }} onClick={open}>לפתוח את ההרפתקה</button>
            {saved ? null : <button type="button" style={{ ...st.soft, flex: 1, minHeight: 54 }} onClick={keep}>שמירה</button>}
          </div>
        </footer>
      ) : null}
    </main>
  );
}

const st = {
  page: { minHeight: '100dvh', maxWidth: 520, margin: '0 auto', boxSizing: 'border-box', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px 0', display: 'flex', flexDirection: 'column', gap: 14, background: '#FBF8F3', color: '#1F2A33', fontFamily: '"Rubik", system-ui, sans-serif' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 44, height: 44, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: 'inherit', flex: '0 0 auto' },
  h1: { margin: 0, fontSize: 24, fontWeight: 900 },
  lead: { margin: 0, color: '#6B6157', fontSize: 15, lineHeight: 1.5 },
  empty: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 22, padding: '22px 18px', display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center' },
  box: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 20, padding: 14, display: 'grid', gap: 12 },
  label: { display: 'grid', gap: 6, fontWeight: 700, fontSize: 14 },
  input: { font: 'inherit', fontSize: 16, fontWeight: 400, padding: '12px 14px', borderRadius: 14, border: '1.5px solid #E6DED2', background: '#FBF8F3', color: 'inherit', width: '100%', boxSizing: 'border-box' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  line: { display: 'flex', alignItems: 'center', gap: 2, minHeight: 46 },
  num: { width: 26, height: 26, borderRadius: '50%', background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', marginInlineEnd: 8 },
  lineName: { flex: 1, minWidth: 0, lineHeight: 1.25 },
  arrow: { width: 40, height: 44, border: 0, background: 'none', color: '#6B6157', fontSize: 18, cursor: 'pointer', fontFamily: 'inherit' },
  soft: { minHeight: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  warn: { margin: 0, background: '#FFF8EC', border: '1px solid #F1D9B5', borderRadius: 14, padding: '10px 12px', fontSize: 14, lineHeight: 1.5 },
  grid: { listStyle: 'none', margin: 0, padding: '0 0 8px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 },
  place: { width: '100%', height: '100%', display: 'grid', alignContent: 'start', gap: 2, padding: 8, borderRadius: 18, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', textAlign: 'start', cursor: 'pointer', fontFamily: 'inherit' },
  placeOn: { borderColor: '#E8782A', background: '#FFF4EA' },
  pic: { position: 'relative', display: 'block', height: 92, borderRadius: 12, background: '#F3EDE4 center/cover no-repeat', marginBottom: 4 },
  badge: { position: 'absolute', top: 6, insetInlineStart: 6, width: 28, height: 28, borderRadius: '50%', background: '#E8782A', border: '2px solid #fff', color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  placeName: { fontSize: 15, lineHeight: 1.25 },
  meta: { color: '#6B6157', fontSize: 13 },
  foot: { position: 'sticky', bottom: 0, marginTop: 'auto', display: 'grid', gap: 8, marginInline: -16, padding: '14px 16px calc(16px + env(safe-area-inset-bottom, 0px))', background: 'linear-gradient(to top, #FBF8F3 80%, rgba(251,248,243,0))' },
  primary: { minHeight: 54, width: '100%', border: 0, borderRadius: 16, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit' },
  ok: { margin: 0, background: '#E6F6EE', color: '#17784F', borderRadius: 14, padding: '10px 12px', fontWeight: 700, textAlign: 'center' },
  err: { margin: 0, color: '#B3261E', fontSize: 15 },
};
