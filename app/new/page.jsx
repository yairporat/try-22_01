'use client';

// "הרפתקאה חדשה": הכפתור העגול בסרגל התחתון.
// בוחרים "הפתע אותי" או "התאמה אישית" (אזור, משך, סגנון ההרפתקה), מאיפה יוצאים ומתי – ומקבלים הרפתקה.
// אפשר להגיע לכאן עם בחירות מוכנות: /new?region=גולן&duration=חצי יום&style=ברגוע&mode=custom

import OneAdventure from '../../components/OneAdventure';
import ProfileButton from '../../components/ProfileButton';
import { chirp } from '../../lib/chirp';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '../../lib/slideRouter';
import { REGIONS, DURATIONS, STYLES, PICK_TYPES, styleFrom, normalizeDuration } from '../../lib/adventure';
import { loadProfile, loadWallet, restoreProfile } from '../../lib/profile';
import { loadVisited } from '../../lib/visited';
import Icon from '../../components/Icon';
import WheelPicker from '../../components/WheelPicker';
import { originLabel } from '../../lib/origin';
import { AREAS, areaOf, isArea, normalizeRegion } from '../../lib/regions';
import { israelToday } from '../../lib/traffic';
import OriginPicker from '../../components/OriginPicker';
import EndPicker from '../../components/EndPicker';
import TabBar from '../../components/TabBar';
import { T, useSite } from '../../components/Site';

const AREA_ICON = { צפון: 'mountain', מרכז: 'waves', דרום: 'dune' };
// הגלגלות: 30 הימים הקרובים, ושעות (ביום של היום – גם "עכשיו", ורק שעות שעוד לא עברו)
const DAY = 24 * 60 * 60 * 1000;
const dayLabel = (iso) => {
  const t = israelToday();
  if (iso === t) return 'היום';
  if (iso === new Date(new Date(`${t}T12:00:00`).getTime() + DAY).toISOString().slice(0, 10)) return 'מחר';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' });
};
const DATE_ITEMS = () => {
  const t = new Date(`${israelToday()}T12:00:00`).getTime();
  return Array.from({ length: 30 }, (_, i) => {
    const iso = new Date(t + i * DAY).toISOString().slice(0, 10);
    return { value: iso, label: dayLabel(iso) };
  });
};
const timeItems = (date) => {
  const today = date === israelToday();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const list = TIMES.filter((x) => !today || Number(x.slice(0, 2)) * 60 + Number(x.slice(3)) > nowMin).map((x) => ({ value: x, label: x }));
  return [{ value: '', label: today ? 'עכשיו' : 'בבוקר (08:00)' }, ...list];
};
const whenLabel = (date, depart) => {
  const today = date === israelToday();
  if (today && !depart) return 'עכשיו';
  return `${dayLabel(date)} · ${depart || '08:00'}`;
};
const TIMES = [];
for (let m = 5 * 60; m <= 18 * 60; m += 30) TIMES.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`);

export default function NewAdventurePage() {
  return (
    <Suspense>
      <OneAdventure redirect>
        <NewAdventure />
      </OneAdventure>
    </Suspense>
  );
}

function NewAdventure() {
  const [meInitial, setMeInitial] = useState(''); // האות הראשונה של השם – בעיגול ההגדרות
  const [meName, setMeName] = useState(''); // שם המשתמש – ל"ברוך שובך"
  useEffect(() => {
    const p = loadProfile();
    setMeName(p?.username || p?.name || '');
  }, []);
  const [hud, setHud] = useState(null); // הנקודות שלי ומספר המקומות שביקרתי – בראש המסך
  const [whenOpen, setWhenOpen] = useState(false); // בחירת יום ושעה
  const [routeOpen, setRouteOpen] = useState(false); // בחירת נקודת יציאה וסיום
  const [originText, setOriginText] = useState('המיקום שלי');
  useEffect(() => setOriginText(originLabel()), []); // תמונה אמיתית של מקום מומלץ, לראש המסך
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useSite();
  const [mode, setMode] = useState(null);
  const [region, setRegion] = useState(''); // אזור מדויק, או רק צפון / מרכז / דרום
  const [area, setArea] = useState(''); // צפון / מרכז / דרום
  const [duration, setDuration] = useState('');
  const [style, setStyle] = useState(''); // סגנון ההרפתקה
  const [types, setTypes] = useState([]); // מה בא לכם: מעיין / תצפית / מסלול (ריק = הכל)
  const [depart, setDepart] = useState('');
  const [date, setDate] = useState(() => israelToday()); // תאריך היציאה – ברירת מחדל היום
  const [newOnly, setNewOnly] = useState(true); // רק מקומות שעוד לא ביקרתי בהם
  const [end, setEnd] = useState(null); // נקודת סיום אחרת (טיול בכיוון אחד). null = חוזרים לנקודת היציאה
  // שלב אחרי שלב: בהתחלה רק "הפתע אותי" / "התאמה אישית", וכל בחירה פותחת את השורה הבאה
  const [anyDuration, setAnyDuration] = useState(false); // "הפתע אותי": "לא משנה" במשך
  const [originDone, setOriginDone] = useState(false); // אישרו מאיפה יוצאים
  const [whenDone, setWhenDone] = useState(false); // אישרו מתי יוצאים
  const [hop, setHop] = useState(false); // הציפור קופצת אחרי לחיצה

  useEffect(() => {
    restoreProfile().then((p) => {
      if (!p) router.replace('/welcome');
      else {
        // נרשמו אבל סגרו לפני שעברו את דפי ההסבר והסיור – ממשיכים משם
        let wait = false;
        try {
          wait = localStorage.getItem('thv-tour-wait') === '1';
        } catch {}
        if (wait) router.replace('/intro');
      }
      if (p) setMeInitial((p.name || '').trim().charAt(0));
      setHud({ coins: loadWallet().coins || 0, places: Object.keys(loadVisited()).length, name: (p?.name || '').trim().split(' ')[0] });
    });
    // בחירות שהגיעו בקישור (מאזור במסך הבית, או "בחירה אחרת")
    const r = normalizeRegion(params.get('region'));
    const d = normalizeDuration(params.get('duration'));
    const st = styleFrom(params.get('style'), params.get('level'));
    const m = params.get('mode');
    if (REGIONS.includes(r)) {
      setRegion(r);
      setArea(areaOf(r) || '');
    } else if (isArea(r)) {
      setRegion(r);
      setArea(r);
    }
    if (DURATIONS.includes(d)) setDuration(d);
    if (st) setStyle(st);
    const ty = (params.get('types') || '').split(',').filter((x) => PICK_TYPES.includes(x));
    if (ty.length) setTypes(ty);
    else {
      // בלי בחירה קודמת – מסמנים את סוגי המקומות שהמשתמש אוהב (מההרשמה)
      const likes = (loadProfile()?.likes || []).filter((x) => PICK_TYPES.includes(x));
      if (likes.length && likes.length < PICK_TYPES.length) setTypes(likes);
    }
    if (m === 'surprise') setMode('surprise');
    else if (m === 'custom' || r) setMode('custom');
    if (m || r) {
      // הגיעו עם בחירות מוכנות ("בחירה אחרת") – פותחים את כל השורות
      setAnyDuration(true);
      setOriginDone(true);
      setWhenDone(true);
    }
    if (/^\d{2}:\d{2}$/.test(params.get('depart') || '')) setDepart(params.get('depart'));
    if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') && params.get('date') >= israelToday()) setDate(params.get('date'));
    if (params.get('newOnly') === '0') setNewOnly(false);
    const el = Number(params.get('elat'));
    const eg = Number(params.get('elng'));
    if (params.get('elat') && Number.isFinite(el) && Number.isFinite(eg)) setEnd({ lat: el, lng: eg, label: params.get('elabel') || 'נקודת הסיום' });
  }, [params, router]);

  // מעבר בין "הפתע אותי" ל"התאמה אישית" – השלבים מתחילים מהתחלה.
  // מאיפה ומתי יוצאים נשמרים: כשמגיעים שוב לשלב הזה – הפרטים שכבר בחרתם כבר שם (ומסומנים כמוכנים)
  function pickMode(m) {
    if (m === mode) return;
    setMode(m);
    setDuration('');
    setAnyDuration(false);
    setArea('');
    setRegion('');
    setStyle('');
  }

  // מה כבר מוצג (כל שורה נפתחת רק אחרי שענו על הקודמת)
  const customArea = Boolean(region || end);
  const showOrigin = mode === 'surprise' ? Boolean(duration || anyDuration) : mode === 'custom' && customArea && Boolean(duration) && Boolean(style);
  const showWhen = showOrigin && originDone;
  const showFind = showWhen && whenDone;
  // פס ההתקדמות למעלה: כל שלב שהושלם נצבע בירוק
  const STEP_NAMES = mode === 'custom' ? ['איך בוחרים', 'אזור', 'משך', 'סגנון', 'מאיפה יוצאים', 'מתי יוצאים'] : ['איך בוחרים', 'משך', 'מאיפה יוצאים', 'מתי יוצאים'];
  const stepsDone =
    mode === 'custom'
      ? [true, customArea, Boolean(duration), Boolean(style), showOrigin && originDone, showWhen && whenDone]
      : [Boolean(mode), Boolean(duration || anyDuration), showOrigin && originDone, showWhen && whenDone];
  const doneCount = stepsDone.filter(Boolean).length;
  const left = STEP_NAMES.length - doneCount;
  const stage = !mode ? 0 : !showOrigin ? 1 + (mode === 'custom' ? (customArea ? 1 : 0) + (duration ? 1 : 0) : 0) : !showWhen ? 5 : !showFind ? 6 : 7;
  // שורה חדשה נפתחה – גוללים אליה בעדינות
  const revealCount = useRef(0);
  useEffect(() => {
    if (!stage) return;
    const t = setTimeout(() => {
      const els = document.querySelectorAll('.reveal');
      // גוללים לשורה הראשונה מבין אלה שנפתחו עכשיו (שלא תדלג על שורה)
      const el = els[Math.min(revealCount.current, els.length - 1)];
      const lastEl = els[els.length - 1];
      revealCount.current = els.length;
      if (!el) return;
      // גוללים רק כמה שצריך כדי שהשורה החדשה תיראה כולה מעל כפתור "מצאו לי מסלול" – בלי להשאיר חלל למטה
      const top = el.getBoundingClientRect().top;
      const bottom = lastEl.getBoundingClientRect().bottom;
      const bar = document.querySelector('.findBar');
      const visibleBottom = window.innerHeight - (bar ? bar.offsetHeight + (parseFloat(getComputedStyle(bar).bottom) || 84) : 174);
      let by = bottom - visibleBottom + 8;
      if (top - by < 16) by = top - 16; // שורה גבוהה מהמסך: קודם רואים את ההתחלה שלה
      if (by > 4) window.scrollBy({ top: by, behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(t);
  }, [stage]);

  // נקודת סיום אחרת: לא בוחרים אזור – התחנות לאורך הדרך
  const ready = mode === 'surprise' || (mode === 'custom' && (region || end) && duration && style);

  function find() {
    if (!ready) return;
    const q = new URLSearchParams({ mode });
    if (mode === 'custom') {
      if (region && !end) q.set('region', region);
      q.set('duration', duration);
      q.set('style', style);
      if (types.length) q.set('types', types.join(','));
    } else if (duration) q.set('duration', duration); // "הפתע אותי" עם משך (לא חובה)
    if (depart) q.set('depart', depart);
    if (date && date !== israelToday()) q.set('date', date);
    if (newOnly) q.set('newOnly', '1');
    if (end) {
      q.set('elat', end.lat.toFixed(5));
      q.set('elng', end.lng.toFixed(5));
      q.set('elabel', end.label);
    }
    q.set('t', Date.now().toString(36)); // כל לחיצה – הרפתקה חדשה (רענון של העמוד שומר את אותה אחת)
    router.push(`/adventure?${q.toString()}`);
  }

  const chips = (list, value, set) =>
    list.map((label) => (
      <button key={label} type="button" className={`chip${value === label ? ' on' : ''}`} aria-pressed={value === label} onClick={() => set(label)}>
        {label}
      </button>
    ));

  return (
    <div dir="rtl" className="app">
      <main className={`screen thv-page${mode ? '' : ' start'}`}>
        {/* למעלה: תמונה אמיתית של אחד המקומות (מתחלפת), השם, הנקודות והפרופיל, והכותרת */}
        <header className="birdHead">
          <div className="topRow">
            {/* ימין למעלה: הפרופיל ו"ברוך שובך" עם שם המשתמש */}
            <ProfileButton size={38} />
            <span className="welcome">
              <small>ברוך שובך</small>
              <b>{meName || 'מטייל/ת'}</b>
            </span>
            {hud ? (
              <span className="hudText" title="המטבעות שלי">
                <img src="/coin.png" alt="" />
                {hud.coins.toLocaleString('he-IL')}
              </span>
            ) : null}
          </div>
          {/* הפניקס מנפנף בכנפיים פתוחות (מתוך הסרטון): גיליון של 20 תמונות שמוחלפות ב-CSS – בלי הבזקים ובלי כנפיים חתוכות */}
          <div className="flyer">
            {/* לחיצה על הציפור – ציוץ וקפיצה קטנה */}
            <button
              type="button"
              className={`phxBtn${hop ? ' hop' : ''}`}
              aria-label="ציוץ של הפניקס"
              onClick={() => {
                chirp();
                setHop(false);
                requestAnimationFrame(() => setHop(true));
              }}
              onAnimationEnd={(e) => e.animationName === 'thvHop' && setHop(false)}
            >
              <span className="phxSprite" />
            </button>
          </div>
          <T k="new.title" as="h1" className="q" />
        </header>
        <section className="hero">

          {/* באיזה שלב אנחנו וכמה נשאר עד שיוצאים */}

          {/* "הפתע אותי" / "התאמה אישית" – מתג אחד */}
          <div className="seg" role="radiogroup" aria-label="איך בוחרים">
            <button type="button" role="radio" className={`segBtn${mode === 'surprise' ? ' on' : ''}`} aria-checked={mode === 'surprise'} onClick={() => pickMode('surprise')}>
              <T k="new.surprise" />
            </button>
            <button type="button" role="radio" className={`segBtn${mode === 'custom' ? ' on' : ''}`} aria-checked={mode === 'custom'} onClick={() => pickMode('custom')}>
              <T k="new.custom" />
            </button>
          </div>

          {mode === 'surprise' && (
            <div className="panel reveal">
              <div className="group">
                <span className="label">כמה זמן יש לכם?</span>
                <div className="three">
                  {DURATIONS.map((label) => (
                    <button
                      key={label}
                      type="button"
                      className={`chip${duration === label ? ' on' : ''}`}
                      aria-pressed={duration === label}
                      onClick={() => {
                        setDuration(duration === label ? '' : label);
                        setAnyDuration(false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`chip any${anyDuration && !duration ? ' on' : ''}`}
                  aria-pressed={anyDuration && !duration}
                  onClick={() => {
                    setDuration('');
                    setAnyDuration(true);
                  }}
                >
                  לא משנה
                </button>
              </div>
            </div>
          )}

          {mode === 'custom' && (
            <div className="panel reveal">
              <div className="group">
                <span className="label">אזור</span>
                {end ? (
                  <p style={{ margin: 0, fontSize: 14, color: '#3A4658' }}>התחנות יהיו לאורך הדרך עד {end.label} – בלי סטייה גדולה ממנה.</p>
                ) : (
                  <>
                    {/* קודם צפון / מרכז / דרום, ואז אפשר (לא חובה) לדייק לאזור */}
                    <div className="three">
                      {Object.keys(AREAS).map((a) => (
                        <button
                          key={a}
                          type="button"
                          className={`chip area${area === a ? ' on' : ''}`}
                          aria-pressed={area === a}
                          onClick={() => {
                            setArea(a);
                            setRegion(a);
                          }}
                        >
                          <Icon name={AREA_ICON[a]} size={28} stroke={1.8} />
                          {a}
                        </button>
                      ))}
                    </div>
                    {area ? (
                      <div className="subAreas">
                        <span className="subLabel">רוצים לדייק? (לא חובה)</span>
                        <div className="wrap">
                          <button type="button" className={`chip sub${region === area ? ' on' : ''}`} aria-pressed={region === area} onClick={() => setRegion(area)}>
                            כל ה{area}
                          </button>
                          {AREAS[area].map((r) => (
                            <button key={r} type="button" className={`chip sub${region === r ? ' on' : ''}`} aria-pressed={region === r} onClick={() => setRegion(r)}>
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
              {customArea ? (
                <div className="group reveal">
                  <span className="label">משך</span>
                  <div className="three">{chips(DURATIONS, duration, setDuration)}</div>
                </div>
              ) : null}
              {customArea && duration ? (
                <div className="group reveal">
                  <span className="label">סגנון ההרפתקה</span>
                  <div className="three">{chips(STYLES, style, setStyle)}</div>
                </div>
              ) : null}
              {showOrigin ? (
              <div className="group reveal">
                <span className="label">מה בא לכם? (אפשר לסמן כמה. בלי סימון – הכל)</span>
                <div className="three">
                  {PICK_TYPES.map((t) => {
                    const on = types.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        className={`chip check${on ? ' on' : ''}`}
                        onClick={() => setTypes(on ? types.filter((x) => x !== t) : [...types, t])}
                      >
                        <span className="box" aria-hidden="true">{on ? '✓' : ''}</span>
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
              ) : null}
            </div>
          )}

          {/* מאיפה יוצאים ואיפה מסיימים – כפתור אחד. לחיצה פותחת את שתי הבחירות */}
          {showOrigin ? (
          <div className="whenCard reveal">
            <span className="label">מאיפה יוצאים?</span>
            <button type="button" className="whenBtn" onClick={() => setRouteOpen(true)} aria-haspopup="dialog">
              <Icon name="route" size={18} style={{ color: 'var(--or-ink)' }} />
              <span>
                {originText}
                {end ? ` ← ${end.label}` : ' · הלוך-חזור'}
              </span>
            </button>
            {!originDone ? (
              <button type="button" className="okBtn" onClick={() => setOriginDone(true)}>
                <Icon name="check" size={20} stroke={2.6} />
                כן, יוצאים מכאן
              </button>
            ) : null}
          </div>
          ) : null}
          {routeOpen ? (
            <div className="sheetBack" onClick={() => setRouteOpen(false)}>
              <div className="sheet" role="dialog" aria-modal="true" aria-label="נקודת יציאה וסיום" onClick={(e) => e.stopPropagation()}>
                <div className="grip" aria-hidden="true" />
                <b className="sheetTitle">מאיפה יוצאים ולאן חוזרים?</b>
                <div className="routeCard">
                  <OriginPicker onChange={(c) => setOriginText(originLabel(c))} />
                  <EndPicker value={end} onChange={setEnd} />
                </div>
                <button
                  type="button"
                  className="find ready"
                  onClick={() => {
                    setRouteOpen(false);
                    setOriginDone(true);
                  }}
                >
                  אישור
                </button>
              </div>
            </div>
          ) : null}

          {/* מתי יוצאים: כפתור אחד ("עכשיו"). לחיצה פותחת שתי גלגלות – תאריך ושעה */}
          {showWhen ? (
          <div className="whenCard reveal">
            <span className="label">מתי יוצאים?</span>
            <button type="button" className="whenBtn" onClick={() => setWhenOpen(true)} aria-haspopup="dialog">
              <Icon name="clock" size={18} style={{ color: 'var(--or-ink)' }} />
              <span>{whenLabel(date, depart)}</span>
            </button>
            {!whenDone ? (
              <button type="button" className="okBtn" onClick={() => setWhenDone(true)}>
                <Icon name="check" size={20} stroke={2.6} />
                כן, יוצאים {whenLabel(date, depart) === 'עכשיו' ? 'עכשיו' : 'בזמן הזה'}
              </button>
            ) : null}
          </div>
          ) : null}
          {whenOpen ? (
            <div className="sheetBack" onClick={() => setWhenOpen(false)}>
              <div className="sheet" role="dialog" aria-modal="true" aria-label="מתי יוצאים" onClick={(e) => e.stopPropagation()}>
                <div className="grip" aria-hidden="true" />
                <b className="sheetTitle">מתי יוצאים?</b>
                <div className="wheels">
                  <WheelPicker label="תאריך" items={DATE_ITEMS()} value={date} onChange={(v) => setDate(v)} />
                  <WheelPicker label="שעה" items={timeItems(date)} value={depart} onChange={(v) => setDepart(v)} />
                </div>
                <button
                  type="button"
                  className="find ready"
                  onClick={() => {
                    setWhenOpen(false);
                    setWhenDone(true);
                  }}
                >
                  אישור
                </button>
              </div>
            </div>
          ) : null}

          {showFind ? (
            <label className="newOnly reveal">
              <input type="checkbox" checked={newOnly} onChange={(e) => setNewOnly(e.target.checked)} />
              <T k="new.newOnly" />
            </label>
          ) : null}

          {/* הכפתור הוא גם פס ההתקדמות: מתמלא בכתום בכל שלב, ונפתח ללחיצה כשהכל מוכן.
              נשאר תמיד בתחתית המסך (מעל סרגל הלשוניות) */}
          {mode ? (
            <div className="findBar">
              <button
                type="button"
                className={`find main${showFind && ready ? ' ready' : ''}`}
                disabled={!(showFind && ready)}
                onClick={find}
                aria-label={showFind && ready ? t('new.find') : `${t('new.find')} – עוד ${left} ${left === 1 ? 'שלב' : 'שלבים'}`}
              >
                <span className="findFill" style={{ width: `${(doneCount / STEP_NAMES.length) * 100}%` }} aria-hidden="true" />
                <span className="findText">{t('new.find')}</span>
              </button>
            </div>
          ) : null}
        </section>
      </main>

      <TabBar active="new" />

      <style>{`
        :root { --ink:#1F2A33; --muted:#7A6E60; --line:#E6DED2; --or:#E8782A; --or-dark:#C9621A; --or-pale:#FFF4EA; --or-ink:#B4561B; }
        html, body { margin: 0; background: #fff; color: var(--ink); }
        button, select, input { font: inherit; color: inherit; }
        /* שמיים בהירים: תכלת למעלה שמתבהר ללבן, עם עננים */
        .app { min-height: 100dvh; font-family: "Rubik", system-ui, -apple-system, sans-serif; background: #FBF8F3; }
        .screen { max-width: 480px; margin: 0 auto; padding: 0 18px 120px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; }
        .birdHead { margin: 0 -18px; padding: calc(12px + env(safe-area-inset-top, 0px)) 18px 4px; display: grid; gap: 2px; }
        .topRow { display: flex; align-items: center; gap: 10px; color: var(--ink); }
        .brand { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; font-size: 12px; letter-spacing: .06em; white-space: nowrap; color: #7A6E60; }
        .brand img { width: 22px; height: 22px; object-fit: contain; }
        .welcome { flex: 1; min-width: 0; display: grid; line-height: 1.15; }
        .welcome small { font-size: 12px; color: #7A6E60; }
        .welcome b { font-size: 16px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .hudText { margin-inline-start: auto; display: inline-flex; align-items: center; gap: 5px; font-size: 14px; font-weight: 700; }
        .hudText img { width: 22px; height: 22px; }
        .meDot { width: 36px; height: 36px; border-radius: 50%; border: 1.5px solid var(--line); background: #fff; color: var(--ink); font-size: 15px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; }
        .q { margin: 0; text-align: center; font-size: 28px; font-weight: 800; line-height: 1.1; }
        /* הפניקס: מרחף למעלה-למטה, הכנפיים מנפנפות סביב הכתפיים */
        /* הפס נשאר למעלה כל הזמן, גם כשגוללים */
        .steps { position: sticky; top: 0; z-index: 30; display: grid; gap: 7px; margin: 0 -18px; padding: calc(10px + env(safe-area-inset-top, 0px)) 18px 10px; background: rgba(251, 248, 243, .94); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
        .stepsBar { display: flex; gap: 5px; }
        .stepSeg { flex: 1; height: 8px; border-radius: 99px; background: #E9E2D7; transition: background .35s; }
        .stepSeg.now { background: #F3D9BF; }
        .stepSeg.done { background: #3FAE5A; }
        .reveal { animation: thvReveal .35s ease-out both; }
        @keyframes thvReveal { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .reveal { animation: none; } }
        /* "כן, יוצאים מכאן": כפתור כתום מלא ובולט, שברור שצריך ללחוץ עליו כדי להתקדם */
        .okBtn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 52px; margin-top: 4px; border: 0; border-radius: 14px; background: var(--or); color: #fff; font: inherit; font-size: 17px; font-weight: 800; cursor: pointer; box-shadow: 0 4px 0 var(--or-dark), 0 6px 14px rgba(232,120,42,.35); animation: okPulse 1.8s ease-in-out infinite; }
        .okBtn:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--or-dark); animation: none; }
        .okBtn:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        @keyframes okPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.03); } }
        @media (prefers-reduced-motion: reduce) { .okBtn { animation: none; } }
        .okLink { justify-self: center; border: 0; background: none; color: var(--or-ink, #B4561B); font: inherit; font-size: 14px; font-weight: 700; padding: 6px 10px; cursor: pointer; }
        .chip.any { margin-top: 8px; width: 100%; }
        .flyer { display: flex; justify-content: center; height: 196px; padding-top: 4px; }
        .phxBtn { border: 0; padding: 0; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
        .phxBtn.hop { animation: thvHop .45s ease-out; }
        @keyframes thvHop { 0% { transform: translateY(0) scale(1); } 35% { transform: translateY(-14px) scale(1.06); } 100% { transform: translateY(0) scale(1); } }
        .phxSprite { display: block; width: 240px; height: 164px; background: url(/bird/home-hover.webp) 0 0 / 4800px 164px no-repeat; animation: thvHomeFlap .833s steps(20) infinite, thvHoverY 2.4s ease-in-out infinite; }
        @keyframes thvHomeFlap { to { background-position: -4800px 0; } }
        @keyframes thvHoverY { 0%, 100% { translate: 0 2px; } 50% { translate: 0 -5px; } }
        @media (prefers-reduced-motion: reduce) { .phxSprite { animation: none; } }
        .routeCard { display: grid; gap: 0; background: #fff; border: 1.5px solid var(--line); border-radius: 16px; padding: 4px 6px; }
        .routeCard > * { margin: 0 !important; }
        .routeCard > * + * { border-top: 1px solid var(--line); }
        .seg { display: flex; gap: 10px; }
        /* שני כפתורים עם מסגרת כתומה; הנבחר מלא בכתום */
        .segBtn { flex: 1; border: 2.5px solid var(--or); background: #fff; border-radius: 16px; padding: 16px 0; font-weight: 800; font-size: 17px; color: var(--or-ink); cursor: pointer; }
        .segBtn.on { background: var(--or); color: #fff; box-shadow: 0 2px 8px rgba(232,120,42,.35); }
        .segBtn:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        .whenCard { display: grid; gap: 6px; }
        .whenCard > .label { font-size: 13px; font-weight: 600; }
        /* הבחירות בתוך "הפתע אותי" / "התאמה אישית" (משך, סגנון...) – פחות בולטות מהמתג */
        .hero .panel { background: transparent; border: 0; padding: 0; }
        .hero .panel .chip { min-height: 38px; padding: 6px 8px; font-size: 13px; font-weight: 600; border-width: 1px; color: #5E5347; }
        .hero .panel .chip.on { color: var(--or-ink); font-weight: 700; }
        .hero .panel .label { font-size: 13px; font-weight: 600; }
        .whenBtn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--line); background: #fff; border-radius: 12px; padding: 10px 12px; font-size: 14px; font-weight: 600; color: #5E5347; cursor: pointer; }
        .sheetBack { position: fixed; inset: 0; z-index: 3000; background: rgba(20,20,20,.35); display: flex; align-items: flex-end; justify-content: center; }
        .sheet { width: 100%; max-width: 480px; background: #fff; border-radius: 22px 22px 0 0; padding: 10px 16px calc(16px + env(safe-area-inset-bottom, 0px)); display: grid; gap: 10px; box-sizing: border-box; }
        .grip { width: 40px; height: 5px; border-radius: 9px; background: #E2DACE; margin: 0 auto 4px; }
        .sheetTitle { text-align: center; font-size: 17px; }
        .wheels { display: flex; gap: 8px; direction: rtl; }
        .q { margin: 0; font-size: 32px; font-weight: 800; line-height: 1.08; text-wrap: balance; }
        .hero { display: flex; flex-direction: column; gap: 14px; }
        /* מסך הפתיחה (עוד לא בחרו): הציפור, הכותרת והכפתורים באמצע הגובה – בלי חלל ריק למטה */
        .screen.start { min-height: 100dvh; }
        .screen.start .birdHead { flex: 1 1 auto; display: flex; flex-direction: column; }
        .screen.start .flyer { margin-top: auto; }
        .screen.start .hero { flex: 1 1 auto; }
        .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .tile { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 8px; border-radius: 16px; font-size: 16px; font-weight: 700; cursor: pointer; min-height: 78px; border: 1.5px solid var(--line); background: #fff; color: var(--ink); box-shadow: none; }
        .tile.on { background: var(--or-pale); border-color: var(--or); color: var(--or-ink); box-shadow: none; }
        .tile:active, .chip:active { transform: scale(.98); }
        .note { margin: 0; font-size: 13px; color: var(--muted); text-align: center; font-weight: 600; }
        .panel { display: flex; flex-direction: column; gap: 14px; background: #fff; border-radius: 18px; padding: 14px; border: 1.5px solid var(--line); box-shadow: none; animation: open .2s ease-out; }
        @keyframes open { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        .group, .depart { display: flex; flex-direction: column; gap: 8px; }
        .depart { background: #fff; border-radius: 18px; padding: 14px; border: 1.5px solid var(--line); box-shadow: none; }
        .label { font-size: 14px; font-weight: 700; color: var(--muted); }
        .wrap { display: flex; flex-wrap: wrap; gap: 8px; }
        .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
        .four { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
        .dateIn { width: 100%; box-sizing: border-box; text-align: center; font-weight: 800; min-height: 46px; }
        .subAreas { display: grid; gap: 8px; margin-top: 10px; padding: 10px; border-radius: 16px; background: #F4EFE7; animation: thvIn .25s ease-out; }
        .subLabel { font-size: 13px; font-weight: 800; color: #6B859A; }
        .chip.sub { font-size: 14px; min-height: 40px; }
        @keyframes thvIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
        .departRow { display: grid; grid-template-columns: 1fr 1.4fr; gap: 8px; }
        .chip { border: 1.5px solid var(--line); background: #fff; color: var(--ink); border-radius: 14px; padding: 8px 10px; font-size: 14px; font-weight: 800; cursor: pointer; min-height: 42px; box-shadow: none; }
        .chip.on { border-color: var(--or); background: var(--or-pale); color: var(--or-ink); box-shadow: none; }
        .chip.area { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 16px; min-height: 76px; justify-content: center; }
                .chip.sel { appearance: none; text-align: center; }
        .chip.check { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
        .chip .box { width: 16px; height: 16px; border-radius: 5px; border: 2px solid #A9BCCB; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; line-height: 1; }
        .chip.on .box { border-color: var(--or); background: var(--or); color: #fff; }
        .small { font-size: 12px; color: var(--muted); }
        .newOnly { display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 800; color: var(--ink); cursor: pointer; background: #fff; border: 1.5px solid var(--line); box-shadow: none; border-radius: 18px; padding: 12px 14px; }
        .newOnly input { width: 22px; height: 22px; accent-color: var(--or); }
        .find { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 58px; border: none; border-radius: 14px; font-size: 18px; font-weight: 700; letter-spacing: .02em; color: #6B6157; background: #EAE3D8; cursor: not-allowed; font-family: inherit; }
        .findFill { position: absolute; inset-block: 0; inset-inline-start: 0; background: #F4A261; transition: width .5s ease; }
        .findText { position: relative; z-index: 1; }
        .find:not(.ready) .findText { color: #1F2A33; mix-blend-mode: normal; }
        /* כשיש מעט שורות הכפתור יושב בתחתית המסך, ולא נוצר מתחתיו חלל */
        .screen { min-height: 100dvh; }
        .screen:not(.start) { padding-bottom: calc(84px + env(safe-area-inset-bottom)); }
        .hero { flex: 1 1 auto; }
        .findBar { margin-top: auto !important; position: sticky; bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 20; margin: 0 -18px; padding: 16px 18px 12px; background: linear-gradient(to top, #FBF8F3 70%, rgba(251,248,243,0)); }
        .find.ready { cursor: pointer; background: #E8782A; color: #fff; box-shadow: none; }
        .find.ready .findText { color: #fff; }
        .find.ready:active { transform: scale(.99); }
        /* "מצאו לי מסלול" – הכפתור הראשי של המסך: גדול, עם עומק, ופועם כשאפשר ללחוץ */
        .find.main { min-height: 66px; border-radius: 18px; font-size: 21px; font-weight: 900; border: 2.5px solid #F0C49F; }
        .find.main.ready { border-color: var(--or); background: linear-gradient(180deg, #F28C3E, #E06D1C); box-shadow: 0 5px 0 var(--or-dark), 0 10px 22px rgba(232,120,42,.45); animation: okPulse 1.8s ease-in-out infinite; }
        .find.main.ready .findFill { display: none; }
        .find.main.ready:active { transform: translateY(4px); box-shadow: 0 1px 0 var(--or-dark); animation: none; }
        @media (prefers-reduced-motion: reduce) { .find.main.ready { animation: none; } }
        .arrow { width: 30px; height: 30px; border-radius: 50%; background: rgba(255,255,255,.3); display: flex; align-items: center; justify-content: center; }
        .tile:focus-visible, .chip:focus-visible, .find:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .panel { animation: none; } }
      `}</style>
    </div>
  );
}
