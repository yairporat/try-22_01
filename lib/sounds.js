// צלילים קצרים של האפליקציה – מסונתזים בדפדפן (Web Audio), בלי קבצים.
// באייפון צליל יכול להתחיל רק מתוך לחיצה: לכן unlockAudio() נקרא ברגע הלחיצה, והצליל עצמו מתנגן אחר כך.
let ctx = null;

export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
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
  const c = unlockAudio();
  if (!c) return;
  const t = c.currentTime + 0.02;
  tweet(c, t, 2400, 4300, 0.09);
  tweet(c, t + 0.13, 2600, 4600, 0.08);
  tweet(c, t + 0.25, 2800, 4800, 0.07, 0.13);
  tweet(c, t + 0.42, 4600, 2300, 0.28, 0.12);
}

// יוצאים להרפתקה: "ווש" עולה וציוץ
export function playStart() {
  const c = unlockAudio();
  if (!c) return;
  const t = c.currentTime + 0.02;
  tone(c, t, 330, 0.35, { type: 'triangle', vol: 0.14, to: 880 });
  tone(c, t + 0.18, 660, 0.25, { type: 'sine', vol: 0.1, to: 1320 });
  tweet(c, t + 0.42, 2600, 4400, 0.09);
  tweet(c, t + 0.55, 2900, 4800, 0.08, 0.13);
}

// סיום ההרפתקה: תרועה קצרה
export function playFinish() {
  const c = unlockAudio();
  if (!c) return;
  const t = c.currentTime + 0.02;
  [523.25, 659.25, 783.99].forEach((f, i) => tone(c, t + i * 0.12, f, 0.22, { type: 'triangle', vol: 0.15 }));
  tone(c, t + 0.38, 1046.5, 0.6, { type: 'triangle', vol: 0.17 });
  tone(c, t + 0.38, 783.99, 0.6, { type: 'sine', vol: 0.08 });
}
