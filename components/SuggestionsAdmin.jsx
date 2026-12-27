'use client';

// למנהל: המקומות שמטיילים הציעו. "לפתוח כמקום חדש" פותח את טופס המקום הרגיל עם הפרטים מההצעה,
// ורק אחרי שבודקים ושומרים – המקום נכנס לאפליקציה וההצעה מסומנת כ"נוסף".
import { useEffect, useState } from 'react';
import { REGIONS } from '../lib/regions';
import { thumb } from '../lib/img';

const API = '/api/admin/suggestions';
const STATE = { added: 'נוסף', no: 'נדחה' };

export default function SuggestionsAdmin({ imported, notify, Form, empty }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    fetch(API, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => (d.error ? setError(d.error) : setList(d.list)))
      .catch(() => setError('הטעינה נכשלה'));
  }, []);

  async function mark(x, status, placeId = '') {
    setError('');
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: x.email, id: x.id, status, placeId }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setList(d.list);
    } catch (e) {
      setError(e.message || 'השמירה נכשלה');
    }
  }

  if (open)
    return (
      <Form
        place={{
          ...empty,
          name: open.name,
          type: open.type,
          region: REGIONS.includes(open.region) ? open.region : empty.region,
          difficulty: open.difficulty || empty.difficulty,
          description: open.description || '',
          location: open.location,
          lat: open.lat,
          lng: open.lng,
          image: open.photos[0] || '',
          gallery: open.photos.slice(1),
        }}
        onCancel={() => setOpen(null)}
        onSaved={(msg, place) => {
          notify(msg);
          if (place?.id) mark(open, 'added', place.id);
          setOpen(null);
        }}
      />
    );

  return (
    <section style={s.wrap}>
      <p style={s.muted}>מקומות שמטיילים הציעו. שום דבר לא מופיע באפליקציה עד שפותחים, בודקים ושומרים.</p>
      {error ? <p role="alert" style={{ margin: 0, color: '#B3261E' }}>{error}</p> : null}
      {!list && !error ? <p style={s.muted}>טוען...</p> : null}
      {list && !list.length ? <p style={s.muted}>עוד אין הצעות.</p> : null}
      {(list || []).map((x) => (
        <article key={`${x.email}${x.id}`} style={{ ...s.card, opacity: x.status === 'new' ? 1 : 0.65 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <b style={{ flex: 1, fontSize: 17 }}>{x.name}</b>
            {STATE[x.status] ? <span style={s.state}>{STATE[x.status]}</span> : null}
          </div>
          <span style={s.muted}>{[x.type, x.region, x.difficulty].filter(Boolean).join(' · ')}</span>
          {x.description ? <p style={{ margin: 0, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{x.description}</p> : null}
          {x.photos.length ? (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {x.photos.map((u) => (
                <a key={u} href={u} target="_blank" rel="noreferrer" aria-label="לפתוח את התמונה" style={{ ...s.pic, backgroundImage: `url(${thumb(u, 256)})` }} />
              ))}
            </div>
          ) : null}
          <span style={s.muted}>
            {x.user.name || x.email} · {new Date(x.date).toLocaleDateString('he-IL')} ·{' '}
            <a href={`https://www.google.com/maps?q=${x.lat},${x.lng}`} target="_blank" rel="noreferrer" style={{ color: '#B4561B', fontWeight: 700 }}>
              לראות במפה
            </a>
          </span>
          {x.status === 'new' ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" style={s.yes} disabled={!imported} onClick={() => setOpen(x)}>לפתוח כמקום חדש</button>
              <button type="button" style={s.no} onClick={() => mark(x, 'no')}>לא מתאים</button>
            </div>
          ) : x.status === 'no' ? (
            <button type="button" style={s.no} onClick={() => mark(x, 'new')}>להחזיר לבדיקה</button>
          ) : null}
        </article>
      ))}
    </section>
  );
}

const btn = { minHeight: 44, borderRadius: 12, fontFamily: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer', padding: '0 14px' };
const s = {
  wrap: { display: 'grid', gap: 12 },
  muted: { margin: 0, color: '#6B6157', fontSize: 14, lineHeight: 1.5 },
  card: { background: '#fff', border: '1px solid #E3EAF3', borderRadius: 16, padding: 14, display: 'grid', gap: 8 },
  state: { background: '#F1ECE4', borderRadius: 99, padding: '4px 10px', fontSize: 13, fontWeight: 700 },
  pic: { width: 72, height: 72, borderRadius: 12, background: '#EDE4D8 center/cover no-repeat' },
  yes: { ...btn, flex: 1, border: 0, background: '#E8782A', color: '#fff' },
  no: { ...btn, border: '1px solid #D5DFEB', background: '#fff', color: '#1F2A33' },
};
