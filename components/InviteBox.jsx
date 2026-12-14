'use client';

// "הזמנת משתתפים" במסך ההרפתקה, לפני היציאה (רק למי שיצר את ההרפתקה): בוחרים את הדמות שלי,
// ויוצרים הזמנה שפותחת את וואטסאפ עם הודעה מוכנה (מה ההרפתקה, תאריך, שעה, זמן ותחנות + קישור להצטרפות).
// מתחת – מי כבר הצטרף, עם הדמויות.

import { useEffect, useState } from 'react';
import { loadProfile } from '../lib/profile';
import { createInviteLink, groupGet, groupPost, inviteFor, inviteMessage, myAvatar, openWhatsApp, rememberGroup, saveInviteFor, setMyAvatar } from '../lib/invitesClient';
import { avatarFace } from '../lib/avatars';
import AvatarPicker from './AvatarPicker';
import { BTN_SOFT } from '../lib/ui';

export default function InviteBox({ adventure, dateStr, originLabel }) {
  const key = (adventure?.stops || []).map((s) => s.id).join('+');
  const [inviteId, setInviteId] = useState(null);
  const [members, setMembers] = useState([]);
  const [pending, setPending] = useState([]); // מבקשים להצטרף – מחכים לאישור שלי
  const [taken, setTaken] = useState([]);
  const [avatar, setAvatar] = useState('hiker');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choosing, setChoosing] = useState(false); // פתחו את ההזמנה – בוחרים דמות ושולחים

  useEffect(() => {
    setInviteId(inviteFor(adventure));
    setAvatar(myAvatar());
  }, [key]);

  const load = () =>
    inviteId &&
    groupGet(inviteId).then((d) => {
      if (!d) return;
      setMembers(d.members || []);
      setPending(d.pending || []);
      setTaken(d.takenAvatars || []);
      if (d.myAvatar) setAvatar(d.myAvatar);
    });
  useEffect(() => {
    if (!inviteId) return setMembers([]);
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [inviteId]);

  async function pick(id) {
    setAvatar(id);
    setMyAvatar(id);
    if (inviteId) {
      await groupPost(inviteId, { action: 'join', avatar: id }); // מחליף את הדמות שלי בהזמנה
      load();
    }
  }

  async function decide(m, approve) {
    setPending((p) => p.filter((x) => x.key !== m.key));
    await groupPost(inviteId, { action: approve ? 'approve' : 'decline', key: m.key });
    load();
  }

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
        ({ id, url } = await createInviteLink(adv, dateStr, avatar));
        saveInviteFor(adventure, id);
        rememberGroup(id, adventure.title);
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
      {inviteId || choosing ? (
        <div style={s.pickBox}>
          <b style={{ fontSize: 15 }}>הדמות שלך בהרפתקה</b>
          <AvatarPicker compact value={avatar} taken={taken} onChange={pick} />
        </div>
      ) : null}
      <button type="button" style={{ ...BTN_SOFT, ...s.btn }} onClick={inviteId || choosing ? invite : () => setChoosing(true)} disabled={busy}>
        {busy ? 'רגע...' : inviteId ? '👥 שליחת ההזמנה שוב בוואטסאפ' : choosing ? '📲 שליחת ההזמנה בוואטסאפ' : '👥 הזמנת משתתפים'}
      </button>
      {error ? (
        <p role="alert" style={s.err}>
          {error}
        </p>
      ) : null}
      {inviteId ? (
        <div style={s.members}>
          <b>🙋 בהרפתקה ({members.length})</b>
          <ul style={s.list}>
            {members.map((m, i) => (
              <li key={i} style={s.person}>
                <img src={avatarFace(m.avatar)} alt="" style={s.face} />
                {m.isOwner ? 'את/ה' : m.name}
              </li>
            ))}
          </ul>
          {pending.length ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <b style={{ color: '#C2520F' }}>⏳ מבקשים להצטרף ({pending.length})</b>
              {pending.map((m) => (
                <div key={m.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img src={avatarFace(m.avatar)} alt="" style={s.face} />
                  <b style={{ flex: 1 }}>{m.name}</b>
                  <button type="button" style={s.yes} onClick={() => decide(m, true)}>
                    אישור
                  </button>
                  <button type="button" style={s.no} onClick={() => decide(m, false)} aria-label={`דחיית ${m.name}`}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {members.length < 2 ? <small style={{ color: '#55687A' }}>עוד אף אחד לא הצטרף. מי שיצטרף יופיע כאן.</small> : null}
          <small style={{ color: '#55687A' }}>🎁 כשכל המשתתפים מסיימים – כולם מקבלים בונוס. אחרי שיוצאים לדרך אי אפשר להצטרף.</small>
        </div>
      ) : null}
    </section>
  );
}

const s = {
  box: { display: 'grid', gap: 10 },
  pickBox: { display: 'grid', gap: 6, background: '#fff', border: '1px solid #E4ECF2', borderRadius: 16, padding: 10 },
  btn: { minHeight: 50 },
  err: { margin: 0, color: '#B42318', fontSize: 14 },
  members: { display: 'grid', gap: 8, background: '#fff', border: '1px solid #E4ECF2', borderRadius: 16, padding: 12 },
  list: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 8 },
  person: { display: 'flex', alignItems: 'center', gap: 6, background: '#FFF4E8', borderRadius: 999, padding: '3px 12px 3px 3px', fontWeight: 700 },
  yes: { border: 0, borderRadius: 12, background: '#22A06B', color: '#fff', fontWeight: 800, padding: '8px 12px', boxShadow: '0 3px 0 #17784F', cursor: 'pointer', fontFamily: 'inherit' },
  no: { border: 0, borderRadius: 12, background: '#EEF2F6', color: '#55687A', fontWeight: 800, width: 38, height: 38, cursor: 'pointer', fontFamily: 'inherit' },
  face: { width: 30, height: 30, borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 1px 3px rgba(0,0,0,.2)' },
};
