// סגנון הכפתורים באפליקציה (כמו בדואולינגו, בגווני כתום): כפתור רחב ומעוגל, צבע בהיר,
// "קצה" כהה יותר למטה שנותן תחושה של כפתור אמיתי, וטקסט כהה ומודגש.

export const BTN = {
  display: 'block',
  width: '100%',
  minHeight: 54,
  border: 0,
  borderRadius: 18,
  background: '#FFA14A',
  color: '#fff',
  textShadow: '0 1px 0 rgba(150,60,0,.25)',
  boxShadow: '0 5px 0 #D9741F',
  fontSize: 17,
  fontWeight: 900,
  letterSpacing: '0.02em',
  padding: '14px 18px',
  boxSizing: 'border-box',
  textAlign: 'center',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

// משני – אותו כפתור בכתום רך
export const BTN_SOFT = { ...BTN, background: '#fff', color: '#B3561A', textShadow: 'none', border: '2px solid #FFC58F', boxShadow: '0 5px 0 #F0C49A' };

// ===== השפה העיצובית: "שמיים בהירים" + כתום =====
// רקע העמודים: שמיים תכולים למעלה שמתבהרים ללבן
export const SKY = 'linear-gradient(180deg,#5EC8FF 0px,#9EE0FF 160px,#E6F6FF 320px,#FFFFFF 480px) no-repeat, #FFFFFF';
export const INK = '#16324A';
export const MUTED_INK = '#6B859A';
// כרטיס לבן עם "קצה" תחתון – כמו הכפתורים
export const CARD = { background: '#fff', border: '2px solid #E5EEF4', boxShadow: '0 5px 0 #E5EEF4', borderRadius: 22 };
// בחירה (צ'יפ): לבן, ונבחר – כתום בהיר עם קצה כתום
export const CHIP = { background: '#fff', border: '2px solid #E5EEF4', boxShadow: '0 4px 0 #E5EEF4', borderRadius: 14, color: INK, fontWeight: 800 };
export const CHIP_ON = { background: '#FFF0DF', border: '2px solid #FFA14A', boxShadow: '0 4px 0 #D9741F', color: '#B3561A' };
