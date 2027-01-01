'use client';

// בניהול: כל ההרפתקאות האישיות ששלחתי – למי, ומה קרה איתן (ראה, פתח, יצא, השלים)
import { useCallback, useEffect, useState } from 'react';
import { PERSONAL_STATE, wentOut } from '../lib/personalStatus';
import PersonalResend from './PersonalResend';

const API = '/api/admin/personal';
const FILTERS = [
  { id: 'all', label: 'הכול', ok: () => true },
  { id: 'out', label: 'יצאו', ok: wentOut },
  { id: 'wait', label: 'עוד לא יצאו', ok: (x) => !wentOut(x) },
];
const day = (t) => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });
const time = (t) => `${day(t)}, ${new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`;

export default function PersonalSent({ notify, onSend }) {
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resend, setResend] = useState(null); // ההרפתקה ששולחים שוב

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(API, { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setList(j.all);
    } catch (e) {
      setError(e.message || 'הטעינה נכשלה');
    }
    setBusy(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function cancel(x) {
    if (!window.confirm(`לבטל את "${x.title}" של ${x.user.name}? היא תיעלם מהפרופיל שלו/ה ומהרשימה הזו.`)) return;
    try {
      const r = await fetch(`${API}?email=${encodeURIComponent(x.email)}&id=${encodeURIComponent(x.id)}`, { method: 'DELETE' });
      if (!r.ok) throw new Error((await r.json()).error);
      setList((l) => l.filter((y) => y.id !== x.id));
    } catch (e) {
      notify(e.message || 'הביטול נכשל');
    }
  }

  if (!list) return <p style={s.muted}>{error || 'טוען...'}</p>;
  if (!list.length)
    return (
      <div style={{ ...s.card, justifyItems: 'center', textAlign: 'center' }}>
        <b>עוד לא שלחת הרפתקאות אישיות</b>
        <button type="button" style={s.main} onClick={onSend}>לבחור משתמש ולשלוח</button>
      </div>
    );
  const shown = list.filter(FILTERS.find((f) => f.id === filter).ok);
  const stats = [
    [list.length, 'נשלחו'],
    [list.filter(wentOut).length, 'יצאו'],
    [list.filter((x) => x.state === 'done').length, 'השלימו'],
  ];
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <div style={s.stats}>
        {stats.map(([n, label]) => (
          <div key={label} style={s.stat}>
            <b style={{ fontSize: 24 }}>{n}</b>
            <span style={s.muted}>{label}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} style={{ ...s.chip, ...(filter === f.id ? s.chipOn : null) }} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
        <button type="button" style={{ ...s.chip, marginInlineStart: 'auto' }} disabled={busy} onClick={load}>
          {busy ? 'מרענן...' : 'רענון'}
        </button>
      </div>
      {error ? <p role="alert" style={{ ...s.muted, color: '#C0392B' }}>{error}</p> : null}
      {!shown.length ? <p style={s.muted}>אין כאן הרפתקאות.</p> : null}
      {shown.map((x) => {
        const st = PERSONAL_STATE[x.state];
        return (
          <article key={x.id} style={s.card}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ ...s.face, ...(x.user.avatar ? { backgroundImage: `url(${x.user.avatar})` } : null) }}>{x.user.avatar ? null : (x.user.name || '?')[0]}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block' }}>{x.user.name}</b>
                <span style={s.muted}>נשלחה {time(x.date)}</span>
              </span>
              <span style={{ ...s.badge, background: st.bg, color: st.color }}>{st.text}</span>
            </div>
            <div>
              <b style={{ fontSize: 17 }}>{x.title}</b>
              <p style={s.muted}>{x.stopNames.join(' ← ')}</p>
            </div>
            {wentOut(x) ? (
              <p style={s.facts}>
                יציאה: {time(x.startedAt)}
                <br />
                הגיע/ה ל-{x.reached} מתוך {x.stops.length} תחנות
                {x.rating ? <><br />דירוג: {x.rating} מתוך 5</> : null}
                {x.why ? <><br />סיבת הסיום: {x.why}</> : null}
              </p>
            ) : x.openedAt ? (
              <p style={s.facts}>נפתחה {time(x.openedAt)}</p>
            ) : null}
            {x.hidden ? <p style={s.muted}>הוסרה מהפרופיל על ידי המשתמש/ת.</p> : null}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <button type="button" style={s.resend} onClick={() => setResend(x)}>שליחה לעוד אנשים</button>
              {wentOut(x) ? null : (
                <button type="button" style={s.cancel} onClick={() => cancel(x)}>ביטול השליחה</button>
              )}
            </div>
          </article>
        );
      })}
      {resend ? (
        <PersonalResend
          item={resend}
          notify={notify}
          onClose={() => setResend(null)}
          onSent={() => {
            setResend(null);
            load();
          }}
        />
      ) : null}
    </section>
  );
}

const LINE = '#E3E8EF';
const s = {
  muted: { color: '#5B6475', fontSize: 14, margin: 0, lineHeight: 1.5 },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  stat: { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 16, padding: 10, display: 'grid', justifyItems: 'center' },
  chip: { border: `1px solid ${LINE}`, background: '#fff', color: '#1F2A33', borderRadius: 999, padding: '9px 14px', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' },
  chipOn: { background: '#1E6FD9', borderColor: '#1E6FD9', color: '#fff' },
  card: { background: '#fff', border: `1px solid ${LINE}`, borderRadius: 16, padding: 12, display: 'grid', gap: 10 },
  face: { width: 42, height: 42, flex: '0 0 auto', borderRadius: '50%', background: '#DCE9FA center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: 999, padding: '5px 10px', fontSize: 13, fontWeight: 700, maxWidth: 130, textAlign: 'center' },
  facts: { margin: 0, background: '#F6F9FC', borderRadius: 12, padding: '8px 12px', fontSize: 14, lineHeight: 1.6 },
  resend: { border: `1.5px solid ${LINE}`, background: '#fff', color: '#B4561B', borderRadius: 12, padding: '10px 14px', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  cancel: { border: 0, background: 'none', color: '#C0392B', fontWeight: 600, fontSize: 14, padding: '6px 0', cursor: 'pointer', fontFamily: 'inherit' },
  main: { border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 700, fontSize: 16, padding: '12px 18px', cursor: 'pointer', fontFamily: 'inherit' },
};
