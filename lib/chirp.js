// ציוץ של ציפור – מסונתז בדפדפן (Web Audio), בלי קובץ קול.
// כמה ציוצים קצרים עולים, ואחריהם סלסול יורד. נשמע רק אחרי לחיצה (כך הדפדפנים דורשים)
let ctx = null;

function tweet(c, at, from, to, dur, vol = 0.18) {
  const o = c.createOscillator();
  const g = c.createGain();
  const lfo = c.createOscillator(); // רטט קטן בגובה הצליל – נשמע יותר כמו ציפור
  const lfoGain = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  lfo.frequency.setValueAtTime(38, at);
  lfoGain.gain.setValueAtTime(140, at);
  lfo.connect(lfoGain).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  lfo.start(at);
  o.stop(at + dur + 0.02);
  lfo.stop(at + dur + 0.02);
}

export function chirp() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + 0.02;
    tweet(ctx, t, 2400, 4300, 0.09);
    tweet(ctx, t + 0.13, 2600, 4600, 0.08);
    tweet(ctx, t + 0.25, 2800, 4800, 0.07, 0.15);
    tweet(ctx, t + 0.42, 4600, 2300, 0.28, 0.14); // סלסול יורד
  } catch {}
}
