'use client';

// כרטיס ההמלצה בתוך ההודעות "לא נמצאה הרפתקה" / "כבר הייתם בכל המקומות"
import { formatMinutes } from '../lib/travel';
import { T } from './Site';

export default function Suggestion({ title, change, meta, stops, totalMinutes }) {
  return (
    <div style={st.sugg}>
      <T k="nofit.suggestionLabel" as="p" style={st.suggLabel} />
      <p style={st.suggTitle}>{title}</p>
      {change ? <p style={st.suggChange}>{change}</p> : null}
      <p style={st.suggMeta}>
        {[meta, stops === 1 ? 'תחנה אחת' : `${stops} תחנות`, totalMinutes ? `כ-${formatMinutes(totalMinutes)} כולל נסיעות` : ''].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

// הקישור לפתיחת ההמלצה: בדיוק אותן תחנות, ונפתחת קודם בהצצה (בלי לחשוף את המקומות). params – הבחירות של המשתמש
export function suggestionHref(sug, params) {
  const q = new URLSearchParams({ stops: sug.stopIds.join(','), title: sug.title || '', region: sug.region || '', teaser: '1' });
  if (sug.canAddMore) q.set('hint', '1'); // "אפשר להוסיף תחנה נוספת"
  if (sug.style) q.set('style', sug.style);
  if (sug.duration) q.set('duration', sug.duration);
  if (sug.depart || params.get('depart')) q.set('depart', sug.depart || params.get('depart'));
  if (sug.date || params.get('date')) q.set('date', sug.date || params.get('date'));
  // נקודת סיום אחרת – ממשיכים איתה, חוץ מהמלצה שהיא הלוך וחזור
  if (!sug.roundTrip) for (const k of ['elat', 'elng', 'elabel']) if (params.get(k)) q.set(k, params.get(k));
  return `/adventure?${q.toString()}`;
}

const st = {
  sugg: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: 14, display: 'grid', gap: 4, textAlign: 'center' },
  suggLabel: { margin: 0, fontSize: 15, fontWeight: 700, color: '#B4561B' },
  suggTitle: { margin: 0, fontSize: 17, fontWeight: 800 },
  suggChange: { margin: 0, fontSize: 15, fontWeight: 600, color: '#B4561B', lineHeight: 1.5 },
  suggMeta: { margin: 0, fontSize: 15, color: '#6B6157', lineHeight: 1.5 },
};
