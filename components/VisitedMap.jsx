'use client';

// מפת המקומות שביקרתי בהם – מפה מאוירת בסגנון "מפת הרפתקאות": ים טורקיז, יערות עם עצים מצוירים,
// מדבר בצבע חול, הרים עם שלג ודרכים מקווקוות. כשמתקרבים מתווספים הפרטים (כבישים, שבילים, שמות).
// מגדילים ומזיזים, ופניקס על כל מקום. ציפורים קרובות מדי מתאחדות לאחת עם מספר.
// המפה: MapLibre (נטען מ-unpkg) עם נתוני OpenFreeMap – חינם, בלי מפתח ובלי הגבלה. העיצוב – lib/cartoonMap.js

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { hasCoords } from '../lib/travel';
import { AREAS, REGION_SHAPES } from '../lib/regions';
import { REGION_OUTLINES } from '../lib/regionOutlines';
import LocateButton from './LocateButton';
import { addCartoonImages, cartoonStyle } from '../lib/cartoonMap';

const LIB = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl';
const RTL = 'https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js';
let loading = null;
// טוען את ספריית המפה פעם אחת (ואת התוסף שמסדר טקסט בעברית)
export function loadLib() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${LIB}.css`;
    // בלי העיצוב של הספרייה המפה נפרסת לא נכון – מחכים גם לו (אבל לא נתקעים בגללו)
    const styled = new Promise((ok) => {
      css.onload = ok;
      css.onerror = ok;
      setTimeout(ok, 4000);
    });
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = `${LIB}.js`;
    js.onload = () => {
      try {
        window.maplibregl.setRTLTextPlugin(RTL, true);
      } catch {}
      styled.then(() => resolve(window.maplibregl));
    };
    js.onerror = () => {
      loading = null;
      reject(new Error('map lib'));
    };
    document.head.appendChild(js);
  });
  return loading;
}

const CLUSTER_PX = 54;
const BIRD = '/phoenix-pin-2.png'; // למקום יכולה להיות דמות משלו (bird) – מפאזל שהושלם
const lastSeen = (p) => Math.max(0, ...(p.visits || []).map((v) => v.date));

// הפאזל מצויר מעל המפה: חלק שעוד לא הגיעו אליו – המפה שמתחתיו מטושטשת ודהויה (טשטוש אמיתי של הקנבס,
// דרך backdrop-filter עם clip-path בצורת החלקים), וקווי הפאזל מעל, חדים
const mercX = (lng) => (lng + 180) / 360;
const mercY = (lat) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
function worldRings(pieces) {
  return (pieces?.features || []).map((f) => ({
    id: f.properties.id,
    done: f.properties.done,
    rings: f.geometry.coordinates.map((pg) => {
      const ring = pg[0].map(([lng, lat]) => [mercX(lng), mercY(lat)]);
      const xs = ring.map((c) => c[0]);
      const ys = ring.map((c) => c[1]);
      return { ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    }),
  }));
}

// puzzle: { pieces } מ-lib/puzzle.js · fresh: חלקים שנחשפו עכשיו (מודגשים בכתום)
// areas: האזורים של הארץ שמסומנים על המפה – [{ name, pct, seen }] (צבע לכל אזור, שם ואחוז). height: גובה המפה
const AREA_COLORS = ['#F4A261', '#7FB3D5', '#A8D08D', '#E9C46A', '#C39BD3', '#F28B82', '#76D7C4', '#F7B267'];
const VisitedMap = forwardRef(function VisitedMap({ places, onSelect, puzzle = null, fresh = [], areas = null, height = 380, onArea, shownArea = null, bare = false, controlsBottom = 26, onEdit = null }, ref) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const libRef = useRef(null);
  const markersRef = useRef({}); // id → { marker, popup }
  const allMarkers = useRef([]);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const placesRef = useRef(places);
  placesRef.current = places;
  // עריכת הדמויות: לחיצה על ציפור (או קבוצה) מעבירה ל-onEdit את המקומות, במקום לפתוח או להגדיל
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const editing = (e, items) => {
    if (!onEditRef.current) return false;
    e.stopPropagation();
    onEditRef.current(items.map((p) => p.id));
    return true;
  };
  const drawnIds = useRef('');
  const fogRef = useRef(null); // { blur, edges, fresh, pieces, freshIds }
  const [ready, setReady] = useState(false);
  const [areasReady, setAreasReady] = useState(false);
  const onAreaRef = useRef(onArea);
  onAreaRef.current = onArea;
  const areaLabels = useRef([]);
  // מציירים את האזורים ואת התוויות שלהם (שם + אחוז ביקורים)
  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!areasReady || !map || !areas) return;
    const feats = [];
    areaLabels.current.forEach((m) => m.remove());
    areaLabels.current = [];
    areas.forEach((a, i) => {
      const ring = REGION_OUTLINES[a.name];
      if (!ring) return;
      const coords = [...ring.map(([la, ln]) => [ln, la]), [ring[0][1], ring[0][0]]];
      feats.push({ type: 'Feature', properties: { name: a.name, color: AREA_COLORS[i % AREA_COLORS.length], seen: Boolean(a.seen), shown: a.name === shownArea }, geometry: { type: 'Polygon', coordinates: [coords] } });
      // בלי שמות על המפה: לחיצה על האזור פותחת חלון קטן עם השם וההתקדמות
    });
    map.getSource('areas')?.setData({ type: 'FeatureCollection', features: feats });
  }, [areasReady, JSON.stringify(areas), shownArea]); // eslint-disable-line react-hooks/exhaustive-deps

  function fitAllPlaces() {
    const map = mapRef.current;
    if (!map) return;
    const pts = placesRef.current.filter(hasCoords);
    if (!pts.length) map.easeTo({ center: [35, 31.5], zoom: 6.3 });
    else if (pts.length === 1) map.easeTo({ center: [pts[0].lng, pts[0].lat], zoom: 11 });
    else map.fitBounds(bbox(pts), { padding: 50, maxZoom: 12, duration: 600 });
  }

  useImperativeHandle(ref, () => ({
    // מסמן אזור על המפה (קו סביב המקומות שלו) ומתמקד בו. בלי שם – מוריד את הסימון
    showRegion(name, points = []) {
      const map = mapRef.current;
      if (!map || !map.getSource('region')) return;
      const pts = points.filter(hasCoords);
      // הצורה האמיתית של האזור (לפי החוף, הגבולות, הירדן...). צפון / מרכז / דרום – כל תתי-האזורים שלו יחד
      const names = !name ? [] : AREAS[name] ? AREAS[name] : [name];
      const shapes = names.map((n) => REGION_OUTLINES[n]).filter(Boolean);
      if (name && !shapes.length) shapes.push(pts.length >= 3 ? hullAround(pts) : REGION_SHAPES[name]);
      const rings = shapes.filter(Boolean).map((sh) => [...sh.map(([la, ln]) => [ln, la]), [sh[0][1], sh[0][0]]]);
      map.getSource('region').setData(rings.length ? { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) } } : { type: 'FeatureCollection', features: [] });
      if (rings.length) map.fitBounds(bbox(rings.flat().map(([lng, lat]) => ({ lat, lng }))), { padding: 30, duration: 600 });
    },
    focus(id) {
      const map = mapRef.current;
      const p = placesRef.current.find((x) => x.id === id);
      if (!map || !p || !hasCoords(p)) return;
      // מגדילים עד שהמקום יוצא מהקבוצה, ואז פותחים את הבועה שלו
      map.once('moveend', () => {
        const m = markersRef.current[id];
        if (m && !m.marker.getPopup().isOpen()) m.marker.togglePopup();
      });
      map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14), duration: 700 });
    },
  }));

  useEffect(() => {
    let cancelled = false;
    loadLib()
      .then((lib) => {
        if (cancelled || mapRef.current) return;
        libRef.current = lib;
        const map = new lib.Map({
          container: boxRef.current,
          style: cartoonStyle(),
          center: [35, 31.5],
          zoom: 6.3,
          minZoom: 5,
          maxZoom: 18,
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: { compact: true },
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-left');
        mapRef.current = map;
        map.on('styleimagemissing', () => addCartoonImages(map));
        // אם משהו בעיצוב או בנתונים נכשל – מראים הודעה קצרה (במקום מפה ריקה בלי הסבר)
        let loaded = false;
        map.on('error', (e) => {
          if (!loaded) setFailed(String(e?.error?.message || 'שגיאה בטעינת המפה').slice(0, 160));
        });
        setTimeout(() => !loaded && !cancelled && setFailed((f) => f || 'המפה לא נטענה תוך 15 שניות'), 15000);
        map.on('load', () => {
          loaded = true;
          setFailed(false);
          addCartoonImages(map);
          // האזורים של הארץ – כל אזור בצבע משלו, עם קו לבן ביניהם
          map.addSource('areas', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['get', 'shown'], 0.42, ['get', 'seen'], 0.26, 0.14] } });
          map.addLayer({ id: 'areas-line', type: 'line', source: 'areas', layout: { 'line-join': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 10, 3], 'line-opacity': 0.95 } });
          map.on('click', 'areas-fill', (e) => {
            const f = e.features?.[0];
            if (f && onAreaRef.current) onAreaRef.current(f.properties.name);
          });
          setAreasReady(true);
          map.addSource('region', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({ id: 'region-fill', type: 'fill', source: 'region', paint: { 'fill-color': '#E8782A', 'fill-opacity': 0.2 } });
          map.addLayer({ id: 'region-line', type: 'line', source: 'region', paint: { 'line-color': '#F26B1D', 'line-width': 3, 'line-dasharray': [2, 1] } });
          // הפאזל: שכבת טשטוש (רק בצורת החלקים הנעולים) וקווי הפאזל – מעל הקנבס ומתחת לציפורים
          const holder = map.getCanvasContainer();
          const blur = document.createElement('div');
          blur.className = 'thv-fog';
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('class', 'thv-fog-lines');
          const edges = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          edges.setAttribute('class', 'thv-edges');
          const freshP = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          freshP.setAttribute('class', 'thv-fresh');
          svg.append(edges, freshP);
          const canvas = map.getCanvas();
          holder.insertBefore(svg, canvas.nextSibling);
          holder.insertBefore(blur, svg);
          fogRef.current = { blur, edges, fresh: freshP, pieces: [], freshIds: [] };
          let raf = 0;
          const paint = () => {
            raf = 0;
            const f = fogRef.current;
            if (!f) return;
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            const c = map.getCenter();
            const S = 512 * 2 ** map.getZoom();
            const ox = mercX(c.lng) * S - w / 2;
            const oy = mercY(c.lat) * S - h / 2;
            const vb = [ox / S, oy / S, (ox + w) / S, (oy + h) / S];
            let locked = '';
            let all = '';
            let fr = '';
            f.pieces.forEach((pc) => {
              pc.rings.forEach(({ ring, box }) => {
                if (box[2] < vb[0] || box[0] > vb[2] || box[3] < vb[1] || box[1] > vb[3]) return;
                let d = '';
                for (let k = 0; k < ring.length; k++) d += `${k ? 'L' : 'M'}${(ring[k][0] * S - ox).toFixed(1)} ${(ring[k][1] * S - oy).toFixed(1)}`;
                d += 'Z';
                all += d;
                if (!pc.done) locked += d;
                if (f.freshIds.includes(pc.id)) fr += d;
              });
            });
            const clip = locked ? `path('${locked}')` : 'inset(100%)';
            f.blur.style.clipPath = clip;
            f.blur.style.webkitClipPath = clip;
            f.edges.setAttribute('d', all);
            f.fresh.setAttribute('d', fr);
          };
          fogRef.current.paint = () => {
            if (!raf) raf = requestAnimationFrame(paint);
          };
          map.on('move', fogRef.current.paint);
          map.on('resize', fogRef.current.paint);
          setReady(true);
          draw(true);
        });
        // מקבצים מחדש רק כשהזום משתנה (בהזזה בלבד – הציפורים והבועות נשארות)
        let lastZoom = null;
        map.on('moveend', () => {
          const zm = Math.round(map.getZoom() * 4) / 4;
          if (zm === lastZoom) return;
          lastZoom = zm;
          draw(false);
        });
      })
      .catch(() => setFailed('לא הצלחתי לטעון את ספריית המפה'));
    return () => {
      cancelled = true;
      allMarkers.current.forEach((m) => m.remove());
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // איחוד: ציפורים שקרובות מדי על המסך מתאחדות לציפור אחת עם מספר המקומות.
  // לחיצה עליה מגדילה את המפה לאזור שלה, והן מתפצלות
  function draw(fit) {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!map || !lib) return;
    allMarkers.current.forEach((m) => m.remove());
    allMarkers.current = [];
    markersRef.current = {};
    const pts = placesRef.current.filter(hasCoords);
    const groups = [];
    pts.forEach((p) => {
      const px = map.project([p.lng, p.lat]);
      const g = groups.find((x) => Math.hypot(x.x - px.x, x.y - px.y) < CLUSTER_PX);
      if (g) {
        g.items.push(p);
        g.x += (px.x - g.x) / g.items.length;
        g.y += (px.y - g.y) / g.items.length;
      } else groups.push({ x: px.x, y: px.y, items: [p] });
    });
    groups.forEach((g) => (g.items.length === 1 ? addPlace(lib, map, g.items[0]) : addGroup(lib, map, g)));
    if (fit) fitAllPlaces();
  }

  function addPlace(lib, map, p) {
    const el = document.createElement('div');
    el.className = 'thv-pin';
    el.innerHTML = `<div class="thv-bird${p.bird ? ' won' : ''}"><img src="${p.bird || BIRD}" alt=""></div>`;
    el.title = p.name;
    const box = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = p.name;
    const small = document.createElement('div');
    small.textContent = 'ביקרתם כאן';
    box.append(b, small);
    const popup = new lib.Popup({ offset: 34, closeButton: false }).setDOMContent(box);
    const marker = new lib.Marker({ element: el, anchor: 'bottom' }).setLngLat([p.lng, p.lat]).setPopup(popup).addTo(map);
    el.addEventListener('click', (e) => editing(e, [p]) || onSelect?.(p.id));
    markersRef.current[p.id] = { marker };
    allMarkers.current.push(marker);
  }

  function addGroup(lib, map, g) {
    const el = document.createElement('div');
    el.className = 'thv-pin';
    const last = [...g.items].sort((a, b) => lastSeen(b) - lastSeen(a))[0]; // בקבוצה – הציפור של המקום האחרון שהיו בו
    el.innerHTML = `<div class="thv-bird thv-group${last.bird ? ' won' : ''}"><img src="${last.bird || BIRD}" alt=""><b>${g.items.length}</b></div>`;
    el.title = `${g.items.length} מקומות`;
    const at = map.unproject([g.x, g.y]);
    const marker = new lib.Marker({ element: el, anchor: 'bottom' }).setLngLat(at).addTo(map);
    el.addEventListener('click', (e) => {
      if (editing(e, g.items)) return;
      const zoom = map.getZoom();
      if (zoom >= 16) {
        const box = document.createElement('div');
        g.items.forEach((p) => {
          const row = document.createElement('div');
          row.textContent = p.name;
          box.append(row);
        });
        new lib.Popup({ offset: 40, closeButton: false }).setLngLat(at).setDOMContent(box).addTo(map);
      } else map.fitBounds(bbox(g.items), { padding: 70, maxZoom: Math.min(16, zoom + 3), duration: 600 });
    });
    allMarkers.current.push(marker);
  }

  useEffect(() => {
    // החליפו רק דמות: מציירים מחדש בלי להזיז את המפה
    const ids = places.map((p) => p.id).join();
    draw(ids !== drawnIds.current);
    drawnIds.current = ids;
  }, [places]);

  // הפאזל: מעדכנים את החלקים, ומראים את החלק החדש
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !puzzle) return;
    if (fogRef.current) {
      fogRef.current.pieces = worldRings(puzzle.pieces);
      fogRef.current.freshIds = fresh.map(String);
      fogRef.current.paint();
    }
    const first = puzzle.pieces.features.find((f) => fresh.map(String).includes(f.properties.id));
    if (first) {
      const ring = first.geometry.coordinates.flat(2);
      const lngs = ring.map((c) => c[0]);
      const lats = ring.map((c) => c[1]);
      setTimeout(() => map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 60, maxZoom: 11, duration: 1200 }), 700);
    }
  }, [ready, puzzle, fresh.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setTimeout(() => mapRef.current?.resize(), 50);
  }, [full]);

  return (
    <div
      data-noswipe
      className={onEdit ? 'thv-editing' : undefined}
      style={
        full
          ? { position: 'fixed', inset: 0, zIndex: 3000, background: '#CDEA9A' }
          : { position: 'relative' }
      }
    >
      <div ref={boxRef} className={`thv-game-map ${full ? '' : 'thv-map-box'}`} style={{ height: full ? '100%' : height, borderRadius: full || bare ? 0 : 28, overflow: 'hidden', zIndex: 0 }} />
      {failed ? (
        <p style={{ position: 'absolute', inset: 0, margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 20, color: '#55687A' }}>
          המפה לא נטענה. בדקו את החיבור לאינטרנט ונסו שוב.
          {typeof failed === 'string' ? <small style={{ display: 'block', marginTop: 6, fontSize: 11, direction: 'ltr' }}>{failed}</small> : null}
        </p>
      ) : null}
      {/* מסגרת משחק: שמיים בפינות ועננים (לא חוסמים לחיצות) */}
      <div className="thv-map-frame" style={{ borderRadius: full ? 0 : 28 }} aria-hidden="true">
        <span className="thv-cloud" style={{ top: 14, left: 64 }} />
        <span className="thv-cloud" style={{ top: 22, right: 70, transform: 'scale(.7)' }} />
      </div>
      <div className={full ? undefined : 'l-mapbtns'} style={{ position: 'absolute', bottom: full ? 26 : controlsBottom, right: 10, zIndex: 500, display: 'flex', gap: 8 }}>
        <LocateButton onClick={fitAllPlaces} label="מרכוז המפה" />
        <button type="button" style={roundBtn} onClick={() => setFull((v) => !v)} aria-label={full ? 'יציאה ממסך מלא' : 'מסך מלא'}>{full ? '✕' : '⛶'}</button>
      </div>
      <style>{`
        .thv-game-map { background: #CDEA9A; }
        .thv-fog { position: absolute; inset: 0; pointer-events: none; clip-path: inset(100%);
          -webkit-backdrop-filter: blur(5px) saturate(.5) brightness(1.05); backdrop-filter: blur(5px) saturate(.5) brightness(1.05);
          background: rgba(251, 248, 243, .22); }
        .thv-fog-lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
        .thv-edges { fill: none; stroke: rgba(255,255,255,.92); stroke-width: 2; stroke-linejoin: round; }
        .thv-fresh { fill: none; stroke: #E8782A; stroke-width: 4; stroke-linejoin: round; }
        .thv-pin { cursor: pointer; }
        .thv-map-frame {
          position: absolute; inset: 0; pointer-events: none; z-index: 400;
          box-shadow: inset 0 0 0 3px rgba(255,255,255,.9), inset 0 -6px 0 rgba(18,50,74,.12), inset 0 0 40px rgba(124,200,238,.55);
        }
        .thv-cloud {
          position: absolute; width: 64px; height: 22px; border-radius: 22px; background: #fff; opacity: .92;
          box-shadow: 16px -9px 0 -2px #fff, -13px -4px 0 -5px #f2f7fb, 0 4px 10px rgba(18,50,74,.12);
        }
        .thv-game-map .maplibregl-ctrl-group { border: 0; box-shadow: 0 3px 0 rgba(18,50,74,.18), 0 2px 8px rgba(0,0,0,.15) !important; border-radius: 14px; overflow: hidden; margin: 70px 0 0 12px !important; }
        .thv-game-map .maplibregl-ctrl-group button { width: 40px; height: 40px; }
        .thv-game-map .maplibregl-popup-content { border-radius: 14px; border: 1.5px solid #E6DED2; box-shadow: 0 4px 14px rgba(31,42,51,.12); font-family: "Rubik", "Heebo", system-ui, sans-serif; font-size: 14px; line-height: 1.45; color: #1F2A33; padding: 10px 14px; direction: rtl; text-align: right; }
        .thv-game-map .maplibregl-popup-content b { font-weight: 800; font-size: 15px; display: block; }
        .thv-game-map .maplibregl-popup-content div { color: #6B6157; font-size: 13px; }
        .thv-game-map .maplibregl-ctrl-attrib { font-size: 10px; }
        .thv-area-label { display: grid; justify-items: center; gap: 0; border: 0; background: rgba(255,255,255,.86); border-radius: 10px; padding: 3px 8px; font: 700 12px/1.2 Rubik, system-ui, sans-serif; color: #1F2A33; cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,.12); white-space: nowrap; }
        .thv-area-label small { font-size: 11px; color: #2F8F3E; font-weight: 700; }
        .thv-bird { position: relative; width: 46px; height: 46px; filter: drop-shadow(0 3px 2px rgba(0,0,0,.35)); animation: thvBob 2.6s ease-in-out infinite; }
        .thv-bird::after { content: ''; position: absolute; left: 50%; bottom: -3px; width: 26px; height: 8px; transform: translateX(-50%); border-radius: 50%; background: rgba(0,0,0,.22); z-index: -1; }
        @keyframes thvBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        .thv-editing .thv-bird { animation: thvWiggle .45s ease-in-out infinite alternate; }
        .thv-editing .thv-pin:nth-child(2n) .thv-bird { animation-delay: -.22s; }
        @keyframes thvWiggle { from { transform: rotate(-5deg); } to { transform: rotate(5deg); } }
        @media (prefers-reduced-motion: reduce) { .thv-bird, .thv-editing .thv-bird { animation: none; } .thv-editing .thv-bird { outline: 2px dashed #E8782A; border-radius: 12px; } }
        .thv-bird img { width: 46px; height: 46px; object-fit: contain; display: block; }
        .thv-bird.won, .thv-bird.won img { width: 54px; height: 58px; }
        .thv-group { width: 58px; height: 58px; }
        .thv-group img { width: 58px !important; height: 58px !important; }
        .thv-group b {
          position: absolute; top: -6px; left: -6px; min-width: 26px; height: 26px; padding: 0 6px; box-sizing: border-box;
          border-radius: 13px; background: #F26B1D; color: #3B1C05; font: 900 14px system-ui, sans-serif;
          display: flex; align-items: center; justify-content: center; border: 2px solid #fff; box-shadow: none;
        }
        .thv-bird span {
          position: absolute; top: -4px; left: -4px; min-width: 20px; height: 20px; padding: 0 5px; box-sizing: border-box;
          border-radius: 10px; background: #1f78a8; color: #fff; font: 800 12px system-ui, sans-serif;
          display: flex; align-items: center; justify-content: center; border: 2px solid #fff;
        }
      `}</style>
    </div>
  );
});

export default VisitedMap;

const roundBtn = { width: 48, height: 48, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#FFFBF4', color: '#E8782A', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', boxShadow: '0 4px 12px rgba(31,42,51,.16)', fontFamily: 'inherit' };
const mapBtn = { height: 40, background: '#fff', color: '#037AA4', border: 0, borderRadius: 14, padding: '0 14px', fontWeight: 800, fontSize: 13, boxShadow: '0 3px 0 rgba(18,50,74,.18), 0 2px 8px rgba(0,0,0,.15)', cursor: 'pointer', fontFamily: 'inherit' };

// גבולות סביב רשימת נקודות ({lat, lng}) – [[מערב, דרום], [מזרח, צפון]]
function bbox(pts) {
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

// מעטפת (convex hull) סביב נקודות, עם מרווח של כ-3 ק"מ – כדי לסמן אזור על המפה
function hullAround(pts) {
  const P = [];
  const pad = 0.03;
  pts.forEach((p) => {
    for (let k = 0; k < 8; k++) P.push([p.lat + pad * Math.sin((k * Math.PI) / 4), p.lng + pad * 1.15 * Math.cos((k * Math.PI) / 4)]);
  });
  P.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cross = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const lower = [];
  for (const p of P) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of [...P].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
