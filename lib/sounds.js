// צלילים קצרים של האפליקציה – מסונתזים בדפדפן (Web Audio), בלי קבצים.
// באייפון צליל יכול להתחיל רק מתוך לחיצה: לכן unlockAudio() נקרא ברגע הלחיצה, והצליל עצמו מתנגן אחר כך.
let ctx = null;

export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    // הקשר נסגר / "הופרע" (שיחה, מעבר לאפליקציה אחרת) – פותחים חדש
    if (ctx && (ctx.state === 'closed' || ctx.state === 'interrupted')) {
      try {
        ctx.close();
      } catch {}
      ctx = null;
    }
    if (!ctx) ctx = new AC();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    // צליל שקט קצרצר – "פותח" את הרמקול באייפון כבר בלחיצה הראשונה
    if (!ctx.__primed) {
      const b = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.connect(ctx.destination);
      src.start(0);
      ctx.__primed = true;
    }
    return ctx;
  } catch {
    return null;
  }
}

// מנגנים רק כשהקשר באמת פועל (אחרי resume), אחרת הצליל "נבלע"
let lastSound = 0; // מתי התחיל הצליל האחרון של כפתור / מסך – כדי שהנקישה לא תישמע מעליו
function whenReady(play) {
  lastSound = Date.now();
  const c = unlockAudio();
  if (!c) return;
  if (c.state === 'running') return play(c);
  c.resume()
    .then(() => play(c))
    .catch(() => {});
}

// באייפון הצליל חייב להתחיל מלחיצה: בכל לחיצה ראשונה בדף "פותחים" את הרמקול
if (typeof window !== 'undefined') {
  const prime = () => unlockAudio();
  window.addEventListener('pointerdown', prime, { passive: true });
  window.addEventListener('touchend', prime, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  });
}

function tone(c, at, freq, dur, { type = 'sine', vol = 0.16, to = null } = {}) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.03);
}

function tweet(c, at, from, to, dur, vol = 0.16) {
  const o = c.createOscillator();
  const g = c.createGain();
  const lfo = c.createOscillator();
  const lg = c.createGain();
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  lfo.frequency.setValueAtTime(38, at);
  lg.gain.setValueAtTime(140, at);
  lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  lfo.start(at);
  o.stop(at + dur + 0.02);
  lfo.stop(at + dur + 0.02);
}

// ציוץ של ציפור
export function chirp() {
  whenReady((c) => {
    const t = c.currentTime + 0.02;
    tweet(c, t, 2400, 4300, 0.09);
    tweet(c, t + 0.13, 2600, 4600, 0.08);
    tweet(c, t + 0.25, 2800, 4800, 0.07, 0.13);
    tweet(c, t + 0.42, 4600, 2300, 0.28, 0.12);
  });
}

// יוצאים להרפתקה: "ווש" עולה וציוץ
export function playStart() {
  whenReady((c) => {
    const t = c.currentTime + 0.02;
    tone(c, t, 330, 0.35, { type: 'triangle', vol: 0.14, to: 880 });
    tone(c, t + 0.18, 660, 0.25, { type: 'sine', vol: 0.1, to: 1320 });
    tweet(c, t + 0.42, 2600, 4400, 0.09);
    tweet(c, t + 0.55, 2900, 4800, 0.08, 0.13);
  });
}

// סיום ההרפתקה: תרועה קצרה
export function playFinish() {
  whenReady((c) => {
    const t = c.currentTime + 0.02;
    [523.25, 659.25, 783.99].forEach((f, i) => tone(c, t + i * 0.12, f, 0.22, { type: 'triangle', vol: 0.15 }));
    tone(c, t + 0.38, 1046.5, 0.6, { type: 'triangle', vol: 0.17 });
    tone(c, t + 0.38, 783.99, 0.6, { type: 'sine', vol: 0.08 });
  });
}

// תחנה אומתה: שני צלילים עולים, וציוץ שמח
export function playArrive() {
  whenReady((c) => {
    const t = c.currentTime + 0.02;
    tone(c, t, 659.25, 0.16, { type: 'triangle', vol: 0.18 });
    tone(c, t + 0.13, 987.77, 0.45, { type: 'triangle', vol: 0.2 });
    tone(c, t + 0.13, 1318.5, 0.45, { type: 'sine', vol: 0.09 });
    tweet(c, t + 0.42, 2700, 4600, 0.08, 0.12);
  });
}

// נשמר: העיגול נסגר בצליל קצר שעולה, ואז "דינג" נקי ברגע שהציפור נצבעת (components/SaveRing.jsx)
export function playSaved() {
  const asked = Date.now();
  whenReady((c) => {
    if (Date.now() - asked > 400) return; // הרמקול נפתח מאוחר מדי – בלי צליל באיחור
    const t = c.currentTime + 0.02;
    tone(c, t, 587.33, 0.3, { type: 'sine', vol: 0.07, to: 1174.66 });
    tone(c, t + 0.26, 1174.66, 0.22, { type: 'triangle', vol: 0.15 });
    tone(c, t + 0.36, 1760, 0.75, { type: 'triangle', vol: 0.17 });
    tone(c, t + 0.36, 3520, 0.45, { type: 'sine', vol: 0.045 });
    tone(c, t + 0.36, 880, 0.5, { type: 'sine', vol: 0.06 });
  });
}

// דף בספר: רשרוש של נייר (רעש מסונן שעולה ויורד), ונחיתה רכה בסוף
export function playPage() {
  lastSound = Date.now();
  const c = unlockAudio();
  if (!c) return;
  const asked = Date.now();
  const play = () => {
    if (Date.now() - asked > 400) return; // הרמקול נפתח מאוחר מדי: עדיף בלי צליל מאשר צליל באיחור
    const t = c.currentTime + 0.02;
    const len = 0.62;
    const n = Math.floor(c.sampleRate * len);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    let crackle = 1;
    for (let i = 0; i < n; i++) {
      if (i % 260 === 0) crackle = 0.45 + Math.random() * 0.75; // נייר לא נשמע אחיד
      const x = i / n;
      const env = Math.sin(Math.PI * Math.min(1, x / 0.82)) ** 1.6 + (x > 0.8 ? 0.55 * Math.exp(-(x - 0.8) * 38) : 0);
      d[i] = (Math.random() * 2 - 1) * env * crackle;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.7;
    f.frequency.setValueAtTime(1500, t);
    f.frequency.exponentialRampToValueAtTime(4200, t + len * 0.45);
    f.frequency.exponentialRampToValueAtTime(900, t + len);
    const g = c.createGain();
    g.gain.value = 0.42;
    src.connect(f).connect(g).connect(c.destination);
    src.start(t);
  };
  if (c.state === 'running') play();
  else c.resume().then(play).catch(() => {});
}

// נקישה רכה בכל לחיצה על כפתור (components/ClickSound.jsx). כפתור שיש לו צליל משלו (ציפור, דף בספר) – בלי הנקישה
export function playClick() {
  const now = Date.now();
  if (now - lastSound < 80) return;
  lastSound = now;
  const c = unlockAudio();
  if (!c) return;
  const play = () => {
    if (Date.now() - now > 150) return; // הרמקול נפתח מאוחר מדי: עדיף בלי צליל מאשר צליל באיחור
    const t = c.currentTime + 0.002;
    noise(c, t, 0.014, 2800, 0.3, 1.2);
    tone(c, t, 1150, 0.05, { type: 'triangle', vol: 0.13, to: 620 });
  };
  if (c.state === 'running') play();
  else c.resume().then(play).catch(() => {});
}

// "תיק" קצר של גלגלת. בגלילה מהירה הצלילים מגיעים צפופים, ולכן לא יותר מאחד ל-28 אלפיות השנייה.
// אם הרמקול עוד סגור – מוותרים (עדיף בלי צליל מאשר צרור תיקים באיחור)
let lastTick = 0;
export function playTick() {
  const now = Date.now();
  if (now - lastTick < 28) return;
  const c = unlockAudio();
  if (!c || c.state !== 'running') return;
  lastTick = now;
  const t = c.currentTime + 0.002;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(2100, t);
  o.frequency.exponentialRampToValueAtTime(850, t + 0.018);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2, t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.04);
}

// ---- מסך הסיכום: צליל לכל דבר שמופיע, מתואם לאנימציה שלו. הכול ברה מז'ור, כדי שיתחבר לצליל השמירה שלפניו ----
// אם הרמקול נפתח מאוחר מדי (חזרו לאפליקציה בלי לגעת במסך) – מוותרים, במקום צרור צלילים באיחור
function soon(play) {
  const asked = Date.now();
  whenReady((c) => {
    if (Date.now() - asked < 350) play(c, c.currentTime + 0.015);
  });
}

// נקישה / רשרוש קצר: רעש מסונן
function noise(c, at, dur, freq, vol, q = 1, to = null) {
  const n = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, at);
  if (to) f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
}

const SCALE = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98, 1760, 1975.53]; // רה מז'ור פנטטוני, שתי אוקטבות
const pluck = (c, at, f, vol = 0.12, dur = 0.22) => {
  tone(c, at, f, dur, { type: 'triangle', vol });
  tone(c, at, f * 2, dur * 0.55, { type: 'sine', vol: vol * 0.3 });
};

// הכותרת: צליל קטן לכל שתי אותיות שקופצות, ובסוף אקורד עם הקונפטי. לא השלימו – שני צלילים רגועים
export function recapTitle(complete, letters = 12) {
  soon((c, t) => {
    if (!complete) {
      pluck(c, t + 0.3, 739.99, 0.1, 0.4);
      pluck(c, t + 0.55, 587.33, 0.1, 0.6);
      return;
    }
    for (let i = 0; i < letters; i += 2) pluck(c, t + 0.25 + i * 0.055, SCALE[Math.min(6, i / 2)], 0.075, 0.16);
    const end = t + 0.25 + letters * 0.055 + 0.04;
    noise(c, end, 0.18, 1800, 0.12, 0.8, 5200);
    [587.33, 739.99, 880, 1174.66].forEach((f) => tone(c, end, f, 0.75, { type: 'triangle', vol: 0.075 }));
  });
}

// חלק הפאזל: עף למקום, ונקישה כשהוא מתיישב
export function recapPuzzle(land = 0.95) {
  soon((c, t) => {
    noise(c, t + land - 0.42, 0.4, 700, 0.1, 0.9, 2600);
    noise(c, t + land, 0.035, 2300, 0.5, 1.6);
    tone(c, t + land, 220, 0.09, { type: 'sine', vol: 0.2, to: 130 });
    pluck(c, t + land + 0.05, 1174.66, 0.12, 0.4);
    pluck(c, t + land + 0.14, 1479.98, 0.1, 0.5);
  });
}

// התמונה: צמצם של מצלמה
export function recapPhoto() {
  soon((c, t) => {
    noise(c, t, 0.03, 3800, 0.42, 1.1);
    noise(c, t + 0.075, 0.05, 2300, 0.36, 1.1);
    tone(c, t + 0.075, 170, 0.06, { type: 'sine', vol: 0.1, to: 110 });
  });
}

// תחנה: הייתם בה – צליל שעולה מתחנה לתחנה. דילגתם – צליל נמוך ורך
export function recapStop(i, visited) {
  soon((c, t) => {
    if (visited) pluck(c, t, SCALE[Math.min(SCALE.length - 1, 1 + i)], 0.15, 0.32);
    else tone(c, t, 246.94, 0.24, { type: 'triangle', vol: 0.12, to: 207.65 });
  });
}

// המספרים עולים מהר ואז מאטים (1.2 שניות) – גם הצלילים. הזמן: תקתוק של שעון. המטבעות: צלצולים. ההצלחה: גובה הצליל לפי הדירוג
const slowing = (n) => Array.from({ length: n }, (_, i) => 1.05 * (1 - (1 - i / n) ** 0.5));
export function recapTime() {
  soon((c, t) => slowing(9).forEach((x, i) => {
    noise(c, t + x, 0.022, i % 2 ? 1900 : 2600, 0.34, 3);
    tone(c, t + x, i % 2 ? 950 : 1250, 0.03, { type: 'triangle', vol: 0.05 });
  }));
}
export function recapCoins(points) {
  soon((c, t) => {
    if (!points) return pluck(c, t, 440, 0.07, 0.25);
    const coin = (at, v) => {
      tone(c, at, 1975.53, 0.07, { type: 'triangle', vol: v });
      tone(c, at + 0.055, 2637.02, 0.24, { type: 'triangle', vol: v });
    };
    slowing(6).forEach((x) => coin(t + x, 0.055));
    coin(t + 1.08, 0.11);
    return undefined;
  });
}
export function recapScore(rating) {
  soon((c, t) => {
    if (!rating) return pluck(c, t, 587.33, 0.07, 0.25);
    const top = SCALE[[0, 2, 3, 5, 6, 8][Math.round(rating)] ?? 5];
    tone(c, t, 293.66, 0.95, { type: 'triangle', vol: 0.07, to: top });
    pluck(c, t + 0.92, top, 0.14, 0.5);
    return undefined;
  });
}

// הסוף: אקורד קצר וציוץ. הישג חדש – גם נצנוץ
export function recapEnd(complete, achievement) {
  soon((c, t) => {
    (complete ? [587.33, 880, 1174.66, 1479.98] : [587.33, 880]).forEach((f, i) => tone(c, t + i * 0.05, f, 0.7, { type: 'triangle', vol: 0.085 }));
    if (achievement) [1479.98, 1760, 1975.53, 2349.32].forEach((f, i) => tone(c, t + 0.32 + i * 0.07, f, 0.28, { type: 'sine', vol: 0.07 }));
    if (complete) {
      tweet(c, t + 0.62, 2600, 4400, 0.08, 0.09);
      tweet(c, t + 0.75, 2900, 4800, 0.07, 0.08);
    }
  });
}

// זכו בדמות (components/BirdWin.jsx): סיבובים שמאטים, ואז תרועה, נצנוץ וציוץ ברגע שהדמות נעצרת
export function playBirdWin(land = 1.7) {
  soon((c, t) => {
    for (let i = 0; i < 9; i++) {
      const x = land * (1 - (1 - (i + 1) / 10) ** 1.9);
      noise(c, t + x, 0.13, 900 + i * 230, 0.13, 0.9, 2400 + i * 260);
      pluck(c, t + x, SCALE[i], 0.07, 0.16);
    }
    const e = t + land;
    noise(c, e, 0.25, 1800, 0.16, 0.8, 5600);
    [587.33, 739.99, 880].forEach((f, i) => pluck(c, e + i * 0.1, f, 0.14, 0.24));
    [587.33, 880, 1174.66, 1479.98].forEach((f) => tone(c, e + 0.32, f, 1.1, { type: 'triangle', vol: 0.09 }));
    [1760, 1975.53, 2349.32, 2959.96].forEach((f, i) => tone(c, e + 0.45 + i * 0.08, f, 0.3, { type: 'sine', vol: 0.055 }));
    tweet(c, e + 0.95, 2600, 4400, 0.08, 0.1);
    tweet(c, e + 1.08, 2900, 4800, 0.07, 0.09);
  });
}
