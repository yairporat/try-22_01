'use client';

// "רק מקומות שלא הייתי בהם" – ואין מקומות חדשים שמתאימים: שואלים מה לעשות,
// במקום לערבב בשקט מקומות שכבר ביקרו בהם
import { useRouter } from '../lib/slideRouter';
import Suggestion, { suggestionHref } from './Suggestion';
import MessageBox, { MSG_TEXT } from './MessageBox';
import { inRegion } from '../lib/regions';
import { resetNavTo } from '../lib/nav';

// unvisited: כמה מקומות באזור עוד לא ביקרתי (גם כאלה שלא מתאימים לבחירה)
export default function NoFreshModal({ region, query, unvisited = 0, suggestion = null }) {
  const where = inRegion(region);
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
  const again = { label: 'להראות גם מקומות שכבר הייתי בהם', onClick: withVisited, soft: filtered || !!suggestion };
  const change = { label: filtered ? 'לשנות סגנון או סוגי מקומות' : 'לשנות את ההרפתקה', onClick: () => router.push('/new'), soft: !filtered || !!suggestion };
  // תמיד יש המלצה: הרפתקה דומה, עם מקומות חדשים
  const go = suggestion && {
    label: 'להראות לי את ההמלצה',
    onClick: () => {
      resetNavTo('/new');
      router.replace(suggestionHref(suggestion, new URLSearchParams(query)));
    },
  };
  return (
    <MessageBox
      full
      title={filtered ? `כבר הייתם בכל המקומות שמתאימים למה שבחרתם ${where}` : `כבר הייתם בכל המקומות ${where || 'שמתאימים'}!`}
      label="כבר הייתם בכל המקומות שמתאימים"
      actions={[go, again, change]}
    >
      <p style={MSG_TEXT}>
        {filtered
          ? `${where ? `${where} ` : ''}יש עוד ${unvisited === 1 ? 'מקום אחד' : `${unvisited} מקומות`} שלא הייתם בהם, אבל הם לא מתאימים לסגנון או לסוגי המקומות שבחרתם.${suggestion ? '' : ' אפשר לשנות את הבחירה – או לקבל גם מקומות שכבר הייתם בהם.'}`
          : `אין מקומות חדשים שמתאימים למה שבחרתם.${suggestion ? '' : ' מה עושים?'}`}
      </p>
      {suggestion ? <Suggestion title={suggestion.title} change={suggestion.change} meta={[suggestion.region, suggestion.duration, suggestion.style].filter(Boolean).join(' · ')} stops={suggestion.stops} totalMinutes={suggestion.totalMinutes} /> : null}
    </MessageBox>
  );
}
