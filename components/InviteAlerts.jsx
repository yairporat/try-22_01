'use client';

// התראה בצד המסך למי שהזמין: "מישהו הצטרף להרפתקה". לחיצה פותחת מי הצטרף, ו"קיבלתי" מעלים את ההתראה.

import { useEffect, useState } from 'react';
import { BTN } from '../lib/ui';

export default function InviteAlerts() {
  const [joins, setJoins] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = () =>
      fetch('/api/invites/notifications', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => setJoins(d.joins || []))
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  async function ack() {
    const ids = [...new Set(joins.map((j) => j.invite_id))];
    setOpen(false);
    setJoins([]);
    await fetch('/api/invites/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {});
  }

  if (!joins.length) return null;
  const first = joins[0];
  return (
    <>
      <button type="button" style={s.tab} onClick={() => setOpen(true)} aria-label={`${joins.length} הצטרפו להרפתקה שלך`}>
        <span style={s.badge}>{joins.length}</span>
        <span style={s.tabText}>🙋 {joins.length === 1 ? `${first.name || 'מישהו'} הצטרף/ה!` : 'הצטרפו חדשים!'}</span>
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-label="מי הצטרף" dir="rtl" style={s.back} onClick={() => setOpen(false)}>
          <div style={s.sheet} onClick={(e) => e.stopPropagation()}>
            <h3 style={s.title}>🙋 הצטרפו להרפתקה שלך</h3>
            <ul style={s.list}>
              {joins.map((j, i) => (
                <li key={i} style={s.row}>
                  <span style={s.avatar}>{(j.name || '?').trim().charAt(0)}</span>
                  <span style={{ display: 'grid' }}>
                    <b>{j.name || 'מטייל/ת'}</b>
                    <small style={{ color: '#55687A' }}>{j.title}</small>
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" style={BTN} onClick={ack}>
              קיבלתי
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const s = {
  // לשונית קטנה שמבצבצת מצד ימין של המסך
  tab: { position: 'fixed', right: 0, top: '38%', zIndex: 3500, display: 'flex', alignItems: 'center', gap: 8, maxWidth: 210, border: 0, borderRadius: '18px 0 0 18px', background: '#FFA14A', color: '#3B1C05', boxShadow: '0 4px 0 #D9741F, 0 6px 16px rgba(0,0,0,.18)', padding: '10px 12px 10px 14px', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', animation: 'thvPop .4s ease-out' },
  badge: { minWidth: 24, height: 24, borderRadius: 12, background: '#fff', color: '#C2520F', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900 },
  tabText: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  back: { position: 'fixed', inset: 0, background: 'rgba(18,50,74,.45)', zIndex: 4000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { background: '#fff', width: '100%', maxWidth: 520, borderRadius: '28px 28px 0 0', padding: '18px 18px calc(22px + env(safe-area-inset-bottom))', boxSizing: 'border-box', display: 'grid', gap: 14, fontFamily: '"Rubik", system-ui, sans-serif', color: '#12324A' },
  title: { margin: 0, fontSize: 20, textAlign: 'center' },
  list: { margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 10, maxHeight: '45vh', overflow: 'auto' },
  row: { display: 'flex', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: '50%', background: '#FFA14A', color: '#3B1C05', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 17, flex: '0 0 auto' },
};
