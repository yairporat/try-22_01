'use client';

// האתר כאפליקציה (PWA):
// 1. רושם את ה-service worker (התקנה + פתיחה מהירה).
// 2. מציע להוסיף למסך הבית – פעם אחת, במסך "הרפתקה חדשה", למי שעוד לא פותח מהאפליקציה.
//    אנדרואיד/כרום: כפתור "התקנה" שפותח את חלון ההתקנה של הדפדפן.
//    אייפון: הסבר קצר – "שיתוף" ← "הוספה למסך הבית" (אין באייפון חלון התקנה).

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const DISMISS = 'thv-install-dismissed';

export default function AppInstall() {
  const path = usePathname();
  const [prompt, setPrompt] = useState(null); // חלון ההתקנה של כרום
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    let dismissed = false;
    try {
      dismissed = Boolean(localStorage.getItem(DISMISS));
    } catch {}
    if (standalone || dismissed) return undefined;
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos) {
      setIos(true);
      const t = setTimeout(() => setShow(true), 2500);
      return () => clearTimeout(t);
    }
    const onPrompt = (e) => {
      e.preventDefault();
      setPrompt(e);
      setShow(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(DISMISS, '1');
    } catch {}
  };

  if (!show || path !== '/new') return null;

  return (
    <div className="l-float" style={st.card} role="dialog" aria-label="הוספת האפליקציה למסך הבית">
      <img src="/icons/icon-192.png" alt="" style={st.icon} />
      <div style={{ flex: 1, display: 'grid', gap: 2 }}>
        <b style={{ fontSize: 15 }}>THE HIDDEN VALLEY על המסך שלך</b>
        {ios ? (
          <span style={st.sub}>
            לוחצים על <ShareIcon /> ״שיתוף״ בתחתית ספארי, ואז ״הוספה למסך הבית״
          </span>
        ) : (
          <span style={st.sub}>נפתחת כמו אפליקציה, במסך מלא</span>
        )}
      </div>
      {!ios && prompt ? (
        <button
          type="button"
          style={st.btn}
          onClick={async () => {
            prompt.prompt();
            await prompt.userChoice.catch(() => {});
            close();
          }}
        >
          התקנה
        </button>
      ) : null}
      <button type="button" style={st.x} onClick={close} aria-label="סגירה">
        ✕
      </button>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2E86DE" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: '-2px' }} aria-hidden="true">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5v10h14V11h-1" />
    </svg>
  );
}

const st = {
  card: { position: 'fixed', left: 12, right: 12, bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))', zIndex: 1500, maxWidth: 460, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: '10px 12px', boxShadow: '0 8px 24px rgba(31,42,51,.16)', fontFamily: '"Rubik", system-ui, sans-serif', color: '#1F2A33', direction: 'rtl' },
  icon: { width: 46, height: 46, borderRadius: 12, flex: '0 0 auto' },
  sub: { fontSize: 13, color: '#6B6157', lineHeight: 1.4 },
  btn: { border: 0, borderRadius: 12, background: '#E8782A', color: '#3B1C05', fontWeight: 700, fontSize: 14, padding: '9px 14px', cursor: 'pointer', fontFamily: 'inherit', flex: '0 0 auto' },
  x: { border: 0, background: 'none', color: '#6B6157', fontSize: 16, cursor: 'pointer', padding: 4, flex: '0 0 auto' },
};
