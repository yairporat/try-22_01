'use client';

// עד 3 אפשרויות להרפתקה (אחרי "בחר את ההרפתקה שלך"): הכי טובות לפי הדירוג – וואו, שווה את המאמץ, נסתרות.
// לכל אחת: זמנים, כמה תחנות, מה מחכה, ומפה עם סימן שאלה. התחנות עצמן לא נחשפות עד שבוחרים.
import OneAdventure from '../../components/OneAdventure';
import FlyingLoader from '../../components/FlyingLoader';
import Icon from '../../components/Icon';
import { WeatherCard } from '../../components/WeatherBox';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '../../lib/slideRouter';
import { TeaserMap } from '../../components/AdventureTeaser';
import { resolveOrigin } from '../../lib/origin';
import { loadVisited } from '../../lib/visited';
import MessageBox, { MSG_TEXT } from '../../components/MessageBox';
import { T, useSite } from '../../components/Site';
import Suggestion from '../../components/Suggestion';
import NoFreshModal from '../../components/NoFreshModal';
import { formatMinutes } from '../../lib/travel';
import { dropCurrentNav, navBack } from '../../lib/nav';

const INDICES = [
  { key: 'wow', label: 'מדד הוואו' },
  { key: 'worth', label: 'שווה את המאמץ' },
  { key: 'secret', label: 'מדד הנסתרות' },
];

export default function ChoosePage() {
  return (
    <Suspense fallback={null}>
      <OneAdventure redirect>
        <Choose />
      </OneAdventure>
    </Suspense>
  );
}

function Choose() {
  const { t } = useSite();
  const router = useRouter();
  const params = useSearchParams();
  const query = params.toString();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showNear, setShowNear] = useState(false); // אין בדיוק מה שביקשו, ובחרו לראות את הקרובות

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    setShowNear(false);
    resolveOrigin()
      .then((origin) => {
        const q = new URLSearchParams(query);
        q.set('options', '1');
        q.delete('t');
        if (q.get('newOnly') === '1') {
          const seen = Object.keys(loadVisited());
          if (seen.length) q.set('exclude', seen.join(','));
        }
        if (origin) {
          q.set('olat', origin.lat.toFixed(5));
          q.set('olng', origin.lng.toFixed(5));
          q.set('olabel', origin.label);
        }
        return fetch(`/api/find-adventure?${q.toString()}`).then((r) => r.json());
      })
      .then((d) => {
        if (!alive) return;
        if (d.error) return setError(d.error);
        if (d.noFresh) return setData({ options: [], noFresh: true, region: d.region, unvisited: d.unvisited || 0, suggestion: d.suggestion });
        // אין אפשרויות שנכנסות בזמן – ממשיכים כמו קודם (שם מוצעות חלופות)
        if (!d.noFresh && !d.options?.length) return router.replace(`/adventure?${query}`);
        setData(d);
      })
      .catch(() => alive && setError('לא הצלחנו לטעון אפשרויות. בדקו את החיבור ונסו שוב.'));
    return () => {
      alive = false;
    };
  }, [query, router]);

  function pick(o) {
    const q = new URLSearchParams(query);
    q.set('pick', o.ids.join(','));
    q.set('title', o.title);
    if (o.style) q.set('style', o.style);
    if (o.duration) q.set('duration', o.duration); // המלצה במשך אחר
    if (o.date) q.set('date', o.date); // המלצה ליום אחר
    if (o.depart) q.set('depart', o.depart); // או לשעה אחרת
    if (o.roundTrip) for (const k of ['elat', 'elng', 'elabel']) q.delete(k);
    if (o.region) q.set('region', o.region); // אפשרות מאזור קרוב – זה האזור שלה
    q.set('t', Date.now().toString(36));
    dropCurrentNav(); // "חזרה" מההרפתקה – למסך הבחירה הראשי, לא לכאן
    router.replace(`/adventure?${q.toString()}`);
  }

  // חזרה למסך הבחירה, עם אותן בחירות
  function chooseOther() {
    const q = new URLSearchParams({ mode: 'custom' });
    if (params.get('newOnly') !== '1') q.set('newOnly', '0');
    for (const k of ['region', 'duration', 'style', 'depart', 'types']) if (params.get(k)) q.set(k, params.get(k));
    dropCurrentNav();
    router.replace(`/new?${q.toString()}`);
  }

  // יש הודעה: מציגים רק אותה, וההרפתקאות מופיעות רק אם בוחרים לראות אותן
  if (data?.noFresh) return <NoFreshModal region={data.region} unvisited={data.unvisited} suggestion={data.suggestion} query={query} />;
  if (data?.notice && !showNear) {
    const one = data.options.length === 1;
    const top = data.options[0];
    return (
      <MessageBox
        full
        title={<T k="nofit.title" as="span" />}
        label="לא נמצאה הרפתקה מתאימה"
        actions={[
          { label: one ? 'להראות לי אותה' : 'להראות לי אותן', onClick: () => setShowNear(true) },
          { label: t('nofit.other'), onClick: chooseOther, soft: true },
        ]}
      >
        <p style={MSG_TEXT}>{data.notice}</p>
        <p style={MSG_TEXT}>{one ? 'מצאנו הרפתקה אחת שקרובה למה שביקשתם:' : `מצאנו ${data.options.length} הרפתקאות שקרובות למה שביקשתם. הנה הכי קרובה:`}</p>
        <Suggestion title={top.title} change={top.diffs?.length ? `מה שונה: ${top.diffs.join(' · ')}` : ''} meta={[top.region, top.duration, top.style].filter(Boolean).join(' · ')} stops={top.stopCount} totalMinutes={top.totalMinutes} />
      </MessageBox>
    );
  }

  return (
    <main dir="rtl" style={st.page} className="thv-page">
      <button type="button" style={st.back} onClick={() => navBack(router)} aria-label="חזרה אחורה">→ חזרה</button>
      <h1 style={st.h1}>
        {!data ? 'מחפשים הרפתקאות...' : data.notice ? (data.options.length === 1 ? 'ההרפתקה הכי קרובה למה שביקשתם' : `${data.options.length} ההרפתקאות הכי קרובות למה שביקשתם`) : data.options.length === 1 ? 'נמצאה הרפתקה אחת מתאימה' : `נמצאו ${data.options.length} הרפתקאות מתאימות`}
      </h1>
      <p style={st.sub}>{data?.options.length === 1 ? 'זו ההרפתקה שמצאנו.' : 'בחרו את מה שהכי מתאים.'} המקומות עצמם נחשפים רק אחרי שבוחרים</p>

      {error ? <p style={st.status}>{error}</p> : null}
      {!data && !error ? <FlyingLoader text="מחפשים את ההרפתקאות הכי טובות..." /> : null}

      {data?.options.map((o, i) => (
        <article key={o.ids.join(',')} style={st.card} aria-label={`אפשרות ${i + 1}: ${o.title}`}>
          <div style={st.cardHead}>
            <span style={st.num} aria-hidden="true">{i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={st.h2}>{o.title}</h2>
              <small style={st.muted}>
                {o.region} · {o.style}
              </small>
            </div>
          </div>

          {o.diffs?.length ? <p style={st.diff}>שונה ממה שביקשתם: {o.diffs.join(' · ')}</p> : null}
          <TeaserMap stops={o.spots} origin={data.origin} height={170} />

          <div style={st.facts}>
            <Fact icon="clock" label="סך הכל" value={formatMinutes(o.totalMinutes)} />
            {o.driveMinutes ? <Fact icon="car" label="נסיעה לשם" value={formatMinutes(o.driveMinutes)} /> : null}
            <Fact icon="pin" label="תחנות" value={o.stopCount} />
          </div>
          {o.weather ? <WeatherCard weather={o.weather} secret /> : null}
          {o.types.length ? (
            <p style={{ margin: 0, fontSize: 14 }}>
              <b>מה מחכה לכם:</b> {o.types.join(' · ')}
            </p>
          ) : null}

          <div style={st.scores}>
            {INDICES.map(({ key, label }) => (
              <div key={key} style={st.scoreRow}>
                <span style={{ flex: 1, fontSize: 14 }}>
                  {label}
                </span>
                <Dots value={o.scores?.[key]} label={label} />
              </div>
            ))}
          </div>

          <button type="button" style={st.pick} onClick={() => pick(o)}>
            בוחרים בזו
          </button>
        </article>
      ))}

    </main>
  );
}

function Fact({ icon, label, value }) {
  return (
    <div style={st.fact}>
      <Icon name={icon} size={20} style={{ color: '#B4561B' }} />
      <small style={st.muted}>{label}</small>
      <b>{value}</b>
    </div>
  );
}

// 1–5 נקודות (חצי נקודה – חצי מלאה). בלי דירוג – "עוד לא דורג"
function Dots({ value, label }) {
  if (typeof value !== 'number') return <small style={st.muted}>עוד לא דורג</small>;
  return (
    <span role="img" aria-label={`${label}: ${value} מתוך 5`} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - (n - 1)));
        return (
          <span key={n} style={{ ...st.dot, background: `linear-gradient(to left, #FFB21E ${fill * 100}%, #E6EAF0 ${fill * 100}%)` }} />
        );
      })}
      <b style={{ fontSize: 13, marginInlineStart: 4 }}>{value}</b>
    </span>
  );
}

const st = {
  page: { maxWidth: 560, margin: '0 auto', padding: '16px 16px 40px', display: 'grid', gap: 16, fontFamily: 'Rubik, sans-serif', color: '#1F2A33' },
  back: { justifySelf: 'start', border: 0, background: '#fff', borderRadius: 999, padding: '9px 14px', fontSize: 15, fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(20,33,61,.10)', fontFamily: 'inherit', color: 'inherit' },
  h1: { margin: 0, fontSize: 26, fontWeight: 800 },
  sub: { margin: '-8px 0 0', color: '#5B6475' },
  diff: { margin: 0, fontSize: 13, color: '#9A5B00', background: '#FFF4E5', borderRadius: 10, padding: '6px 10px' },
  status: { textAlign: 'center', color: '#6B6157', fontSize: 15, lineHeight: 1.5, padding: '40px 0' },
  card: { background: '#fff', borderRadius: 24, padding: 14, display: 'grid', gap: 12, boxShadow: '0 8px 24px rgba(20,33,61,.10)' },
  cardHead: { display: 'flex', alignItems: 'center', gap: 10 },
  num: { width: 36, height: 36, borderRadius: '50%', background: '#F26B1D', color: '#3B1C05', fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  h2: { margin: 0, fontSize: 19, fontWeight: 800 },
  muted: { color: '#5B6475', fontSize: 13 },
  facts: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 8 },
  fact: { background: '#F4F6FA', borderRadius: 14, padding: '8px 6px', display: 'grid', justifyItems: 'center', gap: 2, textAlign: 'center' },
  scores: { background: '#FFF8E8', borderRadius: 16, padding: '10px 12px', display: 'grid', gap: 8 },
  scoreRow: { display: 'flex', alignItems: 'center', gap: 8 },
  dot: { width: 14, height: 14, borderRadius: '50%', display: 'inline-block' },
  pick: { border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '14px 0', cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'none' },
};
