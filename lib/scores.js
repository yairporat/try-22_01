// דירוג פנימי של מקומות – רק המנהל מדרג ורק הוא רואה. כל קריטריון 1–5
// 5 תמיד = טוב. קריטריון שלא רלוונטי (למשל מים בתצפית) – משאירים ריק, ולא נכנס לממוצע
export const SCORE_CRITERIA = [
  { key: 'beauty', label: 'יופי ונוף' },
  { key: 'wow', label: 'ייחודיות / "וואו"' },
  { key: 'quiet', label: 'שקט ופרטיות' },
  { key: 'access', label: 'נגישות מהחניה' },
  { key: 'easy', label: 'קלות ההליכה' },
  { key: 'safety', label: 'בטיחות' },
  { key: 'shade', label: 'צל' },
  { key: 'comfort', label: 'נוחות לשהייה' },
  { key: 'worth', label: 'שווה את המאמץ' },
  { key: 'water', label: 'איכות המים (רק במקומות עם מים)' },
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
