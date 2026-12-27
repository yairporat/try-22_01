'use client';

// התחזית להרפתקה: שורה אחת עם המעלות והגשם, ואזהרה אם צריך. בלי תחזית (תאריך רחוק) – לא מוצג כלום.
import { useEffect, useState } from 'react';
import Icon from './Icon';

export function useWeather({ stops, date, depart, minutes }) {
  const [weather, setWeather] = useState(null);
  const ids = stops.map((s) => s.id).join(',');
  useEffect(() => {
    let alive = true;
    setWeather(null);
    const q = new URLSearchParams({ ids, minutes: String(Math.round(minutes || 480)) });
    if (date) q.set('date', date);
    if (depart) q.set('depart', depart);
    fetch(`/api/weather?${q.toString()}`)
      .then((r) => r.json())
      .then((d) => alive && setWeather(d.weather || null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [ids, date, depart, minutes]);
  return weather;
}

export default function WeatherBox({ secret = false, ...trip }) {
  const weather = useWeather(trip);
  return weather ? <WeatherCard weather={weather} secret={secret} /> : null;
}

export const weatherLine = (w) => `${w.min === w.max ? w.max : `${w.min} עד ${w.max}`} מעלות · ${w.label}`;

// secret: לפני שההרפתקה נחשפה – בלי שמות המקומות
export function WeatherCard({ weather: w, secret = false }) {
  const danger = w.level === 2;
  return (
    <section style={{ ...st.box, ...(danger ? st.danger : w.level ? st.warn : null) }} aria-label="מזג האוויר">
      <div style={st.row}>
        <Icon name={w.icon} size={26} style={{ color: danger ? '#B3261E' : '#C8641C', flexShrink: 0 }} />
        <b style={{ flex: 1 }}>
          {w.place ? <small style={st.place}>{w.place}</small> : null}
          {weatherLine(w)}
        </b>
      </div>
      {w.notes.map((n) => (
        <p key={n.kind} style={st.note}>
          {n.text}
          {secret ? '' : ` (${n.names.join(', ')})`}
        </p>
      ))}
      {danger ? <p style={st.note}><b>מומלץ לא לצאת ביום הזה.</b> בדקו את אזהרות השירות המטאורולוגי.</p> : null}
      <small style={st.credit}>
        תחזית{w.day ? ` ל${w.day}` : ''}: <a href="https://www.met.no/en" target="_blank" rel="noreferrer" style={st.link}>MET Norway</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" style={st.link}>CC BY 4.0</a>
      </small>
    </section>
  );
}

const st = {
  box: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 16, padding: '10px 14px', display: 'grid', gap: 4, color: '#1F2A33' },
  warn: { background: '#FFF8EC', borderColor: '#F1D9B5' },
  danger: { background: '#FFF1F0', borderColor: '#F0B8B3' },
  row: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 },
  place: { display: 'block', fontSize: 13, fontWeight: 600, color: '#6B6157' },
  note: { margin: 0, fontSize: 14, lineHeight: 1.5 },
  credit: { fontSize: 11, color: '#6B6157' },
  link: { color: 'inherit' },
};
