import Icon from './Icon';

// הערה בהרפתקה שנכנסת לחושך (dark: 'in') או מסתיימת קרוב לשקיעה ('near'). מחושב בשרת, לפי זמני התחנות
export default function NightNote({ dark, sunset }) {
  if (!dark) return null;
  return (
    <p role="note" style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'flex-start', background: '#FFF4EA', border: '1.5px solid #F1C79B', borderRadius: 16, padding: '10px 12px', fontSize: 14, lineHeight: 1.45, color: '#1F2A33' }}>
      <Icon name="clock" size={20} style={{ color: '#B4561B', flex: 'none', marginTop: 1 }} />
      <span>
        <b>שימו לב: ההרפתקה {dark === 'in' ? 'נכנסת לחושך' : 'עלולה להיכנס לחושך'}.</b> השקיעה ב-{sunset}. בטוחים שמתאים לכם? קחו פנס, ואל תצאו לבד.
      </span>
    </p>
  );
}
