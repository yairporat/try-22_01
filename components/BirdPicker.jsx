'use client';

// עריכת הדמויות במפה: בוחרים איזו דמות עומדת על המקום. אפשר לבחור רק דמויות שכבר זכו בהן (בפאזל שהושלם) או את הציפור הרגילה.
// places – המקום שלחצו עליו, או כמה מקומות (קבוצה של ציפורים צמודות) – ואז קודם בוחרים מקום
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { PLAIN_BIRD, puzzleBirds } from './Puzzle';

export default function BirdPicker({ places, won, onSet, onClose }) {
  const [id, setId] = useState(places.length === 1 ? places[0].id : null);
  const place = places.find((p) => p.id === id);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const birds = [{ key: 'plain', src: PLAIN_BIRD, name: 'הציפור הרגילה' }, ...puzzleBirds()];
  const now = place?.bird || PLAIN_BIRD;

  return (
    <div style={s.back} role="dialog" aria-modal="true" aria-label={place ? `דמות ל${place.name}` : 'בחירת מקום'} dir="rtl" onClick={onClose}>
      <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
        <div className="thv-grip" aria-hidden="true" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {place && places.length > 1 ? (
            <button type="button" style={s.x} onClick={() => setId(null)} aria-label="חזרה לרשימת המקומות">
              →
            </button>
          ) : null}
          <b style={{ flex: 1, fontSize: 17, lineHeight: 1.3 }}>{place ? `איזו דמות תופיע על ${place.name}?` : 'לאיזה מקום לבחור דמות?'}</b>
          <button type="button" style={s.x} onClick={onClose} aria-label="סגירה">
            ✕
          </button>
        </div>
        {place ? (
          <div style={s.grid}>
            {birds.map((b) => {
              const open = b.key === 'plain' || won.includes(b.key);
              const on = open && b.src === now;
              return (
                <button key={b.key} type="button" disabled={!open} aria-pressed={on} style={{ ...s.bird, ...(on ? s.on : null), ...(open ? null : s.locked) }} onClick={() => onSet(place.id, b.key)}>
                  <img src={b.src} alt="" draggable="false" style={{ width: '100%', height: 84, objectFit: 'contain', ...(open ? null : { filter: 'brightness(0)', opacity: 0.16 }) }} />
                  {on ? <span style={s.check}><Icon name="check" size={14} /></span> : null}
                  {open ? null : <span style={s.lock}><Icon name="lock" size={22} /></span>}
                  <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>{open ? b.name : `הפאזל "${b.puzzle}"`}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {places.map((p) => (
              <button key={p.id} type="button" style={s.row} onClick={() => setId(p.id)}>
                <img src={p.bird || PLAIN_BIRD} alt="" style={{ width: 44, height: 48, objectFit: 'contain' }} />
                <b style={{ flex: 1, textAlign: 'start' }}>{p.name}</b>
                <span aria-hidden="true">‹</span>
              </button>
            ))}
          </div>
        )}
        {place && birds.length - 1 > won.length ? <p style={s.note}>דמויות נעולות נפתחות כשמשלימים את הפאזל שלהן.</p> : null}
      </div>
    </div>
  );
}

const s = {
  back: { position: 'fixed', inset: 0, zIndex: 2900, background: 'rgba(31,42,51,.35)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', fontFamily: '"Rubik", system-ui, sans-serif', color: '#1F2A33' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '82dvh', overflowY: 'auto', background: '#FBF8F3', borderRadius: '22px 22px 0 0', padding: '16px 16px calc(20px + env(safe-area-inset-bottom, 0px))', display: 'grid', gap: 12, boxSizing: 'border-box' },
  x: { border: 0, background: 'none', fontSize: 17, color: '#6B6157', cursor: 'pointer', width: 40, height: 40, fontFamily: 'inherit' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 },
  bird: { position: 'relative', display: 'grid', justifyItems: 'center', alignContent: 'start', gap: 6, border: '2px solid #E6DED2', background: '#fff', borderRadius: 18, padding: '10px 6px', cursor: 'pointer', fontFamily: 'inherit', color: 'inherit', textAlign: 'center' },
  on: { borderColor: '#E8782A', background: '#FFF4EA' },
  locked: { background: '#F3EDE4', color: '#6B6157', cursor: 'default' },
  check: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: '50%', background: '#E8782A', color: '#3B1C05', display: 'grid', placeItems: 'center' },
  lock: { position: 'absolute', top: 40, left: 0, right: 0, display: 'grid', placeItems: 'center', color: '#6B6157' },
  row: { display: 'flex', alignItems: 'center', gap: 10, border: '1.5px solid #E6DED2', background: '#fff', borderRadius: 16, padding: '8px 12px', cursor: 'pointer', fontFamily: 'inherit', fontSize: 17, color: 'inherit' },
  note: { margin: 0, fontSize: 13, color: '#6B6157', textAlign: 'center' },
};
