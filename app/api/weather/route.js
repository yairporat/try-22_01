// התחזית לתחנות של הרפתקה: ?ids=a,b&date=2027-01-02&depart=10:00&minutes=300
import { loadPlaces } from '../../../lib/places';
import { departureOn } from '../../../lib/traffic';
import { weatherFor, weatherSummary } from '../../../lib/weather';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const q = request.nextUrl.searchParams;
  const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 10);
  try {
    const stops = (await loadPlaces()).filter((p) => ids.includes(p.id));
    const at = departureOn(q.get('date'), q.get('depart')).toISOString();
    const weather = stops.length ? weatherSummary(stops, await weatherFor(stops, at, Number(q.get('minutes')) || 480)) : null;
    // לאיזה יום התחזית (הרפתקה שמורה – היום, או מחר אם שעת היציאה כבר עברה)
    if (weather) weather.day = new Date(at).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric' });
    return Response.json({ weather });
  } catch {
    return Response.json({ weather: null });
  }
}
