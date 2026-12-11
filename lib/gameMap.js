// מפת ישראל בסגנון משחק – "אי מרחף" low-poly: משולשים בגוונים (ירוק בצפון, צהבהב במרכז, מדבר בדרום),
// צוק חום מתחת, הכנרת וים המלח, עצים ועננים. נבנה כ-SVG (בלי תמונות), כדי שיהיה חד בכל מסך.
// project(lat, lng) מחזיר מיקום בפיקסלים על ה-SVG – בשביל הסיכות של המקומות.

// קו החוף והגבולות – בערך (lng, lat), עם כיוון השעון מראש הנקרה
const OUTLINE = [
  [35.1, 33.09], [35.3, 33.1], [35.5, 33.12], [35.57, 33.28], [35.7, 33.26], [35.84, 33.32], [35.9, 33.12], [35.87, 32.9], [35.8, 32.72],
  [35.65, 32.68], [35.57, 32.6], [35.55, 32.38], [35.52, 32.1], [35.55, 31.8], [35.56, 31.5], [35.5, 31.2], [35.42, 30.95],
  [35.3, 30.6], [35.18, 30.2], [35.08, 29.8], [34.97, 29.53], [34.9, 29.49], [34.75, 29.85], [34.55, 30.25], [34.4, 30.6],
  [34.27, 31.2], [34.38, 31.42], [34.5, 31.62], [34.63, 31.8], [34.72, 32.0], [34.8, 32.2], [34.85, 32.4], [34.9, 32.6],
  [34.96, 32.83], [35.03, 32.82], [35.08, 32.92], [35.08, 33.0],
];
const KINNERET = [[35.53, 32.88], [35.6, 32.9], [35.65, 32.82], [35.63, 32.72], [35.57, 32.7], [35.52, 32.78]];
const DEAD_SEA = [[35.46, 31.77], [35.6, 31.76], [35.6, 31.1], [35.42, 31.12], [35.39, 31.4], [35.43, 31.6]];

const LAT0 = 33.42;
const LAT1 = 29.4;
const LNG0 = 34.12;
const LNG1 = 36.0;
const COS = Math.cos((31.5 * Math.PI) / 180);

// אקראיות קבועה (כדי שהמפה תיראה אותו דבר בכל פעם)
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function pointIn(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// גוון לפי קו רוחב: צפון ירוק, מרכז ירוק-צהבהב, נגב חולי-כתום
function landColor(lat, r) {
  const t = Math.max(0, Math.min(1, (33.3 - lat) / 3.6)); // 0 צפון → 1 אילת
  const stops = [
    [0, [104, 176, 72]],
    [0.3, [140, 192, 80]],
    [0.45, [196, 196, 104]],
    [0.6, [226, 178, 106]],
    [1, [214, 140, 82]],
  ];
  let a = stops[0];
  let b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) if (t >= stops[i][0] && t <= stops[i + 1][0]) [a, b] = [stops[i], stops[i + 1]];
  const k = (t - a[0]) / (b[0] - a[0] || 1);
  const light = 0.86 + r * 0.28; // הבדלי אור בין המשולשים – המראה של low-poly
  return `rgb(${a[1].map((c, i) => Math.min(255, Math.round((c + (b[1][i] - c) * k) * light))).join(',')})`;
}

export function gameMap({ width = 360 } = {}) {
  const scale = width / ((LNG1 - LNG0) * COS);
  const height = Math.round((LAT0 - LAT1) * scale);
  const project = (lat, lng) => ({ x: (lng - LNG0) * COS * scale, y: (LAT0 - lat) * scale });
  const P = (pts) => pts.map(([lng, lat]) => project(lat, lng));
  const path = (pts) => `M${P(pts).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')}Z`;
  const land = path(OUTLINE);
  const rand = rng(7);

  // משולשים: רשת עם הזזה אקראית, כל תא מתחלק לשניים
  const cell = width / 9;
  const cols = Math.ceil(width / cell) + 1;
  const rows = Math.ceil(height / cell) + 1;
  const grid = [];
  for (let j = 0; j <= rows; j++) {
    grid[j] = [];
    for (let i = 0; i <= cols; i++) {
      const edge = i === 0 || j === 0 || i === cols || j === rows;
      grid[j][i] = [i * cell + (edge ? 0 : (rand() - 0.5) * cell * 0.7), j * cell + (edge ? 0 : (rand() - 0.5) * cell * 0.7)];
    }
  }
  let tris = '';
  const latAt = (y) => LAT0 - y / scale;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = grid[j][i];
      const b = grid[j][i + 1];
      const c = grid[j + 1][i];
      const d = grid[j + 1][i + 1];
      for (const t of rand() < 0.5 ? [[a, b, d], [a, d, c]] : [[a, b, c], [b, d, c]]) {
        const cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
        tris += `<path d="M${t.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L')}Z" fill="${landColor(latAt(cy), rand())}" stroke="${landColor(latAt(cy), 0.5)}" stroke-width=".6"/>`;
      }
    }
  }

  // עצים קטנים (low-poly) בצפון ובמרכז – רק על היבשה
  const outlineXY = P(OUTLINE).map((p) => [p.x, p.y]);
  const kin = P(KINNERET).map((p) => [p.x, p.y]);
  let trees = '';
  const tr = rng(11);
  for (let n = 0; n < 140 && trees.length < 9000; n++) {
    const x = tr() * width;
    const y = tr() * height * 0.55;
    if (!pointIn(outlineXY, x, y) || !pointIn(outlineXY, x + 8, y + 10) || !pointIn(outlineXY, x - 8, y + 10) || pointIn(kin, x, y + 6)) continue;
    const s = 0.7 + tr() * 0.5;
    trees += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${s.toFixed(2)})"><rect x="-1.2" y="2" width="2.4" height="5" fill="#7a5230"/><path d="M0,-9L6,3H-6Z" fill="#2f7d46"/><path d="M0,-9L6,3H0Z" fill="#256a3a"/></g>`;
  }

  const cliff = 26; // עובי הצוק מתחת ל"אי"
  const water = (pts) => `<path d="${path(pts)}" fill="#3bb4d8" stroke="#2a93b6" stroke-width="1.2"/><path d="${path(pts)}" fill="url(#gmShine)"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 ${width + 40} ${height + cliff + 50}" width="100%" role="img" aria-label="מפת ישראל">
<defs>
  <clipPath id="gmLand"><path d="${land}"/></clipPath>
  <linearGradient id="gmCliff" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8693a"/><stop offset="1" stop-color="#7d3f1f"/></linearGradient>
  <linearGradient id="gmShine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<ellipse cx="${width / 2}" cy="${height + cliff + 14}" rx="${width * 0.42}" ry="12" fill="#0b3c5d" opacity=".18"/>
${[0, 1, 2, 3].map((k) => `<path d="${land}" transform="translate(0,${(cliff * (k + 1)) / 4})" fill="url(#gmCliff)" opacity="${0.55 + k * 0.15}"/>`).join('')}
<path d="${land}" transform="translate(0,${cliff})" fill="#6b3418"/>
<g clip-path="url(#gmLand)">${tris}${trees}${water(KINNERET)}${water(DEAD_SEA)}</g>
<path d="${land}" fill="none" stroke="#f5ecd2" stroke-width="2" stroke-linejoin="round" opacity=".9"/>
</svg>`;
  return { svg, project, width, height, viewBox: { x: -20, y: -20, w: width + 40, h: height + cliff + 50 } };
}
