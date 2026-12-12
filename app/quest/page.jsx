'use client';

// המסע (התיבה בסרגל): שביל של מקומות שהמנהל בחר. כל מקום נעול עד שמגיעים לקודם.
// הציפור עומדת על התחנה הנוכחית; כשמאמתים שהגעתם (לפי המיקום, ואפשר גם להוסיף תמונה) – היא עפה לתחנה הבאה.
// בסוף השביל – תיבת אוצר והודעת "כל הכבוד".

import { useEffect, useMemo, useRef, useState } from 'react';
import TabBar from '../../components/TabBar';
import { useSite } from '../../components/Site';
import { airKm, estimateDrive, formatMinutes, hasCoords, osrmDrive } from '../../lib/travel';
import { recordVisit } from '../../lib/visited';
import { loadProfile } from '../../lib/profile';
import { ACHIEVEMENT_REWARD, checkAchievements } from '../../lib/achievements';
import PhoenixRating from '../../components/PhoenixRating';
import PlaceInfo from '../../components/PlaceInfo';

const postJson = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

const KEY = 'thv-quest';
const NODE = 92; // גודל עיגול
const GAP = 150; // מרחק בין תחנות (גובה)
const XS = [0.3, 0.68, 0.36, 0.7, 0.32, 0.66]; // איפה כל תחנה לרוחב (זיגזג)

const loadQuest = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { done: {} };
  } catch {
    return { done: {} };
  }
};

export default function QuestPage() {
  const { t, admin } = useSite();
  const [places, setPlaces] = useState(null);
  const [quest, setQuest] = useState({ done: {} });
  const [open, setOpen] = useState(null); // התחנה שנפתחה
  const [finished, setFinished] = useState(false);
  const [newAch, setNewAch] = useState([]); // הישגים שהתקבלו עכשיו (למשל "המסע הראשון")
  const [width, setWidth] = useState(360);
  const box = useRef(null);

  const ids = useMemo(() => {
    try {
      return JSON.parse(t('quest.places') || '[]');
    } catch {
      return [];
    }
  }, [t]);

  useEffect(() => setQuest(loadQuest()), []);
  // רוחב הלוח (אחרי שהמקומות נטענו והלוח מוצג)
  useEffect(() => {
    const w = () => box.current && setWidth(box.current.clientWidth);
    w();
    window.addEventListener('resize', w);
    return () => window.removeEventListener('resize', w);
  }, [places]);

  useEffect(() => {
    if (!ids.length) return setPlaces([]);
    fetch(`/api/places?ids=${ids.join(',')}`)
      .then((r) => r.json())
      .then(setPlaces)
      .catch(() => setPlaces([]));
  }, [ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (q) => {
    setQuest(q);
    try {
      localStorage.setItem(KEY, JSON.stringify(q));
    } catch {}
  };

  if (places === null) return <main dir="rtl" style={st.page} />;

  const n = places.length;
  const current = places.findIndex((p) => !quest.done[p.id]); // -1 = הכל הושלם
  const allDone = n > 0 && current === -1;
  // מיקום כל תחנה על המסך: התחנה הראשונה למטה, והשביל עולה למעלה. התיבה בראש
  const H = (n + 1) * GAP + 60;
  const pos = (i) => ({ x: XS[i % XS.length] * width, y: H - 70 - i * GAP }); // i === n → התיבה
  const birdAt = pos(allDone ? n : Math.max(0, current));
  const path = Array.from({ length: n + 1 }, (_, i) => pos(i));
  const d = path.reduce((acc, p, i) => {
    if (!i) return `M ${p.x} ${p.y}`;
    const a = path[i - 1];
    const my = (a.y + p.y) / 2;
    return `${acc} C ${a.x} ${my}, ${p.x} ${my}, ${p.x} ${p.y}`;
  }, '');

  return (
    <div dir="rtl" style={st.app}>
      <main style={st.page} className="thv-page">
        <header style={{ display: 'grid', gap: 4, padding: '0 4px' }}>
          <h1 style={st.title}>{t('quest.title')}</h1>
          <p style={st.sub}>{t('quest.sub')}</p>
          {admin && n ? (
            <button
              type="button"
              style={st.adminBtn}
              onClick={() => {
                if (!window.confirm('לאפס את המסע? הכל יימחק – ההתקדמות וגם "סיימת את המסע".')) return;
                save({ ...quest, done: {}, runId: null, completed: [] });
                setFinished(false);
              }}
            >
              🛡️ איפוס המסע (מנהל)
            </button>
          ) : null}
          {quest.completed?.length ? <p style={{ ...st.sub, fontWeight: 700, color: '#0E7A5C' }}>🏆 סיימת את המסע {quest.completed.length > 1 ? `${quest.completed.length} פעמים` : ''}</p> : null}
          {n ? (
            <div style={st.progress} aria-label={`התקדמות: ${Object.keys(quest.done).filter((id) => ids.includes(id)).length} מתוך ${n}`}>
              <div style={{ ...st.progressFill, width: `${(places.filter((p) => quest.done[p.id]).length / n) * 100}%` }} />
            </div>
          ) : null}
        </header>

        {!n ? (
          <p style={st.sub}>המסע עוד לא מוכן. בקרוב! 🦅</p>
        ) : (
          <div ref={box} style={{ ...st.board, height: H }}>
            <style>{CHEST_CSS}</style>
            <svg width={width} height={H} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
              <path d={d} fill="none" stroke="rgba(20,33,61,.35)" strokeWidth="9" strokeDasharray="12 12" strokeLinecap="round" />
              <path d={d} fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="12 12" strokeLinecap="round" />
            </svg>
            {places.map((p, i) => {
              const { x, y } = pos(i);
              const done = !!quest.done[p.id];
              const isCur = i === current;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setOpen(i)}
                  className={isCur ? 'thv-node-cur' : ''}
                  style={{ ...st.node, left: x - NODE / 2, top: y - NODE / 2, ...(done ? st.nodeDone : isCur ? st.nodeCur : st.nodeLocked) }}
                  aria-label={`${i + 1}. ${done ? p.name : isCur ? 'התחנה הבאה' : 'נעול'}${done ? ' – הושלם' : ''}`}
                >
                  <span style={{ fontSize: 26 }} aria-hidden="true">{done ? '✓' : isCur ? '❓' : '🔒'}</span>
                  {/* השם נחשף רק אחרי שמגיעים למקום */}
                  <small style={st.nodeLabel}>{done ? p.name : `תחנה ${i + 1}`}</small>
                </button>
              );
            })}
            {/* תיבת האוצר */}
            {(() => {
              const { x, y } = pos(n);
              return (
                <button
                  type="button"
                  onClick={() => allDone && setFinished(true)}
                  className={allDone ? 'thv-chest-ready' : ''}
                  style={{ ...st.chestBtn, left: x - 60, top: y - 62 }}
                  aria-label={allDone ? 'תיבת האוצר – לחצו לפתיחה' : 'תיבת האוצר – נעולה'}
                >
                  <img src="/art/chest.png" alt="" style={{ ...st.chestImg, ...(allDone ? null : st.chestLocked) }} />
                  {allDone ? null : <span style={st.chestLock} aria-hidden="true">🔒</span>}
                </button>
              );
            })()}
            {/* הציפור – על התחנה הנוכחית, ועפה לבאה */}
            <img
              src="/phoenix-pin.png"
              alt=""
              aria-hidden="true"
              style={{ ...st.bird, left: birdAt.x - 4, top: birdAt.y - NODE / 2 - 56 }}
            />
          </div>
        )}
      </main>

      {open !== null && places[open] && (
        <StopSheet
          place={places[open]}
          index={open}
          state={quest.done[places[open].id] ? 'done' : open === current ? 'current' : 'locked'}
          prevName={open > 0 ? (quest.done[places[open - 1].id] ? places[open - 1].name : `תחנה ${open}`) : ''}
          admin={admin}
          doneInfo={quest.done[places[open].id]}
          onClose={() => setOpen(null)}
          onVerified={async (info) => {
            const p = places[open];
            const { rating, review, share, ...rest } = info;
            let q = { ...quest, done: { ...quest.done, [p.id]: { ...rest, rating: rating || null } } };
            // סיימו את כל התחנות – נשמר בחשבון ("סיימתי את המסע")
            if (places.every((x) => q.done[x.id])) q = { ...q, completed: [...(q.completed || []), { at: Date.now(), title: t('quest.title'), places: places.length }] };
            save(q);
            try {
              recordVisit(p, t('quest.title'));
              setNewAch(checkAchievements()); // "המסע הראשון", וגם מקומות/אזורים
            } catch {}
            setOpen(null);
            if (q.completed?.length !== quest.completed?.length) setTimeout(() => setFinished(true), 1200);
            // הדירוג והתמונה נשמרים כמו בהרפתקה (מופיעים בעמוד המקום ובדירוגים אצל המנהל)
            try {
              let runId = q.runId;
              if (!runId) {
                const me = loadProfile() || {};
                runId = (await postJson('/api/runs', { adventure_title: t('quest.title'), adventure_ref: 'quest', stop_ids: places.map((x) => x.id), user_name: me.name, user_email: me.email })).id;
                if (runId) save({ ...q, runId });
              }
              if (runId) {
                await postJson(`/api/runs/${runId}/stop`, { place_id: p.id, rating: rating || null, review: review || '', photos: rest.photo ? [rest.photo] : [], is_public: share !== false, verified_by: rest.by === 'admin' ? 'admin' : 'gps', verified_at: new Date(rest.at).toISOString() });
              }
            } catch {}
          }}
        />
      )}

      {/* סיום: התיבה גדלה, רועדת, המכסה נפתח עם אור – ואז ההודעה */}
      {finished && (
        <div role="dialog" aria-modal="true" aria-label="סיימת את המסע" style={st.celebrate}>
          <style>{CHEST_CSS}</style>
          <div className="thv-burst" aria-hidden="true" />
          <div className="thv-chest-anim" aria-hidden="true">
            <div className="thv-chest-shake">
              <img src="/art/chest.png" alt="" className="thv-chest-body" />
              <img src="/art/chest.png" alt="" className="thv-chest-lid" />
            </div>
            {['✨', '🪙', '⭐', '🪙', '✨', '💎', '🪙', '⭐'].map((e, i) => (
              <span key={i} className="thv-spark" style={{ '--a': `${i * 45 - 160}deg`, animationDelay: `${1.55 + (i % 4) * 0.06}s` }}>
                {e}
              </span>
            ))}
          </div>
          <div className="thv-done-card" style={st.modal}>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>{t('quest.done')}</h2>
            <p style={st.sub}>הגעת לכל {n} המקומות במסע.</p>
            {newAch.map((a) => (
              <p key={a.id} style={{ margin: 0, fontWeight: 800, color: '#C2520F' }}>
                {a.icon} הישג חדש: {a.title} · <bdi dir="ltr">+{ACHIEVEMENT_REWARD}</bdi> נקודות
              </p>
            ))}
            <button type="button" style={st.primary} onClick={() => setFinished(false)}>
              יש!
            </button>
          </div>
        </div>
      )}

      <TabBar active="quest" />
    </div>
  );
}

// חלון של תחנה: פרטים, ניווט, אימות לפי מיקום ותמונה
function StopSheet({ place, index, state, prevName, doneInfo, admin = false, onClose, onVerified }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [photo, setPhoto] = useState(doneInfo?.photo || '');
  const [here, setHere] = useState(false); // המיקום אומת
  const target = hasCoords({ lat: place.spotLat, lng: place.spotLng }) ? { lat: place.spotLat, lng: place.spotLng } : place;
  const [drive, setDrive] = useState(null); // זמן נסיעה מהמקום שלך

  useEffect(() => {
    if (state === 'done' || !hasCoords(place) || !navigator.geolocation) return;
    let off = false;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        let d = estimateDrive(me, place);
        try {
          d = await osrmDrive(me, place);
        } catch {}
        if (!off) setDrive(d);
      },
      () => {},
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 },
    );
    return () => {
      off = true;
    };
  }, [place, state]);

  function verify() {
    if (!hasCoords(target)) return setMsg('למקום הזה עוד אין מיקום מדויק.');
    if (!navigator.geolocation) return setMsg('הטלפון לא מאפשר לבדוק מיקום.');
    setBusy(true);
    setMsg('בודקים איפה אתם...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const m = Math.round(airKm(me, target) * 1000);
        const radius = Math.max(place.radius || 0, 500);
        if (m <= radius) {
          setHere(true);
          setMsg('✓ אתם במקום! אפשר להוסיף תמונה, ואז להתקדם.');
        } else setMsg(`אתם עוד לא שם – בערך ${m >= 1000 ? `${(m / 1000).toFixed(1)} ק"מ` : `${m} מטר`} מהמקום.`);
      },
      () => {
        setBusy(false);
        setMsg('לא הצלחנו לקבל את המיקום. אשרו לאתר גישה למיקום ונסו שוב.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  async function addPhoto(file) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/photos', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setPhoto(j.url);
    } catch (e) {
      setMsg(e.message || 'ההעלאה נכשלה');
    }
    setBusy(false);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={place.name} style={st.overlay} onClick={onClose}>
      <div style={st.sheet} onClick={(e) => e.stopPropagation()}>
        {state === 'locked' ? (
          <>
            <div style={{ fontSize: 48, textAlign: 'center' }} aria-hidden="true">🔒</div>
            <h2 style={st.sheetTitle}>תחנה {index + 1} נעולה</h2>
            <p style={{ ...st.sub, textAlign: 'center' }}>כדי לפתוח אותה, הגיעו קודם ל{prevName}.</p>
          </>
        ) : (
          <>
            {place.image ? <div style={{ ...st.sheetImg, backgroundImage: `url(${place.image})` }} /> : null}
            {/* בכרטיס התחנה – השם המלא. על המפה – רק "תחנה N" עד שמסיימים */}
            <h2 style={st.sheetTitle}>{`${index + 1}. ${place.name}`}</h2>
            <p style={{ ...st.sub, margin: 0 }}>
              {place.type} · {place.region}
              {state !== 'done' && drive ? ` · 🚗 ${drive.minutes <= 3 ? 'אתם כמעט שם' : `כ-${formatMinutes(drive.minutes)} נסיעה`}` : ''}
            </p>
            {/* כל הפרטים – כמו בתחנה בהרפתקה רגילה */}
            <PlaceInfo place={place} showSpot />
            {state === 'done' ? (
              <>
                <p style={{ margin: 0, color: '#1C8B5A', fontWeight: 700 }}>
                  ✓ הגעת לכאן {doneInfo?.at ? `ב-${new Date(doneInfo.at).toLocaleDateString('he-IL')}` : ''}
                  {doneInfo?.rating ? ` · דירגת ${doneInfo.rating}/5` : ''}
                </p>
                {doneInfo?.photo ? <img src={doneInfo.photo} alt={`תמונה מ${place.name}`} style={{ width: '100%', borderRadius: 16 }} /> : null}
              </>
            ) : (
              <>
                {!here ? (
                  <>
                    <button type="button" style={st.primary} disabled={busy} onClick={verify}>
                      {busy ? 'בודקים...' : '📍 הגעתי – אימות מיקום'}
                    </button>
                    {/* מנהל: אימות בלי לבדוק מיקום (לבדיקות) */}
                    {admin ? (
                      <button
                        type="button"
                        style={st.adminBtn}
                        disabled={busy}
                        onClick={() => {
                          setHere(true);
                          setMsg('✓ אומת על ידי מנהל');
                        }}
                      >
                        🛡️ אימות מנהל (בלי מיקום)
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    {photo ? <img src={photo} alt="התמונה שלך" style={{ width: '100%', borderRadius: 16 }} /> : null}
                    <label style={st.photoBtn}>
                      📷 {photo ? 'החלפת התמונה' : 'הוספת תמונה (לא חובה)'}
                      <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} disabled={busy} onChange={(e) => e.target.files?.[0] && addPhoto(e.target.files[0])} />
                    </label>
                    <p style={{ margin: 0, textAlign: 'center', fontWeight: 800, fontSize: 18 }}>🎉 הגעת ל{place.name}!</p>
                    {/* דירוג המקום, ואז מתקדמים */}
                    <PhoenixRating
                      share
                      title="איך היה במקום?"
                      submitLabel="שמירה והתקדמות 🦅"
                      skipLabel="דלג והתקדם"
                      busy={busy}
                      onSubmit={(r) => onVerified({ at: Date.now(), photo, by: msg.includes('מנהל') ? 'admin' : 'gps', ...r })}
                      onSkip={() => onVerified({ at: Date.now(), photo, by: msg.includes('מנהל') ? 'admin' : 'gps' })}
                    />
                  </>
                )}
                {msg ? <p style={{ margin: 0, textAlign: 'center', color: here ? '#1C8B5A' : '#5B6677' }} role="status">{msg}</p> : null}
              </>
            )}
          </>
        )}
        <button type="button" style={st.close} onClick={onClose}>
          סגירה
        </button>
      </div>
    </div>
  );
}

// אנימציית פתיחת התיבה. המכסה = החלק העליון של אותה תמונה (עד ~46% מהגובה), הגוף = החלק התחתון
const CHEST_CSS = `
@keyframes thvGrow { 0% { transform: scale(.25); opacity: 0 } 60% { transform: scale(1.12); opacity: 1 } 100% { transform: scale(1) } }
@keyframes thvShake { 0%,100% { transform: rotate(0) } 20% { transform: rotate(-6deg) } 40% { transform: rotate(6deg) } 60% { transform: rotate(-4deg) } 80% { transform: rotate(4deg) } }
@keyframes thvLid { 0% { transform: translateY(0) rotate(0) } 100% { transform: translateY(-12%) rotate(-12deg) } }
@keyframes thvBurst { 0% { opacity: 0; transform: scale(.3) } 100% { opacity: 1; transform: scale(1) } }
@keyframes thvSpark { 0% { opacity: 0; transform: translate(-50%, 0) scale(.4) } 30% { opacity: 1 } 100% { opacity: 0; transform: translate(-50%, 0) rotate(var(--a)) translateY(-170px) scale(1.2) } }
@keyframes thvCard { 0% { opacity: 0; transform: translateY(30px) } 100% { opacity: 1; transform: translateY(0) } }
@keyframes thvGlow { 0%,100% { filter: drop-shadow(0 0 6px rgba(255,200,60,.6)) } 50% { filter: drop-shadow(0 0 18px rgba(255,200,60,1)) } }
.thv-chest-anim { position: relative; width: min(70vw, 300px); aspect-ratio: 475 / 520; animation: thvGrow .9s cubic-bezier(.2,1.4,.4,1) both; }
.thv-chest-shake { position: absolute; inset: 0; animation: thvShake .5s ease-in-out .9s 1 both; transform-origin: 50% 90%; }
.thv-chest-body, .thv-chest-lid { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.thv-chest-body { clip-path: inset(46% 0 0 0); }
.thv-chest-lid { clip-path: inset(0 0 54% 0); transform-origin: 15% 46%; animation: thvLid .55s cubic-bezier(.3,1.6,.5,1) 1.45s both; }
.thv-burst { position: absolute; width: 520px; height: 520px; left: 50%; top: 42%; margin: -260px 0 0 -260px; border-radius: 50%; background: radial-gradient(circle, rgba(255,230,120,.95) 0%, rgba(255,190,60,.45) 35%, rgba(255,190,60,0) 70%); animation: thvBurst .6s ease-out 1.45s both; pointer-events: none; }
.thv-spark { position: absolute; left: 50%; top: 40%; font-size: 30px; opacity: 0; animation: thvSpark 1.1s ease-out both; }
.thv-done-card { animation: thvCard .5s ease-out 2.2s both; }
.thv-chest-ready img { animation: thvGlow 1.6s ease-in-out infinite; }
@keyframes thvPulse { 0%,100% { box-shadow: 0 0 0 6px rgba(255,214,90,.55), 0 0 22px 6px rgba(255,200,40,.8), 0 8px 0 rgba(0,0,0,.15) } 50% { box-shadow: 0 0 0 10px rgba(255,214,90,.35), 0 0 40px 14px rgba(255,200,40,1), 0 8px 0 rgba(0,0,0,.15) } }
.thv-node-cur { animation: thvPulse 1.8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .thv-chest-anim, .thv-chest-shake, .thv-chest-lid, .thv-burst, .thv-spark, .thv-done-card { animation-duration: .01s !important; animation-delay: 0s !important; } }
`;

const INK = '#14213D';
const st = {
  chestBtn: { position: 'absolute', width: 120, height: 124, border: 0, background: 'none', padding: 0, cursor: 'pointer' },
  chestImg: { width: '100%', height: '100%', objectFit: 'contain', filter: 'drop-shadow(0 8px 10px rgba(0,0,0,.3))' },
  chestLocked: { filter: 'grayscale(.55) brightness(.85) drop-shadow(0 8px 10px rgba(0,0,0,.3))' },
  chestLock: { position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', background: '#fff', borderRadius: 999, padding: '2px 8px', fontSize: 16, boxShadow: '0 3px 8px rgba(0,0,0,.2)' },
  celebrate: { position: 'fixed', inset: 0, zIndex: 2100, background: 'rgba(14,22,44,.82)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, padding: 20, overflow: 'hidden' },
  app: { minHeight: '100dvh', background: '#F4F8FC', color: INK, fontFamily: '"Rubik", "Heebo", system-ui, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: '22px 14px 120px', boxSizing: 'border-box', display: 'grid', gap: 14, alignContent: 'start' },
  title: { margin: 0, fontSize: 28, fontWeight: 800 },
  sub: { margin: 0, color: '#5B6677', lineHeight: 1.5 },
  progress: { height: 10, borderRadius: 999, background: '#DDE7F2', overflow: 'hidden', marginTop: 6 },
  progressFill: { height: '100%', background: '#F26B1D', borderRadius: 999, transition: 'width .6s' },
  board: { position: 'relative', borderRadius: 32, background: '#2E8BD8 url(/art/quest-bg.jpg) center bottom / cover no-repeat', overflow: 'hidden', boxShadow: '0 10px 30px rgba(20,33,61,.18)' },
  node: { position: 'absolute', width: NODE, height: NODE, borderRadius: '46% 54% 52% 48% / 52% 46% 54% 48%', border: '4px solid #fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, cursor: 'pointer', boxSizing: 'border-box', fontFamily: 'inherit', color: '#fff', boxShadow: '0 8px 0 rgba(0,0,0,.15), 0 12px 24px rgba(0,0,0,.18)', padding: 6 },
  // כל התחנות צהובות. התחנה הנוכחית – גדולה ובוהקת. תחנה שהושלמה – ירוקה
  nodeLocked: { background: '#FFC93C', color: '#7A5200' },
  nodeCur: { background: '#FFB21E', transform: 'scale(1.22)', zIndex: 2, boxShadow: '0 0 0 6px rgba(255,214,90,.55), 0 0 28px 8px rgba(255,200,40,.9), 0 8px 0 rgba(0,0,0,.15)' },
  nodeDone: { background: '#0E7A5C' },
  nodeLabel: { fontSize: 11, fontWeight: 700, lineHeight: 1.1, textAlign: 'center', maxWidth: NODE - 10, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' },
  bird: { position: 'absolute', width: 64, height: 64, objectFit: 'contain', transition: 'left 1.2s ease-in-out, top 1.2s ease-in-out', pointerEvents: 'none', filter: 'drop-shadow(0 6px 8px rgba(0,0,0,.3))' },
  overlay: { position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(20,33,61,.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', width: '100%', maxWidth: 480, maxHeight: '88dvh', overflowY: 'auto', borderRadius: '28px 28px 0 0', padding: '20px 18px calc(20px + env(safe-area-inset-bottom))', display: 'grid', gap: 10, boxSizing: 'border-box' },
  sheetImg: { height: 170, borderRadius: 18, background: '#EEF1F5 center/cover no-repeat' },
  sheetTitle: { margin: 0, fontSize: 22, fontWeight: 800 },
  navBtn: { display: 'block', textAlign: 'center', padding: '12px 0', borderRadius: 999, background: '#33CCFF', color: '#fff', fontWeight: 800, textDecoration: 'none' },
  photoBtn: { display: 'block', textAlign: 'center', padding: '11px 0', borderRadius: 999, border: '2px dashed #B9C6D6', color: '#1E6FD9', fontWeight: 700, cursor: 'pointer' },
  primary: { border: 0, borderRadius: 18, background: '#FFA14A', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '14px 0', boxShadow: '0 5px 0 #D9741F', cursor: 'pointer', fontFamily: 'inherit' },
  adminBtn: { border: '2px dashed #8A63D2', borderRadius: 999, background: '#F4EEFF', color: '#5B3FA8', fontWeight: 800, fontSize: 15, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' },
  close: { border: 0, background: 'none', color: '#5B6677', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', padding: 8 },
  modal: { background: '#fff', borderRadius: 28, padding: '22px 22px', maxWidth: 340, width: '100%', textAlign: 'center', display: 'grid', gap: 10, position: 'relative', zIndex: 1, boxSizing: 'border-box' },
};
