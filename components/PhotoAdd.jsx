'use client';

// הוספת תמונות: התמונות שכבר נבחרו (עם הסרה) וכפתור להוספה. onChange מקבל את הרשימה החדשה.
// תמונה שנבחרה מופיעה מיד ועולה ברקע (lib/photoQueue.js)
import { useRef } from 'react';
import { thumb } from '../lib/img';
import { usePhotoQueue } from '../lib/photoQueue';
import Icon from './Icon';

export default function PhotoAdd({ photos, onChange, max = 6, label = 'הוספת תמונה', onBusy }) {
  const list = useRef(photos); // הרשימה העדכנית, גם באמצע העלאה של כמה תמונות
  list.current = photos;
  const put = (next) => {
    list.current = next;
    onChange(next);
  };
  const { pending, add, drop, error } = usePhotoQueue({ onBusy, onAdd: (urls) => put([...list.current, ...urls].slice(0, max)) });
  const room = max - photos.length - pending.length;

  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={s.row}>
        {photos.map((u) => (
          <span key={u} style={{ ...s.pic, backgroundImage: `url(${thumb(u, 256)})` }}>
            <button type="button" style={s.x} onClick={() => put(list.current.filter((x) => x !== u))} aria-label="הסרת התמונה">✕</button>
          </span>
        ))}
        {pending.map((x) => (
          <PendingPhoto key={x.id} src={x.src} style={s.pic} xStyle={s.x} onDrop={() => drop(x.id)} />
        ))}
        {room > 0 ? (
          <label style={s.add}>
            <Icon name="camera" size={20} />
            {photos.length + pending.length ? 'עוד' : label}
            <input
              type="file"
              accept="image/*"
              multiple
              style={s.file}
              onChange={(e) => {
                const files = [...e.target.files];
                e.target.value = '';
                add(files.slice(0, room));
              }}
            />
          </label>
        ) : null}
      </div>
      {error ? <p role="alert" style={s.err}>{error}</p> : null}
    </div>
  );
}

// תמונה שכבר רואים ועוד עולה: עיגול קטן בפינה, ובלי לחכות לה
export function PendingPhoto({ src, style, xStyle, onDrop, children }) {
  return (
    <span style={{ ...style, ...(src ? { backgroundImage: `url(${src})` } : null) }} aria-label="התמונה עולה">
      <button type="button" style={xStyle} onClick={onDrop} aria-label="הסרת התמונה">✕</button>
      {children}
      <span className="thv-up" aria-hidden="true" />
      <style>{`.thv-up { position: absolute; bottom: 5px; inset-inline-end: 5px; width: 16px; height: 16px; box-sizing: border-box; border-radius: 50%; border: 3px solid rgba(255,255,255,.65); border-top-color: #E8782A; box-shadow: 0 0 0 1px rgba(31,42,51,.25); animation: thvUp .8s linear infinite; } @keyframes thvUp { to { transform: rotate(360deg); } }`}</style>
    </span>
  );
}

const s = {
  row: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  pic: { position: 'relative', width: 64, height: 64, borderRadius: 14, background: '#F3EDE4 center/cover no-repeat', flex: '0 0 auto' },
  x: { position: 'absolute', top: -7, insetInlineEnd: -7, width: 26, height: 26, borderRadius: '50%', border: '2px solid #fff', background: '#1F2A33', color: '#fff', fontSize: 12, padding: 0, cursor: 'pointer' },
  add: { position: 'relative', minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0 14px', borderRadius: 14, border: '1.5px dashed #E0A878', background: '#FFFAF4', color: '#B4561B', fontWeight: 700, fontSize: 14, cursor: 'pointer' },
  file: { position: 'absolute', inset: 0, opacity: 0, width: '100%', cursor: 'pointer' },
  err: { margin: 0, color: '#B3261E', fontSize: 14 },
};
