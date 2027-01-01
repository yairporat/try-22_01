'use client';

// כפתור "חזרה" אחד לכל האפליקציה: אותה צורה, אותו גודל, תמיד ראשון בשורה העליונה (למעלה מימין).
// label – לקורא מסך, לאן חוזרים (למשל "חזרה לרשימת התחנות"). הכיתוב עצמו תמיד "חזרה".
export default function BackButton({ onClick, label = 'חזרה', style }) {
  return (
    <button type="button" className="thv-back" style={{ ...s, ...style }} onClick={onClick} aria-label={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#B4561B" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 5l7 7-7 7" />
      </svg>
      חזרה
    </button>
  );
}

const s = {
  display: 'inline-flex',
  alignItems: 'center',
  justifySelf: 'start',
  alignSelf: 'flex-start',
  flex: '0 0 auto',
  gap: 4,
  minHeight: 44,
  padding: '0 10px 0 16px',
  border: '1.5px solid #E6DED2',
  borderRadius: 999,
  background: '#fff',
  color: '#1F2A33',
  fontFamily: 'inherit',
  fontSize: 15,
  fontWeight: 700,
  lineHeight: 1,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
};
