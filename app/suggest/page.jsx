'use client';

// הצעת מקום חדש: המטייל ממלא פרטים, והמנהל בודק לפני שהמקום נכנס לאפליקציה.
import { useEffect, useState } from 'react';
import Icon from '../../components/Icon';
import PhotoAdd from '../../components/PhotoAdd';
import { LEVELS, TYPES } from '../../lib/adventure';
import { loadProfile } from '../../lib/profile';
import { navBack } from '../../lib/nav';
import { useRouter } from '../../lib/slideRouter';

const EMPTY = { name: '', type: '', location: '', description: '', difficulty: '', photos: [] };
const STATE = { new: ['מחכה לבדיקה', '#FFF4EA', '#B4561B'], added: ['נוסף לאפליקציה!', '#E6F6EE', '#17784F'], no: ['לא התאים הפעם', '#F1ECE4', '#6B6157'] };

export default function SuggestPage() {
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [here, setHere] = useState(null); // המיקום הנוכחי, אם בחרו "אני נמצא שם"
  const [locating, setLocating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [list, setList] = useState([]);
  const [dropping, setDropping] = useState('');
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!loadProfile()) return router.replace('/welcome');
    fetch('/api/suggest', { cache: 'no-store' }).then((r) => r.json()).then((d) => setList(d.list || [])).catch(() => {});
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function locate() {
    setError('');
    if (!navigator.geolocation) return setError('הטלפון לא נותן מיקום. הדביקו קישור מגוגל מפות.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setHere({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) });
      },
      () => {
        setLocating(false);
        setError('לא קיבלנו מיקום. אפשר לאשר מיקום בהגדרות הטלפון, או להדביק קישור מגוגל מפות.');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
    );
    return undefined;
  }

  async function send(e) {
    e.preventDefault();
    const missing = !f.name.trim() ? 'כתבו את שם המקום' : !f.type ? 'בחרו סוג מקום' : !here && !f.location.trim() ? 'הוסיפו מיקום' : '';
    if (missing) return setError(missing);
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, ...(here ? { lat: here.lat, lng: here.lng } : null) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setList(d.list || []);
      setSent(true);
      setF(EMPTY);
      setHere(null);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(/[א-ת]/.test(err.message || '') ? err.message : 'השליחה לא הצליחה. בדקו את החיבור ונסו שוב.');
    }
    setBusy(false);
    return undefined;
  }

  async function drop(id) {
    setDropping('');
    const res = await fetch(`/api/suggest?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (d?.list) setList(d.list);
  }

  return (
    <main dir="rtl" className="thv-page" style={st.page}>
      <header style={st.head}>
        <button type="button" style={st.back} onClick={() => navBack(router)} aria-label="חזרה">›</button>
        <h1 style={st.h1}>להציע מקום חדש</h1>
      </header>

      {sent ? (
        <section style={{ ...st.box, justifyItems: 'center', textAlign: 'center' }} role="status">
          <img src="/phoenix-pin-2.png" alt="" style={{ width: 84, height: 84, objectFit: 'contain' }} />
          <b style={{ fontSize: 20 }}>תודה! ההצעה נשלחה</b>
          <span style={st.lead}>נבדוק את המקום. אם הוא מתאים, הוא יצטרף להרפתקאות של כולם. המצב שלו מופיע כאן למטה.</span>
          <button type="button" style={st.primary} onClick={() => setSent(false)}>להציע עוד מקום</button>
        </section>
      ) : (
        <form style={st.box} onSubmit={send} noValidate>
          <p style={st.lead}>מכירים מעיין, תצפית או מסלול שלא נמצאים באפליקציה? ספרו לנו, ונבדוק אותו לפני שהוא מופיע.</p>
          <label style={st.label}>
            שם המקום
            <input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} style={st.input} />
          </label>
          <Pick label="סוג" options={TYPES} value={f.type} onChange={(v) => set('type', v)} />
          <div style={{ display: 'grid', gap: 8 }}>
            <b style={st.q}>איפה זה?</b>
            {here ? (
              <p style={st.ok}>
                <span style={{ flex: 1 }}>המיקום שלך נקלט (דיוק של כ-{here.accuracy} מטר)</span>
                <button type="button" style={st.x} onClick={() => setHere(null)} aria-label="ביטול המיקום">✕</button>
              </p>
            ) : (
              <>
                <input value={f.location} onChange={(e) => set('location', e.target.value)} maxLength={500} placeholder="קישור מגוגל מפות" aria-label="קישור מגוגל מפות" inputMode="url" dir={f.location ? 'ltr' : 'rtl'} style={st.input} />
                <small style={st.hint}>בגוגל מפות: לוחצים על המקום, &quot;שיתוף&quot;, &quot;העתקת קישור&quot;, ומדביקים כאן.</small>
                <button type="button" style={st.soft} disabled={locating} onClick={locate}>
                  <Icon name="locate" size={18} /> {locating ? 'מאתרים...' : 'אני נמצא שם עכשיו'}
                </button>
              </>
            )}
          </div>
          <label style={st.label}>
            למה כדאי להגיע? (לא חובה)
            <textarea value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={1000} rows={4} placeholder="מה יש שם, איך מגיעים, מתי הכי יפה" style={{ ...st.input, resize: 'vertical', lineHeight: 1.5 }} />
          </label>
          <Pick label="כמה קשה להגיע? (לא חובה)" options={LEVELS} value={f.difficulty} onChange={(v) => set('difficulty', f.difficulty === v ? '' : v)} />
          <div style={{ display: 'grid', gap: 8 }}>
            <b style={st.q}>תמונות שצילמתם (לא חובה)</b>
            <PhotoAdd photos={f.photos} onChange={(v) => set('photos', v)} onBusy={setUploading} max={4} />
            <small style={st.hint}>אם נוסיף את המקום, התמונות עשויות להופיע בו לכל המטיילים.</small>
          </div>
          {error ? <p role="alert" style={st.err}>{error}</p> : null}
          <button type="submit" style={{ ...st.primary, opacity: busy || uploading ? 0.6 : 1 }} disabled={busy || uploading}>{busy ? 'שולחים...' : 'שליחת ההצעה'}</button>
        </form>
      )}

      {list.length ? (
        <section style={{ display: 'grid', gap: 8 }}>
          <h2 style={st.h2}>ההצעות שלי</h2>
          <ul style={st.list}>
            {list.map((x) => {
              const [label, bg, color] = STATE[x.status] || STATE.new;
              return (
                <li key={x.id} style={st.item}>
                  <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                    <b>{x.name}</b>
                    <small style={st.hint}>{[x.type, x.region].filter(Boolean).join(' · ')}</small>
                  </span>
                  <span style={{ ...st.state, background: bg, color }}>{label}</span>
                  {x.status === 'new' ? (
                    dropping === x.id ? (
                      <button type="button" style={st.drop} onClick={() => drop(x.id)}>לבטל?</button>
                    ) : (
                      <button type="button" style={st.x} onClick={() => setDropping(x.id)} aria-label={`ביטול ההצעה ${x.name}`}>✕</button>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function Pick({ label, options, value, onChange }) {
  return (
    <div style={{ display: 'grid', gap: 8 }} role="radiogroup" aria-label={label}>
      <b style={st.q}>{label}</b>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {options.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} style={{ ...st.chip, ...(value === v ? st.chipOn : null) }} onClick={() => onChange(v)}>{v}</button>
        ))}
      </div>
    </div>
  );
}

const st = {
  page: { minHeight: '100dvh', maxWidth: 520, margin: '0 auto', boxSizing: 'border-box', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px calc(32px + env(safe-area-inset-bottom, 0px))', display: 'grid', gap: 16, alignContent: 'start', background: '#FBF8F3', color: '#1F2A33', fontFamily: '"Rubik", system-ui, sans-serif' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 44, height: 44, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: 'inherit', flex: '0 0 auto' },
  h1: { margin: 0, fontSize: 24, fontWeight: 900 },
  h2: { margin: 0, fontSize: 18, fontWeight: 800 },
  lead: { margin: 0, color: '#6B6157', fontSize: 15, lineHeight: 1.5 },
  box: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 22, padding: 16, display: 'grid', gap: 18 },
  label: { display: 'grid', gap: 8, fontWeight: 700, fontSize: 15 },
  q: { fontSize: 15 },
  input: { font: 'inherit', fontSize: 16, fontWeight: 400, padding: '12px 14px', borderRadius: 14, border: '1.5px solid #E6DED2', background: '#FBF8F3', color: 'inherit', width: '100%', boxSizing: 'border-box' },
  hint: { color: '#6B6157', fontSize: 14, lineHeight: 1.45 },
  chip: { minHeight: 44, padding: '0 16px', borderRadius: 14, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  chipOn: { borderColor: '#E8782A', background: '#FFF4EA', color: '#B4561B' },
  soft: { minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  ok: { margin: 0, display: 'flex', alignItems: 'center', background: '#E6F6EE', color: '#17784F', borderRadius: 14, padding: '2px 14px', fontWeight: 700, fontSize: 15 },
  x: { width: 44, height: 44, border: 0, background: 'none', color: 'inherit', fontSize: 16, cursor: 'pointer', flex: '0 0 auto' },
  err: { margin: 0, color: '#B3261E', fontSize: 15, lineHeight: 1.45 },
  primary: { minHeight: 54, width: '100%', border: 0, borderRadius: 16, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  item: { display: 'flex', alignItems: 'center', gap: 8, minHeight: 60, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: '6px 14px', boxSizing: 'border-box' },
  state: { borderRadius: 99, padding: '5px 10px', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' },
  drop: { minHeight: 44, border: 0, background: 'none', color: '#B3261E', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' },
};
