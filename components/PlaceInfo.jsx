'use client';

// כל הפרטים על מקום, באותו סדר בכל מקום באפליקציה:
// על המקום · איך מגיעים · ציוד נדרש · עונה / זמן מומלץ · שעות פתיחה · חשוב לדעת · הערות נוספות
// ולמטה ניווט: לחנייה ברכב (תמיד), ולנקודה ברגל – רק כש-showSpot. nav={false} – בלי הניווט (מוצג במקום אחר).

import NavButtons from './NavButtons';

export default function PlaceInfo({ place, showSpot = false, gear = null, showDescription = true, nav = true }) {
  const p = place || {};
  const sections = [
    showDescription && p.description && ['ℹ️', 'על המקום', p.description],
    (p.directions || p.parking) && ['🚗', 'איך מגיעים', [p.directions, p.parking && `חניה: ${p.parking}`].filter(Boolean).join('\n')],
    (p.equipment || gear) && ['🎒', 'ציוד נדרש', p.equipment || gear],
    p.season && ['🗓️', 'עונה / זמן מומלץ', p.season],
    p.hours && ['🕒', 'שעות פתיחה', p.hours],
    p.tips && ['⚠️', 'חשוב לדעת', p.tips],
    p.notes && ['📝', 'הערות נוספות', p.notes],
  ].filter(Boolean);

  return (
    <div style={s.wrap}>
      {sections.map(([icon, label, text]) => (
        <section key={label} style={s.sec}>
          <h3 style={s.h3}>
            <span aria-hidden="true">{icon}</span> {label}
          </h3>
          <p style={s.text}>{text}</p>
        </section>
      ))}

      {nav ? <NavButtons place={p} showWalk={showSpot} /> : null}
    </div>
  );
}

const s = {
  wrap: { display: 'grid', gap: 10 },
  sec: { background: '#fff', borderRadius: 16, padding: '10px 12px', border: '1px solid #E3EAF3' },
  h3: { margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#14213D' },
  text: { margin: 0, fontSize: 14, lineHeight: 1.6, color: '#3A4658', whiteSpace: 'pre-line' },
};
