'use client';

import OneAdventure from '../../components/OneAdventure';
import { playStart } from '../../lib/sounds';
import PlaceSheet from '../../components/PlaceSheet';
import { thumb } from '../../lib/img';
import FlyingLoader from '../../components/FlyingLoader';
import Icon from '../../components/Icon';
import NoFreshModal from '../../components/NoFreshModal';
import Face from '../../components/Face';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '../../lib/slideRouter';
import AdventureRouteMap from '../../components/AdventureRouteMap';
import TypeIcon from '../../components/TypeIcon';
import GalleryModal from '../../components/GalleryModal';
import { isFavorite, moveFavorite, toggleFavorite } from '../../lib/favorites';
import { holdAdventure } from '../../lib/guest';
import { isKept, saveAdventure } from '../../lib/savedAdventures';

import Timeline from '../../components/Timeline';
import AdventureTeaser from '../../components/AdventureTeaser';
import FitNotice from '../../components/FitNotice';
import { suggestionHref } from '../../components/Suggestion';
import MessageBox, { MSG_TEXT } from '../../components/MessageBox';
import { activeTrip } from '../../lib/history';
import { resolveOrigin } from '../../lib/origin';
import { formatMinutes, hasCoords } from '../../lib/travel';
import { inRegion } from '../../lib/regions';
import { adventurePoints, loadProfile, stopPoints } from '../../lib/profile';
import Reviews from '../../components/Reviews';
import { useSite } from '../../components/Site';
import Birds from '../../components/Birds';
import HoldButton from '../../components/HoldButton';
import InviteBox from '../../components/InviteBox';
import { groupGet, groupPost, hasOthers, inviteFor, rememberGroup } from '../../lib/invitesClient';
import { avatarFace } from '../../lib/avatars';
import { formatTripDate } from '../../lib/invitesClient';
import { israelToday } from '../../lib/traffic';
import { loadVisited } from '../../lib/visited';
import { recordSurprise, surpriseParams } from '../../lib/surpriseHistory';
import { bestInsertAt } from '../../lib/waystops';
import StopPitch, { detourText } from '../../components/StopPitch';
import SwipeRow from '../../components/SwipeRow';
import WeatherBox from '../../components/WeatherBox';
import NightNote from '../../components/NightNote';
import MixNote from '../../components/MixNote';
import { loadCurrent, saveCurrent } from '../../lib/currentAdventure';
import { navBack, resetNavTo } from '../../lib/nav';

export default function AdventurePage() {
  return (
    <Suspense>
      <OneAdventure>
        <AdventurePreview />
      </OneAdventure>
    </Suspense>
  );
}

function AdventurePreview() {
  const [starting, setStarting] = useState(false);
  const [ratings, setRatings] = useState(null);
  const [fav, setFav] = useState(false);
  const [moreText, setMoreText] = useState(false);
  const [gallery, setGallery] = useState(null); // מספר התמונה שפתוחה בגלריה
  const [openPlace, setOpenPlace] = useState(null); // תחנה שפתוחים עליה הפרטים
  const inviteRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [userPos, setUserPos] = useState(null);
  const [locStatus, setLocStatus] = useState('pending');
  const [adventure, setAdventure] = useState(null);
  const [removed, setRemoved] = useState([]); // תחנות שהסרתי (אפשר להחזיר)
  const [error, setError] = useState('');
  const [noFresh, setNoFresh] = useState(null); // אין מקומות חדשים – שואלים מה לעשות
  const [originVersion, setOriginVersion] = useState(0); // משתנה כשבוחרים נקודת יציאה אחרת
  const [swapping, setSwapping] = useState(null); // מספר התחנה שמחליפים עכשיו
  const [toast, setToast] = useState('');
  const originRef = useRef(null);
  const triedRef = useRef([]); // מקומות שכבר הוחלפו, כדי לא לקבל אותם שוב
  const { t } = useSite();
  const router = useRouter();
  const params = useSearchParams();
  // הרפתקה קבוצתית (?invite=): מי שהצטרף לא יכול לערוך או להזמין – רק מי שיצר אותה
  const [group, setGroup] = useState(null);
  useEffect(() => {
    const inv = params.get('invite');
    if (!inv) return;
    let alive = true;
    const load = () => groupGet(inv).then((d) => alive && d && setGroup({ ...d, id: inv }));
    load();
    // משתתף מחכה שמי שיצר את ההרפתקה יתחיל – בודקים כל 15 שניות
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [params]);
  // עם הזמנה – נעול לעריכה עד שיודעים בוודאות שאני מי שיצר את ההרפתקה
  const guest = !!params.get('invite') && !group?.isOwner;
  // רק מי שיצר את ההרפתקה מתחיל אותה. משתתפים יוצאים לדרך אחרי שהוא התחיל
  const waitOwner = guest && !group?.started;
  const query = params.toString();

  // קודם מבררים מאיפה יוצאים (המיקום שלי או עיר), ואז שולחים את הבחירות ומקבלים הרפתקה מתאימה
  useEffect(() => {
    let alive = true;
    setError('');
    triedRef.current = [];
    // טעינה מחדש של אותו עמוד – אותה הרפתקה בדיוק, עם השינויים שעשיתי (לא בונים חדשה)
    const saved = originVersion === 0 ? loadCurrent(query) : null;
    if (saved) {
      originRef.current = saved.origin || null;
      setAdventure(saved.adventure);
      setRemoved(saved.removed || []);
      return () => {
        alive = false;
      };
    }
    setAdventure(null);
    setNoFresh(null);
    setRemoved([]);
    resolveOrigin().then((origin) => {
      if (!alive) return;
      originRef.current = origin;
      const q = new URLSearchParams(query);
      if (q.get('newOnly') === '1') {
        const seen = Object.keys(loadVisited());
        if (seen.length) q.set('exclude', seen.join(','));
      }
      // "הפתע אותי": שולחים מה יצא לאחרונה, כדי לקבל משהו אחר
      if (q.get('mode') === 'surprise' && !q.get('id')) {
        for (const [k, v] of Object.entries(surpriseParams())) if (v) q.set(k, v);
      }
      if (origin) {
        q.set('olat', origin.lat.toFixed(5));
        q.set('olng', origin.lng.toFixed(5));
        q.set('olabel', origin.label);
      }
      // אזור שלם (כל המרכז וכו'): שולחים באיזה תת-אזור הייתה ההרפתקה הקודמת – כדי לקבל גיוון
      try {
        const prev = localStorage.getItem('thv-last-region');
        if (prev) q.set('prevRegion', prev);
      } catch {}
      return fetch(`/api/find-adventure?${q.toString()}`)
        .then((res) => res.json())
        .then((data) => {
          if (!alive) return;
          if (data.error) return setError(data.error);
          if (data.noFresh) return setNoFresh({ region: data.region, unvisited: data.unvisited || 0, suggestion: data.suggestion });
          if (data.surprise) recordSurprise(data.surprise);
          try {
            if (data.region) localStorage.setItem('thv-last-region', data.region);
          } catch {}
          setAdventure(data);
        });
    }).catch(() => alive && setError('לא הצלחנו לטעון את ההרפתקה. בדקו את החיבור ונסו שוב.'));
    return () => {
      alive = false;
    };
  }, [query, originVersion]);

  // שומרים את ההרפתקה הנוכחית (כולל שינויים), כדי שטעינה מחדש לא תחליף אותה
  useEffect(() => {
    if (adventure) saveCurrent(query, { adventure, removed, origin: originRef.current });
  }, [adventure, removed, query]);

  // המיקום של המשתמש (הדפדפן מבקש הרשאה בפעם הראשונה)
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocStatus('unsupported');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setLocStatus('ok');
      },
      () => setLocStatus('denied'),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  useEffect(() => setSelected(null), [query]);

  // דירוג ממוצע ציבורי
  useEffect(() => {
    fetch('/api/ratings').then((r) => r.json()).then(setRatings).catch(() => setRatings({ places: {}, adventures: {} }));
  }, []);

  // "יוצאים להרפתקה": פותחים הרפתקה בשרת (adventure_runs) ושומרים אותה במכשיר
  // באמצע הרפתקה אי אפשר לצאת לאחרת: היא הייתה דורסת את ההתקדמות
  const [busy, setBusy] = useState(null); // ההרפתקה שבאמצע
  const [busyOpen, setBusyOpen] = useState(false);
  useEffect(() => setBusy(activeTrip()), []);
  // הרפתקה שבנו ממקומות שכבר היו בהם (?built=1): מקום שכבר היו בו לא שווה מטבעות. מקום חדש שנוסף – כן
  const built = params.get('built') === '1';
  const withCoins = (stops) => (built ? stops.map((s) => (loadVisited()[s.id] ? { ...s, noCoins: true } : s)) : stops);
  // בלי חשבון אפשר לראות הכול. לצאת, לשמור, לסמן בלב ולהזמין – אחרי הרשמה, וחוזרים לאותה הרפתקה בדיוק
  const [noAccount, setNoAccount] = useState(false);
  useEffect(() => setNoAccount(!loadProfile()), []);
  const signUp = () => router.push(holdAdventure(query, { adventure, removed, origin: originRef.current }));
  const handleStart = async () => {
    if (!loadProfile()) return signUp();
    const mid = activeTrip();
    if (mid) {
      setBusy(mid);
      setBusyOpen(true);
      return;
    }
    setStarting(true);
    const profile = loadProfile();
    let runId = null;
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adventure_title: adventure.title,
          adventure_ref: adventure.curatedId || null,
          stop_ids: adventure.stops.map((s) => s.id),
          user_name: profile?.name || null,
          user_email: profile?.email || null,
        }),
      });
      runId = (await res.json()).id || null;
    } catch {}
    // הרפתקה קבוצתית: שומרים את ההזמנה בהרפתקה. מי שיצר אותה – יוצא לדרך, ומעכשיו אי אפשר להצטרף
    let invite = params.get('invite') || inviteFor(adventure);
    if (invite && !guest) {
      // שלחו הזמנה ואף אחד לא הצטרף (או שזו הזמנה של טיול קודם שכבר הסתיים) – יוצאים להרפתקה רגילה
      const g = await Promise.race([groupGet(invite), new Promise((r) => setTimeout(r, 5000, null))]);
      if (!g?.ended) await groupPost(invite, { action: 'start' });
      if (g && (g.ended || !hasOthers(g))) invite = null;
    }
    if (invite) rememberGroup(invite, adventure.title);
    try {
      localStorage.setItem('thv-trip', JSON.stringify({ adventure: { ...adventure, stops: withCoins(adventure.stops) }, runId, current: 0, verified: {}, startedAt: Date.now(), invite: invite || null }));
    } catch {}
    router.push('/adventure/go');
  };

  // חזרה אחורה (או למסך הבית, אם נכנסו ישר לעמוד)
  const [confirmExit, setConfirmExit] = useState(false);
  const [beforeSwap, setBeforeSwap] = useState(null); // ההרפתקה לפני ההחלפה – כדי להחזיר
  const [visited, setVisited] = useState({}); // מקומות שכבר ביקרתי – מסומנים בקטן
  useEffect(() => setVisited(loadVisited()), []);
  const savedKeyRef = useRef(null);
  const savedItemRef = useRef(null);
  const [kept, setKept] = useState(false); // לחצו על "שמירה להמשך"
  // הרפתקה שבחרו ("קנו") – נשמרת ב"ההרפתקאות שלי" (בפרופיל), כדי שאפשר יהיה לחזור אליה
  const ownAdventure = !!adventure?.purchased && !adventure?.curatedId && !params.get('curated');
  const stopIdsKey = adventure?.stops?.map((s) => s.id).join(',') || '';
  useEffect(() => {
    if (!ownAdventure || !stopIdsKey || !loadProfile()) return;
    const key = `stops:${stopIdsKey}`;
    const q = new URLSearchParams({ pick: stopIdsKey, title: adventure.title || 'ההרפתקה שלי' });
    for (const k of ['region', 'style', 'duration']) if (adventure[k]) q.set(k, adventure[k]);
    for (const k of ['built', 'elat', 'elng', 'elabel']) if (params.get(k)) q.set(k, params.get(k)); // גם נקודת הסיום נשמרת
    if (adventure.mixed) q.set('mixed', '1');
    const item = { key, title: adventure.title, href: `/adventure?${q.toString()}`, region: adventure.region, stops: adventure.stops.length };
    if (savedKeyRef.current) moveFavorite(savedKeyRef.current, item);
    saveAdventure(item, savedKeyRef.current);
    savedItemRef.current = item;
    setFav(isFavorite(key));
    setKept(isKept(key));
    savedKeyRef.current = key;
  }, [ownAdventure, stopIdsKey, adventure?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  // "חזרה" מהרפתקה – קודם שואלים אם לצאת. (הרפתקה מומלצת תמיד אפשר לפתוח שוב, אז שם פשוט חוזרים)
  const fixed = !!adventure?.curatedId || !!params.get('curated');
  const goBack = () => (adventure && !fixed ? setConfirmExit(true) : navBack(router));

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  // פרמטרים משותפים לבקשות: מאיפה יוצאים, מתי, ומקומות שלא להציע
  const commonParams = (q) => {
    if (params.get('types')) q.set('types', params.get('types'));
    const o = originRef.current;
    if (o) {
      q.set('olat', o.lat.toFixed(5));
      q.set('olng', o.lng.toFixed(5));
      q.set('olabel', o.label);
    }
    if (params.get('depart')) q.set('depart', params.get('depart'));
    if (params.get('date')) q.set('date', params.get('date'));
    if (adventure?.mixed) q.set('mixed', '1'); // שילוב של אזורים סמוכים
    if (adventure?.night) q.set('night', '1'); // הרפתקה שנכנסת לחושך: גם אחרי שינוי בתחנות
    for (const k of ['elat', 'elng', 'elabel']) if (params.get(k)) q.set(k, params.get(k)); // נקודת סיום אחרת
    if (params.get('newOnly') === '1') {
      const seen = Object.keys(loadVisited());
      if (seen.length) q.set('exclude', seen.join(','));
    }
    return q;
  };

  // טוען מחדש את ההרפתקה עם רשימת תחנות חדשה (אחרי הוספת עצירה בדרך או החלפה)
  const loadStops = async (ids, msg, removedNext = removed) => {
    const q = commonParams(new URLSearchParams({ stops: ids.join(','), title: adventure.title }));
    if (adventure.region) q.set('region', adventure.region);
    if (removedNext?.length) q.set('removed', removedNext.map((x) => x.id).join(','));
    q.set('noWay', '1'); // ההצעות לעצירה בדרך נשארות אותן הצעות – לא מתווספות חדשות
    try {
      const res = await fetch(`/api/find-adventure?${q.toString()}`);
      const data = await res.json();
      if (!res.ok || data.error) return notify(data.error || 'משהו השתבש');
      // תחנות שהיו "בדרך" נשארות מסומנות כך
      const wayIds = new Set([...(adventure.wayStops || []).map((w) => w.id), ...adventure.stops.filter((x) => x.onTheWay).map((x) => x.id)]);
      const stops = data.stops.map((x) => ({ ...x, onTheWay: x.onTheWay || wayIds.has(x.id) }));
      setAdventure({ ...data, purchased: true, swapped: adventure.swapped, stops, wayStops: adventure.wayStops || [], fit: null, curatedId: null, title: adventure.title, duration: adventure.duration || data.duration, style: adventure.style, region: adventure.region || data.region, canAddMore: adventure.canAddMore, addedOne: adventure.addedOne, styleFallback: adventure.styleFallback, accepted: true });
      setRemoved(removedNext);
      setSelected(null);
      setFav(false);
      if (msg) notify(msg);
    } catch {
      notify('לא הצלחנו לעדכן. בדקו את החיבור ונסו שוב.');
    }
  };

  // "אפשר להוסיף תחנה נוספת": מוסיפים מקום קרוב שמתאים להרפתקה
  const addOneStop = async () => {
    setSwapping('add');
    const q = commonParams(new URLSearchParams({ addOne: '1', stops: adventure.stops.map((x) => x.id).join(','), title: adventure.title }));
    if (adventure.region) q.set('region', adventure.region);
    if (adventure.style) q.set('style', adventure.style);
    if (adventure.duration) q.set('duration', adventure.duration);
    if (removed.length) q.set('tried', removed.map((x) => x.id).join(','));
    try {
      const res = await fetch(`/api/find-adventure?${q.toString()}`);
      const data = await res.json();
      if (!res.ok || data.error) notify(data.error || 'לא מצאנו עוד תחנה');
      else {
        const added = data.stops.find((x) => !adventure.stops.some((y) => y.id === x.id));
        setAdventure({ ...data, purchased: true, swapped: adventure.swapped, fit: null, curatedId: null, title: adventure.title, duration: adventure.duration || data.duration, style: adventure.style, region: adventure.region || data.region, canAddMore: false, addedOne: true, styleFallback: adventure.styleFallback, accepted: true }); // מוסיפים תחנה רק פעם אחת
        setFav(false);
        notify(added ? `נוספה תחנה: ${added.name}` : 'נוספה תחנה');
      }
    } catch {
      notify('לא הצלחנו להוסיף. בדקו את החיבור ונסו שוב.');
    }
    setSwapping(null);
  };

  // הוספת עצירה בדרך: במקום הנכון במסלול (לפני התחנה שהיא בדרך אליה)
  const addWayStop = async (w) => {
    setSwapping('way');
    const ids = adventure.stops.map((x) => x.id);
    // איפה להכניס לפי התחנות הנוכחיות (אחרי שינויים) – במקום שבו העיקוף הכי קטן
    // עצירת התרעננות בנסיעה ארוכה – במקום של אותה נסיעה (למשל בדרך לתחנה הראשונה או בדרך הביתה)
    const at = !w.breakStop && originRef.current ? bestInsertAt(w, originRef.current, adventure.stops) : Math.max(0, Math.min(ids.length, w.insertAt ?? 0));
    ids.splice(at, 0, w.id);
    await loadStops(ids, `נוספה עצירה בדרך: ${w.name}`);
    setSwapping(null);
  };

  // הסרת תחנה (בהחלקה הצידה): נשמרת בתחתית העמוד, ואפשר להחזיר אותה
  const removeStop = async (i) => {
    if (adventure.stops.length <= 1) return notify('צריך לפחות תחנה אחת בהרפתקה');
    const out = adventure.stops[i];
    setSwapping(i);
    const ids = adventure.stops.filter((_, j) => j !== i).map((x) => x.id);
    await loadStops(ids, `${out.name} הוסרה. אפשר להחזיר אותה למטה`, [out, ...removed.filter((x) => x.id !== out.id)]);
    setSwapping(null);
  };

  // החזרת תחנה שהסרתי: במקום שבו העיקוף הכי קטן
  const restoreStop = async (stop) => {
    setSwapping('way');
    const ids = adventure.stops.map((x) => x.id);
    ids.splice(bestInsertAt(stop, originRef.current, adventure.stops), 0, stop.id);
    await loadStops(ids, `${stop.name} חזרה להרפתקה`, removed.filter((x) => x.id !== stop.id));
    setSwapping(null);
  };

  // החלפת תחנה לפני היציאה: מקבלים מקום אחר באזור שמתאים להרפתקה
  // שינוי סדר התחנות בגרירה (לחיצה ארוכה ואז גרירה): from – התחנה שנגררת, dy – כמה גררו, h – גובה שורה
  const [editing, setEditing] = useState(false); // קודם צופים; "עריכה" פותחת החלפה, הסרה, סדר ועצירות בדרך
  const editRef = useRef(null);
  const [drag, setDrag] = useState(null);
  const ROW_GAP = 8;
  const dragTarget = (d) => (d ? Math.max(0, Math.min(adventure.stops.length - 1, d.from + Math.round(d.dy / (d.h + ROW_GAP)))) : null);
  const rowShift = (j) => {
    if (!drag || j === drag.from) return 0;
    const t = dragTarget(drag);
    const step = drag.h + ROW_GAP;
    if (drag.from < t && j > drag.from && j <= t) return -step;
    if (drag.from > t && j < drag.from && j >= t) return step;
    return 0;
  };
  const endDrag = async () => {
    const d = drag;
    setDrag(null);
    if (!d) return;
    const t = dragTarget(d);
    if (t === d.from) return;
    await moveStop(d.from, t);
  };
  const moveStop = async (from, t) => {
    const ids = adventure.stops.map((x) => x.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(t, 0, moved);
    setSwapping(t);
    await loadStops(ids, 'סדר התחנות עודכן');
    setSwapping(null);
  };

  // הבקשה להחלפה: i – מספר התחנה, או 'all' – רק לבדוק אילו תחנות אפשר להחליף
  const swapQuery = (i, tried) => {
    const q = new URLSearchParams({
      replace: String(i),
      stops: adventure.stops.map((s) => s.id).join(','),
      title: adventure.title,
      duration: adventure.duration || '',
      style: adventure.style || '',
      level: params.get('level') || '',
      region: adventure.region || '',
    });
    // לא מחליפים לאחד המקומות שכבר מוצעים כ"עצירה בדרך"
    q.set('tried', [...tried, ...(adventure.wayStops || []).map((w) => w.id)].join(','));
    q.set('noWay', '1');
    return commonParams(q);
  };
  // כפתור "החלף" מופיע רק בתחנה שיש לה באמת תחליף מתאים
  const [swappable, setSwappable] = useState({ key: '', ids: [] });
  const canAskSwap = !!adventure?.stops?.length && !fixed && !guest && !adventure.swapped;
  useEffect(() => {
    if (!canAskSwap) return undefined;
    let live = true;
    fetch(`/api/find-adventure?${swapQuery('all', triedRef.current)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setSwappable({ key: stopIdsKey, ids: d?.swappable || [] }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [canAskSwap, stopIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const swapStop = async (i, onlyRegion = false) => {
    setSwapping(i);
    triedRef.current = [...new Set([...triedRef.current, adventure.stops[i].id])];
    const q = swapQuery(i, triedRef.current);
    if (onlyRegion) q.set('onlyRegion', '1');
    try {
      const res = await fetch(`/api/find-adventure?${q.toString()}`);
      const data = await res.json();
      if (!res.ok || data.error) notify('אין אפשרות להחליף את התחנה הזו – לא מצאנו תחנה אחרת מתאימה');
      else {
        data.stops = data.stops.map((x) => ({ ...x, onTheWay: x.onTheWay || adventure.stops.some((y) => y.id === x.id && y.onTheWay) }));
        const old = adventure.stops[i].name;
        const added = data.stops.find((s) => !adventure.stops.some((x) => x.id === s.id));
        // אפשר להחליף רק פעם אחת בהרפתקה – אבל אפשר להחזיר את התחנה הקודמת
        setBeforeSwap({ adventure, oldName: old, newName: added?.name || '' });
        setAdventure({ ...data, purchased: true, swapped: true, wayStops: adventure.wayStops || [], fit: null, curatedId: null, duration: adventure.duration || data.duration, style: adventure.style, region: adventure.region || data.region, canAddMore: adventure.canAddMore, addedOne: adventure.addedOne, styleFallback: adventure.styleFallback, accepted: true });
        setSelected(null);
        setFav(false);
        notify(added ? `${old} הוחלף ב${added.name}` : 'התחנה הוחלפה');
      }
    } catch {
      notify('לא הצלחנו להחליף. בדקו את החיבור ונסו שוב.');
    }
    setSwapping(null);
  };

  // חזרה למסך "הרפתקאה חדשה" עם אותן בחירות, כדי לשנות אותן
  const chooseOther = () => {
    // הרפתקה סביב מקום שבחרו: נשארים עם המקום, ומחליפים את שאר התחנות
    if (params.get('id') && params.get('untimed') === '1') {
      const q = new URLSearchParams(query);
      const old = (q.get('tried') || '').split(',').filter(Boolean);
      const now = (adventure?.stops || []).map((s) => s.id).filter((x) => x !== q.get('id'));
      q.set('tried', [...new Set([...old, ...now])].slice(-40).join(','));
      q.set('n', String(Date.now())); // תמיד חיפוש חדש, גם כשכל המקומות בסביבה כבר הוצעו
      router.replace(`/adventure?${q}`);
      return;
    }
    const q = new URLSearchParams({ mode: 'custom' });
    if (params.get('newOnly') !== '1') q.set('newOnly', '0');
    for (const k of ['region', 'duration', 'style', 'depart', 'types']) {
      const v = params.get(k) || (k === 'region' ? adventure?.region : k === 'duration' ? adventure?.duration : k === 'style' ? adventure?.style : '');
      if (v) q.set(k, v);
    }
    router.push(`/new?${q.toString()}`);
  };
  const pickSuggestion = (sug) => {
    resetNavTo('/'); // "חזרה" מההמלצה – למסך הבית
    // עוברים בדיוק להרפתקה שהוצעה (אותן תחנות)
    if (sug.stopIds?.length) {
      router.push(suggestionHref(sug, params));
      return;
    }
    const q = new URLSearchParams({ mode: 'custom', region: sug.region, duration: sug.duration, style: sug.style || '' });
    if (sug.placeId) q.set('id', sug.placeId);
    if (params.get('depart')) q.set('depart', params.get('depart'));
    if (params.get('date')) q.set('date', params.get('date'));
    if (params.get('newOnly') === '1') q.set('newOnly', '1');
    router.push(`/adventure?${q.toString()}`);
  };
  // בחרו להמשיך עם ההרפתקה שהוצעה בהודעה. נשמר איתה, כדי שלא נשאל שוב בטעינה מחדש
  const accept = () => {
    setAdventure({ ...adventure, fit: null, accepted: true });
    window.scrollTo(0, 0);
  };
  const fitModal =
    adventure && adventure.fit && !adventure.fit.fits ? (
      <FitNotice
        adventure={adventure}
        onPick={pickSuggestion}
        onChooseOther={chooseOther}
        onOriginChange={() => setOriginVersion((v) => v + 1)}
        onClose={accept}
      />
    ) : adventure?.styleFallback && !adventure.accepted ? (
      // לא נמצאה הרפתקה בסגנון שבחרו – מציעים רמה אחת פחות, ושואלים אם רוצים אותה
      <MessageBox
        full
        icon="boot"
        title={`לא מצאנו הרפתקה בסגנון "${adventure.styleFallback.from}"`}
        label="הרפתקה ברמה אחת פחות"
        actions={[
          { label: 'כן, אני רוצה', onClick: accept },
          { label: 'לבחור משהו אחר', onClick: chooseOther, soft: true },
        ]}
      >
        <p style={MSG_TEXT}>
          {adventure.styleFallback.why || 'אין הרפתקה בסגנון הזה שמתאימה לזמן ולאזור שבחרתם.'} מצאנו הרפתקה ברמה אחת פחות – &quot;{adventure.styleFallback.to}&quot;. רוצים לצאת אליה?
        </p>
      </MessageBox>
    ) : null;

  if (noFresh) return <NoFreshModal region={noFresh.region} unvisited={noFresh.unvisited} suggestion={noFresh.suggestion} query={query} />;
  if (error || !adventure) {
    return (
      <main dir="rtl" className="l-page" style={st.page}>
        <button type="button" style={st.back} onClick={() => router.push('/')}>→ חזרה</button>
        {error ? <p style={st.status}>{error}</p> : <FlyingLoader text="מאתרים את המיקום שלך ומחפשים הרפתקה..." />}
      </main>
    );
  }

  // יש הודעה: מציגים רק אותה. ההרפתקה מופיעה רק אחרי שבוחרים להמשיך איתה
  if (fitModal) return fitModal;

  if (!adventure.stops.length) {
    return (
      <main dir="rtl" className="l-page" style={st.page}>
        <button type="button" style={st.back} onClick={() => router.push('/')}>→ חזרה</button>
        <p style={st.status}>עוד אין מקומות שמתאימים לבחירה הזו {inRegion(adventure.region)}. נסו סגנון אחר או אזור אחר.</p>
        <button type="button" style={st.start} onClick={chooseOther}>בחירה אחרת</button>
      </main>
    );
  }

  const exitModal = confirmExit ? (
    <div role="dialog" aria-modal="true" aria-label="לצאת מההרפתקה?" style={st.exitBack} onClick={() => setConfirmExit(false)}>
      <div style={st.exitBox} onClick={(e) => e.stopPropagation()}>
        <div style={{ color: '#E8782A', display: 'flex', justifyContent: 'center' }} aria-hidden="true"><Icon name="route" size={40} stroke={1.8} /></div>
        <h2 style={{ margin: 0, fontSize: 22 }}>בטוח שרוצים לצאת מההרפתקה?</h2>
        <p style={{ margin: 0, color: '#5B6475', lineHeight: 1.5 }}>{noAccount ? 'עוד לא נרשמתם, אז ההרפתקה הזאת לא תישמר.' : ownAdventure ? 'אל דאגה – ההרפתקה שמורה ב"ההרפתקאות שלי" בפרופיל, ואפשר לחזור אליה מתי שרוצים.' : 'עוד לא פתחתם את ההרפתקה הזאת, אז היא לא תישמר.'}</p>
        <button type="button" style={st.exitYes} onClick={() => navBack(router)}>כן, לצאת</button>
        <button type="button" style={st.exitNo} onClick={() => setConfirmExit(false)}>להישאר בהרפתקה</button>
      </div>
    </div>
  ) : null;

  // קודם "הצצה": מפה עם עיגול וסימן שאלה ופרטים כלליים. רק אחרי "לקבל את ההרפתקה" – ההרפתקה המלאה (ונשמר שקיבלו אותה)
  // (הרפתקה מומלצת שהמנהל בנה – נפתחת ישר, בלי הצצה)
  if (!adventure.purchased && !adventure.curatedId && !params.get('curated')) {
    return (
      <>
        <AdventureTeaser
          adventure={adventure}
          include={params.get('untimed') === '1' ? adventure.stops.find((s) => s.id === params.get('id'))?.name : ''}
          date={params.get('date')}
          depart={params.get('depart')}
          onUnlock={() => {
            setAdventure({ ...adventure, purchased: true });
            window.scrollTo(0, 0);
          }}
          onBack={goBack}
          onOther={chooseOther}
        />
        {exitModal}
      </>
    );
  }

  const total = adventure.plan?.origin ? adventure.plan.totalMinutes : adventure.totalMinutes;
  // מזהה ההרפתקה: הרפתקה שבנית – לפי המזהה שלה, אחרת לפי התחנות
  const advKey = adventure.curatedId || `stops:${adventure.stops.map((s) => s.id).join(',')}`;
  const rating = ratings?.adventures?.[adventure.curatedId || adventure.title];
  // כל התמונות, מעורבבות: אחת מכל תחנה, ואז שוב סיבוב – ולא כל התמונות של תחנה אחת ברצף
  const pics = [];
  const byStop = adventure.stops.map((s) => [s.image, ...(s.gallery || [])].filter(Boolean).map((src) => ({ src, name: s.name })));
  for (let n = 0; byStop.some((list) => list[n]); n += 1) {
    byStop.forEach((list) => list[n] && !pics.some((x) => x.src === list[n].src) && pics.push(list[n]));
  }
  if (adventure.image && !pics.some((x) => x.src === adventure.image)) pics.push({ src: adventure.image, name: '' });
  const images = pics.map((x) => x.src);
  // קולאז' לתמונה העליונה: מכל תחנה תמונה אחת (ושתיים כשיש מעט תחנות), עד 6
  // קולאז' לתמונה העליונה: תמונה אחת מכל תחנה (עד 6)
  const collage = [];
  adventure.stops.forEach((s) => {
    const src = [s.image, ...(s.gallery || [])].find((x) => x && !collage.some((c) => c.src === x));
    if (src && collage.length < 6) collage.push({ src, name: s.name });
  });
  if (!collage.length && adventure.image) collage.push({ src: adventure.image, name: adventure.title });
  const description = adventure.description || '';
  const favHref = adventure.curatedId
    ? `/adventure?curated=${encodeURIComponent(adventure.curatedId)}`
    : `/adventure?stops=${adventure.stops.map((s) => s.id).join(',')}&title=${encodeURIComponent(adventure.title)}`;
  // הרפתקה מומלצת (שהמנהל בנה): מציגים אותה כמו שהיא – בלי הסרה, החלפה או עצירות בדרך
  const fixedStops = !!adventure.curatedId || !!params.get('curated') || guest;
  const locked = fixedStops || !editing;
  const ways = fixedStops ? [] : (adventure.wayStops || []).filter((w) => !adventure.stops.some((s) => s.id === w.id));
  const openEdit = (toWays) => {
    setEditing(true);
    if (toWays) setTimeout(() => editRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };
  // אותו פריט ללב ולשמירה. בהרפתקה שלי – עם הקישור המלא (נקודת סיום, הרפתקה שבניתי)
  const mine = () => (savedItemRef.current?.key === advKey ? savedItemRef.current : { key: advKey, title: adventure.title, href: favHref, region: adventure.region, stops: adventure.stops.length });
  const isSaved = kept || (typeof window !== 'undefined' && isKept(advKey));
  const isFav = fav || (typeof window !== 'undefined' && isFavorite(advKey));

  return (
    <main dir="rtl" style={st.page} className="thv-page">
      {exitModal}
      {busyOpen && busy ? (
        <MessageBox
          icon="route"
          title="אתם כבר באמצע הרפתקה"
          label="כבר באמצע הרפתקה"
          actions={[
            { label: 'חזרה להרפתקה הפעילה', onClick: () => router.push('/adventure/go') },
            { label: 'סגירה', onClick: () => setBusyOpen(false), soft: true },
          ]}
        >
          <p style={MSG_TEXT}>כדי לצאת להרפתקה חדשה, צריך קודם לסיים את &quot;{busy.adventure.title}&quot;.</p>
        </MessageBox>
      ) : null}
      <div style={st.topbar} className="thv-top">
        <button type="button" style={st.backPill} onClick={goBack} aria-label="חזרה אחורה">
          → חזרה
        </button>
        {/* קופץ להזמנת משתתפים. למעלה ליד הלב, ולא צף מעל התוכן */}
        {!guest && !noAccount ? (
          <button type="button" style={st.invitePill} onClick={() => inviteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} aria-label="הזמנת משתמשים להרפתקה">
            <Icon name="users" size={18} /> הזמנה
          </button>
        ) : null}
        <button
          type="button"
          style={{ ...st.circle, ...(guest || noAccount ? { marginInlineStart: 'auto' } : null), color: isFav ? '#E5484D' : '#1F2A33' }}
          aria-pressed={isFav}
          aria-label={isFav ? 'הסרה מהמועדפות' : 'הוספה למועדפות'}
          onClick={() => {
            if (noAccount) return signUp();
            const on = toggleFavorite(mine()) || false;
            setFav(on);
            notify(on ? 'סומנה כמועדפת בפרופיל' : 'הלב הוסר');
          }}
        >
          {isFav ? '♥' : '♡'}
        </button>
      </div>

      {/* 1. תמונה עליונה: קולאז' – תמונה או שתיים מכל תחנה */}
      <div style={{ ...st.collage, ...collageGrid(collage.length) }} role="img" aria-label={`תמונות מהתחנות של ${adventure.title}`}>
        {collage.length ? (
          collage.map((c, i) => (
            <span key={c.src} style={{ ...st.cTile, cursor: 'default', backgroundImage: `url(${thumb(c.src, 828)})`, ...(collageBig(collage.length, i) ? { gridRow: 'span 2' } : null) }} />
          ))
        ) : (
          <img src="/phoenix-pin-2.png" alt="" style={{ height: 120, opacity: 0.9, alignSelf: 'center', justifySelf: 'center' }} />
        )}
      </div>

      {/* 2. שם ההרפתקה ופרטים כלליים */}
      <header style={st.head}>
        <div style={st.titleRow}>
          <h1 style={st.title}>{adventure.title}</h1>
          <span style={st.rate}>{rating ? <Birds value={rating.avg} size={18} /> : <small>חדש</small>}</span>
        </div>
        {params.get('date') && params.get('date') !== israelToday() ? <span style={st.dateNote}>{formatTripDate(params.get('date'))}</span> : null}
      </header>
      <div style={st.chips}>
        <span style={st.chip}>{adventure.stops.length} תחנות</span>
        <span style={st.chip}>כ-{formatMinutes(total)}</span>
        {adventure.region ? <span style={st.chip}>{adventure.region}</span> : null}
        {adventure.style || adventure.difficulty ? <span style={st.chip}>{adventure.style || adventure.difficulty}</span> : null}
      </div>
      {/* כמה נקודות ההרפתקה שווה – לפי התחנות (ברגוע 20 · קצת מזיעים 30 · באים לעבוד 40). משתנה כשמורידים או מחליפים תחנה */}
      <div style={st.points} role="status" aria-live="polite">
        <img src="/coin.png" alt="" style={st.pointsCoin} />
        <span style={{ flex: 1 }}>
          כמה מרוויחים בהרפתקה
          {built ? <small style={{ display: 'block', fontWeight: 400, fontSize: 13, color: '#6B6157' }}>על מקומות שכבר הייתם בהם לא מקבלים מטבעות שוב</small> : null}
        </span>
        <b style={st.pointsNum}><bdi dir="ltr">{adventurePoints(withCoins(adventure.stops))}</bdi></b>
      </div>

      {adventure.styleFallback ? (
        <p style={st.fallbackNote} role="status">
          ההרפתקה בסגנון &quot;{adventure.styleFallback.to}&quot; – רמה אחת פחות ממה שבחרתם (&quot;{adventure.styleFallback.from}&quot;).
        </p>
      ) : null}
      <MixNote regions={adventure.mixed} />
      <NightNote dark={adventure.dark} sunset={adventure.sunset} />
      <WeatherBox stops={adventure.stops} date={params.get('date')} depart={params.get('depart')} minutes={total} />


      {/* 4. התחנות */}
      <div style={st.stopsHead}>
        <h2 style={st.h2}>התחנות</h2>
        {fixedStops ? null : (
          <button type="button" style={{ ...st.editBtn, ...(editing ? st.editOn : null) }} aria-pressed={editing} disabled={swapping !== null} onClick={() => (editing ? setEditing(false) : openEdit())}>
            {editing ? '✓ סיום עריכה' : <><Icon name="pencil" size={16} /> עריכה</>}
          </button>
        )}
      </div>
      {!locked && <p style={st.swipeHint}>מסירים ב-✕, ומשנים סדר בחצים או בלחיצה ארוכה וגרירה.</p>}
      <ol style={st.list} aria-label="התחנות לפי הסדר">
        {adventure.stops.map((s, i) => (
          <SwipeRow
            key={s.id}
            selected={selected === i}
            onClick={() => {
              setSelected(i);
              setOpenPlace(s.id); // לחיצה על התחנה פותחת את כרטיסיית הפרטים שלה
            }}
            onRemove={() => removeStop(i)}
            label={s.name}
            disabled={locked || swapping !== null}
            canDrag={adventure.stops.length > 1}
            onDragMove={(dy, h) => setDrag({ from: i, dy, h })}
            onDragEnd={endDrag}
            shift={rowShift(i)}
          >
            <span style={st.num}>{i + 1}</span>
            <span
              style={{
                ...st.thumb,
                ...(s.image ? { backgroundImage: `url(${thumb(s.image, 828)})` } : null),
              }}
              aria-hidden="true"
            >
              {s.image ? null : <TypeIcon type={s.type} size={20} />}
            </span>
            <span style={st.name}>
              {s.name}
              {ratings?.places?.[s.id] ? (
                <small style={st.stopRate}>
                  <Birds value={ratings.places[s.id].avg} size={13} />
                </small>
              ) : null}
              <small style={st.stopType}>
                <TypeIcon type={s.type} /> {s.type}
                {s.onTheWay ? <span style={st.onWay}>תחנה בדרך</span> : null}
                {stopPoints(withCoins([s])[0]) ? <span style={st.stopPts}>+{stopPoints(s)}</span> : null}
              </small>
              {visited[s.id] ? <small style={st.beenHere}>כבר הייתם כאן</small> : null}
              {/* לקרוא על התחנה: תמונות, תיאור, איך מגיעים. לחיצה בכל מקום על התחנה פותחת */}
              {!locked && adventure.stops.length > 1 ? (
                <span style={st.moves}>
                  {[
                    [-1, '▲', 'למעלה'],
                    [1, '▼', 'למטה'],
                  ].map(([by, mark, dir]) => (
                    <button
                      key={dir}
                      type="button"
                      style={{ ...st.moveBtn, opacity: i + by < 0 || i + by >= adventure.stops.length ? 0.3 : 1 }}
                      disabled={swapping !== null || i + by < 0 || i + by >= adventure.stops.length}
                      aria-label={`להזיז את ${s.name} ${dir}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveStop(i, i + by);
                      }}
                    >
                      {mark}
                    </button>
                  ))}
                </span>
              ) : (
                <button
                  type="button"
                  style={st.aboutBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenPlace(s.id);
                  }}
                  aria-label={`פרטים על ${s.name}`}
                >
                  לפרטים ›
                </button>
              )}
            </span>
            {!locked && !s.onTheWay && !adventure.swapped && swappable.key === stopIdsKey && swappable.ids.includes(s.id) && (
              <button
                type="button"
                style={st.swap}
                disabled={swapping !== null}
                onClick={(e) => {
                  e.stopPropagation();
                  swapStop(i);
                }}
                aria-label={`החלפת התחנה ${s.name}`}
              >
                {swapping === i ? '...' : 'החלף'}
              </button>
            )}
            {!locked && (
            <button
              type="button"
              style={st.del}
              disabled={swapping !== null}
              onClick={(e) => {
                e.stopPropagation();
                removeStop(i);
              }}
              aria-label={`הסרת התחנה ${s.name}`}
            >
              ✕
            </button>
            )}
          </SwipeRow>
        ))}
      </ol>

      {beforeSwap && adventure.swapped && !locked ? (
        <div style={st.hintBox}>
          <span style={{ flex: 1 }}>{beforeSwap.oldName} הוחלף{beforeSwap.newName ? ` ב${beforeSwap.newName}` : ''}.</span>
          <button
            type="button"
            style={st.wayAdd}
            onClick={() => {
              setAdventure({ ...beforeSwap.adventure, swapped: true }); // חוזרים לתחנה הקודמת (ההחלפה כבר נוצלה)
              setBeforeSwap(null);
              setSelected(null);
              notify(`${beforeSwap.oldName} חזר להרפתקה`);
            }}
          >
            להחזיר את {beforeSwap.oldName}
          </button>
        </div>
      ) : null}
      {/* "אפשר להוסיף תחנה נוספת" – הוסר: תחנה נוספת מוצעת רק כעצירה בדרך */}
      {false && !locked && !adventure.addedOne && (adventure.canAddMore || params.get('hint') === '1') && adventure.stops.length < 6 && (
        <div style={st.hintBox}>
          <span style={{ flex: 1 }}>המלצה: אם יש לכם עוד זמן, אפשר להוסיף תחנה נוספת קרובה.</span>
          <button type="button" style={st.wayAdd} disabled={swapping !== null} onClick={addOneStop}>
            {swapping === 'add' ? '...' : '+ הוספת תחנה'}
          </button>
        </div>
      )}

      {/* בצפייה: רק שורה אחת שאומרת שיש עצירות בדרך */}
      {locked && ways.length ? (
        <button type="button" style={st.wayLine} onClick={() => openEdit(true)}>
          <Icon name="route" size={18} style={{ color: '#B4561B' }} />
          <span style={{ flex: 1 }}>{ways.length === 1 ? 'אפשר להוסיף עצירה אחת בדרך' : `אפשר להוסיף עצירות בדרך (${ways.length})`}</span>
          <span aria-hidden="true">‹</span>
        </button>
      ) : null}
      {!locked && ways.length > 0 && (
        <section ref={editRef} style={st.wayBox} aria-label="אפשר לעצור בדרך">
          <h2 style={st.wayTitle}>אפשר לעצור בדרך</h2>
          <p style={st.wayText}>מקומות שנמצאים על הדרך להרפתקה ובין התחנות. אפשר להוסיף עצירה, והזמנים יתעדכנו.</p>
          {ways.map((w) => (
              <div key={w.id} onClick={() => setOpenPlace(w.id)} style={{ ...st.wayItem, cursor: 'pointer', ...(w.breakStop || w.recommended ? { border: '2px solid #F26B1D' } : null) }}>
                <span style={{ ...st.thumb, ...(w.image ? { backgroundImage: `url(${thumb(w.image, 384)})` } : null) }} aria-hidden="true">
                  {w.image ? null : <TypeIcon type={w.type} size={20} />}
                </span>
                <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                  <b style={{ fontSize: 15 }}>
                    {w.name}
                    {visited[w.id] ? <small style={{ ...st.beenHere, display: 'inline', marginInlineStart: 6 }}>כבר הייתם כאן</small> : null}
                    {w.recommended ? <span style={st.recBadge}>מומלץ לעצירה</span> : null}
                  </b>
                  <StopPitch
                    stop={w}
                    size={13}
                    having={adventure.stops.map((x) => x.type)}
                    drive={[w.breakLeg === 'back' || w.insertAt >= adventure.stops.length ? 'בדרך הביתה' : w.insertAt ? `לפני תחנה ${w.insertAt + 1}` : 'בדרך לתחנה הראשונה', detourText(w)].filter(Boolean).join(' · ')}
                  />
                  <button type="button" style={st.aboutBtn} aria-label={`פרטים על ${w.name}`}>
                    לפרטים ›
                  </button>
                </span>
                <button type="button" style={st.wayAdd} disabled={swapping !== null} onClick={(e) => {
                    e.stopPropagation();
                    addWayStop(w);
                  }}>
                  {swapping === 'way' ? '...' : '+ הוספה'}
                </button>
              </div>
            ))}
        </section>
      )}

      {!locked && removed.length > 0 && (
        <section style={st.removedBox} aria-label="תחנות שהסרתי">
          <h2 style={st.wayTitle}>תחנות שהסרתי</h2>
          {removed.map((r) => (
            <div key={r.id} onClick={() => setOpenPlace(r.id)} style={{ ...st.wayItem, cursor: 'pointer' }}>
              <span style={{ ...st.thumb, ...(r.image ? { backgroundImage: `url(${thumb(r.image, 384)})` } : null), opacity: 0.7 }} aria-hidden="true">
                {r.image ? null : <TypeIcon type={r.type} size={20} />}
              </span>
              <span style={{ flex: 1, minWidth: 0, display: 'grid', gap: 2 }}>
                <b style={{ fontSize: 15 }}>{r.name}</b>
                <small style={{ color: MUTED, fontSize: 12 }}>
                  {r.type} · {r.region}
                </small>
                <button type="button" style={st.aboutBtn} aria-label={`פרטים על ${r.name}`}>
                    לפרטים ›
                </button>
              </span>
              <button type="button" style={st.restore} disabled={swapping !== null} onClick={(e) => {
                  e.stopPropagation();
                  restoreStop(r);
                }}>
                החזרה
              </button>
            </div>
          ))}
        </section>
      )}

      {/* 5. לוח זמנים */}
      <div style={{ display: 'grid', gap: 6 }}>
        <Timeline adventure={adventure} collapsible onStop={setOpenPlace} />
        {originRef.current?.label ? <p style={st.originNote}>יוצאים מ: <b>{originRef.current.label}</b></p> : null}
        {locStatus === 'denied' && <p style={st.hint}>אין גישה למיקום, ולכן הזמן לא כולל את הנסיעה אליכם וחזרה.</p>}
      </div>

      {/* 6. מפה מאוירת (כמו בעמוד המפה) עם הדרך בכבישים */}
      <section aria-label="מפה" style={{ display: 'grid', gap: 8 }}>
        <h2 style={st.h2}>המפה</h2>
        <AdventureRouteMap stops={adventure.stops} route={adventure.route} origin={originRef.current} end={adventure.plan?.end || null} selected={selected} onSelect={setSelected} height={280} />
        {adventure.stops.some((x) => !hasCoords(x)) ? <p style={st.hint}>לא מופיעות על המפה, כי אין להן מיקום מדויק: {adventure.stops.filter((x) => !hasCoords(x)).map((x) => x.name).join(', ')}</p> : null}
      </section>

      {/* 7. תמונות */}
      {images.length > 1 && (
        <section aria-label="תמונות" style={{ display: 'grid', gap: 8 }}>
          <h2 style={st.h2}>תמונות</h2>
          {/* פס תמונות שגוללים לצדדים */}
          <div style={st.strip} data-noswipe>
            {images.map((src, i) => (
              <button key={src} type="button" style={{ ...st.stripImg, backgroundImage: `url(${thumb(src, 828)})` }} onClick={() => setGallery(i)} aria-label={`תמונה ${i + 1} מתוך ${images.length}`} />
            ))}
          </div>
        </section>
      )}

      {/* 8. תיאור ההרפתקה – רק כשנכתב לה תיאור, ולא כשהוא רק חוזר על שמות התחנות */}
      {adventure.description ? (
      <section style={st.box} aria-label="על ההרפתקה">
        <h2 style={st.h2}>על ההרפתקה</h2>
        <p style={{ ...st.lead, ...(moreText ? null : st.clamp) }}>{description}</p>
        {description.length > 120 && (
          <button type="button" style={st.more} onClick={() => setMoreText((v) => !v)}>
            {moreText ? 'פחות' : 'קרא עוד'}
          </button>
        )}
      </section>
      ) : null}

      <Reviews placeIds={adventure.stops.map((s) => s.id)} names={Object.fromEntries(adventure.stops.map((s) => [s.id, s.name]))} />

      {/* 8. הזמנת משתתפים בוואטסאפ, ומי כבר הצטרף – רק למי שיצר את ההרפתקה */}
      <div id="thv-invite" ref={inviteRef} style={{ scrollMarginTop: 16 }}>
      {guest && !group ? null : guest ? (
        <div style={st.groupNote}>
          <span style={{ display: 'flex' }}>
            {(group.members || []).map((m, i) => (
              <Face key={i} avatar={m.avatar} name={m.name} title={m.name} style={{ ...st.groupFace, marginInlineStart: i ? -10 : 0 }} />
            ))}
          </span>
          <span style={{ flex: 1 }}>
            הרפתקה קבוצתית של <b>{group.owner}</b>. רק {group.owner} יכול/ה לשנות אותה ולהזמין. כשכולם מסיימים – כולם מקבלים בונוס.
          </span>
        </div>
      ) : noAccount ? null : (
        <InviteBox adventure={adventure} dateStr={params.get('date') || israelToday()} originLabel={originRef.current?.label || ''} />
      )}
      </div>


      {openPlace ? <PlaceSheet id={openPlace} onClose={() => setOpenPlace(null)} /> : null}
      {gallery !== null && <GalleryModal images={images} names={pics.map((x) => x.name)} start={gallery} onClose={() => setGallery(null)} />}

      {toast && (
        <div style={st.toast} role="status">
          {toast}
        </div>
      )}

      <footer className="l-foot" style={st.footer}>
        <div style={st.footCard}>
        <style>{'@media (max-height: 480px) { .footTitle { display: none; } }'}</style>
        <p className="footTitle" style={st.footTitle}>{noAccount ? 'אהבתם? נרשמים בחינם ויוצאים לדרך' : waitOwner ? 'אפשר לשמור בינתיים' : 'מוכנים? יוצאים לדרך או שומרים להמשך'}</p>
        <div style={st.footRow}>
          <button
            type="button"
            style={{ ...st.saveBtn, ...(isSaved ? st.saveOn : null) }}
            onClick={() => {
              if (noAccount) return signUp();
              saveAdventure({ ...mine(), kept: true });
              setKept(true);
              notify('נשמרה בפרופיל, ב"ההרפתקאות שלי"');
            }}
          >
            {isSaved ? '✓ נשמרה' : t('adventure.save')}
          </button>
          {noAccount ? (
            <button type="button" style={st.joinBtn} onClick={signUp}>
              להירשם ולצאת להרפתקה
            </button>
          ) : waitOwner ? (
            <div style={st.waitOwner} role="status">
              מחכים ש{group?.owner || 'מי שיצר את ההרפתקה'} יתחיל/תתחיל את ההרפתקה
            </div>
          ) : busy ? (
            <button type="button" style={{ ...st.waitOwner, font: 'inherit', fontWeight: 700, cursor: 'pointer' }} onClick={handleStart}>
              אתם באמצע הרפתקה אחרת
            </button>
          ) : (
            <HoldButton onConfirm={handleStart} sound={playStart} disabled={starting} label={starting ? 'יוצאים...' : t('adventure.hold')} holdingLabel="ממשיכים להחזיק..." fill="#FFC58F" style={st.goBtn} />
          )}
        </div>
        </div>
      </footer>
    </main>
  );
}

// סידור הקולאז' לפי מספר התמונות
// סידור הקולאז' לפי מספר התמונות – תמיד ממלא את כל המלבן, בלי חורים
function collageGrid(n) {
  if (n <= 1) return { gridTemplateColumns: '1fr', gridTemplateRows: '1fr' };
  if (n === 2) return { gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr' };
  if (n === 3) return { gridTemplateColumns: '1.4fr 1fr', gridTemplateRows: '1fr 1fr' }; // גדולה + 2
  if (n === 4) return { gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr' };
  if (n === 5) return { gridTemplateColumns: '1.4fr 1fr 1fr', gridTemplateRows: '1fr 1fr' }; // גדולה + 4
  return { gridTemplateColumns: '1fr 1fr 1fr', gridTemplateRows: '1fr 1fr' };
}
// התמונה הראשונה תופסת שתי שורות כשמספר התמונות אי-זוגי (3 או 5)
const collageBig = (n, i) => i === 0 && (n === 3 || n === 5);

const INK = '#1F2A33';
const MUTED = '#5B6677';
const LINE = '#E3EAF3';
const st = {
  aboutBtn: { justifySelf: 'start', alignSelf: 'start', border: 0, background: 'none', padding: '3px 0', color: '#B4561B', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' },
  strip: { display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch', margin: '0 -20px', padding: '0 20px 4px', scrollbarWidth: 'none' },
  stripImg: { flex: '0 0 auto', width: 132, height: 132, borderRadius: 14, border: 0, padding: 0, background: '#EFE9DF center/cover no-repeat', scrollSnapAlign: 'start', cursor: 'pointer' },
  collage: { height: 240, borderRadius: 22, overflow: 'hidden', display: 'grid', gap: 0, background: '#EFE9DF' },
  cTile: { border: 0, padding: 0, margin: 0, background: '#EFE9DF center/cover no-repeat', cursor: 'pointer', minHeight: 0, minWidth: 0, width: '100%', height: '100%', display: 'block' },
  dateNote: { alignSelf: 'flex-start', background: '#FFF4EA', color: '#B4561B', borderRadius: 10, padding: '3px 10px', fontSize: 13, fontWeight: 700 },
  facts: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 },
  fact: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 14, padding: '8px 4px', display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 1, textAlign: 'center', minWidth: 0 },
  factVal: { fontSize: 13, lineHeight: 1.25, overflowWrap: 'anywhere' },
  factIcon: { color: '#B4561B', display: 'flex', marginBottom: 1 },
  factLabel: { color: '#6B6157', fontSize: 11 },
  box: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 16, padding: '14px 16px', display: 'grid', gap: 8 },
  h2: { margin: 0, fontSize: 18, fontWeight: 800 },
  invitePill: { marginInlineStart: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, border: '1.5px solid #E8782A', background: '#fff', color: '#B4561B', borderRadius: 999, padding: '0 14px', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  waitOwner: { flex: 1, minHeight: 58, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', borderRadius: 18, background: '#FFF0DF', border: '2px solid #FFC58F', color: '#A34A15', fontWeight: 800, fontSize: 15, padding: '8px 12px' },
  groupNote: { display: 'flex', alignItems: 'center', gap: 10, background: '#FFF4E8', border: '2px solid #FFD2A6', borderRadius: 16, padding: 10, fontSize: 14, lineHeight: 1.45 },
  groupFace: { width: 34, height: 34, borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 1px 3px rgba(0,0,0,.2)' },
  beenHere: { display: 'block', color: '#0E7A5C', fontSize: 12, fontWeight: 600, marginTop: 2 },
  recBadge: { marginInlineStart: 6, background: '#FFB21E', color: '#fff', borderRadius: 999, padding: '1px 8px', fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap' },
  exitBack: { fontFamily: '"Rubik", system-ui, sans-serif', color: INK, position: 'fixed', inset: 0, background: 'rgba(20,33,61,.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  exitBox: { background: '#fff', borderRadius: 26, padding: '22px 20px', maxWidth: 380, width: '100%', display: 'grid', gap: 12, textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,.25)' },
  exitYes: { border: 0, borderRadius: 18, background: '#E8782A', boxShadow: 'none', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '13px 0', cursor: 'pointer', fontFamily: 'inherit' },
  exitNo: { border: '2px solid #D5DBE5', borderRadius: 999, background: '#fff', color: '#1F2A33', fontWeight: 700, fontSize: 16, padding: '11px 0', cursor: 'pointer', fontFamily: 'inherit' },
  page: { minHeight: '100vh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", system-ui, sans-serif', maxWidth: 480, margin: '0 auto', padding: '16px 20px 170px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 },
  topbar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  circle: { width: 44, height: 44, borderRadius: '50%', border: 0, background: '#fff', fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#1F2A33', boxShadow: 'none' },
  hero: { height: 230, borderRadius: 26, background: 'linear-gradient(160deg,#B8E0F7,#4F9BD9) center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'none' },
  titleRow: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  rate: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FFF1E6', color: '#B4470F', borderRadius: 999, padding: '6px 10px', fontSize: 14, flex: '0 0 auto', marginTop: 4 },
  clamp: { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  more: { alignSelf: 'flex-start', background: 'none', border: 0, padding: 0, color: '#B4561B', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' },
  thumbs: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 },
  th: { aspectRatio: '1', borderRadius: 14, border: 0, background: '#FFF0DF center/cover no-repeat', cursor: 'pointer', position: 'relative', overflow: 'hidden', padding: 0 },
  plus: { position: 'absolute', inset: 0, background: 'rgba(20,33,61,.55)', color: '#fff', fontWeight: 700, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  back: { alignSelf: 'flex-start', background: 'none', border: 0, color: '#B4561B', fontSize: 15, fontWeight: 600, padding: '12px 0', cursor: 'pointer', fontFamily: 'inherit' },
  status: { textAlign: 'center', color: MUTED, fontSize: 16, lineHeight: 1.6, marginTop: 40 },
  head: { display: 'grid', gap: 8 },
  title: { margin: 0, fontSize: 25, fontWeight: 900, textWrap: 'balance' },
  lead: { margin: 0, color: MUTED, fontSize: 15, lineHeight: 1.5 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  points: { display: 'flex', alignItems: 'center', gap: 10, background: '#FFF8EC', border: '1.5px solid #F1D9B5', borderRadius: 999, padding: '6px 16px 6px 8px', fontSize: 15, fontWeight: 700, color: INK },
  pointsCoin: { width: 30, height: 30, objectFit: 'contain' },
  pointsNum: { fontSize: 20, fontWeight: 800, color: '#B4561B' },
  stopPts: { marginInlineStart: 6, background: '#FFF4D6', color: '#7A4B00', borderRadius: 999, padding: '0 7px', fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap' },
  chip: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 10, padding: '5px 12px', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  item: { display: 'flex', alignItems: 'center', gap: 10, background: '#fff', borderRadius: 20, padding: 8, boxShadow: 'none', border: '1.5px solid #E6DED2', cursor: 'pointer' },
  itemOn: { borderColor: '#E8782A', boxShadow: 'none' },
  num: { width: 28, height: 28, borderRadius: '50%', background: '#E8782A', boxShadow: 'none', color: '#3B1C05', fontWeight: 900, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  thumb: { width: 64, height: 64, borderRadius: 14, flex: '0 0 auto', background: '#FFF0DF center/cover no-repeat', color: '#9A4A18', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: 800, display: 'grid' },
  tag: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FFF0DF', color: '#9A4A18', borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 600, flex: '0 0 auto' },
  moreBox: { background: '#fff', borderRadius: 18, padding: '12px 14px', border: '1.5px solid #E6DED2', boxShadow: 'none' },
  stopRate: { display: 'flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 500, color: '#B4470F', marginTop: 2 },
  onWay: { background: '#FFF4E5', color: '#8A5A00', borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 700, marginInlineStart: 4 },
  stopType: { display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 13, fontWeight: 500, color: '#B4561B', marginTop: 2 },
  swap: { minHeight: 44, flex: '0 0 auto', border: '2px solid #FFC58F', boxShadow: 'none', background: '#fff', color: '#A34A15', borderRadius: 12, padding: '7px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  swapCol: { display: 'grid', gap: 4, flex: '0 0 auto' },
  del: { flex: '0 0 auto', width: 44, height: 44, margin: '-6px 0 -6px -8px', border: 0, background: 'none', color: '#6B6157', fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' },
  stopsHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  editBtn: { display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, border: '1.5px solid #E8782A', background: '#fff', color: '#B4561B', borderRadius: 999, padding: '0 16px', fontSize: 15, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  editOn: { background: '#E8782A', color: '#3B1C05' },
  moves: { display: 'flex', gap: 6, marginTop: 4 },
  moveBtn: { width: 44, height: 44, borderRadius: 12, border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', padding: 0 },
  wayLine: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 48, border: '1.5px dashed #D9C8B4', background: '#fff', borderRadius: 16, padding: '0 14px', fontSize: 15, fontWeight: 600, color: '#1F2A33', textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit' },
  swipeHint: { margin: '-10px 0 -6px', fontSize: 14, color: '#6B6157' },
  removedBox: { display: 'grid', gap: 8, background: '#EEF1F5', borderRadius: 18, padding: 12 },
  restore: { minHeight: 44, flex: '0 0 auto', border: '2px solid #EE7A16', background: '#fff', color: '#B4561B', borderRadius: 999, padding: '7px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  backPill: { minHeight: 44, border: 0, background: '#fff', color: '#1F2A33', borderRadius: 999, padding: '9px 14px', fontSize: 15, fontWeight: 700, cursor: 'pointer', boxShadow: 'none', fontFamily: 'inherit' },
  originNote: { margin: 0, fontSize: 14, color: '#6B6157' },
  fallbackNote: { margin: 0, background: '#FFF4E5', border: '1px solid #F6C98B', borderRadius: 16, padding: '10px 12px', fontSize: 14, color: '#1F2A33', lineHeight: 1.5 },
  hintBox: { display: 'flex', alignItems: 'center', gap: 10, background: '#FFF0DF', border: '2px solid #FFC58F', borderRadius: 16, padding: '10px 12px', fontSize: 14, color: '#1F2A33' },
  wayBox: { display: 'grid', gap: 8, background: '#FFF8EE', border: '1px solid #F6D58B', borderRadius: 18, padding: 12 },
  wayTitle: { margin: 0, fontSize: 16, fontWeight: 700 },
  wayText: { margin: 0, fontSize: 13, color: MUTED },
  wayItem: { display: 'flex', alignItems: 'center', gap: 10, background: '#fff', borderRadius: 14, padding: 6 },
  wayAdd: { minHeight: 44, flex: '0 0 auto', border: 0, background: '#E8782A', boxShadow: 'none', color: '#3B1C05', borderRadius: 18, padding: '8px 12px', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' },
  footRow: { width: '100%', display: 'flex', gap: 8, alignItems: 'center' },
  saveBtn: { flex: '0 0 auto', minHeight: 58, border: '2.5px solid #E8782A', boxShadow: 'none', background: '#fff', color: '#B4561B', borderRadius: 18, padding: '0 10px', fontSize: 14, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' },
  joinBtn: { flex: 1, minWidth: 0, minHeight: 56, border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 16, lineHeight: 1.2, padding: '6px 10px', cursor: 'pointer', fontFamily: 'inherit' },
  saveOn: { borderColor: '#22A06B', color: '#17784F', background: '#E6F6EE' },
  footCard: { width: '100%', maxWidth: 520, boxSizing: 'border-box', background: '#fff', border: '2.5px solid #E8782A', borderRadius: 26, padding: '8px 10px 10px', boxShadow: '0 8px 28px rgba(180,86,27,.28)' },
  footTitle: { margin: '0 0 8px', textAlign: 'center', fontSize: 14, fontWeight: 700, color: '#1F2A33' },
  goBtn: { flex: 1, width: 'auto', padding: '0 6px', background: '#E8782A', color: '#3B1C05', border: '2.5px solid #A9480F', boxShadow: '0 4px 14px rgba(232,120,42,.45)' },
  toast: { position: 'fixed', bottom: 150, left: '50%', transform: 'translateX(-50%)', background: '#1F2A33', color: '#fff', borderRadius: 999, padding: '10px 18px', fontSize: 14, zIndex: 1500, boxShadow: '0 8px 20px rgba(0,0,0,.2)', maxWidth: '90vw', textAlign: 'center' },
  moreSum: { cursor: 'pointer', fontWeight: 600, fontSize: 15 },
  hint: { margin: 0, fontSize: 13, color: MUTED },
  footer: { position: 'fixed', bottom: 0, left: 0, right: 0, padding: '12px 12px calc(12px + env(safe-area-inset-bottom, 0px))', background: 'linear-gradient(to top, #FFFFFF 75%, rgba(255,255,255,0))', display: 'flex', justifyContent: 'center', zIndex: 1000 },
  start: { width: '100%', maxWidth: 440, minHeight: 56, border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontSize: 17, fontWeight: 800, cursor: 'pointer', boxShadow: 'none', fontFamily: 'inherit' },
};
