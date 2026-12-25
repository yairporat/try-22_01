// ההרפתקה בנגן של מסך הנעילה: תמונה, התחנה הבאה, וכפתור עצירה / המשך.
// הטלפון מציג את הנגן רק כשמתנגן קול, לכן מתנגן קובץ שקט בלולאה. לכן גם מוזיקה מאפליקציה אחרת נעצרת –
// ובגלל זה הנגן עולה רק בלחיצה, ואם מוזיקה אחרת לוקחת את הנגן, לא חוטפים אותו בחזרה.
import { activeTrip } from './history';

const BIRD = '/icons/icon-512.png';
let el = null;
let state = 'off'; // off | on
let ours = false; // העצירה הבאה של הקול היא שלנו (ולא של אפליקציה אחרת)
let timer = null;
let shown = '';
const listeners = new Set();

export const playerSupported = () => typeof window !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined';
export const playerState = () => state;
export function onPlayer(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function setState(s) {
  state = s;
  listeners.forEach((f) => f(s));
}

// 10 שניות של כמעט־שקט (WAV), נוצר בטלפון כדי שיעבוד גם בלי קליטה
function silence() {
  const n = 80000;
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i += 400) v.setInt16(44 + i * 2, 1, true); // לא אפס מוחלט, ולא נשמע
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
}

export function playerText(trip) {
  const stops = trip.adventure.stops;
  const been = stops.filter((s) => trip.verified?.[s.id]).length;
  const next = stops.find((s) => !trip.verified?.[s.id] && !trip.skipped?.[s.id]);
  return {
    title: next ? `התחנה הבאה: ${next.name}` : 'עברתם בכל התחנות!',
    artist: `${trip.pausedAt ? 'בעצירה · ' : ''}${been} מתוך ${stops.length} תחנות · ${trip.adventure.title}`,
    album: 'THE HIDDEN VALLEY',
    image: next?.image || BIRD,
  };
}

function render(trip) {
  const t = playerText(trip);
  const key = JSON.stringify(t);
  if (key === shown) return;
  shown = key;
  const set = (src) => {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: [{ src: new URL(src, window.location.origin).href, sizes: '512x512' }] });
  };
  set(BIRD); // מיד הציפור, והתמונה של המקום כשהיא נטענה
  if (t.image === BIRD) return;
  const img = new Image();
  img.onload = () => shown === key && set(t.image);
  img.src = t.image;
}

const quiet = () => {
  if (!el || el.paused) return;
  ours = true;
  el.pause();
};

// מתאים את הנגן למצב ההרפתקה. נקרא אחרי כל שינוי, וגם כל כמה שניות
export function syncPlayer() {
  if (state !== 'on') return;
  const trip = activeTrip();
  if (!trip) return stopPlayer();
  render(trip);
  navigator.mediaSession.playbackState = trip.pausedAt ? 'paused' : 'playing';
  if (trip.pausedAt) quiet();
  else if (el.paused) el.play().catch(() => stopPlayer());
}

// עצירה / המשך מתוך מסך הנעילה
function setPaused(paused) {
  const t = activeTrip();
  if (!t) return stopPlayer();
  if (paused && !t.pausedAt) t.pausedAt = Date.now();
  else if (!paused && t.pausedAt) {
    t.pausedTotal = (t.pausedTotal || 0) + (Date.now() - t.pausedAt);
    t.pausedAt = null;
  }
  localStorage.setItem('thv-trip', JSON.stringify(t));
  window.dispatchEvent(new Event('thv-trip-changed')); // מסך ההרפתקה טוען מחדש
  syncPlayer();
}

const actions = { play: () => setPaused(false), pause: () => setPaused(true) };
function handlers(on) {
  for (const a of ['play', 'pause', 'stop', 'nexttrack', 'previoustrack', 'seekbackward', 'seekforward', 'seekto']) {
    try {
      navigator.mediaSession.setActionHandler(a, (on && actions[a]) || null);
    } catch {}
  }
}
const session = (type) => {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type;
  } catch {}
};

// חייב להיקרא מתוך לחיצה
export async function startPlayer() {
  if (!playerSupported() || !activeTrip()) return false;
  if (!el) {
    el = document.createElement('audio');
    el.loop = true;
    el.setAttribute('playsinline', '');
    el.src = silence();
    el.addEventListener('pause', () => {
      if (ours) ours = false;
      else if (state === 'on') stopPlayer(); // שיחה או מוזיקה אחרת לקחו את הנגן: ההרפתקה ממשיכה, בלי הנגן
    });
  }
  session('playback');
  try {
    await el.play();
  } catch {
    session('auto');
    return false;
  }
  shown = '';
  handlers(true);
  setState('on');
  clearInterval(timer);
  timer = setInterval(syncPlayer, 4000);
  syncPlayer();
  return true;
}

export function stopPlayer() {
  if (state === 'off') return;
  clearInterval(timer);
  setState('off');
  quiet();
  handlers(false);
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.playbackState = 'none';
  session('auto');
}
