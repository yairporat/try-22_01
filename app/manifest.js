// הגדרות האפליקציה (PWA): השם, האייקון והצבעים כשמוסיפים את האתר למסך הבית
export default function manifest() {
  return {
    name: 'THE HIDDEN VALLEY',
    short_name: 'Hidden Valley',
    description: 'הרפתקאות בטבע – מסלולים מפתיעים קרוב אליכם',
    lang: 'he',
    dir: 'rtl',
    start_url: '/new?source=app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FBF8F3',
    theme_color: '#FBF8F3',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
