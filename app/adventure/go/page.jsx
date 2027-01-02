'use client';

// מצב הרפתקה: מפה על כל המסך, למעלה שם ההרפתקה, ולמטה רצועת תחנות שגוללים לצדדים (התחנה הנוכחית בכתום)
// ומלבן עם הזמן, התחנות והנקודות + עצירה (הזמן נעצר) וסיום ואימות נקודות. מנהל יכול לאמת בלי להיות במקום.
// בסוף: דירוג ההרפתקה שורה אחרי שורה, ואז סיכום עם המסלול המצויר והציפור שעפה בו.

import BackButton from '../../../components/BackButton';
import { thumb } from '../../../lib/img';
import { usePhotoQueue } from '../../../lib/photoQueue';
import PhotoAdd, { PendingPhoto } from '../../../components/PhotoAdd';
import SaveRing from '../../../components/SaveRing';
import GalleryModal from '../../../components/GalleryModal';
import FlyingLoader from '../../../components/FlyingLoader';
import Icon, { achIcon } from '../../../components/Icon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from '../../../lib/slideRouter';
import { slideState } from '../../../lib/slide';
import AdventureRouteMap from '../../../components/AdventureRouteMap';
import PhoenixRating from '../../../components/PhoenixRating';
import TypeIcon from '../../../components/TypeIcon';
import Reviews from '../../../components/Reviews';
import NavButtons from '../../../components/NavButtons';
import WalkMap from '../../../components/WalkMap';
import { BTN } from '../../../lib/ui';
import PlaceInfo from '../../../components/PlaceInfo';
import StopPitch, { detourText } from '../../../components/StopPitch';
import { airKm, driveTime, estimateDrive, formatKm, formatMinutes, hasCoords, wazeLink, driveApps, openNavApp } from '../../../lib/travel';
import { equipmentFor } from '../../../lib/equipment';
import { addVisitPhotos, loadVisited, recordVisit } from '../../../lib/visited';
import ProfileButton from '../../../components/ProfileButton';
import { playArrive, playFinish, recapCoins, recapEnd, recapPhoto, recapPuzzle, recapScore, recapStop, recapTime, recapTitle } from '../../../lib/sounds';
import { haptic } from '../../../lib/haptics';
import BirdWin from '../../../components/BirdWin';
import { PuzzleBoard, PZ_TOTAL, puzzleState, puzzleTheme } from '../../../components/Puzzle';
import { ACHIEVEMENT_REWARD, checkAchievements } from '../../../lib/achievements';
import { adventurePoints, awardAdventure, loadProfile, loadWallet } from '../../../lib/profile';
import { useSite } from '../../../components/Site';
import ShareCard from '../../../components/ShareCard';
import { arrivalCheck, arrivalOf } from '../../../lib/arrival';
import { askNotice, noticeState } from '../../../lib/lockNotice';
import HoldButton from '../../../components/HoldButton';
import TabBar from '../../../components/TabBar';
import { recordDoneAdventure, setDonePhoto } from '../../../lib/history';
import { removeSaved } from '../../../lib/savedAdventures';
import { GroupStrip, StopFaces, useGroup } from '../../../components/GroupProgress';
import { groupPost, hasOthers } from '../../../lib/invitesClient';

const STORAGE_KEY = 'thv-trip';
const FAR_MESSAGE_MS = 10000; // כמה זמן מוצגת ההודעה שעוד לא הגעתם לנקודה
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
  const res = await fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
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
  const opening = useRef(null); // ההרפתקה נפתחת עכשיו בשרת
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
  const groupState = useGroup(trip?.invite || null, progress);
  // אף אחד לא הצטרף – לא מציגים כלום של קבוצה (גם בהרפתקה שכבר התחילה)
  const alone = !!groupState?.isOwner && !hasOthers(groupState);
  const group = alone ? null : groupState;
  const isGroup = !!trip?.invite && !alone;
  // הרפתקה קבוצתית: מי שיצר אותה סיים – ההרפתקה מסתיימת לכולם (אי אפשר להצטרף או להמשיך)
  useEffect(() => {
    if (!trip?.invite || !groupState || !trip.ended || !groupState.isOwner || trip.groupEndSent) return;
    groupPost(trip.invite, { action: 'end' });
    update({ ...trip, groupEndSent: true });
  }, [trip?.ended, groupState?.isOwner]);
  // משתתף: מי שיצר את ההרפתקה סיים אותה – גם אצלי היא מסתיימת
  useEffect(() => {
    if (!trip || trip.ended || !group?.ended || group.isOwner) return;
    const st = trip.adventure.stops;
    const all = st.every((x) => trip.verified?.[x.id]);
    update({ ...trip, ended: { status: all ? 'completed' : 'ended_early', reason: 'group_ended', by: group.owner || '', at: Date.now() } });
  }, [group?.ended]);

  // אם ההרפתקה נפתחה בלי חיבור לשרת – פותחים אותה עכשיו
  function ensureRun(t) {
    if (t.runId) return Promise.resolve(t.runId);
    if (opening.current?.of === t.startedAt) return opening.current.run; // כבר נפתחת עכשיו – לא פותחים פעמיים
    const p = loadProfile();
    const run = post('/api/runs', {
      adventure_title: t.adventure.title,
      adventure_ref: t.adventure.curatedId || null,
      stop_ids: t.adventure.stops.map((s) => s.id),
      user_name: p?.name || null,
      user_email: p?.email || null,
    }).then((r) => r.id).catch(() => {
      opening.current = null;
      return null;
    });
    opening.current = { of: t.startedAt, run };
    return run;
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
    const close = () => {
      setRateFor(null);
      setDetail(null);
      setViewed(null);
      update(next); // מיד, בלי לחכות לשרת
    };
    if (detail !== null) slideState('back', close);
    else close();
    const runId = await ensureRun(next);
    if (runId) {
      post(`/api/runs/${runId}/stop`, { place_id: s.id, rating: v.rating, review: v.review, photos: v.photos, is_public: v.share, verified_by: v.by, verified_at: new Date(v.at).toISOString() }).catch(() => {});
      const now = loadTrip(); // בינתיים אולי כבר התקדמו לתחנה הבאה
      if (now && now.startedAt === next.startedAt && !now.runId) update({ ...now, runId });
    }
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
    const close = () => {
      setSkipFor(null);
      setDetail(null);
      update(next);
    };
    if (detail !== null) slideState('back', close);
    else close();
  }

  // מי שיצר הרפתקה קבוצתית ועוד יש משתתפים באמצע – שואלים לפני שמסיימים לכולם
  const othersGoing = group?.isOwner ? (group.members || []).filter((m) => !m.isOwner && !m.finished) : [];
  function finishAll() {
    if (othersGoing.length && ending !== 'groupFinishYes') {
      setEnding('groupFinish');
      return;
    }
    slideState('fwd', () => {
      setEnding(null);
      update({ ...trip, ended: { status: 'completed', at: Date.now() } });
    });
    if (trip.adventure.curatedId) removeSaved(trip.adventure.curatedId);
    removeSaved(`stops:${stops.map((x) => x.id).join(',')}`); // סיימו – כבר לא צריך לשמור אותה ב"ההרפתקאות שלי"
  }

  function markArrived(index, by) {
    const s = stops[index];
    playArrive(); // צליל הצלחה
    haptic(60);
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
        onDone={async (final, wait) => {
          if (trip.finishSent) return null;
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
          try {
            recordDoneAdventure(trip);
          } catch {}
          // השליחה לשרת ברקע. מחכים לה קצת, ואם הרשת איטית ממשיכים והיא מסתיימת לבד
          let runId = trip.runId || null;
          const sent = ensureRun(trip).then((id) => {
            runId = id;
            return id && post(`/api/runs/${id}/finish`, {
              final_rating: final?.rating || null,
              final_review: final?.review || '',
              early_end_reason: final?.reason || trip.ended.reason,
              early_end_other: final?.reason ? final.other : trip.ended.other,
              worth_drive: final?.worth || null,
              drive_minutes: (trip.adventure.plan?.toStart?.minutes || 0) + (trip.adventure.plan?.back?.minutes || 0) || null,
              points: complete ? adventurePoints(trip.adventure.stops) : 0,
            });
          }).catch(() => {});
          if (wait) await Promise.race([sent, new Promise((ok) => setTimeout(ok, 1500))]);
          return () => slideState('fwd', () => update({ ...(loadTrip() || trip), runId, finishSent: true, final: final || null, coins, achievements }));
        }}
        onSouvenir={(added) => {
          // התמונות נשמרות עם התחנה (לסיכום ולשיתוף) ובמפה שלי. הן לא נשלחות לדירוגים, ולכן אף אחד אחר לא רואה אותן באפליקציה
          const verified = { ...trip.verified };
          for (const [id, urls] of Object.entries(added)) {
            if (!urls.length || !verified[id]) continue;
            verified[id] = { ...verified[id], photos: [...new Set([...(verified[id].photos || []), ...urls])] };
            try {
              addVisitPhotos(id, urls);
            } catch {}
          }
          const pick = Object.values(added).flat()[0] || Object.values(verified).flatMap((v) => v.photos || [])[0] || '';
          try {
            setDonePhoto(trip.startedAt, pick);
          } catch {}
          slideState('fwd', () => update({ ...trip, verified, souvenir: pick, souvenirDone: true }));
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
        <p style={st.modalText}>התחנה תסומן שדילגתם עליה ונעבור לתחנה הבאה. המטבעות על ההרפתקה ניתנים רק כשמגיעים לכל התחנות.</p>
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
          onBack={() => slideState('back', () => setDetail(null))}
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
    <main dir="rtl" className="l-go" style={st.modePage}>
      <AdventureRouteMap
        stops={stops}
        route={trip.adventure.route}
        origin={trip.adventure.plan?.origin || null}
        end={trip.adventure.plan?.end || null}
        onLine={(line) => {
          // נשמרת עם ההרפתקה, כדי שתופיע מיד גם בפעם הבאה ובלי קליטה
          const now = loadTrip();
          if (now?.adventure && now.startedAt === trip.startedAt) update({ ...now, adventure: { ...now.adventure, route: line } });
        }}
        userPos={userPos}
        selected={viewed ?? (current >= 0 ? current : null)}
        focus={current >= 0 ? current : null}
        height="100dvh"
        bare
        controlsStyle={{ top: 'auto', bottom: 'calc(var(--thv-bottom, 400px) + env(safe-area-inset-bottom, 0px))' }}
        onSelect={(i) => setViewed(i)}
      />

      <header className="l-goHead" style={st.modeHead}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ProfileButton size={36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={st.kicker}>מצב הרפתקה{paused ? ' · בהפסקה' : ''}</p>
            <h1 style={{ ...st.h1, fontSize: 20, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{trip.adventure.title}</h1>
          </div>
        </div>
        <div style={st.progress} aria-hidden="true">
          {stops.map((s, i) => (
            <span key={s.id} style={{ ...st.seg, height: 7, background: trip.verified[s.id] ? '#2F8F3E' : skipped[s.id] ? '#B9C3CF' : i === current ? '#E8782A' : '#E6DED2' }} />
          ))}
        </div>
      </header>

      <div className="l-goPanel" style={st.modeBottom} ref={bottomRef}>
        {/* הרפתקה קבוצתית: הסטטוס של כל משתתף */}
        {isGroup ? <GroupStrip group={group} stops={stops} /> : null}
        {/* בהרפתקה קבוצתית אין חלון "עוד עצירה", אז ההצעה כאן. בכל השאר – רק החלון, ולא שתי הצעות יחד */}
        {allHandled && plan.end && isGroup ? <NearEnd end={plan.end} skip={stops.map((s) => s.id)} /> : null}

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
            // בתחנה הנוכחית: פרטים ודילוג. האימות עצמו – בכפתור "אימות נקודה" למטה
            if (i === current && !done)
              return (
                <div style={st.cardBtns}>
                  <button type="button" style={{ ...st.cardBtnSoft, flex: 2, color: '#B4561B' }} onClick={() => slideState('fwd', () => setDetail(i))}>
                    פרטי התחנה וניווט
                  </button>
                  <button type="button" style={st.cardBtnSoft} onClick={() => setSkipFor(i)}>
                    דלג ←
                  </button>
                </div>
              );
            return (
              <div style={st.cardBtns}>
                <button type="button" style={st.cardBtnSoft} onClick={() => slideState('fwd', () => setDetail(i))}>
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
        <div className="l-stats" style={st.statsBox}>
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
          {current >= 0 ? <PointsVerify key={stops[current].id} stop={stops[current]} userPos={userPos} lastFix={lastFix} locStatus={locStatus} admin={admin} onArrived={(by) => markArrived(current, by)} /> : null}
          <div style={st.statsBtns}>
            {/* כשכל התחנות הושלמו – כפתור העצירה נעלם, וכפתור הסיום גדל לכל הרוחב */}
            {allHandled ? null : (
              <button type="button" style={paused ? st.resumeBtn : st.pauseBtn2} onClick={togglePause}>
                {paused ? '▶ המשך' : '❚❚ עצירה'}
              </button>
            )}
            {allHandled ? (
              <HoldButton onConfirm={finishAll} sound={playFinish} label="החזיקו לסיום ההרפתקה" style={{ flex: 1, width: '100%', minHeight: 66, fontSize: 20, borderRadius: 20 }} />
            ) : (
              <button type="button" style={st.finishBtn} onClick={() => setEnding('confirm')}>
                סיום
              </button>
            )}
          </div>
          {allHandled || paused ? null : <LockOffer />}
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
          <p style={st.modalText}>בטוח שאתם רוצים לסיים למרות שלא הגעתם לכל המקומות? המטבעות ניתנים רק כשמגיעים לכל התחנות.</p>
          {othersGoing.length ? <p style={{ ...st.modalText, color: '#B42318', fontWeight: 700 }}>זו הרפתקה קבוצתית: אם תסיים, היא תסתיים לכולם – {othersGoing.map((m) => m.name).join(', ')} לא יוכלו להמשיך, ואף אחד לא יקבל את הבונוס.</p> : null}
          <div style={st.modalActions}>
            <button
              type="button"
              style={st.danger}
              onClick={() => {
                // בלי אף תחנה – שואלים למה במסך הסיום (ולא פעמיים)
                if (verifiedCount === 0) {
                  slideState('fwd', () => {
                    setEnding(null);
                    update({ ...trip, ended: { status: 'ended_early', at: Date.now() } });
                  });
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
                if (trip.adventure.curatedId) removeSaved(trip.adventure.curatedId);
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
            slideState('fwd', () => {
              setEnding(null);
              update({ ...trip, ended: { status: 'ended_early', reason, other, at: Date.now() } });
            });
          }}
        />
      )}
      {/* סיימתם את כל התחנות – חלון: עוד עצירה באזור או בדרך הביתה (לא בהרפתקה קבוצתית – שם התחנות משותפות) */}
      {/* רק אחרי שדירגו ושלחו את המשוב על התחנה האחרונה */}
      {allHandled && rateFor === null && stops.every((s) => skipped[s.id] || 'rating' in (trip.verified[s.id] || {})) && !trip.ended && !trip.extraAsked && !isGroup ? (
        <ExtraStopModal
          lastStop={stops[stops.length - 1]}
          someSkipped={stops.some((s) => skipped[s.id])}
          target={plan.end || plan.origin}
          oneWay={!!plan.end}
          skip={stops.map((s) => s.id)}
          having={stops.map((s) => s.type)}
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
  const base = useSite().t('arrival.radius'); // הרדיוס הכללי מהניהול
  const [verify, setVerify] = useState({ state: 'idle' });
  useEffect(() => setVerify({ state: 'idle' }), [stop?.id]);
  // ההודעה "אתה עדיין לא בנקודה" נעלמת לבד אחרי 10 שניות (לחיצה נוספת מציגה אותה שוב)
  useEffect(() => {
    if (verify.state !== 'far') return undefined;
    const id = setTimeout(() => setVerify({ state: 'idle' }), FAR_MESSAGE_MS);
    return () => clearTimeout(id);
  }, [verify]);

  function judge(me) {
    const r = arrivalCheck(me, stop, base); // לפי המעיין / התצפית עצמם, לא לפי החניה (lib/arrival.js)
    if (r.inside) onArrived('gps');
    else setVerify({ state: 'far', meters: r.meters });
  }
  function check() {
    if (!arrivalOf(stop).point) return setVerify({ state: 'noLocation', reason: 'stop' });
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
  return { verify, check };
}

// הכפתורים בתחתית: אמת הגעה / דלג (+ אימות מנהל), עם ההודעות של האימות
function VerifyButtons({ stop, verify, check, locStatus, admin, onArrived, onSkip, compact = false }) {
  return (
    <>
      {verify.state === 'far' && (
        <p style={st.warn}>
          <b>עוד לא הגעתם לנקודה.</b> עוד {verify.meters < 1000 ? `${Math.round(verify.meters)} מטר` : formatKm(verify.meters / 1000)} ל{stop.name}.{arrivalOf(stop).exact ? ' האימות הוא במקום עצמו, לא בחניה.' : ''}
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
        <button type="button" style={compact ? { ...st.primary, minHeight: 44, padding: '9px 0', fontSize: 17 } : st.primary} onClick={check} disabled={verify.state === 'checking'}>
          {verify.state === 'checking' ? 'בודקים מיקום...' : 'אימות נקודה'}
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
  const air = arrivalCheck(userPos, stop)?.meters ?? null; // עד המקום עצמו, כמו באימות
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
        <span style={{ ...st.num, background: '#E8782A' }}>{index + 1}</span>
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


// "ההרפתקה על מסך הנעילה": הטלפון צריך אישור להתראות, ומבקשים אותו רק בלחיצה. מי שאישר או סירב – לא רואה את זה
function LockOffer() {
  const [state, setState] = useState('none');
  useEffect(() => setState(noticeState()), []);
  if (state !== 'default') return null;
  return (
    <button type="button" style={{ ...st.cardLink, justifySelf: 'center', minHeight: 36 }} onClick={() => askNotice().then(setState)}>
      לקבל תזכורת כשהטלפון נעול
    </button>
  );
}

// כפתור "אימות נקודה" בתחתית המסך – אימות הגעה לתחנה הנוכחית
function PointsVerify({ stop, userPos, lastFix, locStatus, admin, onArrived }) {
  const { verify, check } = useVerify(stop, lastFix, onArrived);
  const base = useSite().t('arrival.radius');
  // הכפתור מלא בכתום כשנמצאים ברדיוס של התחנה (לפי המיקום האחרון); אחרת הוא רק במסגרת כתומה, ולחיצה מסבירה שלא בטווח
  const fix = lastFix.current;
  const me = fix && Date.now() - fix.at < 60000 ? fix : userPos;
  const inside = !!arrivalCheck(me, stop, base)?.inside;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {verify.state === 'far' && !inside ? (
        <p key={verify.meters} style={{ ...st.warn, fontSize: 15, padding: '10px 12px', textAlign: 'center', animation: 'thvFarPop .3s cubic-bezier(.3,1.4,.5,1) both' }} role="status">
          <b>עוד לא הגעתם לנקודה.</b> עוד {verify.meters < 1000 ? `${Math.round(verify.meters)} מטר` : formatKm(verify.meters / 1000)} ל{stop.name}.{arrivalOf(stop).exact ? ' האימות הוא במקום עצמו, לא בחניה.' : ''}
          <style>{'@keyframes thvFarPop { from { opacity: 0; transform: translateY(12px) scale(.94); } }'}</style>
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
      <button
        type="button"
        style={{ ...st.primary, minHeight: 62, padding: '10px 0', fontSize: 20, fontWeight: 800, borderRadius: 18, border: '2.5px solid', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, ...(inside ? { borderColor: '#9A4A18', boxShadow: '0 6px 18px rgba(232,120,42,.5)' } : { borderColor: '#E8782A', background: '#FFF4EA', color: '#B4561B', boxShadow: 'none' }) }}
        onClick={() => {
          check(); // בודקים מיקום עדכני: ברדיוס – מאמתים, אחרת קופצת ההודעה שעוד לא הגעתם
        }}
        disabled={verify.state === 'checking'}
      >
        <Icon name="pin" size={22} />
        {verify.state === 'checking' ? 'בודקים מיקום...' : 'אימות נקודה'}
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
    // גוללים רק את הרצועה (scrollIntoView מזיז לפעמים גם את כל המסך הצידה)
    const box = ref.current;
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    box.scrollBy({ left: a.left + a.width / 2 - (b.left + b.width / 2), behavior: 'smooth' });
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
    <div ref={ref} className="l-cards" style={st.carousel} onScroll={onScroll} data-noswipe>
      {stops.map((s, i) => {
        const done = trip.verified[s.id];
        const wasSkipped = trip.skipped?.[s.id];
        const isCur = i === current;
        const air = arrivalCheck(userPos, s)?.meters ?? null; // עד המקום עצמו, כמו באימות
        return (
          <article key={s.id} style={{ ...st.sCard, ...(isCur ? st.sCardCur : done ? st.sCardDone : wasSkipped ? { opacity: 0.75 } : null) }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ ...st.sThumb, ...(s.image ? { backgroundImage: `url(${thumb(s.image, 384)})` } : null) }} aria-hidden="true">
                {s.image ? null : <TypeIcon type={s.type} size={24} />}
              </span>
              <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                <p style={st.sLabel}>
                  <span style={{ ...st.num, width: 20, height: 20, fontSize: 13, color: done ? '#fff' : '#3B1C05', background: done ? '#2F8F3E' : wasSkipped ? '#C3CCD6' : isCur ? '#E8782A' : '#E6DED2' }}>{done ? '✓' : i + 1}</span>
                  {isCur ? <span style={st.here}>אתם כאן</span> : done ? <span style={st.doneTag}>הושלמה</span> : wasSkipped ? <span style={st.skipTag}>דילגתם</span> : <span>תחנה {i + 1} מתוך {stops.length}</span>}
                  {trip.invite ? <StopFaces group={group} stop={s} index={i} /> : null}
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

  const air = arrivalCheck(userPos, stop)?.meters ?? null; // עד המקום עצמו, כמו באימות

  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingBottom: isCurrent && !done ? 330 : 120 }}>
      <BackButton onClick={onBack} label="חזרה לרשימת התחנות" />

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
          {isCurrent && !done ? <span style={st.here}>אתם כאן</span> : null}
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

      {done && <p style={st.success}>{done.by === 'manual' ? 'אישרתם שהגעתם לכאן' : 'הגעתם לכאן'}{done.rating ? ` · דירגתם ${done.rating}/5` : ''}</p>}
      {wasSkipped && !done && <p style={st.hint}>דילגתם על התחנה הזו.</p>}
      {!isCurrent && !done && !wasSkipped && <p style={st.hint}>אפשר לאמת הגעה או לדלג רק בתחנה הנוכחית.</p>}

      {/* תחתית המסך – תמיד גלויה, גם כשגוללים: ניווט לחנייה (ברכב) ולנקודה (ברגל), ובתחנה הנוכחית גם אימות הגעה */}
      <footer className="l-footSide" style={st.footer}>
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
                {Number.isFinite(drive?.minutes) ? ` · ${drive.estimated ? 'כ-' : ''}${formatMinutes(drive.minutes)} נסיעה` : ''}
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
// rated: הדירוג שכבר נתתי לתחנה. אחרי שדירגו פעם אחת – אפשר רק להוסיף תמונות, לא לדרג שוב
function RateModal({ stop, onSave, onSkip, rated = null, onClose = null }) {
  const [photos, setPhotos] = useState([]); // קישורים לתמונות שהועלו
  const [uploading, setUploading] = useState(false);
  const { pending, add, drop, error: err } = usePhotoQueue({ onBusy: (b, bad) => {
    setUploading(b);
    if (bad) setSaving(null); // תמונה לא עלתה – נשארים כאן ורואים למה
  }, onAdd: (urls) => setPhotos((p) => [...p, ...urls].slice(0, 4)) });
  const room = 4 - photos.length - pending.length;
  const [saving, setSaving] = useState(null); // לחצו שמירה והתמונות עוד עולות: ממשיכים כשהן מוכנות
  const save = (r) => (uploading ? setSaving(r) : onSave({ ...r, photos }));
  return (
    <Modal>
      {rated ? (
        <>
          <p style={st.arrived}>{stop.name}</p>
          <p style={{ margin: 0, textAlign: 'center', color: MUTED, fontSize: 15 }}>
            דירגתם <b style={{ color: '#E2A21A' }}>{'★'.repeat(Math.round(rated))}</b> – אפשר להוסיף עוד תמונות מהמקום
          </p>
        </>
      ) : (
        <>
          <p style={st.arrived}>הגעתם ל{stop.name}!</p>
          <PhoenixRating
            share
            title="איך הייתה התחנה?"
            onSubmit={save}
            submitLabel="שמירה והמשך"
            busy={!!saving}
          />
        </>
      )}
      <div style={st.photoRow}>
        {photos.map((u) => (
          <span key={u} style={{ ...st.photoThumb, backgroundImage: `url(${thumb(u, 384)})` }}>
            <button type="button" style={st.photoX} onClick={() => setPhotos((p) => p.filter((x) => x !== u))} aria-label="הסרת התמונה">✕</button>
          </span>
        ))}
        {pending.map((x) => (
          <PendingPhoto key={x.id} src={x.src} style={st.photoThumb} xStyle={st.photoX} onDrop={() => drop(x.id)} />
        ))}
        {room > 0 && (
          <label style={st.photoAdd}>
            {photos.length + pending.length ? 'עוד תמונה' : 'הוספת תמונה'}
            <input
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => {
                const files = [...e.target.files].slice(0, room);
                e.target.value = '';
                add(files);
              }}
            />
          </label>
        )}
      </div>
      {err ? <p style={{ margin: 0, color: '#B42318', fontSize: 13, textAlign: 'center' }}>{err}</p> : null}
      {rated ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={{ ...st.primary, flex: 2 }} disabled={!photos.length && !uploading} onClick={() => save({})}>
            שמירת התמונות
          </button>
          <button type="button" style={{ ...st.skipBtn, flex: 1 }} onClick={onClose}>
            סגירה
          </button>
        </div>
      ) : null}
      {saving ? <SaveRing done={!uploading} onEnd={() => onSave({ ...saving, photos })} /> : null}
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
function Summary({ trip, group, userPos, onDone, onSouvenir, onNew }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const stops = trip.adventure.stops;
  const done = stops.filter((s) => trip.verified[s.id]).length;
  const complete = trip.ended.status === 'completed' && done === stops.length;
  const target = trip.adventure.plan?.end || trip.adventure.plan?.origin || null; // הביתה, ובטיול בכיוון אחד – נקודת הסיום
  const oneWay = !!trip.adventure.plan?.end;

  const [next, setNext] = useState(null); // נשמר: מה עושים אחרי שהציפור נצבעת

  async function finish(final) {
    if (busy) return;
    setBusy(true);
    // יש תחנות: עוברים מיד לתמונה למזכרת, והעיגול מופיע אחריה. בלי תחנות: העיגול כאן, ומכאן לסיכום
    const go = (await onDone(final, !done)) || (() => {});
    if (done) go();
    else setNext(() => go);
  }

  if (!trip.finishSent && busy && !done) return <SaveRing done={!!next} onEnd={next} text="שומרים את ההרפתקה" />;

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

  // שלב 2: תמונה למזכרת (לא חובה)
  if (done > 0 && !trip.souvenirDone) return <Souvenir trip={trip} onDone={onSouvenir} />;

  return <Recap trip={trip} group={group} complete={complete} userPos={userPos} oneWay={oneWay} target={target} onNew={onNew} />;
}

// תמונה למזכרת: לכל תחנה שהגעתם אליה אפשר להוסיף תמונות. אחת מהן מופיעה בסיכום, וכולן נשמרות על הציפור של המקום במפה
function Souvenir({ trip, onDone }) {
  const stops = trip.adventure.stops.filter((s) => trip.verified[s.id]);
  const [added, setAdded] = useState({}); // תחנה → קישורים
  const [busy, setBusy] = useState({});
  const count = Object.values(added).flat().length;
  const uploading = Object.values(busy).some(Boolean);
  const [saving, setSaving] = useState(false); // לחצו שמירה: עיגול עד שכל התמונות עלו, ואז הסיכום
  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingTop: 'calc(18px + env(safe-area-inset-top, 0px))' }}>
      <header style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 6 }}>
        <span style={st.souvIcon} aria-hidden="true">
          <Icon name="camera" size={34} />
        </span>
        <h1 style={{ ...st.h1, fontSize: 24 }}>תמונה למזכרת?</h1>
        <p style={{ ...st.progressText, fontSize: 15, maxWidth: 320 }}>אחת מהן תופיע בסיכום, וכולן יישמרו במפה שלכם, על הציפור של המקום.</p>
      </header>
      {stops.map((s) => {
        const before = trip.verified[s.id].photos || [];
        return (
          <section key={s.id} style={st.rowCard} aria-label={s.name}>
            <b style={{ fontSize: 17 }}>{s.name}</b>
            {before.length ? <small style={{ ...st.small, fontSize: 13 }}>{before.length === 1 ? 'כבר הוספת כאן תמונה אחת' : `כבר הוספת כאן ${before.length} תמונות`}</small> : null}
            <PhotoAdd photos={added[s.id] || []} onChange={(list) => setAdded((x) => ({ ...x, [s.id]: list }))} onBusy={(b, bad) => {
                setBusy((x) => ({ ...x, [s.id]: b }));
                if (bad) setSaving(false); // תמונה לא עלתה – נשארים כאן ורואים למה
              }} max={8} label="הוספת תמונות" />
          </section>
        );
      })}
      <button type="button" style={st.primary} disabled={saving} onClick={() => setSaving(true)}>
        {count || uploading ? 'שמירה ולסיכום' : 'לסיכום בלי תמונה'}
      </button>
      {saving ? <SaveRing done={!uploading} onEnd={() => onDone(added)} text="שומרים את ההרפתקה" /> : null}
    </main>
  );
}

// שלב 3: הסיכום, דבר אחרי דבר: כיתוב → חלק לפאזל → תמונה למזכרת → התחנות (הייתי / דילגת) → זמן, מטבעות והצלחה → הרפתקה חדשה.
// על כל דבר שמופיע – צליל משלו ורטט קטן (באייפון רטט אפשרי רק בתוך לחיצה, ולכן שם זה בלי רטט)
function Recap({ trip, group, complete, userPos, oneWay, target, onNew }) {
  const router = useRouter();
  const stops = trip.adventure.stops;
  const points = complete ? adventurePoints(stops) : 0;
  const rating = trip.final?.rating || 0;
  const [tripsDone, setTripsDone] = useState(0);
  const [sharing, setSharing] = useState(false); // מסך השיתוף עם תמונת הסיכום
  // התמונה למזכרת, ולחיצה עליה – כל התמונות מהטיול
  const [gallery, setGallery] = useState(false);
  const allPhotos = [...new Set([trip.souvenir, ...stops.flatMap((s) => trip.verified[s.id]?.photos || [])].filter(Boolean))];
  // הסדר: 0 כיתוב, 1 פאזל (רק בהרפתקה שהושלמה), התמונה (אם יש), אחר כך תחנה-תחנה, שלושת המלבנים, והכפתור
  const photoAt = complete ? 2 : 1;
  const first = photoAt + (allPhotos.length ? 1 : 0);
  const tilesAt = first + stops.length;
  const endAt = tilesAt + 3;
  const title = complete ? 'ההרפתקה הושלמה!' : 'ההרפתקה הסתיימה';
  const [beat, setBeat] = useState(0);
  // החלק הזה השלים פאזל? אחרי שהוא מתיישב הפאזל בוהק, ולחיצה עליו פותחת את מסך הזכייה בדמות (BirdWin).
  // הסיכום ממשיך כשסוגרים אותו. לא לחצו 9 שניות – הסיכום ממשיך, והפאזל נשאר בוהק ומחכה
  const [glow, setGlow] = useState(0); // מספר הפאזל שמחכה ללחיצה
  const [won, setWon] = useState(0); // מספר הפאזל
  const afterWin = useRef(null);
  useEffect(() => {
    let wins = 0;
    try {
      const count = loadWallet().history.filter((h) => h.tripId).length;
      setTripsDone(count);
      const p = puzzleState(count);
      if (complete && p.inPuzzle === PZ_TOTAL) wins = p.n;
    } catch {}
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setBeat(endAt);
      setGlow(wins);
      return undefined;
    }
    // לכל דבר שמופיע – הצליל שלו (lib/sounds.js)
    const sound = (k) => {
      if (k === endAt) recapEnd(complete, !!trip.achievements?.length);
      else if (k === tilesAt + 2) recapScore(rating);
      else if (k === tilesAt + 1) recapCoins(points);
      else if (k === tilesAt) recapTime();
      else if (k >= first) recapStop(k - first, !!trip.verified[stops[k - first].id]);
      else if (k === photoAt) recapPhoto();
      else if (k === 1) recapPuzzle();
    };
    recapTitle(complete, title.replace(' ', '').length);
    let id;
    const step = (k) => {
      // כמה מחכים לפני הדבר הבא: אחרי הכיתוב ואחרי הפאזל – יותר
      const wait = k === 1 ? 1300 : complete && k === 2 ? (wins ? 500 : 1900) : k === tilesAt ? 800 : k > tilesAt ? 900 : 550;
      id = setTimeout(() => {
        setBeat(k);
        sound(k);
        haptic(k === endAt ? 60 : 30);
        // במסך קטן: גוללים בעדינות אל מה שהופיע עכשיו
        document.querySelector(`[data-beat="${k}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        if (k === 1 && wins) {
          const next = () => {
            afterWin.current = null;
            step(2);
          };
          id = setTimeout(() => {
            setGlow(wins);
            haptic(40);
            id = setTimeout(next, 9000);
            afterWin.current = { hold: () => clearTimeout(id), next };
          }, 1700);
        } else if (k < endAt) step(k + 1);
      }, wait);
    };
    step(1);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const on = (k) => beat >= k;
  const pop = (k) => (on(k) ? { animation: 'thvPop .5s cubic-bezier(.3,1.5,.5,1) both' } : { visibility: 'hidden' });
  const pz = puzzleState(tripsDone);
  let letter = 0;
  if (sharing)
    return (
      <ShareCard
        title={trip.adventure.title}
        complete={complete}
        stops={stops.filter((s) => trip.verified[s.id]).map((s) => ({ name: s.name, type: s.type, image: trip.verified[s.id].photos?.[0] || s.image || '' }))}
        time={fmtClock(elapsedMs(trip))}
        points={points}
        rating={rating}
        onBack={() => slideState('back', () => setSharing(false))}
      />
    );
  return (
    <main dir="rtl" className="thv-page" style={{ ...st.page, paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))', paddingBottom: 30, gap: 14 }}>
      {won ? (
        <BirdWin
          n={won}
          onClose={() => {
            setWon(0);
            afterWin.current?.next();
          }}
        />
      ) : null}
      {/* שיתוף: עיגול קבוע בצד המסך, נראה כל הזמן */}
      {stops.some((s) => trip.verified[s.id]) ? (
        <button type="button" className="l-fabL" style={{ ...st.shareFab, ...pop(1) }} onClick={() => slideState('fwd', () => setSharing(true))} aria-label="שיתוף ההרפתקה">
          <Icon name="share" size={24} />
        </button>
      ) : null}
      <header style={st.cheerHead}>
        <span className="thv-cheerBird" aria-hidden="true" />
        <h1 style={st.cheerTitle} aria-label={title}>
          {title.split(' ').map((w, i) => (
            <span key={i} aria-hidden="true" style={{ display: 'inline-block', whiteSpace: 'nowrap', marginInlineStart: i ? '.28em' : 0 }}>
              {[...w].map((c, j) => (
                <span key={j} className="thv-letter" style={{ animationDelay: `${250 + letter++ * 55}ms` }}>
                  {c}
                </span>
              ))}
            </span>
          ))}
        </h1>
        {complete
          ? [...Array(18)].map((_, i) => (
              <i key={i} className="thv-conf" aria-hidden="true" style={{ background: ['#F2A93B', '#62B94A', '#4AA8E0', '#D9577A'][i % 4], '--x': `${((i * 67) % 320) - 160}px`, '--y': `${50 + ((i * 41) % 110)}px`, '--r': `${(i * 97) % 360}deg`, animationDelay: `${950 + (i % 5) * 50}ms` }} />
            ))
          : null}
        <p style={{ margin: 0, color: MUTED, fontSize: 15 }}>{trip.adventure.title}</p>
        {trip.ended.reason === 'group_ended' ? <p style={{ ...st.small, fontWeight: 700 }}>{trip.ended.by || 'מי שיצר את ההרפתקה'} סיים/ה את ההרפתקה הקבוצתית, אז היא הסתיימה לכולם.</p> : null}
      </header>

      {complete ? (
        <button type="button" style={{ ...st.rowCard, ...pop(1), justifyItems: 'center', gap: 4, cursor: 'pointer', fontFamily: 'inherit', color: INK }} className={glow ? 'thv-pzGlow' : undefined} aria-label={glow ? 'הפאזל הושלם! לחצו כדי לראות במה זכיתם' : undefined} onClick={() => {
          if (!glow) return router.push('/book');
          afterWin.current?.hold();
          setGlow(0);
          return setWon(glow);
        }}>
          <b style={{ color: '#B4561B', fontSize: glow ? 20 : 17 }}>{glow ? 'הפאזל הושלם!' : 'חלק חדש לפאזל!'}</b>
          <span className="thv-pzBoard" style={{ position: 'relative', width: '100%', maxWidth: puzzleTheme(pz.n).pic ? 'min(190px, 21dvh)' : 'min(240px, 25dvh)' }}>
            {/* קודם הפאזל בלי החלק, ואז החלק עף למקום */}
            <PuzzleBoard key={on(1) ? 'new' : 'old'} have={Math.max(0, pz.inPuzzle - (on(1) ? 0 : 1))} n={pz.n} newIdx={on(1) ? pz.newIdx : null} idPrefix="rc" />
            {glow ? <i className="thv-pzShine" aria-hidden="true" /> : null}
          </span>
          {glow ? (
            <span className="thv-pzTap">לחצו על הפאזל</span>
          ) : (
            <small style={st.small}>
              {puzzleTheme(pz.n).name} ·{' '}
              <bdi dir="ltr">
                {pz.inPuzzle}/{PZ_TOTAL}
              </bdi>{' '}
              · לספר ההרפתקאות ›
            </small>
          )}
          <style>{`
            .thv-pzGlow { animation: thvPzCard 1.5s ease-in-out infinite !important; border-color: #FFB21E !important; }
            @keyframes thvPzCard { 0%, 100% { box-shadow: 0 0 0 2px rgba(255,178,30,.45), 0 0 16px 2px rgba(255,178,30,.35); } 50% { box-shadow: 0 0 0 5px rgba(255,178,30,.5), 0 0 40px 12px rgba(255,178,30,.65); } }
            .thv-pzGlow .thv-pzBoard { animation: thvPzPulse 1.5s ease-in-out infinite; }
            @keyframes thvPzPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.045); } }
            .thv-pzShine { position: absolute; inset: 4.5% 5.5%; overflow: hidden; pointer-events: none; }
            .thv-pzShine::after { content: ''; position: absolute; top: -30%; bottom: -30%; left: 0; width: 45%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.85), transparent); transform: translateX(-160%) rotate(18deg); animation: thvPzShine 1.9s ease-in-out infinite; }
            @keyframes thvPzShine { 0%, 20% { transform: translateX(-160%) rotate(18deg); } 75%, 100% { transform: translateX(340%) rotate(18deg); } }
            .thv-pzTap { background: #E8782A; color: #3B1C05; font-weight: 800; font-size: 15px; border-radius: 999px; padding: 7px 18px; }
            @media (prefers-reduced-motion: reduce) { .thv-pzGlow, .thv-pzGlow .thv-pzBoard { animation: none !important; box-shadow: 0 0 0 4px rgba(255,178,30,.6); } .thv-pzShine { display: none; } }
          `}</style>
        </button>
      ) : null}

      {allPhotos.length ? (
        <button type="button" data-beat={photoAt} style={{ ...st.souv, ...pop(photoAt) }} onClick={() => setGallery(true)} aria-label={allPhotos.length > 1 ? `התמונה למזכרת. לכל ${allPhotos.length} התמונות` : 'התמונה למזכרת, להגדלה'}>
          <span style={{ ...st.souvPic, backgroundImage: `url(${thumb(allPhotos[0], 828)})` }} />
          <span style={st.souvCap}>
            {new Date(trip.ended.at || Date.now()).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })}
            {allPhotos.length > 1 ? ` · עוד ${allPhotos.length - 1} ›` : ''}
          </span>
        </button>
      ) : null}
      {gallery ? <GalleryModal images={allPhotos} onClose={() => setGallery(false)} /> : null}

      {/* התחנות: וי = הייתי, איקס = דילגתי */}
      <ul style={{ ...st.recapStops, gridTemplateColumns: `repeat(${Math.min(4, stops.length)}, minmax(0, 1fr))` }} aria-label="התחנות">
        {stops.map((s, i) => {
          const v = trip.verified[s.id];
          const img = v?.photos?.[0] || s.image;
          return (
            <li key={s.id} data-beat={first + i} style={{ ...st.recapStop, ...pop(first + i) }}>
              <span style={{ ...st.recapPic, borderColor: v ? '#2F8F3E' : '#C9485B' }}>
                <span style={{ ...st.recapPicIn, ...(img ? { backgroundImage: `url(${thumb(img, 256)})` } : null), ...(v ? null : { filter: 'grayscale(1)', opacity: 0.6 }) }}>{img ? null : <TypeIcon type={s.type} size={26} />}</span>
                <span style={{ ...st.recapMark, background: v ? '#2F8F3E' : '#C9485B' }} role="img" aria-label={v ? 'הייתם כאן' : 'לא הייתם כאן'}>{v ? '✓' : '✕'}</span>
              </span>
              <b style={st.recapName}>{s.name}</b>
            </li>
          );
        })}
      </ul>

      {/* זמן · מטבעות · הצלחה */}
      <section style={st.tiles}>
        <div data-beat={tilesAt} style={{ ...st.tile, ...pop(tilesAt) }}>
          <svg viewBox="0 0 48 48" width="50" height="50" aria-hidden="true">
            <circle cx="24" cy="24" r="20" fill="#DCEFF8" stroke="#2B8CC4" strokeWidth="4" />
            <line className={on(tilesAt) ? 'thv-hand' : undefined} x1="24" y1="24" x2="24" y2="11" stroke="#1F5F87" strokeWidth="4" strokeLinecap="round" />
            <line x1="24" y1="24" x2="32" y2="24" stroke="#1F5F87" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <b style={{ ...st.tileVal, color: '#1F6E9C' }}>{on(tilesAt) ? <CountUp to={Math.floor(elapsedMs(trip) / 1000)} format={(n) => fmtClock(n * 1000)} /> : 0}</b>
          <small style={st.tileLbl}>זמן</small>
        </div>
        <div style={{ ...st.tile, ...pop(tilesAt + 1) }}>
          <img className={on(tilesAt + 1) ? 'thv-coin' : undefined} src="/coin.png" alt="" width="50" height="50" />
          <b style={{ ...st.tileVal, color: '#B06A05' }}>{on(tilesAt + 1) ? <CountUp to={points} /> : 0}</b>
          <small style={st.tileLbl}>מטבעות</small>
        </div>
        <div style={{ ...st.tile, ...pop(tilesAt + 2) }}>
          {/* גלגל ההצלחה: הדירוג שנתת, מתוך 5 */}
          <svg viewBox="0 0 48 48" width="50" height="50" aria-hidden="true">
            <circle cx="24" cy="24" r="19" fill="none" stroke="#E9E2D7" strokeWidth="7" />
            {rating ? <circle className={on(tilesAt + 2) ? 'thv-wheel' : undefined} cx="24" cy="24" r="19" fill="none" stroke="#3FAE5A" strokeWidth="7" strokeLinecap="round" pathLength="100" strokeDasharray={`${rating * 20} 100`} transform="rotate(-90 24 24)" /> : null}
          </svg>
          <b style={{ ...st.tileVal, color: '#1F7A4D' }}>{rating ? on(tilesAt + 2) ? <CountUp to={rating * 20} format={(n) => `${n}%`} /> : 0 : '–'}</b>
          <small style={st.tileLbl}>{rating ? 'הצלחה' : 'לא דירגתם'}</small>
        </div>
      </section>

      <div style={{ display: 'grid', gap: 12, ...pop(endAt) }}>
        {!complete ? <p style={{ ...st.small, textAlign: 'center', margin: 0 }}>מטבעות מקבלים רק כשמגיעים לכל התחנות.</p> : null}
        {trip.achievements?.length ? (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }} aria-label="הישגים חדשים">
            {trip.achievements.map((a) => (
              <li key={a.id} style={{ background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 14, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <span aria-hidden="true" style={{ color: '#B4561B', display: 'flex' }}>
                  <Icon name={achIcon(a.icon)} size={22} />
                </span>
                <span style={{ flex: 1 }}>הישג חדש: {a.title}</span>
                <bdi dir="ltr" style={{ color: '#B4561B' }}>+{ACHIEVEMENT_REWARD}</bdi>
              </li>
            ))}
          </ul>
        ) : null}
        {group && !group.allFinished ? <p style={{ ...st.small, textAlign: 'center' }}>מחכים שכולם יסיימו – ואז כל המשתתפים מקבלים את הבונוס.</p> : null}
        <div data-beat={endAt} style={{ display: 'flex', gap: 10, alignItems: 'stretch', scrollMarginBottom: 16 }}>
          <button type="button" style={{ ...st.bigBtn, flex: '1 1 0', minWidth: 0 }} onClick={onNew}>
            הרפתקה חדשה
          </button>
          <HomeButton target={target} oneWay={oneWay} from={userPos || stops[stops.length - 1]} />
        </div>
      </div>
      <style>{`.thv-cheerBird { display: block; width: 168px; height: 115px; background: url(/bird/home-hover.webp) 0 0 / 3360px 115px no-repeat; animation: thvCheerFlap .833s steps(20) infinite, thvCheerY 2.4s ease-in-out infinite; }
        .thv-letter { display: inline-block; animation: thvLetter .55s cubic-bezier(.3,1.6,.5,1) both; }
        .thv-conf { position: absolute; top: 110px; left: 50%; width: 9px; height: 9px; border-radius: 2px; opacity: 0; pointer-events: none; animation: thvConf 1.3s cubic-bezier(.15,.7,.4,1) both; }
        .thv-hand { transform-origin: 24px 24px; animation: thvHand 1.2s cubic-bezier(.3,.6,.3,1) both; }
        .thv-coin { animation: thvCoin 1.1s cubic-bezier(.3,.6,.3,1) both; }
        .thv-wheel { animation: thvWheel 1.2s cubic-bezier(.3,.6,.3,1) both; }
        @keyframes thvCheerFlap { to { background-position: -3360px 0; } }
        @keyframes thvCheerY { 0%, 100% { translate: 0 3px; } 50% { translate: 0 -7px; } }
        @keyframes thvLetter { from { opacity: 0; transform: translateY(26px) scale(.3) rotate(-14deg); } to { opacity: 1; transform: none; } }
        @keyframes thvConf { 0% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translate(var(--x), var(--y)) rotate(var(--r)); } }
        @keyframes thvPop { from { opacity: 0; transform: scale(.5); } to { opacity: 1; transform: none; } }
        @keyframes thvHand { from { transform: rotate(0); } to { transform: rotate(720deg); } }
        @keyframes thvCoin { from { transform: rotateY(0); } to { transform: rotateY(1080deg); } }
        @keyframes thvWheel { from { stroke-dasharray: 0 100; } }
        @media (prefers-reduced-motion: reduce) { .thv-cheerBird, .thv-letter, .thv-conf, .thv-hand, .thv-coin, .thv-wheel { animation: none; } }`}</style>
    </main>
  );
}

// מספר שעולה מ-0 (הנקודות)
function CountUp({ to, ms = 1200, format = (n) => n }) {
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
  return <bdi dir="ltr">{format(n)}</bdi>;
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
          <span key={i} style={{ ...st.rateSeg, background: i < doneCount ? '#E8782A' : '#E6DED2' }} />
        ))}
      </div>
      <header style={{ textAlign: 'center', display: 'grid', gap: 2 }}>
        <h1 style={{ ...st.h1, fontSize: 24 }}>איך היה?</h1>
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
                <Icon name={icon} size={30} style={{ color: worth === v ? '#B4561B' : '#6B6157' }} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step >= (askWorth ? 2 : 1) ? (
        <section ref={(el) => (rowRef.current[n++] = el)} style={{ ...st.rateRow, animation: 'thvRowIn .35s ease both' }}>
          <b style={st.rateQ}>כמה ציפורים נותנים להרפתקה?</b>
          <div style={{ display: 'flex', direction: 'ltr', justifyContent: 'center', gap: 2 }} role="radiogroup" aria-label="דירוג">
            {[1, 2, 3, 4, 5].map((v) => (
              <button key={v} type="button" role="radio" aria-checked={rating === v} aria-label={`${v} מתוך 5`} onClick={() => setRating(v)} style={{ background: 'none', border: 0, padding: 2, cursor: 'pointer' }}>
                <img src="/phoenix-pin-2.png" alt="" style={{ width: 46, height: 46, objectFit: 'contain', display: 'block', filter: v <= rating ? 'none' : 'grayscale(1)', opacity: v <= rating ? 1 : 0.3, transform: v <= rating ? 'scale(1.08)' : 'scale(.92)', transition: 'transform .15s, opacity .15s' }} />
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

// הדרך חזרה לנקודת היציאה
// חלון אחרי שהשלמתם את כל התחנות: הצעה אחת לעצירה נוספת – בדרך הביתה (/ לנקודת הסיום), ואם אין – באזור.
// רק מקום שעוד לא ביקרו בו. בוחרים – הוא נוסף כתחנה נוספת בהרפתקה
function ExtraStopModal({ lastStop, having, target, oneWay, skip, someSkipped, onAdd, onClose }) {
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
      if (area[0]) return setOffer({ ...area[0], kind: 'area' });
      // אין כלום ליד התחנה האחרונה – אולי ליד נקודת הסיום
      const end = oneWay && hasCoords(target) ? await get(`/api/near-end?lat=${target.lat.toFixed(5)}&lng=${target.lng.toFixed(5)}&skip=${[...skip, ...seen].slice(0, 50).join(',')}`) : [];
      setOffer(end[0] ? { ...end[0], kind: 'end' } : null);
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
  const drive = !w ? '' : w.kind === 'way' ? [oneWay ? 'בדרך ליעד' : 'בדרך הביתה', detourText(w)].filter(Boolean).join(' · ') : w.driveMinutes ? `כ-${formatMinutes(w.driveMinutes)} נסיעה ${w.kind === 'end' ? `מ${target.label || 'נקודת הסיום'}` : 'מכאן'}` : '';
  return (
    <Modal onClose={onClose}>
      <h2 style={st.modalTitle}>{someSkipped ? 'סיימתם את המסלול!' : 'השלמתם את כל התחנות!'}</h2>
      {!w ? (
        <p style={st.modalText}>מחפש עוד מקום שווה בסביבה...</p>
      ) : (
        <>
          <p style={st.modalText}>{w.kind === 'way' ? `רוצים לעצור עוד פעם ${oneWay ? 'בדרך' : 'בדרך הביתה'}?` : w.kind === 'end' ? `רוצים עוד עצירה ליד ${target.label || 'נקודת הסיום'}?` : 'רוצים עוד עצירה באזור?'}</p>
          <div style={st.offer}>
            {w.image ? <div style={{ ...st.offerPic, backgroundImage: `url(${thumb(w.image, 828)})` }} aria-hidden="true" /> : null}
            <div style={{ display: 'grid', gap: 4, padding: '10px 14px 12px', textAlign: 'right' }}>
              <b style={{ fontSize: 17 }}>{w.name}</b>
              <StopPitch stop={w} having={having} drive={drive} />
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
              <StopPitch stop={w} size={13} drive={`כ-${formatMinutes(w.driveMinutes)} נסיעה מ${end.label || 'נקודת הסיום'}`} />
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

// במסך הסיכום, ליד "הרפתקה חדשה": ניווט הביתה ב-Waze (לנקודת היציאה; בטיול בכיוון אחד – לנקודת הסיום)
function HomeButton({ target, oneWay, from }) {
  const [drive, setDrive] = useState(null);
  useEffect(() => {
    if (!hasCoords(target) || !hasCoords(from)) return undefined;
    let alive = true;
    driveTime(from, target).then((r) => alive && setDrive(r)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [target?.lat, target?.lng, from?.lat, from?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hasCoords(target)) return null;
  const text = oneWay ? `ניווט ל${target.label || 'נקודת הסיום'}` : 'חזרה הביתה';
  return (
    <a href={wazeLink(target)} onClick={openWaze(target)} style={st.homeBtn} aria-label={`${text} ב-Waze`}>
      <span style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
      <small style={{ fontSize: 13, fontWeight: 600 }}><bdi>Waze</bdi>{Number.isFinite(drive?.minutes) ? <> · <bdi>{formatMinutes(drive.minutes)}</bdi></> : null}</small>
    </a>
  );
}

const INK = '#1F2A33';
const MUTED = '#6B6157';
const LINE = '#E6DED2';
const pill = { border: 0, borderRadius: 18, fontSize: 17, fontWeight: 900, cursor: 'pointer', fontFamily: 'inherit', padding: '13px 0', width: '100%' };

const st = {
  rowCard: { background: '#fff', borderRadius: 18, border: '1.5px solid #E6DED2', padding: '12px 14px', display: 'grid', gap: 8, width: '100%', boxSizing: 'border-box' },
  souvIcon: { width: 68, height: 68, borderRadius: '50%', background: '#FFF0DF', color: '#E8782A', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  souv: { justifySelf: 'center', alignSelf: 'center', width: 'min(270px, 78%)', background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 8, padding: '10px 10px 12px', display: 'grid', gap: 8, boxShadow: '0 8px 20px rgba(31,42,51,.16)', rotate: '-2deg', cursor: 'pointer', fontFamily: 'inherit', color: INK, scrollMarginBottom: 12 },
  souvPic: { display: 'block', width: '100%', aspectRatio: '4 / 3', borderRadius: 4, background: '#F3EDE4 center/cover no-repeat' },
  souvCap: { fontSize: 15, fontWeight: 600, textAlign: 'center' },
  pzBox: { background: '#fff', borderRadius: 24, border: '1.5px solid #E6DED2', padding: '14px 14px 16px', display: 'grid', justifyItems: 'center', gap: 10 },
  pzText: { margin: 0, textAlign: 'center', fontSize: 15, color: INK, lineHeight: 1.5 },
  recapStops: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  recapStop: { display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 3, textAlign: 'center', minWidth: 0 },
  recapPic: { position: 'relative', width: 66, height: 66, borderRadius: '50%', border: '3px solid', boxSizing: 'border-box', padding: 2 },
  recapPicIn: { width: '100%', height: '100%', borderRadius: '50%', background: '#FFF0DF center/cover no-repeat', color: '#9A4A18', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  recapMark: { position: 'absolute', bottom: -4, insetInlineEnd: -4, width: 26, height: 26, borderRadius: '50%', border: '2.5px solid #FBF8F3', boxSizing: 'border-box', color: '#fff', fontSize: 15, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  recapName: { fontSize: 15, lineHeight: 1.2, maxWidth: '100%', overflowWrap: 'anywhere' },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 },
  tile: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 20, padding: '14px 4px 12px', display: 'grid', justifyItems: 'center', gap: 5 },
  tileVal: { fontSize: 20, fontWeight: 900, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 },
  tileLbl: { color: MUTED, fontSize: 13, fontWeight: 600 },
  shareFab: { position: 'fixed', left: 14, top: 'calc(14px + env(safe-area-inset-top, 0px))', zIndex: 900, width: 52, height: 52, padding: 0, borderRadius: '50%', border: '2px solid #fff', background: '#E8782A', color: '#3B1C05', display: 'grid', placeItems: 'center', cursor: 'pointer', boxShadow: '0 4px 14px rgba(31,42,51,.25)' },
  cheerHead: { position: 'relative', textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 4, marginTop: 4 },
  cheerTitle: { margin: '2px 0 0', fontSize: 28, fontWeight: 900, color: '#F08A1C', letterSpacing: '-.5px' },
  recapImg: { position: 'relative', height: 96, borderRadius: 16, background: '#FFF0DF center/cover no-repeat', color: '#9A4A18', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  recapMeta: { fontSize: 13, color: '#E2A21A' },
  bigBtn: { minHeight: 56, border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontWeight: 900, fontSize: 20, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 5px 0 #B4561B', marginBottom: 6 },
  homeBtn: { flex: '1 1 0', minWidth: 0, minHeight: 56, boxSizing: 'border-box', borderRadius: 18, background: '#33ccff', color: '#1F2A33', fontWeight: 900, fontSize: 17, lineHeight: 1.2, textDecoration: 'none', boxShadow: '0 5px 0 #1B9CC8', marginBottom: 6, padding: '4px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' },
  rateBar: { display: 'flex', gap: 6, position: 'sticky', top: 'calc(8px + env(safe-area-inset-top, 0px))', zIndex: 5 },
  rateSeg: { flex: 1, height: 9, borderRadius: 99, transition: 'background .3s' },
  rateRow: { background: '#fff', borderRadius: 20, padding: 16, border: '1.5px solid #E6DED2', display: 'grid', gap: 10 },
  rateQ: { fontSize: 17, textAlign: 'center' },
  worthBtn: { flex: 1, padding: '12px 4px', borderRadius: 16, display: 'grid', justifyItems: 'center', gap: 4, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 15, border: '1.5px solid #E6DED2', background: '#fff', color: INK },
  worthOn: { border: '2px solid #E8782A', background: '#FFF4EA' },
  recapStats: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center', background: '#fff', borderRadius: 20, padding: '12px 6px', border: '1.5px solid #E6DED2' },
  modePage: { position: 'fixed', inset: 0, background: '#E6F6EE', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', overflow: 'hidden' },
  modeHead: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 500, padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px', background: 'linear-gradient(to bottom, rgba(251,248,243,.97) 70%, rgba(251,248,243,0))', display: 'grid', gap: 8, maxWidth: 520, margin: '0 auto' },
  modeBottom: { position: 'absolute', bottom: 'calc(86px + env(safe-area-inset-bottom, 0px))', left: 0, right: 0, zIndex: 500, padding: 0, display: 'grid', gap: 8, maxWidth: 520, margin: '0 auto', pointerEvents: 'none' },
  carousel: { display: 'flex', gap: 10, overflowX: 'auto', scrollSnapType: 'x mandatory', padding: '4px 7%', scrollbarWidth: 'none', pointerEvents: 'auto' },
  sCard: { flex: '0 0 86%', scrollSnapAlign: 'center', background: '#fff', border: '2px solid #E6DED2', borderRadius: 22, padding: 12, display: 'grid', gap: 10, boxSizing: 'border-box', boxShadow: '0 8px 22px rgba(20,33,61,.14)', alignContent: 'start' },
  sCardCur: { borderColor: '#E8782A', background: '#FFF4EA' },
  sCardDone: { borderColor: '#BFE5CB', background: '#E6F6EE' },
  sThumb: { width: 58, height: 58, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#9A4A18', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  sLabel: { margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#6B6157', flexWrap: 'wrap' },
  sName: { fontSize: 17, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  sMeta: { fontSize: 13, color: MUTED, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  cardBtns: { display: 'flex', gap: 8 },
  cardBtn: { flex: 2, minHeight: 44, border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  cardBtnSoft: { flex: 1, minHeight: 44, border: '1.5px solid #E6DED2', borderRadius: 14, background: '#fff', color: INK, fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  cardLink: { background: 'none', border: 0, color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit', padding: '2px 0' },
  statsBox: { margin: '0 12px', background: '#fff', borderRadius: 22, padding: '10px 12px', border: '1.5px solid #E6DED2', boxShadow: '0 8px 22px rgba(20,33,61,.14)', display: 'grid', gap: 10, pointerEvents: 'auto' },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center' },
  statCell: { display: 'grid', gap: 1 },
  statVal: { fontSize: 20, fontWeight: 900, fontVariantNumeric: 'tabular-nums', color: INK },
  statLbl: { fontSize: 13, color: MUTED },
  statsBtns: { display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }, // קטנים ושקטים: הכפתור הראשי הוא אימות הנקודה
  pauseBtn2: { flex: '0 0 auto', minWidth: 104, minHeight: 44, padding: '0 16px', border: '1.5px solid #E6DED2', borderRadius: 999, background: '#fff', color: '#6B6157', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  resumeBtn: { flex: 1, minHeight: 46, border: 0, borderRadius: 16, background: '#2F8F3E', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  finishBtn: { flex: '0 0 auto', minWidth: 104, minHeight: 44, padding: '0 16px', border: '1.5px solid #E6DED2', borderRadius: 999, background: '#fff', color: '#6B6157', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  homeStops: { display: 'grid', gap: 8, marginTop: 10, paddingTop: 10, borderTop: `1px solid ${LINE}` },
  offer: { background: '#FBF8F3', borderRadius: 18, overflow: 'hidden' },
  offerPic: { height: 150, background: '#FFF0DF center/cover no-repeat' },
  homeStop: { display: 'flex', alignItems: 'center', gap: 10, background: '#FBF8F3', borderRadius: 14, padding: 8 },
  homeThumb: { width: 46, height: 46, borderRadius: 12, background: '#FFF0DF center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  photoRow: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  photoThumb: { width: 64, height: 64, borderRadius: 12, background: '#F3EDE4 center/cover no-repeat', position: 'relative' },
  photoX: { position: 'absolute', top: -6, left: -6, width: 22, height: 22, borderRadius: '50%', border: 0, background: '#1F2A33', color: '#fff', fontSize: 13, cursor: 'pointer' },
  photoAdd: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 999, border: '2px dashed #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer' },
  page: { minHeight: '100vh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', maxWidth: 480, margin: '0 auto', padding: '16px 20px 60px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 },
  empty: { textAlign: 'center', color: MUTED, fontSize: 17, margin: '60px 0 20px' },
  top: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  kicker: { margin: 0, fontSize: 13, color: MUTED },
  h1: { margin: '2px 0 0', fontSize: 24, fontWeight: 700, textWrap: 'balance' },
  h2: { margin: 0, fontSize: 17, fontWeight: 700 },
  progressText: { margin: '4px 0 0', fontSize: 15, color: MUTED },
  pauseBtn: { background: '#FFF0DF', border: 0, color: '#9A4A18', borderRadius: 999, padding: '8px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  endBtn: { flex: '0 0 auto', background: '#fff', border: '1px solid #F4C7C3', color: '#B42318', borderRadius: 999, padding: '8px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  progress: { display: 'flex', gap: 4 },
  seg: { flex: 1, height: 10, borderRadius: 99 },
  cards: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 },
  card: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'start', background: '#fff', border: '2px solid transparent', borderRadius: 20, padding: 10, boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit', color: INK },
  cardCur: { borderColor: '#E8782A', background: '#FFF4EA', boxShadow: 'none' },
  cardDone: { background: '#E6F6EE' },
  thumb: { width: 64, height: 64, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#9A4A18', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  cardTop: { display: 'flex', alignItems: 'center', gap: 6 },
  num: { width: 24, height: 24, borderRadius: '50%', color: '#fff', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  here: { background: '#FFF4EA', color: '#B4561B', borderRadius: 999, padding: '2px 8px', fontSize: 13, fontWeight: 700, marginInlineStart: 6 },
  cardName: { fontSize: 17 },
  cardMeta: { fontSize: 13, color: MUTED, display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  chev: { color: '#6B6157', fontSize: 20 },
  hint: { margin: 0, fontSize: 13, color: MUTED, lineHeight: 1.5 },
  gallery: { display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x mandatory', margin: '0 -20px', padding: '0 20px', scrollbarWidth: 'none' },
  galleryImg: { flex: '0 0 86%', height: 220, objectFit: 'cover', borderRadius: 20, scrollSnapAlign: 'center' },
  galleryEmpty: { flex: '1 0 100%', height: 160, borderRadius: 20, background: 'linear-gradient(160deg,#B8E0F7,#4F9BD9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 12, padding: '4px 10px', fontSize: 13, fontWeight: 800 },
  tag: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FFF0DF', color: '#9A4A18', borderRadius: 10, padding: '4px 10px', fontSize: 13, fontWeight: 900 },
  desc: { margin: 0, fontSize: 15, lineHeight: 1.65 },
  box: { background: '#fff', borderRadius: 18, padding: 14, border: '1.5px solid #E6DED2', boxShadow: 'none', display: 'grid', gap: 8 },
  line: { margin: 0, fontSize: 15, lineHeight: 1.55 },
  small: { fontSize: 13, color: MUTED, margin: 0 },
  navRow: { display: 'flex', gap: 10 },
  navBtn: { flex: 1, textAlign: 'center', background: '#E8782A', color: '#3B1C05', borderRadius: 16, padding: '11px 0', fontWeight: 700, textDecoration: 'none', fontSize: 15, boxShadow: 'none' },
  waze: { flex: '0 0 30%', background: '#33ccff', color: '#1F2A33', boxShadow: 'none' },
  success: { margin: 0, background: '#E6F6EE', color: '#1F7A4D', borderRadius: 14, padding: '10px 12px', fontWeight: 700, textAlign: 'center' },
  footer: { position: 'fixed', bottom: 0, left: 0, right: 0, padding: '12px 20px calc(12px + env(safe-area-inset-bottom, 0px))', background: 'linear-gradient(to top, #FFFFFF 80%, rgba(255,255,255,0))', zIndex: 1000 },
  footInner: { maxWidth: 440, margin: '0 auto', display: 'grid', gap: 8 },
  eta: { margin: 0, textAlign: 'center', fontSize: 15, fontWeight: 600, color: '#1F2A33', fontVariantNumeric: 'tabular-nums' },
  warn: { margin: 0, background: '#FFF4EA', color: '#7A4B00', borderRadius: 14, padding: '10px 12px', fontSize: 15, lineHeight: 1.5 },
  warnBox: { background: '#FFF4EA', color: '#7A4B00', borderRadius: 14, padding: '10px 12px', fontSize: 15, lineHeight: 1.5, display: 'grid', gap: 8 },
  manual: { ...pill, padding: '9px 0', fontSize: 15, background: '#fff', color: '#7A4B00', border: '2px solid #F6C48B' },
  primary: { ...pill, minHeight: 54, background: '#E8782A', color: '#3B1C05', boxShadow: 'none' },
  secondary: { ...pill, background: '#fff', color: INK, border: '1.5px solid #E6DED2', boxShadow: 'none' },
  danger: { ...pill, background: '#B42318', color: '#fff' },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(20,33,61,.45)', zIndex: 2000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 480, background: '#fff', borderRadius: '24px 24px 0 0', padding: '20px 20px calc(20px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box', display: 'grid', gap: 12, maxHeight: '92vh', overflowY: 'auto', direction: 'rtl', fontFamily: '"Rubik", system-ui, sans-serif', color: INK },
  modalTitle: { margin: 0, fontSize: 20, fontWeight: 700 },
  modalText: { margin: 0, fontSize: 15, lineHeight: 1.55, color: '#1F2A33' },
  modalActions: { display: 'grid', gap: 8 },
  arrived: { margin: 0, textAlign: 'center', background: '#E6F6EE', color: '#1F7A4D', borderRadius: 14, padding: '8px 12px', fontWeight: 700 },
  radio: { display: 'flex', alignItems: 'center', gap: 10, border: `1px solid ${LINE}`, borderRadius: 14, padding: '12px 14px', fontSize: 15, cursor: 'pointer' },
  radioOn: { borderColor: '#E8782A', background: '#FFF0DF' },
  ta: { font: 'inherit', fontSize: 15, padding: 12, borderRadius: 12, border: '1px solid #E6DED2', resize: 'vertical', width: '100%', boxSizing: 'border-box' },
  doneHead: { display: 'grid', justifyItems: 'center', gap: 4, marginTop: 10, textAlign: 'center' },
  reward: { display: 'flex', alignItems: 'center', gap: 8, background: '#FFF4EA', border: '2px solid #F6D58B', borderRadius: 999, padding: '8px 16px', marginTop: 6, fontSize: 17, color: '#7A4B00' },
  coin: { width: 28, height: 28, objectFit: 'contain' },
  listPage: { minHeight: '100vh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', maxWidth: 480, margin: '0 auto', paddingBottom: 310, boxSizing: 'border-box' },
  hero: { borderRadius: '0 0 28px 28px', overflow: 'hidden' },
  listSheet: { position: 'relative', marginTop: -26, background: '#fff', borderRadius: '28px 28px 0 0', padding: '20px 20px 10px', display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 -8px 24px rgba(0,80,130,.08)', zIndex: 2 },
  walkBtn: { width: '100%', minHeight: 46, border: '2px solid #FFC58F', background: '#fff', color: '#9A4A18', borderRadius: 16, boxShadow: 'none', fontWeight: 900, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  tourTitle: { margin: '6px 0 0', fontSize: 24, fontWeight: 900, color: INK },
  timeline: { listStyle: 'none', margin: 0, padding: 0 },
  tItem: { display: 'flex', gap: 12 },
  rail: { width: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', flex: '0 0 auto', paddingTop: 2 },
  dot: { width: 18, height: 18, borderRadius: '50%', border: '4px solid', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 13, fontWeight: 800, boxShadow: '0 0 0 4px #FFF4EA' },
  railLine: { flex: 1, width: 2, background: '#EEE3D6', marginTop: 4 },
  tLabel: { margin: '0 0 8px', fontSize: 13, color: '#6B6157', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  doneTag: { background: '#E6F6EE', color: '#1F7A4D', borderRadius: 999, padding: '2px 8px', fontSize: 13, fontWeight: 700 },
  skipTag: { background: '#F3EDE4', color: '#6B6157', borderRadius: 999, padding: '2px 8px', fontSize: 13, fontWeight: 700 },
  tCard: { width: '100%', display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'start', flexWrap: 'wrap', background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 20, padding: 8, cursor: 'pointer', fontFamily: 'inherit', color: INK },
  detailBtn: { flexBasis: '100%', minHeight: 44, padding: '10px 14px', fontSize: 15, borderRadius: 14, marginBottom: 4 },
  tCardCur: { borderColor: '#E8782A', background: '#FFF4EA', boxShadow: 'none' },
  tThumb: { width: 78, height: 78, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#9A4A18', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 14px rgba(20,33,61,.15)' },
  tName: { fontSize: 17 },
  tDesc: { fontSize: 13, color: '#6B6157', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  tMetrics: { display: 'flex', gap: 14, fontSize: 13, color: '#6B6157', alignItems: 'center', flexWrap: 'wrap', marginTop: 2 },
  metric: { color: '#E8782A', fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  tType: { display: 'inline-flex', alignItems: 'center', gap: 3 },
  actionRow: { display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 },
  skipBtn: { ...pill, minHeight: 54, background: '#fff', color: INK, border: '1.5px solid #E6DED2', boxShadow: 'none' },
  adminBtn: { ...pill, padding: '9px 0', fontSize: 15, background: '#1F2A33', color: '#fff' },
  curRow: { display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 14, padding: '8px 10px', cursor: 'pointer', fontFamily: 'inherit', color: INK, fontSize: 15 },
  curDist: { color: MUTED, fontWeight: 400, fontSize: 13 },
  curMore: { color: '#B4561B', fontWeight: 600, fontSize: 13 },
  sumItem: { display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 14, padding: '10px 12px', fontSize: 15 },
};
