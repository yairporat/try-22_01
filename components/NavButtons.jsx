'use client';

// שני כפתורי ניווט: 🚗 ניווט לחנייה (ברכב) ו-🥾 ניווט לנקודה (ברגל מהחנייה).
// לחיצה פותחת חלון קטן לבחירת האפליקציה: ברכב – Waze / Google Maps / Apple Maps, ברגל – Google Maps / עמוד ענן.

import { useState } from 'react';
import { driveApps, hasCoords, walkApps } from '../lib/travel';
import { BTN, BTN_SOFT } from '../lib/ui';

const ICONS = { waze: '🚙', gmaps: '🗺️', apple: '🍎', amudanan: '🥾' };

export default function NavButtons({ place, showWalk = true }) {
  const p = place || {};
  const [open, setOpen] = useState(null); // 'drive' | 'walk'
  const spot = typeof p.spotLat === 'number' ? { lat: p.spotLat, lng: p.spotLng } : hasCoords(p) ? { lat: p.lat, lng: p.lng } : null;
  const drive = driveApps(p);
  const walk = walkApps(spot, p.spotLink || '');
  const apps = open === 'drive' ? drive : walk;

  if (!drive.length && !walk.length) return null;
  return (
    <div style={s.wrap}>
      {drive.length ? (
        <button type="button" style={BTN} onClick={() => setOpen('drive')}>
          🚗 ניווט לחנייה
        </button>
      ) : null}
      {showWalk && walk.length ? (
        <button type="button" style={BTN_SOFT} onClick={() => setOpen('walk')}>
          🥾 ניווט לנקודה (ברגל)
        </button>
      ) : null}

      {open && (
        <div role="dialog" aria-modal="true" aria-label={open === 'drive' ? 'ניווט לחנייה' : 'ניווט לנקודה'} dir="rtl" style={s.back} onClick={() => setOpen(null)}>
          <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
            <div style={s.grip} aria-hidden="true" />
            <h3 style={s.title}>{open === 'drive' ? '🚗 ניווט לחנייה' : '🥾 ניווט לנקודה – ברגל'}</h3>
            <p style={s.sub}>{open === 'drive' ? 'באיזו אפליקציה לנווט?' : 'מהחנייה אל המקום עצמו'}</p>
            {apps.map((a) => (
              <a key={a.id} href={a.href} target="_blank" rel="noreferrer" style={{ ...BTN_SOFT, ...s.app }} onClick={() => setOpen(null)}>
                <span aria-hidden="true">{ICONS[a.id]}</span> {a.name}
              </a>
            ))}
            <button type="button" style={s.cancel} onClick={() => setOpen(null)}>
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
  back: { position: 'fixed', inset: 0, background: 'rgba(18,50,74,.45)', zIndex: 4000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', width: '100%', maxWidth: 520, borderRadius: '28px 28px 0 0', padding: '12px 18px calc(22px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 12, fontFamily: '"Rubik", system-ui, sans-serif', color: '#12324A' },
  grip: { width: 44, height: 5, borderRadius: 3, background: '#D5DFEB', justifySelf: 'center' },
  title: { margin: 0, fontSize: 20, fontWeight: 800, textAlign: 'center' },
  sub: { margin: '-6px 0 4px', fontSize: 14, color: '#55687A', textAlign: 'center' },
  app: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, textDecoration: 'none' },
  cancel: { background: 'none', border: 0, padding: 10, fontSize: 16, fontWeight: 700, color: '#55687A', cursor: 'pointer', fontFamily: 'inherit' },
};
