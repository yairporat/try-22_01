import Icon from './Icon';

// תזכורת בטיחות להרפתקה שבחרו לצאת אליה בחושך
export default function NightNote() {
  return (
    <p role="note" style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'flex-start', background: '#FFF4EA', border: '1.5px solid #F1C79B', borderRadius: 16, padding: '12px 14px', fontSize: 15, lineHeight: 1.5, color: '#1F2A33' }}>
      <Icon name="clock" size={20} style={{ color: '#B4561B', flex: 'none', marginTop: 2 }} />
      <span><b>יוצאים בחושך.</b> קחו פנס וטלפון טעון, אל תצאו לבד, ואל תיכנסו למים או תתקרבו למצוקים.</span>
    </p>
  );
}
