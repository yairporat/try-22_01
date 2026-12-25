// שמירת "הרפתקאות של משתמשים" (adventure_runs) וביקורות לתחנות (stop_reviews).
// כשמוגדרים SUPABASE_URL ו-SUPABASE_SERVICE_ROLE_KEY – נשמר ב-Supabase.
// אחרת – בקובץ data/runs.json בפרויקט (כדי שהכל יעבוד גם בלי Supabase).

import { readFile, writeFile } from 'fs/promises';
import { randomUUID } from 'crypto';
import { dataFile } from './storage.js';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const useSupabase = !!(SUPABASE_URL && SUPABASE_KEY);

// ---- Supabase (REST, בלי ספריות נוספות) ----
async function sb(method, table, { query = '', body } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation,resolution=merge-duplicates',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Supabase ${table}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

// ---- קובץ מקומי ----
async function readStore() {
  try {
    return JSON.parse(await readFile(await dataFile('runs.json'), 'utf8'));
  } catch {
    return { runs: [], reviews: [] };
  }
}
async function writeStore(store) {
  await writeFile(await dataFile('runs.json'), JSON.stringify(store, null, 2) + '\n');
}

export async function createRun(run) {
  const row = {
    id: randomUUID(),
    user_name: run.user_name || null,
    user_email: run.user_email || null,
    adventure_title: run.adventure_title,
    adventure_ref: run.adventure_ref || null,
    stop_ids: run.stop_ids,
    status: 'active',
    current_index: 0,
    started_at: new Date().toISOString(),
  };
  if (useSupabase) return (await sb('POST', 'adventure_runs', { body: row }))[0];
  const store = await readStore();
  store.runs.push(row);
  await writeStore(store);
  return row;
}

export async function getRun(id) {
  if (useSupabase) return (await sb('GET', 'adventure_runs', { query: `?id=eq.${encodeURIComponent(id)}` }))[0] || null;
  return (await readStore()).runs.find((r) => r.id === id) || null;
}

export async function updateRun(id, changes) {
  if (useSupabase) return (await sb('PATCH', 'adventure_runs', { query: `?id=eq.${encodeURIComponent(id)}`, body: changes }))[0];
  const store = await readStore();
  const run = store.runs.find((r) => r.id === id);
  if (!run) return null;
  Object.assign(run, changes);
  await writeStore(store);
  return run;
}

// ביקורת אחת לכל תחנה בהרפתקה (שמירה חוזרת מחליפה)
export async function saveStopReview(review) {
  const row = {
    run_id: review.run_id,
    place_id: review.place_id,
    rating: review.rating || null,
    review: review.review || null,
    verified_at: review.verified_at || new Date().toISOString(),
    verified_by: review.verified_by === 'manual' ? 'manual' : 'gps',
    // ההמלצה הכתובה גלויה לכל המטיילים, אלא אם בחרו לא לשתף
    is_public: review.is_public !== false,
    // תמונות שהמטייל צילם בתחנה (קישורים לתמונות שהועלו)
    photos: (Array.isArray(review.photos) ? review.photos : []).filter((u) => typeof u === 'string' && /^(https:\/\/|\/uploads\/)/.test(u)).slice(0, 4),
  };
  if (useSupabase) {
    try {
      return (await sb('POST', 'stop_reviews', { query: '?on_conflict=run_id,place_id', body: row }))[0];
    } catch (e) {
      // עמודות שעוד לא קיימות (מיגרציות 003 / 010 שלא הורצו) – שומרים בלעדיהן
      if (!/is_public|photos/.test(e.message)) throw e;
      const { is_public, photos, ...old } = row;
      return (await sb('POST', 'stop_reviews', { query: '?on_conflict=run_id,place_id', body: /photos/.test(e.message) ? { ...old, is_public } : old }))[0];
    }
  }
  const store = await readStore();
  store.reviews = store.reviews.filter((r) => !(r.run_id === row.run_id && r.place_id === row.place_id));
  store.reviews.push({ id: randomUUID(), ...row });
  await writeStore(store);
  return row;
}

export async function getStopReviews(runId) {
  if (useSupabase) return sb('GET', 'stop_reviews', { query: `?run_id=eq.${encodeURIComponent(runId)}&order=verified_at.asc` });
  return (await readStore()).reviews.filter((r) => r.run_id === runId);
}

// דירוג ממוצע ציבורי: ממוצע ומספר מדרגים לכל מקום ולכל הרפתקה (בלי הטקסט של הביקורות)
export async function getPublicRatings() {
  const round = (n) => Math.round(n * 10) / 10;
  if (useSupabase) {
    const [places, advs] = await Promise.all([sb('GET', 'public_place_ratings'), sb('GET', 'public_adventure_ratings')]);
    return {
      places: Object.fromEntries(places.map((r) => [r.place_id, { avg: Number(r.avg_rating), count: r.ratings }])),
      adventures: Object.fromEntries(advs.map((r) => [r.adventure_key, { avg: Number(r.avg_rating), count: r.ratings }])),
    };
  }
  const { runs, reviews } = await readStore();
  const agg = (pairs) => {
    const m = {};
    for (const [k, v] of pairs) {
      if (!v) continue;
      (m[k] ||= []).push(v);
    }
    return Object.fromEntries(Object.entries(m).map(([k, a]) => [k, { avg: round(a.reduce((x, y) => x + y, 0) / a.length), count: a.length }]));
  };
  return {
    places: agg(reviews.map((r) => [r.place_id, r.rating])),
    adventures: agg(runs.map((r) => [r.adventure_ref || r.adventure_title, r.final_rating])),
  };
}

// ---- המלצות גלויות לכולם ----
// שם פרטי בלבד, בלי אימייל
const firstName = (n) => (n ? String(n).trim().split(/\s+/)[0].slice(0, 20) : 'מטייל');

// ההמלצות האחרונות (עם טקסט) – לכל המקומות או למקום אחד
export async function getPublicReviews({ placeId = null, placeIds = null, limit = 30 } = {}) {
  const ids = placeIds?.length ? placeIds : placeId ? [placeId] : null;
  if (useSupabase) {
    const where = `is_public=eq.true&hidden=eq.false${ids ? `&place_id=in.(${ids.map((x) => `"${String(x).replace(/"/g, '')}"`).map(encodeURIComponent).join(',')})` : ''}`;
    let rows;
    try {
      // המלצות עם טקסט או עם תמונות
      rows = await sb('GET', 'stop_reviews', {
        query: `?select=id,place_id,rating,review,photos,verified_at,adventure_runs(user_name)&${where}&or=(review.not.is.null,photos.neq.{})&order=verified_at.desc&limit=${limit}`,
      });
    } catch {
      rows = await sb('GET', 'stop_reviews', {
        query: `?select=id,place_id,rating,review,verified_at,adventure_runs(user_name)&${where}&review=not.is.null&order=verified_at.desc&limit=${limit}`,
      });
    }
    return rows
      .filter((r) => (r.review && r.review.trim()) || r.photos?.length)
      .map((r) => ({ id: r.id, placeId: r.place_id, rating: r.rating, text: r.review || '', photos: r.photos || [], date: r.verified_at, name: firstName(r.adventure_runs?.user_name) }));
  }
  const { runs, reviews } = await readStore();
  return reviews
    .filter((r) => ((r.review && r.review.trim()) || r.photos?.length) && r.is_public !== false && !r.hidden && (!ids || ids.includes(r.place_id)))
    .sort((a, b) => String(b.verified_at).localeCompare(String(a.verified_at)))
    .slice(0, limit)
    .map((r) => ({ id: r.id, placeId: r.place_id, rating: r.rating, text: r.review || '', photos: r.photos || [], date: r.verified_at, name: firstName(runs.find((x) => x.id === r.run_id)?.user_name) }));
}

// למנהל: כל הדירוגים (מספר, טקסט או תמונות), כולל מוסתרים ופרטיים
export async function getAllReviews(limit = 1000) {
  if (useSupabase) {
    let rows;
    try {
      rows = await sb('GET', 'stop_reviews', {
        query: `?select=id,place_id,rating,review,photos,verified_at,is_public,hidden,adventure_runs(user_name,user_email)&or=(review.not.is.null,rating.not.is.null,photos.neq.{})&order=verified_at.desc&limit=${limit}`,
      });
    } catch {
      rows = await sb('GET', 'stop_reviews', {
        query: `?select=id,place_id,rating,review,verified_at,is_public,hidden,adventure_runs(user_name,user_email)&or=(review.not.is.null,rating.not.is.null)&order=verified_at.desc&limit=${limit}`,
      });
    }
    return rows.map((r) => ({ id: r.id, placeId: r.place_id, rating: r.rating, text: r.review || '', photos: r.photos || [], date: r.verified_at, isPublic: r.is_public !== false, hidden: !!r.hidden, name: r.adventure_runs?.user_name || '', email: r.adventure_runs?.user_email || '' }));
  }
  const { runs, reviews } = await readStore();
  return reviews
    .filter((r) => r.review || r.rating || r.photos?.length)
    .sort((a, b) => String(b.verified_at).localeCompare(String(a.verified_at)))
    .slice(0, limit)
    .map((r) => {
      const run = runs.find((x) => x.id === r.run_id);
      return { id: r.id, placeId: r.place_id, rating: r.rating, text: r.review || '', photos: r.photos || [], date: r.verified_at, isPublic: r.is_public !== false, hidden: !!r.hidden, name: run?.user_name || '', email: run?.user_email || '' };
    });
}

export async function setReviewHidden(id, hidden) {
  if (useSupabase) return sb('PATCH', 'stop_reviews', { query: `?id=eq.${encodeURIComponent(id)}`, body: { hidden: !!hidden } });
  const store = await readStore();
  const r = store.reviews.find((x) => x.id === id);
  if (r) r.hidden = !!hidden;
  await writeStore(store);
}

// ---- נתונים ללמידה: מה עבד ומה פחות ----
// הרפתקאות שהסתיימו (עם הדירוג הסופי וסיבת סיום מוקדם) ודירוגי התחנות. בלי פרטים אישיים
// למנהל: כל ההרפתקאות שהתחילו (לגרפים בלוח הבקרה)
export async function getRunStats(limit = 5000) {
  if (useSupabase) {
    const q = (cols) => sb('GET', 'adventure_runs', { query: `?select=${cols}&order=started_at.desc&limit=${limit}` });
    const base = 'started_at,finished_at,status,final_rating,early_end_reason,stop_ids,user_email';
    return q(`${base},worth_drive,drive_minutes`).catch(() => q(base));
  }
  const { runs } = await readStore();
  return runs.slice(-limit);
}

export async function getLearningData() {
  if (useSupabase) {
    const runsQ = (cols) => sb('GET', 'adventure_runs', { query: `?select=${cols}&finished_at=not.is.null&order=finished_at.desc&limit=5000` });
    const base = 'id,stop_ids,final_rating,status,early_end_reason';
    const [runs, reviews] = await Promise.all([
      runsQ(`${base},worth_drive,drive_minutes`).catch(() => runsQ(base)), // לפני 012_worth_drive.sql
      sb('GET', 'stop_reviews', { query: '?select=run_id,place_id,rating&rating=not.is.null&order=verified_at.desc&limit=20000' }),
    ]);
    return { runs, reviews };
  }
  const { runs, reviews } = await readStore();
  return {
    runs: runs.filter((r) => r.finished_at).map(({ id, stop_ids, final_rating, status, early_end_reason, worth_drive, drive_minutes }) => ({ id, stop_ids, final_rating, status, early_end_reason, worth_drive, drive_minutes })),
    reviews: reviews.filter((r) => r.rating).map(({ run_id, place_id, rating }) => ({ run_id, place_id, rating })),
  };
}

// היציאות מאז תאריך מסוים, עם מספר התחנות שהגיעו אליהן (למנהל: מי יצא להרפתקה ששלחתי)
export async function getRunsSince(since) {
  const from = new Date(since).toISOString();
  if (useSupabase) {
    return sb('GET', 'adventure_runs', {
      query: `?select=id,user_email,stop_ids,status,started_at,finished_at,final_rating,early_end_reason,stop_reviews(place_id)&user_email=not.is.null&started_at=gte.${encodeURIComponent(from)}&order=started_at.desc&limit=5000`,
    });
  }
  const { runs, reviews } = await readStore();
  return runs
    .filter((r) => r.user_email && r.started_at >= from)
    .map((r) => ({ ...r, stop_reviews: reviews.filter((v) => v.run_id === r.id) }))
    .reverse();
}
