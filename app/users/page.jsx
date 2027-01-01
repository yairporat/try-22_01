'use client';

// חיפוש משתמשים: מקלידים שם או שם משתמש, ולוחצים כדי לראות את המפה שלהם.

import BackButton from '../../components/BackButton';
import { thumb } from '../../lib/img';
import FlyingLoader from '../../components/FlyingLoader';
import { useEffect, useState } from 'react';
import Link from '../../components/SlideLink';
import { useRouter } from '../../lib/slideRouter';
import MembersOnly from '../../components/MembersOnly';
import TabBar from '../../components/TabBar';

export default function UsersPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false); // לא מחוברים

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users?q=${encodeURIComponent(q.trim())}`);
        if (res.status === 401) return setClosed(true);
        const j = await res.json();
        if (!res.ok) throw new Error(j.error);
        setUsers(j.users);
        setError('');
      } catch {
        setError('לא הצלחנו לחפש כרגע. נסו שוב בעוד רגע.');
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div dir="rtl" style={st.app}>
      {closed ? (
        <main style={st.page} className="thv-page">
          <BackButton onClick={() => router.push('/map', { slide: 'back' })} label="חזרה למפה שלי" />
          <MembersOnly next="/users" />
        </main>
      ) : (
      <main style={st.page} className="thv-page">
        <header>
          <BackButton onClick={() => router.push('/map', { slide: 'back' })} label="חזרה למפה שלי" />
          <h1 style={st.title}>מפות של אחרים</h1>
          <p style={st.sub}>חפשו לפי שם או שם משתמש, וראו איפה הם כבר היו.</p>
        </header>
        <label htmlFor="userSearch" style={st.srOnly}>חיפוש משתמשים</label>
        <input
          id="userSearch"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="שם או @שם_משתמש"
          autoCapitalize="none"
          style={st.input}
        />
        {error && <p style={st.sub} role="alert">{error}</p>}
        {users === null ? (
          <FlyingLoader />
        ) : users.length === 0 ? (
          <p style={st.sub}>{q.trim() ? 'לא מצאנו משתמשים כאלה.' : 'עוד אין משתמשים עם מפה גלויה.'}</p>
        ) : (
          <ul style={st.list}>
            {users.map((u) => (
              <li key={u.username}>
                <Link href={`/u/${u.username}`} style={st.item}>
                  <span style={{ ...st.avatar, ...(u.avatar ? { backgroundImage: `url(${thumb(u.avatar, 384)})` } : null) }} aria-hidden="true">
                    {u.avatar ? null : (u.name || '?').slice(0, 1)}
                  </span>
                  <span style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                    <b style={st.name}>{u.name}</b>
                    <span style={st.meta} dir="ltr">@{u.username}</span>
                    <span style={st.meta}>
                      {u.places} מקומות{u.city ? ` · ${u.city}` : ''}
                    </span>
                  </span>
                  <span style={st.chev} aria-hidden="true">‹</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      )}
      <TabBar />
    </div>
  );
}

const INK = '#1F2A33';
const MUTED = '#6B6157';
const LINE = '#E6DED2';
const st = {
  app: { minHeight: '100dvh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", "Assistant", system-ui, -apple-system, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: '22px 18px 120px', boxSizing: 'border-box', display: 'grid', gap: 14, alignContent: 'start' },
  title: { margin: '12px 0 0', fontSize: 28, fontWeight: 800 },
  sub: { margin: 0, color: MUTED, lineHeight: 1.5 },
  input: { font: 'inherit', fontSize: 17, padding: 14, border: `2px solid ${LINE}`, borderRadius: 16, background: '#fff', color: INK },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 },
  item: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `2px solid ${LINE}`, borderBottomWidth: 5, borderRadius: 18, padding: '10px 12px', textDecoration: 'none', color: INK },
  avatar: { width: 52, height: 52, borderRadius: '50%', background: '#FFF4EA', backgroundSize: 'cover', backgroundPosition: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 20, color: '#B4561B', flex: '0 0 auto' },
  name: { fontSize: 17 },
  meta: { fontSize: 13, color: MUTED, textAlign: 'right' },
  chev: { marginInlineStart: 'auto', color: '#6B6157', fontSize: 24 },
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' },
};
