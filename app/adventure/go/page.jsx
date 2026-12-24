'use client';

// מצב הרפתקה: מפה על כל המסך, למעלה שם ההרפתקה, ולמטה רצועת תחנות שגוללים לצדדים (התחנה הנוכחית בכתום)
// ומלבן עם הזמן, התחנות והנקודות + עצירה (הזמן נעצר) וסיום ואימות נקודות. מנהל יכול לאמת בלי להיות במקום.
// בסוף: דירוג ההרפתקה שורה אחרי שורה, ואז סיכום עם המסלול המצויר והציפור שעפה בו.

import { thumb } from '../../../lib/img';
import FlyingLoader from '../../../components/FlyingLoader';
import Icon, { achIcon } from '../../../components/Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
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
import { addVisitPhotos, loadVisited, recordVisit } from '../../../lib/visited';
import ProfileButton from '../../../components/ProfileButton';
import { loadLib } from '../../../components/VisitedMap';
import { addCartoonImages, cartoonStyle } from '../../../lib/cartoonMap';
import { playFinish } from '../../../lib/sounds';
import { levelFor } from '../../../lib/levels';
import { ACHIEVEMENT_REWARD, checkAchievements } from '../../../lib/achievements';
import { adventurePoints, awardAdventure, loadProfile, loadWallet } from '../../../lib/profile';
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
  const [viewed, setViewed] = useState(null); // התחנה שרואים עכשיו ברצועה (גוללים לצדדים)
  const bottomRef = useRef(null);
  // הגובה של החלק התחתון – כדי שכפתורי המפה יהיו מעליו
  useEffect(() => {
    const el = bottomRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--thv-bottom', `${el.getBoundingClientRect().height + 96}px`));
    ro.observe(el);
    return () => ro.disconnect();
  });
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
    // אפשר לחזור לתחנה שכבר הושלמה ולהוסיף דירוג / תמונות – בלי למחוק את מה שכבר נשמר
    const prev = trip.verified[s.id] || {};
    const v = {
      ...prev,
      rating: ratingData?.rating || prev.rating || null,
      review: ratingData?.review || prev.review || '',
      share: ratingData ? ratingData.share !== false : prev.share !== false,
      photos: [...new Set([...(prev.photos || []), ...(ratingData?.photos || [])])],
    };
    const next = { ...trip, verified: { ...trip.verified, [s.id]: v } };
    try {
      addVisitPhotos(s.id, v.photos); // התמונות נשמרות גם במפה שלי (לחיצה על הציפור)
    } catch {}
    // עוברים אוטומטית לתחנה הבאה שעוד לא הושלמה (בסוף – מסך הסיום בלחיצה ארוכה)
    next.current = nextOpen(next, index);
    setRateFor(null);
    setDetail(null);
    setViewed(null);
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
        onNew={() => {
          saveTrip(null);
          router.push('/new');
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
        {rateFor !== null && (
          <RateModal
            stop={stops[rateFor]}
            rated={trip.verified[stops[rateFor].id]?.rating || null}
            onClose={() => setRateFor(null)}
            onSave={(r) => finishStop(rateFor, r)}
            onSkip={() => (trip.verified[stops[rateFor].id]?.rating ? setRateFor(null) : finishStop(rateFor, null))}
          />
        )}
        {skipModal}
      </>
    );
  }

  // ---- מצב הרפתקה: מפה על כל המסך, למעלה השם, למטה התחנות (גוללים לצדדים) והסיכום ----
  const paused = !!trip.pausedAt;
  const earned = adventurePoints(stops.filter((s) => trip.verified[s.id]));
  function togglePause() {
    if (paused) update({ ...trip, pausedAt: null, pausedTotal: (trip.pausedTotal || 0) + (Date.now() - trip.pausedAt) });
    else update({ ...trip, pausedAt: Date.now() });
  }
  return (
    <main dir="rtl" style={st.modePage}>
      <AdventureRouteMap
        stops={stops}
        route={trip.adventure.route}
        origin={trip.adventure.plan?.origin || null}
        userPos={userPos}
        selected={viewed ?? (current >= 0 ? current : null)}
        focus={current >= 0 ? current : null}
        height="100dvh"
        bare
        controlsStyle={{ top: 'auto', bottom: 'calc(var(--thv-bottom, 400px) + env(safe-area-inset-bottom, 0px))' }}
        onSelect={(i) => setViewed(i)}
      />

      <header style={st.modeHead}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ProfileButton size={36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={st.kicker}>מצב הרפתקה{paused ? ' · בהפסקה' : ''}</p>
            <h1 style={{ ...st.h1, fontSize: 19, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{trip.adventure.title}</h1>
          </div>
        </div>
        <div style={st.progress} aria-hidden="true">
          {stops.map((s, i) => (
            <span key={s.id} style={{ ...st.seg, height: 7, background: trip.verified[s.id] ? '#3FAE5A' : skipped[s.id] ? '#B9C3CF' : i === current ? '#E8782A' : '#E6DED2' }} />
          ))}
        </div>
      </header>

      <div style={st.modeBottom} ref={bottomRef}>
        {/* הרפתקה קבוצתית: הסטטוס של כל משתתף */}
        {trip.invite ? <GroupStrip group={group} stops={stops} /> : null}
        {allHandled && plan.end ? <NearEnd end={plan.end} skip={stops.map((s) => s.id)} /> : null}

        {/* התחנות – גוללים לצדדים. התחנה הנוכחית מסומנת בכתום */}
        <StopCarousel
          stops={stops}
          trip={trip}
          current={current}
          viewed={viewed}
          onViewed={setViewed}
          userPos={userPos}
          plan={plan}
          group={group}
          renderActions={(s, i) => {
            const done = trip.verified[s.id];
            // בתחנה הנוכחית: פרטים ודילוג. האימות עצמו – בכפתור "אימות נקודות" למטה
            if (i === current && !done)
              return (
                <div style={st.cardBtns}>
                  <button type="button" style={st.cardBtnSoft} onClick={() => setSkipFor(i)}>
                    דלג ←
                  </button>
                  <button type="button" style={{ ...st.cardBtnSoft, flex: 2, color: '#C9621A' }} onClick={() => setDetail(i)}>
                    פרטי התחנה וניווט
                  </button>
                </div>
              );
            return (
              <div style={st.cardBtns}>
                <button type="button" style={st.cardBtnSoft} onClick={() => setDetail(i)}>
                  פרטים
                </button>
                {done ? (
                  <button type="button" style={st.cardBtn} onClick={() => setRateFor(i)}>
                    {done.rating ? 'הוספת תמונות' : 'דירוג ותמונה'}
                  </button>
                ) : null}
              </div>
            );
          }}
        />

        {/* הסיכום: זמן, תחנות, ניקוד – ועצירה / סיום */}
        <div style={st.statsBox}>
          <div style={st.statsRow}>
            <span style={st.statCell}>
              <b style={st.statVal}>
                <Elapsed trip={trip} />
              </b>
              <small style={st.statLbl}>זמן</small>
            </span>
            <span style={st.statCell}>
              <b style={st.statVal}>
                {verifiedCount}/{stops.length}
              </b>
              <small style={st.statLbl}>תחנות</small>
            </span>
            <span style={st.statCell}>
              <b style={st.statVal}>
                <img src="/coin.png" alt="" style={{ width: 18, height: 18, verticalAlign: '-3px' }} /> <bdi dir="ltr">{earned}</bdi>
              </b>
              <small style={st.statLbl}>מתוך {adventurePoints(stops)}</small>
            </span>
          </div>
          {/* אימות נקודות: בודקים ב-GPS שהגעת לתחנה הנוכחית (ולמנהל – גם בלי להיות במקום) */}
          {current >= 0 ? <PointsVerify key={stops[current].id} stop={stops[current]} lastFix={lastFix} locStatus={locStatus} admin={admin} onArrived={(by) => markArrived(current, by)} /> : null}
          <div style={st.statsBtns}>
            {/* כשכל התחנות הושלמו – כפתור העצירה נעלם, וכפתור הסיום גדל לכל הרוחב */}
            {allHandled ? null : (
              <button type="button" style={paused ? st.resumeBtn : st.pauseBtn2} onClick={togglePause}>
                {paused ? '▶ המשך' : '❚❚ עצירה'}
              </button>
            )}
            {allHandled ? (
              <HoldButton onConfirm={finishAll} sound={playFinish} label="החזק לסיום ההרפתקה" style={{ flex: 1, width: '100%', minHeight: 66, fontSize: 19, borderRadius: 20 }} />
            ) : (
              <button type="button" style={st.finishBtn} onClick={() => setEnding('confirm')}>
                סיום
              </button>
            )}
          </div>
        </div>
      </div>

      {rateFor !== null && (
          <RateModal
            stop={stops[rateFor]}
            rated={trip.verified[stops[rateFor].id]?.rating || null}
            onClose={() => setRateFor(null)}
            onSave={(r) => finishStop(rateFor, r)}
            onSkip={() => (trip.verified[stops[rateFor].id]?.rating ? setRateFor(null) : finishStop(rateFor, null))}
          />
        )}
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
function VerifyButtons({ stop, verify, check, radius, locStatus, admin, onArrived, onSkip, compact = false }) {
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
        <button type="button" style={compact ? { ...st.primary, minHeight: 44, padding: '9px 0', fontSize: 16 } : st.primary} onClick={check} disabled={verify.state === 'checking'}>
          {verify.state === 'checking' ? 'בודקים מיקום...' : 'אמת הגעה'}
        </button>
        <button type="button" style={compact ? { ...st.skipBtn, minHeight: 44, padding: '9px 0', fontSize: 15 } : st.skipBtn} onClick={onSkip}>
          דלג ←
        </button>
      </div>
      {admin && (
        <button type="button" style={compact ? { ...st.adminBtn, padding: '6px 0', fontSize: 13 } : st.adminBtn} onClick={() => onArrived('admin')}>
          אימות מנהל (בלי להיות במקום)
        </button>
      )}
      {locStatus === 'denied' && verify.state === 'idle' && <p style={st.small}>אין גישה למיקום. אפשר לאפשר אותה בהגדרות הדפדפן.</p>}
    </>
  );
}

// בתחתית הרשימה: התחנה הנוכחית, כמה רחוק היא, ואמת / דלג
function CurrentActions({ stop, index, userPos, locStatus, lastFix, admin, onArrived, onSkip, onOpen, compact = false }) {
  const v = useVerify(stop, lastFix, onArrived);
  const air = userPos && hasCoords(stop) ? airKm(userPos, stop) * 1000 : null;
  // ברצועת התחנות: רק הכפתורים (השם והמרחק כבר מופיעים בכרטיס)
  if (compact)
    return (
      <div style={{ display: 'grid', gap: 6 }}>
        <VerifyButtons compact stop={stop} {...v} locStatus={locStatus} admin={admin} onArrived={onArrived} onSkip={onSkip} />
        <button type="button" style={st.cardLink} onClick={onOpen}>
          פרטי התחנה וניווט ›
        </button>
      </div>
    );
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


// כפתור "אימות נקודות" בתחתית המסך – אימות הגעה לתחנה הנוכחית
function PointsVerify({ stop, lastFix, locStatus, admin, onArrived }) {
  const { verify, check, radius } = useVerify(stop, lastFix, onArrived);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {verify.state === 'far' ? (
        <p style={{ ...st.warn, fontSize: 13, padding: '8px 10px' }}>
          עוד לא הגעת ל{stop.name}: {verify.meters < 1000 ? `${Math.round(verify.meters)} מטר` : formatKm(verify.meters / 1000)} ממך (צריך עד {radius} מטר).
        </p>
      ) : null}
      {verify.state === 'noLocation' ? (
        <div style={{ ...st.warnBox, fontSize: 13, padding: '8px 10px' }}>
          <span>אי אפשר לאמת ב-GPS כרגע.</span>
          <button type="button" style={st.manual} onClick={() => onArrived('manual')}>
            אני כאן, אישור ידני
          </button>
        </div>
      ) : null}
      <button type="button" style={{ ...st.primary, minHeight: 48, padding: '10px 0' }} onClick={check} disabled={verify.state === 'checking'}>
        {verify.state === 'checking' ? 'בודקים מיקום...' : 'אימות נקודות'}
      </button>
      {admin ? (
        <button type="button" style={{ ...st.adminBtn, padding: '6px 0', fontSize: 13 }} onClick={() => onArrived('admin')}>
          אימות מנהל (בלי להיות במקום)
        </button>
      ) : null}
      {locStatus === 'denied' && verify.state === 'idle' ? <p style={{ ...st.small, textAlign: 'center' }}>אין גישה למיקום. אפשר לאפשר אותה בהגדרות.</p> : null}
    </div>
  );
}

// הזמן שעבר מתחילת ההרפתקה, בלי ההפסקות
function elapsedMs(trip) {
  const now = trip.pausedAt || trip.ended?.at || Date.now();
  return Math.max(0, now - (trip.startedAt || now) - (trip.pausedTotal || 0));
}
// שעון עצר: שעות:דקות:שניות (או דקות:שניות בשעה הראשונה)
function fmtClock(ms) {
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
function Elapsed({ trip }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (trip.pausedAt || trip.ended) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [trip.pausedAt, trip.ended]);
  return (
    <bdi dir="ltr" style={{ fontVariantNumeric: 'tabular-nums' }}>
      {fmtClock(elapsedMs(trip))}
    </bdi>
  );
}

// רצועת התחנות: כרטיס לכל תחנה, גוללים לצדדים. התחנה הנוכחית מסומנת בכתום ונגללת למרכז
function StopCarousel({ stops, trip, current, viewed, onViewed, userPos, group, renderActions }) {
  const ref = useRef(null);
  const skipScroll = useRef(false);
  const target = viewed ?? (current >= 0 ? current : stops.length - 1);
  // כשהתחנה הנבחרת משתנה (לחיצה על ציפור במפה / מעבר לתחנה הבאה) – גוללים אליה
  useEffect(() => {
    const el = ref.current?.children[target];
    if (!el) return;
    if (skipScroll.current) {
      skipScroll.current = false;
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [target]);
  // כשגוללים ביד – הכרטיס שבמרכז הופך לנבחר (והמפה מראה אותו)
  const timer = useRef(null);
  function onScroll() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const box = ref.current;
      if (!box) return;
      const mid = box.getBoundingClientRect().left + box.clientWidth / 2;
      let best = 0;
      let bestD = Infinity;
      [...box.children].forEach((c, i) => {
        const r = c.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best !== target) {
        skipScroll.current = true;
        onViewed(best === current ? null : best);
      }
    }, 120);
  }
  return (
    <div ref={ref} style={st.carousel} onScroll={onScroll} data-noswipe>
      {stops.map((s, i) => {
        const done = trip.verified[s.id];
        const wasSkipped = trip.skipped?.[s.id];
        const isCur = i === current;
        const air = userPos && hasCoords(s) ? airKm(userPos, s) * 1000 : null;
        return (
          <article key={s.id} style={{ ...st.sCard, ...(isCur ? st.sCardCur : done ? st.sCardDone : wasSkipped ? { opacity: 0.75 } : null) }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ ...st.sThumb, ...(s.image ? { backgroundImage: `url(${thumb(s.image, 384)})` } : null) }} aria-hidden="true">
                {s.image ? null : <TypeIcon type={s.type} size={24} />}
              </span>
              <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                <p style={st.sLabel}>
                  <span style={{ ...st.num, width: 20, height: 20, fontSize: 11, background: done ? '#3FAE5A' : wasSkipped ? '#9AA8B8' : isCur ? '#F26B1D' : '#C9B9A6' }}>{done ? '✓' : i + 1}</span>
                  {isCur ? <span style={st.here}>אתה כאן</span> : done ? <span style={st.doneTag}>הושלמה</span> : wasSkipped ? <span style={st.skipTag}>דילגת</span> : <span>תחנה {i + 1} מתוך {stops.length}</span>}
                  {trip.invite ? <StopFaces group={group} stopId={s.id} /> : null}
                </p>
                <b style={st.sName}>{s.name}</b>
                <small style={st.sMeta}>
                  {s.type}
                  {air !== null && !done ? ` · ${air < 1000 ? `${Math.round(air)} מ'` : formatKm(air / 1000)} ממך` : ''}
                  {done?.photos?.length ? ` · ${done.photos.length} תמונות` : ''}
                </small>
              </div>
            </div>
            {renderActions(s, i)}
          </article>
        );
      })}
    </div>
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

// rated: הדירוג שכבר נתתי לתחנה. אחרי שדירגו פעם אחת – אפשר רק להוסיף תמונות, לא לדרג שוב
function RateModal({ stop, onSave, onSkip, rated = null, onClose = null }) {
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
      {rated ? (
        <>
          <p style={st.arrived}>{stop.name}</p>
          <p style={{ margin: 0, textAlign: 'center', color: MUTED, fontSize: 15 }}>
            דירגת <b style={{ color: '#E2A21A' }}>{'★'.repeat(Math.round(rated))}</b> – אפשר להוסיף עוד תמונות מהמקום
          </p>
        </>
      ) : (
        <>
          <p style={st.arrived}>הגעת ל{stop.name}!</p>
          <PhoenixRating
            share
            title="איך הייתה התחנה?"
            onSubmit={(r) => onSave({ ...r, photos })}
            submitLabel="שמירה והמשך"
            busy={uploading}
          />
        </>
      )}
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
      {rated ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={{ ...st.primary, flex: 2 }} disabled={uploading || !photos.length} onClick={() => onSave({ photos })}>
            {uploading ? 'מעלים...' : 'שמירת התמונות'}
          </button>
          <button type="button" style={{ ...st.skipBtn, flex: 1 }} onClick={onClose}>
            סגירה
          </button>
        </div>
      ) : null}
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
function Summary({ trip, group, userPos, onDone, onHome, onNew }) {
  const [busy, setBusy] = useState(false);
  const stops = trip.adventure.stops;
  const done = stops.filter((s) => trip.verified[s.id]).length;
  const complete = trip.ended.status === 'completed' && done === stops.length;
  const origin = trip.adventure.plan?.origin || null;
  const oneWay = !!trip.adventure.plan?.end;

  async function finish(final) {
    setBusy(true);
    await onDone(final);
    setBusy(false);
  }

  // שלב 1: דירוג ההרפתקה (או למה לא יצאתם, כשלא הגעתם לאף תחנה)
  if (!trip.finishSent) {
    if (done === 0)
      return (
        <main dir="rtl" className="thv-page" style={{ ...st.page, justifyContent: 'center' }}>
          <section style={st.box}>
            <NoStopsReason busy={busy} initial={trip.ended.reason} onSubmit={finish} />
          </section>
        </main>
      );
    return <RateAdventure busy={busy} askWorth={complete && !oneWay} title={trip.adventure.title} onSubmit={finish} />;
  }

  // שלב 2: סיכום – חגיגה (ציפור, כותרת, שלושה כרטיסים צבעוניים), המסלול על המפה והתחנות
  const earned = adventurePoints(stops.filter((s) => trip.verified[s.id]));
  const points = complete ? earned : 0;
  const cheer = [complete ? 'ההרפתקה הושלמה!' : 'ההרפתקה הסתיימה'];
  const tripsDone = (() => {
    try {
      return loadWallet().history.filter((h) => h.tripId).length;
    } catch {
      return 0;
    }
  })();
  const lvl = levelFor(tripsDone);
  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingBottom: 30, gap: 14 }}>
      <header style={st.cheerHead}>
        <CheerScene n={complete ? (trip.startedAt || 0) % 4 : 4} />
        <h1 style={st.cheerTitle}>{cheer[0]}</h1>
        <p style={{ ...st.small, margin: 0 }}>{trip.adventure.title}</p>
        {trip.ended.reason === 'group_ended' ? <p style={{ ...st.small, fontWeight: 700 }}>{trip.ended.by || 'מי שיצר את ההרפתקה'} סיים/ה את ההרפתקה הקבוצתית, אז היא הסתיימה לכולם.</p> : null}
      </header>

      {/* הסיכום – באותו מבנה כמו במסך ההרפתקה: זמן, תחנות, נקודות */}
      <section style={{ ...st.statsBox, margin: 0 }}>
        <div style={st.statsRow}>
          <span style={st.statCell}>
            <b style={st.statVal}>
              <bdi dir="ltr" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {fmtClock(elapsedMs(trip))}
              </bdi>
            </b>
            <small style={st.statLbl}>זמן</small>
          </span>
          <span style={st.statCell}>
            <b style={st.statVal}>
              {done}/{stops.length}
            </b>
            <small style={st.statLbl}>תחנות</small>
          </span>
          <span style={st.statCell}>
            <b style={st.statVal}>
              <img src="/coin.png" alt="" style={{ width: 18, height: 18, verticalAlign: '-3px' }} /> <CountUp to={points} />
            </b>
            <small style={st.statLbl}>נקודות</small>
          </span>
        </div>
      </section>
      {!complete ? (
        <p style={{ ...st.small, textAlign: 'center' }}>
          נקודות מקבלים רק כשמגיעים לכל התחנות{stops.some((s) => trip.skipped?.[s.id]) ? ' – דילגת על חלק מהן' : ''}.{done ? ' המקומות שהיית בהם נשמרו במפה שלך.' : ''}
        </p>
      ) : null}

      {/* המסלול על המפה, ומתחתיו התחנות */}
      {/* הפאזל: כל הרפתקה שמסיימים עד הסוף נותנת עוד חלק */}
      <PuzzleReward done={tripsDone} locked={!complete} />
      <div style={st.recapStops} data-noswipe>
        {stops.map((s, i) => {
          const v = trip.verified[s.id];
          const img = v?.photos?.[0] || s.image;
          return (
            <div key={s.id} style={{ ...st.recapStop, ...(v ? null : { opacity: 0.6 }) }}>
              <span style={{ ...st.recapImg, ...(img ? { backgroundImage: `url(${thumb(img, 384)})` } : null) }}>
                {img ? null : <TypeIcon type={s.type} size={26} />}
                <span style={{ ...st.recapBadge, background: v ? '#3FAE5A' : '#9AA8B8' }}>{v ? '✓' : i + 1}</span>
              </span>
              <b style={st.recapName}>{s.name}</b>
              <small style={st.recapMeta}>{v ? (v.rating ? `${'★'.repeat(Math.round(v.rating))}` : 'ביקרת') : trip.skipped?.[s.id] ? 'דילגת' : 'לא הגעת'}</small>
            </div>
          );
        })}
      </div>

      {/* הרמה שלי */}
      {complete ? (
        <section style={st.lvlCard}>
          <span style={{ ...st.lvlRing, background: `conic-gradient(#E8782A 0 ${lvl.pct}%, #EADFD0 ${lvl.pct}% 100%)` }}>
            <b style={st.lvlNum}>{lvl.n}</b>
          </span>
          <span style={{ flex: 1, display: 'grid', gap: 2 }}>
            <b style={{ fontSize: 16 }}>רמה {lvl.n} · {lvl.name}</b>
            <small style={st.small}>{lvl.next ? `עוד ${lvl.toNext} ${lvl.toNext === 1 ? 'הרפתקה' : 'הרפתקאות'} לרמה ${lvl.n + 1}` : 'הגעת לרמה הכי גבוהה!'}</small>
          </span>
        </section>
      ) : null}
      {trip.achievements?.length ? (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }} aria-label="הישגים חדשים">
          {trip.achievements.map((a) => (
            <li key={a.id} style={{ background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 14, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <span aria-hidden="true" style={{ color: '#B4561B', display: 'flex' }}>
                <Icon name={achIcon(a.icon)} size={22} />
              </span>
              <span style={{ flex: 1 }}>הישג חדש: {a.title}</span>
              <bdi dir="ltr" style={{ color: '#B4470F' }}>+{ACHIEVEMENT_REWARD}</bdi>
            </li>
          ))}
        </ul>
      ) : null}
      {group && !group.allFinished ? <p style={{ ...st.small, textAlign: 'center' }}>מחכים שכולם יסיימו – ואז כל המשתתפים מקבלים את הבונוס.</p> : null}

      {/* בטיול בכיוון אחד אין חזרה לנקודת היציאה */}
      {oneWay ? null : <GoBack wazeOnly noExtra origin={origin} userPos={userPos} lastStop={stops[stops.length - 1]} skip={stops.map((s) => s.id)} />}

      <button type="button" style={st.bigBtn} onClick={onNew}>
        הרפתקה חדשה
      </button>
      <style>{`.thv-cheerBird { display: block; width: 240px; height: 164px; background: url(/bird/home-hover.webp) 0 0 / 4800px 164px no-repeat; animation: thvCheerFlap .833s steps(20) infinite, thvCheerY 2.4s ease-in-out infinite; }
        @keyframes thvCheerFlap { to { background-position: -3360px 0; } }
        @keyframes thvCheerY { 0%, 100% { translate: 0 3px; } 50% { translate: 0 -7px; } }
        @media (prefers-reduced-motion: reduce) { .thv-cheerBird { animation: none; } }`}</style>
    </main>
  );
}


// מספר שעולה מ-0 (הנקודות)
function CountUp({ to, ms = 1200 }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!to || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setN(to);
      return undefined;
    }
    let raf;
    const t0 = performance.now();
    const step = (now) => {
      const q = Math.min(1, (now - t0) / ms);
      setN(Math.round(to * (1 - (1 - q) ** 3)));
      if (q < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <bdi dir="ltr">{n}</bdi>;
}

// תמונת הסיום: הציפור בכל פעם בסצנה אחרת – פסגה עם דגל, מעיין, גביע, תיבת אוצר (ובסיום מוקדם – שקיעה)
function CheerScene({ n }) {
  const scenes = [
    // פסגה עם דגל
    <>
      <circle cx="34" cy="34" r="18" fill="#FFD66B" />
      <path d="M0 190 L40 130 L110 58 L170 128 L220 96 L300 150 L300 190Z" fill="#8CCB6A" />
      <path d="M110 58 L90 88 L102 84 L110 96 L118 84 L130 88Z" fill="#fff" />
      <path d="M0 190 L60 150 L130 176 L200 138 L300 172 L300 190Z" fill="#6DB553" />
      <line x1="110" y1="58" x2="110" y2="18" stroke="#7A5A3A" strokeWidth="3" strokeLinecap="round" />
      <path d="M111 19 L140 27 L111 36Z" fill="#E8782A" />
    </>,
    // מעיין עם מפל
    <>
      <circle cx="32" cy="34" r="18" fill="#FFD66B" />
      <path d="M0 120 Q60 96 120 116 T300 108 L300 190 L0 190Z" fill="#8CCB6A" />
      <path d="M70 58 h44 v66 h-44z" fill="#A08A72" />
      <path d="M81 58 h22 v72 h-22z" fill="#8FD8E8" />
      <ellipse cx="130" cy="156" rx="112" ry="26" fill="#5DC2CB" />
      <ellipse cx="130" cy="152" rx="76" ry="14" fill="#8FD8E8" />
      <path d="M86 152 q10 -6 20 0 M150 150 q10 -6 20 0" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="138" r="14" fill="#6DB553" />
      <circle cx="262" cy="140" r="16" fill="#6DB553" />
    </>,
    // גביע
    <>
      {[...Array(10)].map((_, i) => (
        <circle key={i} cx={30 + ((i * 67) % 250)} cy={20 + ((i * 41) % 90)} r={i % 3 ? 3 : 4.5} fill={['#F2A93B', '#62B94A', '#4AA8E0', '#D9577A'][i % 4]} />
      ))}
      <path d="M0 170 h300 v20 h-300z" fill="#E9DCC6" />
      <g transform="translate(-50 0)">
      <rect x="128" y="146" width="44" height="12" rx="3" fill="#B4561B" />
      <rect x="138" y="128" width="24" height="20" fill="#E2A21A" />
      <path d="M108 70 h84 q0 60 -42 62 q-42 -2 -42 -62z" fill="#F2B83B" />
      <path d="M108 78 q-26 0 -22 22 q4 18 26 18 M192 78 q26 0 22 22 q-4 18 -26 18" stroke="#F2B83B" strokeWidth="7" fill="none" />
      <path d="M150 84 l6 12 13 2 -9 9 2 13 -12 -6 -12 6 2 -13 -9 -9 13 -2z" fill="#fff" opacity=".9" />
      <rect x="116" y="158" width="68" height="14" rx="4" fill="#7A3E12" />
      </g>
    </>,
    // תיבת אוצר
    <>
      <path d="M0 150 Q80 130 150 146 T300 140 L300 190 L0 190Z" fill="#F3CB86" />
      <g transform="translate(-50 0)">
      <path d="M96 112 h108 v52 h-108z" fill="#9A5B2E" />
      <path d="M96 112 q54 -50 108 0z" fill="#B46E3A" />
      <path d="M96 124 h108 M96 150 h108" stroke="#E2A21A" strokeWidth="5" />
      <rect x="142" y="118" width="16" height="20" rx="3" fill="#E2A21A" />
      {[...Array(7)].map((_, i) => (
        <circle key={i} cx={110 + i * 14} cy={106 - (i % 3) * 5} r="7" fill="#F2C14E" stroke="#C78C12" strokeWidth="1.5" />
      ))}
      </g>
      <path d="M60 60 l4 8 8 1 -6 6 2 8 -8 -4 -8 4 2 -8 -6 -6 8 -1z M240 50 l3 6 6 1 -4 4 1 6 -6 -3 -6 3 1 -6 -4 -4 6 -1z" fill="#FFD66B" />
    </>,
    // שקיעה (סיום מוקדם)
    <>
      <circle cx="150" cy="150" r="54" fill="#F7A65A" />
      <path d="M0 150 Q80 128 150 146 T300 138 L300 190 L0 190Z" fill="#8CCB6A" />
      <path d="M0 170 Q100 150 200 168 T300 160 L300 190 L0 190Z" fill="#6DB553" />
    </>,
  ];
  const bg = ['#DDF1FA', '#E3F5F2', '#FFF4DE', '#FFF1DD', '#FDE6D2'][n] || '#DDF1FA';
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: 360, height: 196, borderRadius: 24, overflow: 'hidden', background: bg, margin: '0 auto' }} aria-hidden="true">
      <svg viewBox="0 0 300 190" preserveAspectRatio="xMidYMax slice" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        {scenes[n] || scenes[0]}
      </svg>
      <span className="thv-cheerBird" style={{ position: 'absolute', left: n === 4 ? '50%' : '71%', top: 18, marginLeft: -84, width: 168, height: 115, backgroundSize: '3360px 115px' }} />
    </div>
  );
}

// ---- הפאזל של העמק: כל הרפתקה שהושלמה = עוד חלק. 12 חלקים משלימים תמונה ----
const PZ_COLS = 4;
const PZ_ROWS = 3;
const PZ_W = 320;
const PZ_H = 240;
const PZ_ORDER = [5, 2, 9, 0, 7, 11, 3, 8, 1, 10, 4, 6]; // באיזה סדר החלקים מתגלים
// כיוון הבליטה של כל קצה (קבוע, כדי שהחלקים יתאימו זה לזה)
const pzTab = (a, b) => (((a * 7 + b * 13) % 5) % 2 ? 1 : -1);
function pzEdge(x1, y1, x2, y2, dir) {
  // קצה של חלק פאזל: קו עם בליטה עגולה באמצע
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const nx = -uy * dir;
  const ny = ux * dir;
  const p = (t, n) => `${(x1 + ux * L * t + nx * L * n).toFixed(1)},${(y1 + uy * L * t + ny * L * n).toFixed(1)}`;
  return ` L${p(0.36, 0)} C${p(0.4, 0.06)} ${p(0.3, 0.24)} ${p(0.5, 0.25)} C${p(0.7, 0.24)} ${p(0.6, 0.06)} ${p(0.64, 0)} L${p(1, 0)}`;
}
function pzPath(i) {
  const c = i % PZ_COLS;
  const r = Math.floor(i / PZ_COLS);
  const w = PZ_W / PZ_COLS;
  const h = PZ_H / PZ_ROWS;
  const x = c * w;
  const y = r * h;
  let d = `M${x},${y}`;
  d += r === 0 ? ` L${x + w},${y}` : pzEdge(x, y, x + w, y, pzTab(c, r * 2));
  d += c === PZ_COLS - 1 ? ` L${x + w},${y + h}` : pzEdge(x + w, y, x + w, y + h, pzTab(c * 2 + 1, r));
  d += r === PZ_ROWS - 1 ? ` L${x},${y + h}` : pzEdge(x + w, y + h, x, y + h, -pzTab(c, r * 2 + 2));
  d += c === 0 ? ` L${x},${y}` : pzEdge(x, y + h, x, y, -pzTab(c * 2 - 1, r));
  return d + ' Z';
}
// התמונה של הפאזל (נוף של העמק עם הציפור)
function PuzzleArt() {
  return (
    <g>
      <rect width={PZ_W} height={PZ_H} fill="#BFE3F2" />
      <circle cx="262" cy="52" r="26" fill="#FFD66B" />
      <path d="M0 120 L60 70 L110 108 L170 50 L230 104 L280 74 L320 98 L320 240 L0 240Z" fill="#9BBFD6" />
      <path d="M170 50 L156 70 L166 67 L172 76 L178 66 L186 70Z" fill="#fff" />
      <path d="M0 150 Q80 118 160 142 T320 132 L320 240 L0 240Z" fill="#8CCB6A" />
      <path d="M0 186 Q90 160 180 182 T320 172 L320 240 L0 240Z" fill="#6DB553" />
      <ellipse cx="150" cy="196" rx="70" ry="16" fill="#5DC2CB" />
      <ellipse cx="150" cy="194" rx="46" ry="8" fill="#8FD8E8" />
      {[30, 62, 260, 292].map((x, i) => (
        <g key={x}>
          <rect x={x - 3} y={i % 2 ? 170 : 162} width="6" height="18" fill="#7A5A3A" />
          <circle cx={x} cy={i % 2 ? 162 : 154} r="15" fill="#4E9A3E" />
        </g>
      ))}
      <path d="M210 214 q20 -16 40 0 q-20 6 -40 0z" fill="#E8782A" />
      <image href="/phoenix-pin.png" x="200" y="96" width="62" height="70" />
    </g>
  );
}
function PuzzleReward({ done, locked }) {
  const total = PZ_COLS * PZ_ROWS;
  const inPuzzle = done > 0 ? ((done - 1) % total) + 1 : 0; // כמה חלקים בפאזל הנוכחי
  const puzzleNo = done > 0 ? Math.floor((done - 1) / total) + 1 : 1;
  const have = locked ? inPuzzle : inPuzzle; // אחרי סיום מלא – כולל החלק החדש
  const newIdx = locked || !inPuzzle ? null : PZ_ORDER[inPuzzle - 1];
  const owned = new Set(PZ_ORDER.slice(0, have));
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setPlaced(true), 700);
    return () => clearTimeout(id);
  }, []);
  const full = have === total && !locked;
  return (
    <section style={st.pzBox}>
      <div style={{ display: 'flex', alignItems: 'baseline', width: '100%' }}>
        <b style={{ flex: 1, fontSize: 17 }}>הפאזל של העמק{puzzleNo > 1 ? ` #${puzzleNo}` : ''}</b>
        <small style={st.small}>
          <bdi dir="ltr">
            {have}/{total}
          </bdi>{' '}
          חלקים
        </small>
      </div>
      <svg viewBox={`-14 -14 ${PZ_W + 28} ${PZ_H + 28}`} width="100%" style={{ display: 'block', overflow: 'visible' }} aria-label={`פאזל: ${have} מתוך ${total} חלקים`}>
        <defs>
          {Array.from({ length: total }, (_, i) => (
            <clipPath key={i} id={`pz${i}`}>
              <path d={pzPath(i)} />
            </clipPath>
          ))}
        </defs>
        {/* החלקים שחסרים – צל */}
        {Array.from({ length: total }, (_, i) =>
          owned.has(i) ? null : <path key={`e${i}`} d={pzPath(i)} fill="#EFE6D8" stroke="#D9C8B4" strokeWidth="1.5" strokeDasharray="4 4" />,
        )}
        {/* החלקים שיש לי */}
        {Array.from({ length: total }, (_, i) =>
          owned.has(i) ? (
            <g key={i} className={i === newIdx ? `thv-pzNew${placed ? ' in' : ''}` : undefined}>
              <g clipPath={`url(#pz${i})`}>
                <PuzzleArt />
              </g>
              <path d={pzPath(i)} fill="none" stroke={i === newIdx ? '#E8782A' : 'rgba(255,255,255,.75)'} strokeWidth={i === newIdx ? 3 : 1.4} />
            </g>
          ) : null,
        )}
      </svg>
      <p style={st.pzText}>
        {locked ? (
          <>
            <b>לא קיבלת חלק הפעם</b>
            <br />
            מגיעים לכל התחנות – ומקבלים חלק לפאזל
          </>
        ) : full ? (
          <>
            <b style={{ color: '#2F8F3E' }}>השלמת את הפאזל!</b>
            <br />
            בהרפתקה הבאה מתחיל פאזל חדש
          </>
        ) : (
          <>
            <b style={{ color: '#C9621A' }}>קיבלת חלק חדש!</b>
            <br />
            עוד {total - have} {total - have === 1 ? 'הרפתקה' : 'הרפתקאות'} והתמונה שלמה
          </>
        )}
      </p>
      <style>{`
        .thv-pzNew { transform-box: fill-box; transform-origin: center; transform: translate(0, 90px) scale(1.25) rotate(-10deg); opacity: 0; transition: transform .8s cubic-bezier(.3,1.4,.5,1), opacity .3s; }
        .thv-pzNew.in { transform: none; opacity: 1; animation: thvPzGlow 1.4s .8s ease-out; }
        @keyframes thvPzGlow { 0% { filter: drop-shadow(0 0 0 rgba(232,120,42,0)); } 40% { filter: drop-shadow(0 0 10px rgba(232,120,42,.9)); } 100% { filter: drop-shadow(0 0 0 rgba(232,120,42,0)); } }
        @media (prefers-reduced-motion: reduce) { .thv-pzNew { transition: none; transform: none; opacity: 1; } }
      `}</style>
    </section>
  );
}

// דירוג ההרפתקה: שורה אחרי שורה, ולמעלה סרגל התקדמות
function RateAdventure({ busy, askWorth, title, onSubmit }) {
  const [worth, setWorth] = useState(null); // אגודל למעלה = 3 / למטה = 1
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const steps = askWorth ? 3 : 2;
  const step = !askWorth || worth ? (rating ? steps : steps - 1) : 1; // כמה שורות כבר רואים
  const doneCount = (askWorth && worth ? 1 : 0) + (rating ? 1 : 0) + (rating && text.trim() ? 1 : 0);
  const rowRef = useRef([]);
  useEffect(() => {
    const el = rowRef.current[step - 1];
    if (el && step > 1) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [step]);
  const send = (skip) => onSubmit(skip ? (worth ? { worth } : null) : { rating, review: text.trim(), worth: worth || undefined });
  let n = 0;
  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' }}>
      <div style={st.rateBar} role="progressbar" aria-valuemin={0} aria-valuemax={steps} aria-valuenow={doneCount}>
        {Array.from({ length: steps }, (_, i) => (
          <span key={i} style={{ ...st.rateSeg, background: i < doneCount ? '#E8782A' : '#EDE4D8' }} />
        ))}
      </div>
      <header style={{ textAlign: 'center', display: 'grid', gap: 2 }}>
        <h1 style={{ ...st.h1, fontSize: 23 }}>איך היה?</h1>
        <p style={st.progressText}>{title}</p>
      </header>

      {askWorth ? (
        <section ref={(el) => (rowRef.current[n++] = el)} style={{ ...st.rateRow, animation: 'thvRowIn .35s ease both' }} role="radiogroup" aria-label="האם הנסיעה הייתה שווה?">
          <b style={st.rateQ}>האם הנסיעה הייתה שווה?</b>
          <div style={{ display: 'flex', gap: 10 }}>
            {[
              [3, 'thumbUp', 'כן, שווה'],
              [1, 'thumbDown', 'לא ממש'],
            ].map(([v, icon, label]) => (
              <button key={v} type="button" role="radio" aria-checked={worth === v} onClick={() => setWorth(v)} style={{ ...st.worthBtn, ...(worth === v ? st.worthOn : null) }}>
                <Icon name={icon} size={30} style={{ color: worth === v ? '#D9691C' : '#6B6157' }} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step >= (askWorth ? 2 : 1) ? (
        <section ref={(el) => (rowRef.current[n++] = el)} style={{ ...st.rateRow, animation: 'thvRowIn .35s ease both' }}>
          <b style={st.rateQ}>כמה ציפורים נותנים להרפתקה?</b>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 2 }} role="radiogroup" aria-label="דירוג">
            {[1, 2, 3, 4, 5].map((v) => (
              <button key={v} type="button" role="radio" aria-checked={rating === v} aria-label={`${v} מתוך 5`} onClick={() => setRating(v)} style={{ background: 'none', border: 0, padding: 2, cursor: 'pointer' }}>
                <img src="/phoenix-pin.png" alt="" style={{ width: 46, height: 46, objectFit: 'contain', display: 'block', filter: v <= rating ? 'none' : 'grayscale(1)', opacity: v <= rating ? 1 : 0.3, transform: v <= rating ? 'scale(1.08)' : 'scale(.92)', transition: 'transform .15s, opacity .15s' }} />
              </button>
            ))}
          </div>
          <p style={{ ...st.small, textAlign: 'center', minHeight: 18 }}>{['', 'לא נהניתי', 'היה בסדר', 'טוב', 'מאוד טוב', 'מושלם!'][rating]}</p>
        </section>
      ) : null}

      {rating ? (
        <section ref={(el) => (rowRef.current[n++] = el)} style={{ ...st.rateRow, animation: 'thvRowIn .35s ease both' }}>
          <b style={st.rateQ}>רוצים להוסיף כמה מילים? (לא חובה)</b>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} placeholder="מה אהבתם? מה היה כדאי לשפר?" style={st.ta} />
          <button type="button" style={st.primary} disabled={busy} onClick={() => send(false)}>
            {busy ? 'שומרים...' : 'לסיכום ההרפתקה'}
          </button>
        </section>
      ) : null}

      <button type="button" style={st.cardLink} disabled={busy} onClick={() => send(true)}>
        דלג לסיכום
      </button>
      <style>{`@keyframes thvRowIn { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }`}</style>
    </main>
  );
}

// המסלול שעשיתם: הקו מצטייר, והציפור עפה מנקודת היציאה דרך כל התחנות (וחוזרת)
function RouteReplay({ stops, verified, origin, back }) {
  const pts = [];
  if (hasCoords(origin)) pts.push({ ...origin, kind: 'home' });
  stops.forEach((s, i) => hasCoords(s) && pts.push({ lat: s.lat, lng: s.lng, kind: verified[s.id] ? 'done' : 'miss', n: i + 1 }));
  if (back && hasCoords(origin) && pts.length > 1) pts.push({ ...origin, kind: 'end' });
  // המפה המאוירת ברקע; הקו והציפור מצוירים מעליה, לפי המיקום של כל תחנה על המפה
  const wrapRef = useRef(null);
  const mapBox = useRef(null);
  const [size, setSize] = useState({ W: 340, H: 250 });
  const [mproj, setMproj] = useState(null);
  const W = size.W;
  const H = size.H;
  const pad = 34;
  const ptsKey = JSON.stringify(pts.map((p) => [p.lat, p.lng]));
  useEffect(() => {
    if (pts.length < 2) return undefined;
    let map = null;
    let gone = false;
    const w = wrapRef.current?.clientWidth || 340;
    setSize({ W: w, H: 250 });
    const lngs = pts.map((p) => p.lng);
    const lats = pts.map((p) => p.lat);
    const measure = () => {
      if (!map) return;
      const c = map.getContainer();
      setSize({ W: c.clientWidth, H: c.clientHeight });
      setMproj(pts.map((p) => map.project([p.lng, p.lat])).map((q) => ({ x: q.x, y: q.y })));
    };
    loadLib()
      .then((lib) => {
        if (gone || !mapBox.current) return;
        map = new lib.Map({
          container: mapBox.current,
          style: cartoonStyle(),
          bounds: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
          fitBoundsOptions: { padding: { top: 46, bottom: 34, left: 40, right: 40 }, maxZoom: 13 },
          interactive: false,
          attributionControl: { compact: true },
        });
        map.on('styleimagemissing', () => addCartoonImages(map));
        map.on('load', () => addCartoonImages(map));
        map.on('resize', measure);
        measure();
      })
      .catch(() => {});
    return () => {
      gone = true;
      map?.remove();
    };
  }, [ptsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const proj = useMemo(() => {
    if (pts.length < 2) return [];
    if (mproj && mproj.length === pts.length) return pts.map((p, i) => ({ ...p, x: mproj[i].x, y: mproj[i].y }));
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng * Math.cos((31.5 * Math.PI) / 180));
    const [x0, x1, y0, y1] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)];
    const sc = Math.min((W - pad * 2) / (x1 - x0 || 1e-6), (H - pad * 2) / (y1 - y0 || 1e-6));
    const ox = (W - (x1 - x0) * sc) / 2;
    const oy = (H - (y1 - y0) * sc) / 2;
    // מזרח בצד ימין, צפון למעלה
    return pts.map((p, i) => ({ ...p, x: ox + (lngs[i] - x0) * sc, y: H - (oy + (lats[i] - y0) * sc) }));
  }, [ptsKey, mproj, W, H]); // eslint-disable-line react-hooks/exhaustive-deps
  // קו מעוגל בין הנקודות
  const d = proj.map((p, i) => (i === 0 ? `M${p.x.toFixed(1)},${p.y.toFixed(1)}` : (() => {
    const a = proj[i - 1];
    const mx = (a.x + p.x) / 2;
    const my = (a.y + p.y) / 2;
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const bend = i % 2 ? 0.18 : -0.18;
    return ` Q${(mx - dy * bend).toFixed(1)},${(my + dx * bend).toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  })())).join('');
  const pathRef = useRef(null);
  const birdRef = useRef(null);
  const [len, setLen] = useState(0);
  const [t, setT] = useState(0); // 0..1
  useEffect(() => {
    const path = pathRef.current;
    if (!path) return undefined;
    const L = path.getTotalLength();
    setLen(L);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dur = reduce ? 1 : Math.min(9000, 2200 + proj.length * 900);
    let raf;
    let start = null;
    let lastX = null;
    function frame(now) {
      if (start === null) start = now;
      const k = Math.min(1, (now - start) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      setT(e);
      const p = path.getPointAtLength(L * e);
      const b = birdRef.current;
      if (b) {
        const face = lastX === null || Math.abs(p.x - lastX) < 0.05 ? b.dataset.face || '1' : p.x >= lastX ? '1' : '-1';
        b.dataset.face = face;
        b.style.left = `${((p.x / W) * 100).toFixed(2)}%`;
        b.style.top = `${(((p.y - 14) / H) * 100).toFixed(2)}%`;
        b.firstChild.style.transform = `scaleX(${face})`;
      }
      lastX = p.x;
      if (k < 1) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (proj.length < 2) return null;
  return (
    <div style={st.replay} ref={wrapRef}>
      <div ref={mapBox} style={{ position: 'absolute', inset: 0 }} aria-hidden="true" />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: 'block', position: 'relative', pointerEvents: 'none' }} aria-label="המסלול שעשיתם">
        <defs>
          <pattern id="thvDots" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="#D9E8DE" />
          </pattern>
        </defs>
        {mproj ? null : <rect width={W} height={H} fill="url(#thvDots)" />}
        <path d={d} fill="none" stroke="#F3DCC4" strokeWidth="7" strokeLinecap="round" />
        <path ref={pathRef} d={d} fill="none" stroke="#E8782A" strokeWidth="4.5" strokeLinecap="round" strokeDasharray={len || 1} strokeDashoffset={len ? len * (1 - t) : 1} />
        {proj.map((p, i) =>
          p.kind === 'end' ? null : p.kind === 'home' ? (
            <g key={i} transform={`translate(${p.x},${p.y})`}>
              <circle r="12" fill="#1F2A33" stroke="#fff" strokeWidth="3" />
              <path d="M-5 1 0 -4 5 1M-3.5 0v5h7v-5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ) : (
            <g key={i} transform={`translate(${p.x},${p.y})`}>
              <circle r="12" fill={p.kind === 'done' ? '#3FAE5A' : '#B9C3CF'} stroke="#fff" strokeWidth="3" />
              <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="Rubik, system-ui, sans-serif">
                {p.kind === 'done' ? '✓' : p.n}
              </text>
            </g>
          ),
        )}
      </svg>
      {/* הציפור – מעל ה-SVG, במיקום שמחושב מהקו */}
      <div ref={birdRef} style={{ position: 'absolute', left: `${(proj[0].x / W) * 100}%`, top: `${((proj[0].y - 14) / H) * 100}%`, width: 66, height: 58, marginLeft: -33, marginTop: -29, pointerEvents: 'none' }} aria-hidden="true">
        <span className="thv-rflap" />
      </div>
      <style>{`.thv-rflap { display: block; width: 66px; height: 58px; background: url(/bird/fly-loader.webp) 0 0 / 924px 58px no-repeat; animation: thvRFlap .62s steps(14) infinite; } @keyframes thvRFlap { to { background-position: -924px 0; } }`}</style>
    </div>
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

// noExtra: במסך הסיכום אחרי סיום – רק הדרך הביתה, בלי הצעות לעצירות נוספות
function GoBack({ origin, userPos, lastStop, skip = [], wazeOnly = false, noExtra = false }) {
  const [drive, setDrive] = useState(null);
  const [extra, setExtra] = useState(null); // הצעות לעצירה בדרך הביתה
  const from = userPos || (hasCoords(lastStop) ? lastStop : null);
  // "עוד עצירה בדרך הביתה?" – מקומות קצרים על הדרך, עם בכמה זמן זה מאריך את הדרך
  useEffect(() => {
    if (noExtra || !hasCoords(origin) || !from) return;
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
        {drive && Number.isFinite(drive.minutes) ? <span style={{ fontWeight: 500, color: '#5B6677' }}> · {drive.estimated ? 'כ-' : ''}{formatMinutes(drive.minutes)} · {formatKm(drive.km)}</span> : null}
      </p>
      {wazeOnly ? (
        <a href={wazeLink(origin)} onClick={openWaze(origin)} style={{ ...st.navBtn, ...st.waze, flex: 'none', display: 'block' }}>
          ניווט חזרה ב-Waze
        </a>
      ) : (
        <div style={st.navRow}>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${origin.lat},${origin.lng}`} onClick={openApp(origin, 'gmaps')} style={st.navBtn}>Google Maps</a>
          <a href={wazeLink(origin)} onClick={openWaze(origin)} style={{ ...st.navBtn, ...st.waze }}>Waze</a>
        </div>
      )}
      {!noExtra && extra?.length ? (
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
  pzBox: { background: '#fff', borderRadius: 24, border: '1.5px solid #E6DED2', padding: '14px 14px 16px', display: 'grid', justifyItems: 'center', gap: 10 },
  pzText: { margin: 0, textAlign: 'center', fontSize: 15, color: INK, lineHeight: 1.5 },
  cheerHead: { textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 4, marginTop: 4 },
  cheerTitle: { margin: '2px 0 0', fontSize: 34, fontWeight: 900, color: '#F08A1C', letterSpacing: '-.5px' },
  recapStops: { display: 'flex', gap: 10, overflowX: 'auto', scrollbarWidth: 'none', margin: '0 -18px', padding: '0 18px 2px', scrollSnapType: 'x mandatory' },
  recapStop: { flex: '0 0 116px', display: 'grid', gap: 3, scrollSnapAlign: 'start' },
  recapImg: { position: 'relative', height: 96, borderRadius: 16, background: '#FFF0DF center/cover no-repeat', color: '#EE7A16', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  recapBadge: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: '50%', color: '#fff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff' },
  recapName: { fontSize: 13, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  recapMeta: { fontSize: 12, color: '#E2A21A' },
  lvlCard: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', borderRadius: 18, border: '1.5px solid #E6DED2', padding: '10px 14px' },
  lvlRing: { width: 52, height: 52, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  lvlNum: { width: 40, height: 40, borderRadius: '50%', background: '#FFF0DF', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 },
  bigBtn: { minHeight: 56, border: 0, borderRadius: 18, background: '#E8782A', color: '#fff', fontWeight: 900, fontSize: 19, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 5px 0 #B4561B', marginBottom: 6 },
  rateBar: { display: 'flex', gap: 6, position: 'sticky', top: 'calc(8px + env(safe-area-inset-top, 0px))', zIndex: 5 },
  rateSeg: { flex: 1, height: 9, borderRadius: 99, transition: 'background .3s' },
  rateRow: { background: '#fff', borderRadius: 20, padding: 16, border: '1.5px solid #E6DED2', display: 'grid', gap: 10 },
  rateQ: { fontSize: 17, textAlign: 'center' },
  worthBtn: { flex: 1, padding: '12px 4px', borderRadius: 16, display: 'grid', justifyItems: 'center', gap: 4, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 14, border: '1.5px solid #E6DED2', background: '#fff', color: INK },
  worthOn: { border: '2px solid #E8782A', background: '#FFF4EA' },
  replay: { position: 'relative', height: 250, background: '#CDEA9A', borderRadius: 22, border: '1.5px solid #D9E8DE', overflow: 'hidden' },
  recapStats: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center', background: '#fff', borderRadius: 20, padding: '12px 6px', border: '1.5px solid #E6DED2' },
  modePage: { position: 'fixed', inset: 0, background: '#EAF4F0', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', overflow: 'hidden' },
  modeHead: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 500, padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px', background: 'linear-gradient(to bottom, rgba(251,248,243,.97) 70%, rgba(251,248,243,0))', display: 'grid', gap: 8, maxWidth: 520, margin: '0 auto' },
  modeBottom: { position: 'absolute', bottom: 'calc(86px + env(safe-area-inset-bottom, 0px))', left: 0, right: 0, zIndex: 500, padding: 0, display: 'grid', gap: 8, maxWidth: 520, margin: '0 auto', pointerEvents: 'none' },
  carousel: { display: 'flex', gap: 10, overflowX: 'auto', scrollSnapType: 'x mandatory', padding: '4px 7%', scrollbarWidth: 'none', pointerEvents: 'auto' },
  sCard: { flex: '0 0 86%', scrollSnapAlign: 'center', background: '#fff', border: '2px solid #E6DED2', borderRadius: 22, padding: 12, display: 'grid', gap: 10, boxSizing: 'border-box', boxShadow: '0 8px 22px rgba(20,33,61,.14)', alignContent: 'start' },
  sCardCur: { borderColor: '#E8782A', background: '#FFFAF4' },
  sCardDone: { borderColor: '#BFE5CB', background: '#F6FCF8' },
  sThumb: { width: 58, height: 58, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#EE7A16', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  sLabel: { margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#8A96A8', flexWrap: 'wrap' },
  sName: { fontSize: 17, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  sMeta: { fontSize: 12, color: MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  cardBtns: { display: 'flex', gap: 8 },
  cardBtn: { flex: 2, minHeight: 44, border: 0, borderRadius: 14, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  cardBtnSoft: { flex: 1, minHeight: 44, border: '1.5px solid #E6DED2', borderRadius: 14, background: '#fff', color: INK, fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  cardLink: { background: 'none', border: 0, color: '#EE7A16', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', padding: '2px 0' },
  statsBox: { margin: '0 12px', background: '#fff', borderRadius: 22, padding: '10px 12px', border: '1.5px solid #E6DED2', boxShadow: '0 8px 22px rgba(20,33,61,.14)', display: 'grid', gap: 10, pointerEvents: 'auto' },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center' },
  statCell: { display: 'grid', gap: 1 },
  statVal: { fontSize: 19, fontWeight: 900, fontVariantNumeric: 'tabular-nums', color: INK },
  statLbl: { fontSize: 12, color: MUTED },
  statsBtns: { display: 'flex', gap: 8 },
  pauseBtn2: { flex: 1, minHeight: 46, border: '1.5px solid #E6DED2', borderRadius: 16, background: '#fff', color: INK, fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  resumeBtn: { flex: 1, minHeight: 46, border: 0, borderRadius: 16, background: '#3FAE5A', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  finishBtn: { flex: 1, minHeight: 46, border: 0, borderRadius: 16, background: '#1F2A33', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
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
