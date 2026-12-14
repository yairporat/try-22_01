'use client';

// "הרפתקאה חדשה": הכפתור העגול בסרגל התחתון.
// בוחרים "הפתע אותי" או "התאמה אישית" (אזור, משך, סגנון ההרפתקה), מאיפה יוצאים ומתי – ומקבלים הרפתקה.
// אפשר להגיע לכאן עם בחירות מוכנות: /new?region=גולן&duration=חצי יום&style=ברגוע&mode=custom

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { REGIONS, DURATIONS, STYLES, PICK_TYPES, styleFrom, normalizeDuration } from '../../lib/adventure';
import { loadProfile, loadWallet, restoreProfile } from '../../lib/profile';
import { loadVisited } from '../../lib/visited';
import { AREAS, areaOf, isArea, normalizeRegion } from '../../lib/regions';
import { israelToday } from '../../lib/traffic';
import OriginPicker from '../../components/OriginPicker';
import EndPicker from '../../components/EndPicker';
import TabBar from '../../components/TabBar';
import { T, useSite } from '../../components/Site';

const AREA_EMOJI = { צפון: '⛰️', מרכז: '🌊', דרום: '🏜️' };
const TIMES = [];
for (let m = 5 * 60; m <= 18 * 60; m += 30) TIMES.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`);

export default function NewAdventurePage() {
  return (
    <Suspense>
      <NewAdventure />
    </Suspense>
  );
}

function NewAdventure() {
  const [meInitial, setMeInitial] = useState(''); // האות הראשונה של השם – בעיגול ההגדרות
  const [hud, setHud] = useState(null); // הנקודות שלי ומספר המקומות שביקרתי – בראש המסך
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

  useEffect(() => {
    restoreProfile().then((p) => {
      if (!p) router.replace('/welcome');
      else setMeInitial((p.name || '').trim().charAt(0));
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
    if (/^\d{2}:\d{2}$/.test(params.get('depart') || '')) setDepart(params.get('depart'));
    if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') && params.get('date') >= israelToday()) setDate(params.get('date'));
    if (params.get('newOnly') === '0') setNewOnly(false);
    const el = Number(params.get('elat'));
    const eg = Number(params.get('elng'));
    if (params.get('elat') && Number.isFinite(el) && Number.isFinite(eg)) setEnd({ lat: el, lng: eg, label: params.get('elabel') || 'נקודת הסיום' });
  }, [params, router]);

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
      <main className="screen thv-page">
        <div className="topRow">
          {/* עיגול להגדרות ולפרופיל – בצד ימין */}
          <button type="button" className="meDot" onClick={() => router.push('/profile')} aria-label="הגדרות ופרופיל">
            {meInitial || '⚙️'}
          </button>
          {hud ? (
            <>
              <span className="hudChip coins" title="הנקודות שלי">
                <img src="/coin.png" alt="" />
                {hud.coins.toLocaleString('he-IL')}
              </span>
              <span className="hudChip places" title="מקומות שביקרתי בהם">
                💚 {hud.places} מקומות
              </span>
            </>
          ) : null}
        </div>
        <div className="bird">
          <img src="/phoenix-3d.webp" alt="THV" />
        </div>
        <T k="new.title" as="h1" className="q" />
        <section className="hero">

          <OriginPicker />
          <div style={{ marginTop: 8 }}>
            <EndPicker value={end} onChange={setEnd} />
          </div>

          <div className="tiles">
            <button type="button" className={`tile${mode === 'surprise' ? ' on' : ''}`} aria-pressed={mode === 'surprise'} onClick={() => setMode('surprise')}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z" />
              </svg>
              <T k="new.surprise" />
            </button>
            <button type="button" className={`tile${mode === 'custom' ? ' on' : ''}`} aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
                <circle cx="16" cy="6" r="2" />
                <circle cx="10" cy="12" r="2" />
                <circle cx="18" cy="18" r="2" />
              </svg>
              <T k="new.custom" />
            </button>
          </div>

          {mode === 'surprise' && <T k="new.surpriseNote" as="p" className="note" />}

          {mode === 'surprise' && (
            <div className="panel">
              <div className="group">
                <span className="label">משך (לא חובה)</span>
                <div className="three">
                  {DURATIONS.map((label) => (
                    <button
                      key={label}
                      type="button"
                      className={`chip${duration === label ? ' on' : ''}`}
                      aria-pressed={duration === label}
                      onClick={() => setDuration(duration === label ? '' : label)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'custom' && (
            <div className="panel">
              <div className="group">
                <span className="label">אזור</span>
                {end ? (
                  <p style={{ margin: 0, fontSize: 14, color: '#3A4658' }}>🛣️ התחנות יהיו לאורך הדרך עד {end.label} – בלי סטייה גדולה ממנה.</p>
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
                          <span className="emo" aria-hidden="true">{AREA_EMOJI[a]}</span>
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
              <div className="group">
                <span className="label">משך</span>
                <div className="three">{chips(DURATIONS, duration, setDuration)}</div>
              </div>
              <div className="group">
                <span className="label">סגנון ההרפתקה</span>
                <div className="three">{chips(STYLES, style, setStyle)}</div>
              </div>
              <div className="group">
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
            </div>
          )}

          <div className="depart">
            <span className="label">📅 באיזה יום?</span>
            <input
              type="date"
              className="chip dateIn on"
              value={date}
              min={israelToday()}
              onChange={(e) => setDate(e.target.value || israelToday())}
              aria-label="תאריך היציאה"
            />
            <span className="label">🕒 מתי יוצאים?</span>
            <div className="departRow">
              <button type="button" className={`chip${!depart ? ' on' : ''}`} aria-pressed={!depart} onClick={() => setDepart('')}>
                {date === israelToday() ? 'עכשיו' : 'בבוקר (08:00)'}
              </button>
              <select className={`chip sel${depart ? ' on' : ''}`} value={depart} onChange={(e) => setDepart(e.target.value)} aria-label="שעת יציאה">
                <option value="">בשעה...</option>
                {TIMES.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </div>
            <T k="new.trafficNote" as="small" className="small" />
          </div>

          <label className="newOnly">
            <input type="checkbox" checked={newOnly} onChange={(e) => setNewOnly(e.target.checked)} />
            <T k="new.newOnly" />
          </label>

          {/* הכפתור נשאר תמיד בתחתית המסך (מעל סרגל הלשוניות), גם כשגוללים */}
          <div className="findBar">
          <button type="button" className={`find${ready ? ' ready' : ''}`} disabled={!ready} onClick={find}>
            {t('new.find')}
            <span className="arrow" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </span>
          </button>
          </div>
        </section>
      </main>

      <TabBar active="new" />

      <style>{`
        :root { --ink:#16324A; --muted:#6B859A; --line:#E5EEF4; --or:#FFA14A; --or-dark:#D9741F; --or-pale:#FFF0DF; --or-ink:#B3561A; }
        html, body { margin: 0; background: #fff; color: var(--ink); }
        button, select, input { font: inherit; color: inherit; }
        /* שמיים בהירים: תכלת למעלה שמתבהר ללבן, עם עננים */
        .app { min-height: 100dvh; font-family: "Rubik", system-ui, -apple-system, sans-serif; background: linear-gradient(180deg,#5EC8FF 0px,#9EE0FF 170px,#E6F6FF 330px,#FFFFFF 470px) no-repeat, #fff; position: relative; overflow-x: clip; }
        .app::before, .app::after { content: ""; position: absolute; background: #fff; border-radius: 99px; opacity: .85; pointer-events: none; }
        .app::before { width: 130px; height: 36px; top: 110px; right: -34px; }
        .app::after { width: 92px; height: 26px; top: 196px; left: -20px; }
        .screen { max-width: 480px; margin: 0 auto; padding: 16px 18px 120px; box-sizing: border-box; display: flex; flex-direction: column; gap: 14px; position: relative; z-index: 1; }
        .topRow { display: flex; align-items: center; gap: 8px; }
        .meDot { width: 44px; height: 44px; border-radius: 50%; border: 3px solid #fff; background: var(--or); color: #fff; font-size: 18px; font-weight: 900; box-shadow: 0 4px 0 var(--or-dark); cursor: pointer; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; }
        .meDot:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
        .hudChip { display: inline-flex; align-items: center; gap: 5px; background: #fff; border-radius: 14px; padding: 7px 11px; font-weight: 900; font-size: 15px; box-shadow: 0 3px 0 #BFE6FA; }
        .hudChip img { width: 20px; height: 20px; }
        .hudChip.places { margin-inline-start: auto; color: #4C9A00; }
        .bird { display: flex; justify-content: center; margin: -4px 0 -10px; }
        .bird img { height: 168px; width: auto; filter: drop-shadow(0 10px 0 rgba(0,80,130,.10)); animation: hover 3.2s ease-in-out infinite; }
        @keyframes hover { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
        .q { margin: 0 auto; width: max-content; max-width: 100%; box-sizing: border-box; background: #fff; border-radius: 18px; padding: 10px 18px; font-size: 19px; font-weight: 900; text-align: center; box-shadow: 0 4px 0 #CDE9F7; }
        .hero { display: flex; flex-direction: column; gap: 14px; }
        .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .tile { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 8px; border-radius: 20px; font-size: 16px; font-weight: 900; cursor: pointer; min-height: 78px; border: 2px solid var(--line); background: #fff; color: var(--ink); box-shadow: 0 5px 0 var(--line); }
        .tile.on { background: var(--or-pale); border-color: var(--or); color: var(--or-ink); box-shadow: 0 5px 0 var(--or-dark); }
        .tile:active, .chip:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--line); }
        .note { margin: 0; font-size: 13px; color: var(--muted); text-align: center; font-weight: 600; }
        .panel { display: flex; flex-direction: column; gap: 14px; background: #fff; border-radius: 24px; padding: 14px; border: 2px solid var(--line); box-shadow: 0 5px 0 var(--line); animation: open .2s ease-out; }
        @keyframes open { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        .group, .depart { display: flex; flex-direction: column; gap: 8px; }
        .depart { background: #fff; border-radius: 24px; padding: 14px; border: 2px solid var(--line); box-shadow: 0 5px 0 var(--line); }
        .label { font-size: 14px; font-weight: 900; color: #7A93A8; }
        .wrap { display: flex; flex-wrap: wrap; gap: 8px; }
        .three { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
        .four { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
        .dateIn { width: 100%; box-sizing: border-box; text-align: center; font-weight: 800; min-height: 46px; }
        .subAreas { display: grid; gap: 8px; margin-top: 10px; padding: 10px; border-radius: 16px; background: #F3FAFF; animation: thvIn .25s ease-out; }
        .subLabel { font-size: 13px; font-weight: 800; color: #6B859A; }
        .chip.sub { font-size: 14px; min-height: 40px; }
        @keyframes thvIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
        .departRow { display: grid; grid-template-columns: 1fr 1.4fr; gap: 8px; }
        .chip { border: 2px solid var(--line); background: #fff; color: var(--ink); border-radius: 14px; padding: 8px 10px; font-size: 14px; font-weight: 800; cursor: pointer; min-height: 42px; box-shadow: 0 4px 0 var(--line); }
        .chip.on { border-color: var(--or); background: var(--or-pale); color: var(--or-ink); box-shadow: 0 4px 0 var(--or-dark); }
        .chip.area { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 16px; min-height: 76px; justify-content: center; }
        .chip .emo { font-size: 26px; line-height: 1; }
        .chip.sel { appearance: none; text-align: center; }
        .chip.check { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
        .chip .box { width: 16px; height: 16px; border-radius: 5px; border: 2px solid #A9BCCB; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 900; line-height: 1; }
        .chip.on .box { border-color: var(--or); background: var(--or); color: #fff; }
        .small { font-size: 12px; color: var(--muted); }
        .newOnly { display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 800; color: var(--ink); cursor: pointer; background: #fff; border: 2px solid var(--line); box-shadow: 0 4px 0 var(--line); border-radius: 18px; padding: 12px 14px; }
        .newOnly input { width: 22px; height: 22px; accent-color: var(--or); }
        .find { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 58px; border: none; border-radius: 18px; font-size: 19px; font-weight: 900; letter-spacing: .02em; color: #fff; text-shadow: 0 1px 0 rgba(150,60,0,.25); background: #FFCF9F; cursor: not-allowed; }
        .findBar { position: sticky; bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 20; margin: 0 -18px; padding: 16px 18px 12px; background: linear-gradient(to top, #FFFFFF 70%, rgba(255,255,255,0)); }
        .find.ready { cursor: pointer; background: var(--or); box-shadow: 0 6px 0 var(--or-dark); }
        .find.ready:active { transform: translateY(4px); box-shadow: 0 2px 0 var(--or-dark); }
        .arrow { width: 30px; height: 30px; border-radius: 50%; background: rgba(255,255,255,.3); display: flex; align-items: center; justify-content: center; }
        .tile:focus-visible, .chip:focus-visible, .find:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .bird img, .panel { animation: none; } }
      `}</style>
    </div>
  );
}
