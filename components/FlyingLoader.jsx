'use client';

// מסך טעינה: הפניקס עף מקצה ימין של המסך לקצה שמאל, מסתובב וחוזר ימינה – וחוזר חלילה.
// הכנפיים לא נחתכות: בגיליון יש מרווח מעל ומתחת לכל תמונה, והשמיים גבוהים מספיק לריחוף.
// התנועה של הכנפיים – גיליון של 14 תמונות מתוך הסרטון (תמונה אחת, בלי הבזקים), מוחלפות ב-CSS.
// text: מה שכתוב מתחת (למשל "מחפשים הרפתקה..."). full: על כל המסך

export default function FlyingLoader({ text = 'טוען...' }) {
  return (
    <div className="thv-loader full" role="status" aria-live="polite">
      <div className="thv-sky" aria-hidden="true">
        <div className="thv-lane">
          <div className="thv-turn">
            <div className="thv-bob">
              <span className="thv-flap" />
            </div>
          </div>
        </div>
      </div>
      {text ? <p className="thv-ltext">{text}</p> : null}
      <style>{`
        .thv-loader { display: grid; gap: 10px; justify-items: center; padding: 24px 0; width: 100%; }
        /* תמיד על כל המסך – הציפור עפה באמצע הגובה */
        .thv-loader.full { position: fixed; inset: 0; z-index: 2600; background: #FBF8F3; align-content: center; padding: 0 0 40px; }
        .thv-sky { position: relative; width: 100vw; max-width: 100vw; margin-inline: calc(50% - 50vw); height: 150px; overflow-x: hidden; overflow-y: visible; }
        /* הדרך: מימין (100% פחות רוחב הציפור) לשמאל (0) וחזרה */
        .thv-lane { position: absolute; top: 17px; left: 0; width: 132px; height: 116px; animation: thvLane 7s ease-in-out infinite; }
        /* הציפור מסתכלת לכיוון שהיא עפה אליו (בתמונה היא מסתכלת ימינה) */
        .thv-turn { width: 100%; height: 100%; animation: thvTurn 7s infinite; }
        .thv-bob { width: 100%; height: 100%; animation: thvFloat 1.6s ease-in-out infinite; }
        .thv-flap { display: block; width: 132px; height: 116px; background: url(/bird/fly-loader.webp) 0 0 / 1848px 116px no-repeat; animation: thvFlapSheet .62s steps(14) infinite; }
        @keyframes thvFlapSheet { to { background-position: -1848px 0; } }
        @keyframes thvLane {
          0% { transform: translateX(calc(100vw - 132px)); }
          48% { transform: translateX(0); }
          50% { transform: translateX(0); }
          98% { transform: translateX(calc(100vw - 132px)); }
          100% { transform: translateX(calc(100vw - 132px)); }
        }
        @keyframes thvTurn {
          0%, 48.9% { transform: scaleX(-1); }
          49%, 98.9% { transform: scaleX(1); }
          99%, 100% { transform: scaleX(-1); }
        }
        @keyframes thvFloat { 0%, 100% { transform: translateY(4px); } 50% { transform: translateY(-6px); } }
        .thv-ltext { margin: 0; font-family: "Rubik", "Heebo", system-ui, sans-serif; color: #6B6157; font-size: 15px; text-align: center; padding: 0 20px; }
        @media (prefers-reduced-motion: reduce) {
          .thv-lane { animation: none; left: 50%; transform: translateX(-50%); }
          .thv-turn, .thv-bob, .thv-flap { animation: none; }
        }
      `}</style>
    </div>
  );
}
