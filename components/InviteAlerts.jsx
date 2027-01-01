'use client';

// התראה בצד המסך למי שהזמין: "מישהו הצטרף להרפתקה". לחיצה פותחת מי הצטרף, ו"קיבלתי" מעלים את ההתראה.

import { DialogX } from './DialogKeeper';
import Face from './Face';
import Icon from './Icon';
import { useEffect, useState } from 'react';
import { BTN } from '../lib/ui';
import { groupGet, markGroupBonus, myGroups } from '../lib/invitesClient';
import { GROUP_BONUS, avatarFace } from '../lib/avatars';
import { awardAdventure } from '../lib/profile';

// בונוס קבוצתי: בודקים את ההרפתקאות הקבוצתיות שלי – כשכל המשתתפים סיימו, כל אחד מקבל את הבונוס (פעם אחת)
async function checkGroupBonuses() {
  const won = [];
  const all = myGroups();
  for (const [id, g] of Object.entries(all)) {
    if (g.bonus || Date.now() - (g.at || 0) > 30 * 86400000) continue;
    const d = await groupGet(id);
    if (!d?.joined || !d.allFinished) continue;
    try {
      awardAdventure(`group-${id}`, `בונוס קבוצתי · ${d.adventure?.title || g.title}`, GROUP_BONUS);
    } catch {}
    markGroupBonus(id);
    won.push(d.adventure?.title || g.title);
  }
  return won;
}

export default function InviteAlerts() {
  const [joins, setJoins] = useState([]);
  const [open, setOpen] = useState(false);
  const [bonus, setBonus] = useState([]); // הרפתקאות קבוצתיות שכולם סיימו – קיבלתי בונוס

  useEffect(() => {
    const load = () => {
      fetch('/api/invites/notifications', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => setJoins(d.joins || []))
        .catch(() => {});
      checkGroupBonuses().then((won) => won.length && setBonus((b) => [...b, ...won]));
    };
    load();
    const t = setInterval(load, 60000);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // אישור / דחייה של בקשה להצטרף
  async function decide(j, approve) {
    setJoins((list) => list.filter((x) => x !== j));
    await fetch(`/api/invites/${encodeURIComponent(j.invite_id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: approve ? 'approve' : 'decline', key: j.key }),
    }).catch(() => {});
  }

  async function ack() {
    const ids = [...new Set(joins.filter((j) => j.status !== 'pending').map((j) => j.invite_id))];
    setOpen(false);
    setJoins((list) => list.filter((j) => j.status === 'pending'));
    await fetch('/api/invites/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {});
  }

  const bonusToast = bonus.length ? (
    <div role="status" className="l-floatTop" style={s.bonus}>
      <span style={{ color: '#B4561B', display: 'flex' }} aria-hidden="true"><Icon name="gift" size={28} /></span>
      <span style={{ flex: 1 }}>
        <b>כולם סיימו את {bonus[0]}!</b>
        <br />
        קיבלת בונוס קבוצתי של <bdi dir="ltr">+{GROUP_BONUS}</bdi> נקודות
      </span>
      <button type="button" style={{ ...BTN, width: 'auto', minHeight: 40, padding: '8px 14px', fontSize: 15 }} onClick={() => setBonus((b) => b.slice(1))}>
        קיבלתי
      </button>
    </div>
  ) : null;

  if (!joins.length) return bonusToast;
  const first = joins[0];
  const asking = joins.filter((j) => j.status === 'pending');
  const joined = joins.filter((j) => j.status !== 'pending');
  return (
    <>
      {bonusToast}
      <button type="button" className="l-edgeR" style={s.tab} onClick={() => setOpen(true)} aria-label={`${joins.length} בקשות והצטרפויות להרפתקה שלך`}>
        <span style={s.badge}>{joins.length}</span>
        <span style={s.tabText}>
          {joins.length > 1 ? (asking.length ? 'מבקשים להצטרף!' : 'הצטרפו חדשים!') : first.status === 'pending' ? `${first.name || 'מישהו'} רוצה להצטרף` : `${first.name || 'מישהו'} הצטרף/ה!`}
        </span>
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-label="מי הצטרף" dir="rtl" style={s.back} onClick={() => setOpen(false)}>
          <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
            <div className="thv-grip" aria-hidden="true" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ ...s.title, flex: 1 }}>{asking.length ? 'מבקשים להצטרף להרפתקה שלך' : 'הצטרפו להרפתקה שלך'}</h3>
              <DialogX onClick={() => setOpen(false)} />
            </div>
            <ul style={s.list}>
              {asking.map((j) => (
                <li key={j.invite_id + j.key} style={s.row}>
                  {j.avatar ? <Face avatar={j.avatar} name={j.name} style={s.face} /> : <span style={s.avatar}>{(j.name || '?').trim().charAt(0)}</span>}
                  <span style={{ display: 'grid', flex: 1, minWidth: 0 }}>
                    <b>{j.name || 'מטייל/ת'}</b>
                    <small style={{ color: '#6B6157' }}>{j.title}</small>
                  </span>
                  <button type="button" style={s.yes} onClick={() => decide(j, true)}>
                    אישור
                  </button>
                  <button type="button" style={s.no} onClick={() => decide(j, false)} aria-label={`דחיית ${j.name}`}>
                    ✕
                  </button>
                </li>
              ))}
              {joined.map((j, i) => (
                <li key={i} style={s.row}>
                  {j.avatar ? <Face avatar={j.avatar} name={j.name} style={s.face} /> : <span style={s.avatar}>{(j.name || '?').trim().charAt(0)}</span>}
                  <span style={{ display: 'grid' }}>
                    <b>{j.name || 'מטייל/ת'} הצטרף/ה</b>
                    <small style={{ color: '#6B6157' }}>{j.title}</small>
                  </span>
                </li>
              ))}
            </ul>
            {joined.length ? (
              <button type="button" style={BTN} onClick={ack}>
                קיבלתי
              </button>
            ) : (
              <button type="button" style={{ ...BTN, background: '#FFE2C2', boxShadow: 'none' }} onClick={() => setOpen(false)}>
                אחר כך
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

const s = {
  bonus: { position: 'fixed', top: 'calc(12px + env(safe-area-inset-top))', left: 12, right: 12, maxWidth: 480, margin: '0 auto', zIndex: 3600, display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '2px solid #E8782A', borderRadius: 20, padding: 12, boxShadow: '0 10px 30px rgba(0,0,0,.18)', fontSize: 15, lineHeight: 1.4 },
  // לשונית קטנה שמבצבצת מצד ימין של המסך
  tab: { position: 'fixed', right: 0, top: '38%', zIndex: 3500, display: 'flex', alignItems: 'center', gap: 8, maxWidth: 210, border: 0, borderRadius: '18px 0 0 18px', background: '#E8782A', color: '#3B1C05', boxShadow: '0 6px 16px rgba(0,0,0,.18)', padding: '10px 12px 10px 14px', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit', animation: 'thvPop .4s ease-out' },
  badge: { minWidth: 24, height: 24, borderRadius: 12, background: '#fff', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 },
  tabText: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  back: { position: 'fixed', inset: 0, background: 'rgba(18,50,74,.45)', zIndex: 4000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', width: '100%', maxWidth: 520, borderRadius: '28px 28px 0 0', padding: '18px 18px calc(22px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 14, fontFamily: '"Rubik", system-ui, sans-serif', color: '#1F2A33' },
  title: { margin: 0, fontSize: 20, textAlign: 'center' },
  list: { margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 10, maxHeight: '45vh', overflow: 'auto' },
  row: { display: 'flex', alignItems: 'center', gap: 10 },
  face: { width: 42, height: 42, borderRadius: '50%', flex: '0 0 auto', boxShadow: '0 1px 3px rgba(0,0,0,.2)' },
  yes: { border: 0, borderRadius: 14, background: '#2F8F3E', color: '#fff', fontWeight: 800, padding: '10px 14px', boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15 },
  no: { border: 0, borderRadius: 14, background: '#F3EDE4', color: '#6B6157', fontWeight: 800, width: 42, height: 42, cursor: 'pointer', fontFamily: 'inherit', fontSize: 17 },
  avatar: { width: 38, height: 38, borderRadius: '50%', background: '#E8782A', color: '#3B1C05', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 17, flex: '0 0 auto' },
};
