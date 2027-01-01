'use client';

// הסרגל התחתון לכל העמודים: מומלצים (⭐) · מפה · [+ הרפתקאה חדשה] · מסע (התיבה) · פרופיל. המועדפים – דרך הפרופיל
// הכפתור העגול באמצע פותח את מסך "הרפתקאה חדשה".

import { useEffect, useState } from 'react';
import { useRouter } from '../lib/slideRouter';
import { useSite } from './Site';
import { activeTrip } from '../lib/history';
import { warmRecommended } from '../lib/recommended';

const ICONS = {
  // "מומלצים" – כוכב
  home: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5z" />,
  map: <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />,
  favorites: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  // תיבת אוצר
  quest: (
    <>
      <path d="M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9z" />
      <path d="M4 10V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2" />
      <path d="M4 13h16" />
      <rect x="10.5" y="11.5" width="3" height="4" rx="1" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </>
  ),
};

const SIDE_A = [
  { id: 'home', href: '/recommended' },
  { id: 'map', href: '/map' },
];
const SIDE_B = [
  { id: 'quest', href: '/quest' },
  { id: 'profile', href: '/profile' },
];

export default function TabBar({ active }) {
  const router = useRouter();
  // טוענים מראש את המסכים של הלשוניות – כדי שהמעבר ביניהם יהיה מיידי
  useEffect(() => {
    ['/new', '/recommended', '/map', '/quest', '/profile', '/adventure', '/adventure/go'].forEach((h) => {
      try {
        router.prefetch(h);
      } catch {}
    });
  }, [router]);
  // מכינים את מסך המומלצים ברקע, אחרי שהמסך הנוכחי נטען
  useEffect(() => {
    if (active === 'home') return undefined;
    const id = setTimeout(warmRecommended, 1500);
    return () => clearTimeout(id);
  }, [active]);
  const { t } = useSite();
  // יש הרפתקה פעילה – הכפתור העגול באמצע הופך לירוק ומחזיר אליה (במקום "הרפתקה חדשה")
  const [trip, setTrip] = useState(false);
  useEffect(() => setTrip(!!activeTrip()), [active]);

  const tab = (x) => {
    const on = x.id === active;
    return (
      <button
        key={x.id}
        data-tab={x.id}
        type="button"
        style={{ ...s.tab, ...(on ? s.on : null) }}
        aria-current={on ? 'page' : undefined}
        onClick={() => !on && router.push(x.href)}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill={on && (x.id === 'favorites' || x.id === 'home') ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {ICONS[x.id]}
        </svg>
        <span>{t(`tabs.${x.id}`)}</span>
      </button>
    );
  };

  return (
    <nav className="l-tabs" style={s.wrap} aria-label="ניווט ראשי">
      <style>{'@keyframes thvTripPulse{0%,100%{box-shadow:0 0 0 0 rgba(34,160,107,.45)}50%{box-shadow:0 0 0 10px rgba(34,160,107,0)}}@media (prefers-reduced-motion: reduce){button{animation:none!important}}'}</style>
      <div style={s.bar}>
        {SIDE_A.map(tab)}
        <div style={s.center}>
          {trip ? (
            <>
              <button type="button" style={{ ...s.fab, ...s.fabTrip, ...(active === 'go' ? s.fabTripOn : null) }} onClick={() => active !== 'go' && router.push('/adventure/go')} aria-label="יש הרפתקה פעילה – חזרה להרפתקה">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 21V4M6 4h11l-2 4 2 4H6" />
                </svg>
              </button>
              <span style={{ ...s.fabLabel, color: '#1F7A4D', fontWeight: 800 }}>הרפתקה פעילה</span>
            </>
          ) : (
            <>
              <button type="button" data-tab="new" style={{ ...s.fab, ...(active === 'new' ? s.fabOn : null) }} onClick={() => router.push('/new')} aria-label={t('tabs.new')}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#3B1C05" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
              <span style={s.fabLabel}>{t('tabs.new')}</span>
            </>
          )}
        </div>
        {SIDE_B.map(tab)}
      </div>
    </nav>
  );
}

const font = '"Rubik", system-ui, sans-serif';
const s = {
  wrap: { viewTransitionName: 'thv-tabbar', position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 1000, display: 'flex', justifyContent: 'center', pointerEvents: 'none' },
  bar: {
    pointerEvents: 'auto', width: '100%', maxWidth: 520, height: 70, paddingBottom: 'env(safe-area-inset-bottom)', boxSizing: 'content-box',
    background: '#fff', borderRadius: '26px 26px 0 0', borderTop: '1.5px solid #E6DED2', boxShadow: '0 -6px 24px rgba(0,80,130,.07)',
    display: 'grid', gridTemplateColumns: '1fr 1fr 1.3fr 1fr 1fr', alignItems: 'center',
  },
  tab: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '6px 0', background: 'none', border: 0,
    fontSize: 12, fontWeight: 700, cursor: 'pointer', color: '#6B6157', fontFamily: font, borderRadius: 14, margin: '0 4px',
  },
  // הלשונית הפעילה: כתום
  on: { color: '#B4561B', fontWeight: 700 },
  center: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, marginTop: -34 },
  fab: {
    width: 62, height: 62, borderRadius: '50%', border: '5px solid #fff', background: '#E8782A',
    boxShadow: '0 4px 12px rgba(232,120,42,.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0,
  },
  fabTrip: { background: '#22A06B', boxShadow: '0 4px 12px rgba(34,160,107,.3)', animation: 'thvTripPulse 2.4s ease-in-out infinite' },
  fabTripOn: { outline: '3px solid #BDEBD3' },
  fabOn: { background: '#D9691C' },
  fabLabel: { fontSize: 12, fontWeight: 800, color: '#B4561B', fontFamily: font, whiteSpace: 'nowrap' },
};
