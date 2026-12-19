'use client';

// מפעיל את הסנכרון בין מכשירים (lib/sync.js) בכל דף,
// ומקפיץ הודעה כשהמנהל שלח מטבעות ("קיבלת 50 מטבעות!") – המטבעות נכנסים לארנק.

import { useEffect, useState } from 'react';
import { installSync } from '../lib/sync';
import { adjustCoins, loadProfile } from '../lib/profile';

let checked = false; // פעם אחת לכל פתיחה של האפליקציה

export default function SyncAgent() {
  const [gift, setGift] = useState(null); // { amount, reasons, coins }

  useEffect(() => {
    installSync();
    if (checked) return;
    const t = setTimeout(async () => {
      if (checked || !loadProfile()?.email) return;
      checked = true;
      try {
        const { gifts } = await (await fetch('/api/gifts', { cache: 'no-store' })).json();
        if (!gifts?.length) return;
        // קודם מאשרים לשרת (כדי שלא יתווספו פעמיים), ורק אז מוסיפים לארנק
        const ok = await fetch('/api/gifts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: gifts.map((g) => g.id) }) });
        if (!ok.ok) return;
        let wallet = null;
        for (const g of gifts) wallet = adjustCoins(g.amount, g.reason || (g.amount > 0 ? 'מתנה מהמנהל' : 'עדכון מהמנהל'));
        const amount = gifts.reduce((x, g) => x + g.amount, 0);
        setGift({ amount, reasons: gifts.map((g) => g.reason).filter(Boolean), coins: wallet?.coins });
      } catch {}
    }, 1500); // אחרי שהנתונים מהשרת נטענו
    return () => clearTimeout(t);
  }, []);

  if (!gift) return null;
  const plus = gift.amount >= 0;
  return (
    <div role="dialog" aria-modal="true" aria-label="מטבעות חדשים" dir="rtl" style={s.overlay} onClick={() => setGift(null)}>
      <div style={s.box} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'center' }} aria-hidden="true"><img src="/coin.png" alt="" style={{ width: 64, height: 64 }} /></div>
        <h2 style={s.title}>{plus ? `קיבלת ${gift.amount} מטבעות!` : `ירדו ${Math.abs(gift.amount)} מטבעות`}</h2>
        {gift.reasons.length ? <p style={s.text}>{gift.reasons.join(' · ')}</p> : <p style={s.text}>{plus ? 'מתנה מצוות THV' : 'עדכון מצוות THV'}</p>}
        {gift.coins != null ? <p style={s.text}>עכשיו יש לך <b>{gift.coins}</b> מטבעות</p> : null}
        <button type="button" style={s.btn} onClick={() => setGift(null)} autoFocus>
          איזה כיף!
        </button>
      </div>
    </div>
  );
}

const s = {
  overlay: { position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(20,33,61,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  box: { background: '#fff', borderRadius: 28, padding: '26px 22px', maxWidth: 340, width: '100%', textAlign: 'center', display: 'grid', gap: 8, boxShadow: '0 20px 50px rgba(0,0,0,.25)', fontFamily: '"Rubik", "Heebo", system-ui, sans-serif', color: '#14213D' },
  title: { margin: 0, fontSize: 24, fontWeight: 800 },
  text: { margin: 0, color: '#5B6677', lineHeight: 1.5 },
  btn: { marginTop: 8, border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '13px 0', boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit' },
};
