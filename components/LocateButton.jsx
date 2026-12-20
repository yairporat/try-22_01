'use client';

// כפתור "מרכוז" עגול למפות: רקע קרם, אייקון כוונת בכתום – באותו סגנון בכל המפות
import Icon from './Icon';

export default function LocateButton({ onClick, label = 'מרכוז המפה', style }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} style={{ ...st, ...style }}>
      <Icon name="locate" size={24} stroke={2.4} />
    </button>
  );
}

const st = {
  width: 48,
  height: 48,
  borderRadius: '50%',
  border: '1.5px solid #E6DED2',
  background: '#FFFBF4',
  color: '#E8782A',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  cursor: 'pointer',
  boxShadow: '0 4px 12px rgba(31,42,51,.16)',
  flex: '0 0 auto',
};
