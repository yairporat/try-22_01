'use client';

// הסיור המודרך, אחרי ההרשמה וחמשת דפי ההסבר (app/intro): הציפור מלווה שלב אחרי שלב, בונים יחד הרפתקה אמיתית ראשונה,
// מתרגלים מה קורה בדרך ובסוף – ואז יוצאים אליה או שומרים אותה. נפתח שוב מהפרופיל (?again=1).
// הטקסטים של הציפור ניתנים לעריכה בעמוד המנהל (קבוצה "סיור מודרך").

import { useEffect, useRef, useState } from 'react';
import { TeaserMap } from '../../components/AdventureTeaser';
import FlyingLoader from '../../components/FlyingLoader';
import Icon from '../../components/Icon';
import { PuzzleBoard } from '../../components/Puzzle';
import { useSite } from '../../components/Site';
import { useWeather, weatherLine } from '../../components/WeatherBox';
import { DURATIONS } from '../../lib/adventure';
import { chirp } from '../../lib/chirp';
import { haptic } from '../../lib/haptics';
import { thumb } from '../../lib/img';
import { navBack, resetNavTo } from '../../lib/nav';
import { MY_LOCATION, loadOriginChoice, originLabel, resolveOrigin } from '../../lib/origin';
import { loadProfile } from '../../lib/profile';
import { loadSaved, saveAdventure } from '../../lib/savedAdventures';
import { useRouter } from '../../lib/slideRouter';
import { playArrive } from '../../lib/sounds';
import { formatMinutes } from '../../lib/travel';

const LAST = 8;
const KEY = 'thv-tour'; // איפה עצרו, אם הדף נטען מחדש באמצע
const AREAS = [
  ['צפון', 'mountain', 'גולן, גליל, כרמל ועמקים'],
  ['מרכז', 'waves', 'שרון, שפלה, ירושלים'],
  ['דרום', 'dune', 'ים המלח, נגב וערבה'],
];
const STYLES = [
  ['ברגוע', 'מקומות קלים, מתאים לכולם'],
  ['קצת מזיעים', 'שילוב של קל ובינוני'],
  ['באים לעבוד', 'לפחות אתגר אחד רציני'],
];

export default function TourPage() {
  const router = useRouter();
  const { t } = useSite();
  const [step, setStep] = useState(0);
  const [next, setNext] = useState('/');
  const [again, setAgain] = useState(false); // סיור חוזר מהפרופיל
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [duration, setDuration] = useState('');
  const [style, setStyle] = useState('');
  const [origin, setOrigin] = useState(null);
  const [locating, setLocating] = useState(false);
  const [noLocation, setNoLocation] = useState(false);
  const [adv, setAdv] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const shown = useRef([]); // תחנות שכבר הוצעו, כדי ש"אחרת" באמת תהיה אחרת
  const ready = useRef(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const n = q.get('next');
    if (n?.startsWith('/') && !n.startsWith('//')) setNext(n);
    setAgain(q.get('again') === '1');
    setName((loadProfile()?.name || '').trim().split(/\s+/)[0]);
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY));
      if (s?.step) {
        setStep(s.adv || s.step < 3 ? s.step : 2);
        setArea(s.area || '');
        setDuration(s.duration || '');
        setStyle(s.style || '');
        setAdv(s.adv || null);
        setOrigin(s.origin || null);
      }
    } catch {}
    if (loadOriginChoice() !== MY_LOCATION) resolveOrigin().then((o) => o && setOrigin(o));
    ready.current = true;
  }, []);

  useEffect(() => {
    if (!ready.current) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ step, area, duration, style, adv, origin }));
    } catch {}
  }, [step, area, duration, style, adv, origin]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  const go = (k) => {
    chirp();
    setStep(k);
  };

  async function locate() {
    setLocating(true);
    const o = await resolveOrigin(MY_LOCATION);
    setLocating(false);
    if (o) setOrigin(o);
    else setNoLocation(true);
  }

  // הרפתקה אמיתית מהמאגר, לפי מה שבחרו. לא נמצאה – מוותרים קודם על הסגנון ואז על הזמן
  async function find() {
    setLoading(true);
    setError('');
    setSaved(false);
    const ask = async (choice, skip = true) => {
      const q = new URLSearchParams({ mode: 'custom', region: area, ...choice });
      if (origin) {
        q.set('olat', origin.lat.toFixed(5));
        q.set('olng', origin.lng.toFixed(5));
        q.set('olabel', origin.label);
      }
      // ההדרכה נפתחת בכל שעה. אחר הצהריים ובלילה – הרפתקה לבוקר, כי בחושך לא מציעים
      const h = new Date().getHours();
      if (h >= 13 || h < 7) {
        q.set('depart', '09:00');
        if (h >= 13) q.set('date', new Date(Date.now() + 86400000).toLocaleDateString('en-CA'));
      }
      if (skip && shown.current.length) q.set('exclude', shown.current.join(','));
      const a = await (await fetch(`/api/find-adventure?${q}`)).json();
      return a?.stops?.length && !a.error ? a : null;
    };
    try {
      let a = await ask({ duration, style });
      if (!a || a.fit?.fits === false) a = (await ask({ duration, style: 'קצת מזיעים' })) || a;
      if (!a || a.fit?.fits === false) a = (await ask({ duration: 'יום שלם', style: 'קצת מזיעים' }, false)) || a;
      if (!a) throw new Error('empty');
      shown.current = [...shown.current, ...a.stops.map((s) => s.id)].slice(-30);
      setAdv({
        title: a.title,
        region: a.region,
        style: a.style || style,
        duration: a.duration || duration,
        totalMinutes: a.plan?.origin ? a.plan.totalMinutes : a.totalMinutes,
        driveMinutes: a.plan?.toStart?.minutes || null,
        stops: a.stops.map((s) => ({ id: s.id, name: s.name, type: s.type, region: s.region, image: s.image || '', lat: s.lat, lng: s.lng })),
      });
      setStep(3);
    } catch {
      setError('לא הצלחנו להביא הרפתקה. בדקו את החיבור ונסו שוב.');
    }
    setLoading(false);
  }

  const ids = adv?.stops.map((s) => s.id).join(',');
  const href = () => {
    const q = new URLSearchParams({ pick: ids, title: adv.title });
    for (const k of ['region', 'style', 'duration']) if (adv[k]) q.set(k, adv[k]);
    return `/adventure?${q}`;
  };
  const finish = () => {
    try {
      localStorage.removeItem('thv-tour-wait'); // עברו (או דילגו) – לא נפתח שוב לבד
      sessionStorage.removeItem(KEY);
    } catch {}
  };
  const leave = () => {
    finish();
    if (again) navBack(router);
    else router.replace(next);
  };
  const setOut = () => {
    finish();
    resetNavTo('/new'); // "חזרה" מההרפתקה מובילה למסך הראשי, לא לסיור
    router.replace(href());
  };
  const keep = () => {
    const key = `stops:${ids}`;
    const list = loadSaved();
    // כבר יש 3 שמורות: מסך ההרפתקה שואל איזו להחליף
    if (list.length >= 3 && !list.some((a) => a.key === key)) return setOut();
    saveAdventure({ key, title: adv.title, href: href(), region: adv.region, stops: adv.stops.length });
    haptic();
    setSaved(true);
    return undefined;
  };

  const text = (k) => t(`tour.${step + 1}.${k}`);
  const title = step === 0 && name ? `${name}, ${text('title')}` : text('title');
  const canNext = step === 1 ? !!area : step === 2 ? !!(duration && style) : true;

  if (loading) return <FlyingLoader full text="מחפשים לכם הרפתקה ראשונה..." />;

  return (
    <main dir="rtl" style={st.page} className="thv-page">
      <header style={st.top}>
        {step > 0 ? (
          <button type="button" style={st.back} onClick={() => go(step - 1)} aria-label="לשלב הקודם">›</button>
        ) : null}
        <div style={st.bar} role="progressbar" aria-label="התקדמות בסיור" aria-valuemin={1} aria-valuemax={LAST + 1} aria-valuenow={step + 1}>
          <span style={{ ...st.fill, width: `${((step + 1) / (LAST + 1)) * 100}%` }} />
        </div>
        {step < LAST ? (
          <button type="button" style={st.skip} onClick={leave}>{again ? 'סגירה' : 'דילוג'}</button>
        ) : null}
      </header>

      {/* הציפור מדברת */}
      <section style={st.guide} aria-live="polite" key={step}>
        <img src="/phoenix-pin-2.png" alt="" style={st.bird} className="thv-guideBird" />
        <div style={st.bubble}>
          <h1 style={st.title}>{title}</h1>
          <p style={st.text}>{text('text')}</p>
        </div>
      </section>

      <div style={st.body} key={`b${step}`} className="thv-tourIn">
        {step === 0 ? (
          <ol style={st.plan}>
            {[
              ['pin', 'בוחרים לאן ולכמה זמן'],
              ['route', 'מקבלים הרפתקה אמיתית, רק שלכם'],
              ['camera', 'מתרגלים מה עושים בדרך'],
              ['flag', 'יוצאים אליה, או שומרים אותה'],
            ].map(([icon, label]) => (
              <li key={icon} style={st.planRow}>
                <span style={st.dot} aria-hidden="true"><Icon name={icon} size={20} /></span>
                {label}
              </li>
            ))}
          </ol>
        ) : null}

        {step === 1 ? (
          <>
            <div style={st.stack} role="radiogroup" aria-label="אזור">
              {AREAS.map(([v, icon, sub]) => (
                <Choice key={v} on={area === v} onClick={() => setArea(v)} icon={icon} label={v} sub={sub} />
              ))}
            </div>
            {origin ? (
              <p style={st.note}><Icon name="check" size={18} style={{ color: '#2F8F3E' }} /> יוצאים מ: {origin.source === 'gps' ? 'המיקום שלכם' : originLabel()}</p>
            ) : noLocation ? (
              <p style={st.note}>בלי מיקום זה בסדר. תוכלו לבחור נקודת יציאה בכל הרפתקה.</p>
            ) : (
              <button type="button" style={st.soft} disabled={locating} onClick={locate}>
                <Icon name="locate" size={18} /> {locating ? 'מאתרים...' : 'לחשב נסיעה מהמיקום שלי'}
              </button>
            )}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h2 style={st.h2}>כמה זמן יש לכם?</h2>
            <div style={st.three} role="radiogroup" aria-label="משך">
              {DURATIONS.map((v) => (
                <button key={v} type="button" role="radio" aria-checked={duration === v} style={{ ...st.chip, ...(duration === v ? st.on : null) }} onClick={() => setDuration(v)}>{v}</button>
              ))}
            </div>
            <h2 style={st.h2}>ובאיזה סגנון?</h2>
            <div style={st.stack} role="radiogroup" aria-label="סגנון">
              {STYLES.map(([v, sub]) => (
                <Choice key={v} on={style === v} onClick={() => setStyle(v)} label={v} sub={sub} />
              ))}
            </div>
            {error ? <p role="alert" style={st.err}>{error}</p> : null}
          </>
        ) : null}

        {step === 3 && adv ? <Peek adv={adv} origin={origin} /> : null}

        {step === 4 && adv ? (
          <>
            <b style={{ fontSize: 18 }}>{adv.title}</b>
            <ul style={st.stops}>
              {adv.stops.map((s, i) => (
                <li key={s.id} style={st.stop}>
                  <span style={{ ...st.pic, ...(s.image ? { backgroundImage: `url(${thumb(s.image, 384)})` } : null) }} aria-hidden="true" />
                  <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                    <b>{s.name}</b>
                    <small style={st.muted}>תחנה {i + 1} · {s.type}</small>
                  </span>
                </li>
              ))}
            </ul>
            <h2 style={st.h2}>מה אפשר לעשות במסך ההרפתקה?</h2>
            <Options
              rows={[
                ['route', 'להחליף תחנה', 'לא מתחברים למקום? מקבלים אחר באותו אזור.'],
                ['pin', 'להסיר או להוסיף', 'מחליקים תחנה הצידה כדי להסיר, ומוסיפים עצירה בדרך.'],
                ['users', 'להזמין חברים', 'יוצאים יחד ורואים איפה כל אחד.'],
                ['star', 'לשמור לאחר כך', 'ההרפתקה מחכה לכם בפרופיל.'],
              ]}
            />
          </>
        ) : null}

        {step === 5 && adv ? <PracticeArrive stop={adv.stops[0]} /> : null}
        {step === 6 && adv ? <PracticeRate stop={adv.stops[0]} /> : null}

        {step === 7 ? (
          <>
            <div style={st.two}>
              <div style={st.card}>
                <img src="/coin.png" alt="" width="64" height="64" />
                <b>מטבעות</b>
                <small style={st.muted}>20 עד 40 לכל תחנה, לפי הקושי</small>
              </div>
              <div style={st.card}>
                <span style={{ width: '100%', maxWidth: 110 }}><PuzzleBoard have={3} n={1} idPrefix="tour" /></span>
                <b>חלק לפאזל</b>
                <small style={st.muted}>הרפתקה שהושלמה היא חלק אחד</small>
              </div>
            </div>
            <Options
              rows={[
                ['map', 'המפה שלי', 'ציפור על כל מקום שהייתם בו. לוחצים עליה ורואים את התמונות שלכם.'],
                ['trophy', 'הישגים', 'על כל הישג מקבלים עוד מטבעות.'],
                ['flag', 'צריכים לעצור באמצע?', 'אפשר להשהות, לדלג על תחנה או לסיים מוקדם. מטבעות מקבלים רק כשמגיעים לכולן.'],
              ]}
            />
          </>
        ) : null}

        {step === LAST && adv ? (
          <section style={{ ...st.card, justifyItems: 'stretch', textAlign: 'start', padding: 0, overflow: 'hidden' }}>
            <span style={{ ...st.cover, ...(adv.stops.find((s) => s.image) ? { backgroundImage: `url(${thumb(adv.stops.find((s) => s.image).image, 828)})` } : null) }} aria-hidden="true" />
            <div style={{ display: 'grid', gap: 4, padding: '4px 16px 16px' }}>
              <b style={{ fontSize: 20 }}>{adv.title}</b>
              <span style={st.muted}>
                {adv.region} · {adv.stops.length === 1 ? 'תחנה אחת' : `${adv.stops.length} תחנות`} · {formatMinutes(adv.totalMinutes)}
              </span>
            </div>
          </section>
        ) : null}
        {saved ? <p role="status" style={st.ok}>נשמרה! היא מחכה לכם בפרופיל, תחת &quot;ההרפתקאות השמורות&quot;.</p> : null}
      </div>

      <footer style={st.foot}>
        {step === LAST ? (
          saved ? (
            <button type="button" style={st.primary} onClick={leave}>{again ? 'חזרה לפרופיל' : 'לאפליקציה'}</button>
          ) : (
            <>
              <button type="button" style={st.primary} onClick={setOut}>יוצאים להרפתקה</button>
              <button type="button" style={st.second} onClick={keep}>לשמור לאחר כך</button>
              {next !== '/' && !again ? <button type="button" style={st.link} onClick={leave}>להמשיך בלי לשמור</button> : null}
            </>
          )
        ) : step === 3 ? (
          <>
            <button type="button" style={st.primary} onClick={() => go(4)}>לקבל את ההרפתקה</button>
            <button type="button" style={st.second} onClick={find}>הרפתקה אחרת</button>
            {error ? <p role="alert" style={st.err}>{error}</p> : null}
          </>
        ) : (
          <button type="button" style={{ ...st.primary, opacity: canNext ? 1 : 0.45 }} disabled={!canNext} onClick={() => (step === 2 ? find() : go(step + 1))}>
            {['מתחילים', 'הבא', 'מצאו לי הרפתקה', '', 'הבנתי, מה קורה בדרך?', 'הבא', 'הבא', 'לסיום'][step]}
          </button>
        )}
      </footer>
      <style>{`.thv-guideBird { animation: thvGuide 2.4s ease-in-out infinite; }
        .thv-tourIn { animation: thvTourIn .4s ease-out both; }
        @keyframes thvGuide { 0%, 100% { transform: translateY(2px); } 50% { transform: translateY(-5px); } }
        @keyframes thvTourIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .thv-guideBird, .thv-tourIn { animation: none; } }`}</style>
    </main>
  );
}

function Choice({ on, onClick, icon, label, sub }) {
  return (
    <button type="button" role="radio" aria-checked={on} style={{ ...st.choice, ...(on ? st.on : null) }} onClick={onClick}>
      {icon ? <Icon name={icon} size={28} style={{ color: on ? '#C8641C' : '#6B6157', flexShrink: 0 }} /> : null}
      <span style={{ display: 'grid', gap: 2, flex: 1 }}>
        <b style={{ fontSize: 17 }}>{label}</b>
        <small style={st.muted}>{sub}</small>
      </span>
      {on ? <Icon name="check" size={20} style={{ color: '#C8641C' }} /> : null}
    </button>
  );
}

function Options({ rows }) {
  return (
    <ul style={st.options}>
      {rows.map(([icon, title, text], i) => (
        <li key={title} style={{ ...st.option, ...(i ? { borderTop: '1px solid #F1E9DE' } : null) }}>
          <Icon name={icon} size={22} style={{ color: '#E8782A', flexShrink: 0, marginTop: 1 }} />
          <span style={{ display: 'grid', gap: 1 }}>
            <b>{title}</b>
            <span style={st.muted}>{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// ההצצה: אזורים על המפה, בלי שמות
function Peek({ adv, origin }) {
  const weather = useWeather({ stops: adv.stops, minutes: adv.totalMinutes });
  const facts = [
    ['pin', 'אזור', adv.region],
    ['route', 'תחנות', adv.stops.length],
    ['clock', 'משך', formatMinutes(adv.totalMinutes)],
    adv.driveMinutes ? ['car', 'נסיעה לשם', formatMinutes(adv.driveMinutes)] : ['boot', 'סגנון', adv.style],
  ];
  return (
    <>
      <TeaserMap stops={adv.stops} origin={origin} height={150} />
      <div style={st.two}>
        {facts.map(([icon, label, value]) => (
          <div key={label} style={st.fact}>
            <Icon name={icon} size={20} style={{ color: '#C8641C', flexShrink: 0 }} />
            <span style={{ display: 'grid' }}>
              <small style={st.muted}>{label}</small>
              <b>{value}</b>
            </span>
          </div>
        ))}
      </div>
      {weather ? <p style={st.note}><Icon name={weather.icon} size={20} style={{ color: '#C8641C' }} /> {weatherLine(weather)}</p> : null}
    </>
  );
}

// תרגול: אימות הגעה לתחנה
function PracticeArrive({ stop }) {
  const [done, setDone] = useState(false);
  return (
    <>
      <section style={{ ...st.card, justifyItems: 'stretch', textAlign: 'start' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span style={{ ...st.pic, ...(stop.image ? { backgroundImage: `url(${thumb(stop.image, 384)})` } : null) }} aria-hidden="true" />
          <span style={{ display: 'grid', gap: 2 }}>
            <small style={st.muted}>תחנה 1</small>
            <b style={{ fontSize: 17 }}>{stop.name}</b>
          </span>
        </div>
        {done ? (
          <p role="status" style={st.ok}>הגעתם! בדרך האמיתית נפתחת עכשיו התחנה הבאה.</p>
        ) : (
          <button
            type="button"
            style={st.primary}
            onClick={() => {
              playArrive();
              haptic(60);
              setDone(true);
            }}
          >
            אימות נקודה
          </button>
        )}
      </section>
      <Options
        rows={[
          ['car', 'ניווט', 'בכל תחנה יש כפתור שפותח את Waze או Google Maps עד החניה, ומשם הליכה למקום.'],
          ['walk', 'דילוג', 'לא מתאים להגיע לתחנה? מדלגים וממשיכים לבאה.'],
          ['clock', 'עצירה', 'אפשר לעצור את ההרפתקה ולהמשיך ביום אחר.'],
        ]}
      />
    </>
  );
}

// תרגול: דירוג התחנה
function PracticeRate({ stop }) {
  const [rate, setRate] = useState(0);
  return (
    <>
      <section style={st.card}>
        <b style={{ fontSize: 17 }}>איך היה ב{stop.name}?</b>
        <div style={{ display: 'flex', gap: 2 }} role="radiogroup" aria-label="דירוג לתרגול">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rate === n} aria-label={`${n} מתוך 5`} style={st.rate} onClick={() => setRate(n)}>
              <img src="/phoenix-pin-2.png" alt="" style={{ width: 44, height: 44, objectFit: 'contain', filter: n <= rate ? 'none' : 'grayscale(1)', opacity: n <= rate ? 1 : 0.3 }} />
            </button>
          ))}
        </div>
        <small style={st.muted}>{rate ? 'מעולה! זה רק תרגול, הדירוג לא נשמר.' : 'נסו לתת ציפורים'}</small>
      </section>
      <Options
        rows={[
          ['camera', 'תמונות', 'מוסיפים בכל תחנה, או בסוף הטיול כתמונה למזכרת.'],
          ['users', 'המלצה', 'אתם מחליטים אם להציג אותה למטיילים אחרים.'],
        ]}
      />
    </>
  );
}

const st = {
  page: { minHeight: '100dvh', maxWidth: 480, margin: '0 auto', boxSizing: 'border-box', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 18px 0', display: 'flex', flexDirection: 'column', gap: 16, background: '#FBF8F3', color: '#1F2A33', fontFamily: '"Rubik", "Heebo", system-ui, sans-serif' },
  top: { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 },
  back: { width: 44, height: 44, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: 'inherit', flex: '0 0 auto' },
  bar: { flex: 1, height: 10, borderRadius: 99, background: '#EDE4D8', overflow: 'hidden' },
  fill: { display: 'block', height: '100%', borderRadius: 99, background: '#E8782A', transition: 'width .4s ease' },
  skip: { minHeight: 44, border: 0, background: 'none', color: '#6B6157', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit', padding: '0 4px' },
  guide: { display: 'flex', alignItems: 'flex-start', gap: 10 },
  bird: { width: 76, height: 76, objectFit: 'contain', flex: '0 0 auto' },
  bubble: { flex: 1, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: '6px 20px 20px 20px', padding: '12px 14px', display: 'grid', gap: 4 },
  title: { margin: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.25, textWrap: 'balance' },
  text: { margin: 0, fontSize: 15.5, lineHeight: 1.5, color: '#4C4A45' },
  body: { flex: 1, display: 'grid', gap: 12, alignContent: 'start' },
  plan: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 },
  planRow: { display: 'flex', alignItems: 'center', gap: 12, fontSize: 17, fontWeight: 600 },
  dot: { width: 44, height: 44, borderRadius: '50%', background: '#FFF0DF', color: '#C8641C', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  stack: { display: 'grid', gap: 10 },
  choice: { display: 'flex', alignItems: 'center', gap: 12, minHeight: 64, padding: '10px 14px', borderRadius: 18, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', textAlign: 'start', cursor: 'pointer', fontFamily: 'inherit' },
  on: { borderColor: '#E8782A', background: '#FFF4EA' },
  three: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  chip: { minHeight: 56, padding: '6px 4px', borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', color: 'inherit', fontWeight: 700, fontSize: 14, lineHeight: 1.25, cursor: 'pointer', fontFamily: 'inherit' },
  h2: { margin: '4px 0 0', fontSize: 16, fontWeight: 800 },
  muted: { color: '#6B6157', fontSize: 14, lineHeight: 1.45 },
  note: { margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, lineHeight: 1.45 },
  soft: { minHeight: 48, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  two: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  fact: { display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 16, padding: '10px 12px', minWidth: 0 },
  card: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 20, padding: 14, display: 'grid', gap: 10, justifyItems: 'center', alignContent: 'start', textAlign: 'center' },
  cover: { display: 'block', height: 170, background: '#F3EDE4 center/cover no-repeat', marginBottom: 8 },
  stops: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 },
  stop: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: 8 },
  pic: { width: 60, height: 60, borderRadius: 14, background: '#F3EDE4 center/cover no-repeat', flex: '0 0 auto' },
  options: { listStyle: 'none', margin: 0, padding: '2px 14px', background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 20 },
  option: { display: 'flex', gap: 12, padding: '11px 0' },
  rate: { background: 'none', border: 0, padding: 2, cursor: 'pointer', minHeight: 48 },
  ok: { margin: 0, background: '#E6F6EE', color: '#17784F', borderRadius: 14, padding: '11px 14px', fontWeight: 700, lineHeight: 1.45 },
  err: { margin: 0, color: '#B3261E', fontSize: 15, textAlign: 'center' },
  foot: { position: 'sticky', bottom: 0, display: 'grid', gap: 8, margin: '0 -18px', padding: '14px 18px calc(16px + env(safe-area-inset-bottom, 0px))', background: 'linear-gradient(to top, #FBF8F3 82%, rgba(251,248,243,0))' },
  primary: { minHeight: 54, width: '100%', border: 0, borderRadius: 16, background: '#E8782A', color: '#fff', fontWeight: 800, fontSize: 18, cursor: 'pointer', fontFamily: 'inherit' },
  second: { minHeight: 50, width: '100%', borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', color: '#B4561B', fontWeight: 700, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit' },
  link: { minHeight: 44, border: 0, background: 'none', color: '#6B6157', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
};
