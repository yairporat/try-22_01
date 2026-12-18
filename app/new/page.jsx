'use client';

// "הרפתקאה חדשה": הכפתור העגול בסרגל התחתון.
// בוחרים "הפתע אותי" או "התאמה אישית" (אזור, משך, סגנון ההרפתקה), מאיפה יוצאים ומתי – ומקבלים הרפתקה.
// אפשר להגיע לכאן עם בחירות מוכנות: /new?region=גולן&duration=חצי יום&style=ברגוע&mode=custom

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { REGIONS, DURATIONS, STYLES, PICK_TYPES, styleFrom, normalizeDuration } from '../../lib/adventure';
import { loadProfile, loadWallet, restoreProfile } from '../../lib/profile';
import { loadVisited } from '../../lib/visited';
import Icon from '../../components/Icon';
import { AREAS, areaOf, isArea, normalizeRegion } from '../../lib/regions';
import { israelToday } from '../../lib/traffic';
import OriginPicker from '../../components/OriginPicker';
import EndPicker from '../../components/EndPicker';
import TabBar from '../../components/TabBar';
import { T, useSite } from '../../components/Site';

const AREA_ICON = { צפון: 'mountain', מרכז: 'waves', דרום: 'dune' };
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
  const [heroImg, setHeroImg] = useState(null);
  const [whenOpen, setWhenOpen] = useState(false); // בחירת יום ושעה // תמונה אמיתית של מקום מומלץ, לראש המסך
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
      // תמונה למעלה: ממקום מומלץ, ואם אין – מכל מקום שיש לו תמונה
      const pick = (list) => {
        const pool = (Array.isArray(list) ? list : []).filter((x) => x.image);
        return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      };
      fetch('/api/places')
        .then((r) => r.json())
        .then((list) => pick(list) || fetch('/api/places?all=1').then((r) => r.json()).then(pick))
        .then((p) => p && setHeroImg(p))
        .catch(() => {});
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
        {/* למעלה: תמונה אמיתית של אחד המקומות (מתחלפת), השם, הנקודות והפרופיל, והכותרת */}
        <header className="photoHead" style={heroImg ? { backgroundImage: `url(${heroImg.image})` } : undefined}>
          <div className="topRow">
            <span className="brand">
              <img src="/phoenix-pin.png" alt="" />
              <span>THE HIDDEN VALLEY</span>
            </span>
            {hud ? (
              <span className="hudText" title="המטבעות שלי">
                <img src="/coin.png" alt="" />
                {hud.coins.toLocaleString('he-IL')}
              </span>
            ) : null}
            {/* עיגול להגדרות ולפרופיל */}
            <button type="button" className="meDot" onClick={() => router.push('/profile')} aria-label="הגדרות ופרופיל">
              {meInitial || <Icon name="users" size={18} />}
            </button>
          </div>
          <div className="cap">
            <T k="new.title" as="h1" className="q" />
            {heroImg ? <small className="where">{heroImg.name}</small> : null}
          </div>
        </header>
        <section className="hero">

          {/* מאיפה יוצאים ואיפה מסיימים – בכרטיס אחד */}
          <div className="routeCard">
            <OriginPicker />
            <EndPicker value={end} onChange={setEnd} />
          </div>

          {/* "הפתע אותי" / "התאמה אישית" – מתג אחד */}
          <div className="seg" role="radiogroup" aria-label="איך בוחרים">
            <button type="button" role="radio" className={`segBtn${mode === 'surprise' ? ' on' : ''}`} aria-checked={mode === 'surprise'} onClick={() => setMode('surprise')}>
              <T k="new.surprise" />
            </button>
            <button type="button" role="radio" className={`segBtn${mode === 'custom' ? ' on' : ''}`} aria-checked={mode === 'custom'} onClick={() => setMode('custom')}>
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

          {/* מתי יוצאים – שורה אחת ("היום · עכשיו"). לחיצה פותחת את הבחירה */}
          <div className="whenCard">
            <button type="button" className="whenRow" onClick={() => setWhenOpen((v) => !v)} aria-expanded={whenOpen}>
              <Icon name="calendar" size={18} style={{ color: 'var(--or-ink)' }} />
              <span>
                {date === israelToday() ? 'היום' : new Date(`${date}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}
                {' · '}
                {depart ? `יוצאים ב-${depart}` : date === israelToday() ? 'יוצאים עכשיו' : 'בבוקר (08:00)'}
              </span>
              <span className="whenEdit">{whenOpen ? 'סגירה' : 'שינוי'}</span>
            </button>
            {whenOpen ? (
              <div className="whenBody">
                <input
                  type="date"
                  className="chip dateIn"
                  value={date}
                  min={israelToday()}
                  onChange={(e) => setDate(e.target.value || israelToday())}
                  aria-label="תאריך היציאה"
                />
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
              </div>
            ) : null}
          </div>

          <label className="newOnly">
            <input type="checkbox" checked={newOnly} onChange={(e) => setNewOnly(e.target.checked)} />
            <T k="new.newOnly" />
          </label>

          {/* הכפתור נשאר תמיד בתחתית המסך (מעל סרגל הלשוניות), גם כשגוללים */}
          <div className="findBar">
          <button type="button" className={`find${ready ? ' ready' : ''}`} disabled={!ready} onClick={find}>
            {t('new.find')}
          </button>
          </div>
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
        .photoHead { margin: 0 -18px; height: calc(270px + env(safe-area-inset-top, 0px)); padding-top: calc(14px + env(safe-area-inset-top, 0px)) !important; position: relative; display: flex; flex-direction: column; justify-content: space-between; padding: 14px 18px 18px; box-sizing: border-box; background: #6B7F5C center 45% / cover no-repeat; color: #fff; }
        .photoHead::before { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.38), rgba(0,0,0,0) 38%, rgba(0,0,0,.55)); }
        .photoHead > * { position: relative; }
        .topRow { display: flex; align-items: center; gap: 10px; }
        .brand { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; font-size: 12px; letter-spacing: .06em; white-space: nowrap; }
        .brand img { width: 24px; height: 24px; object-fit: contain; filter: brightness(0) invert(1); }
        .hudText { margin-inline-start: auto; display: inline-flex; align-items: center; gap: 5px; font-size: 14px; font-weight: 700; }
        .hudText img { width: 22px; height: 22px; }
        .meDot { width: 36px; height: 36px; border-radius: 50%; border: 0; background: #fff; color: var(--ink); font-size: 15px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; flex: 0 0 auto; }
        .meDot:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
        .cap { display: grid; gap: 4px; }
        .routeCard { display: grid; gap: 0; background: #fff; border: 1.5px solid var(--line); border-radius: 16px; padding: 4px 6px; }
        .routeCard > * { margin: 0 !important; }
        .routeCard > * + * { border-top: 1px solid var(--line); }
        .seg { display: flex; background: #EFE9E0; border-radius: 12px; padding: 3px; }
        .segBtn { flex: 1; border: 0; background: none; border-radius: 10px; padding: 11px 0; font-weight: 700; font-size: 15px; color: #5E5347; cursor: pointer; }
        .segBtn.on { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
        .whenCard { background: #fff; border: 1.5px solid var(--line); border-radius: 16px; }
        .whenRow { width: 100%; display: flex; align-items: center; gap: 10px; border: 0; background: none; padding: 13px 14px; font-size: 15px; font-weight: 600; cursor: pointer; text-align: right; }
        .whenRow > span:first-of-type { flex: 1; }
        .whenEdit { color: var(--or-ink); font-weight: 700; font-size: 14px; }
        .whenBody { display: grid; gap: 8px; padding: 0 12px 12px; }
        .q { margin: 0; font-size: 32px; font-weight: 800; line-height: 1.08; text-wrap: balance; }
        .where { font-size: 12px; opacity: .8; }
        .hero { display: flex; flex-direction: column; gap: 14px; }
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
        .find { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 58px; border: none; border-radius: 14px; font-size: 18px; font-weight: 700; letter-spacing: .02em; color: #fff;  background: #F1C9A8; cursor: not-allowed; }
        .findBar { position: sticky; bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 20; margin: 0 -18px; padding: 16px 18px 12px; background: linear-gradient(to top, #FBF8F3 70%, rgba(251,248,243,0)); }
        .find.ready { cursor: pointer; background: var(--or); box-shadow: none; }
        .find.ready:active { transform: scale(.99); }
        .arrow { width: 30px; height: 30px; border-radius: 50%; background: rgba(255,255,255,.3); display: flex; align-items: center; justify-content: center; }
        .tile:focus-visible, .chip:focus-visible, .find:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) { .panel { animation: none; } }
      `}</style>
    </div>
  );
}
