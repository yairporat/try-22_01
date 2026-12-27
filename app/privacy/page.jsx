'use client';

// מדיניות הפרטיות. פתוח לכולם, גם בלי חשבון.
// כשמוסיפים לאפליקציה מידע חדש שנשמר או שירות חיצוני חדש – מעדכנים גם כאן, ואת התאריך.
import { useSite } from '../../components/Site';
import { useRouter } from '../../lib/slideRouter';
import { navBack } from '../../lib/nav';
import { loadProfile } from '../../lib/profile';

const UPDATED = '26 בדצמבר 2026';

const PARTS = [
  {
    title: 'בקצרה',
    list: [
      'אנחנו שומרים את מה שצריך כדי לבנות לכם הרפתקאות ולזכור את ההתקדמות שלכם.',
      'אין באפליקציה פרסומות, ואנחנו לא מוכרים את המידע שלכם.',
      'אפשר למחוק את החשבון ואת הנתונים בכל רגע, מתוך האפליקציה.',
    ],
  },
  {
    title: 'מה נשמר',
    list: [
      ['פרטי החשבון', 'שם, אימייל, שם משתמש וסיסמה מוצפנת. אם מילאתם: שנת לידה, עיר, תמונת פרופיל וסוגי מקומות שאתם אוהבים.'],
      ['ההתקדמות שלכם', 'מטבעות, הישגים, מקומות שביקרתם בהם ומתי, מועדפים, הרפתקאות, המסע ונקודת היציאה שבחרתם.'],
      ['דירוגים, המלצות ותמונות', 'מה שכתבתם והעליתם על תחנות.'],
      ['הרפתקאות עם חברים', 'מי הצטרף, השם והתמונה שלו, ולאילו תחנות הגיע.'],
    ],
  },
  {
    title: 'מיקום',
    text: [
      'אם אישרתם, האפליקציה משתמשת במיקום שלכם כדי לחשב זמני נסיעה, להראות איפה אתם על המפה ולאמת שהגעתם לתחנה. היא מבקשת אותו רק כשהיא פתוחה.',
      'כדי לחשב מסלול, נקודת היציאה נשלחת לשרת שלנו ולשירותי הניווט שמופיעים בהמשך. איננו שומרים יומן של התנועה שלכם. נקודת היציאה האחרונה והתחנות שאומתו כן נשמרות.',
      'אפשר לבטל את ההרשאה בהגדרות הטלפון, ולבחור נקודת יציאה ידנית.',
    ],
  },
  {
    title: 'מי רואה מה',
    list: [
      ['כל המשתמשים', 'שם, שם משתמש, תמונת פרופיל, עיר, סוגי המקומות שאתם אוהבים, מספר ההרפתקאות והמקומות שביקרתם בהם. האימייל, המטבעות ותאריכי הביקור לא מוצגים. אפשר להסתיר את כל זה: פרופיל, הגדרות וחשבון, "המפה שלי גלויה לכולם".'],
      ['המלצות', 'המלצה או תמונה שבחרתם לשתף מוצגת לכולם עם השם הפרטי בלבד.'],
      ['חברים להרפתקה', 'מי שבאותה הרפתקה קבוצתית רואה את השם, התמונה וההתקדמות שלכם בה.'],
      ['מנהל האפליקציה', 'רואה את פרטי החשבון, ההתקדמות והדירוגים, כדי להפעיל את האפליקציה, לעזור ולשלוח הרפתקאות אישיות. הסיסמה לא גלויה גם לו. כשנרשמים, נשלחת אליו הודעה עם השם והאימייל.'],
    ],
  },
  {
    title: 'שירותים שעוזרים לנו',
    text: ['אנחנו משתמשים בשירותים חיצוניים, וכל אחד מקבל את מה שדרוש לתפקיד שלו:'],
    list: [
      ['אחסון והפעלה', 'Vercel ו-Supabase.'],
      ['מפות, חיפוש כתובת וזמני נסיעה', 'Google, TomTom, OpenRouteService, OSRM, OpenStreetMap ו-OpenFreeMap. הם מקבלים נקודות על המפה או כתובת, בלי השם והאימייל שלכם.'],
      ['תחזית מזג האוויר', 'השירות המטאורולוגי של נורווגיה (MET Norway). הוא מקבל אזור כללי על המפה, בלי שום פרט עליכם.'],
      ['שליחת קוד הכניסה במייל', 'Google או Resend.'],
      ['התראות לטלפון', 'אם אישרתם: שירות ההתראות של הטלפון או הדפדפן, למשל של Apple או Google.'],
    ],
    after: 'כשלוחצים על ניווט, עוברים לאפליקציה אחרת כמו Waze, ושם חלה המדיניות שלה.',
  },
  {
    title: 'מה נשמר בטלפון',
    text: ['עותק של ההתקדמות נשמר בטלפון, כדי שהאפליקציה תעבוד מהר. עוגייה אחת זוכרת שאתם מחוברים, למשך שנה. אין עוגיות פרסום או מעקב.'],
  },
  {
    title: 'מחיקת החשבון',
    text: [
      'בפרופיל נכנסים ל"הגדרות וחשבון" ולוחצים "מחיקת חשבון". המחיקה מיידית ואי אפשר לבטל אותה.',
      'נמחקים הפרופיל, הסיסמה, ההתקדמות, ההרפתקאות, הדירוגים, ההמלצות והתמונות שהעליתם. הרפתקה קבוצתית שיצרתם נסגרת, והשם שלכם מוסר ממנה.',
      'עותקי גיבוי אצל ספקי האחסון, וההודעה שנשלחה למנהל כשנרשמתם, עשויים להישאר זמן מה אחרי המחיקה. אפשר לבקש מאיתנו למחוק גם את ההודעה.',
    ],
  },
  {
    title: 'הזכויות שלכם',
    text: ['אפשר לראות ולתקן את הפרטים במסך הפרופיל. אפשר גם לבקש מאיתנו עותק של המידע שלכם, תיקון או מחיקה.'],
  },
  {
    title: 'שינויים',
    text: ['אם נשנה את המדיניות, נעדכן את העמוד הזה ואת התאריך שלמעלה.'],
  },
];

export default function PrivacyPage() {
  const router = useRouter();
  const { t } = useSite();
  const contact = t('privacy.contact');
  const mail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) ? contact : '';
  return (
    <main className="thv-page" dir="rtl" style={st.page}>
      <header style={st.head}>
        <button type="button" style={st.back} onClick={() => (loadProfile() ? navBack(router) : window.history.length > 1 ? window.history.back() : router.push('/welcome'))} aria-label="חזרה">
          ›
        </button>
        <h1 style={st.h1}>מדיניות פרטיות</h1>
      </header>
      <p style={st.muted}>THE HIDDEN VALLEY · עודכן ב-{UPDATED}</p>
      {PARTS.map((p) => (
        <section key={p.title} style={st.card}>
          <h2 style={st.h2}>{p.title}</h2>
          {p.text?.map((x) => (
            <p key={x} style={st.p}>
              {x}
            </p>
          ))}
          {p.list ? (
            <ul style={st.list}>
              {p.list.map((x) =>
                Array.isArray(x) ? (
                  <li key={x[0]}>
                    <b>{x[0]}:</b> {x[1]}
                  </li>
                ) : (
                  <li key={x}>{x}</li>
                )
              )}
            </ul>
          ) : null}
          {p.after ? <p style={st.p}>{p.after}</p> : null}
        </section>
      ))}
      {mail ? (
        <section style={st.card}>
          <h2 style={st.h2}>יצירת קשר</h2>
          <p style={st.p}>
            שאלות ובקשות בנושא פרטיות:{' '}
            <a href={`mailto:${mail}`} style={{ color: '#B4561B', fontWeight: 700 }}>
              <bdi dir="ltr">{mail}</bdi>
            </a>
          </p>
        </section>
      ) : null}
    </main>
  );
}

const st = {
  page: { minHeight: '100dvh', maxWidth: 560, margin: '0 auto', padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px calc(32px + env(safe-area-inset-bottom, 0px))', boxSizing: 'border-box', display: 'grid', gap: 12, alignContent: 'start', color: '#1F2A33', fontFamily: '"Rubik", system-ui, sans-serif' },
  head: { display: 'flex', alignItems: 'center', gap: 10 },
  back: { width: 44, height: 44, borderRadius: '50%', border: '1.5px solid #E6DED2', background: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer', color: 'inherit', flex: '0 0 auto' },
  h1: { margin: 0, fontSize: 24, fontWeight: 900 },
  h2: { margin: 0, fontSize: 18, fontWeight: 800 },
  muted: { margin: 0, fontSize: 14, color: '#6B6157' },
  card: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: '14px 16px', display: 'grid', gap: 8 },
  p: { margin: 0, fontSize: 15.5, lineHeight: 1.6 },
  list: { margin: 0, paddingInlineStart: 20, fontSize: 15.5, lineHeight: 1.6, display: 'grid', gap: 6 },
};
