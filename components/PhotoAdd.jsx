'use client';

// הוספת תמונות: התמונות שכבר נבחרו (עם הסרה) וכפתור להוספה. onChange מקבל את הרשימה החדשה
import { useRef, useState } from 'react';
import { thumb } from '../lib/img';
import { uploadPhoto } from '../lib/uploadPhoto';
import Icon from './Icon';

export default function PhotoAdd({ photos, onChange, max = 6, label = 'הוספת תמונה', onBusy }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const list = useRef(photos); // הרשימה העדכנית, גם באמצע העלאה של כמה תמונות
  list.current = photos;
  const put = (next) => {
    list.current = next;
    onChange(next);
  };

  async function add(files) {
    setErr('');
    setBusy(true);
    onBusy?.(true);
    try {
      for (const f of files) {
        if (list.current.length >= max) break;
        const url = await uploadPhoto(f);
        put([...list.current, url]);
      }
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
    onBusy?.(false);
  }

  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={s.row}>
        {photos.map((u) => (
          <span key={u} style={{ ...s.pic, backgroundImage: `url(${thumb(u, 256)})` }}>
            <button type="button" style={s.x} onClick={() => put(list.current.filter((x) => x !== u))} aria-label="הסרת התמונה">✕</button>
          </span>
        ))}
        {photos.length < max ? (
          <label style={{ ...s.add, opacity: busy ? 0.6 : 1 }}>
            <Icon name="camera" size={20} />
            {busy ? 'מעלים...' : photos.length ? 'עוד' : label}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={busy}
              style={s.file}
              onChange={(e) => {
                const files = [...e.target.files];
                e.target.value = '';
                if (files.length) add(files);
              }}
            />
          </label>
        ) : null}
      </div>
      {err ? <p role="alert" style={s.err}>{err}</p> : null}
    </div>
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
