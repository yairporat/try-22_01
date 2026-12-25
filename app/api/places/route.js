import { loadPlaces } from '../../../lib/places';
import { loadTextOverrides } from '../../../lib/content';
import { mapsLinkFor } from '../../../lib/sheet';

export const dynamic = 'force-dynamic';

// רשימת ההרפתקאות המומלצות למסך הבית. עם ?all=1 – כל המקומות (למפה)
export async function GET(request) {
  try {
    // שתי הקריאות למסד הנתונים במקביל, ולא אחת אחרי השנייה
    const forQuest = request.nextUrl.searchParams.get('ids');
    const [places, texts] = await Promise.all([loadPlaces(), forQuest ? loadTextOverrides().catch(() => ({})) : null]);
    // פרטים מלאים על מקום אחד (?id=...), למשל כשחוזרים למקום שביקרתי בו
    const id = request.nextUrl.searchParams.get('id');
    if (id) {
      const p = places.find((x) => x.id === id);
      if (!p) return Response.json({ error: 'המקום הזה כבר לא זמין' }, { status: 404 });
      return Response.json({ ...p, mapsLink: mapsLinkFor(p) });
    }
    // ?ids=a,b,c – פרטים מלאים של מקומות המסע. כולל מקומות מוסתרים – אבל רק אם הם במסע
    const ids = forQuest;
    if (ids) {
      const want = ids.split(',').slice(0, 30);
      let questIds = [];
      try {
        questIds = JSON.parse(texts['quest.places'] || '[]');
      } catch {}
      const all = await loadPlaces({ includeHidden: true });
      return Response.json(
        want
          .map((id) => (places.find((p) => p.id === id) || (questIds.includes(id) ? all.find((p) => p.id === id) : null)))
          .filter(Boolean)
          .map((p) => ({
            id: p.id,
            name: p.name,
            region: p.region,
            type: p.type,
            difficulty: p.difficulty,
            image: p.image || '',
            gallery: p.gallery || [],
            description: p.description || '',
            directions: p.directions || '',
            parking: p.parking || '',
            equipment: p.equipment || '',
            season: p.season || '',
            hours: p.hours || '',
            tips: p.tips || '',
            notes: p.notes || '',
            lat: p.lat,
            lng: p.lng,
            spotLat: p.spotLat,
            spotLng: p.spotLng,
            spotLink: p.spotLink || '',
            atCar: !!p.atCar,
            mapsLink: mapsLinkFor(p),
            radius: p.radius || null,
            visitMinutes: p.visitMinutes,
          })),
      );
    }
    if (request.nextUrl.searchParams.get('all')) {
      return Response.json(places.map((p) => ({ id: p.id, name: p.name, region: p.region, type: p.type, image: p.image || '' })));
    }
    return Response.json(
      places.filter((p) => p.recommended).map((p) => ({ id: p.id, name: p.name, image: p.image || '', region: p.region, type: p.type })),
    );
  } catch {
    return Response.json([]);
  }
}
