// דירוג פנימי של מקומות – רק המנהל מדרג ורק הוא רואה. כל קריטריון 1–5
// 3 מדדים, 1–5 (5 = הכי טוב)
export const SCORE_CRITERIA = [
  { key: 'wow', label: 'מדד הוואו' },
  { key: 'worth', label: 'שווה את המאמץ' },
  { key: 'secret', label: 'מדד הנסתרות' },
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
