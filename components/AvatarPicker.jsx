'use client';

// בחירת דמות להרפתקה קבוצתית. דמות שמישהו אחר כבר בחר – אפורה, עם "נבחרה"
import { AVATARS, avatarFull } from '../lib/avatars';

export default function AvatarPicker({ value, taken = [], onChange, compact = false }) {
  return (
    <div role="radiogroup" aria-label="בחירת דמות" style={compact ? s.rowCompact : s.grid}>
      {AVATARS.map((a) => {
        const isTaken = taken.includes(a.id);
        const on = value === a.id;
        return (
          <button
            key={a.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={isTaken}
            disabled={isTaken}
            onClick={() => onChange(a.id)}
            style={{ ...s.item, ...(compact ? s.itemCompact : null), ...(on ? s.on : null), ...(isTaken ? s.taken : null) }}
          >
            <img src={avatarFull(a.id)} alt="" style={compact ? s.imgCompact : s.img} />
            <span style={s.name}>{isTaken ? 'נבחרה' : a.name}</span>
          </button>
        );
      })}
    </div>
  );
}

const s = {
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10 },
  rowCompact: { display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 },
  item: { position: 'relative', display: 'grid', justifyItems: 'center', gap: 4, padding: '8px 4px 6px', background: '#fff', border: '2px solid #E4ECF2', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit', color: '#12324A' },
  itemCompact: { flex: '0 0 78px', padding: '6px 2px 4px' },
  on: { borderColor: '#F26B1D', background: '#FFF4E8', boxShadow: '0 4px 0 #F0B47A' },
  taken: { opacity: 0.38, filter: 'grayscale(1)', cursor: 'not-allowed' },
  img: { width: 80, height: 80, objectFit: 'contain' },
  imgCompact: { width: 58, height: 58, objectFit: 'contain' },
  name: { fontSize: 12, fontWeight: 800 },
};
