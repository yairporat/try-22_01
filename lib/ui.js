// סגנון הכפתורים באפליקציה (כמו בדואולינגו, בגווני כתום): כפתור רחב ומעוגל, צבע בהיר,
// "קצה" כהה יותר למטה שנותן תחושה של כפתור אמיתי, וטקסט כהה ומודגש.

export const BTN = {
  display: 'block',
  width: '100%',
  minHeight: 54,
  border: 0,
  borderRadius: 18,
  background: '#FFA14A',
  color: '#3B1C05',
  boxShadow: '0 5px 0 #D9741F',
  fontSize: 17,
  fontWeight: 800,
  letterSpacing: '0.02em',
  padding: '14px 18px',
  boxSizing: 'border-box',
  textAlign: 'center',
  cursor: 'pointer',
  fontFamily: 'inherit',
};

// משני – אותו כפתור בכתום רך
export const BTN_SOFT = { ...BTN, background: '#FFE2C2', color: '#5A2C08', boxShadow: '0 5px 0 #F0B47A' };
