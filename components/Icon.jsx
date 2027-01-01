// אייקונים בקו אחיד (במקום אימוג'ים). <Icon name="mountain" size={22} />
// הצבע לפי הטקסט שמסביב (currentColor)
const P = {
  mountain: <><path d="M2 20 L9 9 L13 15 L16 11 L22 20 Z" /><path d="M7.5 11.4 9 9 10.6 11.4" /></>,
  waves: <><path d="M2 9c3-3 5 3 8 0s5 3 8 0 3 2 4 1" /><path d="M2 15c3-3 5 3 8 0s5 3 8 0 3 2 4 1" /></>,
  dune: <><circle cx="17" cy="7" r="2.6" /><path d="M2 19c5-6 10-6 14-2 2-1.5 4-1.5 6 0" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  cloud: <path d="M7 18a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 9 4.5 4.5 0 0 1 17 18z" />,
  rain: <><path d="M7 14.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 5.5 4.5 4.5 0 0 1 17 14.5" /><path d="M8.5 17.5 7.5 20M12.5 16.5 11 20.5M16.5 17.5l-1 2.5" /></>,
  storm: <><path d="M7 14.5a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 5.5 4.5 4.5 0 0 1 17 14.5" /><path d="M12.8 11.5 10 16h4l-2.5 5" /></>,
  drop: <path d="M12 3c3.5 4.5 6 7.7 6 10.6A6 6 0 0 1 6 13.6C6 10.7 8.5 7.5 12 3z" />,
  falls: <><path d="M5 3h14" /><path d="M8 3v11M12 3v14M16 3v11" /><path d="M4 20c2.7-2 5.3-2 8 0s5.3 2 8 0" /></>,
  binoculars: <><circle cx="7" cy="15" r="3.5" /><circle cx="17" cy="15" r="3.5" /><path d="M10.5 15h3M5 11.5 7 5h3l.5 6.5M19 11.5 17 5h-3l-.5 6.5" /></>,
  boot: <><path d="M7 3h5v8l6 2.5c1.6.7 2 1.7 2 3.5v1H4V8z" /><path d="M4 20h16" /></>,
  columns: <><path d="M3 9h18L12 4z" /><path d="M5 9v9M10 9v9M14 9v9M19 9v9M3 20h18" /></>,
  tree: <><path d="M12 3 6 12h3l-4 6h14l-4-6h3z" /><path d="M12 18v3" /></>,
  cave: <path d="M3 20c0-8 4-14 9-14s9 6 9 14M9 20c0-3 1.3-6 3-6s3 3 3 6" />,
  beach: <><path d="M3 20h18" /><path d="M6 20c1-6 4-10 9-11" /><path d="M11 8.5c1.5-3 5-4 8-2.5-3 .5-5 2-6.5 4" /></>,
  boat: <><path d="M3 15h18l-3 5H6z" /><path d="M12 15V4l6 9" /></>,
  pin: <><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  lock: <><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  check: <path d="M5 12.5 10 17 19 7" />,
  question: <><path d="M9 9a3 3 0 1 1 4.2 2.7c-.8.4-1.2 1-1.2 1.8V15" /><path d="M12 18.5v.5" /></>,
  car: <><path d="M5 16V11l2-5h10l2 5v5" /><path d="M3 16h18v2H3z" /><circle cx="7.5" cy="18" r="1.6" /><circle cx="16.5" cy="18" r="1.6" /><path d="M5 11h14" /></>,
  walk: <><circle cx="13" cy="4.5" r="1.8" /><path d="M10 21l2-6 3 3v3M8 12l2-4 4 1 2 3M12 15l1-6" /></>,
  pencil: <><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.9 4 20z" /><path d="M14.5 6l3.5 3.5" /></>,
  hourglass: <><path d="M6 3h12M6 21h12" /><path d="M7.5 3v4L12 12l4.5-5V3M7.5 21v-4L12 12l4.5 5v4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.5" /></>,
  share: <><path d="M12 15V3.5M8 7l4-3.8L16 7" /><path d="M8 11H5.5v9.5h13V11H16" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5" /><path d="M16 5.5a3 3 0 0 1 0 5.5M18 14.5c1.6.7 2.6 2.6 3 5.5" /></>,
  gift: <><rect x="4" y="9" width="16" height="11" rx="1" /><path d="M3 9h18M12 9v11M12 9c-1-3-5-4-5-1.5S12 9 12 9zm0 0c1-3 5-4 5-1.5S12 9 12 9z" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  route: <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" /></>,
  home: <><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></>,
  thumbUp: <><path d="M7 11v9H4v-9z" /><path d="M7 11l4-7c1.4 0 2.2 1 2 2.4L12.5 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7" /></>,
  thumbDown: <><path d="M7 13V4H4v9z" /><path d="M7 13l4 7c1.4 0 2.2-1 2-2.4L12.5 14H18a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 16.8 4H7" /></>,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9.5 17h5" /></>,
  map: <><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  locate: <><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
};

export default function Icon({ name, size = 22, stroke = 2, style, title }) {
  const d = P[name] || P.pin;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flex: '0 0 auto', ...style }} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : null}
      {d}
    </svg>
  );
}

// סוג מקום → אייקון
const TYPE = [
  ['מפל', 'falls'],
  ['מעיין', 'drop'],
  ['בריכ', 'drop'],
  ['נחל', 'waves'],
  ['תצפית', 'binoculars'],
  ['מסלול', 'boot'],
  ['היסטור', 'columns'],
  ['ארכיאו', 'columns'],
  ['יער', 'tree'],
  ['מערה', 'cave'],
  ['חוף', 'beach'],
  ['אגם', 'boat'],
];
export const typeIcon = (type = '') => TYPE.find(([k]) => type.includes(k))?.[1] || 'pin';

// הישגים נשמרו עם אימוג'י (גם בטיולים ישנים) – מציגים במקומו אייקון קו
const ACH = { '🗝️': 'flag', '🗝': 'flag', '🏆': 'star', '📍': 'pin', '🧭': 'route' };
export function achIcon(e) {
  return ACH[e] || 'star';
}
