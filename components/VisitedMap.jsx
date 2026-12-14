'use client';

// מפת המקומות שביקרתי בהם: מפה אמיתית (מגדילים ומזיזים) בעיצוב של משחק – צבעים חיים, תבליט של הרים,
// מסגרת של שמיים ועננים – ופניקס על כל מקום.

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { hasCoords } from '../lib/travel';
import { REGION_SHAPES } from '../lib/regions';

const VisitedMap = forwardRef(function VisitedMap({ places, onSelect }, ref) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const markersRef = useRef({});
  const LRef = useRef(null); // ספריית המפה (נטענת רק בדפדפן)
  const regionRef = useRef(null); // הקו של האזור המסומן
  const [full, setFull] = useState(false);
  const placesRef = useRef(places); // תמיד הרשימה העדכנית (גם בתוך האירוע של הזום)
  placesRef.current = places;

  function fitAllPlaces() {
    const map = mapRef.current;
    const pts = places.filter(hasCoords);
    if (!map) return;
    if (!pts.length) map.setView([31.5, 35], 7);
    else if (pts.length === 1) map.setView([pts[0].lat, pts[0].lng], 11);
    else map.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 12 });
  }

  useImperativeHandle(ref, () => ({
    // מסמן אזור על המפה (הקו שלו) ומתמקד בו. בלי שם – מוריד את הסימון
    showRegion(name, points = []) {
      const map = mapRef.current;
      const L = LRef.current;
      if (!map || !L) return;
      if (regionRef.current) {
        map.removeLayer(regionRef.current);
        regionRef.current = null;
      }
      // הקו: סביב המקומות של האזור (מרווח קטן), ואם אין מספיק מקומות – הקו המשוער של האזור
      const pts = points.filter(hasCoords);
      const shape = pts.length >= 3 ? hullAround(pts) : REGION_SHAPES[name];
      if (!shape) return;
      regionRef.current = L.polygon(shape, { color: '#F26B1D', weight: 3, fillColor: '#FFA14A', fillOpacity: 0.2, interactive: false }).addTo(map);
      map.flyToBounds(regionRef.current.getBounds(), { padding: [24, 24], duration: 0.6 });
    },
    focus(id) {
      const map = mapRef.current;
      const p = places.find((x) => x.id === id);
      if (!map || !p || !hasCoords(p)) return;
      // מגדילים עד שהמקום יוצא מהקבוצה, ואז פותחים את הבועה שלו
      map.once('moveend', () => markersRef.current[id]?.openPopup());
      map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 14), { duration: 0.6 });
    },
  }));

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((mod) => {
      if (cancelled || mapRef.current) return;
      const L = mod.default || mod;
      const map = L.map(boxRef.current, { zoomControl: false });
      L.control.zoom({ position: 'topleft' }).addTo(map);
      // שתי מפות חינמיות, בלי מפתח:
      // מרחוק – מפת צבעי מים (Stamen, באתר של מוזיאון סמית'סוניאן) – כמו מפת אוצר מצוירת.
      // מקרוב (זום 11 ומעלה) – מפה טופוגרפית (OpenTopoMap): קווי גובה, שבילים ושמות מקומות
      const water = L.tileLayer('https://watercolormaps.collection.cooperhewitt.org/tile/watercolor/{z}/{x}/{y}.jpg', {
        maxZoom: 18, maxNativeZoom: 15, attribution: 'Stamen Design (CC BY 3.0) · © OpenStreetMap',
      });
      const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, maxNativeZoom: 17, subdomains: 'abc', attribution: '© OpenTopoMap (CC-BY-SA) · © OpenStreetMap',
      });
      const pickLayer = () => {
        const near = map.getZoom() >= 11;
        const want = near ? topo : water;
        const other = near ? water : topo;
        if (map.hasLayer(other)) map.removeLayer(other);
        if (!map.hasLayer(want)) want.addTo(map).bringToBack();
      };
      map.on('zoomend', pickLayer);
      map.whenReady(pickLayer);
      map.setView([31.4, 35.0], 7);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      draw(L, true);
      map.on('zoomend', () => draw(L, false)); // בכל זום – מקבצים מחדש
    });
    return () => {
      cancelled = true;
      const map = mapRef.current;
      mapRef.current = null;
      if (map) {
        map.stop();
        setTimeout(() => map.remove(), 400);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // איחוד: ציפורים שקרובות מדי על המסך (בזום הנוכחי) מתאחדות לציפור אחת עם מספר המקומות.
  // לחיצה עליה מגדילה את המפה לאזור שלה, והן מתפצלות.
  const CLUSTER_PX = 54;
  function draw(L, fit) {
    LRef.current = L;
    const map = mapRef.current;
    if (!map) return;
    layerRef.current.clearLayers();
    markersRef.current = {};
    const pts = placesRef.current.filter(hasCoords);
    const zoom = map.getZoom();
    const groups = [];
    pts.forEach((p) => {
      const px = map.project([p.lat, p.lng], zoom);
      const g = groups.find((x) => x.px.distanceTo(px) < CLUSTER_PX);
      if (g) {
        g.items.push(p);
        g.px = g.px.multiplyBy(g.items.length - 1).add(px).divideBy(g.items.length); // מרכז הקבוצה
      } else groups.push({ px, items: [p] });
    });
    groups.forEach((g) => (g.items.length === 1 ? addPlace(L, g.items[0]) : addGroup(L, g, zoom)));
    if (!fit) return;
    if (pts.length === 1) map.setView([pts[0].lat, pts[0].lng], 11);
    else if (pts.length) map.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 12 });
  }

  function addPlace(L, p) {
    // מקום = ציפור אחת, בלי לסמן כמה פעמים הייתי בו
    const icon = L.divIcon({
      className: '',
      html: `<div class="thv-bird"><img src="/phoenix-pin.png" alt=""></div>`,
      iconSize: [46, 46],
      iconAnchor: [23, 40],
      popupAnchor: [0, -36],
    });
    const popup = document.createElement('div');
    popup.dir = 'rtl';
    const b = document.createElement('b');
    b.textContent = p.name;
    const small = document.createElement('div');
    small.textContent = 'ביקרת כאן';
    popup.append(b, small);
    const m = L.marker([p.lat, p.lng], { icon, title: p.name, keyboard: true })
      .bindPopup(popup)
      .on('click', () => onSelect && onSelect(p.id))
      .addTo(layerRef.current);
    markersRef.current[p.id] = m;
  }

  function addGroup(L, g, zoom) {
    const map = mapRef.current;
    const n = g.items.length;
    const icon = L.divIcon({
      className: '',
      html: `<div class="thv-bird thv-group"><img src="/phoenix-pin.png" alt=""><b>${n}</b></div>`,
      iconSize: [58, 58],
      iconAnchor: [29, 50],
    });
    const bounds = L.latLngBounds(g.items.map((p) => [p.lat, p.lng]));
    L.marker(map.unproject(g.px, zoom), { icon, title: `${n} מקומות`, keyboard: true })
      .on('click', () => {
        const next = map.getBoundsZoom(bounds.pad(0.3));
        // אם גם בזום הכי גדול הם באותו מקום – מראים רשימה
        if (next <= zoom || zoom >= map.getMaxZoom()) {
          const box = document.createElement('div');
          box.dir = 'rtl';
          g.items.forEach((p) => {
            const row = document.createElement('div');
            row.textContent = `🐦 ${p.name}`;
            box.append(row);
          });
          L.popup().setLatLng(bounds.getCenter()).setContent(box).openOn(map);
        } else map.flyToBounds(bounds.pad(0.3), { duration: 0.6, maxZoom: 15 });
      })
      .addTo(layerRef.current);
  }

  useEffect(() => {
    import('leaflet').then((mod) => mapRef.current && draw(mod.default || mod, true));
  }, [places]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => mapRef.current?.invalidateSize(), 60);
    return () => clearTimeout(t);
  }, [full]);

  return (
    <div style={full ? { position: 'fixed', inset: 0, zIndex: 2500, background: '#fff' } : { position: 'relative' }}>
      <div ref={boxRef} className={`thv-game-map ${full ? '' : 'thv-map-box'}`} style={{ height: full ? '100%' : 380, borderRadius: full ? 0 : 28, overflow: 'hidden', zIndex: 0 }} />
      {/* מסגרת משחק: שמיים בפינות ועננים (לא חוסמים לחיצות) */}
      <div className="thv-map-frame" style={{ borderRadius: full ? 0 : 28 }} aria-hidden="true">
        <span className="thv-cloud" style={{ top: 14, left: 14 }} />
        <span className="thv-cloud" style={{ top: 22, right: 70, transform: 'scale(.7)' }} />
      </div>
      <div style={{ position: 'absolute', bottom: 26, right: 10, zIndex: 500, display: 'flex', gap: 8 }}>
        <button type="button" style={mapBtn} onClick={fitAllPlaces}>כל המפה</button>
        <button type="button" style={{ ...mapBtn, width: 40, padding: 0, fontSize: 18 }} onClick={() => setFull((v) => !v)} aria-label={full ? 'יציאה ממסך מלא' : 'מסך מלא'}>{full ? '✕' : '⛶'}</button>
      </div>
      <style>{`
        .thv-game-map { background: #bfe6f7; }
        .thv-map-frame {
          position: absolute; inset: 0; pointer-events: none; z-index: 400;
          box-shadow: inset 0 0 0 3px rgba(255,255,255,.9), inset 0 -6px 0 rgba(18,50,74,.12), inset 0 0 40px rgba(124,200,238,.55);
        }
        .thv-cloud {
          position: absolute; width: 64px; height: 22px; border-radius: 22px; background: #fff; opacity: .92;
          box-shadow: 16px -9px 0 -2px #fff, -13px -4px 0 -5px #f2f7fb, 0 4px 10px rgba(18,50,74,.12);
        }
        .thv-game-map .leaflet-control-zoom { border: 0; box-shadow: 0 3px 0 rgba(18,50,74,.18), 0 2px 8px rgba(0,0,0,.15); border-radius: 14px; overflow: hidden; margin: 70px 0 0 12px; }
        .thv-game-map .leaflet-control-zoom a { width: 40px; height: 40px; line-height: 40px; font-weight: 800; color: #037AA4; }
        .thv-game-map .leaflet-popup-content-wrapper { border-radius: 16px; box-shadow: 0 4px 0 rgba(18,50,74,.15), 0 6px 16px rgba(0,0,0,.18); }
        .thv-bird { position: relative; width: 46px; height: 46px; filter: drop-shadow(0 3px 2px rgba(0,0,0,.35)); animation: thvBob 2.6s ease-in-out infinite; }
        .thv-bird::after { content: ''; position: absolute; left: 50%; bottom: -3px; width: 26px; height: 8px; transform: translateX(-50%); border-radius: 50%; background: rgba(0,0,0,.22); z-index: -1; }
        @keyframes thvBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @media (prefers-reduced-motion: reduce) { .thv-bird { animation: none; } }
        .thv-bird img { width: 46px; height: 46px; object-fit: contain; display: block; }
        .thv-group { width: 58px; height: 58px; }
        .thv-group img { width: 58px !important; height: 58px !important; }
        .thv-group b {
          position: absolute; top: -6px; left: -6px; min-width: 26px; height: 26px; padding: 0 6px; box-sizing: border-box;
          border-radius: 13px; background: #F26B1D; color: #fff; font: 900 14px system-ui, sans-serif;
          display: flex; align-items: center; justify-content: center; border: 2px solid #fff; box-shadow: 0 2px 0 #C2520F;
        }
        .thv-bird span {
          position: absolute; top: -4px; left: -4px; min-width: 20px; height: 20px; padding: 0 5px; box-sizing: border-box;
          border-radius: 10px; background: #1f78a8; color: #fff; font: 800 12px system-ui, sans-serif;
          display: flex; align-items: center; justify-content: center; border: 2px solid #fff;
        }
        .leaflet-popup-content { font-family: system-ui, sans-serif; font-size: 14px; line-height: 1.5; margin: 10px 14px; }
      `}</style>
    </div>
  );
});

export default VisitedMap;

const mapBtn = { height: 40, background: '#fff', color: '#037AA4', border: 0, borderRadius: 14, padding: '0 14px', fontWeight: 800, fontSize: 13, boxShadow: '0 3px 0 rgba(18,50,74,.18), 0 2px 8px rgba(0,0,0,.15)', cursor: 'pointer', fontFamily: 'inherit' };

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
