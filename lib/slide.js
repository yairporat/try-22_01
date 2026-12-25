// מעבר בהחלקה בין מסכים (View Transitions של הדפדפן): המסך הישן יוצא לצד אחד והחדש נכנס מהצד השני.
// האפליקציה בעברית, לכן "קדימה" = המסך החדש נכנס משמאל, ו"חזרה" = מימין.
// בדפדפן ישן – החלקה פשוטה יותר (cover). כשביקשו פחות תנועה – מעבר רגיל; החלקה באצבע תמיד זזה עם האצבע (lib/swipeTabs.js).
import { flushSync } from 'react-dom';

// הסדר בסרגל התחתון – כדי לדעת לאיזה צד להחליק בין לשוניות
const TABS = ['/recommended', '/map', '/new', '/quest', '/profile'];
const MAX_WAIT = 2500; // אם המסך הבא עוד לא נטען – לא מקפיאים את המסך, עוברים בלי החלקה

let release = null; // משחרר את המעבר כשהמסך החדש מוכן

// לא מחליקים: המסך מוסתר, המשתמש ביקש פחות תנועה, או שמסך הפתיחה עוד מוצג
function calmOrBusy() {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  const splash = document.getElementById('thv-splash');
  return !!splash && !splash.classList.contains('gone');
}
const canSlide = () => !calmOrBusy() && !!document.startViewTransition;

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

// דפדפן בלי View Transitions: דף חלק נכנס מהצד ומכסה את המסך הישן, ונעלם כשהחדש מוכן
function cover(dir, go) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:999;background:#FBF8F3;box-shadow:0 0 28px rgba(60,40,20,.2)';
  document.body.append(el);
  const from = dir === 'back' ? '100%' : '-100%';
  el.animate([{ transform: `translateX(${from})` }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.3,.7,.2,1)' });
  setTimeout(() => {
    whenReady(() => {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
      setTimeout(() => el.remove(), 150);
    });
    go();
  }, 220);
}

// מריץ את done כשהמסך החדש מוכן (או אחרי MAX_WAIT, כדי לא להיתקע)
function whenReady(done, onTimeout) {
  const fire = () => {
    clearTimeout(timer);
    if (release === fire) release = null;
    done();
  };
  const timer = setTimeout(() => {
    onTimeout?.();
    fire();
  }, MAX_WAIT);
  release = fire;
}

// מעבר לכתובת אחרת. go = מה שמבצע את הניווט עצמו.
// swipe: הגענו מהחלקה באצבע – { dx: איפה הדף עכשיו, onReady: ניקוי, finish: סיום התנועה בלי View Transitions }
export function slideNav(href, go, dir, swipe = null) {
  const to = String(href).split(/[?#]/)[0];
  const from = window.location.pathname;
  if (to === from) {
    swipe?.onReady();
    return go();
  }
  if (!dir) {
    const a = TABS.indexOf(from);
    const b = TABS.indexOf(to);
    dir = a >= 0 && b >= 0 && b < a ? 'back' : 'fwd';
  }
  if (!canSlide()) {
    release?.();
    if (swipe)
      return swipe.finish(() => {
        whenReady(swipe.onReady);
        go();
      });
    return calmOrBusy() ? go() : cover(dir, go);
  }
  release?.();
  let t = null;
  document.documentElement.style.setProperty('--slide-x', `${swipe?.dx || 0}px`);
  t = run(
    dir,
    () =>
      new Promise((resolve) => {
        whenReady(
          () => {
            swipe?.onReady();
            resolve();
          },
          () => t?.skipTransition(),
        );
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
  document.documentElement.style.setProperty('--slide-x', '0px');
  run(dir, () => {
    flushSync(change);
    window.scrollTo(0, 0); // רק אחרי שהמסך הישן "צולם" – כדי שהוא לא יקפוץ למעלה לפני ההחלקה
  });
  return undefined;
}
