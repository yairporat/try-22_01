'use client';

// "הזמנת משתתפים" במסך ההרפתקה, לפני היציאה: יוצר הזמנה, פותח את וואטסאפ עם הודעה מוכנה
// (מה ההרפתקה, תאריך, שעה, זמן ותחנות + קישור להצטרפות), ומראה מי כבר הצטרף.

import { useEffect, useState } from 'react';
import { loadProfile } from '../lib/profile';
import { createInviteLink, inviteMessage, openWhatsApp } from '../lib/invitesClient';
import { BTN_SOFT } from '../lib/ui';

const KEY = 'thv-invites'; // { [מזהי התחנות]: id } – ההזמנה של ההרפתקה הזאת, כדי להראות מי הצטרף

const stopsKey = (a) => (a?.stops || []).map((s) => s.id).join('+');
function savedId(a) {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')[stopsKey(a)] || null;
  } catch {
    return null;
  }
}
function saveId(a, id) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    all[stopsKey(a)] = id;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

export default function InviteBox({ adventure, dateStr, originLabel }) {
  const [inviteId, setInviteId] = useState(null);
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setInviteId(savedId(adventure));
  }, [stopsKey(adventure)]);

  useEffect(() => {
    if (!inviteId) return setMembers([]);
    const load = () =>
      fetch(`/api/invites/${encodeURIComponent(inviteId)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setMembers(d.members || []))
        .catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [inviteId]);

  async function invite() {
    setError('');
    setBusy(true);
    try {
      const me = loadProfile();
      const adv = { ...adventure, origin: originLabel ? { label: originLabel } : adventure.origin };
      let id = inviteId;
      let url;
      if (id) url = `${window.location.origin}/join/${id}`;
      else {
        ({ id, url } = await createInviteLink(adv, dateStr));
        saveId(adventure, id);
        setInviteId(id);
      }
      openWhatsApp(inviteMessage(adv, dateStr, url, me?.name?.split(' ')[0] || ''));
    } catch (e) {
      setError(e.message === 'צריך להתחבר כדי להזמין' ? 'כדי להזמין צריך להיות מחוברים לחשבון (בפרופיל).' : e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={s.box} aria-label="הזמנת משתתפים">
      <button type="button" style={{ ...BTN_SOFT, ...s.btn }} onClick={invite} disabled={busy}>
        {busy ? 'רגע...' : '👥 הזמנת משתתפים בוואטסאפ'}
      </button>
      {error ? (
        <p role="alert" style={s.err}>
          {error}
        </p>
      ) : null}
      {inviteId ? (
        <div style={s.members}>
          <b>🙋 מצטרפים ({members.length})</b>
          {members.length ? (
            <ul style={s.list}>
              {members.map((m, i) => (
                <li key={i} style={s.person}>
                  <span style={s.avatar}>{(m.name || '?').trim().charAt(0)}</span>
                  {m.name}
                </li>
              ))}
            </ul>
          ) : (
            <small style={{ color: '#55687A' }}>עוד אף אחד לא הצטרף. מי שיצטרף יופיע כאן.</small>
          )}
        </div>
      ) : null}
    </section>
  );
}

const s = {
  box: { display: 'grid', gap: 10 },
  btn: { minHeight: 50 },
  err: { margin: 0, color: '#B42318', fontSize: 14 },
  members: { display: 'grid', gap: 8, background: '#fff', border: '1px solid #E4ECF2', borderRadius: 16, padding: 12 },
  list: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 8 },
  person: { display: 'flex', alignItems: 'center', gap: 6, background: '#FFF4E8', borderRadius: 999, padding: '4px 12px 4px 4px', fontWeight: 700 },
  avatar: { width: 28, height: 28, borderRadius: '50%', background: '#FFA14A', color: '#3B1C05', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 },
};
