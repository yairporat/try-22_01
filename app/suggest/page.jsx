'use client';

// הצעת מקום חדש, שלב אחד בכל מסך: סוג, שם, מיקום, קושי, תמונות, תיאור. המנהל בודק לפני שהמקום נכנס לאפליקציה.
import { useEffect, useRef, useState } from 'react';
import Icon, { typeIcon } from '../../components/Icon';
import PhotoAdd from '../../components/PhotoAdd';
import { LEVELS, PICK_TYPES } from '../../lib/adventure';
import { loadProfile } from '../../lib/profile';
import { navBack } from '../../lib/nav';
import { useRouter } from '../../lib/slideRouter';

const EMPTY = { name: '', type: '', location: '', description: '', difficulty: '', photos: [] };
const DRAFT = 'thv-suggest-draft'; // יוצאים לגוגל מפות להעתיק קישור – ההצעה נשארת איפה שעצרו
// שלב אחד בכל מסך. skip: אפשר להמשיך בלי למלא
const STEPS = [
  { id: 'type', title: 'מה זה המקום הזה?' },
  { id: 'name', title: 'איך קוראים לו?' },
  { id: 'location', title: 'איפה הוא נמצא?' },
  { id: 'difficulty', title: 'כמה קשה להגיע אליו?', skip: true },
  { id: 'photos', title: 'יש לכם תמונות ממנו?', skip: true },
  { id: 'description', title: 'ספרו לנו עליו', skip: true },
];
const LEVEL_TEXT = { 'קל': 'הליכה קצרה, מתאים לכולם', 'בינוני': 'צריך ללכת קצת, או לרדת בשביל', 'מאתגר': 'מסלול ארוך, טיפוס או ירידה תלולה' };
const STATE = { new: ['מחכה לבדיקה', '#FFF4EA', '#B4561B'], added: ['נוסף לאפליקציה!', '#E6F6EE', '#17784F'], soon: ['אושר, ייפתח בקרוב', '#E6F6EE', '#17784F'], no: ['לא התאים הפעם', '#F1ECE4', '#6B6157'] };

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
  const [step, setStep] = useState(0);
  const loaded = useRef(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!loadProfile()) return router.replace('/welcome');
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT));
      if (d?.f) {
        setF({ ...EMPTY, ...d.f, type: PICK_TYPES.includes(d.f.type) ? d.f.type : '' });
        setHere(d.here || null);
        setStep(Math.min(STEPS.length - 1, Math.max(0, d.step || 0)));
      }
    } catch {}
    loaded.current = true;
    fetch('/api/suggest', { cache: 'no-store' }).then((r) => r.json()).then((d) => setList(d.list || [])).catch(() => {});
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!loaded.current) return;
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({ f, here, step }));
    } catch {}
  }, [f, here, step]);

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

  const cur = STEPS[step];
  const filled = { type: !!f.type, name: !!f.name.trim(), location: !!here || !!f.location.trim(), difficulty: !!f.difficulty, photos: f.photos.length > 0, description: !!f.description.trim() }[cur.id];
  const goTo = (k) => {
    setError('');
    setStep(k);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const back = () => (step > 0 && !sent ? goTo(step - 1) : navBack(router));

  function next(e) {
    e.preventDefault();
    if (busy || uploading || (!filled && !cur.skip)) return;
    // קישור מגוגל מפות, או קואורדינטות
    if (cur.id === 'location' && !here && !/goo\.gl|google\.|^\s*-?\d+\.\d+\s*,/.test(f.location)) return setError('זה לא נראה כמו קישור מגוגל מפות. נסו להעתיק אותו שוב.');
    if (step < STEPS.length - 1) return goTo(step + 1);
    send();
    return undefined;
  }

  async function send() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, ...(here ? { lat: here.lat, lng: here.lng } : null) }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setList(d.list || []);
      setSent(true);
      setStep(0);
      setF(EMPTY);
      setHere(null);
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (/מיקום|קישור/.test(err.message || '')) setStep(2); // השרת לא זיהה את המיקום – חוזרים לשלב שלו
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
        <button type="button" style={st.back} onClick={back} aria-label={step > 0 && !sent ? 'לשלב הקודם' : 'חזרה'}>›</button>
        <span style={st.h1}>להציע מקום חדש</span>
        {sent ? null : <span style={st.count}>שלב {step + 1} מתוך {STEPS.length}</span>}
      </header>
      {sent ? null : (
        <div style={st.bar} role="progressbar" aria-label="התקדמות בהצעה" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
          {STEPS.map((x, i) => (
            <span key={x.id} style={{ ...st.seg, background: i <= step ? '#E8782A' : '#EADFD0' }} />
          ))}
        </div>
      )}

      {sent ? (
        <section style={{ ...st.box, justifyItems: 'center', textAlign: 'center' }} role="status">
          <img src="/phoenix-pin-2.png" alt="" style={{ width: 84, height: 84, objectFit: 'contain' }} />
          <b style={{ fontSize: 20 }}>תודה! ההצעה נשלחה</b>
          <span style={st.lead}>נבדוק את המקום. אם הוא מתאים, הוא יצטרף להרפתקאות של כולם, ואתם תקבלו הודעה ו-50 מטבעות. המצב שלו מופיע כאן למטה.</span>
          <button type="button" style={st.primary} onClick={() => setSent(false)}>להציע עוד מקום</button>
        </section>
      ) : (
        <form style={st.form} onSubmit={next} noValidate>
          <div key={cur.id} className="thv-sugIn" style={st.step}>
            <h1 style={st.title}>{cur.title}</h1>

            {cur.id === 'type' ? (
              <div style={st.types} role="radiogroup" aria-label={cur.title}>
                {PICK_TYPES.map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={f.type === v} style={{ ...st.typeBtn, ...(f.type === v ? st.chipOn : null) }} onClick={() => set('type', v)}>
                    <Icon name={typeIcon(v)} size={34} />
                    {v}
                  </button>
                ))}
              </div>
            ) : null}

            {cur.id === 'name' ? (
              <>
                <input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} aria-label="שם המקום" placeholder="למשל: עין תאו" autoFocus enterKeyHint="next" style={{ ...st.input, fontSize: 19, padding: '16px' }} />
                <small style={st.hint}>אין לו שם? כתבו איך אתם קוראים לו.</small>
              </>
            ) : null}

            {cur.id === 'location' ? (
              here ? (
                <p style={st.ok}>
                  <span style={{ flex: 1 }}>המיקום שלך נקלט (דיוק של כ-{here.accuracy} מטר)</span>
                  <button type="button" style={st.x} onClick={() => setHere(null)} aria-label="ביטול המיקום">✕</button>
                </p>
              ) : (
                <>
                  <button type="button" style={st.soft} disabled={locating} onClick={locate}>
                    <Icon name="locate" size={18} /> {locating ? 'מאתרים...' : 'אני נמצא שם עכשיו'}
                  </button>
                  <span style={st.or}>או</span>
                  <input value={f.location} onChange={(e) => set('location', e.target.value)} maxLength={500} placeholder="קישור מגוגל מפות" aria-label="קישור מגוגל מפות" inputMode="url" dir={f.location ? 'ltr' : 'rtl'} style={st.input} />
                  <small style={st.hint}>בגוגל מפות: לוחצים על המקום, &quot;שיתוף&quot;, &quot;העתקת קישור&quot;, ומדביקים כאן.</small>
                </>
              )
            ) : null}

            {cur.id === 'difficulty' ? (
              <div style={{ display: 'grid', gap: 10 }} role="radiogroup" aria-label={cur.title}>
                {LEVELS.map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={f.difficulty === v} style={{ ...st.level, ...(f.difficulty === v ? st.chipOn : null) }} onClick={() => set('difficulty', f.difficulty === v ? '' : v)}>
                    <b style={{ fontSize: 17 }}>{v}</b>
                    <small style={st.hint}>{LEVEL_TEXT[v]}</small>
                  </button>
                ))}
              </div>
            ) : null}

            {cur.id === 'photos' ? (
              <>
                <PhotoAdd photos={f.photos} onChange={(v) => set('photos', v)} onBusy={setUploading} max={4} label="הוספת תמונות" />
                <small style={st.hint}>עד 4 תמונות שצילמתם. אם נוסיף את המקום, הן עשויות להופיע בו לכל המטיילים.</small>
              </>
            ) : null}

            {cur.id === 'description' ? (
              <textarea value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={1000} rows={7} aria-label="תיאור המקום" placeholder="מה יש שם, איך מגיעים, מתי הכי יפה" style={{ ...st.input, resize: 'vertical', lineHeight: 1.5 }} />
            ) : null}

            {error ? <p role="alert" style={st.err}>{error}</p> : null}
          </div>
          <div style={st.foot}>
            <button type="submit" style={{ ...st.primary, opacity: busy || uploading || (!filled && !cur.skip) ? 0.45 : 1 }} disabled={busy || uploading || (!filled && !cur.skip)}>
              {busy ? 'שולחים...' : uploading ? 'מעלים תמונה...' : step === STEPS.length - 1 ? 'שליחת ההצעה' : filled ? 'הבא' : cur.skip ? 'להמשיך בלי זה' : 'הבא'}
            </button>
          </div>
          <style>{`.thv-sugIn { animation: thvSugIn .3s ease-out both; }
            @keyframes thvSugIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
            @media (prefers-reduced-motion: reduce) { .thv-sugIn { animation: none; } }`}</style>
        </form>
      )}

      {/* ההצעות הקודמות – רק בהתחלה ואחרי שליחה, כדי לא להפריע באמצע */}
      {list.length && (sent || step === 0) ? (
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

const st = {
  page: { minHeight: '100dvh', maxWidth: 520, margin: '0 auto', boxSizing: 'border-box', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px calc(32px + env(safe-area-inset-bottom, 0px))', display: 'grid', gap: 16, alignContent: 'start', background: '#FBF8F3', color: '#1F2A33', fontFamily: '"Rubik", system-ui, sans-serif' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 44, height: 44, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: 'inherit', flex: '0 0 auto' },
  h1: { flex: 1, fontSize: 17, fontWeight: 800 },
  count: { color: '#6B6157', fontSize: 14, fontWeight: 600 },
  bar: { display: 'grid', gridAutoFlow: 'column', gridAutoColumns: '1fr', gap: 5 },
  seg: { height: 8, borderRadius: 99, transition: 'background .3s ease' },
  form: { display: 'grid', gap: 22 },
  step: { display: 'grid', gap: 14, alignContent: 'start', minHeight: 'min(46dvh, 380px)', paddingTop: 10 },
  title: { margin: 0, fontSize: 26, fontWeight: 900, lineHeight: 1.2, textWrap: 'balance' },
  types: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 },
  typeBtn: { minHeight: 116, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 8, borderRadius: 20, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', fontWeight: 800, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit' },
  level: { minHeight: 68, display: 'grid', gap: 2, alignContent: 'center', padding: '10px 16px', borderRadius: 18, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', textAlign: 'start', cursor: 'pointer', fontFamily: 'inherit' },
  or: { textAlign: 'center', color: '#6B6157', fontSize: 15 },
  foot: { position: 'sticky', bottom: 0, margin: '0 -16px', padding: '10px 16px calc(12px + env(safe-area-inset-bottom, 0px))', background: 'linear-gradient(to top, #FBF8F3 82%, rgba(251,248,243,0))' },
  h2: { margin: 0, fontSize: 18, fontWeight: 800 },
  lead: { margin: 0, color: '#6B6157', fontSize: 15, lineHeight: 1.5 },
  box: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 22, padding: 16, display: 'grid', gap: 18 },
  input: { font: 'inherit', fontSize: 16, fontWeight: 400, padding: '12px 14px', borderRadius: 14, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', width: '100%', boxSizing: 'border-box' },
  hint: { color: '#6B6157', fontSize: 14, lineHeight: 1.45 },
  chipOn: { borderColor: '#E8782A', background: '#FFF4EA', color: '#B4561B' },
  soft: { minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  ok: { margin: 0, display: 'flex', alignItems: 'center', background: '#E6F6EE', color: '#17784F', borderRadius: 14, padding: '2px 14px', fontWeight: 700, fontSize: 15 },
  x: { width: 44, height: 44, border: 0, background: 'none', color: 'inherit', fontSize: 16, cursor: 'pointer', flex: '0 0 auto' },
  err: { margin: 0, color: '#B3261E', fontSize: 15, lineHeight: 1.45 },
  primary: { minHeight: 54, width: '100%', border: 0, borderRadius: 16, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  item: { display: 'flex', alignItems: 'center', gap: 8, minHeight: 60, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: '6px 14px', boxSizing: 'border-box' },
  state: { borderRadius: 99, padding: '5px 10px', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' },
  drop: { minHeight: 44, border: 0, background: 'none', color: '#B3261E', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' },
};
