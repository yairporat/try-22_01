'use client';

// מסלול ההליכה של תחנה, על מפה מלאה: השביל מהחניה (🅿️) אל המקום עצמו (הציפור),
// והמיקום שלי בזמן אמת (נקודה כחולה). "אליי" – מרכז את המפה עליי. השביל: מהמנהל (GPX) או מחושב לבד
import { useEffect, useRef, useState } from 'react';
import LocateButton from './LocateButton';
import { loadLib } from './VisitedMap';
import { addCartoonImages, cartoonStyle } from '../lib/cartoonMap';
import { formatMinutes } from '../lib/travel';
import { keepMapSized } from '../lib/mapSize';

export default function WalkMap({ stop, onClose }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const meRef = useRef(null);
  const [walk, setWalk] = useState(null); // null = טוען
  const [me, setMe] = useState(null);
  const [geoErr, setGeoErr] = useState(false);

  useEffect(() => {
    fetch(`/api/walk?id=${encodeURIComponent(stop.id)}`)
      .then((r) => r.json())
      .then((d) => setWalk(d.points?.length > 1 ? d : { points: [] }))
      .catch(() => setWalk({ points: [] }));
  }, [stop.id]);

  // המיקום שלי
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      () => setGeoErr(true),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // המפה והשביל
  useEffect(() => {
    if (!walk?.points?.length) return;
    let gone = false;
    let unsize;
    loadLib().then((lib) => {
      if (gone || mapRef.current) return;
      const line = walk.points.map(([la, ln]) => [ln, la]);
      const lngs = line.map((c) => c[0]);
      const lats = line.map((c) => c[1]);
      const map = new lib.Map({
        container: box.current,
        style: cartoonStyle(),
        bounds: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        fitBoundsOptions: { padding: 70, maxZoom: 17 },
        maxZoom: 19,
        dragRotate: false,
        attributionControl: { compact: true },
      });
      map.touchZoomRotate.disableRotation();
      mapRef.current = map;
      unsize = keepMapSized(map, box.current);
      map.on('styleimagemissing', () => addCartoonImages(map));
      map.on('load', () => {
        addCartoonImages(map);
        map.addSource('walk', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } });
        map.addLayer({ id: 'walk-case', type: 'line', source: 'walk', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 10 } });
        map.addLayer({ id: 'walk-line', type: 'line', source: 'walk', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#E8782A', 'line-width': 5, 'line-dasharray': [1.4, 1] } });
        const pin = (txt, bg) => {
          const el = document.createElement('div');
          el.style.cssText = `width:38px;height:38px;border-radius:50%;background:${bg};border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;color:#fff;font:800 17px Rubik,sans-serif`;
          el.innerHTML = txt;
          return el;
        };
        new lib.Marker({ element: pin('P', '#2E86DE') }).setLngLat(line[0]).addTo(map);
        // היעד: הציפור, מעל הנקודה
        const bird = document.createElement('img');
        bird.src = '/phoenix-pin-2.png';
        bird.alt = '';
        bird.style.cssText = 'width:64px;height:auto;filter:drop-shadow(0 4px 5px rgba(0,0,0,.35))';
        new lib.Marker({ element: bird, anchor: 'bottom' }).setLngLat(line[line.length - 1]).addTo(map);
        const dot = document.createElement('div');
        dot.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#1E88FF;border:3px solid #fff;box-shadow:0 0 0 6px rgba(30,136,255,.25)';
        meRef.current = new lib.Marker({ element: dot });
      });
    });
    return () => {
      gone = true;
      unsize?.();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [walk]);

  // מזיזים את הנקודה שלי
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !me || !meRef.current) return;
    meRef.current.setLngLat([me.lng, me.lat]);
    if (!meRef.current._map) meRef.current.addTo(map);
  }, [me]);

  const toMe = () => me && mapRef.current?.easeTo({ center: [me.lng, me.lat], zoom: Math.max(16, mapRef.current.getZoom()), duration: 500 });

  return (
    <div role="dialog" aria-modal="true" aria-label={`מסלול ההליכה אל ${stop.name}`} style={s.wrap} data-noswipe>
      <div ref={box} style={s.map} />
      <div style={s.top}>
        <button type="button" onClick={onClose} style={s.close} aria-label="סגירה">
          ✕
        </button>
        <div style={s.title}>
          <b>אל {stop.name}</b>
          {walk?.points?.length ? (
            <small>
              {walk.km >= 1 ? `${walk.km.toFixed(1)} ק״מ` : `${Math.round(walk.km * 1000)} מ׳`} · כ-{formatMinutes(walk.minutes)} הליכה
            </small>
          ) : null}
        </div>
      </div>
      {walk === null ? <p style={s.msg}>טוען את השביל...</p> : null}
      {walk && !walk.points.length ? (
        <p style={s.msg}>אין שביל הליכה מסומן למקום הזה. אפשר לנווט ישר לנקודה בכפתור &quot;ניווט לנקודה&quot;.</p>
      ) : null}
      {walk?.points?.length ? (
        <div style={s.bottom}>
          {geoErr ? <small style={{ color: '#B42318', flex: 1 }}>אין גישה למיקום – אפשר לאשר אותה בהגדרות הדפדפן</small> : <small style={{ flex: 1 }}>הנקודה הכחולה – אתם. P – החניה · הציפור – היעד</small>}
          <LocateButton onClick={toMe} label="מרכוז עליי" style={{ opacity: me ? 1 : 0.5 }} />
        </div>
      ) : null}
    </div>
  );
}

const s = {
  wrap: { position: 'fixed', inset: 0, zIndex: 3000, background: '#CDEA9A', direction: 'rtl', fontFamily: '"Rubik", system-ui, sans-serif' },
  map: { position: 'absolute', inset: 0 },
  top: { position: 'absolute', top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 12, right: 12, display: 'flex', gap: 8, alignItems: 'center', zIndex: 2 },
  close: { width: 46, height: 46, borderRadius: 16, border: '1.5px solid #E6DED2', background: '#fff', boxShadow: 'none', fontSize: 18, fontWeight: 900, cursor: 'pointer', color: '#1F2A33' },
  title: { flex: 1, display: 'grid', background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 16, padding: '7px 12px', color: '#1F2A33', fontSize: 15 },
  bottom: { position: 'absolute', left: 12, right: 12, bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 18, padding: '10px 12px', zIndex: 2, color: '#1F2A33' },
  me: { marginInlineStart: 'auto', border: 0, borderRadius: 14, background: '#E8782A', boxShadow: 'none', color: '#3B1C05', fontWeight: 900, padding: '10px 14px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' },
  msg: { position: 'absolute', top: '45%', left: 20, right: 20, textAlign: 'center', background: '#fff', borderRadius: 18, padding: 16, boxShadow: '0 6px 20px rgba(0,0,0,.15)', zIndex: 2, color: '#1F2A33' },
};
