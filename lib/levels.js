// רמות המטייל: לפי מספר ההרפתקאות שסיימת (בפרופיל ובסיום הרפתקה)
export const LEVELS = [
  [0, 'גוזל'],
  [1, 'מגלה צעיר'],
  [3, 'סייר העמק'],
  [6, 'חוקר שבילים'],
  [10, 'נווט מנוסה'],
  [15, 'שומר העמק'],
  [25, 'ציפור האש'],
];
export function levelFor(count) {
  let i = 0;
  while (i + 1 < LEVELS.length && count >= LEVELS[i + 1][0]) i++;
  const next = LEVELS[i + 1];
  const from = LEVELS[i][0];
  return { n: i + 1, name: LEVELS[i][1], next: !!next, toNext: next ? next[0] - count : 0, pct: next ? Math.round(((count - from) / (next[0] - from)) * 100) : 100 };
}
