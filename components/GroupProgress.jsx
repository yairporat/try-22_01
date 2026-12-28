'use client';

// הרפתקה קבוצתית – מה רואים בזמן ההרפתקה:
// useGroup – טוען את מצב הקבוצה (כל 20 שניות) ושולח את ההתקדמות שלי (לאילו תחנות הגעתי, איפה אני, אם סיימתי).
// GroupStrip – הסטטוס של כל משתתף: באיזו תחנה הוא, כמה תחנות עבר, ואם סיים. ומה עם הבונוס.
// StopFaces – העיגולים הקטנים ליד תחנה: מי כבר הגיע (✓ ירוק) ומי בדרך אליה עכשיו (כתום).

import Face from './Face';
import { useEffect, useRef, useState } from 'react';
import { groupGet, groupPost } from '../lib/invitesClient';
import { GROUP_BONUS, avatarFace } from '../lib/avatars';

export function useGroup(inviteId, progress) {
  const [group, setGroup] = useState(null);
  const sent = useRef('');
  useEffect(() => {
    if (!inviteId) return;
    let alive = true;
    const load = () => groupGet(inviteId).then((d) => alive && d && setGroup(d));
    load();
    const t = setInterval(load, 20000);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [inviteId]);
  // שולחים את ההתקדמות שלי כשהיא משתנה
  const key = progress ? JSON.stringify(progress) : '';
  useEffect(() => {
    if (!inviteId || !progress || key === sent.current) return;
    sent.current = key;
    groupPost(inviteId, { action: 'progress', ...progress }).then(() => groupGet(inviteId).then((d) => d && setGroup(d)));
  }, [inviteId, key]);
  return group;
}

const firstName = (n) => (n || '').trim().split(/\s+/)[0] || 'מטייל/ת';

export function GroupStrip({ group, stops }) {
  if ((group?.members?.length || 0) < 2) return null;
  const done = group.members.filter((m) => m.finished).length;
  return (
    <section style={s.strip} aria-label="הקבוצה">
      <div style={s.stripTop}>
        <b>ההרפתקה הקבוצתית</b>
        <small style={{ color: '#7A5410', fontWeight: 700 }}>
          {group.allFinished ? `כולם סיימו! +${GROUP_BONUS} בונוס` : `${done}/${group.members.length} סיימו · כשכולם יסיימו: +${GROUP_BONUS}`}
        </small>
      </div>
      <ul style={s.people}>
        {group.members.map((m, i) => (
          <li key={i} style={s.person}>
            <Face avatar={m.avatar} name={m.name} style={{ ...s.face, borderColor: m.finished ? '#22A06B' : '#F26B1D' }} />
            <span style={{ display: 'grid', lineHeight: 1.2 }}>
              <b style={{ fontSize: 13 }}>{firstName(m.name)}</b>
              <small style={{ fontSize: 11, color: '#55687A' }}>
                {m.finished
                  ? `סיים/ה ✓ · ${m.reached.length}/${stops.length} תחנות`
                  : Number.isInteger(m.atStop) && stops[m.atStop]
                    ? `תחנה ${m.atStop + 1}/${stops.length} · ${stops[m.atStop].name}`
                    : m.reached.length
                      ? `${m.reached.length}/${stops.length} תחנות`
                      : 'עוד לא יצא/ה'}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StopFaces({ group, stop, index }) {
  if (!group?.members?.length) return null;
  const here = group.members.filter((m) => m.reached.includes(stop.id) || (!m.finished && m.atStop === index));
  if (!here.length) return null;
  return (
    <span style={s.faces}>
      {here.map((m, i) => {
        const reached = m.reached.includes(stop.id);
        return (
          <span key={i} style={s.chip} title={`${m.name}: ${reached ? 'הגיע/ה לכאן' : 'בדרך לכאן'}`}>
            <Face avatar={m.avatar} name={m.name} style={{ ...s.mini, borderColor: reached ? '#22A06B' : '#F26B1D' }} />
            <span style={s.chipName}>
              {firstName(m.name)} {reached ? '✓' : '…'}
            </span>
          </span>
        );
      })}
    </span>
  );
}

const s = {
  strip: { background: '#FFF4E8', border: '2px solid #FFD2A6', borderRadius: 18, padding: 10, display: 'grid', gap: 8, margin: '0 0 12px' },
  stripTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  people: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', gap: 10, overflowX: 'auto' },
  person: { display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 auto' },
  face: { width: 38, height: 38, borderRadius: '50%', border: '3px solid', boxSizing: 'border-box', background: '#fff' },
  faces: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fff', border: '1px solid #E4ECF2', borderRadius: 999, padding: '2px 8px 2px 2px' },
  mini: { width: 24, height: 24, borderRadius: '50%', border: '2px solid', boxSizing: 'border-box' },
  chipName: { fontSize: 11, fontWeight: 800, color: '#1F2A33' },
};
