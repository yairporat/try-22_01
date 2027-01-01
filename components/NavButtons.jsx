'use client';

// שני כפתורי ניווט (row – זה לצד זה, לתחתית המסך): 🚗 ניווט לחנייה (ברכב) ו-🥾 ניווט לנקודה (ברגל מהחנייה).
// לחיצה פותחת חלון קטן לבחירת האפליקציה: ברכב – Waze / Google Maps / Apple Maps, ברגל – Google Maps / עמוד ענן.

import Icon from './Icon';
import { useState } from 'react';
import { driveApps, hasCoords, openNavApp, walkApps } from '../lib/travel';
import { BTN, BTN_SOFT } from '../lib/ui';

const ICONS = { waze: 'car', gmaps: 'pin', apple: 'pin', amudanan: 'boot' };

export default function NavButtons({ place, showWalk = true, row = false }) {
  const p = place || {};
  const [open, setOpen] = useState(null); // 'drive' | 'walk'
  const spot = typeof p.spotLat === 'number' ? { lat: p.spotLat, lng: p.spotLng } : hasCoords(p) ? { lat: p.lat, lng: p.lng } : null;
  const drive = driveApps(p);
  const walk = walkApps(spot, p.spotLink || '');
  const apps = open === 'drive' ? drive : walk;

  if (!drive.length && !walk.length) return null;
  return (
    <div style={row ? s.row : s.wrap}>
      {drive.length ? (
        <button type="button" style={row ? { ...BTN, ...s.half } : BTN} onClick={() => setOpen('drive')}>
          {p.atCar ? (row ? 'ניווט למקום' : 'ניווט למקום (ברכב)') : row ? 'לחנייה' : 'ניווט לחנייה'}
        </button>
      ) : null}
      {/* מקום ליד הרכב (המנהל סימן) – בלי ניווט ברגל */}
      {showWalk && !p.atCar && walk.length ? (
        <button type="button" style={row ? { ...BTN_SOFT, ...s.half } : BTN_SOFT} onClick={() => setOpen('walk')}>
          {row ? 'לנקודה ברגל' : 'ניווט לנקודה (ברגל)'}
        </button>
      ) : null}

      {open && (
        <div role="dialog" aria-modal="true" aria-label={open === 'drive' ? 'ניווט לחנייה' : 'ניווט לנקודה'} dir="rtl" style={s.back} onClick={() => setOpen(null)}>
          <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
            <div style={s.grip} aria-hidden="true" />
            <h3 style={s.title}>{open === 'drive' ? 'ניווט לחנייה' : 'ניווט לנקודה – ברגל'}</h3>
            <p style={s.sub}>{open === 'drive' ? 'באיזו אפליקציה לנווט?' : 'מהחנייה אל המקום עצמו'}</p>
            {apps.map((a) => (
              <button
                key={a.id}
                type="button"
                style={{ ...BTN_SOFT, ...s.app }}
                onClick={() => {
                  setOpen(null);
                  openNavApp(a); // פותח ישר את האפליקציה (לא אתר)
                }}
              >
                <Icon name={ICONS[a.id] || 'pin'} size={18} style={{ verticalAlign: '-3px' }} /> {a.name}
              </button>
            ))}
            <button type="button" data-close="" style={s.cancel} onClick={() => setOpen(null)}>
              ביטול
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const s = {
  wrap: { display: 'grid', gap: 12 },
  // בשורה אחת (בתחתית המסך): שני כפתורים זה לצד זה
  row: { display: 'flex', gap: 10 },
  half: { flex: 1, minWidth: 0, minHeight: 50, padding: '12px 8px', fontSize: 17 },
  back: { position: 'fixed', inset: 0, background: 'rgba(18,50,74,.45)', zIndex: 4000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', width: '100%', maxWidth: 520, borderRadius: '28px 28px 0 0', padding: '12px 18px calc(22px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 12, fontFamily: '"Rubik", system-ui, sans-serif', color: '#1F2A33' },
  grip: { width: 44, height: 5, borderRadius: 3, background: '#E6DED2', justifySelf: 'center' },
  title: { margin: 0, fontSize: 20, fontWeight: 800, textAlign: 'center' },
  sub: { margin: '-6px 0 4px', fontSize: 15, color: '#6B6157', textAlign: 'center' },
  app: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none' },
  cancel: { background: 'none', border: 0, padding: 10, fontSize: 17, fontWeight: 700, color: '#6B6157', cursor: 'pointer', fontFamily: 'inherit' },
};
