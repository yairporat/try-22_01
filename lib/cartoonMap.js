// מפה מאוירת בסגנון "מפת הרפתקאות" (כמו בציור): ים טורקיז עם חוף בהיר, יבשה ירוקה, יערות עם עצים מצוירים,
// מדבר בצבע חול, הרים מצוירים עם שלג, נהרות כחולים, ודרכים מקווקוות.
// כשמתקרבים – מתווספים הפרטים: כבישים אמיתיים, שבילים, שמות יישובים, מקומות ובניינים.
// הנתונים: OpenFreeMap (OpenStreetMap) – חינם, בלי מפתח ובלי הגבלה. העיצוב והאיורים – שלנו.

import { REGION_SHAPES } from './regions';

const NAME = ['coalesce', ['get', 'name:he'], ['get', 'name']];
const FONT = ['Noto Sans Bold'];
const FONT_R = ['Noto Sans Regular'];
const z = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];

// אזור המדבר (הנגב, הערבה, מדבר יהודה) – בצבע חול. מהקווים המשוערים של האזורים
function desertGeoJSON() {
  const ring = (pts) => [...pts.map(([lat, lng]) => [lng, lat]), [pts[0][1], pts[0][0]]];
  return {
    type: 'FeatureCollection',
    features: ['הנגב', 'הערבה', 'ים המלח ומדבר יהודה']
      .filter((r) => REGION_SHAPES[r])
      .map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(REGION_SHAPES[r])] } })),
  };
}

export function cartoonStyle() {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenFreeMap · © OpenStreetMap' },
      desert: { type: 'geojson', data: desertGeoJSON() },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': '#CDEA9A' } },
      { id: 'desert', type: 'fill', source: 'desert', paint: { 'fill-color': '#F3CB86', 'fill-opacity': z(5, 0.95, 12, 0.55) } },
      { id: 'farm', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['farmland', 'grass']]], paint: { 'fill-color': '#BEE38A', 'fill-opacity': 0.7 } },
      { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['sand', 'rock']]], paint: { 'fill-color': '#F1C27A', 'fill-opacity': 0.8 } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#A6DB7E', 'fill-opacity': 0.6 } },
      // יערות: ירוק כהה עם עצים מצוירים
      { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#86C96B' } },
      { id: 'wood-trees', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 8, filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-pattern': 'thv-trees' } },
      { id: 'town', type: 'fill', source: 'omt', 'source-layer': 'landuse', minzoom: 10, filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood', 'commercial', 'industrial']]], paint: { 'fill-color': '#EFE6C8', 'fill-opacity': z(10, 0.4, 14, 0.8) } },
      // ים ואגמים: טורקיז, עם פס חוף בהיר
      { id: 'coast-glow', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': '#A7E4DC', 'line-width': z(5, 4, 10, 10, 14, 16), 'line-blur': 2 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#5DC2CB' } },
      { id: 'beach', type: 'line', source: 'omt', 'source-layer': 'water', minzoom: 7, paint: { 'line-color': '#F6DDA6', 'line-width': z(7, 1.5, 12, 3) } },
      { id: 'rivers', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#4DB8C6', 'line-width': z(6, 1, 10, 2.5, 14, 5) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'buildings', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#E3D3AE', 'fill-outline-color': '#CDBB91' } },
      // מסילות: קו מקווקו כהה
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 8, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': '#7E7464', 'line-width': z(8, 1, 14, 2.5), 'line-dasharray': [1, 1] } },
      // מרחוק: הכבישים הראשיים כדרכים מקווקוות, כמו במפת אוצר
      { id: 'trails-far', type: 'line', source: 'omt', 'source-layer': 'transportation', maxzoom: 11, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]], paint: { 'line-color': '#8E8566', 'line-width': z(6, 1, 10, 2), 'line-dasharray': [2, 1.6], 'line-opacity': 0.8 }, layout: { 'line-cap': 'round' } },
      // מקרוב: כבישים אמיתיים (לבן עם שוליים), ושבילים מקווקווים
      { id: 'road-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]], paint: { 'line-color': '#C9B98C', 'line-width': z(11, 2, 16, 12) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]], paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#FFD98A', '#FFFDF4'], 'line-width': z(11, 1, 16, 9) }, layout: { 'line-cap': 'round', 'line-join': 'round' } },
      { id: 'paths', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: ['in', ['get', 'class'], ['literal', ['path', 'track']]], paint: { 'line-color': '#9A6B3C', 'line-width': z(12, 1, 16, 2.5), 'line-dasharray': [2, 1.5] }, layout: { 'line-cap': 'round' } },
      // הרים מצוירים עם שלג
      {
        id: 'peaks',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'mountain_peak',
        minzoom: 7,
        filter: ['<=', ['coalesce', ['get', 'rank'], 9], 3],
        layout: {
          'icon-image': 'thv-mountain',
          'icon-size': z(7, 0.45, 11, 0.8, 14, 1),
          'icon-allow-overlap': false,
          'text-field': ['step', ['zoom'], '', 11, NAME],
          'text-font': FONT_R,
          'text-size': 12,
          'text-offset': [0, 1.4],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': '#5A4A2E', 'text-halo-color': '#FFFBEA', 'text-halo-width': 1.6 },
      },
      // שמות: ים, יישובים (מרחוק רק ערים), כבישים ומקומות – מקרוב
      { id: 'water-names', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 7, layout: { 'text-field': NAME, 'text-font': FONT_R, 'text-size': z(7, 11, 12, 15), 'text-letter-spacing': 0.1 }, paint: { 'text-color': '#1F7D8A', 'text-halo-color': '#BDEDEA', 'text-halo-width': 1.2 } },
      { id: 'road-names', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13, layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': FONT_R, 'text-size': 11 }, paint: { 'text-color': '#6B5A3A', 'text-halo-color': '#FFFDF4', 'text-halo-width': 1.5 } },
      { id: 'pois', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 14, filter: ['<=', ['coalesce', ['get', 'rank'], 99], 20], layout: { 'text-field': NAME, 'text-font': FONT_R, 'text-size': 11, 'text-max-width': 8 }, paint: { 'text-color': '#7A4E1E', 'text-halo-color': '#FFFBEA', 'text-halo-width': 1.5 } },
      {
        id: 'places',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village']]],
        layout: {
          'text-field': NAME,
          'text-font': FONT,
          // (הזום חייב להיות בחוץ – אחרת כל העיצוב נפסל והמפה לא מופיעה)
          'text-size': z(6, ['match', ['get', 'class'], 'city', 12, 'town', 10, 10], 12, ['match', ['get', 'class'], 'city', 18, 'town', 14, 12], 15, ['match', ['get', 'class'], 'city', 20, 'town', 16, 14]),
          'text-max-width': 8,
          'symbol-sort-key': ['match', ['get', 'class'], 'city', 1, 'town', 2, 3],
        },
        paint: {
          'text-color': '#3B3426',
          'text-halo-color': '#FFFBEA',
          'text-halo-width': 2,
          // מרחוק – רק ערים; עיירות מזום 9, כפרים מזום 11
          'text-opacity': ['step', ['zoom'], ['match', ['get', 'class'], 'city', 1, 0], 9, ['match', ['get', 'class'], 'village', 0, 1], 11, 1],
        },
      },
      // האזור שמסומן (כשלוחצים על אזור ברשימה)
    ],
  };
}

// האיורים (מצוירים בקוד, כדי שלא יהיה צריך קבצים): עצים לדוגמת היער, והר עם שלג
function canvas(w, h, draw) {
  const r = 2;
  const c = document.createElement('canvas');
  c.width = w * r;
  c.height = h * r;
  const x = c.getContext('2d');
  x.scale(r, r);
  draw(x);
  return { width: c.width, height: c.height, data: new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer) };
}
function pine(x, cx, by, s, a, b) {
  x.fillStyle = '#7A5230';
  x.fillRect(cx - 1.2 * s, by - 4 * s, 2.4 * s, 4 * s);
  x.fillStyle = a;
  x.beginPath();
  x.moveTo(cx, by - 20 * s);
  x.lineTo(cx + 7 * s, by - 4 * s);
  x.lineTo(cx - 7 * s, by - 4 * s);
  x.closePath();
  x.fill();
  x.fillStyle = b; // צד מוצל
  x.beginPath();
  x.moveTo(cx, by - 20 * s);
  x.lineTo(cx + 7 * s, by - 4 * s);
  x.lineTo(cx, by - 4 * s);
  x.closePath();
  x.fill();
}
function round(x, cx, by, s) {
  x.fillStyle = '#7A5230';
  x.fillRect(cx - 1.2 * s, by - 6 * s, 2.4 * s, 6 * s);
  x.fillStyle = '#4E9E46';
  x.beginPath();
  x.arc(cx, by - 11 * s, 6.5 * s, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#6DBA55';
  x.beginPath();
  x.arc(cx - 1.8 * s, by - 12.5 * s, 4 * s, 0, Math.PI * 2);
  x.fill();
}

export function addCartoonImages(map) {
  if (!map.hasImage('thv-trees'))
    map.addImage(
      'thv-trees',
      canvas(48, 48, (x) => {
        pine(x, 12, 22, 1, '#3F8F43', '#2F7537');
        round(x, 34, 22, 0.9);
        pine(x, 24, 46, 1.05, '#4C9E48', '#357F3A');
        round(x, 4, 46, 0.8);
        round(x, 46, 46, 0.8);
      }),
      { pixelRatio: 2 },
    );
  if (!map.hasImage('thv-mountain'))
    map.addImage(
      'thv-mountain',
      canvas(56, 40, (x) => {
        const m = (cx, w, h, a, b) => {
          x.fillStyle = a;
          x.beginPath();
          x.moveTo(cx - w, 38);
          x.lineTo(cx, 38 - h);
          x.lineTo(cx + w, 38);
          x.closePath();
          x.fill();
          x.fillStyle = b; // צד מוצל
          x.beginPath();
          x.moveTo(cx, 38 - h);
          x.lineTo(cx + w, 38);
          x.lineTo(cx, 38);
          x.closePath();
          x.fill();
          x.fillStyle = '#FFFFFF'; // שלג
          x.beginPath();
          x.moveTo(cx, 38 - h);
          x.lineTo(cx + w * 0.28, 38 - h * 0.72);
          x.lineTo(cx + w * 0.1, 38 - h * 0.66);
          x.lineTo(cx - w * 0.08, 38 - h * 0.74);
          x.lineTo(cx - w * 0.28, 38 - h * 0.7);
          x.closePath();
          x.fill();
        };
        m(18, 15, 26, '#7FA36A', '#5F8650');
        m(36, 19, 36, '#6E9461', '#557A4C');
      }),
      { pixelRatio: 2 },
    );
}
