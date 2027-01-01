// המלצה על עוד עצירה: מה מחכה שם – ורק בסוף כמה נסיעה או סטייה מהדרך זה.
// having: סוגי התחנות שכבר יש בהרפתקה (כדי להגיד כשהמקום מוסיף משהו אחר)
import { formatMinutes } from '../lib/travel';
import Icon from './Icon';

const LEVEL = { קל: 'קל', בינוני: 'קצת מזיעים', מאתגר: 'מאתגר' };

export default function StopPitch({ stop: w, having = [], drive = '', size = 14 }) {
  const facts = [w.type, LEVEL[w.difficulty], w.visitMinutes ? `ביקור של ${formatMinutes(w.visitMinutes)}` : ''].filter(Boolean).join(' · ');
  const about = (w.description || '').trim();
  const fresh = !about && w.type && having.length && !having.includes(w.type);
  return (
    <span style={{ display: 'grid', gap: 3, fontSize: size, lineHeight: 1.45, color: '#1F2A33' }}>
      <span>{facts}</span>
      {about ? <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{about}</span> : null}
      {fresh ? <span>עוד לא היה לכם {w.type} בהרפתקה הזו</span> : null}
      {drive ? (
        <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#6B6157' }}>
          <Icon name="car" size={16} style={{ flexShrink: 0 }} />
          {drive}
        </span>
      ) : null}
    </span>
  );
}

// כמה הדרך מתארכת בגלל הנסיעה בלבד (בלי זמן הביקור)
export const detourText = (w) => {
  const m = Number.isFinite(w.detourMinutes) ? w.detourMinutes : w.extraMinutes ? w.extraMinutes - (w.visitMinutes || 0) : null;
  return m === null ? '' : m <= 2 ? 'ממש על הדרך' : `סטייה של כ-${formatMinutes(m)} מהדרך`;
};
