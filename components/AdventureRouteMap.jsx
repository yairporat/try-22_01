'use client';

// מפת ההרפתקה בעיצוב המאויר של עמוד המפה: התחנות ממוספרות, נקודת היציאה, והדרך בכבישים.
// כפתור "מרכוז" מחזיר את המפה כך שכל ההרפתקה נראית, וכפתור למסך מלא.
// route: [[lat,lng],...] – הדרך בכבישים מהשרת. חסרה, או שהתחנות השתנו מאז – מביאים אותה (lib/roadLine.js), ורק אם זה נכשל: קו מקווקו.
// end: נקודת סיום אחרת. onLine: הדרך שהבאנו, כדי לשמור אותה עם ההרפתקה

import { isLying } from '../lib/lying';
import { useEffect, useRef, useState } from 'react';
import { loadLib } from './VisitedMap';
import { addCartoonImages, cartoonStyle } from '../lib/cartoonMap';
import { hasCoords } from '../lib/travel';
import { spreadPins } from '../lib/spreadPins';
import { keepMapSized } from '../lib/mapSize';
import { useRoadLine } from '../lib/roadLine';
import Icon from './Icon';
import LocateButton from './LocateButton';

// userPos: המיקום שלי (נקודה כחולה, במסך הניווט). focus: התחנה שאליה הולכים עכשיו –
// שאר התחנות דהויות, קו מקווקו ממני אליה, ו"מרכוז" מראה אותי ואותה
// bare: בלי מסגרת ופינות (מפה על כל המסך). controlsStyle: איפה הכפתורים (מרכוז / מסך מלא)
export default function AdventureRouteMap({ stops, route: given = null, origin = null, end = null, onLine = null, selected = null, onSelect, height = 260, userPos = null, focus = null, bare = false, controlsStyle = null }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const markers = useRef([]);
  const [ready, setReady] = useState(false);
  const [full, setFull] = useState(false);
  const pts = stops.filter(hasCoords);
  const { line: route, failed } = useRoadLine({ route: given, stops: pts, origin, end, onLine });
  const useRoute = !!route;

  const userMarker = useRef(null);
  const baseLine = useRef(null); // הקו של ההרפתקה (בכבישים / משוער)
  // הקווים על המפה: ההרפתקה, ובמסך הניווט גם קו מקווקו ממני לתחנה הבאה
  function drawLines() {
    const map = mapRef.current;
    if (!map) return;
    // רק הדרך של ההרפתקה (בלי קו ישר ממני לתחנה)
    const features = baseLine.current ? [baseLine.current] : [];
    map.getSource('adv-route')?.setData({ type: 'FeatureCollection', features });
  }
  const userFitted = useRef(false);
  const bounds = () => {
    const fs = focus !== null && hasCoords(stops[focus]) ? stops[focus] : null;
    const all = fs ? [[fs.lng, fs.lat]] : pts.map((s) => [s.lng, s.lat]);
    if (!fs && hasCoords(origin)) all.push([origin.lng, origin.lat]);
    if (!fs && useRoute) route.forEach(([la, ln], i) => i % 20 === 0 && all.push([ln, la]));
    if (hasCoords(userPos)) all.push([userPos.lng, userPos.lat]);
    if (!all.length) return null;
    const lngs = all.map((c) => c[0]);
    const lats = all.map((c) => c[1]);
    return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
  };

  // במסך ההרפתקה הכותרת והכרטיסים מכסים חלק מהמפה – ממרכזים בחלק שרואים
  const padding = () => {
    const h = box.current?.clientHeight || 0;
    if (bare && !full && isLying()) return { top: 40, bottom: 170, left: 70, right: Math.min(430, (box.current?.clientWidth || 800) - 240) }; // הסיכום מימין, הכרטיסים למטה
    if (!bare || full || h < 420) return 50;
    const under = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--thv-bottom')) || 300;
    return { top: 110, bottom: Math.min(under + 20, h - 260), left: 45, right: 45 };
  };
  const center = () => {
    const b = bounds();
    if (b && mapRef.current) mapRef.current.fitBounds(b, { padding: padding(), maxZoom: 14, duration: 500 });
  };
  const centerRef = useRef(center);
  centerRef.current = center;
  const unsize = useRef(null);

  // יצירת המפה פעם אחת
  useEffect(() => {
    let gone = false;
    loadLib()
      .then((lib) => {
        if (gone || mapRef.current || !box.current) return;
        const b = bounds();
        const map = new lib.Map({
          container: box.current,
          style: cartoonStyle(),
          ...(b ? { bounds: b, fitBoundsOptions: { padding: padding(), maxZoom: 14 } } : { center: [35, 31.5], zoom: 7 }),
          maxZoom: 18,
          dragRotate: false,
          cooperativeGestures: false,
          attributionControl: { compact: true },
        });
        map.touchZoomRotate.disableRotation();
        map.lib = lib;
        mapRef.current = map;
        unsize.current = keepMapSized(map, box.current, () => centerRef.current());
        map.on('styleimagemissing', () => addCartoonImages(map));
        map.on('load', () => {
          addCartoonImages(map);
          map.addSource('adv-route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({ id: 'adv-route-case', type: 'line', source: 'adv-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9 } });
          map.addLayer({ id: 'adv-route-line', type: 'line', source: 'adv-route', filter: ['==', ['get', 'kind'], 'road'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E8782A', 'line-width': 5 } });
          map.addLayer({ id: 'adv-route-dim', type: 'line', source: 'adv-route', filter: ['==', ['get', 'kind'], 'dim'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E8782A', 'line-width': 4, 'line-opacity': 0.4 } });
          map.addLayer({ id: 'adv-route-dash', type: 'line', source: 'adv-route', filter: ['==', ['get', 'kind'], 'straight'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E8782A', 'line-width': 4, 'line-dasharray': [1.2, 1.4] } });
          setReady(true);
        });
      })
      .catch(() => {});
    return () => {
      gone = true;
      unsize.current?.();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // התחנות, נקודת היציאה והדרך (מתעדכנים כשמשנים תחנות)
  const key = pts.map((s) => s.id).join(',') + (useRoute ? `:r${route.length}` : failed ? ':x' : '');
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const lib = map.lib;
    const line = useRoute
      ? { type: 'Feature', properties: { kind: 'road' }, geometry: { type: 'LineString', coordinates: route.map(([la, ln]) => [ln, la]) } }
      : !failed
        ? null // הדרך האמיתית בדרך – לא מציירים בינתיים קווים ישרים
        : {
          type: 'Feature',
          properties: { kind: 'straight' },
          geometry: { type: 'LineString', coordinates: [...(hasCoords(origin) ? [[origin.lng, origin.lat]] : []), ...pts.map((s) => [s.lng, s.lat])] },
        };
    baseLine.current = line && focus !== null && useRoute ? { ...line, properties: { kind: 'dim' } } : line;
    drawLines();
    markers.current.forEach((m) => m.remove());
    markers.current = [];
    if (hasCoords(origin)) {
      const el = document.createElement('div');
      el.style.cssText = 'width:30px;height:30px;border-radius:50%;background:#1F2A33;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;color:#fff';
      el.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/></svg>';
      el.title = origin.label || 'יציאה';
      markers.current.push(new lib.Marker({ element: el }).setLngLat([origin.lng, origin.lat]).addTo(map));
    }
    stops.forEach((s, i) => {
      if (!hasCoords(s)) return;
      // המפה מזיזה את האלמנט החיצוני (transform); העיצוב וההגדלה – באלמנט הפנימי, כדי שהעיגול לא "יתעכב" בגרירה
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'thv-rpin-wrap';
      const dot = document.createElement('span');
      dot.className = `thv-rpin${selected === i ? ' on' : ''}${focus !== null && focus !== i ? ' dim' : ''}`;
      dot.textContent = String(i + 1);
      el.appendChild(dot);
      el.setAttribute('aria-label', `תחנה ${i + 1}: ${s.name}`);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelect?.(i);
      });
      markers.current.push(new lib.Marker({ element: el }).setLngLat([s.lng, s.lat]).addTo(map));
    });
    return spreadPins(map, markers.current); // תחנות צמודות – הסימונים זה לצד זה, ולא זה על זה
  }, [ready, key, selected, focus, userPos ? 1 : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // המיקום שלי – נקודה כחולה שזזה איתי (בלי לבנות מחדש את כל הסימונים)
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!hasCoords(userPos)) {
      userMarker.current?.remove();
      userMarker.current = null;
      return;
    }
    if (!userMarker.current) {
      const el = document.createElement('div');
      el.className = 'thv-me';
      userMarker.current = new map.lib.Marker({ element: el }).setLngLat([userPos.lng, userPos.lat]).addTo(map);
    } else userMarker.current.setLngLat([userPos.lng, userPos.lat]);
    drawLines();
    // בפעם הראשונה שיודעים איפה אני – מרכזים
    if (!userFitted.current) {
      userFitted.current = true;
      center();
    }
  }, [ready, userPos?.lat, userPos?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  // עוברים לתחנה הבאה – מרכזים עליה ועליי
  useEffect(() => {
    if (ready && focus !== null) center();
  }, [ready, focus]); // eslint-disable-line react-hooks/exhaustive-deps

  // תחנות שהשתנו – מרכזים מחדש
  useEffect(() => {
    if (ready) center();
  }, [ready, key]); // eslint-disable-line react-hooks/exhaustive-deps

  // מסך מלא: המפה צריכה למדוד את עצמה מחדש
  useEffect(() => {
    const t = setTimeout(() => {
      mapRef.current?.resize();
      center();
    }, 60);
    return () => clearTimeout(t);
  }, [full]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={full ? s.fullWrap : { ...s.wrap, height, ...(bare ? { borderRadius: 0, border: 0 } : null) }} data-noswipe>
      <div ref={box} dir="ltr" style={{ position: 'absolute', inset: 0 }} aria-label="מפת ההרפתקה: התחנות והדרך" role="region" />
      <div className={bare && !full ? 'l-mapbtns' : undefined} style={{ ...s.btns, ...(full ? { top: 'calc(10px + env(safe-area-inset-top, 0px))' } : controlsStyle) }}>
        <LocateButton onClick={center} label={focus !== null ? 'מרכוז: אני והתחנה' : 'מרכוז המפה על ההרפתקה'} style={{ width: 44, height: 44 }} />
        <button type="button" style={{ ...s.btn, minWidth: 44, minHeight: 44, padding: '0 10px' }} onClick={() => setFull((v) => !v)} aria-label={full ? 'יציאה ממסך מלא' : 'מסך מלא'}>
          {full ? '✕' : <Icon name="map" size={17} />}
        </button>
      </div>
      {failed ? <span style={s.note}>הקו בין התחנות משוער</span> : null}
      <style>{`
        .thv-rpin-wrap { width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border: 0; background: none; cursor: pointer; }
        .thv-rpin { width: 32px; height: 32px; border-radius: 50%; background: #E8782A; color: #3B1C05; font: 800 15px Rubik, system-ui, sans-serif;
          display: flex; align-items: center; justify-content: center; border: 3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,.3);
          box-sizing: border-box; transition: transform .15s, background .15s; }
        .thv-rpin.on { background: #1F2A33; color: #fff; transform: scale(1.2); }
        .thv-rpin.dim { opacity: .45; }
        .thv-me { width: 18px; height: 18px; border-radius: 50%; background: #2E86DE; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(46,134,222,.25), 0 2px 6px rgba(0,0,0,.3); }
      `}</style>
    </div>
  );
}

const s = {
  wrap: { position: 'relative', borderRadius: 18, overflow: 'hidden', border: '1.5px solid #E6DED2', background: '#CDEA9A' },
  fullWrap: { position: 'fixed', inset: 0, zIndex: 2500, background: '#CDEA9A' },
  btns: { position: 'absolute', top: 10, insetInlineStart: 10, display: 'flex', gap: 6, zIndex: 2 },
  btn: { display: 'inline-flex', alignItems: 'center', gap: 5, height: 36, border: '1.5px solid #E6DED2', background: '#fff', color: '#1F2A33', borderRadius: 12, padding: '0 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' },
  note: { position: 'absolute', bottom: 8, insetInlineStart: 10, background: 'rgba(255,255,255,.9)', borderRadius: 8, padding: '2px 8px', fontSize: 13, color: '#6B6157', zIndex: 2 },
};
