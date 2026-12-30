'use client';

// לוח הזמנים של ההרפתקה: נסיעה אל התחנה הראשונה, ביקורים, נסיעות בין התחנות וחזרה.
// הזמנים מגיעים מההערכה של השרת, ומתעדכנים לזמני נסיעה לפי הכבישים כשיש חיבור.

import Icon from './Icon';
import { useEffect, useState } from 'react';
import { driveTime, formatKm, formatMinutes, hasCoords } from '../lib/travel';

const PARK_MINUTES = 5;

// onStop(id): לחיצה על תחנה בלוח פותחת את הפרטים שלה
// collapsible: בהתחלה רק שורה אחת – מתי בערך חוזרים – וחץ שפותח את כל הלוח
export default function Timeline({ adventure, collapsible = false, onStop = null }) {
  const { stops, plan } = adventure;
  const origin = plan?.origin;
  const [legs, setLegs] = useState(() => initialLegs(adventure));
  const [open, setOpen] = useState(!collapsible);

  // זמני נסיעה לפי הכבישים והפקקים בשעה שבה עוברים בכל קטע (אם אין חיבור – נשארת ההערכה)
  useEffect(() => {
    let alive = true;
    const pairs = legPairs(adventure);
    const first = initialLegs(adventure);
    setLegs(first);
    Promise.all(
      pairs.map(([a, b], i) =>
        hasCoords(a) && hasCoords(b)
          ? driveTime(a, b, first[i]?.at || plan?.departAt).then((r) =>
              r.estimated ? null : { minutes: r.minutes + PARK_MINUTES, km: r.km, estimated: false, traffic: r.traffic },
            )
          : Promise.resolve(null),
      ),
    ).then((better) => {
      if (!alive) return;
      setLegs((cur) => cur.map((l, i) => (better[i] ? { ...l, ...better[i] } : l)));
    });
    return () => {
      alive = false;
    };
  }, [adventure]);

  const visit = stops.reduce((n, s) => n + (parseInt(s.visitTime, 10) || 0), 0);
  const between = legs.filter((l) => l.kind === 'between').reduce((n, l) => n + l.minutes, 0);
  const outside = legs.filter((l) => l.kind !== 'between').reduce((n, l) => n + l.minutes, 0);
  const breaks = plan?.breakMinutes || 0;
  const total = visit + between + outside + breaks;
  const departMs = plan?.departAt ? Math.max(Date.parse(plan.departAt), Date.now()) : Date.now();
  const fmt = (ms) => new Date(ms).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });
  const leaveLater = departMs - Date.now() > 10 * 60000;
  const back = fmt(departMs + total * 60000);
  const trafficMin = plan?.trafficMinutes || 0;

  const rows = [];
  const legFor = (kind, i) => legs.find((l) => l.kind === kind && l.i === i);
  const toStart = legFor('toStart', 0);
  if (toStart) rows.push(<Leg key="to" leg={toStart} text={`מ${origin.label === 'המיקום שלך' ? 'המיקום שלך' : origin.label} לתחנה 1`} />);
  stops.forEach((s, i) => {
    if (i > 0) {
      const l = legFor('between', i - 1);
      if (l) rows.push(<Leg key={`b${i}`} leg={l} text={`לתחנה ${i + 1}`} />);
    }
    rows.push(
      <li key={`s${i}`} style={st.stop}>
        <span style={st.num}>{i + 1}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          {onStop ? (
            <button type="button" style={st.stopBtn} onClick={() => onStop(s.id)} aria-label={`פרטים על ${s.name}`}>
              {s.name}
            </button>
          ) : (
            <b>{s.name}</b>
          )}
        </span>
        <span style={st.visit}>ביקור {s.visitTime}</span>
      </li>,
    );
  });
  if (breaks) rows.push(<Leg key="break" leg={{ minutes: breaks, park: false }} text="הפסקות, אוכל ועצירות בדרך" icon="🥪" />);
  const backLeg = legFor('back', 0);
  if (backLeg)
    rows.push(
      plan.end ? (
        <Leg key="back" leg={backLeg} text={`נסיעה לנקודת הסיום: ${plan.end.label}`} icon="🏁" />
      ) : (
        <Leg key="back" leg={backLeg} text={`חזרה ל${origin.label === 'המיקום שלך' ? 'נקודת היציאה' : origin.label}`} icon="🏠" />
      ),
    );

  return (
    <section style={st.box} aria-label="לוח זמנים">
      {collapsible ? (
        <button type="button" style={st.head} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <span style={{ flex: 1, display: 'grid', gap: 2, textAlign: 'start' }}>
            <b style={{ fontSize: 17 }}>לוח זמנים</b>
            <span style={{ color: '#6B6157', fontSize: 14 }}>
              {plan?.end ? 'מגיעים לנקודת הסיום' : origin ? 'חוזרים' : 'מסיימים'} בערך ב-<b style={{ color: '#1F2A33' }}>{back}</b> · {formatMinutes(total)}
            </span>
          </span>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#B4561B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'transform .2s', transform: open ? 'rotate(180deg)' : 'none', flex: '0 0 auto' }} aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      ) : (
        <h2 style={st.title}>לוח זמנים</h2>
      )}
      {open ? (
        <>
      {!origin && (
        <p style={st.note}>
          כדי לחשב גם את הנסיעה הלוך וחזור, אפשרו גישה למיקום או בחרו במסך הבית מאיפה יוצאים.
        </p>
      )}
      <ol style={st.list}>{rows}</ol>
      <div style={st.totals}>
        <Total label="בשטח" value={formatMinutes(visit + between)} />
        {origin ? <Total label="הלוך וחזור" value={formatMinutes(outside)} /> : null}
        <Total label="סה״כ" value={formatMinutes(total)} strong />
      </div>
      {origin ? (
        <p style={st.note}>
          {leaveLater ? `יוצאים ב-${fmt(departMs)}, ${plan?.end ? 'מגיעים לנקודת הסיום' : 'חוזרים'}` : `אם יוצאים עכשיו, ${plan?.end ? 'מגיעים לנקודת הסיום' : 'חוזרים'}`} בערך ב-{back}.
        </p>
      ) : null}
      {trafficMin > 0 || legs.some((l) => l.traffic) ? (
        <p style={st.small}>זמני הנסיעה כוללים עומסי תנועה צפויים לשעות שבהן תהיו בדרך{trafficMin > 0 ? ` (בערך ${formatMinutes(trafficMin)} נוספות)` : ''}.</p>
      ) : null}
      <p style={st.small}>הסה״כ כולל גם כ-{PARK_MINUTES} דק' חניה והתארגנות בכל תחנה.</p>
      {legs.some((l) => l.estimated) ? <p style={st.small}>זמני נסיעה שמסומנים ב"כ-" הם הערכה.</p> : null}
        </>
      ) : null}
    </section>
  );
}

const LEG_ICON = { '🏁': 'flag', '🥪': 'clock', '🏠': 'home', '🚗': 'car' };
function Leg({ leg, text, icon = 'car' }) {
  return (
    <li style={st.leg}>
      <span style={st.legIcon} aria-hidden="true">
        <Icon name={LEG_ICON[icon] || icon} size={18} />
      </span>
      <span style={{ flex: 1 }}>{text}</span>
      <span style={st.legTime}>
        {leg.estimated ? 'כ-' : ''}
        {/* זמן הנסיעה עצמו (כמו בוויז). 5 הדקות לחניה נספרות רק בסה"כ */}
        {formatMinutes(leg.park === false ? leg.minutes : Math.max(1, leg.minutes - PARK_MINUTES))}
        {leg.km ? ` · ${formatKm(leg.km)}` : ''}
      </span>
    </li>
  );
}

function Total({ label, value, strong }) {
  return (
    <div style={{ ...st.total, ...(strong ? st.totalStrong : null) }}>
      <b style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</b>
      <span style={st.totalLabel}>{label}</span>
    </div>
  );
}

function legPairs(adv) {
  const { stops, plan } = adv;
  const o = plan?.origin;
  const pairs = [];
  if (o && plan.toStart) pairs.push([o, stops[0]]);
  stops.slice(1).forEach((s, i) => pairs.push([stops[i], s]));
  if (o && plan.back) pairs.push([stops[stops.length - 1], plan.end || o]);
  return pairs;
}

function initialLegs(adv) {
  const { plan } = adv;
  const legs = [];
  if (!plan) return legs;
  if (plan.origin && plan.toStart) legs.push({ kind: 'toStart', i: 0, ...plan.toStart });
  plan.between.forEach((l, i) => legs.push({ kind: 'between', i, ...l }));
  if (plan.origin && plan.back) legs.push({ kind: 'back', i: 0, ...plan.back });
  return legs;
}

const MUTED = '#64748b';
const st = {
  head: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', border: 0, background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33' },
  box: { background: '#fff', borderRadius: 20, boxShadow: 'none', padding: 16, textAlign: 'start', display: 'grid', gap: 10, margin: 0, border: '1.5px solid #E6DED2' },
  title: { margin: 0, fontSize: 18 },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 },
  leg: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: MUTED, padding: '2px 4px', borderInlineStart: '3px dotted #cbd5e1', marginInlineStart: 14 },
  legIcon: { fontSize: 15 },
  legTime: { fontWeight: 700, color: '#334155', fontVariantNumeric: 'tabular-nums' },
  stop: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 },
  num: { width: 28, height: 28, borderRadius: '50%', background: '#f2653a', color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', fontSize: 14 },
  stopBtn: { border: 0, background: 'none', padding: '6px 0', font: 'inherit', fontWeight: 700, color: '#B4561B', textDecoration: 'underline', textUnderlineOffset: 3, textAlign: 'start', cursor: 'pointer' },
  visit: { fontSize: 13, color: MUTED, flex: '0 0 auto' },
  totals: { display: 'flex', gap: 8, marginTop: 4 },
  total: { flex: 1, background: '#f1f5f9', borderRadius: 12, padding: '8px 4px', display: 'grid', justifyItems: 'center', gap: 2, fontSize: 16 },
  totalStrong: { background: '#FFF0DF', color: '#EE7A16' },
  totalLabel: { fontSize: 12, color: MUTED },
  note: { margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.5 },
  small: { margin: 0, fontSize: 12, color: MUTED },
};
