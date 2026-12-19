'use client';

// מצב הרפתקה: למעלה מפה עם התחנות והמיקום שלך, ומתחת רשימת התחנות לפי הסדר (ציר זמן).
// התחנה הנוכחית מסומנת "אתה כאן", תחנות שהושלמו ב-✓ ותחנות שדילגת עליהן באפור.
// למטה: "אמת הגעה" (GPS בתוך הרדיוס של המקום) או "דלג". לחיצה על תחנה פותחת מסך גדול עם כל הפרטים,
// וגם בו אפשר לאמת או לדלג. אחרי כל התחנות – לחיצה ארוכה על "סיום ההרפתקה" ומסך סיכום.
// מנהל מחובר יכול לאמת תחנה בלי להיות במקום (לבדיקות).

import { thumb } from '../../../lib/img';
import FlyingLoader from '../../../components/FlyingLoader';
import Icon, { achIcon } from '../../../components/Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AdventureMap from '../../../components/AdventureMap';
import AdventureRouteMap from '../../../components/AdventureRouteMap';
import PhoenixRating from '../../../components/PhoenixRating';
import TypeIcon from '../../../components/TypeIcon';
import Reviews from '../../../components/Reviews';
import NavButtons from '../../../components/NavButtons';
import WalkMap from '../../../components/WalkMap';
import { BTN, BTN_SOFT } from '../../../lib/ui';
import PlaceInfo from '../../../components/PlaceInfo';
import { airKm, driveTime, estimateDrive, formatKm, formatMinutes, hasCoords, wazeLink, driveApps, openNavApp } from '../../../lib/travel';
import { equipmentFor } from '../../../lib/equipment';
import { loadVisited, recordVisit } from '../../../lib/visited';
import { ACHIEVEMENT_REWARD, checkAchievements } from '../../../lib/achievements';
import { adventurePoints, awardAdventure, loadProfile } from '../../../lib/profile';
import { useSite } from '../../../components/Site';
import HoldButton from '../../../components/HoldButton';
import TabBar from '../../../components/TabBar';
import { recordDoneAdventure } from '../../../lib/history';
import { removeSaved } from '../../../lib/savedAdventures';
import { GroupStrip, StopFaces, useGroup } from '../../../components/GroupProgress';
import { groupPost } from '../../../lib/invitesClient';

const STORAGE_KEY = 'thv-trip';
const DEFAULT_RADIUS = 400; // מטרים, כשלמקום לא הוגדר רדיוס
const EARLY_REASONS = ['חסר לי זמן', 'הייתי צריך לחזור', 'לא מצאנו את המקומות', 'אחר'];
// כשמסיימים בלי להגיע לאף תחנה: במקום דירוג, שואלים למה ההרפתקה לא יצאה לפועל
const NO_STOPS_REASONS = ['חסר לי זמן', 'מזג האוויר', 'לא מצאנו את המקומות', 'המקומות היו סגורים או עמוסים', 'שינינו תוכניות', 'אחר'];

function loadTrip() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}
function saveTrip(trip) {
  try {
    if (trip) localStorage.setItem(STORAGE_KEY, JSON.stringify(trip));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}
async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// לחיצה על קישור ניווט – פותחת ישר את האפליקציה (Waze / Google Maps), ואם היא לא מותקנת – את האתר
const openApp = (pt, id) => (e) => {
  const a = driveApps(pt).find((x) => x.id === id);
  if (!a) return;
  e.preventDefault();
  openNavApp(a);
};
const openWaze = (pt) => openApp(pt, 'waze');

export default function GoPage() {
  const router = useRouter();
  const [trip, setTrip] = useState(undefined); // undefined = טוען, null = אין הרפתקה
  const [userPos, setUserPos] = useState(null);
  const [locStatus, setLocStatus] = useState('pending');
  const [detail, setDetail] = useState(null); // מספר התחנה שהפרטים שלה פתוחים
  const [rateFor, setRateFor] = useState(null); // התחנה שמדרגים עכשיו
  const [ending, setEnding] = useState(null); // null | 'confirm' | 'reason'
  const [skipFor, setSkipFor] = useState(null); // התחנה שמבקשים לדלג עליה
  const lastFix = useRef(null);
  const { admin } = useSite();

  useEffect(() => {
    const t = loadTrip();
    // הרפתקה שנשמרה בגרסה הקודמת של המסך – ממירים
    if (t && !t.verified) t.verified = {};
    if (t && !t.skipped) t.skipped = {};
    setTrip(t);
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) return setLocStatus('unsupported');
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        lastFix.current = { ...me, at: Date.now() };
        setUserPos(me);
        setLocStatus('ok');
      },
      (err) => setLocStatus(err.code === 1 ? 'denied' : 'pending'),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  function update(next) {
    setTrip(next);
    saveTrip(next);
  }

  // הרפתקה קבוצתית: ההתקדמות שלי נשלחת לקבוצה, ורואים איפה כל אחד
  const progress = useMemo(() => {
    if (!trip?.invite || !trip.adventure?.stops) return null;
    const st = trip.adventure.stops;
    const reached = st.filter((x) => trip.verified?.[x.id]).map((x) => x.id);
    const open = st.findIndex((x) => !trip.verified?.[x.id] && !trip.skipped?.[x.id]);
    const finished = !!trip.ended && trip.ended.status === 'completed' && reached.length === st.length;
    return { reached, atStop: trip.ended || open < 0 ? null : open, finished };
  }, [trip]);
  const group = useGroup(trip?.invite || null, progress);
  // הרפתקה קבוצתית: מי שיצר אותה סיים – ההרפתקה מסתיימת לכולם (אי אפשר להצטרף או להמשיך)
  useEffect(() => {
    if (!trip?.invite || !group || !trip.ended || !group.isOwner || trip.groupEndSent) return;
    groupPost(trip.invite, { action: 'end' });
    update({ ...trip, groupEndSent: true });
  }, [trip?.ended, group?.isOwner]);
  // משתתף: מי שיצר את ההרפתקה סיים אותה – גם אצלי היא מסתיימת
  useEffect(() => {
    if (!trip || trip.ended || !group?.ended || group.isOwner) return;
    const st = trip.adventure.stops;
    const all = st.every((x) => trip.verified?.[x.id]);
    update({ ...trip, ended: { status: all ? 'completed' : 'ended_early', reason: 'group_ended', by: group.owner || '', at: Date.now() } });
  }, [group?.ended]);

  // אם ההרפתקה נפתחה בלי חיבור לשרת – פותחים אותה עכשיו
  async function ensureRun(t) {
    if (t.runId) return t.runId;
    const p = loadProfile();
    try {
      const r = await post('/api/runs', {
        adventure_title: t.adventure.title,
        adventure_ref: t.adventure.curatedId || null,
        stop_ids: t.adventure.stops.map((s) => s.id),
        user_name: p?.name || null,
        user_email: p?.email || null,
      });
      return r.id;
    } catch {
      return null;
    }
  }

  if (trip === undefined) return <FlyingLoader full text="" />;
  if (!trip || !trip.adventure?.stops?.length) {
    return (
      <main dir="rtl" style={st.page} className="thv-page">
        <p style={st.empty}>אין הרפתקה פעילה. בחרו הרפתקה במסך הבית.</p>
        <button type="button" style={st.primary} onClick={() => router.push('/')}>למסך הבית</button>
      </main>
    );
  }

  const stops = trip.adventure.stops;
  const skipped = trip.skipped || {};
  const verifiedCount = stops.filter((s) => trip.verified[s.id]).length;
  const allDone = verifiedCount === stops.length;
  const handled = (s) => trip.verified[s.id] || skipped[s.id];
  const allHandled = stops.every(handled);

  // ---- אחרי שמירת דירוג (או דילוג) לתחנה ----
  async function finishStop(index, ratingData) {
    const s = stops[index];
    const v = { ...trip.verified[s.id], rating: ratingData?.rating || null, review: ratingData?.review || '', share: ratingData?.share !== false, photos: ratingData?.photos || [] };
    const next = { ...trip, verified: { ...trip.verified, [s.id]: v } };
    // עוברים אוטומטית לתחנה הבאה שעוד לא הושלמה (בסוף – מסך הסיום בלחיצה ארוכה)
    next.current = nextOpen(next, index);
    setRateFor(null);
    setDetail(null);
    const runId = await ensureRun(next);
    next.runId = runId;
    if (runId) {
      post(`/api/runs/${runId}/stop`, { place_id: s.id, rating: v.rating, review: v.review, photos: v.photos, is_public: v.share, verified_by: v.by, verified_at: new Date(v.at).toISOString() }).catch(() => {});
    }
    update(next);
    window.scrollTo(0, 0);
  }

  function nextOpen(t, index) {
    const sk = t.skipped || {};
    const i = stops.findIndex((x, j) => j > index && !t.verified[x.id] && !sk[x.id]);
    if (i >= 0) return i;
    const back = stops.findIndex((x) => !t.verified[x.id] && !sk[x.id]);
    return back >= 0 ? back : stops.length;
  }

  // דילוג על תחנה: לא נחשבת כהגעה, ועוברים לבאה
  function skipStop(index) {
    const s = stops[index];
    const next = { ...trip, skipped: { ...skipped, [s.id]: Date.now() } };
    next.current = nextOpen(next, index);
    setSkipFor(null);
    setDetail(null);
    update(next);
    window.scrollTo(0, 0);
  }

  // מי שיצר הרפתקה קבוצתית ועוד יש משתתפים באמצע – שואלים לפני שמסיימים לכולם
  const othersGoing = group?.isOwner ? (group.members || []).filter((m) => !m.isOwner && !m.finished) : [];
  function finishAll() {
    if (othersGoing.length && ending !== 'groupFinishYes') {
      setEnding('groupFinish');
      return;
    }
    setEnding(null);
    update({ ...trip, ended: { status: 'completed', at: Date.now() } });
    removeSaved(`stops:${stops.map((x) => x.id).join(',')}`); // סיימו – כבר לא צריך לשמור אותה ב"ההרפתקאות שלי"
    window.scrollTo(0, 0);
  }

  function markArrived(index, by) {
    const s = stops[index];
    let fresh = [];
    try {
      recordVisit(s, trip.adventure.title);
      fresh = checkAchievements(); // למשל: חמישה מקומות / שלושה אזורים
    } catch {}
    update({
      ...trip,
      verified: { ...trip.verified, [s.id]: { at: Date.now(), by } },
      achievements: [...(trip.achievements || []), ...fresh.map((a) => ({ id: a.id, icon: a.icon, title: a.title }))],
    });
    setRateFor(index);
  }

  // ---- מסך סיום ----
  if (trip.ended) {
    return (
      <Summary
        group={group}
        trip={trip}
        userPos={userPos}
        onDone={async (final) => {
          if (trip.finishSent) return;
          const complete = trip.ended.status === 'completed' && allDone;
          let coins = null;
          if (complete) {
            try {
              coins = awardAdventure(trip.startedAt, trip.adventure.title, adventurePoints(trip.adventure.stops)).coins;
            } catch {}
          }
          let achievements = trip.achievements || [];
          try {
            const fresh = checkAchievements();
            achievements = [...achievements, ...fresh.map((a) => ({ id: a.id, icon: a.icon, title: a.title }))];
            if (fresh.length && coins !== null) coins += fresh.length * ACHIEVEMENT_REWARD;
          } catch {}
          const runId = await ensureRun(trip);
          let emailed = null;
          if (runId) {
            try {
              emailed = (await post(`/api/runs/${runId}/finish`, {
                final_rating: final?.rating || null,
                final_review: final?.review || '',
                early_end_reason: final?.reason || trip.ended.reason,
                early_end_other: final?.reason ? final.other : trip.ended.other,
                worth_drive: final?.worth || null,
                drive_minutes: (trip.adventure.plan?.toStart?.minutes || 0) + (trip.adventure.plan?.back?.minutes || 0) || null,
                points: complete ? adventurePoints(trip.adventure.stops) : 0,
              })).emailed;
            } catch {}
          }
          try {
            recordDoneAdventure(trip);
          } catch {}
          update({ ...trip, runId, finishSent: true, final: final || null, coins, emailed, achievements });
        }}
        onHome={() => {
          saveTrip(null);
          router.push('/');
        }}
      />
    );
  }

  const firstOpen = stops.findIndex((x) => !handled(x));
  const current = allHandled ? -1 : handled(stops[Math.min(trip.current ?? 0, stops.length - 1)]) ? firstOpen : Math.min(trip.current ?? 0, stops.length - 1);
  const plan = trip.adventure.plan || {};
  // מרחק לכל תחנה: מנקודת היציאה לראשונה, ומהתחנה הקודמת לשאר
  const kmTo = (i) => {
    const l = i === 0 ? plan.toStart : plan.between?.[i - 1];
    if (l?.km) return l.km;
    const prev = i === 0 ? null : stops[i - 1];
    return prev && hasCoords(prev) && hasCoords(stops[i]) ? Math.round(airKm(prev, stops[i]) * 10) / 10 : null;
  };

  const skipModal =
    skipFor !== null ? (
      <Modal onClose={() => setSkipFor(null)}>
        <h2 style={st.modalTitle}>לדלג על {stops[skipFor].name}?</h2>
        <p style={st.modalText}>התחנה תסומן שדילגת עליה ונעבור לתחנה הבאה. המטבעות על ההרפתקה ניתנים רק כשמגיעים לכל התחנות.</p>
        <div style={st.modalActions}>
          <button type="button" style={st.primary} onClick={() => skipStop(skipFor)}>כן, לדלג</button>
          <button type="button" style={st.secondary} onClick={() => setSkipFor(null)}>ביטול</button>
        </div>
      </Modal>
    ) : null;

  // ---- מסך גדול של תחנה ----
  if (detail !== null) {
    return (
      <>
        <StopDetail
          stop={stops[detail]}
          index={detail}
          total={stops.length}
          isCurrent={detail === current}
          done={trip.verified[stops[detail].id]}
          wasSkipped={!!skipped[stops[detail].id]}
          userPos={userPos}
          locStatus={locStatus}
          lastFix={lastFix}
          admin={admin}
          onBack={() => setDetail(null)}
          onArrived={(by) => markArrived(detail, by)}
          onSkip={() => setSkipFor(detail)}
        />
        {rateFor !== null && <RateModal stop={stops[rateFor]} onSave={(r) => finishStop(rateFor, r)} onSkip={() => finishStop(rateFor, null)} />}
        {skipModal}
      </>
    );
  }

  // ---- רשימת התחנות ----
  return (
    <main dir="rtl" style={st.listPage} className="thv-page thv-wide">
      <div style={st.hero}>
        <AdventureMap stops={stops} route={trip.adventure.route} userPos={userPos} selected={current >= 0 ? current : null} focus={current >= 0 ? current : null} height={280} onSelect={(i) => setDetail(i)} />
      </div>

      <section style={st.listSheet}>
        <header style={st.top}>
          <div style={{ minWidth: 0 }}>
            <p style={st.kicker}>מצב הרפתקה</p>
            <h1 style={st.h1}>{trip.adventure.title}</h1>
            <p style={st.progressText}>
              {verifiedCount} מתוך {stops.length} תחנות הושלמו{Object.keys(skipped).length ? ` · דילגת על ${stops.filter((x) => skipped[x.id]).length}` : ''}
            </p>
            <p style={{ ...st.progressText, fontWeight: 800, color: '#C2520F' }}>ההרפתקה שווה <bdi dir="ltr">{adventurePoints(stops)}</bdi> נקודות</p>
          </div>
          <div style={{ display: 'grid', gap: 6, flex: '0 0 auto' }}>
            <button type="button" style={st.pauseBtn} onClick={() => router.push('/')}>
              עצירה
            </button>
            {!allHandled && (
              <button type="button" style={st.endBtn} onClick={() => setEnding('confirm')}>
                סיום מוקדם
              </button>
            )}
          </div>
        </header>
        <div style={st.progress} aria-hidden="true">
          {stops.map((s, i) => (
            <span key={s.id} style={{ ...st.seg, background: trip.verified[s.id] ? '#58CC02' : skipped[s.id] ? '#B9C3CF' : i === current ? '#E8782A' : '#E6DED2' }} />
          ))}
        </div>

        <h2 style={st.tourTitle}>רשימת התחנות</h2>
        <ol style={st.timeline}>
          {stops.map((s, i) => {
            const done = trip.verified[s.id];
            const sk = !done && skipped[s.id];
            const isCur = i === current;
            // כמה זמן נסיעה מהמקום שבו אני נמצא עכשיו (אם אין מיקום – מהתחנה הקודמת)
            // רק בתחנה הנוכחית (שאליה נוסעים עכשיו)
            const driveMin = !isCur ? null : userPos && hasCoords(s) ? estimateDrive(userPos, s).minutes : (i === 0 ? plan.toStart : plan.between?.[i - 1])?.minutes;
            const airM = userPos && hasCoords(s) ? airKm(userPos, s) * 1000 : null; // מרחק ממני (בקו אווירי)
            const dot = done ? '#22A06B' : sk ? '#B9C3CF' : isCur ? '#F26B1D' : '#D5DFEB';
            return (
              <li key={s.id} style={st.tItem}>
                <div style={st.rail} aria-hidden="true">
                  <span style={{ ...st.dot, borderColor: dot, background: isCur ? dot : '#fff' }}>{done ? '✓' : ''}</span>
                  {i < stops.length - 1 && <span style={st.railLine} />}
                </div>
                <div style={{ flex: 1, minWidth: 0, paddingBottom: 14 }}>
                  <p style={st.tLabel}>
                    תחנה {i + 1}
                    {isCur && <span style={st.here}>אתה כאן</span>}
                    {done && <span style={st.doneTag}>{done.by === 'admin' ? 'אומת ע"י מנהל' : 'הגעת'}</span>}
                    {sk && <span style={st.skipTag}>דילגת</span>}
                    {s.onTheWay && <span style={st.skipTag}>תחנה בדרך</span>}
                  </p>
                  <div
                    style={{ ...st.tCard, cursor: 'default', ...(isCur ? st.tCardCur : null), ...(sk ? { opacity: 0.6 } : null) }}
                    aria-current={isCur ? 'step' : undefined}
                  >
                    <span style={{ ...st.tThumb, ...(s.image ? { backgroundImage: `url(${thumb(s.image, 384)})` } : null) }} aria-hidden="true">
                      {s.image ? null : <TypeIcon type={s.type} size={24} />}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 4 }}>
                      <b style={st.tName}>{s.name}</b>
                      {s.description ? <span style={st.tDesc}>{s.description}</span> : <span style={st.tDesc}><TypeIcon type={s.type} /> {s.type}</span>}
                      <span style={st.tMetrics}>
                        <span><b style={st.metric}>{s.visitMinutes || ''}</b>/דק'</span>
                        {airM !== null ? <span><Icon name="pin" size={14} style={{ verticalAlign: '-2px' }} /> <b style={st.metric}>{airM < 1000 ? `${Math.round(airM)} מ'` : formatKm(airM / 1000)}</b> ממך</span> : null}
                        {driveMin ? <span><Icon name="car" size={14} style={{ verticalAlign: '-2px' }} /> <b style={st.metric}>{formatMinutes(driveMin)}</b>{userPos ? ' נסיעה' : ''}</span> : null}
                        <span style={st.tType}><TypeIcon type={s.type} /> {s.type}</span>
                      </span>
                    </span>
                    <button type="button" style={{ ...(isCur ? BTN : BTN_SOFT), ...st.detailBtn }} onClick={() => setDetail(i)} aria-label={`פרטי התחנה ${s.name}`}>
                      פרטי התחנה
                    </button>
                  </div>
                  {/* הרפתקה קבוצתית: האייקון של מי שכבר הגיע לתחנה הזו, ושל מי שבדרך אליה עכשיו */}
                  <StopFaces group={group} stop={s} index={i} />
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* הרפתקה קבוצתית: הסטטוס של כל משתתף – באיזו תחנה הוא, כמה תחנות עבר, ואם סיים */}
      {trip.invite ? <GroupStrip group={group} stops={stops} /> : null}

      {/* טיול בכיוון אחד: אחרי כל התחנות, לפני שמסיימים – עוד מקום ליד נקודת הסיום */}
      {allHandled && plan.end ? <NearEnd end={plan.end} skip={stops.map((s) => s.id)} /> : null}

      <footer style={{ ...st.footer, bottom: 'calc(64px + env(safe-area-inset-bottom, 0px))', paddingBottom: 26 }}>
        <div style={st.footInner}>
          {allHandled ? (
            <>
              <p style={st.eta}>{stops.some((s) => skipped[s.id]) ? 'סיימת את המסלול (דילגת על חלק מהתחנות)' : 'עברת את כל התחנות!'}</p>
              <HoldButton onConfirm={finishAll} />
            </>
          ) : (
            <CurrentActions
              stop={stops[current]}
              index={current}
              userPos={userPos}
              locStatus={locStatus}
              lastFix={lastFix}
              admin={admin}
              onArrived={(by) => markArrived(current, by)}
              onSkip={() => setSkipFor(current)}
              onOpen={() => setDetail(current)}
            />
          )}
        </div>
      </footer>

      {rateFor !== null && <RateModal stop={stops[rateFor]} onSave={(r) => finishStop(rateFor, r)} onSkip={() => finishStop(rateFor, null)} />}
      {skipModal}
      {ending === 'confirm' && (
        <Modal onClose={() => setEnding(null)}>
          <h2 style={st.modalTitle}>לסיים את ההרפתקה?</h2>
          <p style={st.modalText}>בטוח שאתה רוצה לסיים למרות שלא הגעת לכל המקומות? המטבעות ניתנים רק כשמגיעים לכל התחנות.</p>
          {othersGoing.length ? <p style={{ ...st.modalText, color: '#B42318', fontWeight: 700 }}>זו הרפתקה קבוצתית: אם תסיים, היא תסתיים לכולם – {othersGoing.map((m) => m.name).join(', ')} לא יוכלו להמשיך, ואף אחד לא יקבל את הבונוס.</p> : null}
          <div style={st.modalActions}>
            <button
              type="button"
              style={st.danger}
              onClick={() => {
                // בלי אף תחנה – שואלים למה במסך הסיום (ולא פעמיים)
                if (verifiedCount === 0) {
                  setEnding(null);
                  update({ ...trip, ended: { status: 'ended_early', at: Date.now() } });
                  window.scrollTo(0, 0);
                } else setEnding('reason');
              }}
            >
              כן, לסיים
            </button>
            <button type="button" style={st.secondary} onClick={() => setEnding(null)}>להמשיך בהרפתקה</button>
          </div>
        </Modal>
      )}
      {ending === 'groupFinish' && (
        <Modal onClose={() => setEnding(null)}>
          <h2 style={st.modalTitle}>לסיים לפני שכולם סיימו?</h2>
          <p style={st.modalText}>
            {othersGoing.map((m) => m.name).join(', ')} עוד באמצע ההרפתקה. אם תסיים עכשיו, ההרפתקה תסתיים לכולם: הם לא יוכלו להמשיך, ואף אחד לא יקבל את הבונוס הקבוצתי.
          </p>
          <div style={st.modalActions}>
            <button
              type="button"
              style={st.danger}
              onClick={() => {
                setEnding(null);
                update({ ...trip, ended: { status: 'completed', at: Date.now() } });
                removeSaved(`stops:${stops.map((x) => x.id).join(',')}`);
                window.scrollTo(0, 0);
              }}
            >
              כן, לסיים לכולם
            </button>
            <button type="button" style={st.secondary} onClick={() => setEnding(null)}>
              לחכות להם
            </button>
          </div>
        </Modal>
      )}
      {ending === 'reason' && (
        <ReasonModal
          onCancel={() => setEnding(null)}
          onConfirm={(reason, other) => {
            setEnding(null);
            update({ ...trip, ended: { status: 'ended_early', reason, other, at: Date.now() } });
            window.scrollTo(0, 0);
          }}
        />
      )}
      {/* סיימתם את כל התחנות – חלון: עוד עצירה באזור או בדרך הביתה (לא בהרפתקה קבוצתית – שם התחנות משותפות) */}
      {/* רק אחרי שדירגו ושלחו את המשוב על התחנה האחרונה */}
      {allHandled && rateFor === null && stops.every((s) => skipped[s.id] || 'rating' in (trip.verified[s.id] || {})) && !trip.ended && !trip.extraAsked && !trip.invite ? (
        <ExtraStopModal
          lastStop={stops[stops.length - 1]}
          someSkipped={stops.some((s) => skipped[s.id])}
          target={plan.end || plan.origin}
          oneWay={!!plan.end}
          skip={stops.map((s) => s.id)}
          onClose={() => update({ ...trip, extraAsked: true })}
          onAdd={(place) => {
            update({ ...trip, extraAsked: true, current: stops.length, adventure: { ...trip.adventure, stops: [...stops, place] } });
            window.scrollTo(0, 0);
          }}
        />
      ) : null}
      {/* הסרגל התחתון נשאר גם בזמן הרפתקה – הכפתור האמצעי ירוק ומחזיר לכאן */}
      <TabBar active="go" />
    </main>
  );
}

// ---------- אימות הגעה (משותף לרשימה ולמסך הגדול) ----------
function useVerify(stop, lastFix, onArrived) {
  const [verify, setVerify] = useState({ state: 'idle' });
  const radius = stop?.radius || DEFAULT_RADIUS;
  useEffect(() => setVerify({ state: 'idle' }), [stop?.id]);

  function judge(me) {
    const meters = airKm(me, stop) * 1000;
    const slack = Math.min(me.accuracy || 0, 1000); // מתחשבים בדיוק של ה-GPS
    if (meters - slack <= radius) onArrived('gps');
    else setVerify({ state: 'far', meters });
  }
  function check() {
    if (!hasCoords(stop)) return setVerify({ state: 'noLocation', reason: 'stop' });
    if (!navigator.geolocation) return setVerify({ state: 'noLocation', reason: 'device' });
    if (lastFix.current && Date.now() - lastFix.current.at < 15000) return judge(lastFix.current);
    setVerify({ state: 'checking' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        lastFix.current = { ...me, at: Date.now() };
        judge(me);
      },
      (err) => {
        if (err.code !== 1 && lastFix.current) return judge(lastFix.current);
        setVerify({ state: 'noLocation', reason: err.code === 1 ? 'permission' : 'timeout' });
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 },
    );
  }
  return { verify, check, radius };
}

// הכפתורים בתחתית: אמת הגעה / דלג (+ אימות מנהל), עם ההודעות של האימות
function VerifyButtons({ stop, verify, check, radius, locStatus, admin, onArrived, onSkip }) {
  return (
    <>
      {verify.state === 'far' && (
        <p style={st.warn}>
          נראה שעוד לא הגעת: המקום במרחק {verify.meters < 1000 ? `${Math.round(verify.meters)} מטר` : formatKm(verify.meters / 1000)}. צריך להיות עד {radius} מטר ממנו.
        </p>
      )}
      {verify.state === 'noLocation' && (
        <div style={st.warnBox}>
          <span>
            {verify.reason === 'stop' && 'למקום הזה אין מיקום מדויק, ולכן אי אפשר לאמת ב-GPS.'}
            {verify.reason === 'permission' && 'אין גישה למיקום, ולכן אי אפשר לאמת ב-GPS.'}
            {verify.reason === 'device' && 'המכשיר לא תומך באיתור מיקום.'}
            {verify.reason === 'timeout' && 'לא הצלחנו לקבל מיקום מה-GPS.'}
          </span>
          <button type="button" style={st.manual} onClick={() => onArrived('manual')}>אני כאן, אישור ידני</button>
        </div>
      )}
      <div style={st.actionRow}>
        <button type="button" style={st.primary} onClick={check} disabled={verify.state === 'checking'}>
          {verify.state === 'checking' ? 'בודקים מיקום...' : 'אמת הגעה'}
        </button>
        <button type="button" style={st.skipBtn} onClick={onSkip}>
          דלג ←
        </button>
      </div>
      {admin && (
        <button type="button" style={st.adminBtn} onClick={() => onArrived('admin')}>
          אימות מנהל (בלי להיות במקום)
        </button>
      )}
      {locStatus === 'denied' && verify.state === 'idle' && <p style={st.small}>אין גישה למיקום. אפשר לאפשר אותה בהגדרות הדפדפן.</p>}
    </>
  );
}

// בתחתית הרשימה: התחנה הנוכחית, כמה רחוק היא, ואמת / דלג
function CurrentActions({ stop, index, userPos, locStatus, lastFix, admin, onArrived, onSkip, onOpen }) {
  const v = useVerify(stop, lastFix, onArrived);
  const air = userPos && hasCoords(stop) ? airKm(userPos, stop) * 1000 : null;
  return (
    <>
      <button type="button" style={st.curRow} onClick={onOpen}>
        <span style={{ ...st.num, background: '#F26B1D' }}>{index + 1}</span>
        <span style={{ flex: 1, minWidth: 0, textAlign: 'start' }}>
          <b>{stop.name}</b>
          {air !== null ? <span style={st.curDist}> · {air < 1000 ? `${Math.round(air)} מ'` : formatKm(air / 1000)} ממך</span> : null}
        </span>
        <span style={st.curMore}>פרטים ›</span>
      </button>
      <VerifyButtons stop={stop} {...v} locStatus={locStatus} admin={admin} onArrived={onArrived} onSkip={onSkip} />
    </>
  );
}


// ---------- דף פרטי תחנה ----------
function StopDetail({ stop, index, total, isCurrent, done, wasSkipped, userPos, locStatus, lastFix, admin, onBack, onArrived, onSkip }) {
  const [drive, setDrive] = useState(null);
  const [walkOpen, setWalkOpen] = useState(false); // מפת מסלול ההליכה
  const v = useVerify(stop, lastFix, onArrived);
  const images = [stop.image, ...(stop.gallery || [])].filter(Boolean);
  const gear = useMemo(() => equipmentFor(stop), [stop]);

  useEffect(() => {
    if (!userPos || !hasCoords(stop)) return;
    let alive = true;
    driveTime(userPos, stop).then((r) => alive && setDrive(r));
    return () => {
      alive = false;
    };
  }, [stop.id, Math.round((userPos?.lat || 0) * 100), Math.round((userPos?.lng || 0) * 100)]); // eslint-disable-line react-hooks/exhaustive-deps

  const air = userPos && hasCoords(stop) ? airKm(userPos, stop) * 1000 : null;

  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingBottom: isCurrent && !done ? 330 : 120 }}>
      <button type="button" style={st.back} onClick={onBack}>→ לרשימת התחנות</button>

      <div style={st.gallery} aria-label="תמונות">
        {images.length ? (
          images.map((src, i) => <img key={src + i} src={thumb(src, 1080)} alt={i === 0 ? stop.name : ''} style={st.galleryImg} />)
        ) : (
          <div style={st.galleryEmpty} aria-hidden="true"><TypeIcon type={stop.type} size={44} /></div>
        )}
      </div>

      <header style={{ display: 'grid', gap: 6 }}>
        <p style={st.kicker}>
          תחנה {index + 1} מתוך {total}
          {isCurrent && !done ? <span style={st.here}>אתה כאן</span> : null}
        </p>
        <h1 style={st.h1}>{stop.name}</h1>
        <div style={st.chips}>
          <span style={st.tag}><TypeIcon type={stop.type} /> {stop.type}</span>
          <span style={st.chip}>{stop.difficulty}</span>
          <span style={st.chip}>ביקור {stop.visitTime}</span>
        </div>
      </header>

      {/* כל הפרטים. הניווט (לחנייה ברכב, ולנקודה ברגל) – למטה */}
      <PlaceInfo place={stop} showSpot nav={false} gear={gear.items.join(', ')} />

      <Reviews placeIds={[stop.id]} limit={3} />

      {done && <p style={st.success}>{done.by === 'manual' ? 'אישרת שהגעת לכאן' : 'הגעת לכאן'}{done.rating ? ` · דירגת ${done.rating}/5` : ''}</p>}
      {wasSkipped && !done && <p style={st.hint}>דילגת על התחנה הזו.</p>}
      {!isCurrent && !done && !wasSkipped && <p style={st.hint}>אפשר לאמת הגעה או לדלג רק בתחנה הנוכחית.</p>}

      {/* תחתית המסך – תמיד גלויה, גם כשגוללים: ניווט לחנייה (ברכב) ולנקודה (ברגל), ובתחנה הנוכחית גם אימות הגעה */}
      <footer style={st.footer}>
        <div style={st.footInner}>
          <NavButtons place={stop} row />
          {/* מסלול ההליכה מהחניה לנקודה – על מפה, עם המיקום שלי */}
          {!stop.atCar && (typeof stop.spotLat === 'number' || stop.hasWalkPath) ? (
            <button type="button" onClick={() => setWalkOpen(true)} style={st.walkBtn}>
              מסלול ההליכה על המפה
            </button>
          ) : null}
          {walkOpen ? <WalkMap stop={stop} onClose={() => setWalkOpen(false)} /> : null}
          {isCurrent && !done && (
          <>
            {userPos && hasCoords(stop) && (
              <p style={st.eta}>
                {air < 1000 ? `${Math.round(air)} מ'` : formatKm(air / 1000)} ממך
                {drive ? ` · ${drive.estimated ? 'כ-' : ''}${formatMinutes(drive.minutes)} נסיעה` : ''}
              </p>
            )}
            <VerifyButtons stop={stop} {...v} locStatus={locStatus} admin={admin} onArrived={onArrived} onSkip={onSkip} />
          </>
          )}
        </div>
      </footer>
    </main>
  );
}

// ---------- חלונות ----------
function Modal({ children, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div style={st.overlay} role="dialog" aria-modal="true">
      <div style={st.sheet}>{children}</div>
    </div>
  );
}

// תמונה של מטייל: מקטינים במכשיר (עד 1280 פיקסלים) ומעלים
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('no blob'))), 'image/jpeg', 0.82);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function RateModal({ stop, onSave, onSkip }) {
  const [photos, setPhotos] = useState([]); // קישורים לתמונות שהועלו
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  async function add(files) {
    setErr('');
    setUploading(true);
    try {
      for (const f of [...files].slice(0, 4 - photos.length)) {
        const fd = new FormData();
        fd.append('file', new File([await shrinkPhoto(f)], 'photo.jpg', { type: 'image/jpeg' }));
        const res = await fetch('/api/photos', { method: 'POST', body: fd });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || 'ההעלאה נכשלה');
        setPhotos((p) => [...p, j.url].slice(0, 4));
      }
    } catch (e) {
      setErr(e.message || 'ההעלאה נכשלה');
    }
    setUploading(false);
  }
  return (
    <Modal>
      <p style={st.arrived}>הגעת ל{stop.name}!</p>
      <PhoenixRating
        share
        title="איך הייתה התחנה?"
        onSubmit={(r) => onSave({ ...r, photos })}
        submitLabel="שמירה והמשך"
        busy={uploading}
      />
      <div style={st.photoRow}>
        {photos.map((u) => (
          <span key={u} style={{ ...st.photoThumb, backgroundImage: `url(${thumb(u, 384)})` }}>
            <button type="button" style={st.photoX} onClick={() => setPhotos((p) => p.filter((x) => x !== u))} aria-label="הסרת התמונה">✕</button>
          </span>
        ))}
        {photos.length < 4 && (
          <label style={{ ...st.photoAdd, opacity: uploading ? 0.6 : 1 }}>
            {uploading ? 'מעלים...' : photos.length ? 'עוד תמונה' : 'הוספת תמונה'}
            <input type="file" accept="image/*" multiple disabled={uploading} style={{ display: 'none' }} onChange={(e) => e.target.files?.length && add(e.target.files)} />
          </label>
        )}
      </div>
      {err ? <p style={{ margin: 0, color: '#C0392B', fontSize: 13, textAlign: 'center' }}>{err}</p> : null}
    </Modal>
  );
}

function ReasonModal({ onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const [other, setOther] = useState('');
  return (
    <Modal onClose={onCancel}>
      <h2 style={st.modalTitle}>למה מסיימים מוקדם?</h2>
      <div style={{ display: 'grid', gap: 8 }} role="radiogroup">
        {EARLY_REASONS.map((r) => (
          <label key={r} style={{ ...st.radio, ...(reason === r ? st.radioOn : null) }}>
            <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
            {r}
          </label>
        ))}
        {reason === 'אחר' && (
          <textarea value={other} onChange={(e) => setOther(e.target.value)} rows={2} maxLength={300} placeholder="ספרו לנו בכמה מילים" style={st.ta} aria-label="סיבה אחרת" />
        )}
      </div>
      <div style={st.modalActions}>
        <button type="button" style={{ ...st.danger, opacity: reason ? 1 : 0.45 }} disabled={!reason} onClick={() => onConfirm(reason, other.trim())}>
          המשך לסיום
        </button>
        <button type="button" style={st.secondary} onClick={onCancel}>ביטול</button>
      </div>
    </Modal>
  );
}

// סיום בלי אף תחנה: למה ההרפתקה לא יצאה לפועל (בחירה + כתיבה חופשית)
function NoStopsReason({ busy, initial, onSubmit }) {
  const [reason, setReason] = useState(NO_STOPS_REASONS.includes(initial) ? initial : '');
  const [text, setText] = useState('');
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <h2 style={{ ...st.h2, margin: 0 }}>למה לא יצאתם להרפתקה?</h2>
      <p style={{ ...st.small, margin: 0 }}>זה עוזר לנו להציע הרפתקאות שמתאימות יותר.</p>
      <div style={{ display: 'grid', gap: 8 }} role="radiogroup" aria-label="סיבה">
        {NO_STOPS_REASONS.map((r) => (
          <label key={r} style={{ ...st.radio, ...(reason === r ? st.radioOn : null) }}>
            <input type="radio" name="noStops" value={r} checked={reason === r} onChange={() => setReason(r)} />
            {r}
          </label>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={500} placeholder="רוצים להוסיף משהו? (לא חובה)" style={st.ta} aria-label="הסבר" />
      <button
        type="button"
        style={{ ...st.primary, opacity: reason ? 1 : 0.45 }}
        disabled={!reason || busy}
        onClick={() => onSubmit({ rating: null, review: text.trim(), reason, other: reason === 'אחר' ? text.trim() : '' })}
      >
        {busy ? 'שולחים...' : 'שליחה'}
      </button>
    </div>
  );
}

// ---------- מסך סיום ----------
function Summary({ trip, group, userPos, onDone, onHome }) {
  const [busy, setBusy] = useState(false);
  const [worth, setWorth] = useState(null); // "האם הנסיעה הייתה שווה?" אגודל למעלה = 3 / למטה = 1
  const stops = trip.adventure.stops;
  const done = stops.filter((s) => trip.verified[s.id]).length;
  const complete = trip.ended.status === 'completed' && done === stops.length;

  async function finish(final) {
    setBusy(true);
    await onDone(worth ? { ...(final || {}), worth } : final);
    setBusy(false);
  }

  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingBottom: 40 }}>
      <section style={st.doneHead}>
        <div style={{ color: '#E8782A', display: 'flex', justifyContent: 'center' }} aria-hidden="true"><Icon name={complete ? 'star' : 'flag'} size={48} stroke={1.8} /></div>
        <h1 style={{ ...st.h1, textAlign: 'center' }}>{complete ? 'ההרפתקה הושלמה!' : 'ההרפתקה נעצרה'}</h1>
        <p style={st.progressText}>{trip.adventure.title} · {done} מתוך {stops.length} תחנות</p>
        {trip.ended.reason === 'group_ended' ? <p style={{ ...st.small, fontWeight: 700 }}>{trip.ended.by || 'מי שיצר את ההרפתקה'} סיים/ה את ההרפתקה הקבוצתית, אז היא הסתיימה לכולם.</p> : null}
        {complete ? (
          <div style={st.reward} role="status"><img src="/coin.png" alt="" style={st.coin} /><b><bdi dir="ltr">+{adventurePoints(trip.adventure.stops)}</bdi> נקודות</b>{trip.coins ? <span style={{ color: '#A07A2A' }}> · יש לך {trip.coins}</span> : null}</div>
        ) : (
          <p style={st.small}>
            הרפתקה נחשבת שהושלמה (ומקבלים מטבעות) רק כשמגיעים לכל התחנות{stops.some((s) => trip.skipped?.[s.id]) ? ' – דילגת על חלק מהן' : ''}.
            {done ? ` ${done === 1 ? 'המקום שהיית בו נשמר' : `${done} המקומות שהיית בהם נשמרו`} במפה שלך.` : ''}
          </p>
        )}
        {trip.achievements?.length ? (
          <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 6 }} aria-label="הישגים חדשים">
            {trip.achievements.map((a) => (
              <li key={a.id} style={{ background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 14, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <span aria-hidden="true" style={{ color: '#B4561B', display: 'flex' }}><Icon name={achIcon(a.icon)} size={22} /></span>
                <span style={{ flex: 1 }}>הישג חדש: {a.title}</span>
                <bdi dir="ltr" style={{ color: '#B4470F' }}>+{ACHIEVEMENT_REWARD}</bdi>
              </li>
            ))}
          </ul>
        ) : null}
        {/* הרפתקה קבוצתית: מי סיים, והבונוס כשכולם מסיימים */}
        {group ? (
          <div style={{ marginTop: 12, width: '100%' }}>
            {!group.allFinished ? <p style={st.small}>מחכים שכולם יסיימו – ואז כל המשתתפים מקבלים את הבונוס. נעדכן אותך כשזה יקרה.</p> : null}
          </div>
        ) : null}
      </section>

      <section style={st.box}>
        {trip.finishSent ? (
          <p style={{ ...st.success, margin: 0 }}>
            תודה!{trip.final?.rating ? ` דירגת את ההרפתקה ${trip.final.rating}/5.` : ''}
          </p>
        ) : done === 0 ? (
          <NoStopsReason busy={busy} initial={trip.ended.reason} onSubmit={finish} />
        ) : (
          <>
          {/* בטיול בכיוון אחד (נקודת סיום אחרת), או כשלא סיימו את כל התחנות – לא שואלים */}
          {trip.adventure.plan?.end || !complete ? null : (
          <div role="radiogroup" aria-label="האם הנסיעה הייתה שווה?" style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
            <b style={{ fontSize: 17 }}>האם הנסיעה הייתה שווה?</b>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                [3, 'thumbUp', 'כן, הייתה שווה'],
                [1, 'thumbDown', 'לא הייתה שווה'],
              ].map(([v, label, aria]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={worth === v}
                  aria-label={aria}
                  onClick={() => setWorth(worth === v ? null : v)}
                  style={{ flex: 1, padding: '10px 4px', borderRadius: 14, display: 'flex', justifyContent: 'center', cursor: 'pointer', fontFamily: 'inherit', border: worth === v ? '1.5px solid #E8782A' : '1.5px solid #E6DED2', background: worth === v ? '#FFF4EA' : '#fff', color: '#1F2A33' }}
                >
                  <Icon name={label} size={28} style={{ color: worth === v ? '#D9691C' : '#6B6157' }} />
                </button>
              ))}
            </div>
          </div>
          )}
          <PhoenixRating
            title="איך הייתה ההרפתקה?"
            placeholder="ביקורת על ההרפתקה כולה"
            submitLabel="שליחה"
            skipLabel="דלג"
            busy={busy}
            onSubmit={finish}
            onSkip={() => finish(null)}
          />
          </>
        )}
      </section>

      <AdventureRouteMap stops={stops} route={trip.adventure.route} origin={trip.adventure.plan?.origin || null} height={240} />

      <ol style={st.cards}>
        {stops.map((s, i) => {
          const v = trip.verified[s.id];
          return (
            <li key={s.id} style={st.sumItem}>
              <span style={{ ...st.num, background: v ? '#22A06B' : '#CBD5E1' }}>{v ? '✓' : '–'}</span>
              <span style={{ flex: 1 }}>{i + 1}. {s.name}</span>
              <span style={st.small}>{v ? (v.rating ? `${v.rating}/5` : 'הגעת') : trip.skipped?.[s.id] ? 'דילגת' : 'לא הגעת'}</span>
            </li>
          );
        })}
      </ol>

      {/* בטיול בכיוון אחד ההמלצה על עוד תחנה מופיעה לפני הסיום, לא כאן */}
      {trip.adventure.plan?.end ? null : <GoBack origin={trip.adventure.plan?.origin} userPos={userPos} lastStop={stops[stops.length - 1]} skip={stops.map((s) => s.id)} />}

      <button type="button" style={st.primary} disabled={busy} onClick={async () => { if (!trip.finishSent) await finish(null); onHome(); }}>
        חזרה למסך הבית
      </button>
    </main>
  );
}

// הדרך חזרה לנקודת היציאה
// חלון אחרי שהשלמתם את כל התחנות: הצעה אחת לעצירה נוספת – בדרך הביתה (/ לנקודת הסיום), ואם אין – באזור.
// רק מקום שעוד לא ביקרו בו. בוחרים – הוא נוסף כתחנה נוספת בהרפתקה
function ExtraStopModal({ lastStop, target, oneWay, skip, someSkipped, onAdd, onClose }) {
  const [offer, setOffer] = useState(undefined); // undefined = מחפש, null = אין
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!hasCoords(lastStop)) return setOffer(null);
    const seen = Object.keys(loadVisited());
    const at = `lat=${lastStop.lat.toFixed(5)}&lng=${lastStop.lng.toFixed(5)}&skip=${[...skip, ...seen].slice(0, 50).join(',')}`;
    const get = (url) => fetch(url).then((r) => r.json()).then((d) => d.stops || []).catch(() => []);
    (async () => {
      const way = hasCoords(target) ? await get(`/api/way-home?${at}&olat=${target.lat.toFixed(5)}&olng=${target.lng.toFixed(5)}`) : [];
      if (way[0]) return setOffer({ ...way[0], kind: 'way' });
      const area = await get(`/api/near-end?${at}`);
      setOffer(area[0] ? { ...area[0], kind: 'area' } : null);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // אין שום מקום מתאים – סוגרים בלי להציג
  useEffect(() => {
    if (offer === null) onClose();
  }, [offer]); // eslint-disable-line react-hooks/exhaustive-deps

  async function add() {
    setAdding(true);
    // הפרטים המלאים של המקום (תיאור, חניה, תמונות...) – כמו בשאר התחנות
    const full = await fetch(`/api/places?id=${encodeURIComponent(offer.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    const { kind, ...place } = offer;
    onAdd({ ...place, ...(full?.id ? full : {}) });
  }

  if (offer === null) return null;
  const w = offer;
  const note = !w ? '' : w.kind === 'way' ? (w.extraMinutes ? `מאריך את הדרך ${oneWay ? 'לנקודת הסיום' : 'הביתה'} בכ-${formatMinutes(w.extraMinutes)}` : '') : w.driveMinutes ? `כ-${formatMinutes(w.driveMinutes)} נסיעה מכאן` : '';
  return (
    <Modal onClose={onClose}>
      <h2 style={st.modalTitle}>{someSkipped ? 'סיימתם את המסלול!' : 'השלמתם את כל התחנות!'}</h2>
      {!w ? (
        <p style={st.modalText}>מחפש עוד מקום שווה בסביבה...</p>
      ) : (
        <>
          <p style={st.modalText}>{w.kind === 'way' ? `רוצים לעצור עוד פעם ${oneWay ? 'בדרך' : 'בדרך הביתה'}?` : 'רוצים עוד עצירה באזור?'}</p>
          <div style={st.homeStop}>
            <span style={{ ...st.homeThumb, ...(w.image ? { backgroundImage: `url(${thumb(w.image, 384)})` } : null) }} aria-hidden="true">
              {w.image ? null : <Icon name="pin" size={20} />}
            </span>
            <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
              <b>{w.name}</b>
              <small style={{ color: MUTED }}>{[w.type, note, w.visitMinutes ? `ביקור כ-${formatMinutes(w.visitMinutes)}` : ''].filter(Boolean).join(' · ')}</small>
            </div>
          </div>
          <button type="button" style={BTN} disabled={adding} onClick={add}>
            {adding ? 'מוסיף...' : 'להוסיף עצירה'}
          </button>
        </>
      )}
      <div style={st.modalActions}>
        <button type="button" style={st.secondary} onClick={onClose}>
          לא תודה, לסיים
        </button>
      </div>
    </Modal>
  );
}

function NearEnd({ end, skip }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    if (!hasCoords(end)) return;
    let alive = true;
    fetch(`/api/near-end?lat=${end.lat.toFixed(5)}&lng=${end.lng.toFixed(5)}&skip=${skip.join(',')}`)
      .then((r) => r.json())
      .then((d) => alive && setList(d.stops || []))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [end?.lat, end?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list?.length) return null;
  return (
    <section style={st.box}>
      <p style={{ margin: 0, fontWeight: 700 }}>לפני שמסיימים – עוד תחנה ליד {end.label || 'נקודת הסיום'}?</p>
      <div style={st.homeStops}>
        {list.map((w) => (
          <div key={w.id} style={st.homeStop}>
            <span style={{ ...st.homeThumb, ...(w.image ? { backgroundImage: `url(${thumb(w.image, 384)})` } : null) }} aria-hidden="true">{w.image ? null : <Icon name="pin" size={20} />}</span>
            <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
              <b>{w.name}</b>
              <small style={{ color: MUTED }}>
                {w.type} · כ-{formatMinutes(w.driveMinutes)} מ{end.label || 'נקודת הסיום'}{w.visitMinutes ? ` · ביקור כ-${formatMinutes(w.visitMinutes)}` : ''}
              </small>
            </div>
            <a href={wazeLink(hasCoords({ lat: w.spotLat, lng: w.spotLng }) ? { lat: w.spotLat, lng: w.spotLng } : w)} onClick={openWaze(hasCoords({ lat: w.spotLat, lng: w.spotLng }) ? { lat: w.spotLat, lng: w.spotLng } : w)} style={{ ...st.navBtn, ...st.waze, flex: '0 0 auto', padding: '8px 12px' }} aria-label={`ניווט ל${w.name} ב-Waze`}>
              ניווט
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}

function GoBack({ origin, userPos, lastStop, skip = [] }) {
  const [drive, setDrive] = useState(null);
  const [extra, setExtra] = useState(null); // הצעות לעצירה בדרך הביתה
  const from = userPos || (hasCoords(lastStop) ? lastStop : null);
  // "עוד עצירה בדרך הביתה?" – מקומות קצרים על הדרך, עם בכמה זמן זה מאריך את הדרך
  useEffect(() => {
    if (!hasCoords(origin) || !from) return;
    let alive = true;
    const q = new URLSearchParams({ lat: from.lat.toFixed(5), lng: from.lng.toFixed(5), olat: origin.lat.toFixed(5), olng: origin.lng.toFixed(5), skip: skip.join(',') });
    fetch(`/api/way-home?${q}`)
      .then((r) => r.json())
      .then((d) => alive && setExtra(d.stops || []))
      .catch(() => alive && setExtra([]));
    return () => {
      alive = false;
    };
  }, [origin?.lat, origin?.lng, Math.round((from?.lat || 0) * 100), Math.round((from?.lng || 0) * 100)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!hasCoords(origin) || !from) return;
    let alive = true;
    driveTime(from, origin).then((r) => alive && setDrive(r));
    return () => {
      alive = false;
    };
  }, [origin?.lat, origin?.lng, from?.lat, from?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hasCoords(origin)) return null;
  const name = origin.label === 'המיקום שלך' ? 'נקודת היציאה' : origin.label;
  return (
    <section style={st.box}>
      <p style={{ margin: 0, fontWeight: 700 }}>
        חזרה ל{name}
        {drive ? <span style={{ fontWeight: 500, color: '#5B6677' }}> · {drive.estimated ? 'כ-' : ''}{formatMinutes(drive.minutes)} · {formatKm(drive.km)}</span> : null}
      </p>
      <div style={st.navRow}>
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${origin.lat},${origin.lng}`} onClick={openApp(origin, 'gmaps')} style={st.navBtn}>Google Maps</a>
        <a href={wazeLink(origin)} onClick={openWaze(origin)} style={{ ...st.navBtn, ...st.waze }}>Waze</a>
      </div>
      {extra?.length ? (
        <div style={st.homeStops}>
          <p style={{ margin: 0, fontWeight: 700 }}>רוצים לעצור במקום נוסף בדרך הביתה?</p>
          {extra.map((w) => (
            <div key={w.id} style={st.homeStop}>
              <span style={{ ...st.homeThumb, ...(w.image ? { backgroundImage: `url(${thumb(w.image, 384)})` } : null) }} aria-hidden="true">{w.image ? null : <Icon name="pin" size={20} />}</span>
              <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                <b>{w.name}</b>
                <small style={{ color: MUTED }}>
                  {w.type} · מאריך את הדרך הביתה בכ-{formatMinutes(w.extraMinutes)}
                </small>
              </div>
              <a href={wazeLink(w)} onClick={openWaze(w)} style={{ ...st.navBtn, ...st.waze, flex: '0 0 auto', padding: '8px 12px' }} aria-label={`ניווט ל${w.name} ב-Waze`}>
                ניווט
              </a>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

const INK = '#1F2A33';
const MUTED = '#5B6677';
const LINE = '#E3EAF3';
const pill = { border: 0, borderRadius: 18, fontSize: 17, fontWeight: 900, cursor: 'pointer', fontFamily: 'inherit', padding: '13px 0', width: '100%' };

const st = {
  homeStops: { display: 'grid', gap: 8, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${LINE}` },
  homeStop: { display: 'flex', alignItems: 'center', gap: 10, background: '#F6F9FC', borderRadius: 14, padding: 8 },
  homeThumb: { width: 46, height: 46, borderRadius: 12, background: '#FFF0DF center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  photoRow: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  photoThumb: { width: 64, height: 64, borderRadius: 12, background: '#EEF1F5 center/cover no-repeat', position: 'relative' },
  photoX: { position: 'absolute', top: -6, left: -6, width: 22, height: 22, borderRadius: '50%', border: 0, background: '#1F2A33', color: '#fff', fontSize: 12, cursor: 'pointer' },
  photoAdd: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 999, border: '2px dashed #B9C6D6', background: '#fff', color: '#EE7A16', fontWeight: 700, fontSize: 14, cursor: 'pointer' },
  page: { minHeight: '100vh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', maxWidth: 480, margin: '0 auto', padding: '16px 20px 60px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 },
  empty: { textAlign: 'center', color: MUTED, fontSize: 16, margin: '60px 0 20px' },
  top: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  kicker: { margin: 0, fontSize: 13, color: MUTED },
  h1: { margin: '2px 0 0', fontSize: 22, fontWeight: 700, textWrap: 'balance' },
  h2: { margin: 0, fontSize: 16, fontWeight: 700 },
  progressText: { margin: '4px 0 0', fontSize: 14, color: MUTED },
  pauseBtn: { background: '#FFF0DF', border: 0, color: '#C9621A', borderRadius: 999, padding: '8px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  endBtn: { flex: '0 0 auto', background: '#fff', border: '1px solid #F4C7C3', color: '#B42318', borderRadius: 999, padding: '8px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  progress: { display: 'flex', gap: 4 },
  seg: { flex: 1, height: 10, borderRadius: 99 },
  cards: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 },
  card: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', background: '#fff', border: '2px solid transparent', borderRadius: 20, padding: 10, boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit', color: INK },
  cardCur: { borderColor: '#E8782A', background: '#FFFAF4', boxShadow: 'none' },
  cardDone: { background: '#F3FBF7' },
  thumb: { width: 64, height: 64, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#EE7A16', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  cardTop: { display: 'flex', alignItems: 'center', gap: 6 },
  num: { width: 24, height: 24, borderRadius: '50%', color: '#fff', fontWeight: 700, fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  here: { background: '#FFF1E6', color: '#B4470F', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 700, marginInlineStart: 6 },
  cardName: { fontSize: 16 },
  cardMeta: { fontSize: 12, color: MUTED, display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  chev: { color: '#9AA8B8', fontSize: 20 },
  hint: { margin: 0, fontSize: 13, color: MUTED, lineHeight: 1.5 },
  back: { alignSelf: 'flex-start', background: 'none', border: 0, color: '#EE7A16', fontSize: 15, fontWeight: 600, padding: '4px 0', cursor: 'pointer', fontFamily: 'inherit' },
  gallery: { display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x mandatory', margin: '0 -20px', padding: '0 20px', scrollbarWidth: 'none' },
  galleryImg: { flex: '0 0 86%', height: 220, objectFit: 'cover', borderRadius: 20, scrollSnapAlign: 'center' },
  galleryEmpty: { flex: '1 0 100%', height: 160, borderRadius: 20, background: 'linear-gradient(160deg,#B8E0F7,#4F9BD9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 12, padding: '4px 10px', fontSize: 12, fontWeight: 800 },
  tag: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FFF0DF', color: '#B3561A', borderRadius: 10, padding: '4px 10px', fontSize: 12, fontWeight: 900 },
  desc: { margin: 0, fontSize: 15, lineHeight: 1.65 },
  box: { background: '#fff', borderRadius: 18, padding: 14, border: '1.5px solid #E6DED2', boxShadow: 'none', display: 'grid', gap: 8 },
  line: { margin: 0, fontSize: 14, lineHeight: 1.55 },
  small: { fontSize: 12, color: MUTED, margin: 0 },
  navRow: { display: 'flex', gap: 10 },
  navBtn: { flex: 1, textAlign: 'center', background: '#E8782A', color: '#fff', borderRadius: 16, padding: '11px 0', fontWeight: 700, textDecoration: 'none', fontSize: 15, boxShadow: 'none' },
  waze: { flex: '0 0 30%', background: '#33ccff', color: '#0b2a3a', boxShadow: 'none' },
  success: { margin: 0, background: '#E6F6EE', color: '#17784F', borderRadius: 14, padding: '10px 12px', fontWeight: 700, textAlign: 'center' },
  footer: { position: 'fixed', bottom: 0, left: 0, right: 0, padding: '12px 20px calc(12px + env(safe-area-inset-bottom, 0px))', background: 'linear-gradient(to top, #FFFFFF 80%, rgba(255,255,255,0))', zIndex: 1000 },
  footInner: { maxWidth: 440, margin: '0 auto', display: 'grid', gap: 8 },
  eta: { margin: 0, textAlign: 'center', fontSize: 14, fontWeight: 600, color: '#3A4658', fontVariantNumeric: 'tabular-nums' },
  warn: { margin: 0, background: '#FFF8E1', color: '#7A3F00', borderRadius: 14, padding: '10px 12px', fontSize: 14, lineHeight: 1.5 },
  warnBox: { background: '#FFF8E1', color: '#7A3F00', borderRadius: 14, padding: '10px 12px', fontSize: 14, lineHeight: 1.5, display: 'grid', gap: 8 },
  manual: { ...pill, padding: '9px 0', fontSize: 15, background: '#fff', color: '#7A3F00', border: '2px solid #F6C48B' },
  primary: { ...pill, minHeight: 54, background: '#E8782A', color: '#fff', boxShadow: 'none' },
  secondary: { ...pill, background: '#fff', color: INK, border: '1.5px solid #E6DED2', boxShadow: 'none' },
  danger: { ...pill, background: '#D92D20', color: '#fff' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(20,33,61,.45)', zIndex: 2000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 480, background: '#fff', borderRadius: '24px 24px 0 0', padding: '20px 20px calc(20px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box', display: 'grid', gap: 12, maxHeight: '92vh', overflowY: 'auto', direction: 'rtl', fontFamily: '"Rubik", system-ui, sans-serif', color: INK },
  modalTitle: { margin: 0, fontSize: 19, fontWeight: 700 },
  modalText: { margin: 0, fontSize: 15, lineHeight: 1.55, color: '#3A4658' },
  modalActions: { display: 'grid', gap: 8 },
  arrived: { margin: 0, textAlign: 'center', background: '#E6F6EE', color: '#17784F', borderRadius: 14, padding: '8px 12px', fontWeight: 700 },
  radio: { display: 'flex', alignItems: 'center', gap: 10, border: `1px solid ${LINE}`, borderRadius: 14, padding: '12px 14px', fontSize: 15, cursor: 'pointer' },
  radioOn: { borderColor: '#E8782A', background: '#FFF0DF' },
  ta: { font: 'inherit', fontSize: 15, padding: 12, borderRadius: 12, border: '1px solid #D5DFEB', resize: 'vertical', width: '100%', boxSizing: 'border-box' },
  doneHead: { display: 'grid', justifyItems: 'center', gap: 4, marginTop: 10, textAlign: 'center' },
  reward: { display: 'flex', alignItems: 'center', gap: 8, background: '#FFF8E1', border: '2px solid #F6D58B', borderRadius: 999, padding: '8px 16px', marginTop: 6, fontSize: 16, color: '#8A5A00' },
  coin: { width: 28, height: 28, objectFit: 'contain' },
  listPage: { minHeight: '100vh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', maxWidth: 480, margin: '0 auto', paddingBottom: 310, boxSizing: 'border-box' },
  hero: { borderRadius: '0 0 28px 28px', overflow: 'hidden' },
  listSheet: { position: 'relative', marginTop: -26, background: '#fff', borderRadius: '28px 28px 0 0', padding: '20px 20px 10px', display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 -8px 24px rgba(0,80,130,.08)', zIndex: 2 },
  walkBtn: { width: '100%', minHeight: 46, border: '2px solid #FFC58F', background: '#fff', color: '#B3561A', borderRadius: 16, boxShadow: 'none', fontWeight: 900, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  tourTitle: { margin: '6px 0 0', fontSize: 24, fontWeight: 900, color: INK },
  timeline: { listStyle: 'none', margin: 0, padding: 0 },
  tItem: { display: 'flex', gap: 12 },
  rail: { width: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', flex: '0 0 auto', paddingTop: 2 },
  dot: { width: 18, height: 18, borderRadius: '50%', border: '4px solid', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 9, fontWeight: 800, boxShadow: '0 0 0 4px #FFF1E6' },
  railLine: { flex: 1, width: 2, background: '#EEE3D6', marginTop: 4 },
  tLabel: { margin: '0 0 8px', fontSize: 13, color: '#8A96A8', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  doneTag: { background: '#E6F6EE', color: '#17784F', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 700 },
  skipTag: { background: '#EEF1F5', color: '#5B6677', borderRadius: 999, padding: '2px 8px', fontSize: 12, fontWeight: 700 },
  tCard: { width: '100%', display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'start', flexWrap: 'wrap', background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 20, padding: 8, cursor: 'pointer', fontFamily: 'inherit', color: INK },
  detailBtn: { flexBasis: '100%', minHeight: 44, padding: '10px 14px', fontSize: 15, borderRadius: 14, marginBottom: 4 },
  tCardCur: { borderColor: '#E8782A', background: '#FFFAF4', boxShadow: 'none' },
  tThumb: { width: 78, height: 78, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#EE7A16', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 14px rgba(20,33,61,.15)' },
  tName: { fontSize: 16 },
  tDesc: { fontSize: 13, color: '#8A96A8', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  tMetrics: { display: 'flex', gap: 14, fontSize: 12, color: '#8A96A8', alignItems: 'center', flexWrap: 'wrap', marginTop: 2 },
  metric: { color: '#E8833A', fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  tType: { display: 'inline-flex', alignItems: 'center', gap: 3 },
  actionRow: { display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 },
  skipBtn: { ...pill, minHeight: 54, background: '#fff', color: INK, border: '1.5px solid #E6DED2', boxShadow: 'none' },
  adminBtn: { ...pill, padding: '9px 0', fontSize: 14, background: '#1F2A33', color: '#fff' },
  curRow: { display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 14, padding: '8px 10px', cursor: 'pointer', fontFamily: 'inherit', color: INK, fontSize: 15 },
  curDist: { color: MUTED, fontWeight: 400, fontSize: 13 },
  curMore: { color: '#EE7A16', fontWeight: 600, fontSize: 13 },
  sumItem: { display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 14, padding: '10px 12px', fontSize: 15 },
};
