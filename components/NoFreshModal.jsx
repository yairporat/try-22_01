'use client';

// "רק מקומות שלא הייתי בהם" – ואין מקומות חדשים שמתאימים: שואלים מה לעשות,
// במקום לערבב בשקט מקומות שכבר ביקרו בהם
import { useRouter } from '../lib/slideRouter';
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
        <div style={{ display: 'flex', justifyContent: 'center' }} aria-hidden="true">
          <span style={{ width: 64, height: 64, borderRadius: '50%', background: '#FFF0DF', color: '#E8782A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="map" size={34} />
          </span>
        </div>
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

// באותו סגנון כמו שאר החלונות באפליקציה (כמו "יש לך כבר 3 הרפתקאות שמורות")
const st = {
  back: { position: 'fixed', inset: 0, background: 'rgba(31,42,51,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000, padding: 18 },
  sheet: { background: '#FBF8F3', borderRadius: 22, padding: '20px 16px 16px', width: '100%', maxWidth: 420, display: 'grid', gap: 12, direction: 'rtl', boxSizing: 'border-box', fontFamily: '"Rubik", system-ui, sans-serif', color: '#1F2A33' },
  title: { margin: 0, fontSize: 20, fontWeight: 800, textAlign: 'center', lineHeight: 1.35, fontFamily: 'inherit', color: '#1F2A33' },
  text: { margin: 0, textAlign: 'center', color: '#6B6157', lineHeight: 1.5, fontSize: 15 },
};
