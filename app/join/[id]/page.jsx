'use client';

// הצטרפות להרפתקה מקישור בוואטסאפ: רואים מה ההרפתקה (תחנות, תאריך, זמן), מי כבר מצטרף,
// ומחליטים אם להצטרף. מי שלא רשום – נרשם קודם ואז חוזר לכאן.

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatMinutes } from '../../../lib/travel';
import { formatTripDate } from '../../../lib/invitesClient';
import { BTN, BTN_SOFT } from '../../../lib/ui';

export default function JoinPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    fetch(`/api/invites/${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'ההזמנה לא נמצאה');
        setData(d);
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, [id]);

  async function act(action) {
    if (!data?.loggedIn) {
      router.push(`/profile?mode=signup&next=${encodeURIComponent(`/join/${id}`)}`);
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/invites/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'משהו השתבש');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !data)
    return (
      <main dir="rtl" style={st.page}>
        <h1 style={st.h1}>😕 {error}</h1>
        <button type="button" style={BTN} onClick={() => router.push('/new')}>
          לאפליקציה
        </button>
      </main>
    );
  if (!data) return <main dir="rtl" style={st.page} aria-busy="true" />;

  const a = data.adventure || {};
  const dep = a.departAt ? new Date(a.departAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }) : '';
  return (
    <main dir="rtl" style={st.page}>
      <img src="/phoenix-pin.png" alt="" style={st.bird} />
      <p style={st.kicker}>{data.isOwner ? 'ההרפתקה שהזמנת אליה' : `${data.owner || 'חבר/ה'} מזמין/ה אותך להרפתקה`}</p>
      <h1 style={st.h1}>{a.title}</h1>

      <div style={st.facts}>
        <span>📅 {formatTripDate(data.date)}</span>
        {dep ? <span>🕒 יציאה ב-{dep}</span> : null}
        {a.totalMinutes ? <span>⏱️ בערך {formatMinutes(a.totalMinutes)}</span> : null}
        {a.origin ? <span>🚗 מ{a.origin}</span> : null}
      </div>

      <section style={st.card}>
        <h2 style={st.h2}>📍 התחנות</h2>
        <ol style={st.stops}>
          {(a.stops || []).map((s) => (
            <li key={s.id || s.name} style={st.stop}>
              <span style={{ ...st.pic, ...(s.image ? { backgroundImage: `url(${s.image})` } : null) }} aria-hidden="true" />
              <span style={{ display: 'grid', gap: 2 }}>
                <b>{s.name}</b>
                <small style={st.muted}>
                  {[s.type, s.region, s.visitMinutes ? formatMinutes(s.visitMinutes) : ''].filter(Boolean).join(' · ')}
                </small>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section style={st.card}>
        <h2 style={st.h2}>🙋 מי מצטרף ({data.members.length})</h2>
        {data.members.length ? (
          <ul style={st.people}>
            {data.members.map((m, i) => (
              <li key={i} style={st.person}>
                <span style={st.avatar}>{(m.name || '?').trim().charAt(0)}</span>
                {m.name}
              </li>
            ))}
          </ul>
        ) : (
          <p style={st.muted}>עוד אף אחד – תהיו הראשונים!</p>
        )}
      </section>

      {error ? <p role="alert" style={{ color: '#B42318', margin: 0 }}>{error}</p> : null}

      <div style={st.actions}>
        {data.isOwner ? null : data.joined ? (
          <>
            <p style={st.ok}>✓ הצטרפת להרפתקה!</p>
            <button type="button" style={BTN_SOFT} disabled={busy} onClick={() => act('leave')}>
              לא אוכל להגיע
            </button>
          </>
        ) : (
          <button type="button" style={BTN} disabled={busy} onClick={() => act('join')}>
            {data.loggedIn ? '🙋 אני מצטרף/ת' : '🙋 נרשמים ומצטרפים'}
          </button>
        )}
        {a.link ? (
          <button type="button" style={BTN_SOFT} onClick={() => router.push(a.link)}>
            פרטי ההרפתקה המלאים
          </button>
        ) : null}
      </div>
    </main>
  );
}

const st = {
  page: { maxWidth: 520, margin: '0 auto', minHeight: '100dvh', padding: '28px 20px 40px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14, fontFamily: '"Rubik", system-ui, sans-serif', color: '#12324A', background: '#F6F9FC' },
  bird: { width: 84, alignSelf: 'center', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.15))' },
  kicker: { margin: 0, textAlign: 'center', color: '#C2520F', fontWeight: 800 },
  h1: { margin: 0, textAlign: 'center', fontSize: 26, lineHeight: 1.25 },
  h2: { margin: '0 0 8px', fontSize: 18 },
  facts: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px 14px', fontWeight: 700, color: '#35536B' },
  card: { background: '#fff', border: '1px solid #E4ECF2', borderRadius: 20, padding: 14 },
  stops: { margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 10 },
  stop: { display: 'flex', gap: 10, alignItems: 'center' },
  pic: { width: 52, height: 52, borderRadius: 12, flex: '0 0 auto', background: '#DDF0F7 center / cover no-repeat' },
  muted: { color: '#55687A', margin: 0 },
  people: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 8 },
  person: { display: 'flex', alignItems: 'center', gap: 6, background: '#FFF4E8', borderRadius: 999, padding: '4px 12px 4px 4px', fontWeight: 700 },
  avatar: { width: 28, height: 28, borderRadius: '50%', background: '#FFA14A', color: '#3B1C05', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 },
  actions: { display: 'grid', gap: 12, marginTop: 4 },
  ok: { margin: 0, textAlign: 'center', fontWeight: 800, color: '#1F7A4D', fontSize: 18 },
};
