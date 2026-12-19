import { SiteProvider } from '../components/Site';
import EdgeSwipeGuard from '../components/EdgeSwipeGuard';
import SyncAgent from '../components/SyncAgent';
import InviteAlerts from '../components/InviteAlerts';
import AppInstall from '../components/AppInstall';

export const metadata = {
  title: 'THE HIDDEN VALLEY',
  description: 'הרפתקאות בטבע',
  applicationName: 'Hidden Valley',
  // כשמוסיפים למסך הבית באייפון – נפתח במסך מלא, עם השם והאייקון של הפניקס
  appleWebApp: { capable: true, title: 'Hidden Valley', statusBarStyle: 'default' },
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
        <EdgeSwipeGuard />
        <SyncAgent />
        <InviteAlerts />
        <AppInstall />
        <SiteProvider>{children}</SiteProvider>
      </body>
    </html>
  );
}
