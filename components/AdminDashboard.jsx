'use client';

// לוח הבקרה של המנהל: כל הנתונים בעיגולים ובגרפים
import { useEffect, useState } from 'react';

const INK = '#14213D';
const MUTED = '#5B6677';
const LINE = '#E9E1D6';
const COLORS = ['#E8782A', '#3FAE5A', '#3E8FD0', '#9B6BD3', '#E2B23A', '#D9577A', '#2BB3A6', '#8A9AAE'];

export default function AdminDashboard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = () => {
    setErr('');
    fetch('/api/admin/stats', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'לא הצלחתי לטעון');
        setD(j);
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(load, []);
  if (err) return <p style={{ color: '#C2410C' }}>{err}</p>;
  if (!d) return <p style={{ color: MUTED }}>טוען נתונים...</p>;
  const { users: u, runs: r, reviews: v, places: p } = d;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  return (
    <div style={s.wrap}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 22, flex: 1 }}>סקירה</h2>
        <small style={{ color: MUTED }}>עודכן {new Date(d.at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}</small>
        <button type="button" style={s.refresh} onClick={load}>
          רענון
        </button>
      </div>

      {/* המספרים הגדולים */}
      <div style={s.kpis}>
        <Kpi label="משתמשים" value={u.total} sub={`${u.new7} חדשים השבוע`} color="#3E8FD0" />
        <Kpi label="פעילים השבוע" value={u.active7} sub={`${u.active30} החודש`} color="#3FAE5A" />
        <Kpi label="יצאו להרפתקה" value={r.started} sub={`${r.active} עכשיו בדרך`} color="#E8782A" />
        <Kpi label="דירוג ממוצע" value={v.avg ?? '–'} sub={`${v.rated} דירוגים`} color="#E2B23A" />
      </div>

      {/* עיגולי אחוזים */}
      <Card title="איך הולך">
        <div style={s.rings}>
          <Ring value={pct(r.completed, r.finished)} label="סיימו את כל התחנות" sub={`${r.completed} מתוך ${r.finished}`} color="#3FAE5A" />
          <Ring value={pct(r.worthYes, r.worthAnswers)} label='"הנסיעה הייתה שווה"' sub={`${r.worthYes} מתוך ${r.worthAnswers}`} color="#E8782A" />
          <Ring value={pct(u.withAdventure, u.total)} label="משתמשים שיצאו להרפתקה" sub={`${u.withAdventure} מתוך ${u.total}`} color="#3E8FD0" />
          <Ring value={pct(u.active30, u.total)} label="פעילים בחודש האחרון" sub={`${u.active30} מתוך ${u.total}`} color="#9B6BD3" />
        </div>
      </Card>

      <Card title="הרפתקאות ב-30 הימים האחרונים">
        <Columns data={r.perDay.map((x) => ({ label: x.day.slice(8, 10) + '/' + x.day.slice(5, 7), n: x.n }))} color="#E8782A" />
        <div style={s.facts}>
          <Fact n={r.finished} label="הסתיימו" />
          <Fact n={r.early} label="הסתיימו מוקדם" />
          <Fact n={r.avgMinutes ? `${Math.round(r.avgMinutes / 6) / 10} ש'` : '–'} label="משך ממוצע" />
          <Fact n={r.avgRating ?? '–'} label="דירוג הרפתקה" />
        </div>
      </Card>

      <Card title="הרשמות ב-30 הימים האחרונים">
        <Columns data={u.signups.map((x) => ({ label: x.day.slice(8, 10) + '/' + x.day.slice(5, 7), n: x.n }))} color="#3E8FD0" />
        <div style={s.facts}>
          <Fact n={u.new30} label="חדשים החודש" />
          <Fact n={u.coins.toLocaleString('he-IL')} label="מטבעות אצל כולם" />
          <Fact n={u.blocked} label="חסומים" />
        </div>
      </Card>

      <div style={s.two}>
        <Card title="למה סיימו מוקדם">{r.reasons.length ? <Donut data={r.reasons} /> : <Empty />}</Card>
        <Card title="מתי יוצאים (שעה ביום)">
          <Columns data={r.hours.map((x) => ({ label: String(x.h), n: x.n }))} color="#9B6BD3" small />
        </Card>
      </div>

      <Card title="דירוגי תחנות">
        <div style={s.two}>
          <Bars data={v.dist.slice().reverse().map((x) => ({ label: `${x.n} ציפורים`, n: x.count }))} color="#E2B23A" />
          <div style={s.facts}>
            <Fact n={v.withText} label="עם מילים" />
            <Fact n={v.photos} label="תמונות" />
          </div>
        </div>
        {v.topPlaces.length ? (
          <div style={s.two}>
            <List title="הכי אהובים" items={v.topPlaces.map((x) => [x.name, `${x.avg} · ${x.n}`])} good />
            <List title="הכי פחות" items={v.lowPlaces.map((x) => [x.name, `${x.avg} · ${x.n}`])} />
          </div>
        ) : null}
      </Card>

      <Card title={`המקומות (${p.total})`}>
        <div style={s.two}>
          <div>
            <b style={s.sub}>לפי סוג</b>
            <Donut data={p.types} />
          </div>
          <div>
            <b style={s.sub}>לפי אזור</b>
            <Donut data={p.areas} />
          </div>
        </div>
        <b style={s.sub}>לפי תת-אזור</b>
        <Bars data={p.regions} color="#2BB3A6" />
        <div style={s.facts}>
          <Fact n={p.shown} label="מוצגים" />
          <Fact n={p.hidden} label="מוסתרים" />
          <Fact n={p.noImage} label="בלי תמונה" />
        </div>
        {p.popular.length ? <List title="הכי הרבה ביקורים בהרפתקאות" items={p.popular.map((x) => [x.name, x.n])} good /> : null}
        {p.misplaced?.length ? (
          <div style={{ background: '#FFF4E5', border: '1.5px solid #F2C38B', borderRadius: 12, padding: '10px 12px', display: 'grid', gap: 4 }}>
            <b style={{ color: '#B4470F' }}>⚠ מקומות שהמיקום שלהם לא באזור שלהם ({p.misplaced.length})</b>
            <small style={{ color: MUTED }}>הם לא נכנסים להרפתקאות באזור עד שמתקנים את המיקום או את האזור בלשונית "מקומות".</small>
            <List title="" items={p.misplaced.map((x) => [x.name, `שמור: ${x.region} · לפי המיקום: ${x.at}`])} />
          </div>
        ) : null}
      </Card>

      <Card title="מי המשתמשים">
        <div style={s.two}>
          <div>
            <b style={s.sub}>גילאים</b>
            {u.ages.length ? <Donut data={u.ages} /> : <Empty />}
          </div>
          <div>
            <b style={s.sub}>ערים</b>
            {u.cities.length ? <Bars data={u.cities} color="#3E8FD0" /> : <Empty />}
          </div>
        </div>
        {u.likes.length ? (
          <>
            <b style={s.sub}>מה אוהבים</b>
            <Bars data={u.likes} color="#D9577A" />
          </>
        ) : null}
        {u.top.length ? <List title="המטיילים הכי פעילים" items={u.top.map((x) => [x.name, `${x.adventures} הרפתקאות · ${x.places} מקומות`])} good /> : null}
      </Card>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <section style={s.card}>
      <h3 style={{ margin: 0, fontSize: 17 }}>{title}</h3>
      {children}
    </section>
  );
}
function Kpi({ label, value, sub, color }) {
  return (
    <div style={{ ...s.kpi, borderTop: `4px solid ${color}` }}>
      <small style={{ color: MUTED, fontSize: 13 }}>{label}</small>
      <b style={{ fontSize: 28, color: INK, fontVariantNumeric: 'tabular-nums' }}>{value}</b>
      <small style={{ color, fontSize: 12, fontWeight: 700 }}>{sub}</small>
    </div>
  );
}
function Fact({ n, label }) {
  return (
    <div style={s.fact}>
      <b style={{ fontSize: 18 }}>{n}</b>
      <small style={{ color: MUTED }}>{label}</small>
    </div>
  );
}
function Empty() {
  return <p style={{ color: MUTED, margin: 0, fontSize: 14 }}>עוד אין נתונים.</p>;
}

// עיגול אחוזים
function Ring({ value, label, sub, color }) {
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 4, textAlign: 'center' }}>
      <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${label}: ${value}%`}>
        <circle cx="46" cy="46" r={R} fill="none" stroke="#EFE8DC" strokeWidth="10" />
        <circle cx="46" cy="46" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(C * value) / 100} ${C}`} transform="rotate(-90 46 46)" />
        <text x="46" y="52" textAnchor="middle" fontSize="19" fontWeight="800" fill={INK}>
          {value}%
        </text>
      </svg>
      <b style={{ fontSize: 13, lineHeight: 1.3 }}>{label}</b>
      <small style={{ color: MUTED, fontSize: 12 }}>{sub}</small>
    </div>
  );
}

// עוגה (דונאט) עם מקרא
function Donut({ data }) {
  const total = data.reduce((a, x) => a + x.n, 0) || 1;
  const list = data.length > 7 ? [...data.slice(0, 6), { label: 'עוד', n: data.slice(6).reduce((a, x) => a + x.n, 0) }] : data;
  const R = 38;
  const C = 2 * Math.PI * R;
  let off = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <svg width="104" height="104" viewBox="0 0 104 104" role="img" aria-label={list.map((x) => `${x.label} ${x.n}`).join(', ')}>
        <circle cx="52" cy="52" r={R} fill="none" stroke="#EFE8DC" strokeWidth="16" />
        {list.map((x, i) => {
          const len = (C * x.n) / total;
          const el = <circle key={x.label} cx="52" cy="52" r={R} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 52 52)" />;
          off += len;
          return el;
        })}
        <text x="52" y="58" textAnchor="middle" fontSize="18" fontWeight="800" fill={INK}>
          {total}
        </text>
      </svg>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4, flex: 1, minWidth: 120 }}>
        {list.map((x, i) => (
          <li key={x.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[i % COLORS.length], flex: '0 0 auto' }} />
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <bdi>{x.label}</bdi>
            </span>
            <b style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.round((x.n / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

// עמודות לאורך (לפי יום / שעה)
function Columns({ data, color, small = false }) {
  const max = Math.max(1, ...data.map((x) => x.n));
  const every = Math.ceil(data.length / (small ? 6 : 7));
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: small ? 90 : 120, direction: 'ltr' }}>
        {data.map((x, i) => (
          <div key={i} title={`${x.label}: ${x.n}`} style={{ flex: 1, height: `${Math.max(x.n ? 6 : 2, (x.n / max) * 100)}%`, background: x.n ? color : '#EFE8DC', borderRadius: '4px 4px 0 0' }} />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 2, direction: 'ltr' }}>
        {data.map((x, i) => (
          <small key={i} style={{ flex: 1, fontSize: 10, color: MUTED, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'visible' }}>
            {i % every === 0 ? x.label : ''}
          </small>
        ))}
      </div>
      <small style={{ color: MUTED, fontSize: 12 }}>הכי הרבה ביום אחד: {max === 1 && !data.some((x) => x.n) ? 0 : max}</small>
    </div>
  );
}

// פסים לרוחב
function Bars({ data, color }) {
  const max = Math.max(1, ...data.map((x) => x.n));
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
      {data.map((x) => (
        <li key={x.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(70px, 34%) 1fr auto', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <bdi>{x.label}</bdi>
          </span>
          <span style={{ position: 'relative', height: 12, background: '#F3EDE4', borderRadius: 99, overflow: 'hidden' }}>
            <span style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: `${(x.n / max) * 100}%`, background: color, borderRadius: 99 }} />
          </span>
          <b style={{ fontVariantNumeric: 'tabular-nums', minWidth: 22, textAlign: 'left' }}>{x.n}</b>
        </li>
      ))}
    </ul>
  );
}

function List({ title, items, good = false }) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <b style={s.sub}>{title}</b>
      <ol style={{ margin: 0, paddingInlineStart: 18, display: 'grid', gap: 3, fontSize: 13 }}>
        {items.map(([a, b]) => (
          <li key={a}>
            <span style={{ display: 'flex', gap: 6 }}>
              <span style={{ flex: 1 }}>{a}</span>
              <b style={{ color: good ? '#2F8F3E' : '#C2410C' }}>{b}</b>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const s = {
  wrap: { display: 'grid', gap: 12 },
  refresh: { border: `1.5px solid ${LINE}`, background: '#fff', borderRadius: 10, padding: '6px 12px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 },
  kpis: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 },
  kpi: { background: '#fff', border: `1.5px solid ${LINE}`, borderRadius: 16, padding: '10px 14px', display: 'grid', gap: 2 },
  card: { background: '#fff', border: `1.5px solid ${LINE}`, borderRadius: 18, padding: 14, display: 'grid', gap: 12, minWidth: 0 },
  rings: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 },
  two: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, alignItems: 'start' },
  facts: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 8 },
  fact: { background: '#FBF6EE', borderRadius: 12, padding: '8px 10px', display: 'grid', gap: 2, textAlign: 'center' },
  sub: { fontSize: 14, color: INK, display: 'block', marginBottom: 6 },
};
