'use client';

// מסך "מומלצים" (⭐ בסרגל התחתון) – בסגנון הפניקס, נקי ונגיש: הרפתקאות מומלצות ומקומות מומלצים.
// הרפתקה חדשה – בכפתור העגול שבאמצע הסרגל.

import ProfileButton from '../../components/ProfileButton';
import { thumb } from '../../lib/img';
import Icon from '../../components/Icon';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useRouter } from '../../lib/slideRouter';
import { loadProfile, restoreProfile, loadWallet, START_COINS } from '../../lib/profile';
import TabBar from '../../components/TabBar';
import { T, useSite } from '../../components/Site';
import Birds from '../../components/Birds';
import { activeTrip } from '../../lib/history';
import { resolveOrigin } from '../../lib/origin';
import { formatMinutes } from '../../lib/travel';
import PlaceInfo from '../../components/PlaceInfo';
import { cachedRecommended, loadRecommended, loadRecommendedTimes } from '../../lib/recommended';

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const score = (r) => (r?.count ? (r.avg * r.count + 3.6 * 3) / (r.count + 3) : 0);
const rank = (ids, id) => {
  const i = ids.indexOf(id);
  return i < 0 ? 1e6 : i;
};
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

// סדר המומלצים נקבע פעם ביום: באותו יום הסדר לא קופץ, ולמחרת הוא מתעדכן לפי הדירוגים החדשים
function useDailyOrder(ready, adv, places) {
  const [order, setOrder] = useState({ adv, places });
  const key = adv.join(',') + '|' + places.join(',');
  useBeforePaint(() => {
    if (!ready) return;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem('thv-rec-order'));
    } catch {}
    if (saved?.day === today() && Array.isArray(saved.adv) && Array.isArray(saved.places)) {
      // מקומות / הרפתקאות חדשים שנוספו היום – בסוף
      setOrder({ adv: [...saved.adv, ...adv.filter((x) => !saved.adv.includes(x))], places: [...saved.places, ...places.filter((x) => !saved.places.includes(x))] });
      return;
    }
    const next = { day: today(), adv, places };
    try {
      localStorage.setItem('thv-rec-order', JSON.stringify(next));
    } catch {}
    setOrder(next);
  }, [ready, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return order;
}

export default function Home() {
  const router = useRouter();
  const { t, editMode } = useSite();
  const [curated, setCurated] = useState(null);
  const [ratings, setRatings] = useState({ places: {}, adventures: {} });
  const [ratingsLoaded, setRatingsLoaded] = useState(false);
  const [trip, setTrip] = useState(null); // הרפתקה שעצרתי באמצע
  const [userName, setUserName] = useState('');
  const [coins, setCoins] = useState(START_COINS);
  const [places, setPlaces] = useState(null); // מקומות מומלצים
  const [openPlace, setOpenPlace] = useState(null);

  const show = (d) => {
    if (d.curated) setCurated(d.curated);
    setPlaces(d.places);
    setRatings(d.ratings);
    setRatingsLoaded(true);
  };
  // מה שנשמר מהפעם הקודמת מוצג מיד, לפני שהמסך מצויר
  useBeforePaint(() => {
    const c = cachedRecommended();
    if (c) show(c);
    setUserName(loadProfile()?.name || '');
    setCoins(loadWallet().coins);
    setTrip(activeTrip());
  }, []);
  useEffect(() => {
    // משתמש חדש – קודם מסך הפתיחה וההרשמה. מי שכבר נרשם נכנס ישר
    restoreProfile().then((p) => {
      if (!p) router.replace('/welcome');
      else setUserName(p.name || '');
    });
    setCoins(loadWallet().coins);
    let timed = false; // הזמנים "מכאן" כבר הגיעו
    const fresh = loadRecommended().then((d) => {
      show(timed ? { ...d, curated: null } : d);
    });
    // הזמן של כל הרפתקה – מהמקום שבו אני נמצא (כל הטיול, כולל הנסיעות)
    resolveOrigin()
      .then((o) => (o ? loadRecommendedTimes(o) : null))
      .then((d) => {
        if (!d) return;
        timed = true;
        setCurated(d);
      })
      .catch(() => {});
    fresh.catch(() => {});
    setTrip(activeTrip());
  }, [router]);

  const covers = [t('img.cover1'), t('img.cover2'), t('img.cover3')].filter(Boolean);
  const firstName = userName.trim().split(/\s+/)[0];

  // הסדר מתעדכן פעם ביום לפי הדירוגים (ממוצע מתוקן לפי מספר המדרגים, כדי שדירוג בודד לא יקפיץ)
  const ready = places !== null && Array.isArray(curated);
  const rankedPlaces = (places || [])
    .map((p, i) => ({ id: p.id, score: score(ratings.places?.[p.id]), n: ratings.places?.[p.id]?.count || 0, i }))
    .sort((a, b) => b.score - a.score || b.n - a.n || a.i - b.i)
    .map((x) => x.id);
  const rankedAdv = (curated || [])
    .map((c, i) => ({ id: c.id, score: score(ratings.adventures?.[c.id]), n: ratings.adventures?.[c.id]?.count || 0, i }))
    .sort((a, b) => b.score - a.score || b.n - a.n || a.i - b.i)
    .map((x) => x.id);
  const order = useDailyOrder(ready && ratingsLoaded, rankedAdv, rankedPlaces);
  const byOrder = (list, ids) => [...list].sort((a, b) => rank(ids, a.id) - rank(ids, b.id));
  const topPlaces = byOrder(places || [], order.places).slice(0, 3);
  const curatedSorted = byOrder(curated || [], order.adv);

  return (
    <div dir="rtl" className="app">
      <main className="screen">
        <header className="top">
          <ProfileButton size={40} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="hello">
              <T k="home.hello" /> {firstName || 'מטייל'}
            </p>
            <p className="brand">THE HIDDEN VALLEY</p>
          </div>
          <button type="button" className="points" onClick={() => router.push('/profile')} aria-label={`${coins} מטבעות`}>
            <img src="/coin.png" alt="" />
            {coins}
          </button>
        </header>

        {trip && (
          <button type="button" className="resume" onClick={() => router.push('/adventure/go')}>
            <span className="resumeIcon" aria-hidden="true">▶</span>
            <span className="resumeText">
              <T k="home.resume" as="b" />
              <span>
                {trip.adventure.title} · {trip.adventure.stops.filter((x) => trip.verified?.[x.id]).length}/{trip.adventure.stops.length} תחנות
              </span>
            </span>
            <span className="resumeGo">להמשיך ›</span>
          </button>
        )}

        <section className="advSection">
        <h1 className="sectionTitle">המומלצים של העמק</h1>
        {curated === null ? (
          <div className="cards" aria-hidden="true">
            <div className="card skeleton" />
            <div className="card skeleton" />
          </div>
        ) : curated.length ? (
          <div className="cards" aria-label="הרפתקאות מומלצות">
            {curatedSorted.map((c, i) => {
              const img = c.image || covers[i % covers.length];
              const r = ratings.adventures?.[c.id];
              return (
                <button key={c.id} type="button" className="card" onClick={() => router.push(`/adventure?curated=${encodeURIComponent(c.id)}`)}>
                  <span className="pic" style={{ backgroundImage: `url(${thumb(img, 828)})` }}>
                    <span className="badge">{c.stopCount} תחנות</span>
                  </span>
                  <span className="cbody">
                    <span className="cname">{c.name}</span>
                    {r ? <Birds value={r.avg} size={15} /> : null}
                    <span className="cmeta">
                      <span>{c.region}</span>
                      <span>{formatMinutes(c.areaMinutes)}</span>
                      {c.totalMinutes ? <span>{formatMinutes(c.totalMinutes)} מכאן</span> : null}
                    </span>
                  </span>
                </button>
              );
            })}
            {editMode && (
              <a className="card add" href="/admin?tab=adventures">
                <span className="pic addPic">+</span>
                <span className="cname">הוספת הרפתקה</span>
              </a>
            )}
          </div>
        ) : (
          <T k="home.empty" as="p" className="empty" />
        )}
        </section>
        {/* מקומות מומלצים – לחיצה פותחת את הפרטים */}
        {places === null ? (
          <section className="placeSection" aria-hidden="true">
            <h2 className="sectionTitle">מקומות מומלצים</h2>
            <div className="placeRow">
              <div className="placeCard skeleton" />
              <div className="placeCard skeleton" />
              <div className="placeCard skeleton" />
            </div>
          </section>
        ) : topPlaces.length ? (
          <section className="placeSection">
            <h2 className="sectionTitle">מקומות מומלצים</h2>
            {/* גוללים ימינה-שמאלה */}
            <div className="placeRow" data-noswipe aria-label="מקומות מומלצים">
              {topPlaces.map((p) => (
                <button key={p.id} type="button" className="placeCard" onClick={() => setOpenPlace(p.id)}>
                  <span className="placePic" style={p.image ? { backgroundImage: `url(${thumb(p.image, 384)})` } : null}>{p.image ? null : <Icon name="pin" size={20} />}</span>
                  <span className="placeName">{p.name}</span>
                  <span className="placeMeta">
                    {p.type} · {p.region}
                  </span>
                  {ratings.places?.[p.id]?.count ? (
                    <span className="placeMeta">
                      <Birds value={ratings.places[p.id].avg} size={13} /> ({ratings.places[p.id].count})
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      {openPlace ? <PlaceSheet id={openPlace} onClose={() => setOpenPlace(null)} onGo={(id) => router.push(`/adventure?mode=custom&id=${encodeURIComponent(id)}&untimed=1`)} /> : null}
      <TabBar active="home" />

      <style>{`
        :root { --bg:#F6F9FC; --ink:#1F2A33; --muted:#55687A; --blue:#EE7A16; --blueDark:#C9621A; --orange:#F26B1D; --yellow:#F7B52C; --line:#E4ECF2; }
        html, body { margin: 0; background: var(--bg); color: var(--ink); }
        button { font: inherit; color: inherit; }
        .app { min-height: 100dvh; font-family: "Rubik", system-ui, -apple-system, sans-serif; background: #FBF8F3; font-size: 16px; }
        .screen { max-width: 520px; margin: 0 auto; padding: 22px 20px 8px; box-sizing: border-box; display: flex; flex-direction: column; gap: 18px; }

        .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .hello { margin: 0; font-size: 20px; font-weight: 700; color: var(--ink); }
        .brand { margin: 2px 0 0; font-size: 12px; letter-spacing: 1.5px; font-weight: 700; color: var(--blue); }
        .points { display: flex; align-items: center; gap: 6px; min-height: 44px; background: #fff; color: #1F2A33; border: 0; box-shadow: none; border-radius: 999px; padding: 6px 14px 6px 10px; font-weight: 700; font-size: 16px; font-variant-numeric: tabular-nums; cursor: pointer; }
        .points img { width: 26px; height: 26px; object-fit: contain; }

        .hero { position: relative; display: flex; align-items: center; gap: 8px; background: var(--blue); color: #fff; border-radius: 28px; padding: 22px 20px; overflow: hidden; box-shadow: none; }
        .hero::after { content: ""; position: absolute; left: -40px; bottom: -60px; width: 200px; height: 200px; border-radius: 50%; background: rgba(255,255,255,.08); }
        .heroText { flex: 1; min-width: 0; display: grid; gap: 8px; position: relative; z-index: 1; }
        .heroTitle { margin: 0; font-size: 26px; font-weight: 800; line-height: 1.2; }
        .heroSub { margin: 0; font-size: 15px; line-height: 1.5; color: #D6EFF8; }
        .heroBtn { white-space: nowrap; justify-self: start; margin-top: 6px; min-height: 50px; display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 16px; background: var(--orange); color: #fff; font-weight: 800; font-size: 17px; padding: 12px 20px; cursor: pointer; box-shadow: none; }
        .heroBtn:active { transform: translateY(3px); box-shadow: none; }
        .heroBird { width: 108px; height: auto; flex: 0 0 auto; position: relative; z-index: 1; filter: drop-shadow(0 6px 10px rgba(0,0,0,.18)); }

        .quick { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
        .q { min-height: 84px; border: 0; border-radius: 20px; display: grid; justify-items: center; align-content: center; gap: 6px; font-size: 15px; font-weight: 700; cursor: pointer; padding: 10px 4px; }
        .qi { font-size: 24px; }
        .q1 { background: #FFEBDD; color: #9C3A06; }
        .q2 { background: #DDF0F7; color: #C9621A; }
        .q3 { background: #FFF2CC; color: #7A5200; }

        .pageTitle { margin: 0; font-size: 28px; font-weight: 800; }
        .sectionTitle { margin: 6px 0 -4px; font-size: 20px; font-weight: 800; }
        .placeRow { display: flex; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 4px 20px 10px; margin: 0 -20px; scrollbar-width: none; }
        .placeRow::-webkit-scrollbar { display: none; }
        .placeRow .placeCard { flex: 0 0 46%; max-width: 220px; scroll-snap-align: start; }
        .placeCard { background: #fff; border: 1.5px solid #E6DED2; border-radius: 20px; padding: 8px; display: grid; gap: 4px; text-align: start; cursor: pointer; box-shadow: none; }
        .placePic { aspect-ratio: 1 / 0.75; border-radius: 14px; background: #F1EAE0 center / cover no-repeat; display: flex; align-items: center; justify-content: center; font-size: 28px; }
        .placeName { font-size: 16px; font-weight: 700; padding: 0 4px; }
        .placeMeta { font-size: 13px; color: var(--muted); padding: 0 4px 4px; }
        .placeCard:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
        .cards { display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; padding: 4px 20px 10px; margin: 0 -20px; scrollbar-width: none; }
        .cards::-webkit-scrollbar { display: none; }
        .card { flex: 0 0 70%; max-width: 290px; scroll-snap-align: start; background: #fff; border: 1.5px solid #E6DED2; border-radius: 24px; padding: 8px; text-align: start; display: flex; flex-direction: column; gap: 8px; cursor: pointer; text-decoration: none; color: inherit; box-shadow: none; }
        .pic { display: block; position: relative; aspect-ratio: 1 / 0.7; border-radius: 18px; background: #F1EAE0 center / cover no-repeat; }
        .badge { position: absolute; top: 10px; right: 10px; background: #fff; border-radius: 999px; padding: 4px 10px; font-size: 13px; font-weight: 700; color: var(--blueDark); }
        .cbody { display: grid; gap: 4px; padding: 0 6px 6px; }
        .cname { font-size: 17px; font-weight: 700; }
        .cmeta { font-size: 14px; color: var(--muted); display: flex; gap: 10px; flex-wrap: wrap; }
        .skeleton { aspect-ratio: 1 / 0.85; border-radius: 24px; background: linear-gradient(90deg, #F1EAE0, #FAF6F0, #F1EAE0); background-size: 200% 100%; animation: sk 1.2s linear infinite; }
        @keyframes sk { to { background-position: -200% 0; } }
        .addPic { display: flex !important; align-items: center; justify-content: center; font-size: 48px; color: var(--orange); background: #fff; border: 3px dashed #F7B48A; }
        .empty { margin: 0; padding: 24px; background: #fff; border-radius: 22px; color: var(--muted); text-align: center; }

        .resume { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 12px 14px; border: 2px solid #FFC58F; box-shadow: none; border-radius: 20px; background: #FFF0DF; color: var(--ink); text-align: start; cursor: pointer; }
        .resumeIcon { width: 40px; height: 40px; border-radius: 50%; background: var(--blue); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 14px; flex: 0 0 auto; }
        .resumeText { flex: 1; min-width: 0; display: grid; gap: 2px; font-size: 14px; color: var(--muted); }
        .resumeText b { font-size: 16px; color: var(--ink); }
        .resumeGo { color: var(--blueDark); font-weight: 700; font-size: 15px; }

        .heroBtn:focus-visible, .q:focus-visible, .resume:focus-visible, .points:focus-visible, .card:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
        /* טלפון: הכל נכנס בגובה המסך, בלי גלילה. הכרטיסים מתכווצים לפי הגובה הפנוי */
        @media (max-width: 899px) {
          .app { height: 100dvh; overflow: hidden; }
          .screen { height: 100dvh; overflow: hidden; gap: 10px; padding: calc(12px + env(safe-area-inset-top, 0px)) 18px calc(96px + env(safe-area-inset-bottom, 0px)); }
          .hello { font-size: 18px; }
          .points { min-height: 40px; }
          .resume { min-height: 0; padding: 8px 12px; flex: 0 0 auto; }
          .resumeIcon { width: 34px; height: 34px; }
          .sectionTitle { margin: 0; font-size: 18px; }
          .advSection { flex: 1.5 1 0; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
          .placeSection { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
          .cards, .placeRow { flex: 1 1 0; min-height: 0; padding-top: 2px; padding-bottom: 2px; align-items: stretch; }
          .card { flex: 0 0 72%; gap: 6px; min-height: 0; }
          .pic { aspect-ratio: auto; flex: 1 1 0; min-height: 0; }
          .cbody { gap: 2px; padding: 0 6px 4px; }
          .cname { font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .cmeta { font-size: 13px; flex-wrap: nowrap; overflow: hidden; white-space: nowrap; }
          .skeleton { aspect-ratio: auto; }
          .placeCard { min-height: 0; grid-template-rows: minmax(0, 1fr) auto auto auto; gap: 2px; padding: 6px; }
          .placePic { aspect-ratio: auto; min-height: 0; }
          .placeName { font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .placeMeta { font-size: 12px; padding: 0 4px 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .empty { padding: 16px; }
        }
        @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } .heroBtn:active { transform: none; } }
        /* מחשב */
        @media (min-width: 900px) {
          .screen { max-width: 1100px; padding: 36px 32px 8px; }
          .hero { padding: 32px 36px; }
          .heroTitle { font-size: 34px; }
          .heroBird { width: 170px; }
          .quick { max-width: 640px; }
          .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); overflow: visible; padding: 4px 0 10px; margin: 0; gap: 20px; }
          .card { flex: none; max-width: none; transition: transform .15s ease, box-shadow .15s ease; }
          .card:hover { transform: translateY(-3px); box-shadow: 0 14px 30px rgba(18,50,74,.12); }
          .placeRow { margin: 0; padding: 4px 0 10px; gap: 18px; }
          .placeRow .placeCard { flex: 0 0 220px; }
        }
      `}</style>
    </div>
  );
}

// פרטי מקום מומלץ – בחלון מלמטה, עם "הרפתקה סביב המקום הזה"
function PlaceSheet({ id, onClose, onGo }) {
  const [place, setPlace] = useState(null);
  useEffect(() => {
    fetch(`/api/places?id=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then(setPlace)
      .catch(() => setPlace({ error: 'לא הצלחנו לטעון' }));
  }, [id]);
  return (
    <div role="dialog" aria-modal="true" aria-label={place?.name || 'פרטי המקום'} dir="rtl" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(18,50,74,.45)', zIndex: 3000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', width: '100%', maxWidth: 520, maxHeight: '88dvh', overflowY: 'auto', borderRadius: '28px 28px 0 0', padding: '12px 18px calc(20px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 12, fontFamily: '"Rubik", system-ui, sans-serif', color: '#1F2A33' }}>
        <div style={{ width: 44, height: 5, borderRadius: 3, background: '#D5DFEB', justifySelf: 'center' }} aria-hidden="true" />
        {!place ? (
          <p style={{ textAlign: 'center', color: '#55687A' }}>טוען...</p>
        ) : place.error ? (
          <p style={{ textAlign: 'center', color: '#55687A' }}>{place.error}</p>
        ) : (
          <>
            {place.image ? <div style={{ height: 190, borderRadius: 20, background: `#DDF0F7 url(${thumb(place.image, 828)}) center/cover` }} /> : null}
            <h2 style={{ margin: 0, fontSize: 22 }}>{place.name}</h2>
            <p style={{ margin: 0, color: '#55687A' }}>
              {place.type} · {place.region}
              {place.visitMinutes ? ` · כ-${formatMinutes(place.visitMinutes)} במקום` : ''}
            </p>
            <PlaceInfo place={place} showSpot />
            <button type="button" onClick={() => onGo(place.id)} style={{ minHeight: 52, border: 0, borderRadius: 18, background: '#E8782A', color: '#fff', boxShadow: 'none', fontWeight: 900, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit', boxShadow: 'none' }}>
              יוצאים להרפתקה ב{place.region || 'אזור הזה'}
            </button>
          </>
        )}
        <button type="button" onClick={onClose} style={{ minHeight: 48, border: '2px solid #E4ECF2', borderRadius: 16, background: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33' }}>
          סגירה
        </button>
      </div>
    </div>
  );
}
