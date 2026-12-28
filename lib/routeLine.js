// קו המסלול בכבישים (מנקודת היציאה ודרך כל התחנות) – לציור על המפה. צד השרת. עד ~400 נקודות, או null
import { hasCoords } from './travel';
import { roadPath } from './liveRoutes';
import { routeThrough } from './waystops';

export async function routeLine(origin, stops, end = null) {
  const pts = [...(hasCoords(origin) ? [origin] : []), ...stops.filter(hasCoords), ...(hasCoords(origin) && hasCoords(end) ? [end] : [])];
  if (pts.length < 2) return null;
  let line = null;
  try {
    line = (await routeThrough(pts)).line;
  } catch {}
  if (!line?.length) line = await roadPath(pts); // השירות הראשון לא ענה – שירות אחר
  if (!line?.length) return null;
  const step = Math.max(1, Math.ceil(line.length / 400));
  return line.filter((_, i) => i % step === 0 || i === line.length - 1).map((p) => [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lng * 1e5) / 1e5]);
}
