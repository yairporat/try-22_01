'use client';

// הרפתקה אחת בכל פעם: כל עוד יש הרפתקה פעילה (גם בעצירה, וגם אחרי שסגרו ופתחו את האפליקציה), אין דרך להגיע להרפתקה אחרת.
// redirect – המסך מחזיר ישר להרפתקה הפעילה (המסכים שבוחרים בהם הרפתקה חדשה).
// בלי redirect – הודעה במקום המסך (כשפותחים הרפתקה מסוימת, למשל מהמומלצים).
// הזמנה לקבוצה (invite) עדיין נפתחת לצפייה, והיציאה לדרך עצמה חסומה ב-app/adventure/page.jsx.
import { useEffect, useLayoutEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { activeTrip } from '../lib/history';
import { navBack } from '../lib/nav';
import { loadProfile } from '../lib/profile';
import { useRouter } from '../lib/slideRouter';
import FlyingLoader from './FlyingLoader';
import MessageBox, { MSG_TEXT } from './MessageBox';

const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export default function OneAdventure({ redirect = false, children }) {
  const router = useRouter();
  const invite = useSearchParams().get('invite');
  const [trip, setTrip] = useState(undefined); // undefined = עוד לא בדקנו
  useBeforePaint(() => {
    const check = () => setTrip((loadProfile() && !invite && activeTrip()) || null);
    check();
    // חזרו לאפליקציה: בודקים שוב
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [invite]);
  useEffect(() => {
    if (trip && redirect) router.replace('/adventure/go');
  }, [trip, redirect]); // eslint-disable-line react-hooks/exhaustive-deps

  if (trip === null) return children;
  if (!trip || redirect) return <FlyingLoader full text="" />;
  return (
    <MessageBox
      full
      icon="route"
      title="אתם כבר באמצע הרפתקה"
      label="כבר באמצע הרפתקה"
      actions={[
        { label: 'חזרה להרפתקה הפעילה', onClick: () => router.replace('/adventure/go') },
        { label: 'סגירה', onClick: () => navBack(router), soft: true },
      ]}
    >
      <p style={MSG_TEXT}>כדי לצאת להרפתקה חדשה, צריך קודם לסיים את &quot;{trip.adventure.title}&quot;.</p>
    </MessageBox>
  );
}
