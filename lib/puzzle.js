// הפאזל של המפה: כל מקום באפליקציה הוא חלק אחד בפאזל של הארץ.
// החלק של מקום = השטח שקרוב אליו יותר מלכל מקום אחר (תא וורונוי), חתוך לקווי המתאר של הארץ (האזורים).
// חלק של מקום שעוד לא ביקרו בו – אפור ונעול. כשמגיעים למקום – החלק נחשף.

import { REGION_OUTLINES } from './regionOutlines';

const LAT0 = 31.5;
const KX = Math.cos((LAT0 * Math.PI) / 180); // כדי שהמרחקים יהיו נכונים (קו אורך "צר" יותר)
const toXY = ([lat, lng]) => [lng * KX, lat];
const toLngLat = ([x, y]) => [x / KX, y];

// חיתוך מצולע בחצי-מישור: משאירים את הנקודות שקרובות ל-a יותר מאשר ל-b
function clipBisector(poly, a, b) {
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const c = (b[0] * b[0] + b[1] * b[1] - a[0] * a[0] - a[1] * a[1]) / 2;
  const inside = (p) => p[0] * nx + p[1] * ny <= c;
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const pi = inside(p);
    const qi = inside(q);
    if (pi) out.push(p);
    if (pi !== qi) {
      const dp = p[0] * nx + p[1] * ny - c;
      const dq = q[0] * nx + q[1] * ny - c;
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

// Sutherland–Hodgman: חיתוך מצולע (גם לא קמור) בתוך מצולע קמור
function clipConvex(subject, clip) {
  let out = subject;
  // כיוון ההיקף של מצולע החיתוך
  let area = 0;
  for (let i = 0; i < clip.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const sign = area >= 0 ? 1 : -1;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const side = (p) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j];
      const q = input[(j + 1) % input.length];
      const ps = side(p);
      const qs = side(q);
      if (ps) out.push(p);
      if (ps !== qs) {
        const x1 = p[0], y1 = p[1], x2 = q[0], y2 = q[1];
        const x3 = a[0], y3 = a[1], x4 = b[0], y4 = b[1];
        const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
        if (Math.abs(d) > 1e-12) {
          const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d;
          out.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
        }
      }
    }
  }
  return out;
}

const areaOf = (poly) => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s / 2);
};

const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

// "בליטה" של פאזל על קו שמשותף לשני חלקים. הבליטה תמיד לכיוון המקום עם המספר הגדול יותר –
// כך אצל חלק אחד היא בולטת החוצה ואצל השכן היא שקע באותה צורה בדיוק
function knobbed(poly, a, i, xy) {
  const out = [];
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k];
    const q = poly[(k + 1) % poly.length];
    out.push(p);
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const L = Math.hypot(dx, dy);
    if (L < 0.035) continue;
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    // מי השכן מעבר לקו הזה? המקום הכי קרוב לאמצע הקו (חוץ ממני), אם הוא באותו מרחק כמוני
    const da = Math.hypot(m[0] - a[0], m[1] - a[1]);
    let nb = -1;
    let best = Infinity;
    for (let j = 0; j < xy.length; j++) {
      if (j === i) continue;
      const d = Math.hypot(m[0] - xy[j][0], m[1] - xy[j][1]);
      if (d < best) {
        best = d;
        nb = j;
      }
    }
    if (nb < 0 || Math.abs(best - da) > 0.002 * Math.max(1, da * 50)) continue; // קו של גבול הארץ – בלי בליטה
    const big = i > nb ? a : xy[nb];
    let nx = -dy / L;
    let ny = dx / L;
    if (nx * (big[0] - m[0]) + ny * (big[1] - m[1]) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const r = Math.min(L * 0.2, 0.035);
    const ux = dx / L;
    const uy = dy / L;
    const at = (t, off) => [m[0] + ux * t + nx * off, m[1] + uy * t + ny * off];
    // צוואר צר ואז ראש עגול (בכיוון ההתקדמות על הקו)
    out.push(at(-0.5 * r, 0), at(-0.42 * r, 0.42 * r));
    const a0 = (237 * Math.PI) / 180;
    for (let st = 0; st <= 14; st++) {
      const ang = a0 - (st / 14) * ((294 * Math.PI) / 180);
      out.push(at(Math.cos(ang) * 0.8 * r, 1.1 * r + Math.sin(ang) * 0.8 * r));
    }
    out.push(at(0.42 * r, 0.42 * r), at(0.5 * r, 0));
  }
  return out;
}

// places: כל המקומות. visited: { [id]: ... }. מחזיר { pieces (GeoJSON), locks (GeoJSON), done, total }
export function buildPuzzle(places, visited = {}) {
  const pts = places.filter(ok);
  const xy = pts.map((p) => toXY([p.lat, p.lng]));
  const outlines = Object.values(REGION_OUTLINES).map((ring) => ring.map(toXY));
  const box = [toXY([29.3, 34.0]), toXY([29.3, 36.1]), toXY([33.5, 36.1]), toXY([33.5, 34.0])];
  const features = [];
  const locks = [];
  let done = 0;
  pts.forEach((p, i) => {
    let cell = box;
    const a = xy[i];
    // שכנים לפי הקרבה – מספיק לבדוק את הקרובים (חוסך זמן כשיש הרבה מקומות)
    const order = xy.map((b, j) => [j, (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2]).filter(([j]) => j !== i).sort((u, v) => u[1] - v[1]);
    for (const [j, d2] of order) {
      if (!cell.length) break;
      // מקום שרחוק יותר מפי 2 מהנקודה הכי רחוקה של התא כבר לא יכול לחתוך אותו
      const far = Math.max(...cell.map((c) => (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2));
      if (d2 > 4 * far) break;
      if (d2 < 1e-12) continue; // שני מקומות באותה נקודה – חולקים חלק
      cell = clipBisector(cell, a, xy[j]);
    }
    let polys = outlines.map((o) => clipConvex(o, cell)).filter((pl) => pl.length >= 3 && areaOf(pl) > 1e-7);
    // מקום מחוץ לקווי המתאר – חלק קטן סביבו
    if (!polys.length && cell.length >= 3) {
      const r = 0.06;
      const circle = Array.from({ length: 16 }, (_, k) => [a[0] + r * Math.cos((k / 16) * 2 * Math.PI), a[1] + r * Math.sin((k / 16) * 2 * Math.PI)]);
      polys = [clipConvex(circle, cell)].filter((pl) => pl.length >= 3);
    }
    if (!polys.length) return;
    polys = polys.map((pl) => knobbed(pl, a, i, xy));
    const isDone = Boolean(visited[p.id]);
    if (isDone) done += 1;
    features.push({
      type: 'Feature',
      id: i,
      properties: { id: String(p.id), name: p.name || '', done: isDone },
      geometry: { type: 'MultiPolygon', coordinates: polys.map((pl) => [[...pl.map(toLngLat), toLngLat(pl[0])]]) },
    });
    if (!isDone) {
      // המנעול באמצע החלק הגדול (לא במקום המדויק – שלא יגלה איפה המקום)
      const big = polys.reduce((m, pl) => (areaOf(pl) > areaOf(m) ? pl : m), polys[0]);
      const cx = big.reduce((s, c) => s + c[0], 0) / big.length;
      const cy = big.reduce((s, c) => s + c[1], 0) / big.length;
      locks.push({ type: 'Feature', properties: { id: String(p.id) }, geometry: { type: 'Point', coordinates: toLngLat([cx, cy]) } });
    }
  });
  return {
    pieces: { type: 'FeatureCollection', features },
    locks: { type: 'FeatureCollection', features: locks },
    done,
    total: features.length,
  };
}

const SEEN = 'thv-puzzle-seen';
// חלקים שנחשפו מאז הפעם האחרונה שפתחו את המפה (כדי להראות "חלק חדש!")
export function freshPieces(doneIds) {
  let seen = null;
  try {
    seen = JSON.parse(localStorage.getItem(SEEN));
  } catch {}
  try {
    localStorage.setItem(SEEN, JSON.stringify(doneIds));
  } catch {}
  if (!Array.isArray(seen)) return []; // פעם ראשונה – לא מציגים הכל כחדש
  return doneIds.filter((id) => !seen.includes(id));
}
