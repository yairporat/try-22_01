'use client';

// חלון הודעה אחיד לאפליקציה: אותו גופן, אותם גדלים ואותם כפתורים בכל ההודעות
// full – ההודעה היא המסך עצמו: רקע מלא, בלי שום דבר מאחוריה, עד שבוחרים.
// onClose – רק להודעות שלא חייבים להחליט בהן: לחיצה מחוץ לחלון סוגרת. action.close – הכפתור ש-Escape לוחץ עליו (ביטול).
// ("לא נמצאה הרפתקה", "כבר הייתם בכל המקומות" וכו'). actions: [{ label, onClick, soft, danger, disabled }]
import Icon from './Icon';
import { BTN, BTN_SOFT } from '../lib/ui';

export default function MessageBox({ icon = 'map', title, children, actions = [], label, full = false, onClose }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={label} onClick={onClose ? (e) => e.target === e.currentTarget && onClose() : undefined} style={full ? { ...st.back, background: '#FBF8F3' } : st.back}>
      <div style={full ? { ...st.sheet, background: '#fff', border: '1.5px solid #E6DED2', padding: '24px 18px 18px' } : st.sheet}>
        <span style={st.icon} aria-hidden="true">
          <Icon name={icon} size={34} />
        </span>
        <h2 style={st.title}>{title}</h2>
        {children}
        {actions.filter(Boolean).map((a) => (
          <button key={a.label} type="button" data-close={a.close ? '' : undefined} disabled={a.disabled} style={{ ...(a.soft ? BTN_SOFT : BTN), ...(a.danger ? { background: '#B42318' } : null), ...(a.disabled ? { opacity: 0.55 } : null) }} onClick={a.onClick}>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const st = {
  back: { position: 'fixed', inset: 0, background: 'rgba(31,42,51,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000, padding: 18, fontFamily: '"Rubik", system-ui, sans-serif' },
  sheet: { background: '#FBF8F3', borderRadius: 22, padding: '20px 16px 16px', width: '100%', maxWidth: 420, maxHeight: '88dvh', overflowY: 'auto', display: 'grid', gap: 12, direction: 'rtl', boxSizing: 'border-box', color: '#1F2A33' },
  icon: { width: 64, height: 64, borderRadius: '50%', background: '#FFF0DF', color: '#E8782A', display: 'flex', alignItems: 'center', justifyContent: 'center', justifySelf: 'center' },
  title: { margin: 0, fontSize: 20, fontWeight: 800, textAlign: 'center', lineHeight: 1.35, fontFamily: 'inherit', color: '#1F2A33' },
};
export const MSG_TEXT = { margin: 0, textAlign: 'center', color: '#6B6157', lineHeight: 1.5, fontSize: 15, fontFamily: 'inherit' };
