'use client';

// הרפתקה קבוצתית: איפה כל המשתתפים עכשיו, על מפה.
// כל משתתף בוחר אם לשתף את המיקום שלו (כבוי עד שמדליקים). המיקום נשלח בערך פעם בדקה כשהמסך פתוח,
// ורק משתתפים בהרפתקה רואים אותו. בסוף ההרפתקה (או בכיבוי) המיקום נמחק.
import { useEffect, useMemo, useRef, useState } from 'react';
import VisitedMap from './VisitedMap';
import { groupGet, groupPost } from '../lib/invitesClient';
import { isPhoto } from '../lib/avatars';

const ago = (at) => {
  const m = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  return m < 1 ? 'עכשיו' : m === 1 ? 'לפני דקה' : `לפני ${m} דק'`;
};

export default function GroupLive({ inviteId, sharing, onSharing }) {
  const [locs, setLocs] = useState([]);
  const [err, setErr] = useState('');
  const last = useRef(0);
  // מה הקבוצה רואה – מתעדכן כל 20 שניות
  useEffect(() => {
    if (!inviteId) return;
    let alive = true;
    const load = () => groupGet(inviteId).then((d) => alive && d && setLocs(d.locations || []));
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [inviteId]);
  // שולחים את המיקום שלי (כשבחרתי לשתף)
  useEffect(() => {
    if (!inviteId || !sharing || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        if (Date.now() - last.current < 45000) return;
        last.current = Date.now();
        setErr('');
        groupPost(inviteId, { action: 'loc', loc: { lat: pos.coords.latitude, lng: pos.coords.longitude } })
          .then(() => groupGet(inviteId))
          .then((d) => d && setLocs(d.locations || []))
          .catch(() => {});
      },
      () => setErr('אין גישה למיקום – אפשר לאשר אותה בהגדרות הדפדפן'),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [inviteId, sharing]);

  const toggle = () => {
    const next = !sharing;
    onSharing(next);
    last.current = 0;
    if (!next) groupPost(inviteId, { action: 'loc', loc: null }).then(() => setLocs((l) => l.filter((x) => !x.me)));
  };

  const people = useMemo(
    () =>
      locs.map((l, i) => ({
        id: `p${i}`,
        person: true,
        name: l.me ? 'אני' : (l.name || '').trim().split(/\s+/)[0] || 'משתתף/ת',
        photo: isPhoto(l.avatar) ? l.avatar : '',
        note: ago(l.at),
        lat: l.lat,
        lng: l.lng,
      })),
    [locs],
  );

  return (
    <section style={s.box} aria-label="איפה כולם">
      <div style={s.head}>
        <b>📍 איפה כולם עכשיו</b>
        <button type="button" onClick={toggle} style={{ ...s.toggle, ...(sharing ? s.on : null) }} aria-pressed={sharing}>
          {sharing ? '✓ משתף/ת את המיקום' : 'לשתף את המיקום שלי'}
        </button>
      </div>
      {people.length ? (
        <VisitedMap places={people} />
      ) : (
        <p style={s.empty}>{sharing ? 'מחכים למיקום הראשון...' : 'עוד אף אחד לא משתף מיקום. שתפו כדי שכולם יראו איפה אתם.'}</p>
      )}
      {err ? <p style={s.err}>{err}</p> : null}
      <small style={s.note}>רק המשתתפים בהרפתקה רואים את המיקום. אפשר להפסיק לשתף בכל רגע.</small>
    </section>
  );
}

const s = {
  box: { display: 'grid', gap: 10, background: '#fff', border: '2px solid #E5EEF4', boxShadow: '0 5px 0 #E5EEF4', borderRadius: 22, padding: 12 },
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  toggle: { border: '2px solid #FFC58F', background: '#fff', color: '#B3561A', borderRadius: 12, padding: '7px 12px', fontWeight: 800, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', boxShadow: '0 3px 0 #F0C49A' },
  on: { background: '#E8F8EE', borderColor: '#3CC173', color: '#1A7A43', boxShadow: '0 3px 0 #2EA35F' },
  empty: { margin: 0, fontSize: 14, color: '#6B859A', textAlign: 'center', padding: '10px 0' },
  err: { margin: 0, fontSize: 13, color: '#B42318' },
  note: { fontSize: 12, color: '#6B859A' },
};
