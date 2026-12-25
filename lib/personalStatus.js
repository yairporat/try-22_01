// המצב של הרפתקה אישית ששלח המנהל, במילים ובצבע (לשני המסכים בניהול)
export const PERSONAL_STATE = {
  new: { text: 'עוד לא ראה/תה', bg: '#EEF1F5', color: '#5B6475' },
  seen: { text: 'ראה/תה, עוד לא פתח/ה', bg: '#EEF1F5', color: '#5B6475' },
  opened: { text: 'פתח/ה, עוד לא יצא/ה', bg: '#FFF4DC', color: '#8A5A00' },
  out: { text: 'בדרך עכשיו', bg: '#E2F1FC', color: '#1B5F92' },
  left: { text: 'יצא/ה, לא סיים/ה', bg: '#FFE9D9', color: '#A8430C' },
  early: { text: 'יצא/ה, סיים/ה מוקדם', bg: '#FFE9D9', color: '#A8430C' },
  done: { text: 'השלים/ה את ההרפתקה', bg: '#DFF5E6', color: '#14653F' },
};
export const wentOut = (x) => ['out', 'left', 'early', 'done'].includes(x.state);
