// למנהל: כל הנתונים של האפליקציה במקום אחד – לעיגולים ולגרפים בלוח הבקרה
import { requireAdmin } from '../../../../lib/admin';
import { listUsers } from '../../../../lib/accounts';
import { getAllReviews, getRunStats } from '../../../../lib/runs';
import { loadPlaces } from '../../../../lib/places';
import { areaOf, misplacedRegion } from '../../../../lib/regions';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

const DAY = 864e5;
const t = (d) => (d ? new Date(d).getTime() : 0);
const dayKey = (ms) => new Date(ms + 2 * 36e5).toISOString().slice(0, 10); // לפי שעון ישראל (בערך)
const count = (list, key) => {
  const m = {};
  list.forEach((x) => {
    const k = key(x);
    if (k) m[k] = (m[k] || 0) + 1;
  });
  return Object.entries(m)
    .map(([label, n]) => ({ label, n }))
    .sort((a, b) => b.n - a.n);
};
// כמה בכל יום ב-N הימים האחרונים
const perDay = (times, days) => {
  const now = Date.now();
  const keys = Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY));
  const m = Object.fromEntries(keys.map((k) => [k, 0]));
  times.forEach((ms) => {
    const k = dayKey(ms);
    if (k in m) m[k]++;
  });
  return keys.map((k) => ({ day: k, n: m[k] }));
};
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

async function safe(fn, fallback) {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

export async function GET(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const [users, runs, reviews, places] = await Promise.all([safe(listUsers, []), safe(() => getRunStats(), []), safe(() => getAllReviews(5000), []), safe(() => loadPlaces({ includeHidden: true }), [])]);
    const now = Date.now();
    const placeName = new Map(places.map((p) => [p.id, p.name]));

    // משתמשים
    const lastSeen = (u) => Math.max(t(u.lastLogin), t(u.updatedAt));
    const thisYear = new Date().getFullYear();
    const ageGroup = (u) => {
      if (!u.birthYear) return null;
      const a = thisYear - u.birthYear;
      return a < 18 ? 'עד 17' : a < 25 ? '18–24' : a < 35 ? '25–34' : a < 45 ? '35–44' : a < 60 ? '45–59' : '60+';
    };
    const usersOut = {
      total: users.length,
      new7: users.filter((u) => now - t(u.createdAt) < 7 * DAY).length,
      new30: users.filter((u) => now - t(u.createdAt) < 30 * DAY).length,
      active7: users.filter((u) => now - lastSeen(u) < 7 * DAY).length,
      active30: users.filter((u) => now - lastSeen(u) < 30 * DAY).length,
      blocked: users.filter((u) => u.blocked).length,
      coins: users.reduce((a, u) => a + (u.coins || 0), 0),
      withAdventure: users.filter((u) => u.adventures > 0).length,
      signups: perDay(users.map((u) => t(u.createdAt)).filter(Boolean), 30),
      cities: count(users, (u) => u.city).slice(0, 8),
      ages: count(users, ageGroup),
      likes: count(users.flatMap((u) => u.likes.map((l) => ({ l }))), (x) => x.l).slice(0, 8),
      top: [...users].sort((a, b) => b.adventures - a.adventures || b.places - a.places).slice(0, 5).map((u) => ({ name: u.name || u.username || u.email, adventures: u.adventures, places: u.places, coins: u.coins })),
    };

    // הרפתקאות שיצאו אליהן
    const finished = runs.filter((r) => r.finished_at);
    const completed = finished.filter((r) => r.status === 'completed');
    const worthAns = finished.filter((r) => r.worth_drive);
    const reasons = {
      too_long: 'לקח יותר מדי זמן',
      not_fun: 'לא היה כיף',
      weather: 'מזג אוויר',
      closed: 'מקום סגור',
      group_ended: 'הקבוצה סיימה',
      other: 'אחר',
    };
    const runsOut = {
      started: runs.length,
      finished: finished.length,
      completed: completed.length,
      early: finished.length - completed.length,
      active: runs.filter((r) => !r.finished_at && now - t(r.started_at) < DAY).length,
      avgRating: avg(finished.map((r) => r.final_rating).filter((x) => x > 0)),
      worthYes: worthAns.filter((r) => Number(r.worth_drive) >= 3 || r.worth_drive === true).length,
      worthAnswers: worthAns.length,
      avgMinutes: avg(finished.map((r) => (t(r.finished_at) - t(r.started_at)) / 6e4).filter((m) => m > 5 && m < 24 * 60)),
      perDay: perDay(runs.map((r) => t(r.started_at)).filter(Boolean), 30),
      reasons: count(finished.filter((r) => r.status !== 'completed'), (r) => (r.early_end_reason ? reasons[r.early_end_reason] || r.early_end_reason : 'בלי סיבה')).slice(0, 6),
      stops: count(runs, (r) => String((r.stop_ids || []).length || '')).sort((a, b) => Number(a.label) - Number(b.label)),
      hours: Array.from({ length: 24 }, (_, h) => ({ h, n: runs.filter((r) => r.started_at && (new Date(r.started_at).getUTCHours() + 2) % 24 === h).length })),
    };

    // דירוגים
    const rated = reviews.filter((r) => r.rating > 0);
    const byPlace = {};
    rated.forEach((r) => {
      (byPlace[r.placeId] ||= []).push(r.rating);
    });
    const reviewsOut = {
      total: reviews.length,
      rated: rated.length,
      withText: reviews.filter((r) => r.text).length,
      photos: reviews.reduce((a, r) => a + (r.photos?.length || 0), 0),
      avg: avg(rated.map((r) => r.rating)),
      dist: [1, 2, 3, 4, 5].map((n) => ({ n, count: rated.filter((r) => Math.round(r.rating) === n).length })),
      topPlaces: Object.entries(byPlace)
        .filter(([, xs]) => xs.length >= 2)
        .map(([id, xs]) => ({ name: placeName.get(id) || id, avg: avg(xs), n: xs.length }))
        .sort((a, b) => b.avg - a.avg || b.n - a.n)
        .slice(0, 6),
      lowPlaces: Object.entries(byPlace)
        .filter(([, xs]) => xs.length >= 2)
        .map(([id, xs]) => ({ name: placeName.get(id) || id, avg: avg(xs), n: xs.length }))
        .sort((a, b) => a.avg - b.avg)
        .slice(0, 4),
    };

    // מקומות
    const visitsBy = count(runs.flatMap((r) => (r.stop_ids || []).map((id) => ({ id }))), (x) => x.id);
    const placesOut = {
      total: places.length,
      shown: places.filter((p) => !p.hidden).length,
      hidden: places.filter((p) => p.hidden).length,
      noImage: places.filter((p) => !p.image).length,
      types: count(places, (p) => p.type),
      areas: count(places, (p) => areaOf(p.region) || 'אחר'),
      regions: count(places, (p) => p.region).slice(0, 10),
      levels: count(places, (p) => p.difficulty),
      popular: visitsBy.slice(0, 6).map((x) => ({ name: placeName.get(x.label) || x.label, n: x.n })),
      // מקומות שהמיקום שלהם לא באזור שנשמר להם – לא נכנסים להרפתקאות באזור עד שמתקנים
      misplaced: places.map((p) => ({ p, at: misplacedRegion(p) })).filter((x) => x.at).map(({ p, at }) => ({ name: p.name, region: p.region, at })),
    };

    return Response.json({ users: usersOut, runs: runsOut, reviews: reviewsOut, places: placesOut, at: new Date().toISOString() });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}
