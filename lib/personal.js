// ההרפתקאות האישיות ששלחו לי (צד המשתמש)
import { loadVisited } from './visited.js';

let loading = null;
export function loadPersonal() {
  if (!loading) {
    loading = fetch('/api/personal', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        // הרפתקה שכבר הייתי בכל התחנות שלה – לא מציגים
        const seen = loadVisited();
        return (d.list || []).filter((x) => !x.stops.every((id) => seen[id]));
      })
      .catch(() => [])
      .finally(() => setTimeout(() => (loading = null), 5000)); // החלון והמסך – אותה בקשה
  }
  return loading;
}

export const markPersonal = (id, action) =>
  fetch('/api/personal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }), keepalive: true }).catch(() => {});

export const personalHref = (x) => `/adventure?stops=${x.stops.map(encodeURIComponent).join(',')}&title=${encodeURIComponent(x.title)}&personal=${encodeURIComponent(x.id)}`;
export const personalMeta = (x) => `${x.stops.length} ${x.stops.length === 1 ? 'תחנה' : 'תחנות'} · ${x.regions.join(' ו')}`;
