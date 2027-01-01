import { SiteProvider } from '../components/Site';
import EdgeSwipeGuard from '../components/EdgeSwipeGuard';
import SyncAgent from '../components/SyncAgent';
import InviteAlerts from '../components/InviteAlerts';
import AppInstall from '../components/AppInstall';
import SplashHide from '../components/SplashHide';
import LockNotice from '../components/LockNotice';
import PersonalInbox from '../components/PersonalInbox';
import Lying from '../components/Lying';
import KeyboardRoom from '../components/KeyboardRoom';
import DialogKeeper from '../components/DialogKeeper';
import ClickSound from '../components/ClickSound';
import SlideStage from '../components/SlideStage';

// תמונות פתיחה לאייפון (כשנכנסים מהאייקון במסך הבית): הציפור ומתחתיה THV קטן
const SPLASH = [
  [1320, 2868, 440, 956, 3],
  [1290, 2796, 430, 932, 3],
  [1206, 2622, 402, 874, 3],
  [1179, 2556, 393, 852, 3],
  [1284, 2778, 428, 926, 3],
  [1170, 2532, 390, 844, 3],
  [1125, 2436, 375, 812, 3],
  [1242, 2688, 414, 896, 3],
  [828, 1792, 414, 896, 2],
  [750, 1334, 375, 667, 2],
].map(([w, h, cw, ch, r]) => ({
  url: `/splash/splash2-${w}x${h}.png`,
  media: `(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
}));

export const metadata = {
  title: 'THE HIDDEN VALLEY',
  description: 'הרפתקאות בטבע',
  applicationName: 'Hidden Valley',
  // איך הקישור נראה כששולחים אותו בווצאפ / פייסבוק / הודעות: תמונה, כותרת ומשפט.
  // מחליפים תמונה? נותנים לקובץ שם חדש – ווצאפ זוכר את התמונה הישנה לפי הכתובת
  metadataBase: new URL(process.env.SITE_URL || 'https://try-22-01-rho.vercel.app'),
  openGraph: {
    type: 'website',
    siteName: 'THE HIDDEN VALLEY',
    title: 'THE HIDDEN VALLEY – ההרפתקה הבאה מחכה לך',
    description: 'מעיינות, תצפיות ומסלולים בכל הארץ. בוחרים כמה זמן יש, ומקבלים הרפתקה שמתאימה לכם.',
    locale: 'he_IL',
    images: [{ url: '/share/link-preview.jpg', width: 1200, height: 630, type: 'image/jpeg', alt: 'הפניקס של THE HIDDEN VALLEY עף מעל מעיין' }],
  },
  twitter: { card: 'summary_large_image' },
  // כשמוסיפים למסך הבית באייפון – נפתח במסך מלא, עם השם והאייקון של הפניקס
  appleWebApp: { capable: true, title: 'Hidden Valley', statusBarStyle: 'default', startupImage: SPLASH },
  icons: {
    icon: [{ url: '/icons/favicon-48.png', sizes: '48x48', type: 'image/png' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FBF8F3',
};

// התאמה למחשב (מסך רחב) – מוסיף על העיצוב של הטלפון, בלי לשנות אותו.
// בטלפון: .thv-side / .thv-main "שקופים" (display: contents) והסדר נשמר עם order.
const responsiveCss = `
/* בלי סימון טקסט / תמונות בלחיצה ארוכה – כמו באפליקציה (בשדות כתיבה עדיין אפשר) */
html, body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
input, textarea, [contenteditable="true"], .thv-selectable { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }
/* מי שמשתמש במקלדת רואה תמיד על מה הוא נמצא */
:where(a, button, input, select, textarea, summary, [role="button"], [role="radio"], [role="checkbox"]):focus-visible { outline: 3px solid #1F2A33; outline-offset: 2px; }
/* כפתור קטן לעין, אבל עם שטח לחיצה של אצבע (כ-44 פיקסלים) */
.thv-hit { position: relative; }
.thv-hit::after { content: ''; position: absolute; top: 50%; left: 50%; width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%); }
img, svg { -webkit-user-drag: none; user-drag: none; }
#thv-splash { position: fixed; inset: 0; z-index: 9999; background: #FBF8F3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding-bottom: 16vh; transition: opacity .45s ease; }
#thv-splash img { width: 50vw; max-width: 260px; height: auto; }
#thv-splash span { font: 700 15px/1 Rubik, system-ui, sans-serif; letter-spacing: .34em; color: #6B6157; margin-inline-start: .34em; }
#thv-splash.gone { opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .45s ease, visibility 0s .45s; }
.thv-side, .thv-main { display: contents; }
.thv-side > .o1 { order: 1; } .thv-main > .o2 { order: 2; } .thv-side > .o3 { order: 3; } .thv-main > * { order: 6; } .thv-main > .o2 { order: 2; } .thv-main > .o4 { order: 4; } .thv-side > .o5 { order: 5; }
@media (min-width: 900px) {
  body { background: #EEF4FB; }
  .thv-page { max-width: 760px !important; padding-left: 28px !important; padding-right: 28px !important; }
  .thv-page.thv-wide { max-width: 980px !important; }
  .thv-wide .thv-map-box { height: 460px !important; }
  .thv-adv { max-width: 1180px !important; display: grid !important; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); column-gap: 32px; row-gap: 16px; align-items: start; padding: 24px 32px 140px !important; }
  .thv-adv > .thv-top { grid-column: 1 / -1; }
  .thv-side { display: flex; flex-direction: column; gap: 14px; position: sticky; top: 16px; }
  .thv-main { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .thv-mapwrap .thv-map-box { height: 440px !important; }
}
`;

export default function RootLayout({ children }) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700;800&display=swap" />
        <style dangerouslySetInnerHTML={{ __html: responsiveCss }} />
      </head>
      <body style={{ margin: 0 }}>
        {/* מסך פתיחה: מופיע מיד, ונעלם כשהאפליקציה מוכנה */}
        <div id="thv-splash" aria-hidden="true">
          <img src="/bird/splash-2.webp" alt="" />
          <span dir="ltr">THV</span>
        </div>
        <SplashHide />
        <SlideStage />
        <EdgeSwipeGuard />
        <SyncAgent />
        <InviteAlerts />
        <PersonalInbox />
        <LockNotice />
        <AppInstall />
        <Lying />
        <KeyboardRoom />
        <ClickSound />
        <DialogKeeper />
        <SiteProvider>{children}</SiteProvider>
      </body>
    </html>
  );
}
