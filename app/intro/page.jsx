'use client';

// דפי הסבר אחרי הרשמה: 5 דפים שמחליקים ביניהם, ואחריהם הסיור המודרך (app/tour). בלי הסרגל התחתון.
// הטקסטים ניתנים לעריכה בעמוד המנהל (קבוצה "דפי הסבר").

import { thumb } from '../../lib/img';
import Icon from '../../components/Icon';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from '../../lib/slideRouter';
import { useSite } from '../../components/Site';

const SLIDES = [
  // התמונות שיאיר בחר לדפים (חתוכות לריבוע, בלי פרטי מיקום)
  { n: 1, icon: 'mountain', bg: '/intro/slide-1.jpg' },
  { n: 2, icon: 'route', bg: '/intro/slide-2.jpg' },
  { n: 3, icon: 'pin', bg: '/intro/slide-3.jpg' },
  { n: 4, icon: 'star', bg: '/intro/slide-4.jpg' },
  { n: 5, icon: 'users', bg: '/intro/slide-5.jpg' },
];

export default function IntroPage() {
  const router = useRouter();
  const { t } = useSite();
  const track = useRef(null);
  const [i, setI] = useState(0);
  const [next, setNext] = useState('/');

  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get('next');
    if (n?.startsWith('/') && !n.startsWith('//')) setNext(n);
  }, []);

  const go = (k) => {
    const el = track.current;
    if (!el) return;
    const w = el.clientWidth;
    // בעברית (RTL) הגלילה הצידה היא במספרים שליליים
    el.scrollTo({ left: -k * w, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setI(Math.min(SLIDES.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
  };
  const done = () => {
    try {
      localStorage.setItem('thv-intro-done', '1');
    } catch {}
    // מכאן לסיור המודרך, ורק אחריו לאפליקציה (או למסך שאליו רצו להגיע)
    router.replace(`/tour${next === '/' ? '' : `?next=${encodeURIComponent(next)}`}`);
  };
  const last = i === SLIDES.length - 1;

  return (
    <main dir="rtl" className="l-intro" style={st.page}>
      <button type="button" style={st.skip} onClick={done}>
        דלג
      </button>
      <div ref={track} style={st.track} onScroll={onScroll} data-noswipe="">
        {SLIDES.map((s) => (
          <section key={s.n} className="l-slide" style={st.slide} aria-roledescription="דף" aria-label={`${s.n} מתוך ${SLIDES.length}`}>
            <div style={{ ...st.art, ...(s.bg ? { backgroundImage: `linear-gradient(180deg, rgba(20,33,61,0) 40%, rgba(20,33,61,.35)), url(${thumb(s.bg, 828)})` } : null) }}>
              <span style={st.icon} aria-hidden="true">
                <Icon name={s.icon} size={34} />
              </span>
            </div>
            <h1 style={st.title}>{t(`intro.${s.n}.title`)}</h1>
            <p style={st.text}>{t(`intro.${s.n}.text`)}</p>
          </section>
        ))}
      </div>
      <div className="l-dots" style={st.dots} aria-hidden="true">
        {SLIDES.map((s, k) => (
          <span key={s.n} style={{ ...st.dot, ...(k === i ? st.dotOn : null) }} />
        ))}
      </div>
      <button type="button" style={st.primary} onClick={() => (last ? done() : go(i + 1))}>
        {last ? 'לסיור היכרות' : 'הבא'}
      </button>
    </main>
  );
}

const INK = '#1F2A33';
const st = {
  page: { minHeight: '100dvh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", system-ui, sans-serif', display: 'flex', flexDirection: 'column', padding: '18px 0 28px', boxSizing: 'border-box', maxWidth: 520, margin: '0 auto', position: 'relative' },
  skip: { alignSelf: 'flex-start', marginInlineStart: 18, background: 'none', border: 0, color: '#6B6157', fontWeight: 700, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit', padding: 8 },
  track: { flex: 1, display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' },
  slide: { flex: '0 0 100%', scrollSnapAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '10px 26px', boxSizing: 'border-box', textAlign: 'center' },
  art: { width: '100%', maxWidth: 360, aspectRatio: '1 / 1', borderRadius: 32, background: 'linear-gradient(160deg, #DCEAFB, #FFF0DF) center/cover no-repeat', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 16px 36px rgba(20,33,61,.14)' },
  icon: { width: 72, height: 72, borderRadius: '50%', background: 'rgba(255,255,255,.92)', color: '#E8782A', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  title: { margin: '8px 0 0', fontSize: 24, fontWeight: 800, lineHeight: 1.25 },
  text: { margin: 0, fontSize: 17, lineHeight: 1.6, color: '#1F2A33', maxWidth: 380 },
  dots: { display: 'flex', justifyContent: 'center', gap: 8, margin: '14px 0' },
  dot: { width: 8, height: 8, borderRadius: 999, background: '#E6DED2', transition: 'all .2s' },
  dotOn: { width: 24, background: '#E8782A' },
  primary: { margin: '0 22px', border: 0, borderRadius: 18, background: '#E8782A', color: '#3B1C05', fontWeight: 800, fontSize: 17, padding: '15px 0', boxShadow: 'none', cursor: 'pointer', fontFamily: 'inherit' },
};
