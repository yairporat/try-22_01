'use client';

// "יש לך הרפתקה אישית": חלון שקופץ פעם אחת כשהמנהל שלח הרפתקה, במסכים הראשיים בלבד.
// "אחר כך" – ההרפתקה מחכה בפרופיל.
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useRouter } from '../lib/slideRouter';
import { loadProfile } from '../lib/profile';
import { loadPersonal, markPersonal, personalHref, personalMeta } from '../lib/personal';
import MessageBox, { MSG_TEXT } from './MessageBox';

const WHERE = ['/new', '/recommended', '/profile', '/map'];
let checked = false; // פעם אחת לכל פתיחה של האפליקציה

export default function PersonalInbox() {
  const pathname = usePathname();
  const router = useRouter();
  const [item, setItem] = useState(null);
  const here = WHERE.includes(pathname);

  useEffect(() => {
    if (!here || checked) return undefined;
    let id;
    const look = async () => {
      if (checked || !loadProfile()?.email) return;
      // חלון אחר פתוח (למשל מתנת מטבעות) – מחכים שייסגר
      if (document.querySelector('[role="dialog"]')) return void (id = setTimeout(look, 2000));
      checked = true;
      const next = (await loadPersonal()).find((x) => !x.seen);
      if (next) setItem(next);
    };
    id = setTimeout(look, 2200);
    return () => clearTimeout(id);
  }, [here]);

  if (!item || !here) return null;
  const close = (action) => {
    markPersonal(item.id, action);
    setItem(null);
  };
  return (
    <MessageBox
      icon="gift"
      title="יש לך הרפתקה אישית!"
      label="הרפתקה אישית בשבילך"
      actions={[
        {
          label: 'לראות את ההרפתקה',
          onClick: () => {
            close('open');
            router.push(personalHref(item));
          },
        },
        { label: 'אחר כך', onClick: () => close('seen'), soft: true },
      ]}
    >
      <p style={MSG_TEXT}>{item.note || 'בחרנו במיוחד בשבילך הרפתקה שמתאימה לך.'}</p>
      <div style={{ background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: 14, display: 'grid', gap: 4, textAlign: 'center' }}>
        <b style={{ fontSize: 18 }}>{item.title}</b>
        <span style={MSG_TEXT}>{personalMeta(item)}</span>
      </div>
      <p style={{ ...MSG_TEXT, fontSize: 14 }}>היא מחכה לך גם בפרופיל.</p>
    </MessageBox>
  );
}
