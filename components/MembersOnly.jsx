'use client';

// במקום מסך שרק משתמשים רשומים רואים (מפות של אחרים). next – לאן חוזרים אחרי הכניסה
import { useRouter } from '../lib/slideRouter';
import { BTN } from '../lib/ui';

export default function MembersOnly({ next }) {
  const router = useRouter();
  const go = (mode) => router.push(`/profile?mode=${mode}&next=${encodeURIComponent(next)}`);
  return (
    <section style={s.box}>
      <h1 style={s.title}>רק למשתמשים רשומים</h1>
      <p style={s.text}>המפות של האחרים פתוחות רק למי שיש לו חשבון.</p>
      <button type="button" style={{ ...BTN, width: '100%' }} onClick={() => go('login')}>
        כניסה לחשבון
      </button>
      <button type="button" style={s.link} onClick={() => go('signup')}>
        אין לי חשבון – הרשמה
      </button>
    </section>
  );
}

const s = {
  box: { display: 'grid', gap: 10, justifyItems: 'center', textAlign: 'center', background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 22, padding: 20 },
  title: { margin: 0, fontSize: 20, fontWeight: 800 },
  text: { margin: 0, color: '#6B6157', fontSize: 15, lineHeight: 1.5 },
  link: { minHeight: 44, border: 0, background: 'none', color: '#B4561B', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
};
