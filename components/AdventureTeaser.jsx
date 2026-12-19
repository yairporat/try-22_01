'use client';

// מסך "הצצה" להרפתקה, לפני שמקבלים אותה: מפה עם עיגול וסימן שאלה על האזור של כל תחנה (בלי שמות ובלי מסלול),
// ומתחת הפרטים הכלליים: כמה תחנות, כמה זמן, נסיעה לתחנה הראשונה, מרחק, ושעת סיום משוערת.
// כפתור "לקבל את ההרפתקה" פותח את ההרפתקה המלאה (כרגע בחינם – בהמשך אפשר במטבעות).

import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { formatMinutes, hasCoords } from '../lib/travel';
import Icon from './Icon';

// עיגול לכל תחנה (בערך – המרכז מוזז כמה ק"מ, קבוע לכל תחנה), כדי שלא יהיה אפשר לדעת את המקום המדויק
function areasOf(stops) {
  return stops.filter(hasCoords).map((p, i) => {
    const seed = Math.abs(Math.round(p.lat * 10000) * 7 + Math.round(p.lng * 10000) * 13 + i * 97);
    const ang = (seed % 360) * (Math.PI / 180);
    const shiftKm = 0.6 + (seed % 9) / 10; // 0.6–1.4 ק"מ
    return {
      center: { lat: p.lat + (Math.sin(ang) * shiftKm) / 111, lng: p.lng + (Math.cos(ang) * shiftKm) / (111 * Math.cos((p.lat * Math.PI) / 180)) },
      radiusKm: 2.2,
    };
  });
}

export function TeaserMap({ stops, origin, height = 280 }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const areas = areasOf(stops);
    if (!areas.length || !box.current) {
      setFailed(true);
      return undefined;
    }
    let map = null;
    let alive = true;
    import('leaflet')
      .then((mod) => {
        if (!alive || !box.current) return;
        const L = mod.default || mod;
        map = L.map(box.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
        const pts = [];
        // עיגול וסימן שאלה על האזור של כל תחנה – בלי מסלול
        areas.forEach((a) => {
          const r = a.radiusKm * 1000;
          L.circle([a.center.lat, a.center.lng], { radius: r, color: '#E8782A', weight: 2, fillColor: '#E8782A', fillOpacity: 0.2, dashArray: '8 6' }).addTo(map);
          L.marker([a.center.lat, a.center.lng], {
            icon: L.divIcon({ className: '', html: '<div style="width:40px;height:40px;border-radius:50%;background:#E8782A;color:#fff;font:800 22px Rubik,sans-serif;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff">?</div>', iconSize: [40, 40], iconAnchor: [20, 20] }),
            interactive: false,
          }).addTo(map);
          const dLat = a.radiusKm / 111;
          const dLng = a.radiusKm / (111 * Math.cos((a.center.lat * Math.PI) / 180));
          pts.push([a.center.lat - dLat, a.center.lng - dLng], [a.center.lat + dLat, a.center.lng + dLng]);
        });
        if (hasCoords(origin)) {
          L.circleMarker([origin.lat, origin.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#1F2A33', fillOpacity: 1 }).bindTooltip('יציאה').addTo(map);
          pts.push([origin.lat, origin.lng]);
        }
        map.fitBounds(pts, { padding: [24, 24] });
        // אם המפה נוצרה לפני שהמסך סיים להיבנות – מסדרים את הגודל
        setTimeout(() => {
          if (!alive || !map) return;
          map.invalidateSize();
          map.fitBounds(pts, { padding: [24, 24] });
        }, 300);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      map?.remove();
    };
  }, [stops.map((s) => s.id).join(','), origin?.lat, origin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (failed)
    return (
      <div style={{ height: Math.min(200, height), borderRadius: 22, background: '#F3EDE4', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
        <Icon name="question" size={56} />
      </div>
    );
  return <div ref={box} style={{ width: '100%', height, borderRadius: 22, overflow: 'hidden', background: '#EFE9DF', position: 'relative', zIndex: 0 }} aria-label="מפה: האזורים של התחנות (המקומות המדויקים מוסתרים)" role="img" />;
}

const time = (d) => d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

export default function AdventureTeaser({ adventure, onUnlock, onBack, onOther }) {
  const plan = adventure.plan || {};
  const total = plan.origin ? plan.totalMinutes : adventure.totalMinutes;
  const start = plan.departAt ? new Date(plan.departAt) : new Date();
  const firstAt = plan.toStart ? new Date(start.getTime() + plan.toStart.minutes * 60000) : null;
  const endAt = total ? new Date(start.getTime() + total * 60000) : null;
  const types = [...new Set(adventure.stops.map((s) => s.type).filter(Boolean))];
  const facts = [
    ['route', 'תחנות', `${adventure.stops.length}`],
    ['clock', 'משך ההרפתקה', total ? `כ-${formatMinutes(total)}` : '—'],
    ['pin', 'אזור', adventure.region || '—'],
    ['boot', 'סגנון', adventure.style || adventure.level || '—'],
  ];
  return (
    <main dir="rtl" className="thv-page" style={s.page}>
      <button type="button" style={s.back} onClick={onBack}>חזרה</button>
      <header style={{ display: 'grid', gap: 4 }}>
        <span style={s.kicker}>ההרפתקה שלכם מחכה</span>
        <h1 style={s.title}>{adventure.curatedId ? adventure.title : `הרפתקה מסתורית ב${adventure.region}`}</h1>
        <p style={s.sub}>התחנות נחשפות אחרי שמקבלים את ההרפתקה. בינתיים – כל מה שצריך לדעת:</p>
      </header>

      <TeaserMap stops={adventure.stops} origin={plan.origin} />

      {adventure.scores?.average ? (
        <section style={s.rating} aria-label={`דירוג ההרפתקה: ${adventure.scores.average} מתוך 5`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={s.ratingIcon}><Icon name="star" size={24} /></span>
            <div>
              <small style={s.muted}>דירוג ההרפתקה</small>
              <div style={{ fontSize: 24, fontWeight: 800 }}>
                {adventure.scores.average} <small style={s.muted}>/ 5</small>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <div style={s.grid}>
        {facts.map(([icon, label, value]) => (
          <div key={label} style={s.fact}>
            <span style={s.factIcon}><Icon name={icon} size={22} /></span>
            <small style={s.muted}>{label}</small>
            <b>{value}</b>
          </div>
        ))}
      </div>

      <section style={s.box} aria-label="לוח זמנים">
        <h2 style={s.h2}>לוח זמנים (בערך)</h2>
        <Row label="יציאה" value={time(start)} />
        {plan.toStart ? <Row label="נסיעה לתחנה הראשונה" value={`${formatMinutes(plan.toStart.minutes)} · ${Math.round(plan.toStart.km)} ק"מ`} /> : null}
        {firstAt ? <Row label="הגעה לתחנה הראשונה" value={time(firstAt)} /> : null}
        {endAt ? <Row label={plan.back ? (plan.end ? `הגעה ל${plan.end.label} (משוער)` : 'חזרה הביתה (משוער)') : 'סיום משוער'} value={time(endAt)} strong /> : null}
        {types.length ? <Row label="מה מחכה לכם" value={types.join(' · ')} /> : null}
      </section>

      <div style={s.footer}>
        <button type="button" style={s.buy} onClick={onUnlock}>
          לקבל את ההרפתקה
        </button>
        <button type="button" style={s.other} onClick={onOther}>
          הרפתקה אחרת
        </button>
      </div>
    </main>
  );
}

function Row({ label, value, strong = false }) {
  return (
    <div style={s.row}>
      <span style={s.muted}>{label}</span>
      <span style={strong ? { fontWeight: 800 } : null}>{value}</span>
    </div>
  );
}

const INK = '#1F2A33';
const LINE = '1.5px solid #E6DED2';
const s = {
  rating: { background: '#fff', border: LINE, borderRadius: 16, padding: '12px 16px', display: 'grid', gap: 8 },
  ratingIcon: { width: 42, height: 42, borderRadius: 12, background: '#FFF4EA', color: '#D9691C', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  page: { minHeight: '100dvh', maxWidth: 480, margin: '0 auto', padding: 'calc(16px + env(safe-area-inset-top, 0px)) 18px 150px', boxSizing: 'border-box', display: 'grid', gap: 14, alignContent: 'start', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", system-ui, sans-serif' },
  back: { justifySelf: 'start', border: LINE, background: '#fff', borderRadius: 999, padding: '7px 14px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', color: INK },
  kicker: { color: '#B4561B', fontWeight: 700, fontSize: 13 },
  title: { margin: 0, fontSize: 26, fontWeight: 800 },
  sub: { margin: 0, color: '#6B6157', lineHeight: 1.5 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 },
  fact: { background: '#fff', border: LINE, borderRadius: 16, padding: '12px 10px', display: 'grid', justifyItems: 'center', gap: 2, textAlign: 'center' },
  factIcon: { color: '#B4561B', display: 'flex', marginBottom: 2 },
  muted: { color: '#6B6157', fontSize: 14 },
  box: { background: '#fff', border: LINE, borderRadius: 16, padding: '14px 16px', display: 'grid', gap: 10 },
  h2: { margin: 0, fontSize: 17, fontWeight: 800 },
  row: { display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px dashed #E6DED2', paddingBottom: 8 },
  footer: { position: 'fixed', bottom: 0, left: 0, right: 0, padding: '12px 18px calc(14px + env(safe-area-inset-bottom))', background: 'linear-gradient(180deg, rgba(251,248,243,0), #FBF8F3 30%)', display: 'grid', gap: 8, maxWidth: 480, margin: '0 auto', zIndex: 20 },
  buy: { border: 0, borderRadius: 14, background: '#E8782A', color: '#fff', fontWeight: 700, fontSize: 18, padding: '16px 0', cursor: 'pointer', fontFamily: 'inherit' },
  other: { border: 0, background: 'none', color: '#B4561B', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15 },
};
