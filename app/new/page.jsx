'use client';

// "הרפתקאה חדשה": הכפתור העגול בסרגל התחתון.
// בוחרים "הפתע אותי" או "התאמה אישית" (אזור, משך, סגנון ההרפתקה), מאיפה יוצאים ומתי – ומקבלים הרפתקה.
// אפשר להגיע לכאן עם בחירות מוכנות: /new?region=גולן&duration=חצי יום&style=ברגוע&mode=custom

import BackButton from '../../components/BackButton';
import OneAdventure from '../../components/OneAdventure';
import ProfileButton from '../../components/ProfileButton';
import { chirp } from '../../lib/chirp';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '../../lib/slideRouter';
import { REGIONS, DURATIONS, STYLES, PICK_TYPES, styleFrom, normalizeDuration } from '../../lib/adventure';
import { loadProfile, loadWallet, restoreProfile } from '../../lib/profile';
import { loadVisited } from '../../lib/visited';
import { isGuest } from '../../lib/guest';
import { DialogX } from '../../components/DialogKeeper';
import Icon from '../../components/Icon';
import WheelPicker from '../../components/WheelPicker';
import { originLabel } from '../../lib/origin';
import { AREAS, areaOf, isArea, normalizeRegion } from '../../lib/regions';
import { israelToday } from '../../lib/traffic';
import { DATE_ITEMS, timeItems, whenLabel } from '../../lib/when';
import OriginPicker from '../../components/OriginPicker';
import EndPicker from '../../components/EndPicker';
import TabBar from '../../components/TabBar';
import { T, useSite } from '../../components/Site';
import HomeBird from '../../components/HomeBird';

const AREA_ICON = { צפון: 'mountain', מרכז: 'waves', דרום: 'dune' };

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
  const [meName, setMeName] = useState(''); // שם המשתמש – ל"ברוך שובך"
  useEffect(() => {
    const p = loadProfile();
    setMeName(p?.username || p?.name || '');
  }, []);
  const [guest, setGuest] = useState(false); // עוד לא נרשמו: בוחרים ורואים הצצה
  const [canBuild, setCanBuild] = useState(false);
  useEffect(() => setCanBuild(!isGuest() && Object.keys(loadVisited()).length > 0), []);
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
  // סעיף אחד בכל פעם: כל בחירה מצטרפת לסיכום למעלה, האפשרויות שלה נעלמות, ונפתח הסעיף הבא
  const [step, setStep] = useState('mode'); // mode / אחד הסעיפים / done
  const [resume, setResume] = useState(null); // חזרו לשנות משהו מהסיכום – אחרי הבחירה ממשיכים מכאן
  const [picked, setPicked] = useState(null); // הכפתור שנלחץ נצבע לרגע לפני שהוא מתקפל לסיכום
  const pickTimer = useRef(null);
  useEffect(() => () => clearTimeout(pickTimer.current), []);
  const [hop, setHop] = useState(false); // הציפור קופצת אחרי לחיצה

  useEffect(() => {
    restoreProfile().then((p) => {
      if (!p) {
        if (!isGuest()) return router.replace('/welcome');
        return setGuest(true);
      } else {
        // נרשמו אבל סגרו לפני שעברו את הסיור – ממשיכים משם
        let wait = false;
        try {
          wait = localStorage.getItem('thv-tour-wait') === '1';
        } catch {}
        if (wait) router.replace('/tour');
      }
      setHud({ coins: loadWallet().coins || 0, places: Object.keys(loadVisited()).length, name: (p?.name || '').trim().split(' ')[0] });
    });
    const coins = () => setHud((h) => h && { ...h, coins: loadWallet().coins || 0 });
    window.addEventListener('thv-coins', coins);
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
    // הגיעו עם בחירות מוכנות ("בחירה אחרת") – הכל כבר בסיכום, או ממשיכים מהסעיף הראשון שחסר
    const as = m === 'surprise' ? 'surprise' : m === 'custom' || r ? 'custom' : null;
    if (as) {
      setMode(as);
      const okArea = REGIONS.includes(r) || isArea(r) || params.get('elat');
      setStep(as === 'surprise' ? 'done' : !okArea ? 'area' : !DURATIONS.includes(d) ? 'duration' : !st ? 'style' : 'done');
    }
    if (/^\d{2}:\d{2}$/.test(params.get('depart') || '')) setDepart(params.get('depart'));
    if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') && params.get('date') >= israelToday()) setDate(params.get('date'));
    if (params.get('newOnly') === '0') setNewOnly(false);
    const el = Number(params.get('elat'));
    const eg = Number(params.get('elng'));
    if (params.get('elat') && Number.isFinite(el) && Number.isFinite(eg)) setEnd({ lat: el, lng: eg, label: params.get('elabel') || 'נקודת הסיום' });
    return () => window.removeEventListener('thv-coins', coins);
  }, [params, router]);

  // מאיפה, מתי (וב"הפתע אותי" גם כמה זמן) – לא שואלים: מוצגים במסך האחרון, ומשנים רק אם רוצים.
  // הסעיפים לפי הסדר. נקודת סיום אחרת – אין אזור, התחנות לאורך הדרך
  const STEPS = mode === 'custom' ? ['mode', ...(end ? [] : ['area', 'sub']), 'duration', 'style', 'types', 'done'] : ['mode', 'done'];
  const at = Math.max(0, STEPS.indexOf(step));
  const done = step === 'done';
  const next = (from = step) => {
    // שינוי של דבר אחד מהסיכום – חוזרים למקום שבו היינו (אחרי אזור עוד שואלים אם לדייק)
    if (resume && from !== 'area') {
      setStep(resume);
      setResume(null);
    } else setStep(STEPS[STEPS.indexOf(from) + 1]);
  };
  function pick(key, fn, go = next) {
    if (pickTimer.current) return;
    setPicked(key);
    pickTimer.current = setTimeout(() => {
      pickTimer.current = null;
      setPicked(null);
      fn?.();
      go();
    }, 180);
  }
  // "הפתע אותי" / "התאמה אישית": החלפה מתחילה מחדש. מאיפה ומתי יוצאים נשמרים
  function pickMode(m) {
    if (m === mode && step !== 'mode') return;
    pick(m, () => {
      setResume(null);
      if (m === mode) return;
      setMode(m);
      setDuration('');
      setArea('');
      setRegion('');
      setStyle('');
    }, () => setStep(m === 'surprise' ? 'done' : !end ? 'area' : 'duration'));
  }
  // חזרה: מהמקום שאליו חזרו לשנות – בלי לשנות כלום. אחרת – לסעיף הקודם
  const back = () => {
    if (resume) {
      if (region) setArea(areaOf(region) || region);
      setStep(resume);
      return setResume(null);
    }
    return setStep(STEPS[at - 1] === 'sub' && !area ? 'area' : STEPS[at - 1] || 'mode');
  };
  const change = (to) => {
    setResume(resume || step);
    setStep(to);
  };
  // הסיכום: כל מה שכבר נבחר, לפי הסדר
  const passed = (name) => STEPS.indexOf(resume || step) > STEPS.indexOf(name);
  const MANY = { מעיין: 'מעיינות', תצפית: 'תצפיות', מסלול: 'מסלולים' };
  const from = originText.replace(/ עכשיו$/, '');
  const fromText = from === 'המיקום שלי' ? 'יוצאים מכאן' : `יוצאים מ${from}`;
  const summary = !mode || step === 'mode'
    ? []
    : [
        mode === 'custom' && !end && region && passed('area') && { to: 'area', text: region },
        passed('duration') && { to: 'duration', text: duration === DURATIONS[0] ? 'עד 4 שעות' : duration || 'כל משך' },
        mode === 'custom' && passed('style') && { to: 'style', text: style },
        mode === 'custom' && passed('types') && { to: 'types', text: !types.length || types.length === PICK_TYPES.length ? 'הכל' : types.map((x) => MANY[x]).join(' ו') },
      ].filter(Boolean);
  // הסיכום תמיד בשורה אחת: האותיות קטנות כמה שצריך (ומתחת ל-11 – גוללים הצידה)
  const lineRef = useRef(null);
  const lineText = summary.map((x) => x.text).join('|');
  useEffect(() => {
    const el = lineRef.current;
    if (!el) return undefined;
    const fit = () => {
      let size = 14;
      do el.style.fontSize = `${size}px`;
      while (el.scrollWidth > el.clientWidth && (size -= 0.5) >= 11);
      el.scrollLeft = -el.scrollWidth; // לא נכנס גם ככה – רואים את מה שנבחר אחרון
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [lineText, step]);
  // הסעיף שנפתח תמיד נראה כולו, גם בטלפון קטן
  useEffect(() => {
    if (step === 'mode') window.scrollTo(0, 0);
    else document.querySelector('.cur')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [step]);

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

  const chip = (key, label, on, onClick, cls = '') => (
    <button key={key} type="button" className={`chip${cls}${(picked ? picked === key : on) ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div dir="rtl" className="app">
      <main className={`screen thv-page${guest ? ' guest' : ''}${step === 'mode' ? ' start' : ' ask'}`}>
        {/* למעלה: תמונה אמיתית של אחד המקומות (מתחלפת), השם, הנקודות והפרופיל, והכותרת */}
        <header className="birdHead">
          <div className="topRow">
            {/* באמצע הבחירות: חזרה לסעיף הקודם, למעלה מימין */}
            {step !== 'mode' ? (
              <BackButton onClick={back} label="חזרה לסעיף הקודם" style={{ alignSelf: 'center' }} />
            ) : null}
            {/* ימין למעלה: הפרופיל ו"ברוך שובך" עם שם המשתמש */}
            {guest ? null : <ProfileButton size={38} />}
            <span className="welcome">
              {guest ? null : (
                <>
                  <small>ברוך שובך</small>
                  <b>{meName || 'מטייל/ת'}</b>
                </>
              )}
            </span>
            {guest ? (
              <button type="button" className="backBtn" onClick={() => router.push('/profile?mode=login&next=/')}>
                כניסה לחשבון
              </button>
            ) : null}
            {hud ? (
              <span className="hudText" title="המטבעות שלי">
                <img src="/coin.png" alt="" />
                {hud.coins.toLocaleString('he-IL')}
              </span>
            ) : null}
          </div>
          {/* הפניקס מנפנף בכנפיים פתוחות (מתוך הסרטון), בתנועה רציפה */}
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
              <HomeBird />
            </button>
          </div>
          <T k="new.title" as="h1" className="q" />
        </header>
        <section className="hero">

          {/* "הפתע אותי" / "התאמה אישית": נשארים תמיד למעלה, ומה שנבחר מסומן. אחרי הבחירה הם קטנים */}
          <div className="seg" role="radiogroup" aria-label="איך בוחרים">
            {['surprise', 'custom'].map((m) => {
              const on = ['surprise', 'custom'].includes(picked) ? picked === m : mode === m;
              return (
                <button key={m} type="button" role="radio" className={`segBtn${on ? ' on' : ''}`} aria-checked={on} onClick={() => pickMode(m)}>
                  <T k={m === 'surprise' ? 'new.surprise' : 'new.custom'} />
                </button>
              );
            })}
          </div>

          {/* מי שכבר היה במקומות – יכול לבנות מהם הרפתקה בעצמו */}
          {step === 'mode' && canBuild ? (
            <button type="button" className="buildBtn" onClick={() => router.push('/build')}>
              <Icon name="route" size={18} /> לבנות ממקומות שהייתי בהם ›
            </button>
          ) : null}

          {/* התקציר, בשורה אחת: כל בחירה מצטרפת לכאן. לחיצה על אחת חוזרת לשנות רק אותה */}
          {step !== 'mode' && mode === 'custom' ? (
            <div className="sumRow">
              <b className="sumName">תקציר:</b>
              {summary.length ? (
                <div className="sumLine" ref={lineRef} role="group" aria-label="תקציר הבחירות">
                  {summary.map((x) => (
                    <button key={x.to} type="button" className={`pickd${step === x.to ? ' now' : ''}`} onClick={() => step !== x.to && change(x.to)} aria-label={`${x.text}. לחיצה כדי לשנות`}>
                      {x.text}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="sumHint">כאן יופיע מה שתבחרו</span>
              )}
            </div>
          ) : null}

          {/* הסעיף שנמצאים בו: רק הוא על המסך, עם מסגרת מסביב */}
          {step !== 'mode' && !done ? (
            <div className="cur panel" key={step}>
              {step === 'area' ? (
                <div className="group">
                  <span className="label">לאיזה אזור?</span>
                  <div className="three">
                    {Object.keys(AREAS).map((a) =>
                      chip(a, <><Icon name={AREA_ICON[a]} size={28} stroke={1.8} />{a}</>, area === a, () =>
                        pick(a, () => {
                          setArea(a);
                          if (areaOf(region) !== a) setRegion(a); // אותו אזור גדול – הדיוק הקודם נשאר מסומן
                        }), ' area')
                    )}
                  </div>
                </div>
              ) : null}
              {step === 'sub' ? (
                <div className="group">
                  <span className="label">רוצים לדייק?</span>
                  {chip('all', `לא, כל ה${area}`, region === area, () => pick('all', () => setRegion(area)), ' any')}
                  <div className="wrap">{AREAS[area]?.map((r) => chip(r, r, region === r, () => pick(r, () => setRegion(r)), ' sub'))}</div>
                </div>
              ) : null}
              {step === 'duration' ? (
                <div className="group">
                  <span className="label">כמה זמן יש לכם?</span>
                  <div className="three">{DURATIONS.map((d) => chip(d, d, duration === d, () => pick(d, () => setDuration(d))))}</div>
                  {mode === 'surprise' ? chip('any', 'לא משנה', false, () => pick('any', () => setDuration('')), ' any') : null}
                </div>
              ) : null}
              {step === 'style' ? (
                <div className="group">
                  <span className="label">באיזה סגנון?</span>
                  <div className="three">{STYLES.map((x) => chip(x, x, style === x, () => pick(x, () => setStyle(x))))}</div>
                </div>
              ) : null}
              {step === 'types' ? (
                <div className="group">
                  <span className="label">מה בא לכם לראות?</span>
                  <small className="subLabel">אפשר לסמן כמה. בלי סימון – הכל</small>
                  <div className="three">
                    {PICK_TYPES.map((x) => {
                      const on = types.includes(x);
                      return (
                        <button key={x} type="button" role="checkbox" aria-checked={on} className={`chip check${on ? ' on' : ''}`} onClick={() => setTypes(on ? types.filter((y) => y !== x) : [...types, x])}>
                          <span className="box" aria-hidden="true">{on ? '✓' : ''}</span>
                          {x}
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" className="okBtn" onClick={() => next()}>
                    המשך
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {routeOpen ? (
            <div className="sheetBack" onClick={() => setRouteOpen(false)}>
              <div className="sheet" role="dialog" aria-modal="true" aria-label="נקודת יציאה וסיום" onClick={(e) => e.stopPropagation()}>
                <div className="grip" aria-hidden="true" />
                <div className="sheetHead"><b className="sheetTitle">מאיפה יוצאים ולאן חוזרים?</b><DialogX onClick={() => setRouteOpen(false)} /></div>
                <div className="routeCard">
                  <OriginPicker onChange={(c) => setOriginText(originLabel(c))} />
                  <EndPicker value={end} onChange={setEnd} />
                </div>
                <button
                  type="button"
                  className="find ready"
                  onClick={() => {
                    setRouteOpen(false);
                    // ביטלו נקודת סיום אחרת, ועוד לא נבחר אזור – שואלים עליו, וחוזרים לכאן
                    if (mode === 'custom' && !end && !region) {
                      setResume('done');
                      setStep('area');
                    }
                  }}
                >
                  אישור
                </button>
              </div>
            </div>
          ) : null}

          {whenOpen ? (
            <div className="sheetBack" onClick={() => setWhenOpen(false)}>
              <div className="sheet" role="dialog" aria-modal="true" aria-label="מתי יוצאים" onClick={(e) => e.stopPropagation()}>
                <div className="grip" aria-hidden="true" />
                <div className="sheetHead"><b className="sheetTitle">מתי יוצאים?</b><DialogX onClick={() => setWhenOpen(false)} /></div>
                <div className="wheels" data-noswipe="">
                  <WheelPicker label="תאריך" items={DATE_ITEMS()} value={date} onChange={(v) => setDate(v)} />
                  <WheelPicker label="שעה" items={timeItems(date)} value={depart} onChange={(v) => setDepart(v)} />
                </div>
                <button
                  type="button"
                  className="find ready"
                  onClick={() => setWhenOpen(false)}
                >
                  אישור
                </button>
              </div>
            </div>
          ) : null}

          {/* המסך האחרון: ברירות המחדל בשורה אחת כל אחת. מתאים – ממשיכים. לא מתאים – לוחצים ומשנים */}
          {done ? (
            <div className="plan" role="group" aria-label="פרטי היציאה">
              {[
                ['route', fromText, end ? `מסיימים ב${end.label}` : 'וחוזרים לאותה נקודה', () => setRouteOpen(true), 'dialog'],
                ['clock', whenLabel(date, depart) === 'עכשיו' ? 'יוצאים עכשיו' : whenLabel(date, depart), '', () => setWhenOpen(true), 'dialog'],
                mode === 'surprise' && ['hourglass', duration === DURATIONS[0] ? 'עד 4 שעות' : duration || 'כל משך מתאים', '', () => change('duration')],
              ]
                .filter(Boolean)
                .map(([icon, text, sub, onClick, pop]) => (
                  <button key={icon} type="button" className="planRow" onClick={onClick} aria-haspopup={pop}>
                    <Icon name={icon} size={20} style={{ color: 'var(--or-ink)', flex: 'none' }} />
                    <span>
                      <b>{text}</b>
                      {sub ? <small>{sub}</small> : null}
                    </span>
                    <em>שינוי</em>
                  </button>
                ))}
            </div>
          ) : null}

          {done && !guest ? (
            <label className="newOnly">
              <input type="checkbox" checked={newOnly} onChange={(e) => setNewOnly(e.target.checked)} />
              <T k="new.newOnly" />
            </label>
          ) : null}

          {/* הכפתור מופיע כשהכל מוכן, בתחתית המסך (מעל סרגל הלשוניות) */}
          {done ? (
            <div className="findBar">
              {guest ? <p className="guestNote">אפשר להציץ בלי להירשם</p> : null}
              <button type="button" className={`find main${ready ? ' ready' : ''}`} disabled={!ready} onClick={find}>
                <span className="findText">{t('new.find')}</span>
              </button>
            </div>
          ) : null}
        </section>
      </main>

      {guest ? null : <TabBar active="new" />}

      <style>{`
        :root { --ink:#1F2A33; --muted:#6B6157; --line:#E6DED2; --or:#E8782A; --or-dark:#B4561B; --or-pale:#FFF4EA; --or-ink:#B4561B; }
        html, body { margin: 0; background: #fff; color: var(--ink); }
        button, select, input { font: inherit; color: inherit; }
        /* שמיים בהירים: תכלת למעלה שמתבהר ללבן, עם עננים */
        .app { min-height: 100dvh; font-family: "Rubik", system-ui, -apple-system, sans-serif; background: #FBF8F3; }
        .screen { max-width: 480px; margin: 0 auto; padding: 0 18px 120px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; }
        .birdHead { margin: 0 -18px; padding: calc(12px + env(safe-area-inset-top, 0px)) 18px 4px; display: grid; gap: 2px; }
        .topRow { display: flex; align-items: center; gap: 10px; color: var(--ink); }
        .brand { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; letter-spacing: .06em; white-space: nowrap; color: #6B6157; }
        .brand img { width: 22px; height: 22px; object-fit: contain; }
        .welcome { flex: 1; min-width: 0; display: grid; line-height: 1.15; }
        .welcome small { font-size: 13px; color: #6B6157; }
        .welcome b { font-size: 17px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .hudText { margin-inline-start: auto; display: inline-flex; align-items: center; gap: 5px; font-size: 15px; font-weight: 700; }
        .hudText img { width: 22px; height: 22px; }
        .meDot { width: 36px; height: 36px; border-radius: 50%; border: 1.5px solid var(--line); background: #fff; color: var(--ink); font-size: 15px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; }
        .q { margin: 0; text-align: center; font-size: 28px; font-weight: 800; line-height: 1.1; }
        /* הפניקס: מרחף למעלה-למטה, הכנפיים מנפנפות סביב הכתפיים */
        /* הפס נשאר למעלה כל הזמן, גם כשגוללים */
        /* הסיכום שנבנה למעלה */
        .screen.ask .hero { gap: 16px; }
        .screen.ask .segBtn { min-height: 44px; padding: 9px 0; font-size: 15px; border-width: 2px; border-radius: 13px; }
        .screen.ask .segBtn:not(.on) { border-color: var(--line); color: #6B6157; }
        .sumRow { display: flex; align-items: center; gap: 6px; min-height: 44px; margin: -9px 0; }
        .sumName { flex: none; font-size: 13px; color: #6B6157; }
        .backBtn { flex: none; display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0 11px; border: 1.5px solid var(--line); border-radius: 999px; background: #fff; font-size: 15px; font-weight: 700; cursor: pointer; }
        .backBtn span { font-size: 20px; line-height: 1; margin-top: -3px; color: var(--or-ink); }
        .sumLine { flex: 1; min-width: 0; display: flex; white-space: nowrap; overflow-x: auto; scrollbar-width: none; font-size: 15px; }
        .sumLine::-webkit-scrollbar { display: none; }
        .sumHint { font-size: 13px; color: #6B6157; }
        .pickd { flex: none; min-height: 44px; padding: 0; border: 0; background: none; color: var(--or-ink); font-size: inherit; font-weight: 700; cursor: pointer; animation: thvPick .32s cubic-bezier(.3,1.4,.5,1); }
        .pickd + .pickd::before { content: '·'; display: inline-block; color: #B9A994; margin: 0 .38em; }
        .pickd.now { text-decoration: underline; text-decoration-thickness: 2.5px; text-underline-offset: 5px; }
        @keyframes thvPick { from { opacity: 0; transform: translateY(22px) scale(.9); } }
        .backBtn:focus-visible, .pickd:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        .chg { color: var(--or-ink); font-weight: 700; margin-inline-start: 4px; }
        .screen.ask .hero .cur.panel { margin-top: 6px; scroll-margin: 90px 0 110px; animation: thvCurIn .3s ease-out; }
        @keyframes thvCurIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        .screen.ask .hero .cur .group { gap: 11px; }
        .screen.ask .hero .cur .label { font-size: 20px; font-weight: 800; color: var(--ink); text-align: center; }
        .screen.ask .hero .cur .subLabel { text-align: center; font-size: 15px; color: #6B6157; margin-top: -6px; }
        .screen.ask .hero .cur .chip { min-height: 54px; font-size: 15px; font-weight: 700; color: var(--ink); }
        .screen.ask .hero .cur .chip.on { color: var(--or-ink); border: 2px solid var(--or); }
        .screen.ask .hero .cur .chip.area { min-height: 84px; font-size: 17px; }
        .screen.ask .hero .cur .chip.sub { min-height: 44px; }
        .screen.ask .hero .cur .chip.any { margin-top: 0; }
        .screen.ask .hero .cur .wrap { justify-content: center; }
        .screen.ask .hero .cur .whenBtn { min-height: 52px; font-size: 17px; color: var(--ink); }
        @media (max-height: 700px) { .screen.ask .flyer { height: 112px; } .screen.ask .phxBtn { zoom: .57; } .screen.ask .q { font-size: 24px; } .screen.ask .hero .cur .chip.sub { min-height: 42px; padding: 5px 9px; } }
        /* החלק שנמצאים בו: מסגרת כתומה מסביב, בלי להזיז את מה שלידו */
        .cur { position: relative; isolation: isolate; }
        .cur::before { content: ''; position: absolute; inset: -11px -11px; z-index: -1; border: 2.5px solid var(--or); border-radius: 20px; background: #fff; box-shadow: 0 6px 20px rgba(232,120,42,.18); animation: thvCur .3s ease-out; }
        @keyframes thvCur { from { opacity: 0; transform: scale(1.03); } }
        @media (prefers-reduced-motion: reduce) { .cur, .pickd, .cur::before { animation: none; } }
        /* "כן, יוצאים מכאן": כפתור כתום מלא ובולט, שברור שצריך ללחוץ עליו כדי להתקדם */
        .okBtn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 52px; margin-top: 4px; border: 0; border-radius: 14px; background: var(--or); color: #3B1C05; font: inherit; font-size: 17px; font-weight: 800; cursor: pointer; box-shadow: 0 4px 0 var(--or-dark), 0 6px 14px rgba(232,120,42,.35); animation: okPulse 1.8s ease-in-out infinite; }
        .okBtn:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--or-dark); animation: none; }
        .okBtn:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        @keyframes okPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.03); } }
        @media (prefers-reduced-motion: reduce) { .okBtn { animation: none; } }
        .chip.any { margin-top: 8px; width: 100%; }
        .flyer { display: flex; justify-content: center; height: 196px; padding-top: 4px; }
        .phxBtn { border: 0; padding: 0; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
        .phxBtn.hop { animation: thvHop .45s ease-out; }
        @keyframes thvHop { 0% { transform: translateY(0) scale(1); } 35% { transform: translateY(-14px) scale(1.06); } 100% { transform: translateY(0) scale(1); } }
        .routeCard { display: grid; gap: 0; background: #fff; border: 1.5px solid var(--line); border-radius: 16px; padding: 4px 6px; }
        .routeCard > * { margin: 0 !important; }
        .routeCard > * + * { border-top: 1px solid var(--line); }
        .seg { display: flex; gap: 10px; }
        /* שני כפתורים עם מסגרת כתומה; הנבחר מלא בכתום */
        .segBtn { flex: 1; border: 2.5px solid var(--or); background: #fff; border-radius: 16px; padding: 16px 0; font-weight: 800; font-size: 17px; color: var(--or-ink); cursor: pointer; }
        .segBtn.on { background: var(--or); color: #3B1C05; box-shadow: 0 2px 8px rgba(232,120,42,.35); }
        .segBtn:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        /* הבחירות בתוך "הפתע אותי" / "התאמה אישית" (משך, סגנון...) – פחות בולטות מהמתג */
        .hero .panel { background: transparent; border: 0; padding: 0; gap: 26px; }
        .hero .panel .chip { min-height: 38px; padding: 6px 8px; font-size: 13px; font-weight: 600; border-width: 1px; color: #6B6157; }
        .hero .panel .chip.on { color: var(--or-ink); font-weight: 700; }
        .hero .panel .label { font-size: 13px; font-weight: 600; }
        .whenBtn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--line); background: #fff; border-radius: 12px; padding: 10px 12px; font-size: 15px; font-weight: 600; color: #6B6157; cursor: pointer; }
        .sheetHead { display: flex; align-items: center; gap: 8px; }
        .sheetHead .sheetTitle { flex: 1; text-align: start; }
        .sheetBack { position: fixed; inset: 0; z-index: 3000; background: rgba(20,20,20,.35); display: flex; align-items: flex-end; justify-content: center; }
        .sheet { width: 100%; max-width: 480px; background: #fff; border-radius: 22px 22px 0 0; padding: 10px 16px calc(16px + env(safe-area-inset-bottom, 0px)); display: grid; gap: 10px; box-sizing: border-box; }
        .grip { width: 40px; height: 5px; border-radius: 9px; background: #E6DED2; margin: 0 auto 4px; }
        .sheetTitle { text-align: center; font-size: 17px; }
        .wheels { display: flex; gap: 8px; direction: rtl; }
        .q { margin: 0; font-size: 28px; font-weight: 800; line-height: 1.08; text-wrap: balance; }
        .hero { display: flex; flex-direction: column; gap: 26px; }
        /* מסך הפתיחה (עוד לא בחרו): הציפור, הכותרת והכפתורים באמצע הגובה – בלי חלל ריק למטה */
        .screen.start { min-height: 100dvh; }
        .screen.start .birdHead { flex: 1 1 auto; display: flex; flex-direction: column; }
        .screen.start .flyer { margin-top: auto; }
        .screen.start .hero { flex: 1 1 auto; }
        .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .tile { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 8px; border-radius: 16px; font-size: 17px; font-weight: 700; cursor: pointer; min-height: 78px; border: 1.5px solid var(--line); background: #fff; color: var(--ink); box-shadow: none; }
        .tile.on { background: var(--or-pale); border-color: var(--or); color: var(--or-ink); box-shadow: none; }
        .tile:active, .chip:active { transform: scale(.98); }
        .note { margin: 0; font-size: 13px; color: var(--muted); text-align: center; font-weight: 600; }
        .panel { display: flex; flex-direction: column; gap: 14px; background: #fff; border-radius: 18px; padding: 14px; border: 1.5px solid var(--line); box-shadow: none; animation: open .2s ease-out; }
        @keyframes open { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        .group, .depart { display: flex; flex-direction: column; gap: 8px; }
        .depart { background: #fff; border-radius: 18px; padding: 14px; border: 1.5px solid var(--line); box-shadow: none; }
        .label { font-size: 15px; font-weight: 700; color: var(--muted); }
        .wrap { display: flex; flex-wrap: wrap; gap: 8px; }
        .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
        .four { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
        .dateIn { width: 100%; box-sizing: border-box; text-align: center; font-weight: 800; min-height: 46px; }
        .subLabel { font-size: 13px; font-weight: 800; color: #6B6157; }
        .chip.sub { font-size: 15px; min-height: 40px; }
        @keyframes thvIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
        .departRow { display: grid; grid-template-columns: 1fr 1.4fr; gap: 8px; }
        .chip { border: 1.5px solid var(--line); background: #fff; color: var(--ink); border-radius: 14px; padding: 8px 10px; font-size: 15px; font-weight: 800; cursor: pointer; min-height: 42px; box-shadow: none; }
        .chip.on { border-color: var(--or); background: var(--or-pale); color: var(--or-ink); box-shadow: none; }
        .chip.area { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 17px; min-height: 76px; justify-content: center; }
                .chip.sel { appearance: none; text-align: center; }
        .chip.check { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
        .chip .box { width: 16px; height: 16px; border-radius: 5px; border: 2px solid #A9BCCB; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; line-height: 1; }
        .chip.on .box { border-color: var(--or); background: var(--or); color: #3B1C05; }
        .small { font-size: 13px; color: var(--muted); }
        .plan { background: #fff; border: 1.5px solid var(--line); border-radius: 18px; overflow: hidden; animation: open .2s ease-out; }
        .planRow { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 54px; padding: 8px 14px; border: 0; background: none; text-align: right; cursor: pointer; font-family: inherit; color: var(--ink); }
        .planRow + .planRow { border-top: 1px solid var(--line); }
        .planRow span { flex: 1; min-width: 0; display: grid; gap: 1px; }
        .planRow b { font-size: 17px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .planRow small { font-size: 13px; color: #6B6157; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .planRow em { flex: none; font-style: normal; font-size: 15px; font-weight: 700; color: var(--or-ink); }
        .newOnly { display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 800; color: var(--ink); cursor: pointer; background: #fff; border: 1.5px solid var(--line); box-shadow: none; border-radius: 18px; padding: 12px 14px; }
        .newOnly input { width: 22px; height: 22px; accent-color: var(--or); }
        .find { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 58px; border: none; border-radius: 14px; font-size: 17px; font-weight: 700; letter-spacing: .02em; color: #6B6157; background: #E6DED2; cursor: not-allowed; font-family: inherit; }
        .findText { position: relative; z-index: 1; }
        .find:not(.ready) .findText { color: #1F2A33; mix-blend-mode: normal; }
        /* כשיש מעט שורות הכפתור יושב בתחתית המסך, ולא נוצר מתחתיו חלל */
        .screen { min-height: 100dvh; }
        .screen:not(.start) { padding-bottom: calc(84px + env(safe-area-inset-bottom)); }
        .hero { flex: 1 1 auto; }
        .findBar { margin-top: auto !important; position: sticky; bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 20; margin: 0 -18px; padding: 16px 18px 12px; background: linear-gradient(to top, #FBF8F3 70%, rgba(251,248,243,0)); }
        .buildBtn { justify-self: center; align-self: center; display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 14px; border: 0; background: none; color: var(--or-ink); font: inherit; font-weight: 700; font-size: 17px; cursor: pointer; }
        .guestNote { margin: 0 0 8px; text-align: center; font-size: 15px; font-weight: 600; color: #6B6157; }
        .screen.guest { padding-bottom: 20px; }
        .screen.guest .findBar { bottom: env(safe-area-inset-bottom); }
        .find.ready { cursor: pointer; background: #E8782A; color: #3B1C05; box-shadow: none; }
        .find.ready .findText { color: #3B1C05; }
        .find.ready:active { transform: scale(.99); }
        /* "מצאו לי מסלול" – הכפתור הראשי של המסך: גדול, עם עומק, ופועם כשאפשר ללחוץ */
        .find.main { min-height: 66px; border-radius: 18px; font-size: 20px; font-weight: 900; border: 2.5px solid #F0C49F; }
        .find.main.ready { border-color: var(--or); background: linear-gradient(180deg, #E8782A, #E8782A); box-shadow: 0 5px 0 var(--or-dark), 0 10px 22px rgba(232,120,42,.45); animation: okPulse 1.8s ease-in-out infinite; }
        .find.main.ready:active { transform: translateY(4px); box-shadow: 0 1px 0 var(--or-dark); animation: none; }
        @media (prefers-reduced-motion: reduce) { .find.main.ready { animation: none; } }
        .arrow { width: 30px; height: 30px; border-radius: 50%; background: rgba(255,255,255,.3); display: flex; align-items: center; justify-content: center; }
        .tile:focus-visible, .chip:focus-visible, .find:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .panel, .plan { animation: none; } }
      `}</style>
    </div>
  );
}
