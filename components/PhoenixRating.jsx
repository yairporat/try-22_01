'use client';

// דירוג בחמישה פניקסים + שדה הערות. משמש אחרי כל תחנה ובסוף ההרפתקה.

import { useState } from 'react';

const LABELS = ['', 'לא נהניתי', 'היה בסדר', 'טוב', 'מאוד טוב', 'מושלם!'];

// share: מציג "לשתף עם כל המטיילים" (מסומן כברירת מחדל) – ההמלצה תופיע לכולם בעמוד המקום
export default function PhoenixRating({ title, placeholder = 'מה אהבתם? מה היה כדאי לשפר?', submitLabel = 'שמירה', skipLabel = 'דלג', onSubmit, onSkip, busy = false, share = false }) {
  const [rating, setRating] = useState(0);
  const [shared, setShared] = useState(true);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState('');
  const shown = hover || rating;
  return (
    <div style={s.box}>
      {title ? <h2 style={s.title}>{title}</h2> : null}
      <div style={s.row} role="radiogroup" aria-label="דירוג" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} מתוך 5`} onClick={() => setRating(n)} onMouseEnter={() => setHover(n)} style={s.bird}>
            <img
              src="/phoenix-pin-2.png"
              alt=""
              style={{ width: 44, height: 44, objectFit: 'contain', display: 'block', filter: n <= shown ? 'none' : 'grayscale(1)', opacity: n <= shown ? 1 : 0.3, transform: n <= shown ? 'scale(1.08)' : 'scale(.92)', transition: 'transform .15s, opacity .15s' }}
            />
          </button>
        ))}
      </div>
      <p style={s.label}>{LABELS[shown] || 'בחרו דירוג'}</p>
      <label style={s.cl}>
        {share ? 'המלצה למטיילים אחרים (לא חובה)' : 'הערות וביקורת (לא חובה)'}
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} placeholder={placeholder} style={s.ta} />
      </label>
      {share && text.trim() ? (
        <label style={s.share}>
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          להציג את ההמלצה לכל המטיילים (עם השם הפרטי שלי)
        </label>
      ) : null}
      <div style={onSkip ? s.actions : s.actionsOne}>
        <button type="button" style={{ ...s.save, opacity: rating && !busy ? 1 : 0.45 }} disabled={!rating || busy} onClick={() => onSubmit({ rating, review: text.trim(), share: share ? shared : false })}>
          {busy ? 'שומרים...' : submitLabel}
        </button>
        {onSkip ? (
          <button type="button" style={s.skip} disabled={busy} onClick={onSkip}>
            {skipLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

const s = {
  box: { display: 'grid', gap: 8 },
  title: { margin: 0, fontSize: 20, fontWeight: 700, textAlign: 'center' },
  row: { display: 'flex', direction: 'ltr', justifyContent: 'center', gap: 2 },
  bird: { background: 'none', border: 0, padding: 2, cursor: 'pointer', borderRadius: 12 },
  label: { margin: 0, textAlign: 'center', color: '#6B6157', fontSize: 15, minHeight: 20 },
  cl: { display: 'grid', gap: 4, fontSize: 13, fontWeight: 600, color: '#1F2A33' },
  ta: { font: 'inherit', fontSize: 15, fontWeight: 400, padding: 12, borderRadius: 12, border: '1px solid #E6DED2', resize: 'vertical', width: '100%', boxSizing: 'border-box', color: '#1F2A33' },
  share: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#1F2A33', cursor: 'pointer' },
  actions: { display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8, marginTop: 4 },
  actionsOne: { display: 'grid', gridTemplateColumns: '1fr', marginTop: 4 }, // כפתור אחד – לכל הרוחב, באמצע
  save: { width: '100%', border: 0, borderRadius: 14, padding: '13px 0', fontSize: 17, fontWeight: 700, background: '#E8782A', color: '#3B1C05', cursor: 'pointer', boxShadow: 'none', fontFamily: 'inherit' },
  skip: { border: '1px solid #E6DED2', borderRadius: 999, background: '#fff', color: '#1F2A33', fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' },
};
