// סגנון הכפתורים באפליקציה (כמו בדואולינגו, בגווני כתום): כפתור רחב ומעוגל, צבע בהיר,
// "קצה" כהה יותר למטה שנותן תחושה של כפתור אמיתי, וטקסט כהה ומודגש.

export const BTN = {
  display: 'block',
  width: '100%',
  minHeight: 54,
  border: 0,
  borderRadius: 14,
  background: '#E8782A',
  color: '#3B1C05',
  boxShadow: 'none',
  fontSize: 17,
  fontWeight: 700,
  padding: '14px 18px',
  boxSizing: 'border-box',
  textAlign: 'center',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

// משני – אותו כפתור בכתום רך
export const BTN_SOFT = { ...BTN, background: '#fff', color: '#B4561B', border: '1.5px solid #E6DED2', boxShadow: 'none' };

// ===== השפה העיצובית: "שמיים בהירים" + כתום =====
// רקע העמודים: שמיים תכולים למעלה שמתבהרים ללבן
export const SKY = '#FBF8F3';
export const INK = '#1F2A33';
export const MUTED_INK = '#6B6157';
// כרטיס לבן עם "קצה" תחתון – כמו הכפתורים
export const CARD = { background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 22 };
// בחירה (צ'יפ): לבן, ונבחר – כתום בהיר עם קצה כתום
export const CHIP = { background: '#fff', border: '1.5px solid #E6DED2', boxShadow: 'none', borderRadius: 14, color: INK, fontWeight: 800 };
export const CHIP_ON = { background: '#FFF4EA', border: '1.5px solid #E8782A', boxShadow: 'none', color: '#B4561B' };
