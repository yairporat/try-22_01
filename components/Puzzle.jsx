'use client';

// הפאזלים של ספר ההרפתקאות: כל הרפתקה שהושלמה עד הסוף = עוד חלק. 12 חלקים משלימים תמונה,
// ואז מתחיל פאזל חדש עם תמונה אחרת (בוקר, שקיעה, לילה, אביב...)
import { useEffect, useState } from 'react';

// ---- הפאזל של העמק: כל הרפתקה שהושלמה = עוד חלק. 12 חלקים משלימים תמונה ----
export const PZ_COLS = 4;
export const PZ_ROWS = 3;
export const PZ_W = 320;
export const PZ_H = 240;
export const PZ_ORDER = [5, 2, 9, 0, 7, 11, 3, 8, 1, 10, 4, 6]; // באיזה סדר החלקים מתגלים
// כיוון הבליטה של כל קצה (קבוע, כדי שהחלקים יתאימו זה לזה)
const pzTab = (a, b) => (((a * 7 + b * 13) % 5) % 2 ? 1 : -1);
function pzEdge(x1, y1, x2, y2, dir) {
  // קצה של חלק פאזל: קו עם בליטה עגולה באמצע
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const nx = -uy * dir;
  const ny = ux * dir;
  const p = (t, n) => `${(x1 + ux * L * t + nx * L * n).toFixed(1)},${(y1 + uy * L * t + ny * L * n).toFixed(1)}`;
  return ` L${p(0.36, 0)} C${p(0.4, 0.06)} ${p(0.3, 0.24)} ${p(0.5, 0.25)} C${p(0.7, 0.24)} ${p(0.6, 0.06)} ${p(0.64, 0)} L${p(1, 0)}`;
}
export function pzPath(i) {
  const c = i % PZ_COLS;
  const r = Math.floor(i / PZ_COLS);
  const w = PZ_W / PZ_COLS;
  const h = PZ_H / PZ_ROWS;
  const x = c * w;
  const y = r * h;
  let d = `M${x},${y}`;
  d += r === 0 ? ` L${x + w},${y}` : pzEdge(x, y, x + w, y, pzTab(c, r * 2));
  d += c === PZ_COLS - 1 ? ` L${x + w},${y + h}` : pzEdge(x + w, y, x + w, y + h, pzTab(c * 2 + 1, r));
  d += r === PZ_ROWS - 1 ? ` L${x},${y + h}` : pzEdge(x + w, y + h, x, y + h, -pzTab(c, r * 2 + 2));
  d += c === 0 ? ` L${x},${y}` : pzEdge(x, y + h, x, y, -pzTab(c * 2 - 1, r));
  return d + ' Z';
}
export const PZ_TOTAL = PZ_COLS * PZ_ROWS;

// כל פאזל – אותו נוף בצבעים אחרים
const THEMES = [
  { name: 'בוקר בעמק', sky: '#BFE3F2', sun: '#FFD66B', far: '#9BBFD6', hill: '#8CCB6A', near: '#6DB553', water: '#5DC2CB', tree: '#4E9A3E' },
  { name: 'שקיעה בגלבוע', sky: '#FBC58E', sun: '#F7743B', far: '#C98C8C', hill: '#C9A65A', near: '#A9863F', water: '#E7A07A', tree: '#7C6A2F' },
  { name: 'לילה בגולן', sky: '#2B3A67', sun: '#F4F1C9', far: '#45528A', hill: '#3E6B5A', near: '#2F5546', water: '#5A7BB0', tree: '#22443A' },
  { name: 'אביב בגליל', sky: '#D7F0FF', sun: '#FFE07A', far: '#B6C9E8', hill: '#A6DB7A', near: '#F2A6C6', water: '#7FD3E0', tree: '#5FAF4A' },
];
export const puzzleTheme = (n) => THEMES[(n - 1) % THEMES.length];

export function PuzzleArt({ n = 1 }) {
  const t = puzzleTheme(n);
  const night = t.sky === '#2B3A67';
  return (
    <g>
      <rect width={PZ_W} height={PZ_H} fill={t.sky} />
      {night
        ? [...Array(14)].map((_, i) => <circle key={i} cx={(i * 73) % PZ_W} cy={8 + ((i * 37) % 80)} r={i % 3 ? 1.2 : 2} fill="#fff" />)
        : null}
      <circle cx="262" cy="52" r="26" fill={t.sun} />
      <path d="M0 120 L60 70 L110 108 L170 50 L230 104 L280 74 L320 98 L320 240 L0 240Z" fill={t.far} />
      <path d="M170 50 L156 70 L166 67 L172 76 L178 66 L186 70Z" fill="#fff" />
      <path d="M0 150 Q80 118 160 142 T320 132 L320 240 L0 240Z" fill={t.hill} />
      <path d="M0 186 Q90 160 180 182 T320 172 L320 240 L0 240Z" fill={t.near} />
      <ellipse cx="150" cy="196" rx="70" ry="16" fill={t.water} />
      <ellipse cx="150" cy="194" rx="46" ry="8" fill="#fff" opacity=".35" />
      {[30, 62, 260, 292].map((x, i) => (
        <g key={x}>
          <rect x={x - 3} y={i % 2 ? 170 : 162} width="6" height="18" fill="#7A5A3A" />
          <circle cx={x} cy={i % 2 ? 162 : 154} r="15" fill={t.tree} />
        </g>
      ))}
      <image href="/phoenix-pin.png" x="200" y="96" width="62" height="70" />
    </g>
  );
}

// לוח הפאזל: have = כמה חלקים יש, newIdx = החלק החדש (עף פנימה), n = מספר הפאזל
export function PuzzleBoard({ have, n = 1, newIdx = null, idPrefix = 'pz' }) {
  const owned = new Set(PZ_ORDER.slice(0, have));
  const [placed, setPlaced] = useState(newIdx === null);
  useEffect(() => {
    if (newIdx === null) return undefined;
    const id = setTimeout(() => setPlaced(true), 500);
    return () => clearTimeout(id);
  }, [newIdx]);
  return (
    <svg viewBox={`-14 -14 ${PZ_W + 28} ${PZ_H + 28}`} width="100%" style={{ display: 'block', overflow: 'visible' }} aria-label={`פאזל: ${have} מתוך ${PZ_TOTAL} חלקים`}>
      <defs>
        {Array.from({ length: PZ_TOTAL }, (_, i) => (
          <clipPath key={i} id={`${idPrefix}${i}`}>
            <path d={pzPath(i)} />
          </clipPath>
        ))}
      </defs>
      {Array.from({ length: PZ_TOTAL }, (_, i) => (owned.has(i) ? null : <path key={`e${i}`} d={pzPath(i)} fill="#EFE6D8" stroke="#D9C8B4" strokeWidth="1.5" strokeDasharray="4 4" />))}
      {Array.from({ length: PZ_TOTAL }, (_, i) =>
        owned.has(i) ? (
          <g key={i} className={i === newIdx ? `thv-pzNew${placed ? ' in' : ''}` : undefined}>
            <g clipPath={`url(#${idPrefix}${i})`}>
              <PuzzleArt n={n} />
            </g>
            <path d={pzPath(i)} fill="none" stroke={i === newIdx ? '#E8782A' : 'rgba(255,255,255,.75)'} strokeWidth={i === newIdx ? 3 : 1.4} />
          </g>
        ) : null,
      )}
      <style>{`
        .thv-pzNew { transform-box: fill-box; transform-origin: center; transform: translate(0, 90px) scale(1.25) rotate(-10deg); opacity: 0; transition: transform .8s cubic-bezier(.3,1.4,.5,1), opacity .3s; }
        .thv-pzNew.in { transform: none; opacity: 1; animation: thvPzGlow 1.4s .8s ease-out; }
        @keyframes thvPzGlow { 0% { filter: drop-shadow(0 0 0 rgba(232,120,42,0)); } 40% { filter: drop-shadow(0 0 10px rgba(232,120,42,.9)); } 100% { filter: drop-shadow(0 0 0 rgba(232,120,42,0)); } }
        @media (prefers-reduced-motion: reduce) { .thv-pzNew { transition: none; transform: none; opacity: 1; } }
      `}</style>
    </svg>
  );
}

// מצב הפאזלים לפי מספר ההרפתקאות שהושלמו
export function puzzleState(done) {
  const inPuzzle = done > 0 ? ((done - 1) % PZ_TOTAL) + 1 : 0;
  const n = done > 0 ? Math.floor((done - 1) / PZ_TOTAL) + 1 : 1;
  return { inPuzzle, n, newIdx: inPuzzle ? PZ_ORDER[inPuzzle - 1] : null };
}
