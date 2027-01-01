'use client';

// בניהול: שליחת הרפתקה שכבר נשלחה – שוב, לאדם אחד או לכמה. בוחרים מהרשימה, אפשר לשנות את ההודעה
import { useEffect, useState } from 'react';

const API = '/api/admin/personal';

export default function PersonalResend({ item, notify, onClose, onSent }) {
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState(item.note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = item.stops.length;

  useEffect(() => {
    let alive = true;
    fetch(`${API}?to=${item.stops.map(encodeURIComponent).join(',')}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if (alive) setUsers(j.users);
      })
      .catch((e) => alive && setError(e.message || 'הטעינה נכשלה'));
    return () => {
      alive = false;
    };
  }, [item]);

  async function send() {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emails: picked, title: item.title, stops: item.stops, note }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const name = (e) => users.find((u) => u.email === e)?.name || e;
      notify(j.failed.length ? `נשלחה ל-${j.ok.length}. לא נשלחה ל: ${j.failed.map((f) => name(f.email)).join(', ')}` : j.ok.length === 1 ? `נשלחה ל${name(j.ok[0])}` : `נשלחה ל-${j.ok.length} אנשים`);
      onSent();
    } catch (e) {
      setError(e.message || 'השליחה נכשלה');
      setBusy(false);
    }
  }

  const term = q.trim().toLowerCase();
  const shown = (users || []).filter((u) => !term || [u.name, u.email, u.username].some((x) => (x || '').toLowerCase().includes(term)));
  const toggle = (e) => setPicked((l) => (l.includes(e) ? l.filter((x) => x !== e) : [...l, e]));
  const noteOf = (u) => [u.got ? 'כבר קיבל/ה אותה' : '', u.been === total ? 'כבר היה/תה בכל התחנות' : u.been ? `היה/תה ב-${u.been} מתוך ${total} תחנות` : ''].filter(Boolean).join(' · ');
  const allBeen = (users || []).filter((u) => picked.includes(u.email) && u.been === total);

  return (
    <div role="dialog" aria-modal="true" aria-label={`שליחת ${item.title} לעוד אנשים`} style={s.back} onClick={busy ? undefined : onClose}>
      <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
        <div className="thv-grip" aria-hidden="true" />
        <header style={{ display: 'flex', alignItems: 'start', gap: 10 }}>
          <span style={{ flex: 1 }}>
            <b style={{ fontSize: 17, display: 'block' }}>למי לשלוח את &quot;{item.title}&quot;?</b>
            <span style={s.muted}>{item.stopNames.join(' ← ')}</span>
          </span>
          <button type="button" style={s.x} onClick={onClose} disabled={busy} aria-label="סגירה">✕</button>
        </header>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש שם או אימייל" aria-label="חיפוש משתמש" style={s.input} />
        <ul style={s.list}>
          {!users && !error ? <li style={s.muted}>טוען...</li> : null}
          {users && !shown.length ? <li style={s.muted}>לא מצאנו משתמש כזה.</li> : null}
          {shown.map((u) => {
            const on = picked.includes(u.email);
            return (
              <li key={u.email}>
                <label style={{ ...s.row, ...(on ? s.rowOn : null) }}>
                  <input type="checkbox" checked={on} onChange={() => toggle(u.email)} style={{ width: 22, height: 22, accentColor: '#E8782A', flex: '0 0 auto' }} />
                  <span style={{ ...s.face, ...(u.avatar ? { backgroundImage: `url(${u.avatar})` } : null) }} aria-hidden="true">{u.avatar ? null : (u.name || '?')[0]}</span>
                  <span style={{ minWidth: 0, display: 'grid' }}>
                    <b>{u.name}</b>
                    {noteOf(u) ? <span style={{ ...s.muted, color: '#9A4A18' }}>{noteOf(u)}</span> : <span style={{ ...s.muted, overflow: 'hidden', textOverflow: 'ellipsis' }} dir="ltr">{u.email}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <label style={{ display: 'grid', gap: 4, fontWeight: 700, fontSize: 15 }}>
          הודעה אישית (לא חובה)
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} style={s.input} />
          {item.note && note === item.note && picked.length ? <span style={{ ...s.muted, fontWeight: 400 }}>זו ההודעה מהשליחה הקודמת ל{item.user.name}. כדאי לבדוק שהיא מתאימה.</span> : null}
        </label>
        {allBeen.length ? <p style={s.warn}>{allBeen.map((u) => u.name).join(', ')} כבר היה/תה בכל התחנות, אז ההרפתקה לא תופיע אצלו/ה בפרופיל.</p> : null}
        {error ? <p role="alert" style={{ ...s.muted, color: '#B42318' }}>{error}</p> : null}
        <button type="button" style={{ ...s.send, opacity: picked.length && !busy ? 1 : 0.5 }} disabled={!picked.length || busy} onClick={send}>
          {busy ? 'שולחים...' : !picked.length ? 'בחרו למי לשלוח' : picked.length === 1 ? 'שליחה לאדם אחד' : `שליחה ל-${picked.length} אנשים`}
        </button>
      </div>
    </div>
  );
}

const LINE = '#E6DED2';
const s = {
  back: { position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(31,42,51,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 16px calc(16px + env(safe-area-inset-bottom, 0px))', width: '100%', maxWidth: 520, maxHeight: '88dvh', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 },
  muted: { color: '#6B6157', fontSize: 15, margin: 0, lineHeight: 1.4 },
  x: { width: 38, height: 38, borderRadius: '50%', border: 0, background: '#F3EDE4', cursor: 'pointer', flex: '0 0 auto' },
  input: { font: 'inherit', fontWeight: 400, fontSize: 17, padding: '10px 12px', borderRadius: 12, border: `1.5px solid ${LINE}`, background: '#fff', width: '100%', boxSizing: 'border-box', color: '#1F2A33' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6, alignContent: 'start', overflowY: 'auto', flex: '1 1 auto', minHeight: 130 },
  row: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', border: `1.5px solid ${LINE}`, borderRadius: 14, cursor: 'pointer' },
  rowOn: { borderColor: '#E8782A', background: '#FFF4EA' },
  face: { width: 38, height: 38, flex: '0 0 auto', borderRadius: '50%', background: '#DCE9FA center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  warn: { margin: 0, background: '#FFF4EA', color: '#7A4B00', borderRadius: 12, padding: '8px 12px', fontSize: 15, lineHeight: 1.5 },
  send: { border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '14px 0', cursor: 'pointer', fontFamily: 'inherit', flex: '0 0 auto' },
};
