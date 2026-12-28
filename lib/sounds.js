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
function whenReady(play) {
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
