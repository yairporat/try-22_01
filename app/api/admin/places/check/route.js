// בדיקת מיקום לפני ששומרים מקום. POST { id?, name, location, spotLocation } →
// { at, spot, region, near } – הקואורדינטות מהקישורים, האזור לפי המיקום, ומקומות קיימים שנראים כמו אותו מקום
import { requireAdmin } from '../../../../../lib/admin';
import { loadPlaces } from '../../../../../lib/places';
import { regionOf } from '../../../../../lib/regions';
import { isUrl, parseLatLng, resolveShortLink } from '../../../../../lib/sheet';
import { airKm, hasCoords } from '../../../../../lib/travel';

export const dynamic = 'force-dynamic';

const NEAR_M = 200; // שני מקומות קרובים מזה – אולי אותו מקום
const find = async (v) => {
  const s = String(v || '').trim().slice(0, 1000);
  if (!s) return null;
  return parseLatLng(s) || (isUrl(s) ? await resolveShortLink(s) : null);
};
const key = (s) => String(s || '').replace(/[^א-תa-z0-9]/gi, '').toLowerCase();

export async function POST(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const b = await request.json();
    const [at, spot, places] = await Promise.all([find(b.location), find(b.spotLocation), loadPlaces({ includeHidden: true })]);
    const mine = [at, spot].filter(Boolean);
    const near = places
      .filter((p) => p.id !== b.id)
      .map((p) => {
        const theirs = [p, { lat: p.spotLat, lng: p.spotLng }].filter(hasCoords);
        const meters = Math.min(Infinity, ...mine.flatMap((m) => theirs.map((t) => airKm(m, t) * 1000)));
        return { id: p.id, name: p.name, region: p.region, hidden: !!p.hidden, sameName: !!key(b.name) && key(b.name) === key(p.name), meters: Number.isFinite(meters) ? Math.round(meters) : null };
      })
      .filter((p) => p.sameName || (p.meters !== null && p.meters <= NEAR_M))
      .sort((x, y) => (x.meters ?? 1e9) - (y.meters ?? 1e9))
      .slice(0, 4);
    const base = at || spot;
    return Response.json({ at, spot, region: base ? regionOf({ name: b.name, ...base }) : null, near });
  } catch {
    return Response.json({ error: 'בדיקת המיקום נכשלה' }, { status: 400 });
  }
}
