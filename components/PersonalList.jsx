'use client';

// בפרופיל: ההרפתקאות שהמנהל שלח במיוחד למשתמש. לחיצה פותחת את ההרפתקה, ומשם יוצאים אליה.
// הרפתקה שהמשתמש כבר היה בכל התחנות שלה – יורדת מהרשימה לבד (lib/personal.js)
import { useEffect, useState } from 'react';
import { useRouter } from '../lib/slideRouter';
import { thumb } from '../lib/img';
import { loadPersonal, markPersonal, personalHref, personalMeta } from '../lib/personal';
import Icon from './Icon';

export default function PersonalList() {
  const router = useRouter();
  const [list, setList] = useState([]);
  const [removing, setRemoving] = useState(null); // לחיצה ראשונה על ✕ שואלת, השנייה מסירה
  useEffect(() => {
    loadPersonal().then(setList);
  }, []);
  if (!list.length) return null;
  return (
    <section style={s.wrap} aria-label="הרפתקאות אישיות">
      <h2 style={s.h2}>במיוחד בשבילך</h2>
      {list.map((x) => (
        <article key={x.id} style={s.card}>
          <div style={s.row}>
            <span style={{ ...s.pic, ...(x.image ? { backgroundImage: `url(${thumb(x.image, 256)})` } : null) }}>{x.image ? null : <Icon name="gift" size={28} />}</span>
            <span style={{ display: 'grid', gap: 2, minWidth: 0, flex: 1 }}>
              <b style={{ fontSize: 17 }}>{x.title}</b>
              <span style={s.muted}>{personalMeta(x)}</span>
            </span>
            <button type="button" style={s.x} aria-label={`הסרת ${x.title}`} onClick={() => setRemoving(removing === x.id ? null : x.id)}>
              ✕
            </button>
          </div>
          {x.note ? <p style={s.note}>{x.note}</p> : null}
          {removing === x.id ? (
            <button
              type="button"
              style={s.remove}
              onClick={() => {
                markPersonal(x.id, 'hide');
                setList((l) => l.filter((y) => y.id !== x.id));
              }}
            >
              להסיר את ההרפתקה מהפרופיל?
            </button>
          ) : null}
          <button
            type="button"
            style={s.go}
            onClick={() => {
              markPersonal(x.id, 'open');
              router.push(personalHref(x));
            }}
          >
            לפרטים ויציאה לדרך
          </button>
        </article>
      ))}
    </section>
  );
}

const LINE = '#E6DED2';
const s = {
  wrap: { display: 'grid', gap: 10 },
  h2: { margin: 0, fontSize: 18, fontWeight: 800, color: '#1F2A33' },
  card: { background: '#fff', border: '2px solid #E8782A', borderRadius: 20, padding: 12, display: 'grid', gap: 10, color: '#1F2A33' },
  row: { display: 'flex', alignItems: 'center', gap: 12 },
  pic: { width: 64, height: 64, flex: '0 0 auto', borderRadius: 14, background: '#FFF0DF center/cover no-repeat', color: '#E8782A', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  muted: { color: '#6B6157', fontSize: 14 },
  note: { margin: 0, background: '#FBF6EE', borderRadius: 12, padding: '10px 12px', fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  x: { alignSelf: 'flex-start', width: 34, height: 34, border: 0, borderRadius: '50%', background: '#F6F0E6', color: '#6B6157', cursor: 'pointer', flex: '0 0 auto' },
  remove: { border: `1.5px solid ${LINE}`, background: '#fff', color: '#B42318', borderRadius: 12, padding: '10px 0', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' },
  go: { border: 0, borderRadius: 14, background: '#E8782A', color: '#3B1C05', fontWeight: 700, fontSize: 16, padding: '13px 0', cursor: 'pointer', fontFamily: 'inherit' },
};
