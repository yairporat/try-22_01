'use client';

// מפעיל את הסנכרון בין מכשירים (lib/sync.js) בכל דף,
// ומקפיץ הודעה כשהמנהל שלח מטבעות ("קיבלת 50 מטבעות!"), או כשמקום שהמשתמש הציע נכנס לאפליקציה – המטבעות נכנסים לארנק.

import { useEffect, useState } from 'react';
import { installSync } from '../lib/sync';
import { thumb } from '../lib/img';
import { adjustCoins, loadProfile } from '../lib/profile';

const AGAIN = 60000; // חזרו לאפליקציה בלי לסגור אותה: בודקים שוב, לא יותר מפעם בדקה
let last = 0;
let busy = false;

export default function SyncAgent() {
  const [gift, setGift] = useState(null); // { amount, reasons, coins, places }

  useEffect(() => {
    installSync();
    let t;
    const look = async () => {
      if (busy || Date.now() - last < AGAIN || !loadProfile()?.email) return;
      // חלון אחר פתוח – מחכים שייסגר, כדי שההודעה לא תכסה אותו
      if (document.querySelector('[role="dialog"]')) return void (t = setTimeout(look, 2000));
      busy = true;
      last = Date.now();
      try {
        const { gifts } = await (await fetch('/api/gifts', { cache: 'no-store' })).json();
        if (!gifts?.length) return;
        // קודם מאשרים לשרת (כדי שלא יתווספו פעמיים), ורק אז מוסיפים לארנק
        const ok = await fetch('/api/gifts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: gifts.map((g) => g.id) }) });
        if (!ok.ok) return;
        let wallet = null;
        for (const g of gifts) wallet = adjustCoins(g.amount, g.reason || (g.amount > 0 ? 'מתנה מהמנהל' : 'עדכון מהמנהל'));
        const amount = gifts.reduce((x, g) => x + g.amount, 0);
        window.dispatchEvent(new Event('thv-coins')); // המונה שבמסך מתעדכן מיד
        setGift({ amount, reasons: gifts.filter((g) => !g.place).map((g) => g.reason).filter(Boolean), coins: wallet?.coins, places: gifts.map((g) => g.place).filter(Boolean) });
      } catch {
      } finally {
        busy = false;
      }
    };
    const again = (wait) => {
      clearTimeout(t);
      t = setTimeout(look, wait);
    };
    const back = () => document.visibilityState === 'visible' && again(800);
    again(1500); // אחרי שהנתונים מהשרת נטענו
    document.addEventListener('visibilitychange', back);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);

  if (!gift) return null;
  const plus = gift.amount >= 0;
  if (gift.places.length) {
    const one = gift.places.length === 1;
    const image = gift.places.find((p) => p.image)?.image;
    return (
      <div role="dialog" aria-modal="true" aria-label="המקום שהצעת נכנס לאפליקציה" dir="rtl" style={s.overlay} onClick={() => setGift(null)}>
        <div style={{ ...s.box, padding: '18px 18px 20px' }} onClick={(e) => e.stopPropagation()}>
          {image ? <img src={thumb(image, 640)} alt="" style={s.photo} /> : null}
          <h2 style={s.title}>{one ? 'המקום שהצעת נכנס לאפליקציה!' : 'המקומות שהצעת נכנסו לאפליקציה!'}</h2>
          <b style={{ fontSize: 17 }}>{gift.places.map((p) => p.name).join(' · ')}</b>
          <p style={s.text}>{one ? 'אישרנו אותו, ועכשיו כולם יכולים לצאת אליו. תודה!' : 'אישרנו אותם, ועכשיו כולם יכולים לצאת אליהם. תודה!'}</p>
          <p style={s.coins}><img src="/coin.png" alt="" style={{ width: 34, height: 34 }} /> {plus ? `קיבלת ${gift.amount} מטבעות` : `ירדו ${Math.abs(gift.amount)} מטבעות`}</p>
          {gift.reasons.length ? <p style={s.text}>כולל: {gift.reasons.join(' · ')}</p> : null}
          {gift.coins != null ? <p style={s.text}>עכשיו יש לך <b>{gift.coins}</b> מטבעות</p> : null}
          <button type="button" data-close="" style={s.btn} onClick={() => setGift(null)} autoFocus>
            קיבלתי
          </button>
        </div>
      </div>
    );
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="מטבעות חדשים" dir="rtl" style={s.overlay} onClick={() => setGift(null)}>
      <div style={s.box} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'center' }} aria-hidden="true"><img src="/coin.png" alt="" style={{ width: 64, height: 64 }} /></div>
        <h2 style={s.title}>{plus ? `קיבלת ${gift.amount} מטבעות!` : `ירדו ${Math.abs(gift.amount)} מטבעות`}</h2>
        {gift.reasons.length ? <p style={s.text}>{gift.reasons.join(' · ')}</p> : <p style={s.text}>{plus ? 'מתנה מצוות THV' : 'עדכון מצוות THV'}</p>}
        {gift.coins != null ? <p style={s.text}>עכשיו יש לך <b>{gift.coins}</b> מטבעות</p> : null}
        <button type="button" data-close="" style={s.btn} onClick={() => setGift(null)} autoFocus>
          קיבלתי
        </button>
      </div>
    </div>
  );
}

const s = {
  overlay: { position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(20,33,61,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 },
  box: { background: '#fff', borderRadius: 28, padding: '26px 22px', maxWidth: 340, width: '100%', textAlign: 'center', display: 'grid', gap: 8, boxShadow: '0 20px 50px rgba(0,0,0,.25)', fontFamily: '"Rubik", "Heebo", system-ui, sans-serif', color: '#1F2A33' },
  title: { margin: 0, fontSize: 24, fontWeight: 800 },
  text: { margin: 0, color: '#6B6157', lineHeight: 1.5 },
  photo: { width: '100%', height: 170, objectFit: 'cover', borderRadius: 18, display: 'block', marginBottom: 4 },
  coins: { margin: '4px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 20, fontWeight: 800 },
  btn: { marginTop: 8, border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '13px 0', boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit' },
};
