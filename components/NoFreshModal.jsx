'use client';

// "רק מקומות שלא הייתי בהם" – ואין מקומות חדשים שמתאימים: שואלים מה לעשות,
// במקום לערבב בשקט מקומות שכבר ביקרו בהם
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import { BTN, BTN_SOFT } from '../lib/ui';
import { resetNavTo } from '../lib/nav';

// unvisited: כמה מקומות באזור עוד לא ביקרתי (גם כאלה שלא מתאימים לבחירה)
export default function NoFreshModal({ region, query, unvisited = 0 }) {
  const where = region ? `ב${region}` : '';
  // יש עוד מקומות חדשים באזור – רק שהם לא מתאימים לסגנון / לסוגים שבחרתם
  const filtered = unvisited > 0;
  const router = useRouter();
  const withVisited = () => {
    const q = new URLSearchParams(query);
    q.set('newOnly', '0');
    q.delete('exclude');
    q.set('t', String(Date.now()));
    // "חזרה" מהתוצאות מובילה למסך בחירת ההרפתקה, לא בחזרה לחלון הזה
    resetNavTo('/new');
    router.replace(`${window.location.pathname}?${q.toString()}`);
  };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="nofresh-title" style={st.back}>
      <div style={st.sheet}>
        <div style={{ display: 'flex', justifyContent: 'center', color: '#B4561B' }} aria-hidden="true"><Icon name="map" size={44} /></div>
        <h2 id="nofresh-title" style={st.title}>
          {filtered ? `כבר הייתם בכל המקומות שמתאימים למה שבחרתם ${where}` : `כבר הייתם בכל המקומות ${where || 'שמתאימים'}!`}
        </h2>
        <p style={st.text}>
          {filtered
            ? `${where ? `${where} ` : ''}יש עוד ${unvisited === 1 ? 'מקום אחד' : `${unvisited} מקומות`} שלא הייתם בהם, אבל הם לא מתאימים לסגנון או לסוגי המקומות שבחרתם. אפשר לשנות את הבחירה – או לקבל גם מקומות שכבר הייתם בהם.`
            : 'אין מקומות חדשים שמתאימים למה שבחרתם. מה עושים?'}
        </p>
        <button type="button" style={filtered ? BTN_SOFT : BTN} onClick={withVisited}>
          להראות גם מקומות שכבר הייתי בהם
        </button>
        <button type="button" style={filtered ? BTN : BTN_SOFT} onClick={() => router.push('/new')}>
          {filtered ? 'לשנות סגנון או סוגי מקומות' : 'לשנות את ההרפתקה'}
        </button>
      </div>
    </div>
  );
}

const st = {
  back: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 60, padding: 12 },
  sheet: { background: '#fff', borderRadius: 24, padding: '20px 18px', width: '100%', maxWidth: 460, display: 'grid', gap: 12, direction: 'rtl', boxShadow: '0 10px 40px rgba(0,0,0,0.2)' },
  title: { margin: 0, fontSize: 21, textAlign: 'center' },
  text: { margin: 0, textAlign: 'center', color: '#5B6B7A' },
};
