'use client';

// מסך "הצצה" להרפתקה, לפני שמקבלים אותה: מפה עם עיגול וסימן שאלה על האזור של כל תחנה (בלי שמות ובלי מסלול),
// ומתחת הפרטים הכלליים: כמה תחנות, כמה זמן, נסיעה לתחנה הראשונה, מרחק, ושעת סיום משוערת.
// כפתור "לקבל את ההרפתקה" פותח את ההרפתקה המלאה (כרגע בחינם – בהמשך אפשר במטבעות).

import { useEffect, useRef, useState } from 'react';
import { loadLib } from './VisitedMap';
import { addCartoonImages, cartoonStyle } from '../lib/cartoonMap';
import { formatMinutes, hasCoords } from '../lib/travel';
import { inRegion } from '../lib/regions';
import { spreadPins } from '../lib/spreadPins';
import { thumb } from '../lib/img';
import Icon from './Icon';
import { useWeather, weatherLine } from './WeatherBox';
import NightNote from './NightNote';
import MixNote from './MixNote';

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

// zoomIn: כשהמסך מופיע המפה מתחילה רחוקה ועושה זום-אין ממוקד אל התחנות
export function TeaserMap({ stops, origin, height = 280, zoomIn = false }) {
  // המפה המאוירת (כמו בעמוד המפה): עיגול מקווקו וסימן שאלה על האזור של כל תחנה, ונקודת היציאה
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
    const circle = (a) => {
      const ring = [];
      for (let k = 0; k <= 48; k++) {
        const t = (k / 48) * 2 * Math.PI;
        ring.push([a.center.lng + (Math.cos(t) * a.radiusKm) / (111 * Math.cos((a.center.lat * Math.PI) / 180)), a.center.lat + (Math.sin(t) * a.radiusKm) / 111]);
      }
      return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
    };
    loadLib()
      .then((lib) => {
        if (!alive || !box.current) return;
        const pts = [];
        areas.forEach((a) => {
          const dLat = a.radiusKm / 111;
          const dLng = a.radiusKm / (111 * Math.cos((a.center.lat * Math.PI) / 180));
          pts.push([a.center.lng - dLng, a.center.lat - dLat], [a.center.lng + dLng, a.center.lat + dLat]);
        });
        const stopBounds = (() => {
          const lg = pts.map((p) => p[0]);
          const lt = pts.map((p) => p[1]);
          return [[Math.min(...lg), Math.min(...lt)], [Math.max(...lg), Math.max(...lt)]];
        })();
        if (hasCoords(origin) && !zoomIn) pts.push([origin.lng, origin.lat]);
        const lngs = pts.map((p) => p[0]);
        const lats = pts.map((p) => p[1]);
        const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const mid = [(stopBounds[0][0] + stopBounds[1][0]) / 2, (stopBounds[0][1] + stopBounds[1][1]) / 2];
        map = new lib.Map({
          container: box.current,
          style: cartoonStyle(),
          // זום-אין: מתחילים ממבט רחב על האזור, ואז "נוחתים" על התחנות
          ...(zoomIn && !reduce
            ? { center: mid, zoom: 7 }
            : { bounds: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], fitBoundsOptions: { padding: 30, maxZoom: 13 } }),
          dragRotate: false,
          attributionControl: { compact: true },
        });
        map.touchZoomRotate.disableRotation();
        map.on('styleimagemissing', () => addCartoonImages(map));
        map.on('load', () => {
          addCartoonImages(map);
          map.addSource('areas', { type: 'geojson', data: { type: 'FeatureCollection', features: areas.map(circle) } });
          map.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: { 'fill-color': '#E8782A', 'fill-opacity': 0.2 } });
          map.addLayer({ id: 'areas-line', type: 'line', source: 'areas', paint: { 'line-color': '#E8782A', 'line-width': 2, 'line-dasharray': [3, 2] } });
          if (zoomIn && !reduce) {
            setTimeout(() => {
              if (!alive) return;
              map.fitBounds(stopBounds, { padding: 34, maxZoom: 13, duration: 2600, curve: 1.6, essential: true });
            }, 350);
          }
        });
        const pins = areas.map((a) => {
          const el = document.createElement('div');
          el.style.cssText = 'width:40px;height:40px;border-radius:50%;background:#E8782A;color:#3B1C05;font:800 22px Rubik,sans-serif;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25)';
          el.textContent = '?';
          return new lib.Marker({ element: el }).setLngLat([a.center.lng, a.center.lat]).addTo(map);
        });
        spreadPins(map, pins, 46); // תחנות צמודות: סימן שאלה לכל תחנה, זה לצד זה
        if (hasCoords(origin)) {
          const el = document.createElement('div');
          el.title = 'יציאה';
          el.style.cssText = 'width:16px;height:16px;border-radius:50%;background:#1F2A33;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)';
          new lib.Marker({ element: el }).setLngLat([origin.lng, origin.lat]).addTo(map);
        }
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      map?.remove();
    };
  }, [stops.map((s) => s.id).join(','), origin?.lat, origin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (failed)
    return (
      <div style={{ height: typeof height === 'number' ? Math.min(200, height) : height, borderRadius: 22, background: '#F3EDE4', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
        <Icon name="question" size={56} />
      </div>
    );
  return <div ref={box} style={{ width: '100%', height, borderRadius: 22, overflow: 'hidden', background: '#CDEA9A', position: 'relative', zIndex: 0 }} aria-label="מפה: האזורים של התחנות (המקומות המדויקים מוסתרים)" role="img" data-noswipe />;
}

// משפט אחד על מה שמחכה, לפי סוגי התחנות והסדר שלהן – בלי לגלות שם של מקום
export function teaseLine(stops) {
  const t = stops.map((x) => x.type).filter(Boolean);
  if (!t.length) return '';
  if (t.length === 1) return `בדרך מחכה לכם ${t[0]}`;
  const at = (i) => (t.slice(0, i).includes(t[i]) ? `עוד ${t[i]}` : t[i]);
  const last = `ומסיימים ב${at(t.length - 1)}`;
  if (t.length === 2) return `מתחילים ב${t[0]} ${last}`;
  const mid = t.length === 3 ? `עוברים ב${at(1)}` : `עוברים בעוד ${t.length - 2} תחנות`;
  return `מתחילים ב${t[0]}, ${mid} ${last}`;
}

const time = (d) => d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

export default function AdventureTeaser({ adventure, include = '', date, depart, onUnlock, onBack, onOther }) {
  const plan = adventure.plan || {};
  const total = plan.origin ? plan.totalMinutes : adventure.totalMinutes;
  const start = plan.departAt ? new Date(plan.departAt) : new Date();
  const endAt = total ? new Date(start.getTime() + total * 60000) : null;
  const types = [...new Set(adventure.stops.map((s) => s.type).filter(Boolean))];
  const weather = useWeather({ stops: adventure.stops, date, depart, minutes: total });
  const facts = [
    ['route', 'תחנות', `${adventure.stops.length}`],
    ['clock', 'משך', total ? formatMinutes(total) : '—'],
    ['pin', 'אזור', adventure.region || '—'],
    ['boot', 'סגנון', adventure.style || adventure.level || '—'],
  ];
  // תמונה מטושטשת של אחת התחנות: האווירה, בלי לגלות איפה זה. (לא המקום שהמשתמש בחר בעצמו)
  const hint = (adventure.stops.find((x) => x.image && x.name !== include && x.type === 'מעיין') || adventure.stops.find((x) => x.image && x.name !== include) || {}).image;
  const line = teaseLine(adventure.stops);
  // הכל נכנס במסך אחד, בלי גלילה (בטלפון קטן עם הערות – גוללים, והכפתור נשאר למטה): כותרת, מפה (ממלאת את המקום הפנוי), ריבועים קטנים, לוח זמנים קצר וכפתור
  return (
    <main dir="rtl" className="thv-page l-tease" style={s.page}>
      <div style={s.topRow}>
        <button type="button" style={s.back} onClick={onBack}>חזרה</button>
        {adventure.scores?.average ? (
          <span style={s.rateChip} aria-label={`דירוג ההרפתקה: ${adventure.scores.average} מתוך 5`}>
            <Icon name="star" size={16} /> {adventure.scores.average}
          </span>
        ) : null}
      </div>
      <header style={{ display: 'grid', gap: 2 }}>
        <span style={s.kicker}>{include && adventure.stops.length > 1 ? `ועוד ${adventure.stops.length === 2 ? 'תחנה אחת שתיחשף' : `${adventure.stops.length - 1} תחנות שייחשפו`} אחרי שמקבלים את ההרפתקה` : 'התחנות נחשפות אחרי שמקבלים את ההרפתקה'}</span>
        <h1 style={s.title}>{include ? `הרפתקה עם ${include}` : adventure.curatedId ? adventure.title : `הרפתקה מסתורית ${inRegion(adventure.region)}`}</h1>
      </header>

      <div className="l-teaseMap" style={{ ...s.mapWrap, ...(hint ? { minHeight: 194 } : null) }}>
        {hint ? (
          <div style={s.pic}>
            <span style={{ ...s.picImg, backgroundImage: `url("${thumb(hint, 256)}")` }} aria-hidden="true" />
            <span style={s.picShade} aria-hidden="true" />
            {line ? <p style={s.picText}>{line}</p> : null}
          </div>
        ) : null}
        <div style={{ flex: '1 1 0', minHeight: hint ? 100 : 0 }}>
          <TeaserMap stops={adventure.stops} origin={plan.origin} height="100%" zoomIn />
        </div>
      </div>

      <div style={s.grid}>
        {facts.map(([icon, label, value]) => (
          <div key={label} style={s.fact}>
            <span style={s.factIcon}><Icon name={icon} size={18} /></span>
            <small style={s.factLbl}>{label}</small>
            <b style={s.factVal}>{value}</b>
          </div>
        ))}
      </div>

      <MixNote regions={adventure.mixed} />
      <NightNote dark={adventure.dark} sunset={adventure.sunset} />

      <section style={s.box} aria-label="לוח זמנים">
        <Row label="יציאה" value={time(start)} first />
        {plan.toStart ? <Row label="לתחנה הראשונה" value={`${formatMinutes(plan.toStart.minutes)} · ${Math.round(plan.toStart.km)} ק"מ`} /> : null}
        {endAt ? <Row label={plan.back ? (plan.end ? `הגעה ל${plan.end.label}` : 'חזרה הביתה') : 'סיום משוער'} value={time(endAt)} strong /> : null}
        {weather ? <Row label="מזג האוויר" value={weatherLine(weather)} strong={weather.level > 0} /> : null}
        {types.length && !(hint && line) ? <Row label="מה מחכה" value={types.join(' · ')} /> : null}
      </section>

      <div className="l-teaseFoot" style={s.footer}>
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

function Row({ label, value, strong = false, first = false }) {
  return (
    <div style={{ ...s.row, ...(first ? { borderTop: 0, paddingTop: 0 } : null) }}>
      <span style={s.muted}>{label}</span>
      <span style={{ textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, ...(strong ? { fontWeight: 800 } : null) }}>{value}</span>
    </div>
  );
}

const INK = '#1F2A33';
const LINE = '1.5px solid #E6DED2';
const s = {
  page: { height: '100dvh', overflowX: 'hidden', overflowY: 'auto', maxWidth: 480, margin: '0 auto', padding: 'calc(10px + env(safe-area-inset-top, 0px)) 16px calc(10px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10, background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", system-ui, sans-serif' },
  topRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: '0 0 auto' },
  back: { border: LINE, background: '#fff', borderRadius: 999, minHeight: 44, padding: '6px 16px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', color: INK },
  rateChip: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FFF4EA', color: '#B4561B', borderRadius: 999, padding: '5px 10px', fontWeight: 800, fontSize: 14 },
  kicker: { color: '#B4561B', fontWeight: 700, fontSize: 12.5 },
  title: { margin: 0, fontSize: 22, fontWeight: 800, lineHeight: 1.2 },
  pic: { position: 'relative', flex: '0.8 1 0', minHeight: 84, borderRadius: 22, overflow: 'hidden', background: '#3B1C05', display: 'flex', alignItems: 'flex-end' },
  picImg: { position: 'absolute', inset: -14, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(5px) saturate(1.15)' },
  picShade: { position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(20,12,4,.8), rgba(20,12,4,.35) 45%, rgba(20,12,4,0) 80%)' },
  picText: { position: 'relative', margin: 0, padding: '10px 14px 12px', color: '#fff', fontSize: 18, fontWeight: 800, lineHeight: 1.25, textShadow: '0 1px 4px rgba(0,0,0,.5)' },
  mapWrap: { flex: '1 1 0', minHeight: 150, display: 'flex', flexDirection: 'column', gap: 10 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, flex: '0 0 auto' },
  fact: { background: '#fff', border: LINE, borderRadius: 12, padding: '7px 4px', display: 'grid', justifyItems: 'center', gap: 1, textAlign: 'center', minWidth: 0 },
  factIcon: { color: '#B4561B', display: 'flex' },
  factLbl: { color: '#6B6157', fontSize: 11.5 },
  factVal: { fontSize: 13.5, lineHeight: 1.15, maxWidth: '100%', textAlign: 'center' },
  muted: { color: '#6B6157', fontSize: 13.5, flex: '0 0 auto' },
  box: { background: '#fff', border: LINE, borderRadius: 14, padding: '9px 14px', display: 'grid', gap: 6, flex: '0 0 auto', fontSize: 14 },
  row: { display: 'flex', justifyContent: 'space-between', gap: 10, borderTop: '1px dashed #E6DED2', paddingTop: 6 },
  footer: { display: 'grid', gap: 2, flex: '0 0 auto', position: 'sticky', bottom: 'calc(-10px - env(safe-area-inset-bottom, 0px))', zIndex: 2, background: '#FBF8F3', boxShadow: '0 -8px 10px #FBF8F3' },
  buy: { border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 700, fontSize: 18, padding: '15px 0', cursor: 'pointer', fontFamily: 'inherit' },
  other: { border: 0, background: 'none', color: '#B4561B', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, minHeight: 44, padding: '6px 0' },
};
