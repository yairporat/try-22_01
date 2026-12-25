// מעבר בהחלקה בין מסכים (View Transitions של הדפדפן): המסך הישן יוצא לצד אחד והחדש נכנס מהצד השני.
// האפליקציה בעברית, לכן "קדימה" = המסך החדש נכנס משמאל, ו"חזרה" = מימין.
// בדפדפן ישן שלא תומך, או כשביקשו פחות תנועה – המעבר רגיל, בלי החלקה.
import { flushSync } from 'react-dom';

// הסדר בסרגל התחתון – כדי לדעת לאיזה צד להחליק בין לשוניות
const TABS = ['/recommended', '/map', '/new', '/quest', '/profile'];
const MAX_WAIT = 900; // אם המסך הבא עוד לא נטען – לא מקפיאים את המסך, עוברים בלי החלקה

let release = null; // משחרר את המעבר כשהמסך החדש מוכן

function canSlide() {
  if (typeof document === 'undefined' || !document.startViewTransition) return false;
  if (document.visibilityState !== 'visible') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  // מסך הפתיחה עוד מוצג
  const splash = document.getElementById('thv-splash');
  return !splash || splash.classList.contains('gone');
}

function run(dir, callback) {
  const root = document.documentElement;
  root.dataset.slide = dir;
  const t = document.startViewTransition(callback);
  // מעבר שבוטל (למשל לחצו שוב מהר) – זה תקין, לא שגיאה
  t.ready.catch(() => {});
  t.updateCallbackDone.catch(() => {});
  t.finished.catch(() => {});
  return t;
}

// נקרא כשהמסך החדש כבר מצויר (components/SlideStage.jsx)
export function slideReady() {
  release?.();
}

// מעבר לכתובת אחרת. go = מה שמבצע את הניווט עצמו
export function slideNav(href, go, dir) {
  const to = String(href).split(/[?#]/)[0];
  const from = window.location.pathname;
  if (to === from || !canSlide()) return go();
  if (!dir) {
    const a = TABS.indexOf(from);
    const b = TABS.indexOf(to);
    dir = a >= 0 && b >= 0 && b < a ? 'back' : 'fwd';
  }
  release?.();
  let t = null;
  t = run(
    dir,
    () =>
      new Promise((resolve) => {
        let timer = null;
        const done = () => {
          clearTimeout(timer);
          if (release === done) release = null;
          resolve();
        };
        release = done;
        timer = setTimeout(() => {
          t?.skipTransition();
          done();
        }, MAX_WAIT);
        go();
      }),
  );
  return undefined;
}

// החלפת מסך בתוך אותו עמוד (למשל מצב הרפתקה → דירוג → סיכום). change = עדכון ה-state
export function slideState(dir, change) {
  if (!canSlide()) {
    change();
    window.scrollTo(0, 0);
    return undefined;
  }
  release?.();
  run(dir, () => {
    flushSync(change);
    window.scrollTo(0, 0); // רק אחרי שהמסך הישן "צולם" – כדי שהוא לא יקפוץ למעלה לפני ההחלקה
  });
  return undefined;
}
