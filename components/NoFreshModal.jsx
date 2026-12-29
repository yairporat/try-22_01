'use client';

// "רק מקומות שלא הייתי בהם" – ואין מקומות חדשים שמתאימים: שואלים מה לעשות,
// במקום לערבב בשקט מקומות שכבר ביקרו בהם
import { useRouter } from '../lib/slideRouter';
import MessageBox, { MSG_TEXT } from './MessageBox';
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
  const again = { label: 'להראות גם מקומות שכבר הייתי בהם', onClick: withVisited, soft: filtered };
  const change = { label: filtered ? 'לשנות סגנון או סוגי מקומות' : 'לשנות את ההרפתקה', onClick: () => router.push('/new'), soft: !filtered };
  return (
    <MessageBox
      full
      title={filtered ? `כבר הייתם בכל המקומות שמתאימים למה שבחרתם ${where}` : `כבר הייתם בכל המקומות ${where || 'שמתאימים'}!`}
      label="כבר הייתם בכל המקומות שמתאימים"
      actions={[again, change]}
    >
      <p style={MSG_TEXT}>
        {filtered
          ? `${where ? `${where} ` : ''}יש עוד ${unvisited === 1 ? 'מקום אחד' : `${unvisited} מקומות`} שלא הייתם בהם, אבל הם לא מתאימים לסגנון או לסוגי המקומות שבחרתם. אפשר לשנות את הבחירה – או לקבל גם מקומות שכבר הייתם בהם.`
          : 'אין מקומות חדשים שמתאימים למה שבחרתם. מה עושים?'}
      </p>
    </MessageBox>
  );
}
