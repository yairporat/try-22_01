'use client';

// מסך הניהול: כניסה בסיסמה, ואז עריכה של המקומות, ההרפתקאות, הטקסטים והתמונות באתר, והמלצות המטיילים.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { arrivalOf, baseRadius, missingSpot, reachesParking, walkMeters } from '../../lib/arrival';
import PersonalAdmin from '../../components/PersonalAdmin';
import PersonalSent from '../../components/PersonalSent';
import { useRouter } from '../../lib/slideRouter';
import { REGIONS, LEVELS, TYPES, PICK_TYPES } from '../../lib/adventure';
import SuggestionsAdmin from '../../components/SuggestionsAdmin';
import { TEXTS } from '../../lib/texts';
import { useSite } from '../../components/Site';
import { adjustCoins, loadWallet } from '../../lib/profile';
import { AREAS } from '../../lib/regions';
import { readPlaceText } from '../../lib/placeText';
import { thumb } from '../../lib/img';
import { usePhotoQueue } from '../../lib/photoQueue';
import { PendingPhoto } from '../../components/PhotoAdd';
import { SCORE_CRITERIA, scoreAverage } from '../../lib/scores';
import AdminDashboard from '../../components/AdminDashboard';

export default function AdminPage() {
  return (
    <Suspense>
      <Admin />
    </Suspense>
  );
}

const api = async (url, opts = {}) => {
  const res = await fetch(url, {
    cache: 'no-store',
    ...opts,
    headers: opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json', ...opts.headers } : opts.headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'משהו השתבש');
  return data;
};

const TABS = [
  { id: 'dash', label: 'סקירה' },
  { id: 'places', label: 'מקומות' },
  { id: 'suggest', label: 'הצעות למקומות' },
  { id: 'adventures', label: 'הרפתקאות' },
  { id: 'texts', label: 'טקסטים ותמונות' },
  { id: 'users', label: 'משתמשים' },
  { id: 'sent', label: 'הרפתקאות ששלחתי' },
  { id: 'quest', label: 'מסע' },
  { id: 'reviews', label: 'דירוגים' },
  { id: 'learning', label: 'מה למדנו' },
  { id: 'tools', label: 'כלי בדיקה' },
];

function Admin() {
  const router = useRouter();
  const params = useSearchParams();
  const site = useSite();
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState(params.get('tab') || 'dash');
  const [toast, setToast] = useState('');

  const loadMe = useCallback(() => api('/api/admin/me').then(setMe).catch(() => setMe({ admin: false, enabled: true })), []);
  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  if (!me) return <main dir="rtl" style={st.page}><p style={st.muted}>טוען...</p></main>;
  if (!me.admin) return <Login enabled={me.enabled} me={me} onDone={() => { loadMe(); site.refresh(); }} />;

  return (
    <main dir="rtl" style={st.page}>
      <header style={st.header}>
        <div>
          <h1 style={st.h1}>ניהול האתר</h1>
          <p style={st.muted}>
            {me.storage === 'supabase' ? '✅ השינויים נשמרים ב-Supabase' : me.storage === 'local' ? '💻 השינויים נשמרים במחשב (תיקיית data/admin)' : '⚠️ השינויים לא יישמרו לאורך זמן'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" style={st.ghostSm} onClick={() => router.push('/')}>לאתר</button>
          <button
            type="button"
            style={st.ghostSm}
            onClick={async () => {
              await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
              site.refresh();
              loadMe();
            }}
          >
            יציאה
          </button>
        </div>
      </header>

      {me.supabaseProblem && me.storage !== 'supabase' && (
        <div style={st.warn}>⚠️ Supabase לא מחובר: {me.supabaseProblem}. מתקנים ב-Vercel (Environment Variables) ולוחצים Redeploy.</div>
      )}

      {me.storage === 'temporary' && (
        <div style={st.warn}>
          האתר באוויר ועוד לא מחובר ל-Supabase, ולכן שינויים ייעלמו אחרי זמן קצר. ב-Vercel מוסיפים את SUPABASE_URL ו-SUPABASE_SERVICE_ROLE_KEY ומריצים ב-Supabase את הקובץ supabase/migrations/003_admin_and_public_reviews.sql.
        </div>
      )}

      {!me.imported && <ImportBanner onDone={(r) => { notify(`הועברו ${r.places} מקומות ו-${r.adventures} הרפתקאות`); loadMe(); }} />}

      <div style={st.editRow}>
        <span>עריכת טקסטים ישירות על המסכים</span>
        <button type="button" style={{ ...st.toggle, ...(site.editMode ? st.toggleOn : null) }} aria-pressed={site.editMode} onClick={() => site.setEditMode(!site.editMode)}>
          {site.editMode ? 'פעיל' : 'כבוי'}
        </button>
      </div>

      <nav style={st.tabs} role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} style={{ ...st.tab, ...(tab === t.id ? st.tabOn : null) }} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'dash' && <AdminDashboard />}
      {tab === 'places' && <PlacesTab imported={me.imported} notify={notify} />}
      {tab === 'suggest' && <SuggestionsAdmin imported={me.imported} notify={notify} Form={PlaceForm} empty={EMPTY_PLACE} />}
      {tab === 'adventures' && <AdventuresTab imported={me.imported} notify={notify} />}
      {tab === 'texts' && <TextsTab notify={notify} />}
      {tab === 'users' && <UsersTab notify={notify} />}
      {tab === 'sent' && <PersonalSent notify={notify} onSend={() => setTab('users')} />}
      {tab === 'quest' && <QuestTab notify={notify} />}
      {tab === 'learning' && <LearningTab />}
      {tab === 'reviews' && <ReviewsTab notify={notify} />}
      {tab === 'tools' && <ToolsTab notify={notify} />}

      {toast && <div style={st.toast} role="status">{toast}</div>}
    </main>
  );
}

// ---------------- כניסה ----------------
function Login({ enabled, me = {}, onDone }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <main dir="rtl" style={{ ...st.page, justifyContent: 'center', minHeight: '100dvh' }}>
      <form onSubmit={submit} style={st.loginBox}>
        <img src="/phoenix-pin-2.png" alt="" style={{ height: 80, justifySelf: 'center' }} />
        <h1 style={{ ...st.h1, textAlign: 'center' }}>כניסת מנהל</h1>
        {!enabled && (
          <div style={st.warn}>
            <span>כדי להפעיל כניסת מנהל מגדירים ב-Vercel משתנה סביבה בשם ADMIN_PASSWORD עם הסיסמה שתבחרו, ופורסים מחדש.</span>
            <small dir="ltr" style={{ fontFamily: 'monospace', textAlign: 'left' }}>
              env: {me.env} · branch: {me.branch || '-'} · password: {me.hasPassword ? 'set (too short?)' : 'missing'} · supabase: {me.hasSupabase ? 'yes' : 'no'}
            </small>
          </div>
        )}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="סיסמה" style={st.input} autoFocus autoComplete="current-password" aria-label="סיסמה" />
        {error && <p style={st.err}>{error}</p>}
        <button type="submit" style={st.primary} disabled={busy || !password}>
          {busy ? 'נכנסים...' : 'כניסה'}
        </button>
        <a href="/" style={{ ...st.link, justifySelf: 'center' }}>חזרה לאתר</a>
      </form>
    </main>
  );
}

function ImportBanner({ onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div style={st.info}>
      <b>שלב ראשון: העברת המקומות לעריכה באתר</b>
      <span>כרגע המקומות וההרפתקאות נקראים מהטבלה. לחיצה אחת מעתיקה את כולם לכאן, ומאז עורכים ומוסיפים ישירות מהמסך הזה (הטבלה לא תשמש יותר).</span>
      {error && <span style={st.err}>{error}</span>}
      <button
        type="button"
        style={st.primary}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            onDone(await api('/api/admin/import', { method: 'POST' }));
          } catch (e) {
            setError(e.message);
          }
          setBusy(false);
        }}
      >
        {busy ? 'מעבירים...' : 'העברת המקומות וההרפתקאות'}
      </button>
    </div>
  );
}

// ---------------- תמונה: העלאה מהטלפון או קישור ----------------
// מקטינים בדפדפן לפני ההעלאה (עד 1600 פיקסלים), כדי שתמונות מהמצלמה יעלו מהר
async function shrink(file) {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

async function sendImage(file) {
  const fd = new FormData();
  fd.append('file', file);
  return (await api('/api/admin/upload', { method: 'POST', body: fd })).url;
}

function ImageField({ value, onChange, label = 'תמונה' }) {
  const { pending, add, error } = usePhotoQueue({ prepare: shrink, send: sendImage, onAdd: (urls) => onChange(urls[urls.length - 1]) });
  const busy = pending.length > 0;
  const shown = pending[0]?.src || thumb(value, 256);
  return (
    <div style={st.field}>
      <span style={st.label}>{label}</span>
      <div style={st.imgRow}>
        <span style={{ ...st.imgPrev, ...(shown ? { backgroundImage: `url(${shown})` } : null) }}>{shown ? null : '🖼️'}</span>
        <div style={{ display: 'grid', gap: 6, flex: 1, minWidth: 0 }}>
          <label style={{ ...st.ghostSm, textAlign: 'center', opacity: busy ? 0.5 : 1 }}>
            {busy ? 'מעלים...' : '⬆️ העלאת תמונה'}
            <input
              type="file"
              accept="image/*"
              hidden
              disabled={busy}
              onChange={(e) => {
                const files = [...e.target.files].slice(0, 1);
                e.target.value = '';
                add(files);
              }}
            />
          </label>
          <input value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="או קישור לתמונה" style={{ ...st.input, fontSize: 13, padding: 8 }} dir="ltr" />
        </div>
        {value ? <button type="button" style={st.x} onClick={() => onChange('')} aria-label="הסרת התמונה">✕</button> : null}
      </div>
      {error && <span style={st.err}>{error}</span>}
    </div>
  );
}

// כל התמונות של המקום ביחד: בוחרים כמה תמונות בבת אחת, והראשונה ברשימה היא התמונה הראשית.
// ⭐ על תמונה – הופכת אותה לראשית. ✕ – מוחקת.
function PhotosField({ value, onChange, onBusy }) {
  const list = value || [];
  const cur = useRef(list); // הרשימה העדכנית, גם באמצע ההעלאה
  cur.current = list;
  // מופיעות מיד ועולות ברקע, בסדר שנבחרו (lib/photoQueue.js)
  const { pending, add, drop, error } = usePhotoQueue({
    prepare: shrink,
    send: sendImage,
    onBusy,
    onAdd: (urls) => {
      cur.current = [...cur.current, ...urls];
      onChange(cur.current);
    },
  });
  const makeMain = (i) => onChange([list[i], ...list.filter((_, j) => j !== i)]);
  return (
    <div style={st.field}>
      <span style={st.label}>תמונות</span>
      <small style={st.muted}>אפשר לבחור כמה תמונות בבת אחת. התמונה עם ⭐ היא הראשית – לחצו על ☆ בתמונה אחרת כדי להחליף.</small>
      <div style={st.gallery}>
        {list.map((src, i) => (
          <span key={src + i} style={{ ...st.photo, backgroundImage: `url(${thumb(src, 256)})`, ...(i === 0 ? st.photoMain : null) }}>
            <button type="button" style={st.galX} onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="מחיקת התמונה">✕</button>
            <button
              type="button"
              style={{ ...st.star, ...(i === 0 ? st.starOn : null) }}
              onClick={() => i !== 0 && makeMain(i)}
              aria-label={i === 0 ? 'התמונה הראשית' : 'לקבוע כתמונה ראשית'}
              aria-pressed={i === 0}
            >
              {i === 0 ? '⭐ ראשית' : '☆'}
            </button>
          </span>
        ))}
        {pending.map((x) => (
          <PendingPhoto key={x.id} src={x.src} style={st.photo} xStyle={st.galX} onDrop={() => drop(x.id)} />
        ))}
        <label style={{ ...st.galAdd, width: 96, height: 96, fontSize: 26 }}>
          +
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={async (e) => {
              const files = [...(e.target.files || [])];
              e.target.value = '';
              if (files.length) add(files);
            }}
          />
        </label>
      </div>
      {error && <span style={st.err}>{error}</span>}
    </div>
  );
}

// ---------------- מקומות ----------------
const EMPTY_PLACE = { name: '', region: REGIONS[0], type: TYPES[0], difficulty: LEVELS[0], visitMinutes: 60, description: '', location: '', image: '', gallery: [], hours: '', parking: '', tips: '', equipment: '', directions: '', season: '', notes: '', spotLocation: '', radius: '', recommended: false, hidden: false, wayStop: false, roads: '', subregion: '', needsMore: false };

// רדיוס האימות הכללי: כמה קרוב למעיין / לתצפית צריך להיות. מקום עם רדיוס משלו – לפי מה שכתוב בו
function ArrivalRadius({ notify }) {
  const site = useSite();
  const saved = String(baseRadius(site.t('arrival.radius')));
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  useEffect(() => setV(saved), [saved]);
  const n = Math.round(Number(v));
  const ok = n >= 20 && n <= 2000;
  return (
    <div style={{ ...st.reviewItem, display: 'grid', gap: 8 }}>
      <b>רדיוס האימות לכל המקומות</b>
      <span style={st.muted}>כמה מטרים מהמעיין או מהתצפית אפשר לאמת הגעה. לכל מקום אפשר לקבוע רדיוס אחר בעריכה שלו.</span>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="number" min="20" max="2000" step="10" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} style={{ ...st.input, width: 110 }} aria-label="רדיוס האימות במטרים" />
        <span>מטר</span>
        <button
          type="button"
          style={{ ...st.saveSm, marginInlineStart: 'auto', opacity: ok && !busy && String(n) !== saved ? 1 : 0.5 }}
          disabled={!ok || busy || String(n) === saved}
          onClick={async () => {
            setBusy(true);
            try {
              await api('/api/admin/texts', { method: 'POST', body: JSON.stringify({ key: 'arrival.radius', value: String(n) }) });
              await site.refresh();
              notify(`רדיוס האימות עכשיו ${n} מטר`);
            } catch (e) {
              notify(e.message);
            }
            setBusy(false);
          }}
        >
          שמירה
        </button>
      </div>
      {!ok ? <span style={{ ...st.muted, color: '#C0392B' }}>בין 20 ל-2000 מטר</span> : n < 50 ? <span style={{ ...st.muted, color: '#A8430C' }}>GPS של טלפון טועה לפעמים ב-20 עד 50 מטר, אז רדיוס קטן כזה עלול לחסום מי שכן הגיע.</span> : null}
    </div>
  );
}

function PlacesTab({ imported, notify }) {
  const [places, setPlaces] = useState(null);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const load = () => api('/api/admin/places').then((d) => setPlaces(d.places)).catch(() => setPlaces([]));
  useEffect(() => {
    load();
  }, [imported]);

  const [onlyMissing, setOnlyMissing] = useState(false); // רק מקומות בלי נקודה מדויקת
  const missing = useMemo(() => (places || []).filter(missingSpot).length, [places]);
  const shown = useMemo(() => (places || []).filter((p) => (!onlyMissing || missingSpot(p)) && (!q || p.name.includes(q) || p.region.includes(q) || p.type.includes(q))), [places, q, onlyMissing]);

  if (editing) {
    return (
      <PlaceForm
        key={editing.id || 'new'}
        place={editing}
        onCancel={() => setEditing(null)}
        draft={!editing.id}
        onOpen={(id) => {
          const p = (places || []).find((x) => x.id === id);
          if (p) setEditing({ ...EMPTY_PLACE, ...p, radius: p.radius || '' });
        }}
        onSaved={(msg, place, more) => {
          notify(msg);
          if (!more) setEditing(null);
          load();
        }}
      />
    );
  }

  return (
    <section style={st.section}>
      <div style={st.toolbar}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש מקום" style={{ ...st.input, flex: 1 }} aria-label="חיפוש מקום" />
        <button type="button" style={st.add} disabled={!imported} onClick={() => setEditing({ ...EMPTY_PLACE })}>+ מקום חדש</button>
      </div>
      {missing || onlyMissing ? (
        <div style={{ ...st.warn, display: 'grid', gap: 8 }}>
          <span>מקומות בלי נקודה מדויקת (המעיין או התצפית): {missing}. ההגעה אליהם מאומתת לפי החניה.</span>
          <button type="button" style={st.ghostSm} aria-pressed={onlyMissing} onClick={() => setOnlyMissing(!onlyMissing)}>
            {onlyMissing ? 'להציג את כל המקומות' : 'להציג רק אותם'}
          </button>
        </div>
      ) : null}
      <ArrivalRadius notify={notify} />
      {!imported && <p style={st.muted}>כדי להוסיף ולערוך מקומות, קודם מעבירים אותם לעריכה באתר (הכפתור למעלה).</p>}
      {places === null ? (
        <p style={st.muted}>טוען...</p>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
        {/* מחולק לפי אזורים (לחיצה על אזור פותחת / סוגרת) */}
        {[...REGIONS, ...[...new Set(shown.map((p) => p.region))].filter((r) => !REGIONS.includes(r))].map((region) => {
          const inRegion = shown.filter((p) => p.region === region);
          if (!inRegion.length) return null;
          return (
        <details key={region} open={!!q || onlyMissing} style={st.group}>
          <summary style={st.groupSum}>{region || 'בלי אזור'} <small style={st.muted}>({inRegion.length})</small></summary>
        <ul style={{ ...st.list, marginTop: 10 }}>
          {inRegion.map((p) => (
            <li key={p.id}>
              <button type="button" style={st.row} disabled={!imported} onClick={() => setEditing({ ...EMPTY_PLACE, ...p, radius: p.radius || '' })}>
                <span style={{ ...st.thumb, ...(p.image ? { backgroundImage: `url(${p.image})` } : null) }}>{p.image ? null : '📍'}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                  <b>{p.name}</b>
                  <small style={st.muted}>{p.region} · {p.type} · {p.difficulty} · {p.visitMinutes} דק'</small>
                </span>
                {p.hidden && <span style={st.badgeGray}>מוסתר</span>}
                {p.recommended && <span style={st.badge}>מומלץ</span>}
                {scoreAverage(p.scores) ? <span style={st.badgeGray}>⭐ {scoreAverage(p.scores).toFixed(1)}</span> : null}
                {p.wayStop && <span style={st.badge}>🛣️ בדרך</span>}
                {p.needsMore && <span style={st.badgeGray}>+ עוד תחנה</span>}
                {typeof p.lat !== 'number' && <span style={st.badgeWarn} title="אין מיקום מדויק">אין מיקום</span>}
                {reachesParking(p) && <span style={st.badgeWarn}>אימות מהחניה</span>}
                {typeof p.lat === 'number' && missingSpot(p) && <span style={st.badgeWarn}>חסרה נקודה</span>}
              </button>
            </li>
          ))}
        </ul>
        </details>
          );
        })}
        </div>
      )}
    </section>
  );
}

// דירוג פנימי (רק למנהל): 10 קריטריונים, 1–5. לחיצה על אותו מספר שוב – מבטלת
function ScoresField({ value, onChange }) {
  const avg = scoreAverage(value);
  return (
    <fieldset style={st.scores}>
      <legend style={{ fontWeight: 800, padding: '0 6px' }}>דירוג המקום (רק אתה רואה · 5 = הכי טוב){avg ? ` · ממוצע ${avg.toFixed(1)}` : ''}</legend>
      {SCORE_CRITERIA.map(({ key, label }) => (
        <div key={key} style={st.scoreRow}>
          <span style={{ flex: 1, fontSize: 14 }}>{label}</span>
          <div role="radiogroup" aria-label={label} style={{ display: 'flex', gap: 4 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={value[key] === n}
                aria-label={`${label}: ${n}`}
                onClick={() => {
                  const next = { ...value };
                  if (next[key] === n) delete next[key];
                  else next[key] = n;
                  onChange(next);
                }}
                style={{ ...st.scoreBtn, ...(value[key] >= n ? st.scoreOn : null) }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

const DRAFT = 'thv-admin-place-draft'; // מקום חדש שעוד לא נשמר – נשאר בטלפון גם אם יוצאים לגוגל מפות
const readDraft = () => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT));
    return d && (d.name || d.location || d.description || d.image) ? d : null;
  } catch {
    return null;
  }
};
const clearDraft = () => {
  try {
    localStorage.removeItem(DRAFT);
  } catch {}
};
const TIME_OF = { 'מעיין': 60, 'תצפית': 60, 'מסלול': 120, 'היסטוריה': 90 }; // זמן ביקור רגיל לפי סוג, עד שמשנים
const TIMES = [30, 45, 60, 90, 120, 180];
const minutesText = (m) => (m < 60 ? `${m} דק'` : m === 60 ? 'שעה' : m === 90 ? 'שעה וחצי' : m === 120 ? 'שעתיים' : `${m / 60} שעות`);
const FILLED = { name: 'שם', location: 'חניה', spotLocation: 'המקום עצמו', type: 'סוג', difficulty: 'קושי', visitMinutes: 'זמן', description: 'תיאור', directions: 'איך מגיעים', parking: 'פרטי חניה', hours: 'שעות', equipment: 'ציוד', season: 'עונה', tips: 'חשוב לדעת', notes: 'הערות' };
const MORE = ['hours', 'parking', 'tips', 'equipment', 'season', 'notes', 'radius', 'roads'];

function Picks({ label, options, value, onPick, text = (v) => v }) {
  return (
    <div style={st.field}>
      <span style={st.label}>{label}</span>
      <div role="radiogroup" aria-label={label} style={{ ...st.picks, gridTemplateColumns: `repeat(${options.length === 4 ? 2 : 3}, minmax(0, 1fr))` }}>
        {options.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} style={{ ...st.pick, ...(value === v ? st.pickOn : null) }} onClick={() => onPick(v)}>
            {text(v)}
          </button>
        ))}
      </div>
    </div>
  );
}

// מדביקים את כל הטקסט על המקום, והפרטים מתחלקים לשדות (lib/placeText.js)
function PasteBox({ onRead }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const read = (v) => {
    const got = onRead(v);
    setMsg(got.length ? `מילאנו: ${got.join(', ')}. כדאי לעבור על הפרטים.` : 'לא מצאנו כאן פרטים. אפשר למלא ידנית למטה.');
    if (got.length) setText('');
  };
  async function fromClipboard() {
    try {
      const v = await navigator.clipboard.readText();
      if (v.trim()) read(v);
      else setMsg('אין טקסט מועתק.');
    } catch {
      setMsg('הטלפון לא אישר להדביק. אפשר להדביק בתיבה כאן.');
    }
  }
  return (
    <div style={st.info}>
      <b>יש לכם כבר טקסט על המקום?</b>
      <span>מדביקים את הכול יחד, עם הקישורים, והפרטים מתמלאים לבד.</span>
      <button type="button" style={{ ...st.saveSm, padding: '11px 16px', fontSize: 15 }} onClick={fromClipboard}>הדבקת הטקסט שהעתקתי</button>
      <textarea
        value={text}
        rows={2}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const v = e.clipboardData?.getData('text');
          if (!v?.trim()) return;
          e.preventDefault();
          read(v);
        }}
        placeholder="או להדביק כאן"
        aria-label="טקסט על המקום"
        style={st.input}
      />
      {text.trim() ? <button type="button" style={st.ghostSm} onClick={() => read(text)}>למלא מהטקסט</button> : null}
      {msg ? <span role="status" style={{ fontWeight: 600 }}>{msg}</span> : null}
    </div>
  );
}

// קישור מיקום: בודקים אותו מיד, ואפשר גם "אני כאן עכשיו"
function PointField({ label, hint, value, point, checking, onChange }) {
  const [gps, setGps] = useState('');
  const here = () => {
    setGps('מאתרים...');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setGps(coords.accuracy > 60 ? `הדיוק כרגע כ-${Math.round(coords.accuracy)} מטר. כדאי לנסות שוב בשטח פתוח.` : '');
        onChange(`${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`);
      },
      () => setGps('לא הצלחנו לאתר. בודקים שהמיקום מאושר לאתר.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };
  return (
    <div style={st.field}>
      <Field label={label}>
        <input value={value || ''} onChange={(e) => onChange(e.target.value)} style={st.input} dir="ltr" placeholder="https://maps.app.goo.gl/..." />
      </Field>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" style={st.ghostSm} onClick={here}>אני כאן עכשיו</button>
        {value ? (
          checking ? (
            <span style={st.muted}>בודקים...</span>
          ) : point ? (
            <span style={{ ...st.muted, color: '#17784F', fontWeight: 700 }}>
              המיקום זוהה ·{' '}
              <a href={`https://www.google.com/maps?q=${point.lat},${point.lng}`} target="_blank" rel="noreferrer" style={{ color: '#1E6FD9' }}>לראות במפה</a>
            </span>
          ) : (
            <span style={{ ...st.muted, color: '#C0392B', fontWeight: 700 }}>לא זיהינו מיקום. מעתיקים קישור שיתוף מגוגל מפות.</span>
          )
        ) : (
          <span style={st.muted}>{hint}</span>
        )}
      </div>
      {gps ? <span role="status" style={st.muted}>{gps}</span> : null}
    </div>
  );
}

function PlaceForm({ place, onCancel, onSaved, draft = false, onOpen }) {
  const isNew = !place.id;
  const [resumed, setResumed] = useState(false);
  const [p, setP] = useState(place);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [checking, setChecking] = useState(false);
  const [near, setNear] = useState([]); // מקומות קיימים שנראים כמו המקום הזה
  const [round, setRound] = useState(0); // "שמירה והוספת עוד": מתחילים טופס נקי
  const touched = useRef({}); // מה שהמנהל בחר בעצמו לא מוחלף אוטומטית
  const seen = useRef(place.id || typeof place.lat === 'number' ? `${place.location || ''}|${place.spotLocation || ''}` : '|');
  const failed = useRef(false); // הבדיקה עצמה נכשלה (אין רשת): השרת יבדוק שוב בשמירה
  const put = (patch) => {
    setError('');
    setP((x) => ({ ...x, ...patch }));
  };
  const set = (k) => (e) => put({ [k]: e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const base = useSite().t('arrival.radius'); // רדיוס האימות הכללי

  useEffect(() => {
    const d = draft && readDraft();
    if (!d) return;
    const { touched: t, ...rest } = d;
    touched.current = t || {};
    setP((x) => ({ ...x, ...rest }));
    setResumed(true);
  }, [draft]);
  useEffect(() => {
    if (!draft) return undefined;
    const t = setTimeout(() => {
      try {
        if (p.name || p.location || p.description || p.image) localStorage.setItem(DRAFT, JSON.stringify({ ...p, touched: touched.current }));
      } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [p, draft]);

  // בודקים את הקישורים ברגע שהם מודבקים: מיקום, אזור, ומקומות דומים שכבר קיימים
  useEffect(() => {
    const now = `${p.location || ''}|${p.spotLocation || ''}`;
    const moved = now !== seen.current;
    if (!moved) setChecking(false);
    if (!moved && !isNew) return undefined;
    if (!p.location && !p.spotLocation && !p.name) return undefined;
    let alive = true;
    if (moved) setChecking(true);
    const t = setTimeout(async () => {
      try {
        const d = await api('/api/admin/places/check', { method: 'POST', body: JSON.stringify({ id: p.id, name: p.name, location: p.location, spotLocation: p.spotLocation }) });
        if (!alive) return;
        failed.current = false;
        setNear(d.near || []);
        if (moved) {
          seen.current = now;
          put({
            lat: d.at?.lat, lng: d.at?.lng, spotLat: d.spot?.lat, spotLng: d.spot?.lng,
            ...(d.region && REGIONS.includes(d.region) && !touched.current.region ? { region: d.region } : null),
          });
        }
      } catch {
        failed.current = true;
      }
      if (alive) setChecking(false);
    }, 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [p.location, p.spotLocation, p.name, p.id, isNew]);

  function pickType(type) {
    touched.current.type = true;
    put({ type, ...(isNew && !touched.current.visitMinutes ? { visitMinutes: TIME_OF[type] || 60 } : null) });
  }

  function read(text) {
    const got = readPlaceText(text);
    const patch = {};
    for (const [k, v] of Object.entries(got)) {
      const chosen = ['type', 'difficulty', 'visitMinutes'].includes(k);
      if (chosen ? touched.current[k] : p[k]) continue; // לא דורסים מה שכבר מולא
      patch[k] = v;
      if (chosen) touched.current[k] = true;
    }
    if (patch.type && !patch.visitMinutes && !touched.current.visitMinutes) patch.visitMinutes = TIME_OF[patch.type];
    put(patch);
    return Object.keys(FILLED).filter((k) => patch[k] !== undefined && (k !== 'visitMinutes' || got.visitMinutes)).map((k) => FILLED[k]);
  }

  function fresh() {
    clearDraft();
    touched.current = {};
    seen.current = '|';
    setP({ ...EMPTY_PLACE });
    setNear([]);
    setError('');
    setResumed(false);
    setRound((n) => n + 1);
    window.scrollTo({ top: 0 });
  }

  const point = typeof p.lat === 'number' ? { lat: p.lat, lng: p.lng } : null;
  const spot = typeof p.spotLat === 'number' ? { lat: p.spotLat, lng: p.spotLng } : null;
  const photos = [p.image, ...(p.gallery || [])].filter(Boolean);
  const lacks = [!photos.length && 'תמונות', missingSpot(p) && 'נקודה מדויקת', !p.description && 'תיאור', !p.directions && 'איך מגיעים'].filter(Boolean);
  const moreCount = MORE.filter((k) => String(p[k] ?? '').trim()).length + [p.needsMore, p.wayStop, p.recommended, p.hidden, p.walkPath?.length, Object.keys(p.scores || {}).length].filter(Boolean).length;

  async function save(more) {
    if (!p.name.trim()) return setError('חסר שם המקום');
    if (!p.location && !p.spotLocation) return setError('חסר מיקום. מדביקים קישור מגוגל מפות, או לוחצים "אני כאן עכשיו".');
    if (isNew && !point && !spot && !failed.current) return setError('המיקום לא זוהה, ובלי מיקום המקום לא יופיע בהרפתקאות. מדביקים קישור שיתוף מגוגל מפות.');
    setBusy(true);
    setError('');
    try {
      // יש רק את המקום עצמו, בלי חניה: מנווטים אליו
      const body = p.location ? p : { ...p, location: p.spotLocation, lat: p.spotLat, lng: p.spotLng };
      const r = await api('/api/admin/places', { method: 'POST', body: JSON.stringify(body) });
      if (draft) clearDraft();
      const msg = r.missing?.length
        ? `המקום נשמר, אבל חלק מהשדות לא נשמרו (${r.missing.join(', ')}). צריך להריץ ב-Supabase את קובץ ההגדרות החדש (ראו בצ'אט).`
        : r.located
          ? `${p.name} נשמר`
          : 'המקום נשמר, אבל לא זיהינו את המיקום מהקישור. הדביקו קישור שיתוף מגוגל מפות.';
      onSaved(msg, r.place, more);
      if (more) {
        fresh();
        setBusy(false);
      }
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
    return undefined;
  }
  async function remove() {
    setBusy(true);
    try {
      await api(`/api/admin/places?id=${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      onSaved('המקום נמחק');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  const wait = busy || uploading || checking;

  return (
    <section style={st.form} key={round}>
      <div style={st.formHead}>
        <button type="button" style={st.link} onClick={onCancel}>→ חזרה לרשימה</button>
        <h2 style={st.h2}>{isNew ? 'מקום חדש' : p.name}</h2>
      </div>
      {resumed ? (
        <div style={{ ...st.warn, gridTemplateColumns: '1fr auto', alignItems: 'center' }}>
          <span>המשכנו מהמקום שהתחלת ולא שמרת.</span>
          <button type="button" style={st.ghostSm} onClick={fresh}>להתחיל מחדש</button>
        </div>
      ) : null}
      {isNew && draft ? <PasteBox onRead={read} /> : null}
      <Field label="שם המקום"><input value={p.name} onChange={set('name')} style={st.input} /></Field>
      <PhotosField value={photos} onBusy={setUploading} onChange={(list) => put({ image: list[0] || '', gallery: list.slice(1) })} />

      <PointField label="חניה (לכאן מנווטים)" hint="בגוגל מפות: שיתוף, העתקת קישור" value={p.location} point={point} checking={checking} onChange={(location) => put({ location, lat: undefined, lng: undefined })} />
      <PointField label="המקום עצמו: המעיין, התצפית" hint="כאן מאמתים את ההגעה" value={p.spotLocation} point={spot} checking={checking} onChange={(spotLocation) => put({ spotLocation, spotLat: undefined, spotLng: undefined })} />
      <label style={st.check}>
        <input type="checkbox" checked={!!p.atCar} onChange={set('atCar')} /> המקום ליד הרכב, בלי הליכה ובלי ניווט ברגל
      </label>
      {near.length ? (
        <div style={st.warn} role="status">
          <b>אולי המקום כבר קיים:</b>
          {near.map((x) => (
            <span key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ flex: 1 }}>
                {x.name} · {x.region}
                {x.meters !== null && x.meters < 1000 ? ` · ${x.meters} מטר מכאן` : ''}
                {x.hidden ? ' · מוסתר' : ''}
              </span>
              {onOpen && isNew ? <button type="button" style={st.ghostSm} onClick={() => onOpen(x.id)}>לפתוח</button> : null}
            </span>
          ))}
        </div>
      ) : null}
      {reachesParking(p) ? <div style={st.warn}>החניה במרחק {Math.round(walkMeters(p))} מטר מהמקום, אז עם רדיוס כזה אפשר יהיה לאמת כבר מהרכב.</div> : null}

      <Field label="אזור" hint={isNew && !touched.current.region ? (point || spot ? 'נבחר לפי המיקום' : 'ייבחר לבד אחרי שמוסיפים מיקום') : ''}>
        <select
          value={p.region}
          onChange={(e) => {
            touched.current.region = true;
            put({ region: e.target.value });
          }}
          style={st.input}
        >
          {Object.entries(AREAS).map(([area, list]) => (
            <optgroup key={area} label={area}>
              {list.map((r) => <option key={r}>{r}</option>)}
            </optgroup>
          ))}
        </select>
      </Field>
      <Picks label="סוג" options={TYPES.filter((t) => PICK_TYPES.includes(t) || t === place.type)} value={p.type} onPick={pickType} />
      <Picks
        label="רמת קושי"
        options={LEVELS}
        value={p.difficulty}
        onPick={(difficulty) => {
          touched.current.difficulty = true;
          put({ difficulty });
        }}
      />
      <Picks
        label={`זמן ביקור${TIMES.includes(Number(p.visitMinutes)) ? '' : ` (${p.visitMinutes} דק')`}`}
        options={TIMES}
        value={Number(p.visitMinutes)}
        text={minutesText}
        onPick={(visitMinutes) => {
          touched.current.visitMinutes = true;
          put({ visitMinutes });
        }}
      />
      <Field label="על המקום (תיאור)"><textarea value={p.description} onChange={set('description')} rows={5} style={st.input} /></Field>
      <Field label="איך מגיעים"><textarea value={p.directions || ''} onChange={set('directions')} rows={3} style={st.input} /></Field>

      <details style={st.group}>
        <summary style={st.groupSum}>עוד פרטים{moreCount ? ` (${moreCount} מולאו)` : ' (לא חובה)'}</summary>
        <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
          <Field label="שעות פתיחה"><input value={p.hours} onChange={set('hours')} style={st.input} /></Field>
          <Field label="חניה"><textarea value={p.parking} onChange={set('parking')} rows={2} style={st.input} /></Field>
          <Field label="חשוב לדעת (בטיחות, עונה, מזג אוויר)"><textarea value={p.tips} onChange={set('tips')} rows={2} style={st.input} /></Field>
          <Field label="ציוד נדרש"><input value={p.equipment} onChange={set('equipment')} style={st.input} /></Field>
          <Field label="עונה / זמן מומלץ" hint="אם כותבים חודשים (אוקטובר עד נובמבר), המקום יוצע רק בהם"><input value={p.season || ''} onChange={set('season')} style={st.input} placeholder="למשל: אביב, בבוקר מוקדם" /></Field>
          <Field label="הערות נוספות"><textarea value={p.notes || ''} onChange={set('notes')} rows={3} style={st.input} /></Field>
          <div style={st.grid2}>
            <Field label="זמן ביקור מדויק (דקות)">
              <input
                type="number"
                min="5"
                step="5"
                value={p.visitMinutes}
                onChange={(e) => {
                  touched.current.visitMinutes = true;
                  put({ visitMinutes: e.target.value });
                }}
                style={st.input}
                inputMode="numeric"
              />
            </Field>
            <Field label="רדיוס האימות (מטרים)"><input type="number" min="20" step="10" value={p.radius} onChange={set('radius')} placeholder={String(Math.round(arrivalOf({ ...p, radius: null }, base).radius))} style={st.input} inputMode="numeric" /></Field>
          </div>
          <p style={st.muted}>רדיוס ריק = הרדיוס הכללי. {missingSpot(p) ? 'למקום הזה אין עדיין נקודה מדויקת, ולכן הרדיוס נמדד מהחניה.' : p.atCar ? 'נמדד מהחניה.' : 'נמדד מהמקום עצמו.'}</p>
          {!p.atCar ? <WalkPathField value={p.walkPath} onChange={(walkPath) => put({ walkPath })} /> : null}
          <label style={st.check}>
            <input type="checkbox" checked={!!p.needsMore} onChange={set('needsMore')} /> צריך לבוא עם עוד תחנה (לא מוצע לבד)
          </label>
          <div style={st.wayBox}>
            <label style={st.check}><input type="checkbox" checked={!!p.wayStop} onChange={set('wayStop')} /> מתאים לעצירה בדרך</label>
            <small style={st.muted}>האפליקציה מציעה לעצור כאן כשהנסיעה להרפתקה עוברת בסביבה, גם אם המקום לא באזור שנבחר. גם בלי הסימון היא מזהה מקומות שממש על הדרך.</small>
            {p.wayStop && (
              <Field label="על אילו כבישים (למשל: כביש 6, 90)">
                <input value={p.roads || ''} onChange={set('roads')} style={st.input} placeholder="כביש 6, 90" />
              </Field>
            )}
          </div>
          <ScoresField value={p.scores || {}} onChange={(scores) => put({ scores })} />
          <label style={st.check}><input type="checkbox" checked={!!p.recommended} onChange={set('recommended')} /> מומלץ</label>
          <label style={st.check}><input type="checkbox" checked={!!p.hidden} onChange={set('hidden')} /> להסתיר מהמשתמשים (לא מופיע בהרפתקאות – אבל אפשר להוסיף אותו למסע, כמקום סודי)</label>
          {p.type === 'היסטוריה' && <p style={st.muted}>מקומות מסוג "היסטוריה" לא מוצגים באפליקציה. כדי להחזיר את המקום: לבחור סוג אחר ולבטל את הסימון של "להסתיר".</p>}
        </div>
      </details>

      <div style={st.saveBar}>
        {error ? <p role="alert" style={st.err}>{error}</p> : lacks.length ? <span style={st.muted}>עוד חסר (אפשר לשמור גם בלי): {lacks.join(', ')}</span> : null}
        <div style={{ ...st.formActions, gridTemplateColumns: draft ? '1fr 1fr' : '2fr 1fr' }}>
          <button type="button" style={{ ...st.primary, opacity: wait ? 0.6 : 1 }} disabled={wait} onClick={() => save(false)}>{busy ? 'שומרים...' : uploading ? 'מעלים תמונות...' : checking ? 'בודקים מיקום...' : 'שמירה'}</button>
          {draft ? (
            <button type="button" style={{ ...st.ghost, opacity: wait ? 0.6 : 1 }} disabled={wait} onClick={() => save(true)}>שמירה ועוד מקום</button>
          ) : (
            <button type="button" style={st.ghost} disabled={busy} onClick={onCancel}>ביטול</button>
          )}
        </div>
      </div>
      {!isNew &&
        (confirmDel ? (
          <div style={st.warn}>
            למחוק את {p.name}? אי אפשר לבטל. (אפשר במקום זה לסמן "להסתיר".)
            <div style={st.formActions}>
              <button type="button" style={st.danger} disabled={busy} onClick={remove}>מחיקה</button>
              <button type="button" style={st.ghost} onClick={() => setConfirmDel(false)}>ביטול</button>
            </div>
          </div>
        ) : (
          <button type="button" style={{ ...st.link, color: '#C0392B' }} onClick={() => setConfirmDel(true)}>מחיקת המקום</button>
        ))}
    </section>
  );
}

function Field({ label, hint, children }) {
  return (
    <label style={st.field}>
      <span style={st.label}>{label}</span>
      {children}
      {hint && <small style={st.muted}>{hint}</small>}
    </label>
  );
}

// ---------------- הרפתקאות ----------------
const EMPTY_ADV = { name: '', description: '', image: '', show: true, stops: [] };

function AdventuresTab({ imported, notify }) {
  const [list, setList] = useState(null);
  const [places, setPlaces] = useState([]);
  const [editing, setEditing] = useState(null);
  const load = () => {
    api('/api/admin/adventures').then((d) => setList(d.adventures)).catch(() => setList([]));
    api('/api/admin/places').then((d) => setPlaces(d.places)).catch(() => {});
  };
  useEffect(load, [imported]);
  const byId = Object.fromEntries(places.map((p) => [p.id, p]));

  async function move(i, dir) {
    const next = [...list];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setList(next);
    try {
      await api('/api/admin/adventures', { method: 'POST', body: JSON.stringify({ order: next.map((a) => a.id) }) });
    } catch (e) {
      notify(e.message);
      load();
    }
  }

  if (editing) {
    return (
      <AdventureForm
        adv={editing}
        places={places}
        onCancel={() => setEditing(null)}
        onSaved={(msg) => {
          notify(msg);
          setEditing(null);
          load();
        }}
      />
    );
  }

  return (
    <section style={st.section}>
      <div style={st.toolbar}>
        <p style={{ ...st.muted, flex: 1, margin: 0 }}>ההרפתקאות שמופיעות בכרטיסים במסך הבית, לפי הסדר כאן.</p>
        <button type="button" style={st.add} disabled={!imported} onClick={() => setEditing({ ...EMPTY_ADV })}>+ הרפתקה חדשה</button>
      </div>
      {list === null ? (
        <p style={st.muted}>טוען...</p>
      ) : (
        <ul style={st.list}>
          {list.map((a, i) => (
            <li key={a.id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <div style={st.updown}>
                <button type="button" style={st.arrow} disabled={!imported || i === 0} onClick={() => move(i, -1)} aria-label="למעלה">▲</button>
                <button type="button" style={st.arrow} disabled={!imported || i === list.length - 1} onClick={() => move(i, 1)} aria-label="למטה">▼</button>
              </div>
              <button type="button" style={{ ...st.row, flex: 1 }} disabled={!imported} onClick={() => setEditing({ ...EMPTY_ADV, ...a })}>
                <span style={{ ...st.thumb, ...(a.image ? { backgroundImage: `url(${a.image})` } : null) }}>{a.image ? null : '🧭'}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                  <b>{a.name}</b>
                  <small style={st.muted}>{a.stops.map((id) => byId[id]?.name || '?').join(' ← ')}</small>
                </span>
                {a.show === false && <span style={st.badgeGray}>מוסתרת</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AdventureForm({ adv, places, onCancel, onSaved }) {
  const [a, setA] = useState(adv);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [adding, setAdding] = useState('');
  const byId = Object.fromEntries(places.map((p) => [p.id, p]));
  const isNew = !adv.id;
  const set = (k) => (e) => setA((x) => ({ ...x, [k]: e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const moveStop = (i, dir) =>
    setA((x) => {
      const s = [...x.stops];
      const j = i + dir;
      if (j < 0 || j >= s.length) return x;
      [s[i], s[j]] = [s[j], s[i]];
      return { ...x, stops: s };
    });

  async function save() {
    setBusy(true);
    setError('');
    try {
      await api('/api/admin/adventures', { method: 'POST', body: JSON.stringify(a) });
      onSaved('ההרפתקה נשמרה');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    try {
      await api(`/api/admin/adventures?id=${encodeURIComponent(a.id)}`, { method: 'DELETE' });
      onSaved('ההרפתקה נמחקה');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const available = places.filter((p) => !a.stops.includes(p.id)).sort((x, y) => x.region.localeCompare(y.region) || x.name.localeCompare(y.name));

  return (
    <section style={st.form}>
      <div style={st.formHead}>
        <button type="button" style={st.link} onClick={onCancel}>→ חזרה לרשימה</button>
        <h2 style={st.h2}>{isNew ? 'הרפתקה חדשה' : a.name}</h2>
      </div>
      <Field label="שם ההרפתקה"><input value={a.name} onChange={set('name')} style={st.input} /></Field>
      <Field label="תיאור"><textarea value={a.description} onChange={set('description')} rows={4} style={st.input} /></Field>
      <ImageField value={a.image} onChange={set('image')} label="תמונת הכרטיס" />

      <div style={st.field}>
        <span style={st.label}>התחנות, לפי הסדר</span>
        <ol style={st.stops}>
          {a.stops.map((id, i) => (
            <li key={id} style={st.stop}>
              <span style={st.num}>{i + 1}</span>
              <span style={{ flex: 1, minWidth: 0 }}>{byId[id]?.name || `(מקום שנמחק: ${id})`}<small style={st.muted}> · {byId[id]?.region}</small></span>
              <button type="button" style={st.arrow} disabled={i === 0} onClick={() => moveStop(i, -1)} aria-label="למעלה">▲</button>
              <button type="button" style={st.arrow} disabled={i === a.stops.length - 1} onClick={() => moveStop(i, 1)} aria-label="למטה">▼</button>
              <button type="button" style={st.x} onClick={() => setA((x) => ({ ...x, stops: x.stops.filter((s) => s !== id) }))} aria-label="הסרה">✕</button>
            </li>
          ))}
        </ol>
        {a.stops.length < 8 && (
          <div style={{ display: 'flex', gap: 6 }}>
            <select value={adding} onChange={(e) => setAdding(e.target.value)} style={{ ...st.input, flex: 1 }} aria-label="הוספת תחנה">
              <option value="">בחרו מקום להוספה...</option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>{p.region} · {p.name}</option>
              ))}
            </select>
            <button type="button" style={st.add} disabled={!adding} onClick={() => { setA((x) => ({ ...x, stops: [...x.stops, adding] })); setAdding(''); }}>הוספה</button>
          </div>
        )}
      </div>

      <label style={st.check}><input type="checkbox" checked={a.show !== false} onChange={set('show')} /> להציג במסך הבית</label>
      {error && <p style={st.err}>{error}</p>}
      <div style={st.formActions}>
        <button type="button" style={st.primary} disabled={busy} onClick={save}>{busy ? 'שומרים...' : 'שמירה'}</button>
        <button type="button" style={st.ghost} disabled={busy} onClick={onCancel}>ביטול</button>
      </div>
      {!isNew &&
        (confirmDel ? (
          <div style={st.warn}>
            למחוק את ההרפתקה {a.name}?
            <div style={st.formActions}>
              <button type="button" style={st.danger} disabled={busy} onClick={remove}>מחיקה</button>
              <button type="button" style={st.ghost} onClick={() => setConfirmDel(false)}>ביטול</button>
            </div>
          </div>
        ) : (
          <button type="button" style={{ ...st.link, color: '#C0392B' }} onClick={() => setConfirmDel(true)}>מחיקת ההרפתקה</button>
        ))}
    </section>
  );
}

// ---------------- טקסטים ותמונות ----------------
function TextsTab({ notify }) {
  const { t, overrides, saveText } = useSite();
  const groups = [...new Set(TEXTS.filter((x) => x.kind !== 'hidden').map((x) => x.group))];
  return (
    <section style={st.section}>
      <p style={st.muted}>טיפ: אפשר גם להפעיל "עריכת טקסטים ישירות על המסכים" למעלה, ואז ללחוץ על כל טקסט באתר כדי לשנות אותו.</p>
      {groups.map((g) => (
        <details key={g} style={st.group} open={g === groups[0]}>
          <summary style={st.groupSum}>{g}</summary>
          <div style={{ display: 'grid', gap: 12, marginTop: 10 }}>
            {TEXTS.filter((x) => x.group === g).map((x) => (
              <TextRow key={x.key} def={x} current={t(x.key)} changed={overrides[x.key] != null} onSave={async (v) => { await saveText(x.key, v); notify('נשמר'); }} />
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}

function TextRow({ def, current, changed, onSave }) {
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setValue(current), [current]);
  const save = async (v) => {
    setBusy(true);
    setError('');
    try {
      await onSave(v);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };
  return (
    <div style={st.field}>
      {def.kind === 'image' ? (
        <ImageField label={def.label} value={value} onChange={setValue} />
      ) : (
        <span style={st.label}>{def.label}{changed ? <small style={st.badge}> שונה</small> : null}</span>
      )}
      {def.kind === 'image' ? null : def.kind === 'long' ? (
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={3} style={st.input} />
      ) : (
        <input value={value} onChange={(e) => setValue(e.target.value)} style={st.input} />
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" style={st.saveSm} disabled={busy || value === current || !value.trim()} onClick={() => save(value.trim())}>שמירה</button>
        {changed && <button type="button" style={st.link} disabled={busy} onClick={() => save('')}>חזרה למקור</button>}
        {changed && <small style={st.muted}>במקור: {def.value}</small>}
      </div>
      {error && <span style={st.err}>{error}</span>}
    </div>
  );
}

// ---------------- המלצות ----------------
// ---------------- מסע ----------------
// המקומות במסע (התיבה בסרגל), לפי הסדר. כל מקום נפתח אחרי שמגיעים לקודם; בסוף – תיבת אוצר
// מה האפליקציה למדה מהמשוב של המטיילים (דירוג תחנות, דירוג סופי, עצירה באמצע)
function LearningTab() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/api/admin/learning').then(setData).catch((e) => setErr(e.message));
  }, []);
  if (err) return <p style={st.muted}>{err}</p>;
  if (!data) return <p style={st.muted}>טוען...</p>;
  const section = (title, items) => {
    const sorted = [...items].sort((a, b) => b.bonus - a.bonus);
    const top = sorted.filter((x) => x.bonus > 0).slice(0, 10);
    const low = sorted.filter((x) => x.bonus < 0).slice(-10).reverse();
    const row = (x, good) => (
      <li key={x.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: `1px solid ${LINE}` }}>
        <span>{x.label}</span>
        <span style={{ color: good ? '#0E7A5C' : '#C2410C', fontWeight: 700, whiteSpace: 'nowrap' }}>
          {good ? '▲' : '▼'} {Math.abs(x.bonus).toFixed(2)} <small style={{ color: MUTED, fontWeight: 400 }}>({x.n} דירוגים)</small>
        </span>
      </li>
    );
    return (
      <section style={{ display: 'grid', gap: 6 }}>
        <h3 style={{ margin: '10px 0 0', fontSize: 17 }}>{title}</h3>
        {!top.length && !low.length ? <p style={st.muted}>עוד אין מספיק משוב.</p> : null}
        {top.length ? <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{top.map((x) => row(x, true))}</ul> : null}
        {low.length ? <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{low.map((x) => row(x, false))}</ul> : null}
      </section>
    );
  };
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <h2 style={st.h2}>מה למדנו מהמטיילים</h2>
      <p style={st.muted}>
        אחרי כל הרפתקה המטיילים מדרגים כל תחנה ואת ההרפתקה כולה. מקומות ושילובים שאהבו (▲) מוצעים יותר, ומה שפחות אהבו (▼) – פחות. מקום שלא מצאו או שהיה סגור נחשב משוב שלילי. דירוג בודד כמעט לא משנה – ההשפעה גדלה ככל שיש יותר דירוגים. מתעדכן כל 10 דקות.
      </p>
      {section('מקומות', data.places)}
      {section('שילובי סוגים', data.combos)}
      {section('זוגות מקומות', data.pairs)}
      {section('"הנסיעה הייתה שווה?" – כשנוסעים רחוק', data.far || [])}
    </div>
  );
}

function QuestTab({ notify }) {
  const { t } = useSite();
  const [places, setPlaces] = useState([]);
  const [ids, setIds] = useState(null);
  const [pick, setPick] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api('/api/admin/places').then((d) => setPlaces(d.places)).catch(() => {});
    try {
      setIds(JSON.parse(t('quest.places') || '[]'));
    } catch {
      setIds([]);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (ids === null) return <p style={st.muted}>טוען...</p>;
  const byId = Object.fromEntries(places.map((p) => [p.id, p]));
  const move = (i, d) => {
    const n = [...ids];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    setIds(n);
  };
  async function save() {
    setSaving(true);
    try {
      await api('/api/admin/texts', { method: 'POST', body: JSON.stringify({ key: 'quest.places', value: JSON.stringify(ids) }) });
      notify('המסע נשמר');
    } catch (e) {
      notify(e.message);
    }
    setSaving(false);
  }
  return (
    <section style={st.section}>
      <p style={st.muted}>אפשר להוסיף גם מקומות סודיים: מקום שמסומן "להסתיר מהמשתמשים" (בלשונית המקומות) לא מופיע בהרפתקאות הרגילות, אבל כן במסע.</p>
      <p style={st.muted}>בחרו את המקומות של המסע לפי הסדר (מומלץ להתחיל ב-4). המשתמש צריך להגיע לכל מקום כדי לפתוח את הבא, ובסוף מחכה לו תיבת אוצר. את הכותרת והטקסטים משנים בלשונית "טקסטים ותמונות" → "מסע".</p>
      <ol style={{ ...st.list, listStyle: 'none' }}>
        {ids.map((id, i) => (
          <li key={id} style={{ ...st.reviewItem, display: 'flex', alignItems: 'center', gap: 8 }}>
            <b style={{ width: 24, textAlign: 'center' }}>{i + 1}</b>
            <span style={{ flex: 1 }}>
              {byId[id]?.name || id} <small style={st.muted}>{byId[id]?.region}</small>
              {byId[id] && typeof byId[id].lat !== 'number' ? <span style={st.badgeWarn}>אין מיקום</span> : null}
              {byId[id]?.hidden ? <span style={st.badgeGray}>מוסתר – רק במסע</span> : null}
            </span>
            <button type="button" style={st.link} disabled={i === 0} onClick={() => move(i, -1)} aria-label="למעלה">▲</button>
            <button type="button" style={st.link} disabled={i === ids.length - 1} onClick={() => move(i, 1)} aria-label="למטה">▼</button>
            <button type="button" style={{ ...st.link, color: '#C0392B' }} onClick={() => setIds(ids.filter((x) => x !== id))} aria-label="הסרה">✕</button>
          </li>
        ))}
        <li style={{ ...st.reviewItem, display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ width: 24, textAlign: 'center' }}>🎁</b>
          <span style={st.muted}>תיבת האוצר (תמיד בסוף)</span>
        </li>
      </ol>
      <div style={st.toolbar}>
        <select value={pick} onChange={(e) => setPick(e.target.value)} style={{ ...st.input, flex: 1 }} aria-label="מקום להוספה">
          <option value="">+ הוספת מקום למסע</option>
          {REGIONS.map((r) => (
            <optgroup key={r} label={r}>
              {places
                .filter((p) => p.region === r && !ids.includes(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.hidden ? ' (מוסתר – רק במסע)' : ''}</option>
                ))}
            </optgroup>
          ))}
        </select>
        <button type="button" style={st.saveSm} disabled={!pick} onClick={() => { setIds([...ids, pick]); setPick(''); }}>הוספה</button>
      </div>
      <button type="button" style={st.save} disabled={saving} onClick={save}>{saving ? 'שומרים...' : 'שמירת המסע'}</button>
    </section>
  );
}

// ---------------- משתמשים ----------------
// כל המשתמשים והפרטים שלהם, וחסימה: משתמש חסום לא יכול להיכנס לאתר (וגם מנותק מהחשבון)
function UsersTab({ notify }) {
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(null);
  useEffect(() => {
    api('/api/admin/users').then((d) => setUsers(d.users)).catch((e) => {
      setUsers([]);
      notify(e.message);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [coinAmt, setCoinAmt] = useState('');
  const [coinWhy, setCoinWhy] = useState('');
  const [personal, setPersonal] = useState(null); // למי בונים עכשיו הרפתקה אישית
  async function giveCoins(u) {
    const n = Math.round(Number(coinAmt));
    if (!n) return notify('כתבו כמה מטבעות (אפשר גם מינוס)');
    try {
      const { pending } = await api('/api/admin/users', { method: 'POST', body: JSON.stringify({ email: u.email, addCoins: n, reason: coinWhy.trim() }) });
      setUsers((l) => l.map((x) => (x.email === u.email ? { ...x, pendingCoins: pending } : x)));
      setCoinAmt('');
      setCoinWhy('');
      notify(`${n > 0 ? 'נשלחו' : 'יורדו'} ${Math.abs(n)} מטבעות ל${u.name} – הוא יקבל הודעה בפעם הבאה שיפתח את האפליקציה`);
    } catch (e) {
      notify(e.message);
    }
  }
  async function toggle(u) {
    const blocked = !u.blocked;
    if (blocked && !window.confirm(`לחסום את ${u.name}? הוא לא יוכל להיכנס לאתר.`)) return;
    try {
      await api('/api/admin/users', { method: 'POST', body: JSON.stringify({ email: u.email, blocked }) });
      setUsers((l) => l.map((x) => (x.email === u.email ? { ...x, blocked } : x)));
      notify(blocked ? `${u.name} נחסם/ה` : `${u.name} יכול/ה להיכנס שוב`);
    } catch (e) {
      notify(e.message);
    }
  }
  if (users === null) return <p style={st.muted}>טוען...</p>;
  const date = (d) => (d ? new Date(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const term = q.trim().toLowerCase();
  const shown = users.filter(
    (u) => (filter === 'all' || (filter === 'blocked' ? u.blocked : !u.blocked)) && (!term || [u.name, u.email, u.username, u.city].some((x) => (x || '').toLowerCase().includes(term))),
  );
  const active = users.filter((u) => !u.blocked).length;
  return (
    <section style={st.section}>
      <div style={st.statsRow}>
        <div style={st.statBox}><b style={st.statN}>{users.length}</b><small style={st.muted}>משתמשים</small></div>
        <div style={st.statBox}><b style={st.statN}>{active}</b><small style={st.muted}>פעילים</small></div>
        <div style={st.statBox}><b style={st.statN}>{users.length - active}</b><small style={st.muted}>חסומים</small></div>
      </div>
      <div style={st.toolbar}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש: שם, אימייל, שם משתמש, עיר" style={{ ...st.input, flex: 1 }} aria-label="חיפוש משתמשים" />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={st.input} aria-label="סינון">
          <option value="all">כולם</option>
          <option value="active">פעילים</option>
          <option value="blocked">חסומים</option>
        </select>
      </div>
      {!shown.length ? (
        <p style={st.muted}>אין משתמשים להצגה.</p>
      ) : (
        <ul style={st.list}>
          {shown.map((u) => (
            <li key={u.email} style={{ ...st.reviewItem, opacity: u.blocked ? 0.6 : 1 }}>
              <button type="button" style={{ ...st.row, border: 0, padding: 0, background: 'none' }} onClick={() => { setOpen(open === u.email ? null : u.email); setCoinAmt(''); setCoinWhy(''); }} aria-expanded={open === u.email}>
                <span style={{ ...st.thumb, width: 44, height: 44, borderRadius: '50%', ...(u.avatar ? { backgroundImage: `url(${u.avatar})` } : null) }}>{u.avatar ? null : (u.name || '?')[0]}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2, textAlign: 'right' }}>
                  <b>{u.name} {u.username ? <small style={st.muted} dir="ltr">@{u.username}</small> : null}</b>
                  <small style={st.muted} dir="ltr" >{u.email}</small>
                </span>
                {u.blocked ? <span style={st.badgeWarn}>חסום</span> : <span style={st.badge}>{u.coins ?? '—'} 🪙</span>}
              </button>
              {open === u.email && (
                <div style={{ display: 'grid', gap: 6, marginTop: 10, fontSize: 14 }}>
                  <div>📍 עיר: {u.city || '—'} · גיל: {u.birthYear ? new Date().getFullYear() - u.birthYear : '—'}</div>
                  <div>❤️ אוהב/ת: {u.likes?.length ? u.likes.join(', ') : '—'}</div>
                  <div>🧭 הרפתקאות: {u.adventures} · מקומות: {u.places} · מסעות שסיים: {u.quests || 0} · מטבעות: {u.coins ?? '—'}{u.pendingCoins ? ` (+${u.pendingCoins} מחכים לו)` : ''}</div>
                  <div>🗓️ נרשם/ה: {date(u.createdAt)} · כניסה אחרונה: {date(u.lastLogin)} · פעילות אחרונה: {date(u.updatedAt)}</div>
                  <div>🗺️ המפה: {u.mapHidden ? 'מוסתרת' : 'גלויה'}{u.username && !u.mapHidden ? <> · <a href={`/u/${u.username}`} target="_blank" rel="noreferrer" style={st.link}>לצפייה</a></> : null}</div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', background: '#F6F9FC', borderRadius: 12, padding: 8 }}>
                    <span>🪙 מטבעות:</span>
                    <input type="number" inputMode="numeric" value={coinAmt} onChange={(e) => setCoinAmt(e.target.value)} placeholder="50" style={{ ...st.input, width: 80 }} aria-label="כמה מטבעות להוסיף" />
                    <input value={coinWhy} onChange={(e) => setCoinWhy(e.target.value)} placeholder="סיבה (לא חובה)" maxLength={80} style={{ ...st.input, flex: 1, minWidth: 120 }} aria-label="סיבה" />
                    <button type="button" style={st.saveSm} onClick={() => giveCoins(u)}>הוספה</button>
                  </div>
                  {u.blocked ? null : (
                    <button type="button" style={st.saveSm} aria-expanded={personal === u.email} onClick={() => setPersonal(personal === u.email ? null : u.email)}>
                      {personal === u.email ? 'סגירה' : 'שליחת הרפתקה אישית'}
                    </button>
                  )}
                  {personal === u.email && !u.blocked ? <PersonalAdmin key={u.email} user={u} notify={notify} /> : null}
                  <button type="button" style={u.blocked ? st.saveSm : { ...st.saveSm, background: '#C0392B' }} onClick={() => toggle(u)}>
                    {u.blocked ? 'לשחרר חסימה' : 'לחסום כניסה לאתר'}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------- דירוגים ----------------
// כל הדירוגים, מסודרים: סיכום לכל מקום (ממוצע וכמות) לפי אזורים, ולחיצה פותחת את הדירוגים של המקום
function ReviewsTab({ notify }) {
  const [list, setList] = useState(null);
  const [places, setPlaces] = useState({});
  const [view, setView] = useState('places'); // places | latest
  const [only, setOnly] = useState('all'); // all | text | photos
  useEffect(() => {
    api('/api/admin/reviews').then((d) => setList(d.reviews)).catch(() => setList([]));
    api('/api/admin/places').then((d) => setPlaces(Object.fromEntries(d.places.map((p) => [p.id, p])))).catch(() => {});
  }, []);
  async function toggle(r) {
    try {
      await api('/api/admin/reviews', { method: 'POST', body: JSON.stringify({ id: r.id, hidden: !r.hidden }) });
      setList((l) => l.map((x) => (x.id === r.id ? { ...x, hidden: !r.hidden } : x)));
      notify(r.hidden ? 'הדירוג מוצג שוב' : 'הדירוג הוסתר');
    } catch (e) {
      notify(e.message);
    }
  }
  if (list === null) return <p style={st.muted}>טוען...</p>;
  if (!list.length) return <p style={st.muted}>עוד אין דירוגים.</p>;
  const filtered = list.filter((r) => only === 'all' || (only === 'text' ? r.text : r.photos?.length));
  const rated = list.filter((r) => r.rating);
  const avg = (rs) => (rs.length ? (rs.reduce((a, r) => a + r.rating, 0) / rs.length).toFixed(1) : '—');
  const byPlace = {};
  for (const r of filtered) (byPlace[r.placeId] ||= []).push(r);
  const regionOf = (id) => places[id]?.region || 'אחר';
  const item = (r, showPlace) => (
    <li key={r.id} style={{ ...st.reviewItem, opacity: r.hidden ? 0.55 : 1 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <b>{r.name || 'מטייל'}</b>
        {showPlace ? <small style={st.muted}>{places[r.placeId]?.name || r.placeId}</small> : null}
        {r.rating ? <small style={st.badge}>{r.rating}/5</small> : null}
        {!r.isPublic && <small style={st.badgeGray}>פרטי</small>}
        {r.hidden && <small style={st.badgeGray}>מוסתר</small>}
      </div>
      {r.text ? <p style={{ margin: '6px 0', lineHeight: 1.5 }}>{r.text}</p> : null}
      {r.photos?.length ? (
        <div style={st.gallery}>
          {r.photos.map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" style={{ ...st.galThumb, backgroundImage: `url(${u})` }} aria-label="תמונה" />
          ))}
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
        <small style={st.muted}>{r.date ? new Date(r.date).toLocaleDateString('he-IL') : ''}{r.email ? ` · ${r.email}` : ''}</small>
        {r.isPublic && (r.text || r.photos?.length) ? (
          <button type="button" style={{ ...st.link, marginInlineStart: 'auto' }} onClick={() => toggle(r)}>
            {r.hidden ? 'להציג שוב' : 'להסתיר'}
          </button>
        ) : null}
      </div>
    </li>
  );
  return (
    <section style={st.section}>
      <div style={st.statsRow}>
        <div style={st.statBox}><b style={st.statN}>{list.length}</b><small style={st.muted}>דירוגים</small></div>
        <div style={st.statBox}><b style={st.statN}>{avg(rated)}</b><small style={st.muted}>ממוצע</small></div>
        <div style={st.statBox}><b style={st.statN}>{list.filter((r) => r.photos?.length).length}</b><small style={st.muted}>עם תמונות</small></div>
      </div>
      <div style={st.toolbar}>
        <select value={view} onChange={(e) => setView(e.target.value)} style={{ ...st.input, flex: 1 }} aria-label="תצוגה">
          <option value="places">לפי מקומות ואזורים</option>
          <option value="latest">האחרונים</option>
        </select>
        <select value={only} onChange={(e) => setOnly(e.target.value)} style={{ ...st.input, flex: 1 }} aria-label="סינון">
          <option value="all">הכל</option>
          <option value="text">רק עם טקסט</option>
          <option value="photos">רק עם תמונות</option>
        </select>
      </div>
      <p style={st.muted}>המלצות ותמונות שהמטיילים בחרו לשתף מוצגות לכולם. אפשר להסתיר מה שלא מתאים.</p>
      {view === 'latest' ? (
        <ul style={st.list}>{filtered.map((r) => item(r, true))}</ul>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {[...REGIONS, 'אחר'].map((region) => {
            const ids = Object.keys(byPlace).filter((id) => regionOf(id) === region);
            if (!ids.length) return null;
            return (
              <div key={region} style={{ display: 'grid', gap: 6 }}>
                <h3 style={{ margin: '6px 0 0', fontSize: 15 }}>{region}</h3>
                {ids
                  .sort((a, b) => byPlace[b].length - byPlace[a].length)
                  .map((id) => {
                    const rs = byPlace[id];
                    return (
                      <details key={id} style={st.group}>
                        <summary style={st.groupSum}>
                          {places[id]?.name || id} <small style={st.muted}>· ⭐ {avg(rs.filter((r) => r.rating))} · {rs.length} דירוגים</small>
                        </summary>
                        <ul style={{ ...st.list, marginTop: 10 }}>{rs.map((r) => item(r, false))}</ul>
                      </details>
                    );
                  })}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------- כלי בדיקה ----------------
// מטבעות נשמרים במכשיר עצמו, ולכן ההוספה כאן משפיעה על הטלפון/הדפדפן שממנו נכנסת.
function ToolsTab({ notify }) {
  const [coins, setCoins] = useState(null);
  const [amount, setAmount] = useState('50');
  useEffect(() => setCoins(loadWallet().coins), []);
  const change = (sign) => {
    const n = Math.abs(Math.round(Number(amount))) || 0;
    if (!n) return;
    setCoins(adjustCoins(sign * n).coins);
    notify(sign > 0 ? `נוספו ${n} מטבעות` : `הורדו ${n} מטבעות`);
  };
  return (
    <section style={st.section}>
      <div style={st.form}>
        <h2 style={st.h2}>מטבעות (במכשיר הזה)</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/coin.png" alt="" style={{ width: 48, height: 48, objectFit: 'contain' }} />
          <b style={{ fontSize: 28, fontVariantNumeric: 'tabular-nums' }}>{coins ?? '…'}</b>
        </div>
        <Field label="כמה מטבעות">
          <input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} style={st.input} inputMode="numeric" />
        </Field>
        <div style={st.formActions}>
          <button type="button" style={st.primary} onClick={() => change(1)}>+ הוספה</button>
          <button type="button" style={st.ghost} onClick={() => change(-1)}>הורדה</button>
        </div>
      </div>
      <div style={st.info}>
        <b>אימות תחנות בלי להיות במקום</b>
        <span>כשאתה מחובר כמנהל, במסך ההרפתקה מופיע מתחת ל"אמת הגעה" כפתור כהה "🛠 אימות מנהל". הוא מאמת את התחנה בלי GPS, כדי לבדוק את כל הדרך עד הסיום.</span>
      </div>
    </section>
  );
}

// ---------------- עיצוב ----------------
const font = '"Rubik", system-ui, sans-serif';
const INK = '#14213D';
const MUTED = '#5B6677';
const LINE = '#E3EAF3';
const btn = { border: 0, borderRadius: 999, cursor: 'pointer', fontFamily: font, fontWeight: 700 };
const st = {
  page: { minHeight: '100dvh', background: '#F6F9FC', color: INK, fontFamily: font, maxWidth: 640, margin: '0 auto', padding: '20px 16px 60px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  h1: { margin: 0, fontSize: 24, fontWeight: 800 },
  h2: { margin: 0, fontSize: 20, fontWeight: 700 },
  muted: { margin: 0, color: MUTED, fontSize: 13 },
  warn: { background: '#FFF4E5', border: '1px solid #F6D58B', color: '#7A4B00', borderRadius: 16, padding: 12, fontSize: 14, lineHeight: 1.5, display: 'grid', gap: 8 },
  info: { background: '#EAF2FE', border: '1px solid #BBD4F7', borderRadius: 18, padding: 14, fontSize: 14, lineHeight: 1.5, display: 'grid', gap: 8 },
  editRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#fff', borderRadius: 16, padding: '10px 14px', border: `1px solid ${LINE}`, fontSize: 14, fontWeight: 600 },
  toggle: { ...btn, background: '#E3EAF3', color: MUTED, padding: '6px 14px', fontSize: 13 },
  toggleOn: { background: '#F26B1D', color: '#fff' },
  tabs: { display: 'flex', gap: 6, overflowX: 'auto', background: '#fff', borderRadius: 999, padding: 4, border: `1px solid ${LINE}` },
  tab: { ...btn, flex: '1 0 auto', background: 'none', color: MUTED, padding: '9px 12px', fontSize: 14 },
  tabOn: { background: '#1E6FD9', color: '#fff' },
  section: { display: 'grid', gap: 10 },
  toolbar: { display: 'flex', gap: 8, alignItems: 'center' },
  input: { font: 'inherit', fontSize: 15, padding: '10px 12px', borderRadius: 12, border: `1px solid #D5DFEB`, background: '#fff', color: INK, width: '100%', boxSizing: 'border-box' },
  add: { ...btn, background: '#F26B1D', color: '#fff', padding: '10px 14px', fontSize: 14, whiteSpace: 'nowrap' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  row: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', background: '#fff', border: `1px solid ${LINE}`, borderRadius: 16, padding: 8, textAlign: 'start', cursor: 'pointer', fontFamily: font, color: INK, fontSize: 15 },
  thumb: { width: 52, height: 52, borderRadius: 12, background: '#DCEAFB center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto', fontSize: 20 },
  badge: { background: '#FFF1E6', color: '#B4470F', borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 700 },
  badgeGray: { background: '#EEF1F5', color: MUTED, borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 700 },
  badgeWarn: { background: '#FDECEC', color: '#C0392B', borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 700 },
  form: { display: 'grid', gap: 12, background: '#fff', borderRadius: 22, padding: 16, border: `1px solid ${LINE}` },
  formHead: { display: 'grid', gap: 4 },
  field: { display: 'grid', gap: 6 },
  label: { fontSize: 13, fontWeight: 700, color: '#3A4658' },
  grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  grid3: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 },
  wayBox: { display: 'grid', gap: 6, background: '#F6F9FC', borderRadius: 14, padding: 10, border: `1px solid ${LINE}` },
  check: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 },
  scores: { border: '1px solid #E3E7EE', borderRadius: 14, padding: '8px 12px 12px', display: 'grid', gap: 8, margin: 0 },
  scoreRow: { display: 'flex', alignItems: 'center', gap: 8 },
  scoreBtn: { width: 34, height: 34, borderRadius: 10, border: '1px solid #D5DBE5', background: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', color: '#555' },
  scoreOn: { background: '#FFB21E', borderColor: '#E09A00', color: '#fff' },
  formActions: { display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 },
  primary: { ...btn, background: '#FFA14A', color: '#3B1C05', padding: '13px 0', fontSize: 16, boxShadow: '0 5px 0 #D9741F' },
  ghost: { ...btn, background: '#fff', color: INK, border: '1px solid #D5DFEB', padding: '12px 0', fontSize: 15, fontWeight: 600 },
  ghostSm: { ...btn, background: '#fff', color: INK, border: '1px solid #D5DFEB', padding: '7px 12px', fontSize: 13, fontWeight: 600, display: 'inline-block' },
  saveSm: { ...btn, background: '#1E6FD9', color: '#fff', padding: '7px 16px', fontSize: 13 },
  danger: { ...btn, background: '#C0392B', color: '#fff', padding: '12px 0', fontSize: 15 },
  link: { background: 'none', border: 0, padding: 0, color: '#1E6FD9', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: font, justifySelf: 'start', textDecoration: 'none' },
  err: { margin: 0, color: '#C0392B', fontSize: 14, whiteSpace: 'pre-line' },
  picks: { display: 'grid', gap: 8 },
  pick: { ...btn, minHeight: 44, background: '#fff', color: INK, border: '1.5px solid #D5DFEB', padding: '0 6px', fontSize: 15, fontWeight: 600 },
  pickOn: { background: '#1E6FD9', border: '1.5px solid #1E6FD9', color: '#fff' },
  saveBar: { position: 'sticky', bottom: 0, zIndex: 5, display: 'grid', gap: 8, background: '#fff', borderTop: `1px solid ${LINE}`, margin: '0 -16px', padding: '10px 16px calc(14px + env(safe-area-inset-bottom, 0px))' },
  imgRow: { display: 'flex', gap: 10, alignItems: 'center' },
  imgPrev: { width: 84, height: 84, borderRadius: 14, background: '#EEF1F5 center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, flex: '0 0 auto', border: `1px solid ${LINE}` },
  x: { width: 30, height: 30, borderRadius: '50%', border: `1px solid ${LINE}`, background: '#fff', cursor: 'pointer', flex: '0 0 auto', fontSize: 13 },
  gallery: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  galThumb: { width: 72, height: 72, borderRadius: 12, background: '#EEF1F5 center/cover no-repeat', position: 'relative' },
  galX: { position: 'absolute', top: -6, left: -6, width: 24, height: 24, borderRadius: '50%', border: 0, background: INK, color: '#fff', fontSize: 11, cursor: 'pointer' },
  photo: { width: 96, height: 96, borderRadius: 14, background: '#EEF1F5 center/cover no-repeat', position: 'relative', border: '3px solid transparent', boxSizing: 'border-box' },
  photoMain: { borderColor: '#F26B1D' },
  star: { position: 'absolute', bottom: 4, right: 4, border: 0, borderRadius: 999, background: 'rgba(20,33,61,.75)', color: '#fff', fontSize: 12, fontWeight: 700, padding: '3px 7px', cursor: 'pointer', fontFamily: 'inherit' },
  starOn: { background: '#F26B1D' },
  galAdd: { width: 72, height: 72, borderRadius: 12, border: '2px dashed #B9C6D6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, color: MUTED, cursor: 'pointer' },
  updown: { display: 'grid', gap: 4 },
  arrow: { width: 30, height: 26, borderRadius: 8, border: `1px solid ${LINE}`, background: '#fff', cursor: 'pointer', fontSize: 10, color: MUTED },
  stops: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 },
  stop: { display: 'flex', alignItems: 'center', gap: 6, background: '#F6F9FC', borderRadius: 12, padding: '6px 8px', fontSize: 14 },
  num: { width: 24, height: 24, borderRadius: '50%', background: '#F26B1D', color: '#fff', fontWeight: 700, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  group: { background: '#fff', borderRadius: 16, padding: '12px 14px', border: `1px solid ${LINE}` },
  groupSum: { cursor: 'pointer', fontWeight: 700, fontSize: 15 },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  statBox: { background: '#fff', borderRadius: 16, border: `1px solid ${LINE}`, padding: '10px 6px', display: 'grid', justifyItems: 'center', gap: 2 },
  statN: { fontSize: 22, fontWeight: 800 },
  reviewItem: { background: '#fff', borderRadius: 16, padding: 12, border: `1px solid ${LINE}`, fontSize: 14 },
  loginBox: { display: 'grid', gap: 12, background: '#fff', borderRadius: 26, padding: 22, boxShadow: '0 10px 30px rgba(20,33,61,.08)', width: '100%', maxWidth: 380, margin: '0 auto', boxSizing: 'border-box' },
  toast: { position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: INK, color: '#fff', borderRadius: 999, padding: '10px 18px', fontSize: 14, zIndex: 5000, boxShadow: '0 8px 20px rgba(0,0,0,.2)' },
};

// שביל ההליכה מהחניה לנקודה (או מסלול): בלי קובץ – האפליקציה מחשבת שביל לבד לפי שבילים מסומנים.
// אפשר להעלות קובץ GPX (או KML) – למשל ממפות עמוד ענן, Wikiloc או Strava – והוא יחליף את השביל המחושב
function parseTrack(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  let pts = [...doc.querySelectorAll('trkpt, rtept')].map((n) => [Number(n.getAttribute('lat')), Number(n.getAttribute('lon'))]);
  if (!pts.length) {
    // KML: "lng,lat[,alt] lng,lat ..."
    const c = [...doc.getElementsByTagName('coordinates')].map((n) => n.textContent).join(' ');
    pts = c
      .trim()
      .split(/\s+/)
      .map((t) => t.split(',').map(Number))
      .filter((x) => x.length >= 2)
      .map(([lng, lat]) => [lat, lng]);
  }
  pts = pts.filter(([la, ln]) => Number.isFinite(la) && Number.isFinite(ln));
  // עד 600 נקודות (מספיק לשביל, והמקום נשמר מהר)
  const step = Math.max(1, Math.ceil(pts.length / 600));
  const out = pts.filter((_, i) => i % step === 0);
  if (pts.length && out[out.length - 1] !== pts[pts.length - 1]) out.push(pts[pts.length - 1]);
  return out.map(([la, ln]) => [Math.round(la * 1e5) / 1e5, Math.round(ln * 1e5) / 1e5]);
}
function trackKm(pts) {
  let km = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    km += Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111.2;
  }
  return km;
}
function WalkPathField({ value, onChange }) {
  const [err, setErr] = useState('');
  const has = Array.isArray(value) && value.length > 1;
  return (
    <Field label="🥾 שביל ההליכה (לא חובה)" hint="בלי קובץ – השביל מהחניה לנקודה מחושב לבד. אפשר להעלות GPX או KML של השביל המדויק או של כל המסלול">
      {has ? (
        <p style={st.muted}>
          ✓ שביל מקובץ: {value.length} נקודות · {trackKm(value).toFixed(1)} ק״מ{' '}
          <button type="button" onClick={() => onChange(null)} style={{ border: 0, background: 'none', color: '#B42318', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            מחיקה (חזרה לשביל המחושב)
          </button>
        </p>
      ) : null}
      <input
        type="file"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setErr('');
          try {
            const pts = parseTrack(await f.text());
            if (pts.length < 2) return setErr('לא מצאתי שביל בקובץ. צריך קובץ GPX או KML עם מסלול.');
            onChange(pts);
          } catch {
            setErr('לא הצלחתי לקרוא את הקובץ');
          }
        }}
        style={st.input}
      />
      {err ? <p style={{ ...st.muted, color: '#B42318' }}>{err}</p> : null}
    </Field>
  );
}
