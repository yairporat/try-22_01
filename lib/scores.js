// דירוג פנימי של מקומות – רק המנהל מדרג ורק הוא רואה. כל קריטריון 1–5
export const SCORE_CRITERIA = [
  { key: 'carDistance', label: 'קרבה לרכב' },
  { key: 'crowd', label: 'עומס מבקרים' },
  { key: 'difficulty', label: 'רמת קושי' },
  { key: 'water', label: 'איכות המים' },
  { key: 'shade', label: 'כמות צל' },
  { key: 'beauty', label: 'יופי ונוף' },
  { key: 'privacy', label: 'פרטיות' },
  { key: 'arrival', label: 'זמן הגעה' },
  { key: 'safety', label: 'בטיחות' },
  { key: 'comfort', label: 'נוחות לשהייה' },
];

export function cleanScores(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  for (const { key } of SCORE_CRITERIA) {
    const n = Math.round(Number(v[key]));
    if (n >= 1 && n <= 5) out[key] = n;
  }
  return out;
}

export function scoreAverage(v) {
  const vals = Object.values(cleanScores(v));
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
