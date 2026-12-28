// הדרך בכבישים בין התחנות, לציור על המפה. מגיעה עם ההרפתקה; אם היא חסרה או לא מתאימה
// (הרפתקה שבנו לבד, תחנה שנוספה או הוחלפה, או שהשרת לא הצליח באותו רגע) – מבקשים אותה כאן.
import { useEffect, useState } from 'react';
import { hasCoords } from './travel';

const kmBetween = (a, b) => {
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

// הדרך מתאימה רק אם היא עוברת ליד כל התחנות לפי הסדר (אחרת היא של ההרפתקה לפני שינוי)
export function routeFits(route, stops) {
  if (!route || route.length < 3) return false;
  let at = 0;
  return stops.every((s) => {
    while (at < route.length && kmBetween(route[at], [s.lat, s.lng]) >= 3) at++;
    return at < route.length;
  });
}

const found = new Map(); // נקודות → קו, כל עוד האפליקציה פתוחה
const RETRY = [0, 2500, 9000, 30000];

// מחזיר { line, failed }: line = [[lat, lng], ...] או null. failed – ניסינו ולא הצלחנו (אפשר להראות קו משוער)
export function useRoadLine({ route, stops, origin, end, onLine }) {
  const pts = [...(hasCoords(origin) ? [origin] : []), ...stops, ...(hasCoords(origin) && hasCoords(end) ? [end] : [])];
  const fits = routeFits(route, stops);
  const key = fits || pts.length < 2 ? '' : pts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');
  const [got, setGot] = useState(null); // { key, line } – line null = נכשל

  useEffect(() => {
    if (!key) return undefined;
    if (found.has(key)) {
      setGot({ key, line: found.get(key) });
      return undefined;
    }
    let off = false;
    let timer;
    let n = 0;
    const ask = async () => {
      try {
        const points = key.split(';').map((x) => x.split(',').map(Number));
        const r = await fetch('/api/route-line', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ points }) });
        const { line } = await r.json();
        if (!line || line.length < 3) throw new Error('no line');
        found.set(key, line);
        if (off) return;
        setGot({ key, line });
        onLine?.(line);
      } catch {
        if (off) return;
        n += 1;
        if (n >= 2) setGot({ key, line: null });
        if (n < RETRY.length) timer = setTimeout(ask, RETRY[n]);
      }
    };
    const online = () => {
      n = 0;
      clearTimeout(timer);
      ask();
    };
    ask();
    window.addEventListener('online', online);
    return () => {
      off = true;
      clearTimeout(timer);
      window.removeEventListener('online', online);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fits) return { line: route, failed: false };
  const mine = key && got?.key === key ? got : null;
  return { line: mine?.line || null, failed: !!mine && !mine.line };
}
