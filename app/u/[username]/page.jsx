'use client';

// הפרופיל והמפה של משתמש אחר: המקומות שהוא ביקר בהם (בלי תאריכים, אימייל או מטבעות).

import BackButton from '../../../components/BackButton';
import { thumb } from '../../../lib/img';
import FlyingLoader from '../../../components/FlyingLoader';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from '../../../components/SlideLink';
import VisitedMap from '../../../components/VisitedMap';
import { useRouter } from '../../../lib/slideRouter';
import MembersOnly from '../../../components/MembersOnly';
import TabBar from '../../../components/TabBar';

export default function UserMapPage() {
  const { username } = useParams();
  const router = useRouter();
  const mapRef = useRef(null);
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false); // לא מחוברים
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    fetch(`/api/users?u=${encodeURIComponent(username)}`)
      .then(async (r) => {
        if (r.status === 401) return setClosed(true);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'לא מצאנו את המשתמש');
        setUser(j.user);
      })
      .catch((e) => setError(e.message));
  }, [username]);

  const regions = user?.places ? new Set(user.places.map((p) => p.region)).size : 0;

  return (
    <div dir="rtl" style={st.app}>
      <main style={st.page} className="thv-page thv-wide">
        <BackButton onClick={() => router.push('/users', { slide: 'back' })} label="חזרה לחיפוש משתמשים" />
        {closed ? (
          <MembersOnly next={`/u/${username}`} />
        ) : error ? (
          <p style={st.sub}>{error}</p>
        ) : !user ? (
          <FlyingLoader />
        ) : (
          <>
            <header style={st.head}>
              <span style={{ ...st.avatar, ...(user.avatar ? { backgroundImage: `url(${thumb(user.avatar, 384)})` } : null) }} aria-hidden="true">
                {user.avatar ? null : <img src="/phoenix-pin-2.png" alt="" style={{ width: 52, height: 52, objectFit: 'contain' }} />}
              </span>
              <div style={{ minWidth: 0 }}>
                <h1 style={st.title}>{user.name}</h1>
                <p style={{ ...st.sub, color: '#B4561B', fontWeight: 700 }} dir="ltr">@{user.username}</p>
                {user.city ? <p style={st.sub}>{user.city}</p> : null}
                {user.likes?.length ? <p style={st.sub}>אוהב/ת: {user.likes.join(', ')}</p> : null}
              </div>
            </header>
            {user.hidden ? (
              <p style={st.sub}>המשתמש הזה בחר להסתיר את המפה שלו.</p>
            ) : (
              <>
                <div style={st.stats}>
                  <Stat n={user.places.length} label="מקומות" />
                  <Stat n={`${regions}/7`} label="אזורים" />
                  <Stat n={user.adventures} label="הרפתקאות" />
                </div>
                <VisitedMap ref={mapRef} places={user.places} onSelect={setSelected} />
                <h2 style={st.listTitle}>מקומות שביקר/ה בהם ({user.places.length})</h2>
                {user.places.length === 0 ? (
                  <p style={st.sub}>עוד אין מקומות במפה.</p>
                ) : (
                  <ul style={st.list}>
                    {user.places.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          style={{ ...st.item, ...(selected === p.id ? { borderColor: '#E8782A' } : null) }}
                          onClick={() => {
                            setSelected(p.id);
                            mapRef.current?.focus(p.id);
                          }}
                        >
                          <img src="/phoenix-pin-2.png" alt="" style={{ width: 36, height: 36, objectFit: 'contain' }} />
                          <span style={{ display: 'grid', gap: 2, textAlign: 'right' }}>
                            <b>{p.name}</b>
                            <span style={st.meta}>
                              {p.region}
                              {p.type ? ` · ${p.type}` : ''}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )}
      </main>
      <TabBar />
    </div>
  );
}

function Stat({ n, label }) {
  return (
    <div style={st.stat}>
      <b style={{ fontSize: 24, fontWeight: 800 }}>{n}</b>
      <span style={st.meta}>{label}</span>
    </div>
  );
}

const INK = '#1F2A33';
const MUTED = '#6B6157';
const LINE = '#E6DED2';
const st = {
  app: { minHeight: '100dvh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", "Assistant", system-ui, -apple-system, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: '22px 18px 120px', boxSizing: 'border-box', display: 'grid', gap: 14, alignContent: 'start' },
  head: { display: 'flex', alignItems: 'center', gap: 14 },
  avatar: { width: 76, height: 76, borderRadius: '50%', background: '#e6f1f8', backgroundSize: 'cover', backgroundPosition: 'center', border: '3px solid #fff', boxShadow: '0 0 0 2px #E8782A', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  title: { margin: 0, fontSize: 24, fontWeight: 800 },
  sub: { margin: 0, color: MUTED, lineHeight: 1.5 },
  stats: { display: 'flex', gap: 10 },
  stat: { flex: 1, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 6px', display: 'grid', justifyItems: 'center', gap: 2 },
  listTitle: { margin: '8px 0 0', fontSize: 17, fontWeight: 800 },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 },
  item: { width: '100%', display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 12px', cursor: 'pointer', font: 'inherit', color: 'inherit' },
  meta: { fontSize: 13, color: MUTED },
};
