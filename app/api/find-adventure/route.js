import { AREAS, areaOf, inRegion, normalizeRegion } from '../../../lib/regions';
import { findAdventure, validatePlaces, buildCurated, replaceStop, addStop, REGIONS, setTripEnd, setTripPath, setLearning, durationLimit, misfit } from '../../../lib/adventure';
import { driveLeg, fastestRoute, hasLiveRoutes, stopDetours } from '../../../lib/liveRoutes';
import { similarAdventures, asSuggestion, keyOf } from '../../../lib/similar';
import { blendPool, flows, unblend } from '../../../lib/blend';
import { notOffered } from '../../../lib/offer';
import { closedThatDay, darkNote, dayProblems as problemsOf, dayWhy as whyOf, notAtNight, tooLate as lateAt } from '../../../lib/daylight';
import { aroundPlace } from '../../../lib/aroundPlace';
import { getLearning } from '../../../lib/learning';
import { loadPlaces, loadCurated } from '../../../lib/places';
import { departureOn } from '../../../lib/traffic';
import { findBreakStop, findWayStops, LONG_DRIVE_MIN } from '../../../lib/waystops';
import { routeLine } from '../../../lib/routeLine';
import { formatMinutes, hasCoords, osrmDrive } from '../../../lib/travel';
import { SCORE_CRITERIA } from '../../../lib/scores';
import { getPublicRatings } from '../../../lib/runs';
import { weatherFor, weatherSummary } from '../../../lib/weather';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// כמה מקומות יש באזור, וכמה מהם עוד לא ביקרתי – כדי להסביר אם באמת הייתי בכולם,
// או שיש עוד מקומות חדשים שפשוט לא מתאימים למה שבחרתי (סגנון / סוגים)
function freshInfo(places, regions, exclude) {
  const ex = new Set(exclude || []);
  const inArea = places.filter((p) => regions.includes(p.region));
  return { total: inArea.length, unvisited: inArea.filter((p) => !ex.has(p.id)).length };
}

export async function GET(request) {
  const started = Date.now();
  let places;
  try {
    places = await loadPlaces();
  } catch (e) {
    return Response.json({ error: 'לא הצלחתי לטעון את רשימת המקומות.' }, { status: 500 });
  }
  const errors = validatePlaces(places);
  if (errors.length) {
    return Response.json({ error: 'יש שגיאות ברשימת המקומות', details: errors }, { status: 500 });
  }

  const q = request.nextUrl.searchParams;
  // ?night=1: לא נשאר אור להרפתקה כזאת, אז נותנים אותה גם בחושך, עם הערה (darkNote). בודקים רק שהמקום פתוח, ובלי מקומות קשים ושמורות (notAtNight)
  const night = q.get('night') === '1';
  const dayProblems = (stops, plan) => problemsOf(stops, plan).filter((x) => !night || x.kind !== 'dark');
  const tooLate = (at) => !night && lateAt(at);
  const dayWhy = (at, kinds) => (night ? 'לא מצאנו עכשיו מקום פתוח שמתאים גם לחושך.' : whyOf(at, kinds));
  // נקודת היציאה (המיקום שלי או עיר), אם ידועה
  const olat = Number(q.get('olat'));
  const olng = Number(q.get('olng'));
  const origin =
    q.get('olat') && Number.isFinite(olat) && Number.isFinite(olng)
      ? { lat: olat, lng: olng, label: (q.get('olabel') || 'המיקום שלך').slice(0, 40) }
      : null;
  // נקודת הסיום (?elat=&elng=&elabel=) – טיול בכיוון אחד. בלי – חוזרים לנקודת היציאה
  const elat = Number(q.get('elat'));
  const elng = Number(q.get('elng'));
  const end =
    origin && q.get('elat') && Number.isFinite(elat) && Number.isFinite(elng)
      ? { lat: elat, lng: elng, label: (q.get('elabel') || 'נקודת הסיום').slice(0, 40) }
      : null;
  setTripEnd(end);
  // אזור: אחד מ-8 האזורים, או רק צפון / מרכז / דרום – ואז בוחרים אחד מהאזורים שבו (קרוב יותר = סיכוי גבוה יותר)
  // (כשמשנים הרפתקה קיימת – נשארים באזור של התחנות שלה, בלי הגרלה חדשה)
  const firstStop = (q.get('stops') || '').split(',')[0];
  const stopRegion = firstStop && places.find((p) => p.id === firstStop)?.region;
  const asked = normalizeRegion(q.get('region')) || null;
  // "רק מקומות שלא הייתי בהם": מגרילים רק מבין האזורים שיש בהם מקומות חדשים
  const seenIds = new Set((q.get('exclude') || '').split(',').filter(Boolean));
  let regionParam = AREAS[asked] && AREAS[asked].includes(stopRegion) ? stopRegion : pickRegion(asked, places.filter((p) => !seenIds.has(p.id)), origin);
  // מה שנלמד מהמשוב של המטיילים – משפיע על בחירת המקומות והשילובים
  // שעת היציאה (?depart=08:30), לפיה מחושבים הפקקים. בלי – יוצאים עכשיו
  // ובתאריך (?date=2026-12-20), ברירת מחדל – היום
  let departAt = departureOn(q.get('date'), q.get('depart')).toISOString();
  // ממקום מומלץ לא בוחרים שעה. אחר הצהריים ובלילה – בונים לבוקר הקרוב, ולא לעכשיו בחושך
  if (q.get('untimed') === '1' && !q.get('depart')) {
    const h = Number(new Date(departAt).toLocaleString('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hourCycle: 'h23' }));
    if (h >= 14 || h < 7) departAt = morning(h >= 14 ? Date.parse(departAt) + 86400000 : departAt);
  }
  // טיול בכיוון אחד: הדרך הכי מהירה בשעת היציאה (TomTom, עם פקקים – כמו Waze). התחנות נבחרות לאורכה
  const fastest = end ? await fastestRoute(origin, end, departAt) : null;
  const learning = await getLearning(places).catch(() => null);
  // המנוע שומר את פרטי הטיול בזיכרון משותף: אחרי כל המתנה לשרת אחר מגדירים אותם שוב,
  // כדי שחיפוש של משתמש אחר שרץ באותו רגע לא יתערבב
  // מזג האוויר בשעות הטיול, בכל מקום. הרפתקה שכבר בחרו (שמורה / מומלצת) – לא משתנה, רק מוצגת עם התחזית
  const chosen = q.get('curated') || q.get('pick') || (q.get('stops') && q.get('addOne') !== '1' && q.get('replace') === null);
  // באזור שבו מחפשים – תחזית לנקודה של כל מקום. בשאר הארץ מספיקה תחזית כללית
  const tripMinutes = durationLimit(q.get('duration')) || 480;
  const wanted = q.get('id') && q.get('untimed') === '1' ? places.find((p) => p.id === q.get('id')) : null; // הרפתקה שכוללת מקום מסוים
  const around = wanted ? [wanted.region] : AREAS[asked] && !AREAS[asked].includes(stopRegion) ? AREAS[asked] : [regionParam];
  const wx = chosen ? new Map() : await weatherFor(places, departAt, tripMinutes, (p) => around.includes(p.region)).catch(() => new Map());
  const off = notOffered(places, departAt); // מקומות בדיקה, מחוץ לעונה, או סגורים ביום הזה (lib/offer.js)
  if (wanted && closedThatDay(wanted, departAt)) return Response.json({ error: `${wanted.name}: מותר לבקר כאן רק בשישי ובשבת. נסו שוב בסוף השבוע.` }, { status: 400 });
  if (night) off.never.push(...places.filter((p) => notAtNight(p)).map((p) => p.id));
  const offer = places.filter((p) => p === wanted || !off.never.includes(p.id));
  const risky = [...new Set([...places.filter((p) => wx.get(p.id)?.level === 2).map((p) => p.id), ...off.never])]; // מסוכן או לא מוצע – אף פעם
  const unpleasant = [...new Set([...places.filter((p) => wx.get(p.id)?.level === 1).map((p) => p.id), ...off.later])]; // רק אם אין טוב יותר
  const buildWith = ({ pool = offer, ...choice }, to = end) => {
    setTripEnd(to);
    setTripPath(to ? fastest?.points || null : null);
    setLearning(learning);
    // ההמלצות נבנות כאן (similar), עם בדיקת אור יום ושעות – ולא בתוך המנוע
    return findAdventure(pool, { ...choice, noSuggestion: true });
  };
  // ---- אור יום ושעות פתיחה (lib/daylight.js) ----
  let dayIssue = null; // למה ירדו מקומות: ['dark' | 'closed']
  const noted = (kinds) => (dayIssue = [...new Set([...(dayIssue || []), ...kinds])]);
  // אותן תחנות בסדר אחר, אם רק הסדר גורם להגיע מאוחר מדי. null – אין סדר מתאים
  const arrange = (a, at) => {
    if (!dayProblems(a.stops, a.plan).length) return a;
    const limit = a.fit?.fits ? a.fit.limitMinutes + 15 : Infinity;
    const o = a.plan.origin || null;
    let best = null;
    for (const order of orders(a.stops.map((s) => s.id)).slice(1)) {
      const c = buildCurated(places, { id: 'order', name: a.title, stops: order }, o, at);
      if (c.stops.length !== order.length || dayProblems(c.stops, c.plan).length || c.plan.totalMinutes > Math.min(limit, a.plan.totalMinutes + 40)) continue;
      if (!best || c.plan.totalMinutes < best.plan.totalMinutes) best = c;
    }
    if (!best) return null;
    const way = new Map(a.stops.map((s) => [s.id, s]));
    return { ...a, stops: best.stops.map((s) => way.get(s.id)), plan: best.plan, totalMinutes: best.totalMinutes, ...(a.fit ? { fit: { ...a.fit, totalMinutes: best.plan.totalMinutes, overMinutes: 0 } } : null) };
  };
  const nothing = (a, at) => ({ ...a, stops: [], surprise: undefined, styleFallback: undefined, fit: { ...a.fit, fits: false, reason: 'empty', overMinutes: 0, limitMinutes: a.fit?.limitMinutes || tripMinutes, suggestion: null, why: dayWhy(at, dayIssue || undefined), late: !night && (!dayIssue || dayIssue.includes('dark')) } }); // late – לא נשאר אור: קודם שואלים אם לשנות יום
  // בונה הרפתקה שכולה באור יום ובשעות הפתיחה: משנה סדר, ואם לא מספיק – מחליפה את המקומות שלא מתאימים
  const buildSafe = (choice, to = end, tries = 6) => {
    const at = choice.departAt || departAt;
    let a = buildWith(choice, to);
    if (tooLate(at)) {
      noted(['dark']);
      return nothing(a, at);
    }
    const bad = [];
    for (let i = 0; i < tries; i++) {
      if (!a.stops?.length) return bad.length && a.fit && !a.noFresh ? nothing(a, at) : a;
      const ok = arrange(a, at);
      if (ok) return ok;
      const found = dayProblems(a.stops, a.plan);
      noted(found.map((x) => x.kind));
      bad.push(...found.map((x) => x.id));
      a = buildWith({ ...choice, avoid: [...(choice.avoid || []), ...bad] }, to);
    }
    return a.stops?.length && arrange(a, at) || nothing(a, at);
  };
  const worth = (a) => (!a.stops?.length ? 0 : a.surprise ? 3 : !a.fit?.fits ? 1 : a.styleFallback ? 2 : 3);
  const build = (choice) => {
    const best = buildSafe({ ...choice, avoid: [...risky, ...unpleasant] });
    if (!unpleasant.length || worth(best) === 3) return best;
    const other = buildSafe({ ...choice, avoid: risky });
    if (worth(other) > worth(best)) return other;
    // אין הרפתקה גם כך וגם כך: הסיבה שמוצגת – האמיתית, ולא "מזג האוויר" בגלל מקום שהוא רק פחות מתאים
    return worth(best) <= 1 && best.fit && other.fit && !best.noFresh && !other.noFresh ? { ...best, fit: { ...best.fit, why: other.fit.why } } : best;
  };
  // הזמן שמוצג הוא האמיתי (כבישים ופקקים), ולא הערכה. מי שחורגת מהזמן שביקשו, או מגיעה למקום בחושך – לא מוצעת (נכנסת ל-missed)
  const vet = async (list, missed, more = 0) => {
    const good = [];
    for (let i = 0; i < Math.min(list.length, 6) && (i === 0 || good.length < 2); i += 3)
      for (const o of await Promise.all(list.slice(i, i + 3).map(async (x) => {
        const plan = (await realTimes(x.a.plan, x.a.plan?.origin, x.a.stops, x.a.plan?.end, x.a.plan?.departAt || departAt)) || x.a.plan;
        return { ...x, a: { ...x.a, plan, totalMinutes: plan.visitMinutes + plan.betweenMinutes } };
      }))) {
        const max = durationLimit(o.a.duration) || tripMinutes;
        const over = o.a.plan.totalMinutes - max;
        const dark = dayProblems(o.a.stops, o.a.plan);
        if (dark.length) noted(dark.map((x) => x.kind));
        if (!dark.length && over <= (max >= 600 ? 30 : 15) + more) good.push({ ...o, over });
        else missed.push({ ...o, over, dark: dark.length });
      }
    return good;
  };
  // תמיד יש המלצה: ההרפתקאות הכי דומות למה שביקשו (lib/similar.js). קודם בלי מקומות שפחות נעימים היום,
  // אחר כך גם איתם. טיול לנקודת סיום שאין לאורכו כלום – הלוך וחזור. ואם היום מסוכן בכל מקום – ביום הקרוב שמתאים
  const similar = async (choice, regions, count = 1, timeFirst = false) => {
    const nowhere = offer.filter((p) => !hasCoords(p)).map((p) => p.id); // בלי מיקום אי אפשר לבדוק מרחק ומזג אוויר
    const tries = [
      { avoid: [...risky, ...unpleasant], to: end },
      ...(unpleasant.length ? [{ avoid: risky, to: end }] : []),
      ...(end ? [{ avoid: [...risky, ...unpleasant], to: null }, { avoid: risky, to: null }] : []),
    ];
    const missed = [];
    // בזמנים האמיתיים. מה שלא עבר – מחפשים אחרות במקומו, קצרות יותר בכל פעם. dress: מה מוסיפים להמלצה (יום אחר, הלוך וחזור)
    const attempt = async (args, dress = (x) => x) => {
      const from = missed.length;
      const dead = new Set();
      for (const slack of [0, 30, 60, 90]) {
        if (slack && Date.now() - started > 9000 && missed.some((m) => !m.dark)) break; // לא משאירים את המשתמש לחכות
        const found = similarAdventures({ places: offer, regions, count, timeFirst, ...args, dead, skip: missed.slice(from).map((m) => keyOf(m.a)), choice: { ...args.choice, slack } });
        const at = missed.length;
        const good = await vet(found, missed);
        for (let i = at; i < missed.length; i++) missed[i] = dress(missed[i]);
        if (good.length) return good.map(dress);
        if (!found.length) break;
      }
      return [];
    };
    for (const t of tooLate(departAt) ? [] : tries) {
      const found = await attempt(
        { choice, oneWay: !!t.to, build: (c) => buildSafe({ ...c, avoid: [...t.avoid, ...nowhere] }, t.to, 2) },
        (x) => (end && !t.to ? { ...x, diffs: [...x.diffs, 'הלוך וחזור, בלי נקודת הסיום'], extra: { roundTrip: true } } : x),
      );
      if (found.length) return found;
    }
    // לא נכנסת בזמן: הכי קצרה, ואומרים בכמה היא ארוכה. רק אם אין אף אחת שנכנסת
    const late = () => missed.filter((m) => !m.dark).sort((x, y) => x.over - y.over).slice(0, 1).map((m) => ({ ...m, diffs: [...m.diffs.filter((d) => !/כולל נסיעות$/.test(d)), `ארוכה ב-${formatMinutes(m.over)} מ${m.a.duration}`] }));
    if (!dayIssue && late().length) return late();
    // מאוחר מדי, או מזג אוויר מסוכן: אותו דבר בבוקר של אותו יום (אם עוד לא עבר), או באחד הימים הקרובים
    const early = new Date(departAt).toLocaleString('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hourCycle: 'h23' });
    const keepHour = Number(early) >= 6 && Number(early) <= 9;
    for (let d = 0; d <= 4; d++) {
      const day0 = Date.parse(departAt) + d * 86400000;
      const at = keepHour ? new Date(day0).toISOString() : morning(day0);
      if (Date.parse(at) < Date.now() || at === departAt) continue;
      const day = new Date(at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
      const wx2 = await weatherFor(places, at, tripMinutes, () => false).catch(() => new Map());
      const bad = [...nowhere, ...notOffered(places, at).never, ...places.filter((p) => wx2.get(p.id)?.level === 2).map((p) => p.id)];
      const depart = keepHour ? null : '09:00';
      const when = `יוצאים ב-${new Date(at).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric' })}${depart ? ' ב-09:00' : ''}${dayIssue ? '' : ', בגלל מזג האוויר'}`;
      const found = await attempt(
        { choice: { ...choice, departAt: at }, build: (c) => buildSafe({ ...c, avoid: [...(c.avoid || []), ...bad] }, null, 2) },
        (x) => ({ ...x, diffs: [...x.diffs, when, ...(end ? ['הלוך וחזור, בלי נקודת הסיום'] : [])], extra: { date: day, ...(depart ? { depart } : null), ...(end ? { roundTrip: true } : null) } }),
      );
      if (found.length) return found;
    }
    return late();
  };
  // אין הרפתקה באזור עצמו: משלבים מקומות מהאזור עצמו עם מקומות במרחב שלו ובדרך אליו (lib/blend.js), באותו זמן, סגנון וסוגים.
  // כל הכללים הרגילים נשמרים: נסיעה קצרה בין התחנות, זמן אמיתי, אור יום ושעות פתיחה. null – אין שילוב כזה
  const blend = async (choice, regions) => {
    if (end) return null; // טיול לנקודת סיום אחרת – ממילא לא לפי אזור
    const found = [];
    const until = Date.now() + 2500; // לא משאירים את המשתמש לחכות
    for (const region of regions) {
      const pool = blendPool(offer, region, origin);
      if (!pool) continue;
      for (const [i, avoid] of [[...risky, ...unpleasant], risky].entries()) {
        if (i && !unpleasant.length) break;
        // קודם הסגנון שביקשו ובמרחקים הרגילים, אחר כך עם קצת יותר נסיעה בין התחנות, ורק בסוף סגנון קל יותר
        for (const [cost, more] of [[0, { noFallback: true }], [1, { noFallback: true, wide: true }], [2, { noFallback: false }], [3, { noFallback: false, wide: true }]])
          for (let k = 0; k < 3; k++) {
            if (Date.now() > until || found.filter((x) => x.rank <= cost).length > 2) break; // כבר יש כמה טובות
            const a = unblend(buildSafe({ ...choice, mode: 'custom', region, avoid, pool, ...more }), region, places);
            if (a && !found.some((x) => keyOf(x.a) === keyOf(a))) found.push({ a, rank: cost + i });
          }
      }
    }
    const good = (x) => flows(x.a, MAX_HOP_REAL);
    const best = (await vet(found.filter(good).sort((x, y) => x.rank - y.rank), [])).find(good);
    if (!best) return null;
    region = best.a.region;
    return withWay({ ...best.a, fit: null, realPlan: best.a.plan, ...(choice.mode === 'surprise' ? { chosen: choice.duration, surprise: { region: best.a.region, anchor: best.a.stops[0].id, combo: best.a.stops.map((x) => x.id).sort().join('+'), count: best.a.stops.length } } : null) });
  };
  setTripPath(fastest?.points || null);
  setLearning(learning);
  // מוסיף להרפתקה הצעות ל"עצירה בדרך" (מנקודת היציאה אל התחנה הראשונה), ומסמן תחנות מחוץ לאזור
  let region = regionParam;
  const withWay = async (adv) => {
    adv = { ...adv };
    const r = REGIONS.includes(adv.region) ? adv.region : REGIONS.includes(region) ? region : null;
    // שילוב של אזורים סמוכים (?mixed=1 – גם כשפותחים אותו שוב או משנים תחנות): התחנות מהאזור השני הן חלק מההרפתקה, ולא "תחנה בדרך"
    const mixed = !!adv.mixed || q.get('mixed') === '1';
    const stops = adv.stops.map((s) => ({ ...s, onTheWay: !mixed && (s.onTheWay || !!(r && s.region !== r)) }));
    if (mixed) adv.mixed = [...new Set([r, ...stops.map((s) => s.region)].filter(Boolean))];
    let wayStops = [];
    if (origin && stops.length && q.get('noWay') !== '1') {
      try {
        const removed = (q.get('removed') || '').split(',').filter(Boolean);
        const skip = [...stops.map((s) => s.id), ...exclude, ...removed];
        // לא בשליש הראשון של הנסיעה אל התחנה הראשונה
        wayStops = await findWayStops(places.filter((p) => !risky.includes(p.id) && !unpleasant.includes(p.id)), { origin, stops, skip, end, minFromOrigin: (adv.plan?.toStart?.minutes || 0) / 3 });
        // נסיעה של יותר משעה וחצי – ממליצים על עצירה באמצע הדרך
        const plan = adv.plan || {};
        const legs = [
          { leg: plan.toStart, from: origin, to: stops[0], insertAt: 0, kind: 'to' },
          ...(plan.between || []).map((l, i) => ({ leg: l, from: stops[i], to: stops[i + 1], insertAt: i + 1, kind: 'between' })),
          { leg: plan.back, from: stops[stops.length - 1], to: end || origin, insertAt: stops.length, kind: 'back' },
        ].filter((x) => x.leg?.minutes > LONG_DRIVE_MIN);
        for (const l of legs.slice(0, 2)) {
          const b = await findBreakStop(places.filter((p) => !risky.includes(p.id) && !unpleasant.includes(p.id)), { from: l.from, to: l.to, skip: [...skip, ...wayStops.map((w) => w.id)] });
          if (b) wayStops.push({ ...b, insertAt: l.insertAt, breakLeg: l.kind, legMinutes: l.leg.minutes });
        }
      } catch {}
    }
    // רק עצירות שמתאימות לאור היום ולשעות הפתיחה, גם כשמוסיפים אותן להרפתקה
    if (!chosen || q.get('pick'))
      wayStops = wayStops.filter((w) => {
        const ids = stops.map((s) => s.id);
        ids.splice(Math.min(ids.length, w.insertAt ?? 0), 0, w.id);
        const c = buildCurated(places, { id: 'way', name: '', stops: ids }, origin, departAt);
        return !dayProblems(c.stops, c.plan).length;
      });
    // הצעות לעצירה: עד 2. תחנה אחת – עד 2 הצעות, שתי תחנות – הצעה אחת, שלוש ומעלה – בלי
    wayStops = [...wayStops.filter((w) => w.breakLeg), ...wayStops.filter((w) => !w.breakLeg)].slice(0, Math.max(0, Math.min(2, 3 - stops.length))); // עצירה באמצע נסיעה ארוכה – קודם
    const [route, plan] = await Promise.all([q.get('noRoute') === '1' ? null : routeLine(origin, stops, end), adv.realPlan || realTimes(adv.plan, origin, stops, end, departAt)]);
    delete adv.realPlan;
    if (plan) {
      adv = { ...adv, plan, totalMinutes: plan.visitMinutes + plan.betweenMinutes };
      if (adv.fit) adv.fit = { ...adv.fit, totalMinutes: plan.totalMinutes };
    }
    // "מומלץ לעצירה": ההצעה שהכי משלימה את ההרפתקה – מעיין+תצפית או מסלול+תצפית – והכי קרובה (הכי מעט דקות נוספות)
    if (wayStops.length) {
      const have = new Set(stops.map((s) => s.type));
      const completes = (t) => !have.has(t) && ((t === 'תצפית' && (have.has('מעיין') || have.has('מסלול'))) || ((t === 'מעיין' || t === 'מסלול') && have.has('תצפית')));
      const score = (w) => (completes(w.type) ? 3 : have.has(w.type) ? 0 : 1) - (w.extraMinutes || 0) / 10;
      const best = [...wayStops].sort((a, b) => score(b) - score(a))[0];
      wayStops = [{ ...best, recommended: true }, ...wayStops.filter((w) => w !== best)];
    }

    // הדירוג של ההרפתקה: ממוצע של המדדים שהמנהל נתן לתחנות (וואו, שווה את המאמץ, נסתרות)
    // ושל הדירוג הממוצע שהמשתמשים נתנו לתחנות. נשלח רק המספר הסופי
    let scores = null;
    try {
      const [scored, users] = await Promise.all([
        loadPlaces({ withScores: true }).then((ps) => new Map(ps.map((p) => [p.id, p.scores || {}]))),
        getPublicRatings().catch(() => ({ places: {} })),
      ]);
      const vals = [];
      for (const s of stops) {
        for (const { key: k } of SCORE_CRITERIA) if (typeof scored.get(s.id)?.[k] === 'number') vals.push(scored.get(s.id)[k]);
        const u = users.places?.[s.id];
        if (u?.count && Number.isFinite(u.avg)) vals.push(u.avg);
      }
      if (vals.length) scores = { average: Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 10) / 10 };
    } catch {}
    return Response.json({ ...adv, stops, wayStops, route, scores, ...(stops.length ? darkNote(stops, adv.plan) : null), ...(night ? { night: true } : null) });
  };

  const typesParam = (q.get('types') || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 4);
  const list = (k, n) => (q.get(k) || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, n);
  // מקומות שכבר ביקרתי בהם (כשמסומן "רק מקומות חדשים")
  const exclude = (q.get('exclude') || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 500);

  // הוספה / החלפה של תחנה: מנסים מקום אחר כל עוד החדש לא מתאים לאור היום או לשעות הפתיחה
  const inDay = (ids, tried, find) => {
    const skip = [...tried];
    for (let i = 0; i < 25; i++) {
      const next = find(skip);
      if (!next) return null;
      const c = buildCurated(places, { id: 'x', name: '', stops: next }, origin, departAt);
      const fresh = next.filter((id) => !ids.includes(id));
      const bad = dayProblems(c.stops, c.plan).map((x) => x.id);
      if (!bad.length || !fresh.length) return next;
      skip.push(...fresh);
    }
    return null;
  };

  // הוספת תחנה: ?stops=a,b,c&addOne=1&title=...&style=&region=&duration=
  if (q.get('addOne') === '1' && q.get('stops')) {
    const ids = q.get('stops').split(',').filter((id) => places.some((p) => p.id === id)).slice(0, 10);
    const tried = (q.get('tried') || '').split(',').filter(Boolean).slice(0, 50).concat(risky);
    const next = inDay(ids, tried, (skip) => addStop(places, { stopIds: ids, style: q.get('style'), level: q.get('level'), region, duration: q.get('duration'), origin, exclude, tried: skip, types: typesParam }));
    if (!next) return Response.json({ error: 'לא מצאנו עוד מקום קרוב שמתאים להרפתקה הזו.' }, { status: 404 });
    const a = buildCurated(places, { id: `custom-${next.join('-')}`, name: q.get('title') || 'ההרפתקה שלי', stops: next }, origin, departAt);
    return withWay({ ...a, region: region || a.region, curatedId: null });
  }

  // החלפת תחנה: ?stops=a,b,c&replace=1&title=...&level=&duration=&tried=x,y
  const replaceAt = q.get('replace');
  if (replaceAt !== null && q.get('stops')) {
    const ids = q.get('stops').split(',').filter((id) => places.some((p) => p.id === id)).slice(0, 10);
    const tried = (q.get('tried') || '').split(',').filter(Boolean).slice(0, 50).concat(risky);
    // אותם כללים להחלפה עצמה ולבדיקה אילו תחנות בכלל אפשר להחליף (replace=all)
    const swapFor = (index) => inDay(ids, tried, (skip) => replaceStop(places, { stopIds: ids, index, level: q.get('level'), style: q.get('style'), region, onlyRegion: q.get('onlyRegion') === '1', duration: q.get('duration'), origin, exclude, tried: skip, types: typesParam }));
    if (replaceAt === 'all') return Response.json({ swappable: ids.filter((_, i) => swapFor(i)) }, { headers: { 'Cache-Control': 'no-store' } });
    const next = swapFor(Number(replaceAt));
    if (!next) return Response.json({ error: 'לא מצאנו מקום אחר שמתאים להרפתקה הזו באזור.' }, { status: 404 });
    const a = buildCurated(places, { id: `custom-${next.join('-')}`, name: q.get('title') || 'ההרפתקה שלי', stops: next }, origin, departAt);
    return withWay({ ...a, region: region || a.region, curatedId: null });
  }

  // 3 אפשרויות לבחירה (?options=1): בונים כמה הרפתקאות שונות ומחזירים את 3 הטובות לפי הדירוג (וואו, שווה את המאמץ, נסתרות).
  // בלי לחשוף את התחנות: רק פרטים כלליים, ומיקום בערך (לסימן שאלה על המפה)
  if (q.get('options') === '1') {
    const choice = {
      mode: q.get('mode'),
      region: regionParam,
      duration: q.get('duration'),
      level: q.get('level'),
      style: q.get('style'),
      types: typesParam,
      origin,
      departAt,
      exclude,
      noSuggestion: true,
    };
    // "רק מקומות חדשים" ואין אף מקום חדש – גם באף אחד מתתי-האזורים (כשביקשו אזור שלם)
    const checkRegions = AREAS[asked] && !AREAS[asked].includes(stopRegion) ? AREAS[asked] : [regionParam];
    if (exclude.length && checkRegions.some((r) => places.some((p) => p.region === r)) && checkRegions.every((r) => !places.some((p) => p.region === r) || build({ ...choice, region: r }).noFresh)) {
      const [rec] = await similar(choice, checkRegions);
      return Response.json({ noFresh: true, region: AREAS[asked] ? asked : regionParam, ...freshInfo(places, checkRegions, exclude), suggestion: rec ? asSuggestion(rec, rec.extra) : null });
    }
    const scored = new Map((await loadPlaces({ withScores: true })).map((p) => [p.id, p.scores || {}]));
    // ממוצע של כל מדד על פני התחנות שדורגו
    const scoresOf = (a) => {
      const scores = {};
      for (const { key: k } of SCORE_CRITERIA) {
        const vals = a.stops.map((s) => scored.get(s.id)?.[k]).filter((v) => typeof v === 'number');
        scores[k] = vals.length ? Math.round((vals.reduce((x, y) => x + y, 0) / vals.length) * 10) / 10 : null;
      }
      return scores;
    };
    // בונים כמה הרפתקאות שונות לפי הבחירה, ומשאירים את אלה ש-accept מאשר
    const collect = (ch, accept, tries = 20) => {
      const seen = new Set();
      const out = [];
      for (let i = 0; i < tries && out.length < 8; i++) {
        const a = build(ch);
        if (!a.stops?.length || !accept(a)) continue;
        const key = a.stops.map((s) => s.id).sort().join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const scores = scoresOf(a);
        const known = Object.values(scores).filter((v) => v !== null);
        const rank = (known.length ? known.reduce((x, y) => x + y, 0) / known.length : 3) - misfit(a.plan, ch.duration) / 120; // הרבה נסיעה, או קצרה מדי – פחות טוב
        out.push({ a, scores, rank });
      }
      return out.sort((x, y) => y.rank - x.rank);
    };
    const fits = (a) => a.fit?.fits;
    const STY = ['ברגוע', 'קצת מזיעים', 'באים לעבוד'];
    let notice = null;
    // 1. בדיוק לפי מה שביקשו (אם הסגנון ירד – אחרי אלה שבסגנון המבוקש)
    // ביקשו אזור שלם (צפון / מרכז / דרום): בודקים את כל תתי-האזורים שבו, ולוקחים את ההרפתקאות הכי רלוונטיות מכולם
    // (לנקודת סיום אחרת אין אזור – מחפשים לאורך הדרך, פעם אחת)
    const subRegions = !end && AREAS[asked] && !AREAS[asked].includes(stopRegion) ? AREAS[asked].filter((r) => places.some((p) => p.region === r)) : null;
    const missed = []; // לא עברו את הבדיקה
    let found = (subRegions ? subRegions.flatMap((r) => collect({ ...choice, region: r }, fits, 8)) : collect(choice, fits))
      .sort((x, y) => y.rank - x.rank)
      .sort((x, y) => !!x.a.styleFallback - !!y.a.styleFallback)
      .filter((x, i, l) => l.findIndex((y) => sameStops(x.a, y.a)) === i);
    if (found.length) {
      found = await vet(found, missed);
      if (!found.length) {
        // הנסיעות האמיתיות ארוכות מההערכה: בונים שוב קצרות יותר, בהפרש שגילינו
        const slack = Math.max(15, Math.min(...missed.map((m) => m.over)) + 15);
        const again = subRegions ? subRegions.flatMap((r) => collect({ ...choice, region: r, slack }, fits, 6)) : collect({ ...choice, slack }, fits);
        found = await vet(again.filter((x) => !missed.some((m) => sameStops(m.a, x.a))), missed);
      }
    }
    // הסיבה שמוצגת. ביקשו אזור שלם – מדברים על כולו, ולא על אחד מתתי-האזורים
    const reasonFor = (why) => {
      // רק אם זה באמת בגלל השעה: בלי הגבלת האור והשעות כן הייתה הרפתקה
      const without = () => (subRegions || [choice.region]).some((r) => fits(buildWith({ ...choice, region: r, noFallback: true, avoid: risky })));
      if (dayIssue && (tooLate(departAt) || without())) return dayWhy(departAt, dayIssue);
      if (!subRegions || /מזג האוויר/.test(why || '')) return why;
      const kinds = { 'מעיין': 'מעיינות', 'תצפית': 'תצפיות', 'מסלול': 'מסלולים' };
      return `לא מצאנו ב${asked} הרפתקה${choice.style ? ` בסגנון "${choice.style}"` : ''}${choice.types?.length ? ` עם ${choice.types.map((t) => kinds[t] || t).join(' או ')}` : ''} שנכנסת ב${choice.duration || 'זמן שבחרתם'}.`;
    };
    // 2. אין – אוספים את הכי קרובות למה שביקשו, ומדרגים לפי כל הנתונים יחד: זמן, סגנון, מיקום וסוגי מקומות
    const styleDiff = (a) => (a.styleFallback ? [`בסגנון "${a.style}"`] : []);
    if (found.length) {
      // רק בסגנון קל יותר ממה שביקשו – זו לא בדיוק הבקשה, ואומרים את זה
      const onlyEasier = found.every(({ a }) => a.styleFallback);
      if (onlyEasier) notice = reasonFor(found[0].a.styleFallback.why) || `לא מצאנו הרפתקה בסגנון "${choice.style}".`;
      found = found.map((o) => ({ ...o, diffs: styleDiff(o.a) }));
    }
    if (!found.length && choice.region) {
      const center = (r) => {
        const ps = places.filter((p) => p.region === r && hasCoords(p));
        return ps.length ? { lat: ps.reduce((n, p) => n + p.lat, 0) / ps.length, lng: ps.reduce((n, p) => n + p.lng, 0) / ps.length } : null;
      };
      // מיקום אחר רלוונטי: האזורים הכי סמוכים לאזור שבחרו, באותו אזור גדול (צפון / מרכז / דרום) – לא לפי איפה שאתם עכשיו
      const from = center(choice.region) || origin;
      const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * 0.85) * 111;
      const near = (AREAS[areaOf(choice.region)] || REGIONS).filter((r) => r !== choice.region)
        .map((r) => ({ r, c: center(r) }))
        .filter((x) => x.c && from)
        .sort((x, y) => km(from, x.c) - km(from, y.c))
        .slice(0, 3);
      const pool = [
        ...collect(choice, (a) => a.fit?.reason === 'over'), // חורגות בקצת בזמן
        ...near.flatMap(({ r }) => collect({ ...choice, region: r }, fits, 10).slice(0, 3)), // אזור קרוב
        ...(choice.types?.length ? collect({ ...choice, types: [] }, fits, 10) : []), // סוגי מקומות אחרים
      ];
      const wantStyle = STY.indexOf(choice.style);
      const seenKeys = new Set();
      found = pool
        .filter(({ a }) => {
          const k = a.stops.map((s) => s.id).sort().join(',');
          return !seenKeys.has(k) && seenKeys.add(k);
        })
        .map((o) => {
          const { a } = o;
          const diffs = [];
          let penalty = 0;
          // סדר העדיפויות: קודם סגנון אחד למטה, אחר כך זמן אחר, ורק בסוף מיקום אחר באותו אזור
          if (!a.fit?.fits && a.fit?.overMinutes) {
            diffs.push(`ארוכה ב-${a.fit.overMinutes} דק' מהזמן שבחרתם`);
            penalty += 3 + a.fit.overMinutes / 30;
          }
          const sd = wantStyle >= 0 ? Math.abs(STY.indexOf(a.style) - wantStyle) : 0;
          if (sd > 0) {
            diffs.push(`בסגנון "${a.style}"`);
            penalty += sd * 2;
          }
          if (a.region !== choice.region) {
            diffs.push(`${inRegion(a.region)} (אזור סמוך)`);
            const c = center(a.region);
            penalty += 6 + (from && c ? km(from, c) / 30 : 2);
          }
          if (choice.types?.length && a.stops.some((s) => !choice.types.includes(s.type))) {
            diffs.push('עם סוגי מקומות אחרים');
            penalty += 2;
          }
          return { ...o, diffs, penalty };
        })
        .sort((x, y) => x.penalty - y.penalty || y.rank - x.rank);
      // חורגות בקצת מהזמן (עד שעה): כותבים בכרטיס את החריגה האמיתית
      const longer = (await vet(found.filter((x) => !x.a.fit?.fits), missed, 45)).map((x) => ({ ...x, diffs: [...(x.over > 15 ? [`ארוכה ב-${x.over} דק' מהזמן שבחרתם`] : []), ...x.diffs.filter((d) => !d.startsWith('ארוכה'))] }));
      found = [...(await vet(found.filter((x) => x.a.fit?.fits), missed)), ...longer].sort((x, y) => x.penalty - y.penalty || y.rank - x.rank);
      if (found.length) {
        const probe = build({ ...choice, noSuggestion: true });
        const why = probe.fit?.why || probe.styleFallback?.why;
        notice = reasonFor(why) || 'לא מצאנו הרפתקה בדיוק לפי מה שביקשתם.';
      }
    }
    // 3. גם קרובות אין – ההרפתקאות הכי דומות, בכל הארץ. אף פעם לא נשארים בלי המלצה
    if (!found.length) {
      const { why, reason } = build(choice).fit || {};
      const rest = await similar(choice, subRegions || [regionParam], 3, reason === 'far');
      found = rest.map(({ a, diffs, extra }) => ({ a, diffs, extra, scores: scoresOf(a) }));
      if (found.length) notice = reasonFor(why) || 'לא מצאנו הרפתקה בדיוק לפי מה שביקשתם.';
    }
    // התחזית שמוצגת: תמיד לתחנות עצמן, גם כשמציעים אזור סמוך
    const shown = found.slice(0, 3);
    const shownAt = shown[0]?.a.plan?.departAt || departAt; // המלצה ליום אחר – התחזית של אותו יום
    const exactWx = await weatherFor([...new Map(shown.flatMap(({ a }) => a.stops).map((s) => [s.id, s])).values()], shownAt, tripMinutes).catch(() => new Map());
    const options = shown.map(({ a, scores, diffs, extra }) => ({
      // הזמן שכתוב כאן הוא הזמן שמוצג בכרטיס (אחרי שנמדד בכבישים)
      diffs: (diffs || []).map((d) => (/כולל נסיעות$/.test(d) && a.plan?.origin ? `כ-${formatMinutes(a.plan.totalMinutes)} כולל נסיעות` : d)),
      ...extra, // date – ביום אחר, roundTrip – הלוך וחזור במקום נקודת סיום אחרת
      ids: a.stops.map((s) => s.id),
      title: a.title,
      region: a.region,
      duration: a.duration,
      style: a.style,
      styleFallback: a.styleFallback || null,
      stopCount: a.stops.length,
      types: [...new Set(a.stops.map((s) => s.type))],
      totalMinutes: a.plan?.origin ? a.plan.totalMinutes : a.totalMinutes,
      driveMinutes: a.plan?.toStart?.minutes || null,
      areaMinutes: a.totalMinutes,
      scores,
      weather: weatherSummary(a.stops, new Map([...(shownAt === departAt ? wx : []), ...exactWx])),
      // רק קואורדינטות (המפה מזיזה ומטשטשת אותן) – בלי שמות
      spots: a.stops.filter(hasCoords).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng })),
    }));
    return Response.json({ options, origin, notice });
  }

  // נבחרה אחת מ-3 האפשרויות (?pick=a,b,c): בונים אותה, ופותחים ישר (בלי ההצצה – כבר ראו אותה)
  const pick = q.get('pick');
  if (pick) {
    const ids = pick.split(',').filter((id) => places.some((p) => p.id === id)).slice(0, 10);
    if (!ids.length) return Response.json({ error: 'ההרפתקה הזו כבר לא זמינה.' }, { status: 404 });
    const a = buildCurated(places, { id: `pick-${ids.join('-')}`, name: q.get('title') || 'ההרפתקה שלי', stops: ids }, origin, departAt);
    return withWay({
      ...a,
      curatedId: null,
      purchased: true,
      region: region || a.region,
      style: q.get('style') || a.difficulty,
      duration: q.get('duration') || a.duration,
      fit: { fits: true, reason: 'time', overMinutes: 0, totalMinutes: a.plan.totalMinutes, suggestion: null },
    });
  }

  // הרפתקה שמורה (מהמועדפים): אותן תחנות באותו סדר
  const stopsParam = q.get('stops');
  if (stopsParam) {
    const ids = stopsParam.split(',').filter((id) => places.some((p) => p.id === id)).slice(0, 10);
    if (!ids.length) return Response.json({ error: 'ההרפתקה הזו כבר לא זמינה.' }, { status: 404 });
    const a = buildCurated(places, { id: `saved-${ids.join('-')}`, name: q.get('title') || 'ההרפתקה השמורה שלי', stops: ids }, origin, departAt);
    // המלצה (כשלא נמצאה הרפתקה מתאימה): נפתחת כמו הרפתקה רגילה – קודם הצצה, בלי לחשוף את התחנות
    if (q.get('teaser') === '1') return withWay({ ...a, curatedId: null, region: region || a.region, style: q.get('style') || a.difficulty, duration: q.get('duration') || a.duration });
    return withWay(region ? { ...a, region } : a);
  }

  // הרפתקה שבניתי בעצמי (מהלשונית "הרפתקאות")
  const curatedId = q.get('curated');
  if (curatedId) {
    const c = (await loadCurated()).find((a) => a.id === curatedId);
    if (!c) return Response.json({ error: 'ההרפתקה הזו לא נמצאה. אולי היא נמחקה מהטבלה.' }, { status: 404 });
    // הרפתקה מומלצת – כמו שהמנהל בנה אותה, בלי הצעות לעצירות בדרך
    const a = buildCurated(places, c, origin, departAt);
    return Response.json({ ...a, wayStops: [], route: await routeLine(origin, a.stops) });
  }

  const base = {
      mode: q.get('mode'),
      region: regionParam,
      duration: q.get('duration'),
      level: q.get('level'),
      style: q.get('style'),
      types: typesParam,
      placeId: q.get('id'),
      untimed: q.get('untimed') === '1', // ממקום מומלץ – לא תלוי בזמן
      // "הפתע אותי": מה יצא לאחרונה במכשיר הזה, כדי לא לחזור על זה
      recentRegions: list('recentRegions', 5),
      recentAnchors: list('recentAnchors', 20),
      recentCombos: list('recentCombos', 20),
      lastCount: q.get('lastCount'),
      origin,
      departAt,
      exclude,
  };
  // המקום שבחרו ועוד תחנות קרובות: בודקים בזמני נסיעה אמיתיים. יותר מ-40 דקות בין תחנות – מנסים תחנה אחרת
  async function aroundWanted() {
    const far = [];
    let best = null;
    for (let i = 0; i < 4; i++) {
      const a = aroundPlace(offer, wanted, { base, build: (choice, avoid) => buildWith({ ...choice, avoid }), risky: [...risky, ...far], unpleasant, tried: list('tried', 40) });
      if (!a?.stops?.length) break;
      const plan = (await realTimes(a.plan, origin, a.stops, end, departAt)) || a.plan;
      const dark = dayProblems(a.stops, plan).filter((x) => x.id !== wanted.id).map((x) => x.id);
      if (dark.length && i < 3) {
        far.push(...dark);
        continue;
      }
      const hop = Math.max(0, ...(plan.between || []).map((l) => l?.minutes || 0));
      if (!best || hop < best.hop) best = { a: { ...a, realPlan: plan }, hop };
      if (hop <= MAX_HOP_REAL) break;
      far.push(...a.stops.filter((s) => s.id !== wanted.id).map((s) => s.id));
    }
    return best?.a;
  }
  let adv = wanted
    ? (await aroundWanted()) || build(base)
    : build(base);
  // ביקשו אזור שלם (צפון / מרכז / דרום): בונים הרפתקה בכל אחד מתתי-האזורים, ולוקחים את הכי רלוונטית –
  // שנכנסת בזמן, עם המקומות הכי טובים (לפי הדירוגים), והכי פחות נסיעה
  if (!wanted && AREAS[asked] && !AREAS[asked].includes(stopRegion)) {
    const scored = new Map((await loadPlaces({ withScores: true }).catch(() => [])).map((p) => [p.id, p.scores || {}]));
    const quality = (s) => {
      const v = Object.values(scored.get(s.id) || {}).filter((x) => typeof x === 'number');
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 3;
    };
    const rel = (a) =>
      !a?.stops?.length ? -Infinity : (a.fit?.fits ? 100 : 0) + a.stops.reduce((n, s) => n + quality(s), 0) / a.stops.length * 6 + Math.min(a.stops.length, 3) * 3 - (a.plan?.outsideMinutes || 0) / 15 - misfit(a.plan, base.duration) / 5 - (a.styleFallback ? 8 : 0) - (a.stops.some((s) => unpleasant.includes(s.id)) ? 20 : 0);
    // מגוון: לא תמיד אותו תת-אזור. מכל תתי-האזורים שההרפתקה בהם טובה (קרובה לטובה ביותר) – מגרילים אחד,
    // וההגרלה נוטה לטובות יותר. אזור שכבר היה בהרפתקה הקודמת (?prevRegion=) – מקבל סיכוי קטן יותר
    const cands = [adv];
    for (const r of AREAS[asked]) {
      if (r === base.region || !places.some((p) => p.region === r)) continue;
      cands.push(build({ ...base, region: r }));
    }
    const scoredCands = cands.map((a) => ({ a, v: rel(a) })).filter((c) => Number.isFinite(c.v));
    if (scoredCands.length) {
      const top = Math.max(...scoredCands.map((c) => c.v));
      const prevRegion = q.get('prevRegion');
      const pool = scoredCands
        .filter((c) => c.v >= top - 25 && !c.a.noFresh)
        .map((c) => ({ ...c, w: Math.exp((c.v - top) / 10) * (prevRegion && c.a.region === prevRegion ? 0.25 : 1) }));
      if (pool.length) {
        let x = Math.random() * pool.reduce((n, c) => n + c.w, 0);
        let pick = pool[0].a;
        for (const c of pool) if ((x -= c.w) <= 0) {
          pick = c.a;
          break;
        }
        adv = pick;
        region = adv.region || region;
      }
    }
  }
  const askedRegions = AREAS[asked] && !AREAS[asked].includes(stopRegion) ? AREAS[asked] : [adv.region || regionParam];
  if (adv.noFresh) {
    const mix = await blend(base, askedRegions); // אולי יש מקומות חדשים ממש ליד
    if (mix) return mix;
    const [rec] = await similar(base, askedRegions);
    return Response.json({ noFresh: true, region: adv.region || regionParam, ...freshInfo(places, [adv.region || regionParam], exclude), suggestion: rec ? asSuggestion(rec, rec.extra) : null });
  }
  // טיול בכיוון אחד: בודקים בזמני נסיעה אמיתיים (TomTom) כמה כל תחנה מאריכה את הדרך הכי מהירה.
  // תחנה שמאריכה ביותר מ-25 דקות – מחליפים (עד פעמיים)
  if (end && fastest && hasLiveRoutes()) {
    const tooFar = [];
    for (let round = 0; round < 2 && adv.stops?.length; round++) {
      const far = await bigDetours(origin, end, adv.stops, fastest.minutes, departAt);
      if (!far.length) break;
      tooFar.push(...far);
      const next = build({ ...base, exclude: [...exclude, ...tooFar] });
      if (!next.stops?.length) break;
      adv = next;
    }
  }
  // הזמן האמיתי ארוך מהזמן שבחרו? בונים הרפתקה קצרה יותר
  // ביקשו אזור שלם (צפון / מרכז / דרום) ובתת-האזור הזה אין קצרה יותר – גם בשאר תתי-האזורים
  const subs = !end && AREAS[asked] && !AREAS[asked].includes(stopRegion) ? AREAS[asked].filter((r) => r !== adv.region && places.some((p) => p.region === r)).sort(() => Math.random() - 0.5) : [];
  if (origin && !base.untimed) adv = await inRealTime(adv, (a) => realTimes(a.plan, origin, a.stops, end, departAt), (slack, i) => build({ ...base, region: i < 3 || !subs.length ? adv.region : subs[i % subs.length], style: adv.style || base.style, slack, noSuggestion: true, noFallback: true }), (a, at) => {
      noted(['dark']);
      return nothing(a, at);
    }, dayProblems);
  // לא נמצאה הרפתקה ואין המלצה – מביאים את הכי דומה
  const none = !adv.stops?.length || (adv.fit && !adv.fit.fits && adv.fit.reason !== 'over');
  if (none) {
    // "הפתע אותי": לא בחרו אזור או סגנון, אז כל הרפתקה קרובה טובה – ואין "מה שונה" באזור ובסגנון
    const any = base.mode === 'surprise' && !wanted;
    const [rec] = await similar(base, any ? [] : askedRegions, 1, adv.fit?.reason === 'far'); // האזור רחוק מדי לזמן – הזמן קודם, ומחפשים קרוב יותר
    if (rec && any) rec.diffs = rec.diffs.filter((d) => !d.startsWith('בסגנון') && !(d.startsWith('הרפתקה של') && !base.duration));
    // נמצאה בדיוק מה שביקשו (באותו יום, בלי שום הבדל) – זו ההרפתקה, ולא "לא נמצאה"
    if (rec && !rec.diffs.length && !rec.extra) {
      const ids = rec.a.stops.map((x) => x.id);
      region = rec.a.region || region;
      return withWay({ ...rec.a, fit: null, styleFallback: undefined, realPlan: rec.a.plan, ...(any ? { chosen: base.duration, surprise: { region: rec.a.region, anchor: ids[0], combo: [...ids].sort().join('+'), count: ids.length } } : null) });
    }
    // לפני שאומרים "לא נמצאה": שילוב של כמה מקומות מאזורים סמוכים
    if (!wanted) {
      const nearest = (r) => Math.min(...offer.filter((p) => p.region === r && hasCoords(p)).map((p) => Math.hypot(p.lat - origin.lat, (p.lng - origin.lng) * 0.85)));
      const mix = await blend(base, any && origin ? REGIONS.filter((r) => offer.some((p) => p.region === r && hasCoords(p))).sort((x, y) => nearest(x) - nearest(y)).slice(0, 4) : askedRegions);
      if (mix) return mix;
    }
    // לא נשאר מספיק אור: אותו חיפוש בלי הגבלת האור. ההרפתקה מוצגת עם הערה שהיא נכנסת לחושך
    if (adv.fit?.late) {
      const url = new URL(request.nextUrl);
      url.searchParams.set('night', '1');
      const dark = await (await GET({ nextUrl: url })).json();
      if (!dark.error && !dark.noFresh) return Response.json(dark);
    }
    if (rec) adv = { ...adv, fit: { reason: 'empty', ...adv.fit, fits: false, suggestion: asSuggestion(rec, rec.extra) } };
  }
  return withWay(adv);
}

// המנוע בוחר תחנות לפי הערכת נסיעה. כאן בודקים בזמני הנסיעה האמיתיים, ואם ההרפתקה חורגת מהזמן שבחרו –
// בונים שוב בתוך פחות זמן (עד 3 פעמים). אם אי אפשר – לוקחים את הכי קצרה, ושואלים את המשתמש (fit: over)
async function inRealTime(adv, real, again, nothing, dayProblems) {
  const limit = adv?.fit ? adv.fit.limitMinutes : adv?.surprise && adv.plan?.origin ? durationLimit(adv.chosen) : null;
  if (!limit || !adv.stops?.length) return adv;
  if (adv.fit && !adv.fit.fits) {
    // חורגת בקצת, ושואלים אם להישאר איתה: גם היא בזמן האמיתי, ולא בחושך
    if (adv.fit.reason !== 'over') return adv;
    const plan = (await real(adv)) || adv.plan;
    if (dayProblems(adv.stops, plan).length) return nothing(adv, plan.departAt);
    return { ...adv, realPlan: plan, fit: { ...adv.fit, overMinutes: Math.max(1, plan.totalMinutes - limit) } };
  }
  const allowed = limit >= 600 ? 30 : 15;
  let best = null;
  let slack = 0;
  let a = adv;
  for (let round = 0; round < 4; round++) {
    const plan = (await real(a)) || a.plan;
    const over = plan.totalMinutes - limit;
    const dark = dayProblems(a.stops, plan).length > 0; // בזמנים האמיתיים מגיעים בחושך או למקום סגור
    if (!best || dark < best.dark || (dark === best.dark && over < best.over)) best = { a, plan, over, dark };
    if ((over <= allowed && !dark) || round === 3) break;
    // בכמה ההערכה טעתה – בזה מקצרים. (לפחות דקה: מבטל גם את החריגה שמותרת ביום שלם)
    slack = Math.max(slack + 5, plan.totalMinutes - a.plan.totalMinutes, 1);
    a = null;
    for (let i = 0; i < 6 && !a; i++) {
      const next = again(slack, i);
      if (next?.stops?.length && (!next.fit || next.fit.fits)) a = next;
    }
    if (!a) break;
  }
  if (best.dark) return nothing(adv, best.plan.departAt);
  const out = { ...best.a, realPlan: best.plan };
  if (best.a !== adv && adv.styleFallback) out.styleFallback = adv.styleFallback;
  if (out.fit) out.fit = { ...out.fit, limitMinutes: limit, overMinutes: Math.max(0, best.over), ...(best.over > allowed ? { fits: false, reason: 'over', suggestion: null } : null) };
  return out;
}

const MAX_HOP_REAL = 40;
const MAX_DETOUR_MIN = 25;
// התחנות שהסטייה אליהן מהדרך הכי מהירה ארוכה מדי (בדקות, עם פקקים).
// כל תחנה נמדדת לבד (יציאה → תחנה → סיום), פחות זמן התחנות עצמן לא נספר – רק נסיעה
async function bigDetours(origin, end, stops, baseMinutes, departAt) {
  const d = await stopDetours(origin, end, stops, baseMinutes, departAt);
  return Object.entries(d)
    .filter(([, m]) => m > MAX_DETOUR_MIN)
    .map(([id]) => id);
}

// זמני הנסיעה בהרפתקה לפי הכבישים האמיתיים (במקום הערכה לפי מרחק):
// TomTom עם הפקקים בשעת היציאה (אם יש מפתח), אחרת לפי הכבישים (OSRM) + הפקקים הצפויים מההערכה.
// כל קטע שלא הצלחנו לבדוק – נשאר עם ההערכה
const PARK_MIN = 5;
async function realTimes(plan, origin, stops, end, departAt) {
  if (!plan?.toStart && !plan?.between?.length) return null;
  const pts = [origin, ...stops, end || origin];
  const legs = [plan.toStart, ...(plan.between || []), plan.back];
  const fixed = await Promise.all(
    legs.map(async (l, i) => {
      const a = pts[i], b = pts[i + 1];
      if (!l || !hasCoords(a) || !hasCoords(b)) return l;
      const live = await driveLeg(a, b, l.at || departAt).catch(() => null);
      if (live) return { ...l, minutes: live.minutes + PARK_MIN, km: live.km, trafficMinutes: live.trafficMinutes, estimated: false };
      const road = await osrmDrive(a, b).catch(() => null);
      if (road) return { ...l, minutes: road.minutes + (l.trafficMinutes || 0) + PARK_MIN, km: Math.round(road.km * 10) / 10, estimated: false };
      return l;
    }),
  );
  const [toStart, ...rest] = fixed;
  const back = rest.pop();
  const between = rest;
  const betweenMinutes = between.reduce((n, l) => n + (l?.minutes || 0), 0);
  const outsideMinutes = (toStart?.minutes || 0) + (back?.minutes || 0);
  const trafficMinutes = fixed.filter(Boolean).reduce((n, l) => n + (l.trafficMinutes || 0), 0);
  const totalMinutes = plan.visitMinutes + betweenMinutes + outsideMinutes + (plan.breakMinutes || 0);
  return { ...plan, toStart, between, back, betweenMinutes, outsideMinutes, trafficMinutes, totalMinutes };
}

// "צפון" / "מרכז" / "דרום" → אחד מהאזורים שבו שיש בו מקומות, בהגרלה לפי קרבה ומספר המקומות
function pickRegion(region, places, origin) {
  if (!AREAS[region]) return region;
  const options = AREAS[region]
    .map((r) => {
      const ps = places.filter((p) => p.region === r && typeof p.lat === 'number');
      if (!ps.length) return null;
      const c = { lat: ps.reduce((n, p) => n + p.lat, 0) / ps.length, lng: ps.reduce((n, p) => n + p.lng, 0) / ps.length };
      const km = origin ? Math.hypot((c.lat - origin.lat) * 111, (c.lng - origin.lng) * 94) : 50;
      return { r, w: Math.sqrt(ps.length) / (1 + km / 40) ** 2 };
    })
    .filter(Boolean);
  if (!options.length) return AREAS[region][0];
  let x = Math.random() * options.reduce((n, o) => n + o.w, 0);
  for (const o of options) if ((x -= o.w) <= 0) return o.r;
  return options[0].r;
}

// 09:00 בבוקר, ביום של הזמן הזה (שעון ישראל)
function morning(when) {
  const day = new Date(when).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const guess = Date.parse(`${day}T07:00:00Z`);
  const h = Number(new Date(guess).toLocaleString('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hourCycle: 'h23' }));
  return new Date(guess - (h - 9) * 3600000).toISOString();
}

const sameStops = (a, b) => a.stops.map((s) => s.id).sort().join() === b.stops.map((s) => s.id).sort().join();

// כל הסדרים האפשריים של התחנות (עד 4; יותר מזה – רק הסדר הקיים). הראשון – הסדר הנוכחי
function orders(ids) {
  if (ids.length < 2 || ids.length > 4) return [ids];
  return ids.flatMap((x, i) => orders([...ids.slice(0, i), ...ids.slice(i + 1)]).map((r) => [x, ...r]));
}
