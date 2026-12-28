'use client';

// מסך השיתוף: תמונת סיכום של ההרפתקה (נבנית במכשיר, על canvas), ושיתוף דרך התפריט של הטלפון –
// ווצאפ, אינסטגרם, הודעות... מכשיר שלא יודע לשתף תמונה – שומרים אותה.
import { useEffect, useRef, useState } from 'react';
import { BTN, BTN_SOFT } from '../lib/ui';
import { thumb } from '../lib/img';

const W = 1080;
const H = 1350;
const FONT = 'Rubik, system-ui, sans-serif';
const TYPE_COLOR = { מעיין: '#5DC2CB', תצפית: '#F2A93B', מסלול: '#6DB553' };

const loadImg = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous'; // בלי זה אי אפשר להפיק תמונה מה-canvas
    const t = setTimeout(() => resolve(null), 8000);
    img.onload = () => (clearTimeout(t), resolve(img));
    img.onerror = () => (clearTimeout(t), resolve(null));
    img.src = src;
  });

// שורות טקסט שנכנסות לרוחב. מה שלא נכנס – נגמר ב-…
function lines(c, text, max, count) {
  const out = [];
  let cur = '';
  const words = String(text).split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (c.measureText(next).width <= max || !cur) cur = next;
    else if (out.length === count - 1) {
      cur = `${cur}…`;
      break;
    } else {
      out.push(cur);
      cur = words[i];
    }
  }
  while (c.measureText(cur).width > max && cur.length > 2) cur = `${cur.replace(/…$/, '').slice(0, -1)}…`;
  return [...out, cur];
}

function cover(c, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k;
  const sh = h / k;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function hill(c, color, y, a, b) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, y);
  c.bezierCurveTo(W * 0.3, y - a, W * 0.55, y + b, W, y - a * 0.6);
  c.lineTo(W, H);
  c.lineTo(0, H);
  c.fill();
}

function box(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

async function draw({ title, complete, stops, time, points, rating }) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const shown = stops.slice(0, 3);
  const [bird, coin, ...pics] = await Promise.all([
    loadImg('/phoenix-hero.png'),
    loadImg('/coin.png'),
    ...shown.map((s) => loadImg(thumb(s.image, 828))),
    ...[500, 700, 800].map((w) => document.fonts?.load(`${w} 40px Rubik`, 'אבג 123').catch(() => null)),
  ]);
  c.direction = 'rtl';
  c.textAlign = 'center';

  // שקיעה, שמש ורכסים
  const sky = c.createLinearGradient(0, 0, 0, H * 0.8);
  sky.addColorStop(0, '#24466F');
  sky.addColorStop(0.42, '#E87F4E');
  sky.addColorStop(0.75, '#FFD08A');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,232,170,.35)';
  c.beginPath();
  c.arc(W / 2, 560, 380, 0, 7);
  c.fill();
  c.fillStyle = 'rgba(255,240,196,.55)';
  c.beginPath();
  c.arc(W / 2, 560, 270, 0, 7);
  c.fill();
  c.fillStyle = '#A8596A';
  c.beginPath();
  [[0, 800], [150, 610], [290, 740], [450, 560], [620, 730], [800, 580], [960, 720], [1080, 640], [1080, H], [0, H]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.fill();
  hill(c, '#5E7F55', 850, 90, 60);
  hill(c, '#2F5D4A', 990, 60, 70);
  hill(c, '#1D4237', 1150, 40, 50);

  // כותרת
  c.fillStyle = '#FFF6E4';
  c.shadowColor = 'rgba(20,25,50,.45)';
  c.shadowBlur = 18;
  c.font = `800 92px ${FONT}`;
  c.fillText(complete ? 'ההרפתקה הושלמה!' : 'יצאתי להרפתקה!', W / 2, 142);
  c.font = `700 56px ${FONT}`;
  lines(c, title, W - 140, 2).forEach((l, i) => c.fillText(l, W / 2, 226 + i * 64));
  c.shadowBlur = 0;

  // התמונות: פולארויד לכל תחנה (עד שלוש), והציפור מעליהן
  const n = shown.length;
  const pw = n === 1 ? 560 : n === 2 ? 440 : 326;
  const ph = pw * (n === 1 ? 0.98 : n === 2 ? 1.2 : 1.32);
  const cx = n === 1 ? [540] : n === 2 ? [764, 316] : [874, 540, 206]; // התחנה הראשונה מימין
  const tilt = n === 1 ? [-2] : n === 2 ? [4, -4] : [4, -2, -4];
  const cy = n === 1 ? 690 : 670;
  const order = n === 3 ? [0, 2, 1] : shown.map((_, i) => i); // האמצעית מעל השתיים שלצידה
  for (const i of order) {
    const s = shown[i];
    c.save();
    c.translate(cx[i], cy + (n === 3 && i === 1 ? 26 : 0));
    c.rotate((tilt[i] * Math.PI) / 180);
    c.shadowColor = 'rgba(20,20,40,.45)';
    c.shadowBlur = 34;
    c.shadowOffsetY = 14;
    c.fillStyle = '#FFFDF8';
    box(c, -pw / 2, -ph / 2, pw, ph, 14);
    c.fill();
    c.shadowColor = 'transparent';
    const m = 18;
    const iw = pw - m * 2;
    const ih = ph - m - 106;
    c.save();
    box(c, -iw / 2, -ph / 2 + m, iw, ih, 8);
    c.clip();
    if (pics[i]) cover(c, pics[i], -iw / 2, -ph / 2 + m, iw, ih);
    else {
      // אין תמונה למקום – נוף קטן בצבע של סוג המקום
      c.translate(0, -ph / 2 + m);
      c.fillStyle = '#CFEAF5';
      c.fillRect(-iw / 2, 0, iw, ih);
      c.fillStyle = '#FFD66B';
      c.beginPath();
      c.arc(iw * 0.22, ih * 0.27, iw * 0.11, 0, 7);
      c.fill();
      c.fillStyle = '#8FAFC4';
      c.beginPath();
      c.moveTo(-iw / 2, ih * 0.75);
      c.lineTo(-iw * 0.18, ih * 0.32);
      c.lineTo(iw * 0.1, ih * 0.66);
      c.lineTo(iw * 0.28, ih * 0.46);
      c.lineTo(iw / 2, ih * 0.72);
      c.lineTo(iw / 2, ih);
      c.lineTo(-iw / 2, ih);
      c.fill();
      c.fillStyle = TYPE_COLOR[s.type] || '#6DB553';
      c.beginPath();
      c.ellipse(0, ih * 1.05, iw * 0.75, ih * 0.38, 0, 0, 7);
      c.fill();
    }
    c.restore();
    c.fillStyle = '#1F2A33';
    c.font = `700 ${n === 3 ? 33 : 38}px ${FONT}`;
    const name = lines(c, s.name, iw - 8, 2);
    name.forEach((l, j) => c.fillText(l, 0, ph / 2 - (name.length === 1 ? 42 : 60) + j * 38));
    c.restore();
  }
  if (stops.length > 3) {
    c.fillStyle = '#FFF6E4';
    c.font = `700 36px ${FONT}`;
    c.fillText(stops.length === 4 ? 'ועוד תחנה אחת' : `ועוד ${stops.length - 3} תחנות`, W / 2, 972);
  }

  // המספרים
  const tiles = [
    [time, 'זמן'],
    [String(stops.length), stops.length === 1 ? 'תחנה' : 'תחנות'],
    ...(points ? [[String(points), 'מטבעות', coin]] : []),
    ...(rating ? [[`${rating}/5`, 'הדירוג שלי']] : []),
  ];
  const gap = 20;
  const tw = Math.min(290, (W - 120 - gap * (tiles.length - 1)) / tiles.length);
  const total = tw * tiles.length + gap * (tiles.length - 1);
  tiles.forEach(([v, label, icon], i) => {
    const x = (W + total) / 2 - tw * (i + 1) - gap * i;
    c.fillStyle = 'rgba(255,250,240,.95)';
    box(c, x, 1010, tw, 150, 30);
    c.fill();
    c.fillStyle = '#C2520F';
    c.font = `800 54px ${FONT}`;
    const room = tw - 36 - (icon ? 62 : 0);
    if (c.measureText(v).width > room) c.font = `800 ${Math.floor((54 * room) / c.measureText(v).width)}px ${FONT}`;
    c.save();
    c.direction = 'ltr';
    const off = icon ? 27 : 0;
    c.fillText(v, x + tw / 2 + off, 1082);
    if (icon) c.drawImage(icon, x + tw / 2 + off - c.measureText(v).width / 2 - 62, 1036, 50, 53);
    c.restore();
    c.fillStyle = '#4A5560';
    c.font = `500 31px ${FONT}`;
    c.fillText(label, x + tw / 2, 1132);
  });

  // הציפור והשם
  if (bird) c.drawImage(bird, W - 60 - 150, 1172, 150, (150 * bird.height) / bird.width);
  c.fillStyle = '#FFF6E4';
  c.font = `800 48px ${FONT}`;
  c.save();
  c.direction = 'ltr';
  c.fillText('THE HIDDEN VALLEY', W / 2 - 40, 1250);
  c.restore();
  c.font = `500 32px ${FONT}`;
  c.fillText('ההרפתקה הבאה מחכה לך', W / 2 - 40, 1302);

  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/jpeg', 0.92));
}

export default function ShareCard({ onBack, ...card }) {
  const [pic, setPic] = useState(null); // { url, file }
  const [error, setError] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [note, setNote] = useState('');
  const made = useRef(null);

  function make() {
    setError(false);
    draw(card)
      .then((blob) => {
        // קובץ מוכן מראש: באייפון השיתוף חייב להיפתח מיד בתוך הלחיצה
        const file = new File([blob], 'hidden-valley.jpg', { type: 'image/jpeg' });
        made.current = URL.createObjectURL(blob);
        setPic({ url: made.current, file });
        try {
          setCanShare(!!navigator.canShare?.({ files: [file] }));
        } catch {}
      })
      .catch(() => setError(true));
  }
  useEffect(() => {
    make();
    return () => {
      if (made.current) URL.revokeObjectURL(made.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function share() {
    setNote('');
    try {
      await navigator.share({ files: [pic.file], text: `${card.complete ? 'השלמתי את ההרפתקה' : 'יצאתי להרפתקה'} "${card.title}" ב-THE HIDDEN VALLEY\n${window.location.origin}` });
    } catch (e) {
      if (e?.name !== 'AbortError') setNote('השיתוף לא נפתח. אפשר לשמור את התמונה ולשלוח אותה.');
    }
  }

  const save = (style) => (
    <a href={pic.url} download="hidden-valley.jpg" style={{ ...style, textDecoration: 'none' }}>
      שמירת התמונה
    </a>
  );
  return (
    <main dir="rtl" className="thv-page l-share" style={s.page}>
      <header style={s.head}>
        <button type="button" style={s.back} onClick={onBack} aria-label="חזרה לסיכום">
          ›
        </button>
        <h1 style={s.h1}>שיתוף ההרפתקה</h1>
      </header>
      <div className="l-shareImg" style={s.frame}>
        {pic ? (
          <img className="thv-selectable" src={pic.url} alt={`תמונת סיכום של ההרפתקה ${card.title}`} style={s.img} />
        ) : (
          <div style={s.wait} role="status">
            {error ? 'לא הצלחנו ליצור את התמונה' : 'מכינים את התמונה...'}
          </div>
        )}
      </div>
      {error ? (
        <button type="button" style={BTN} onClick={make}>
          ניסיון נוסף
        </button>
      ) : null}
      {pic ? (
        <div style={{ display: 'grid', gap: 10 }}>
          {canShare ? (
            <button type="button" style={BTN} onClick={share}>
              שיתוף בווצאפ ובכל מקום
            </button>
          ) : null}
          {save(canShare ? BTN_SOFT : BTN)}
          {note ? <p role="status" style={s.note}>{note}</p> : null}
        </div>
      ) : null}
      <style>{'@keyframes thvCardIn { from { opacity: 0; transform: translateY(30px) rotate(-3deg) scale(.9); } } @media (prefers-reduced-motion: reduce) { .thv-selectable { animation: none !important; } }'}</style>
    </main>
  );
}

const s = {
  page: { minHeight: '100dvh', maxWidth: 520, margin: '0 auto', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 18px calc(24px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box', display: 'grid', gap: 14, alignContent: 'start', color: '#1F2A33', fontFamily: '"Rubik", system-ui, sans-serif' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 40, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: '#1F2A33', flex: '0 0 auto' },
  h1: { margin: 0, fontSize: 22, fontWeight: 900 },
  frame: { width: '100%', maxWidth: 'calc((100dvh - 230px) * .8)', minWidth: 220, aspectRatio: '4 / 5', margin: '0 auto' },
  img: { width: '100%', height: '100%', display: 'block', borderRadius: 20, boxShadow: '0 14px 34px rgba(40,30,20,.28)', animation: 'thvCardIn .55s cubic-bezier(.3,1.4,.5,1) both', WebkitTouchCallout: 'default' },
  wait: { width: '100%', height: '100%', borderRadius: 20, background: '#F1E9DC', color: '#6B6157', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 },
  note: { margin: 0, textAlign: 'center', fontSize: 14, color: '#6B6157' },
};
