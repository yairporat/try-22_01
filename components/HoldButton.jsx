'use client';

import { useEffect, useRef, useState } from 'react';
import { canVibrate, haptic, hapticBig } from '../lib/haptics';
import { playClick, unlockAudio } from '../lib/sounds';

// לחיצה ארוכה לסיום: מחזיקים 1.5 שניות, הכפתור מתמלא ואז מאשר
// fill: צבע המילוי בזמן ההחזקה (לא חובה)
// sound: פונקציה שמנגנת צליל כשהכפתור מתמלא (למשל playStart / playFinish)
export default function HoldButton({ onConfirm, label = 'החזיקו כדי לסיים את ההרפתקה', holdingLabel = 'ממשיכים להחזיק...', ms = 1500, style, disabled = false, sound = null, fill = null }) {
  const [p, setP] = useState(0);
  const raf = useRef(null);
  const t0 = useRef(0);
  const done = useRef(false);
  const buzzed = useRef(false);
  function tick(now) {
    const v = Math.min(1, (now - t0.current) / ms);
    setP(v);
    if (v >= 1) {
      if (!done.current) {
        done.current = true;
        if (canVibrate()) hapticBig(); // אנדרואיד – רטט ארוך ברגע שהלחיצה הארוכה הושלמה
        try {
          sound?.();
        } catch {}
        onConfirm();
      }
      return;
    }
    raf.current = requestAnimationFrame(tick);
  }
  function start(e) {
    e.preventDefault();
    if (done.current || disabled) return;
    if (!canVibrate()) haptic(); // אייפון – רטט כשמתחילים להחזיק
    playClick();
    if (sound) unlockAudio(); // באייפון הצליל חייב "להיפתח" בתוך הלחיצה עצמה
    t0.current = performance.now();
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  }
  function stop(e) {
    cancelAnimationFrame(raf.current);
    // אייפון – רטט כשעוזבים אחרי שהלחיצה הארוכה הושלמה (חייב להיות בתוך הלחיצה עצמה)
    if (done.current && !canVibrate() && (e?.type === 'pointerup' || e?.type === 'touchend') && !buzzed.current) {
      buzzed.current = true;
      hapticBig();
    }
    if (!done.current) setP(0);
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button
      type="button"
      data-noclick=""
      style={{ ...st.hold, ...style, ...(disabled ? { opacity: 0.6 } : null) }}
      onPointerDown={start}
      onPointerUp={stop}
      onTouchEnd={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !e.repeat && start(e)}
      onKeyUp={stop}
      aria-label={label}
    >
      <span style={{ ...st.holdFill, ...(fill ? { background: fill } : null), transform: `scaleX(${p})` }} aria-hidden="true" />
      <span style={{ position: 'relative' }}>{p > 0 && p < 1 ? holdingLabel : label}</span>
    </button>
  );
}

const st = {
  hold: { position: 'relative', overflow: 'hidden', width: '100%', minHeight: 58, border: 0, borderRadius: 18, background: '#FFD2A6', color: '#3B1C05', fontSize: 17, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'none', boxShadow: 'none' },
  holdFill: { position: 'absolute', inset: 0, background: '#E8782A', transformOrigin: 'right' },
};
