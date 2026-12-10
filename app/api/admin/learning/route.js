// למנהל: מה האפליקציה למדה מהמשוב – אילו מקומות ושילובים מקבלים עדיפות ואילו פחות
import { requireAdmin } from '../../../../lib/admin';
import { getLearning } from '../../../../lib/learning';
import { loadPlaces } from '../../../../lib/places';
import { safeError } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const places = await loadPlaces({ includeHidden: true });
    const name = new Map(places.map((p) => [p.id, p.name]));
    const L = await getLearning(places);
    const list = (m, label) => Object.entries(m || {}).map(([k, v]) => ({ key: k, label: label(k), bonus: v.bonus, n: v.n }));
    return Response.json({
      places: list(L.places, (k) => name.get(k) || k),
      pairs: list(L.pairs, (k) => k.split('|').map((id) => name.get(id) || id).join(' + ')),
      combos: list(L.combos, (k) => k.replace(/\+/g, ' + ')),
      far: list(L.far, (k) => name.get(k) || k),
    });
  } catch (e) {
    return Response.json({ error: safeError(e) }, { status: 500 });
  }
}
