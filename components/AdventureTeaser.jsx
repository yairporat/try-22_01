'use client';

// מסך "הצצה" להרפתקה, לפני שמקבלים אותה: מפה עם עיגול על אזור ההרפתקה וסימן שאלה (בלי תחנות ובלי מסלול),
// ומתחת הפרטים הכלליים: כמה תחנות, כמה זמן, נסיעה לתחנה הראשונה, מרחק, ושעת סיום משוערת.
// כפתור "לקבל את ההרפתקה" פותח את ההרפתקה המלאה (כרגע בחינם – בהמשך אפשר במטבעות).

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { formatMinutes, hasCoords } from '../lib/travel';

const R = 6371;
const kmBetween = (a, b) => {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

// עיגול שמכסה את כל התחנות. המרכז מוזז קצת (קבוע לכל הרפתקה) כדי שלא יהיה אפשר לנחש את המקום המדויק
function areaOf(stops) {
  const pts = stops.filter(hasCoords);
  if (!pts.length) return null;
  const c = { lat: pts.reduce((n, p) => n + p.lat, 0) / pts.length, lng: pts.reduce((n, p) => n + p.lng, 0) / pts.length };
  const seed = pts.reduce((n, p) => n + Math.round(p.lat * 1000) + Math.round(p.lng * 1000), 0);
  const ang = (seed % 360) * (Math.PI / 180);
  const shiftKm = 1.5;
  const center = { lat: c.lat + (Math.sin(ang) * shiftKm) / 111, lng: c.lng + (Math.cos(ang) * shiftKm) / (111 * Math.cos((c.lat * Math.PI) / 180)) };
  const radiusKm = Math.max(4, ...pts.map((p) => kmBetween(center, p))) + 2;
  return { center, radiusKm };
}

function TeaserMap({ stops, origin }) {
  const box = useRef(null);
  useEffect(() => {
    const area = areaOf(stops);
    if (!area || !box.current) return undefined;
    let map = null;
    let alive = true;
    import('leaflet').then((mod) => {
      if (!alive || !box.current) return;
      const L = mod.default || mod;
      map = L.map(box.current, { zoomControl: false, attributionControl: true, dragging: true, scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
      const circle = L.circle([area.center.lat, area.center.lng], { radius: area.radiusKm * 1000, color: '#F26B1D', weight: 3, fillColor: '#F26B1D', fillOpacity: 0.18, dashArray: '8 6' }).addTo(map);
      L.marker([area.center.lat, area.center.lng], {
        icon: L.divIcon({ className: '', html: '<div style="width:54px;height:54px;border-radius:50%;background:#F26B1D;color:#fff;font:800 30px Rubik,sans-serif;display:flex;align-items:center;justify-content:center;border:4px solid #fff;box-shadow:0 6px 16px rgba(0,0,0,.25)">?</div>', iconSize: [54, 54], iconAnchor: [27, 27] }),
        interactive: false,
      }).addTo(map);
      const bounds = circle.getBounds();
      if (hasCoords(origin)) {
        L.circleMarker([origin.lat, origin.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#14213D', fillOpacity: 1 }).bindTooltip('יציאה').addTo(map);
        bounds.extend([origin.lat, origin.lng]);
      }
      map.fitBounds(bounds, { padding: [24, 24] });
    });
    return () => {
      alive = false;
      map?.remove();
    };
  }, [stops.map((s) => s.id).join(','), origin?.lat, origin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className="thv-map-box" style={{ height: 260, borderRadius: 22, overflow: 'hidden', background: '#DCEAFB' }} aria-label="מפה: האזור של ההרפתקה (התחנות מוסתרות)" role="img" />;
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
    ['🧭', 'תחנות', `${adventure.stops.length}`],
    ['⏱️', 'משך ההרפתקה', total ? `כ-${formatMinutes(total)}` : '—'],
    ['📍', 'אזור', adventure.region || '—'],
    ['🥾', 'סגנון', adventure.style || adventure.level || '—'],
  ];
  return (
    <main dir="rtl" className="thv-page" style={s.page}>
      <button type="button" style={s.back} onClick={onBack}>→ חזרה</button>
      <header style={{ display: 'grid', gap: 4 }}>
        <span style={s.kicker}>ההרפתקה שלכם מחכה</span>
        <h1 style={s.title}>{adventure.curatedId ? adventure.title : `הרפתקה מסתורית ב${adventure.region}`}</h1>
        <p style={s.sub}>התחנות נחשפות אחרי שמקבלים את ההרפתקה. בינתיים – כל מה שצריך לדעת:</p>
      </header>

      <TeaserMap stops={adventure.stops} origin={plan.origin} />

      <div style={s.grid}>
        {facts.map(([icon, label, value]) => (
          <div key={label} style={s.fact}>
            <span aria-hidden="true" style={{ fontSize: 22 }}>{icon}</span>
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
        {endAt ? <Row label={plan.back ? 'חזרה הביתה (משוער)' : 'סיום משוער'} value={time(endAt)} strong /> : null}
        {types.length ? <Row label="מה מחכה לכם" value={types.join(' · ')} /> : null}
      </section>

      <div style={s.footer}>
        <button type="button" style={s.buy} onClick={onUnlock}>
          🔓 לקבל את ההרפתקה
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

const INK = '#14213D';
const s = {
  page: { minHeight: '100dvh', maxWidth: 480, margin: '0 auto', padding: '20px 18px 150px', boxSizing: 'border-box', display: 'grid', gap: 14, alignContent: 'start', background: '#F4F8FC', color: INK, fontFamily: '"Rubik", "Heebo", system-ui, sans-serif' },
  back: { justifySelf: 'start', border: 0, background: '#fff', borderRadius: 999, padding: '8px 14px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', color: INK, boxShadow: '0 2px 8px rgba(20,33,61,.08)' },
  kicker: { color: '#F26B1D', fontWeight: 800, fontSize: 13 },
  title: { margin: 0, fontSize: 26, fontWeight: 800 },
  sub: { margin: 0, color: '#5B6677', lineHeight: 1.5 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 },
  fact: { background: '#fff', borderRadius: 18, padding: '12px 10px', display: 'grid', justifyItems: 'center', gap: 2, boxShadow: '0 4px 14px rgba(20,33,61,.06)', textAlign: 'center' },
  muted: { color: '#5B6677', fontSize: 14 },
  box: { background: '#fff', borderRadius: 20, padding: '14px 16px', display: 'grid', gap: 10, boxShadow: '0 4px 14px rgba(20,33,61,.06)' },
  h2: { margin: 0, fontSize: 17, fontWeight: 800 },
  row: { display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px dashed #E3EAF3', paddingBottom: 8 },
  footer: { position: 'fixed', bottom: 0, left: 0, right: 0, padding: '12px 18px calc(14px + env(safe-area-inset-bottom))', background: 'linear-gradient(180deg, rgba(244,248,252,0), #F4F8FC 30%)', display: 'grid', gap: 8, maxWidth: 480, margin: '0 auto', zIndex: 20 },
  buy: { border: 0, borderRadius: 999, background: '#F26B1D', color: '#fff', fontWeight: 800, fontSize: 18, padding: '16px 0', boxShadow: '0 5px 0 #C2560F', cursor: 'pointer', fontFamily: 'inherit' },
  other: { border: 0, background: 'none', color: '#1f78a8', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15 },
};
