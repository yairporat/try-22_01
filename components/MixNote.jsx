import Icon from './Icon';

// הערה בהרפתקה שמשלבת מקומות מאזורים סמוכים, כי באזור אחד לא היה מספיק (lib/blend.js)
export default function MixNote({ regions }) {
  if (!(regions?.length > 1)) return null;
  return (
    <p role="note" style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'center', background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 16, padding: '9px 12px', fontSize: 15, lineHeight: 1.4, color: '#1F2A33' }}>
      <Icon name="route" size={20} style={{ color: '#B4561B', flex: 'none' }} />
      <span><b>שילבנו אזורים סמוכים:</b> {regions.join(' · ')}</span>
    </p>
  );
}
