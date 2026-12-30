import { israelToday } from './traffic';

// הגלגלות: 30 הימים הקרובים, ושעות (ביום של היום – גם "עכשיו", ורק שעות שעוד לא עברו)
const DAY = 24 * 60 * 60 * 1000;
export const dayLabel = (iso) => {
  const t = israelToday();
  if (iso === t) return 'היום';
  if (iso === new Date(new Date(`${t}T12:00:00`).getTime() + DAY).toISOString().slice(0, 10)) return 'מחר';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' });
};
export const DATE_ITEMS = () => {
  const t = new Date(`${israelToday()}T12:00:00`).getTime();
  return Array.from({ length: 30 }, (_, i) => {
    const iso = new Date(t + i * DAY).toISOString().slice(0, 10);
    return { value: iso, label: dayLabel(iso) };
  });
};
export const timeItems = (date) => {
  const today = date === israelToday();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const list = TIMES.filter((x) => !today || Number(x.slice(0, 2)) * 60 + Number(x.slice(3)) > nowMin).map((x) => ({ value: x, label: x }));
  return [{ value: '', label: today ? 'עכשיו' : 'בבוקר (08:00)' }, ...list];
};
export const whenLabel = (date, depart) => {
  const today = date === israelToday();
  if (today && !depart) return 'עכשיו';
  return `${dayLabel(date)} · ${depart || '08:00'}`;
};
const TIMES = [];
for (let m = 5 * 60; m <= 18 * 60; m += 30) TIMES.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`);
