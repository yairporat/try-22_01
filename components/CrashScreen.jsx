'use client';

// מסך גיבוי: אם משהו נשבר בדף – הודעה ברורה בעברית וכפתורים, במקום מסך לבן באנגלית.
// ההרפתקה שמורה במכשיר, אז טעינה מחדש ממשיכה מאותו מקום.
import { useEffect } from 'react';
import { BTN, BTN_SOFT } from '../lib/ui';

export default function CrashScreen({ error }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main dir="rtl" style={{ position: 'fixed', inset: 0, zIndex: 5000, background: '#FBF8F3', color: '#1F2A33', fontFamily: '"Rubik", system-ui, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box' }}>
      <div style={{ display: 'grid', gap: 14, width: '100%', maxWidth: 360, textAlign: 'center' }}>
        <img src="/phoenix-pin-2.png" alt="" style={{ width: 96, justifySelf: 'center' }} />
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>משהו השתבש</h1>
        <p style={{ margin: 0, color: '#6B6157', lineHeight: 1.5 }}>ההרפתקה והמטבעות שלך שמורים. טעינה מחדש בדרך כלל פותרת את זה.</p>
        <button type="button" style={BTN} onClick={() => window.location.reload()}>
          טעינה מחדש
        </button>
        <button type="button" style={BTN_SOFT} onClick={() => window.location.assign('/new')}>
          למסך הבית
        </button>
      </div>
    </main>
  );
}
