'use client';

// בניהול, בתוך כרטיס המשתמש: בניית הרפתקה אישית ושליחתה.
// נפתח עם הצעה אוטומטית שמתאימה למשתמש; אפשר לבקש אחרת, לקחת הרפתקה מוכנה, ולערוך את התחנות.
import { useEffect, useState } from 'react';
import { formatMinutes } from '../lib/travel';
import { PERSONAL_STATE } from '../lib/personalStatus';

const call = async (url, opts) => {
  const r = await fetch(url, { cache: 'no-store', headers: { 'Content-Type': 'application/json' }, ...opts });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'משהו השתבש');
  return j;
};
const URL_ = '/api/admin/personal';
const keyOf = (ids) => [...ids].sort().join(',');

export default function PersonalAdmin({ user, notify }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [stops, setStops] = useState([]);
  const [note, setNote] = useState('');
  const [info, setInfo] = useState(null); // ההצעה האוטומטית שמוצגת עכשיו
  const [tried, setTried] = useState([]);
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState('');
  const base = `${URL_}?email=${encodeURIComponent(user.email)}`;

  function take(s) {
    setInfo(s);
    if (!s) return;
    setTitle(s.title);
    setStops(s.stops);
    setTried((l) => [...l, keyOf(s.stops)]);
  }
  useEffect(() => {
    let alive = true;
    call(base)
      .then((j) => {
        if (!alive) return;
        setD(j);
        take(j.suggestion);
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (name, fn) => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      notify(e.message);
    }
    setBusy('');
  };

  if (error) return <p style={s.muted}>{error}</p>;
  if (!d) return <p style={s.muted}>מחפשים הרפתקה שמתאימה ל{user.name}...</p>;
  const byId = Object.fromEntries(d.places.map((p) => [p.id, p]));
  const been = new Set(d.visited);
  const free = d.places.filter((p) => !stops.includes(p.id)).sort((a, b) => a.region.localeCompare(b.region) || a.name.localeCompare(b.name));
  const move = (i, by) =>
    setStops((l) => {
      const n = [...l];
      [n[i], n[i + by]] = [n[i + by], n[i]];
      return n;
    });
  const date = (t) => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });

  return (
    <div style={s.box}>
      <div style={s.sugg}>
        {info ? (
          <>
            <b>הצעה שמתאימה ל{user.name}</b>
            <span style={s.muted}>{info.reasons.length ? info.reasons.join(' · ') : 'אין עדיין פרטים על המשתמש (עיר, מה אוהב/ת), אז זו הצעה כללית'}</span>
            {info.totalMinutes ? <span style={s.muted}>{formatMinutes(info.totalMinutes)} כולל נסיעות, הלוך וחזור</span> : null}
          </>
        ) : (
          <span>לא מצאנו הצעה אוטומטית. אפשר לבחור תחנות או הרפתקה מוכנה.</span>
        )}
        <button type="button" style={s.ghost} disabled={!!busy} onClick={() => run('suggest', async () => {
          const j = await call(`${base}&suggest=1&avoid=${encodeURIComponent(tried.join('|'))}`);
          if (j.suggestion) take(j.suggestion);
          else notify('אין עוד הצעה שמתאימה');
        })}>
          {busy === 'suggest' ? 'מחפשים...' : 'הצעה אחרת'}
        </button>
      </div>

      {d.curated.length ? (
        <select
          value=""
          aria-label="בחירת הרפתקה מוכנה"
          style={s.input}
          onChange={(e) => {
            const c = d.curated.find((x) => x.id === e.target.value);
            if (!c) return;
            setInfo(null);
            setTitle(c.name);
            setStops(c.stops.slice(0, 6));
          }}
        >
          <option value="">או לקחת הרפתקה מוכנה...</option>
          {d.curated.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.stops.length})</option>
          ))}
        </select>
      ) : null}

      <label style={s.label}>
        שם ההרפתקה
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} style={s.input} />
      </label>

      <span style={s.label}>התחנות</span>
      <ol style={s.list}>
        {stops.map((id, i) => (
          <li key={id} style={s.stop}>
            <b style={s.num}>{i + 1}</b>
            <span style={{ flex: 1, minWidth: 0 }}>
              {byId[id]?.name || 'מקום שנמחק'}
              <small style={s.muted}> · {byId[id]?.type} · {byId[id]?.region}</small>
              {been.has(id) ? <small style={s.been}> כבר היה/תה שם</small> : null}
            </span>
            <button type="button" style={s.icon} disabled={!i} onClick={() => move(i, -1)} aria-label={`${byId[id]?.name}: למעלה`}>▲</button>
            <button type="button" style={s.icon} disabled={i === stops.length - 1} onClick={() => move(i, 1)} aria-label={`${byId[id]?.name}: למטה`}>▼</button>
            <button type="button" style={s.icon} onClick={() => setStops((l) => l.filter((x) => x !== id))} aria-label={`הסרת ${byId[id]?.name}`}>✕</button>
          </li>
        ))}
      </ol>
      {stops.length < 6 ? (
        <select
          value={adding}
          aria-label="הוספת תחנה"
          style={s.input}
          onChange={(e) => {
            if (e.target.value) setStops((l) => [...l, e.target.value]);
            setAdding('');
          }}
        >
          <option value="">הוספת תחנה...</option>
          {free.map((p) => (
            <option key={p.id} value={p.id}>{p.region} · {p.name}{been.has(p.id) ? ' (כבר היה/תה)' : ''}</option>
          ))}
        </select>
      ) : null}

      <label style={s.label}>
        הודעה אישית (לא חובה)
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={300} placeholder={`${(user.name || '').split(' ')[0]}, חשבתי עליך כשבניתי את זה...`} style={s.input} />
      </label>
      <button type="button" style={{ ...s.send, opacity: stops.length && title.trim() && !busy ? 1 : 0.5 }} disabled={!stops.length || !title.trim() || !!busy} onClick={() => run('send', async () => {
        const j = await call(URL_, { method: 'POST', body: JSON.stringify({ email: user.email, title, stops, note }) });
        setD((x) => ({ ...x, sent: j.sent }));
        setNote('');
        notify(`נשלחה ל${user.name} – תופיע בפעם הבאה שיפתח/תפתח את האפליקציה`);
      })}>
        {busy === 'send' ? 'שולחים...' : `שליחה ל${user.name}`}
      </button>

      {d.sent.length ? (
        <>
          <span style={s.label}>מה כבר נשלח</span>
          <ul style={s.list}>
            {[...d.sent].reverse().map((x) => (
              <li key={x.id} style={s.stop}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{x.title}</b>
                  <small style={s.muted}> · {date(x.date)} · {(PERSONAL_STATE[x.state] || PERSONAL_STATE.new).text}{x.hidden ? ' · הוסרה' : ''}</small>
                </span>
                <button type="button" style={s.ghost} disabled={!!busy} onClick={() => run('cancel', async () => {
                  const j = await call(`${base}&id=${encodeURIComponent(x.id)}`, { method: 'DELETE' });
                  setD((y) => ({ ...y, sent: j.sent }));
                })}>
                  ביטול
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

const LINE = '#E6DED2';
const s = {
  box: { display: 'grid', gap: 10, background: '#FBF8F3', border: `1.5px solid ${LINE}`, borderRadius: 16, padding: 12 },
  sugg: { background: '#FFF0DF', borderRadius: 14, padding: 12, display: 'grid', gap: 4, justifyItems: 'start' },
  muted: { color: '#6B6157', fontSize: 13, margin: 0 },
  been: { color: '#A8324A', fontWeight: 700 },
  label: { display: 'grid', gap: 4, fontWeight: 700, fontSize: 14 },
  input: { font: 'inherit', fontWeight: 400, fontSize: 16, padding: '10px 12px', borderRadius: 12, border: `1.5px solid ${LINE}`, background: '#fff', width: '100%', boxSizing: 'border-box' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 },
  stop: { display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1.5px solid ${LINE}`, borderRadius: 12, padding: '6px 8px' },
  num: { width: 24, height: 24, borderRadius: 8, background: '#E8782A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, flex: '0 0 auto' },
  icon: { width: 34, height: 34, borderRadius: 10, border: `1.5px solid ${LINE}`, background: '#fff', cursor: 'pointer', flex: '0 0 auto' },
  ghost: { border: `1.5px solid ${LINE}`, background: '#fff', color: '#B4561B', borderRadius: 10, padding: '8px 12px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  send: { border: 0, borderRadius: 14, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 16, padding: '13px 0', cursor: 'pointer', fontFamily: 'inherit' },
};
