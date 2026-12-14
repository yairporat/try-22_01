'use client';

// הצטרפות להרפתקה קבוצתית מקישור בוואטסאפ: רואים את ההרפתקה (תחנות, תאריך, זמן) ומי כבר מצטרף,
// לוחצים "אני רוצה להצטרף" – נפתח חלון לבחירת דמות (דמות שכבר נבחרה – אפורה), ונשלחת בקשה.
// מי שיצר את ההרפתקה צריך לאשר. מי שלא רשום – נרשם קודם וחוזר לכאן.
// אחרי שמי שהזמין יצא לדרך – אי אפשר להצטרף ("נראה שההרפתקה כבר התחילה"), ואחרי שסיים – גם לא להמשיך.

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatMinutes } from '../../../lib/travel';
import { formatTripDate, groupAdventureLink, rememberGroup } from '../../../lib/invitesClient';
import { avatarFace, avatarFull, avatarName } from '../../../lib/avatars';
import AvatarPicker from '../../../components/AvatarPicker';
import { BTN, BTN_SOFT } from '../../../lib/ui';

export default function JoinPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [avatar, setAvatar] = useState(null);
  const [changing, setChanging] = useState(false);

  const load = () =>
    fetch(`/api/invites/${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'ההזמנה לא נמצאה');
        setData(d);
        if (d.myAvatar) setAvatar(d.myAvatar);
        if (d.joined) rememberGroup(id, d.adventure?.title);
      })
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, [id]);
  // מחכים לאישור – בודקים כל 10 שניות אם אישרו
  useEffect(() => {
    if (data?.myStatus !== 'pending') return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [data?.myStatus]);

  async function act(action) {
    if (!data?.loggedIn) {
      router.push(`/profile?mode=signup&next=${encodeURIComponent(`/join/${id}`)}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`/api/invites/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, avatar }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'משהו השתבש');
      setChanging(false);
      await load();
    } catch (e) {
      setError(e.message);
      await load();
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
  // ההרפתקה הסתיימה
  if (data.ended)
    return (
      <main dir="rtl" style={st.page}>
        <img src="/phoenix-pin.png" alt="" style={st.bird} />
        <h1 style={st.h1}>ההרפתקה הסתיימה</h1>
        <p style={{ ...st.muted, textAlign: 'center' }}>
          {data.owner || 'מי שיצר אותה'} סיים/ה את {a.title}, אז אי אפשר להצטרף אליה או להמשיך בה.
        </p>
        <div style={{ flex: 1 }} />
        <button type="button" style={BTN} onClick={() => router.push('/new')}>
          🧭 יוצאים להרפתקה אחרת
        </button>
      </main>
    );
  // ההרפתקה כבר התחילה, ולא הצטרפתי לפני כן
  if (data.started && !data.joined)
    return (
      <main dir="rtl" style={st.page}>
        <img src="/phoenix-pin.png" alt="" style={st.bird} />
        <h1 style={st.h1}>נראה שההרפתקה כבר התחילה</h1>
        <p style={{ ...st.muted, textAlign: 'center' }}>
          {data.owner || 'הקבוצה'} כבר יצא/ה לדרך ל{a.title}, אז אי אפשר להצטרף אליה עכשיו.
        </p>
        <div style={{ flex: 1 }} />
        <button type="button" style={BTN} onClick={() => router.push('/new')}>
          🧭 יוצאים להרפתקה אחרת
        </button>
      </main>
    );

  const dep = a.departAt ? new Date(a.departAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }) : '';
  const pendingMe = data.myStatus === 'pending';
  const declined = data.myStatus === 'declined';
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
                <small style={st.muted}>{[s.type, s.region, s.visitMinutes ? formatMinutes(s.visitMinutes) : ''].filter(Boolean).join(' · ')}</small>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section style={st.card}>
        <h2 style={st.h2}>🙋 מי מצטרף ({data.members.length})</h2>
        <ul style={st.people}>
          {data.members.map((m, i) => (
            <li key={i} style={st.person}>
              <img src={avatarFace(m.avatar)} alt="" style={st.face} />
              {m.name}
              {m.isOwner ? <small style={st.ownerTag}>מארגן/ת</small> : null}
            </li>
          ))}
        </ul>
        <p style={{ ...st.muted, marginTop: 10, fontSize: 13 }}>🎁 כשכל המשתתפים מסיימים את ההרפתקה – כולם מקבלים בונוס.</p>
      </section>

      {/* חלון בחירת הדמות – לפני שמצטרפים (או כשמחליפים דמות) */}
      {changing ? (
        <div role="dialog" aria-modal="true" aria-label="בחירת דמות" style={st.back} onClick={() => setChanging(false)}>
          <div style={st.sheet} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ ...st.h2, textAlign: 'center', fontSize: 20 }}>איך תופיעו בהרפתקה?</h2>
            <p style={{ ...st.muted, margin: '-4px 0 4px', fontSize: 14, textAlign: 'center' }}>הדמות תופיע ליד התחנות, כדי שכולם יראו איפה אתם.</p>
            <div style={{ maxHeight: '52vh', overflow: 'auto' }}>
              <AvatarPicker value={avatar} taken={data.takenAvatars || []} onChange={setAvatar} />
            </div>
            <button type="button" style={{ ...BTN, ...(avatar ? null : { opacity: 0.5 }) }} disabled={busy || !avatar} onClick={() => act('join')}>
              {!avatar ? 'בחרו דמות' : data.joined ? 'שמירת הדמות' : '🙋 שליחת בקשה להצטרף'}
            </button>
            <button type="button" style={st.cancel} onClick={() => setChanging(false)}>
              ביטול
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" style={{ color: '#B42318', margin: 0 }}>
          {error}
        </p>
      ) : null}

      <div style={st.actions}>
        {data.isOwner ? null : pendingMe ? (
          <>
            <div style={st.waitBox}>
              <img src={avatarFull(data.myAvatar)} alt="" style={{ width: 64, height: 64, objectFit: 'contain' }} />
              <span style={{ display: 'grid' }}>
                <b>⏳ הבקשה נשלחה!</b>
                <small style={st.muted}>מחכים ש{data.owner || 'מי שיצר את ההרפתקה'} יאשר/תאשר אותך. הדף יתעדכן לבד.</small>
              </span>
            </div>
            <button type="button" style={BTN_SOFT} disabled={busy} onClick={() => act('leave')}>
              ביטול הבקשה
            </button>
          </>
        ) : declined ? (
          <>
            <p style={{ ...st.muted, textAlign: 'center' }}>{data.owner || 'מי שיצר את ההרפתקה'} לא אישר/ה את הבקשה הפעם.</p>
            <button type="button" style={BTN} onClick={() => router.push('/new')}>
              🧭 יוצאים להרפתקה אחרת
            </button>
          </>
        ) : data.joined ? (
          <>
            <div style={st.okBox}>
              <img src={avatarFull(data.myAvatar)} alt="" style={{ width: 70, height: 70, objectFit: 'contain' }} />
              <span style={{ display: 'grid' }}>
                <b style={st.ok}>✓ הצטרפת להרפתקה!</b>
                <small style={st.muted}>
                  את/ה {avatarName(data.myAvatar)} ·{' '}
                  {!data.started ? (
                    <button type="button" style={st.link} onClick={() => setChanging(true)}>
                      החלפת דמות
                    </button>
                  ) : null}
                </small>
              </span>
            </div>
            <button type="button" style={BTN} onClick={() => router.push(groupAdventureLink(id, data))}>
              🧭 להרפתקה
            </button>
            {!data.started ? (
              <button type="button" style={BTN_SOFT} disabled={busy} onClick={() => act('leave')}>
                לא אוכל להגיע
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            style={BTN}
            disabled={busy}
            onClick={() => (data.loggedIn ? setChanging(true) : router.push(`/profile?mode=signup&next=${encodeURIComponent(`/join/${id}`)}`))}
          >
            {data.loggedIn ? '🙋 אני רוצה להצטרף' : '🙋 נרשמים ומצטרפים'}
          </button>
        )}
        {data.isOwner ? (
          <button type="button" style={BTN_SOFT} onClick={() => router.push(a.link || groupAdventureLink(id, data))}>
            להרפתקה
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
  person: { display: 'flex', alignItems: 'center', gap: 6, background: '#FFF4E8', borderRadius: 999, padding: '3px 12px 3px 3px', fontWeight: 700 },
  face: { width: 32, height: 32, borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 1px 3px rgba(0,0,0,.2)' },
  ownerTag: { background: '#FFA14A', color: '#3B1C05', borderRadius: 999, padding: '0 6px', fontSize: 11, fontWeight: 800 },
  actions: { display: 'grid', gap: 12, marginTop: 4 },
  back: { position: 'fixed', inset: 0, background: 'rgba(18,50,74,.45)', zIndex: 4000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#F6F9FC', width: '100%', maxWidth: 520, borderRadius: '28px 28px 0 0', padding: '18px 16px calc(18px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 12 },
  cancel: { background: 'none', border: 0, padding: 8, fontSize: 16, fontWeight: 700, color: '#55687A', cursor: 'pointer', fontFamily: 'inherit' },
  waitBox: { display: 'flex', alignItems: 'center', gap: 12, background: '#FFF4E8', border: '2px solid #FFD2A6', borderRadius: 18, padding: 10 },
  okBox: { display: 'flex', alignItems: 'center', gap: 12, background: '#ECF8F1', borderRadius: 18, padding: 10 },
  ok: { color: '#1F7A4D', fontSize: 18 },
  link: { background: 'none', border: 0, padding: 0, color: '#C2520F', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit' },
};
