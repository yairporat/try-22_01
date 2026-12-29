'use client';

// הפאזלים של ספר ההרפתקאות: כל הרפתקה שהושלמה עד הסוף = עוד חלק. 12 חלקים משלימים תמונה,
// ואז מתחיל פאזל חדש עם תמונה אחרת ושם אחר (בוקר, שקיעה, לילה, אביב...)
import { useEffect, useState } from 'react';

// ---- הפאזל של העמק: כל הרפתקה שהושלמה = עוד חלק. 12 חלקים משלימים תמונה ----
// תמונה מצוירת – לוח לרוחב. תמונה אמיתית של הציפור (pic) – לוח לאורך, כמו התמונה. בשניהם 12 חלקים
const WIDE = { cols: 4, rows: 3, w: 320, h: 240 };
const TALL = { cols: 3, rows: 4, w: 240, h: 300 };
const PZ_W = WIDE.w;
const PZ_H = WIDE.h;
const PZ_ORDER = [5, 2, 9, 0, 7, 11, 3, 8, 1, 10, 4, 6]; // באיזה סדר החלקים מתגלים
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
function pzPath(i, size) {
  const { cols: PZ_COLS, rows: PZ_ROWS, w: PZ_W, h: PZ_H } = size;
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
export const PZ_TOTAL = 12;

// כל פאזל – תמונה ושם משלו. הסדר חשוב: מי שכבר התחיל פאזל ממשיך את אותה תמונה, לכן מוסיפים רק בסוף
const THEMES = [
  // pic: התמונה (public/album/<pic>.webp), והדמות שזוכים בה כשמשלימים (<pic>-bird.webp, חתוכה מהתמונה)
  { name: 'יוצאים לטיול', pic: 'trail', bird: 'הציפור המטיילת' },
  { name: 'מסיבה!', pic: 'party', bird: 'ציפור המסיבות' },
  { name: 'רגע של שקט', pic: 'calm', bird: 'הציפור הרגועה' },
  { name: 'ערב בקולנוע', pic: 'movie', bird: 'ציפור הפופקורן' },
  { name: 'יום מתוק ביער', pic: 'honey', bird: 'ציפור הדבש' },
  { name: 'דיונות בנגב', scene: 'dunes', sky: '#FCE3B8', sun: '#F79B3B', far: '#E0A670', hill: '#EDBE7C', near: '#D99B55', water: '#6CC5C2', tree: '#5F8F4A' },
  { name: 'שלג בחרמון', scene: 'snow', sky: '#DCE9F5', sun: '#FFF1B8', far: '#8FA9C6', hill: '#F2F7FC', near: '#DDE9F4', water: '#A9D3EA', tree: '#3E7A62' },
  { name: 'מפל בבניאס', scene: 'falls', sky: '#CFEFE6', sun: '#FFE07A', far: '#7FB59A', hill: '#5FA567', near: '#3F8A52', water: '#5CC6D6', tree: '#2F7142' },
  { name: 'זריחה במצדה', scene: 'mesa', sky: '#FFD3C2', sun: '#FF8A4C', far: '#C98A72', hill: '#D9A06B', near: '#BF7F4E', water: '#7FC4D6', tree: '#7C8A3F' },
  { name: 'כוכבים במכתש', scene: 'dunes', night: true, sky: '#1F2450', sun: '#FFF4C9', far: '#4A3F72', hill: '#6A4E70', near: '#4D3A5C', water: '#4F6CA6', tree: '#3A4F5E' },
  { name: 'שקדיות בפריחה', scene: 'blossom', sky: '#E6F1FF', sun: '#FFE59A', far: '#C2C8EA', hill: '#BFE08F', near: '#9BCF72', water: '#8AD6E6', tree: '#F4AFCB' },
  { name: 'סתיו ביער', scene: 'autumn', sky: '#F3E4CF', sun: '#F7B267', far: '#B49A8C', hill: '#C9A24E', near: '#A8793A', water: '#7DB6B8', tree: '#D9622B' },
];
export const PUZZLE_COUNT = THEMES.length;
export const puzzleTheme = (n) => {
  const t = THEMES[(n - 1) % THEMES.length];
  const round = Math.floor((n - 1) / THEMES.length) + 1; // אחרי שכל התמונות הושלמו – סיבוב נוסף, ועדיין עם שם אחר
  return round > 1 ? { ...t, name: `${t.name} ${round}` } : t;
};

const TREES = [30, 62, 260, 292];

// הדמות שזוכים בה: מהתמונה עצמה. בתמונות המצוירות – הציפור הרגילה
export const puzzleBird = (n) => {
  const t = puzzleTheme(n);
  return t.pic ? { src: `/album/${t.pic}-bird.webp`, name: t.bird } : { src: PLAIN_BIRD, name: '' };
};
export const PLAIN_BIRD = '/phoenix-pin-2.png';
// כל הדמויות שאפשר לזכות בהן, ואלה שכבר זכו בהן (לפי מספר הפאזלים שהושלמו)
const birdOf = (t) => ({ key: t.pic, src: `/album/${t.pic}-bird.webp`, name: t.bird, puzzle: t.name });
export const puzzleBirds = () => THEMES.filter((t) => t.pic).map(birdOf);
export const wonBirds = (finished) => THEMES.slice(0, finished).filter((t) => t.pic).map((t) => t.pic);

function PuzzleArt({ n = 1 }) {
  const t = puzzleTheme(n);
  if (t.pic) return <image href={`/album/${t.pic}.webp`} width={TALL.w} height={TALL.h} preserveAspectRatio="xMidYMid slice" />;
  const dry = t.scene === 'dunes' || t.scene === 'mesa';
  return (
    <g>
      <rect width={PZ_W} height={PZ_H} fill={t.sky} />
      {t.night
        ? [...Array(t.scene ? 26 : 14)].map((_, i) => <circle key={i} cx={(i * 73) % PZ_W} cy={8 + ((i * 37) % 80)} r={i % 3 ? 1.2 : 2} fill="#fff" />)
        : null}
      <circle cx="262" cy="52" r="26" fill={t.sun} />
      {t.scene === 'sea' ? (
        <>
          <path d="M0 132 L0 78 Q60 60 110 96 Q140 116 170 132Z" fill={t.far} />
          <rect y="130" width={PZ_W} height="110" fill={t.hill} />
          <path d="M214 128 L214 88 L246 128Z M210 128 L210 98 L190 128Z" fill="#fff" />
          <path d="M182 131 h70 l-10 12 h-50z" fill="#B4561B" />
          {[150, 168].map((y) => (
            <path key={y} d={`M0 ${y} q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0`} stroke={t.water} strokeWidth="5" fill="none" />
          ))}
          <path d="M0 196 Q90 176 180 192 T320 184 L320 240 L0 240Z" fill="#fff" />
          <path d="M0 202 Q90 182 180 198 T320 190 L320 240 L0 240Z" fill={t.near} />
          <path d="M84 238 L84 196 M50 206 Q84 172 118 206Z" fill="#E8782A" stroke="#7A5A3A" strokeWidth="3" />
        </>
      ) : (
        <>
          {t.scene === 'mesa' ? (
            <path d="M0 130 L60 112 L92 58 L212 58 L244 110 L320 126 L320 240 L0 240Z" fill={t.far} />
          ) : t.scene === 'dunes' ? (
            <path d="M0 120 Q70 60 140 108 Q210 62 320 112 L320 240 L0 240Z" fill={t.far} />
          ) : (
            <path d="M0 120 L60 70 L110 108 L170 50 L230 104 L280 74 L320 98 L320 240 L0 240Z" fill={t.far} />
          )}
          {dry ? null : <path d="M170 50 L156 70 L166 67 L172 76 L178 66 L186 70Z" fill="#fff" />}
          {t.scene === 'snow' ? <path d="M60 70 L40 87 L54 84 L62 94 L72 82 L82 87Z M280 74 L262 86 L276 84 L284 94 L300 86Z" fill="#fff" /> : null}
          <path d="M0 150 Q80 118 160 142 T320 132 L320 240 L0 240Z" fill={t.hill} />
          {t.scene === 'falls' ? (
            <>
              <path d="M104 98 h92 l10 92 h-112z" fill="#8D7B66" />
              <path d="M130 98 h40 v96 h-40z" fill={t.water} />
              <path d="M138 98 v90 M150 102 v90 M162 98 v88" stroke="#fff" strokeWidth="3" opacity=".7" />
            </>
          ) : null}
          <path d="M0 186 Q90 160 180 182 T320 172 L320 240 L0 240Z" fill={t.near} />
          <ellipse cx="150" cy="196" rx="70" ry="16" fill={t.water} />
          <ellipse cx="150" cy="194" rx="46" ry="8" fill="#fff" opacity=".35" />
          {TREES.map((x, i) => {
            const y = i % 2 ? 162 : 154;
            if (dry)
              return (
                <path key={x} d={`M${x} ${y + 26} V${y - 6} M${x} ${y + 12} h-9 v-10 M${x} ${y + 6} h9 v-10`} stroke={t.tree} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              );
            return (
              <g key={x}>
                <rect x={x - 3} y={y + 8} width="6" height="18" fill="#7A5A3A" />
                {t.scene === 'snow' ? (
                  <>
                    <path d={`M${x} ${y - 24} l17 36 h-34z`} fill={t.tree} />
                    <path d={`M${x} ${y - 24} l7 15 l-7 -3 l-7 3z`} fill="#fff" />
                  </>
                ) : (
                  <circle cx={x} cy={y} r={t.scene === 'blossom' ? 18 : 15} fill={t.tree} />
                )}
              </g>
            );
          })}
          {t.scene === 'snow' || t.scene === 'blossom' || t.scene === 'autumn'
            ? [...Array(18)].map((_, i) => <circle key={i} cx={(i * 59 + 12) % PZ_W} cy={14 + ((i * 47) % 206)} r={i % 2 ? 2.4 : 3.2} fill={t.scene === 'snow' ? '#fff' : t.tree} />)
            : null}
        </>
      )}
      <image href="/phoenix-pin-2.png" x="200" y={t.scene === 'sea' ? 160 : 96} width="62" height="70" />
    </g>
  );
}

// fit – הלוח ממלא את המקום שיש לו (רוחב וגובה), ולא רק את הרוחב
// לוח הפאזל: have = כמה חלקים יש, newIdx = החלק החדש (עף פנימה), n = מספר הפאזל
export function PuzzleBoard({ have, n = 1, newIdx = null, idPrefix = 'pz', fit = false }) {
  const size = puzzleTheme(n).pic ? TALL : WIDE;
  const owned = new Set(PZ_ORDER.slice(0, have));
  const settled = [...owned].filter((i) => i !== newIdx);
  const [placed, setPlaced] = useState(newIdx === null);
  useEffect(() => {
    if (newIdx === null) return undefined;
    const id = setTimeout(() => setPlaced(true), 500);
    return () => clearTimeout(id);
  }, [newIdx]);
  return (
    <svg viewBox={`-14 -14 ${size.w + 28} ${size.h + 28}`} width="100%" height={fit ? '100%' : undefined} style={{ display: 'block', overflow: 'visible' }} aria-label={`פאזל: ${have} מתוך ${PZ_TOTAL} חלקים`}>
      <defs>
        <clipPath id={`${idPrefix}all`}>
          {settled.map((i) => (
            <path key={i} d={pzPath(i, size)} />
          ))}
        </clipPath>
        {newIdx !== null ? (
          <clipPath id={`${idPrefix}new`}>
            <path d={pzPath(newIdx, size)} />
          </clipPath>
        ) : null}
      </defs>
      {Array.from({ length: PZ_TOTAL }, (_, i) => (owned.has(i) ? null : <path key={`e${i}`} d={pzPath(i, size)} fill="#EFE6D8" stroke="#D9C8B4" strokeWidth="1.5" strokeDasharray="4 4" />))}
      {/* החלקים שכבר במקום: תמונה אחת, חתוכה לפי כולם יחד. החלק החדש – לבד, כי הוא זז */}
      <g clipPath={`url(#${idPrefix}all)`}>
        <PuzzleArt n={n} />
      </g>
      {settled.map((i) => (
        <path key={i} d={pzPath(i, size)} fill="none" stroke="rgba(255,255,255,.75)" strokeWidth="1.4" />
      ))}
      {newIdx !== null && owned.has(newIdx) ? (
        <g className={`thv-pzNew${placed ? ' in' : ''}`}>
          <g clipPath={`url(#${idPrefix}new)`}>
            <PuzzleArt n={n} />
          </g>
          <path d={pzPath(newIdx, size)} fill="none" stroke="#E8782A" strokeWidth="3" />
        </g>
      ) : null}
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

// הציפור של כל מקום במפה: מקום שהגיעו אליו לראשונה אחרי שהשלימו פאזל – הדמות של הפאזל האחרון שהושלם עד אז.
// בחרו דמות בעצמם (pin, בעריכה במפה) – היא קובעת.
// לפני הפאזל הראשון (וגם המקומות של ההרפתקה שהשלימה אותו) – הציפור הרגילה, בלי bird
export function withBirds(places, history = []) {
  const ends = history.filter((h) => h.tripId).map((h) => h.date).sort((a, b) => a - b).filter((_, i) => (i + 1) % PZ_TOTAL === 0);
  return places.map((p) => {
    if (p.pin === 'plain') return { ...p, bird: '' };
    const mine = p.pin && puzzleBirds().find((b) => b.key === p.pin);
    if (mine) return { ...p, bird: mine.src };
    const first = Math.min(...(p.visits || []).map((v) => v.date));
    let n = ends.filter((d) => d < first).length;
    while (n > 0 && !puzzleBird(n).name) n -= 1; // פאזל מצויר, בלי דמות משלו – ממשיכים עם הדמות הקודמת
    return n > 0 ? { ...p, bird: puzzleBird(n).src } : p;
  });
}
