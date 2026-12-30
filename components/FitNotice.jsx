'use client';

// מסך הודעה (בלי הרפתקה מאחוריו) כשלא נמצאה הרפתקה שמתאימה לבחירה (לא נכנסת בזמן כולל נסיעות ופקקים, או שאין מקומות מתאימים).
// שלוש אפשרויות: מעבר להמלצה שכן מתאימה, בחירה אחרת, או יציאה ממקום אחר.

import { useEffect, useState } from 'react';
import { OriginSheet } from './OriginPicker';
import { formatMinutes } from '../lib/travel';
import { loadOriginChoice } from '../lib/origin';
import { T, useSite } from './Site';
import Suggestion from './Suggestion';
import MessageBox, { MSG_TEXT } from './MessageBox';
import WheelPicker from './WheelPicker';
import { DATE_ITEMS, timeItems } from '../lib/when';
import { israelToday } from '../lib/traffic';

export default function FitNotice({ adventure, onPick, onChooseOther, onOriginChange, onClose, date, onDay, onNight }) {
  const { t } = useSite();
  const [originOpen, setOriginOpen] = useState(false);
  const fit = adventure.fit;
  const [stay, setStay] = useState(false); // לא נשאר אור, ובחרו לראות מקום אחר שעוד מספיקים
  const [dayOpen, setDayOpen] = useState(false); // בוחרים יום אחר
  const [day, setDay] = useState(() => DATE_ITEMS().find((x) => x.value > (date || israelToday()))?.value || DATE_ITEMS()[1].value);
  const [hour, setHour] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && fit?.reason === 'over' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, fit]);

  if (!fit || fit.fits) return null;
  // ההרפתקה חורגת קצת מהזמן: להישאר איתה או להחליף
  if (fit.reason === 'over') {
    return (
      <MessageBox
        full
        icon="clock"
        title="ההרפתקה קצת ארוכה"
        label="ההרפתקה קצת ארוכה מהזמן שבחרתם"
        actions={[
          { label: 'להישאר עם ההרפתקה', onClick: onClose },
          { label: t('nofit.other'), onClick: onChooseOther, soft: true },
        ]}
      >
        <p style={MSG_TEXT}>
          ההרפתקה יוצאת בערך {formatMinutes(fit.totalMinutes)} כולל נסיעות, כ-{formatMinutes(fit.overMinutes)} יותר מ{adventure.duration || 'הזמן שבחרתם'}.
        </p>
      </MessageBox>
    );
  }
  const s = fit.suggestion;
  // מאוחר ולא נשאר אור: קודם שואלים – לצאת גם בחושך, לבחור מקום אחר, או לצאת ביום אחר
  if (fit.late && onDay && !stay) {
    const today = !date || date === israelToday();
    const still = s && (!s.date || s.date === date || (today && s.date === israelToday())); // יש משהו שעוד אפשר באותו יום
    if (dayOpen)
      return (
        <MessageBox
          full
          icon="clock"
          title="לאיזה יום לשנות?"
          label="בחירת יום אחר"
          actions={[
            { label: 'לחפש הרפתקה ליום הזה', onClick: () => onDay(day, hour) },
            { label: 'חזרה', onClick: () => setDayOpen(false), soft: true },
          ]}
        >
          <div style={{ display: 'flex', gap: 8, direction: 'rtl' }}>
            <WheelPicker label="תאריך" items={DATE_ITEMS().filter((x) => x.value !== israelToday())} value={day} onChange={setDay} />
            <WheelPicker label="שעה" items={timeItems(day)} value={hour} onChange={setHour} />
          </div>
        </MessageBox>
      );
    return (
      <MessageBox
        full
        icon="clock"
        title="מאוחר, ולא נשאר מספיק אור"
        label="לא נשאר מספיק אור יום"
        actions={[
          { label: 'לצאת גם בחושך', onClick: onNight },
          // יש מקום אחר שעוד מספיקים באור – מציעים אותו. אחרת חוזרים לבחירות
          { label: 'לבחור מקום אחר', onClick: still ? () => setStay(true) : onChooseOther, soft: true },
          { label: 'לצאת ביום אחר', onClick: () => setDayOpen(true), soft: true },
        ]}
      >
        <p style={MSG_TEXT}>{fit.why.split('. השקיעה').length > 1 ? `השקיעה${fit.why.split('. השקיעה')[1]}` : fit.why.replace(/, ואנחנו.*/, '.')} מה תרצו לעשות?</p>
        <p style={{ ...MSG_TEXT, fontSize: 14 }}>בחושך קשה לראות את השביל. אם יוצאים – עם פנס, ולא לבד.</p>
      </MessageBox>
    );
  }
  const empty = fit.reason === 'empty' || !adventure.stops.length;
  const what =
    !s
      ? null
      : s.kind === 'similar'
        ? [s.region, s.duration, s.style].filter(Boolean).join(' · ')
      : adventure.plan?.end
        ? `${s.duration}${s.style && s.style !== adventure.style ? ` · ${s.style}` : ''} · ${s.title}` // טיול בכיוון אחד – אין אזור
      : s.kind === 'closer'
        ? `${s.duration} ב${s.region}${s.style && s.style !== adventure.style ? ` · ${s.style}` : ''}`
      : s.kind === 'style'
        ? `${s.style} ב${s.region}`
        : s.region === adventure.region
          ? `${s.duration} ב${s.region}${s.style && s.style !== adventure.style ? ` · ${s.style}` : ''}`
        : s.kind === 'region'
          ? `${s.style ? `${s.style} · ` : ''}הרפתקה ב${s.region}`
          : s.kind === 'nearest'
            ? `המקום הקרוב ביותר · ${s.region}`
            : s.kind === 'duration'
              ? `${s.duration} ב${s.region}`
              : `${s.duration} ב${s.region}`;

  return (
    <>
      <MessageBox
        full
        title={stay && s ? 'זו ההרפתקה שמתאימה' : <T k="nofit.title" as="span" />}
        label={stay && s ? 'זו ההרפתקה שמתאימה' : t('nofit.title')}
        actions={[s ? { label: t('nofit.toSuggestion'), onClick: () => onPick(s) } : null, { label: t('nofit.other'), onClick: onChooseOther, soft: !!s }]}
      >
        <p style={MSG_TEXT}>
          {stay && s
            ? 'הכי קרובה למה שביקשתם, ובאור יום:'
            : fit.why
            ? `${fit.why}${s ? ' הנה הכי קרובה למה שביקשתם:' : ''}`
            : fit.reason === 'corridor'
            ? `לא מצאנו הרפתקה לאורך הדרך ל${adventure.plan?.end?.label || 'נקודת הסיום'} שנכנסת בזמן ובסגנון שבחרתם.${s ? ' הנה הכי קרובה:' : ' נסו משך ארוך יותר או סגנון אחר.'}`
            : fit.reason === 'far'
            ? `${adventure.region ? `האזור ${adventure.region}` : 'האזור שבחרתם'} רחוק מדי להרפתקה של ${adventure.duration || 'הזמן שבחרתם'}.${s ? ' הנה הרפתקה קרובה יותר:' : ''}`
            : empty
              ? `לא מצאנו הרפתקה ב${adventure.region || 'מיקום שבחרתם'}.`
              : 'לא מצאנו הרפתקה שנכנסת בזמן שבחרתם.'}
        </p>
        {s ? (
          <Suggestion title={s.title} change={s.change} meta={what} stops={s.stops} totalMinutes={s.totalMinutes} />
        ) : (
          <p style={MSG_TEXT}>אפשר להחליף את ההרפתקה ולבחור אזור או זמן אחר.</p>
        )}
      </MessageBox>
      {originOpen && (
        <OriginSheet
          current={loadOriginChoice()}
          onClose={() => setOriginOpen(false)}
          onPick={(choice) => {
            setOriginOpen(false);
            onOriginChange(choice);
          }}
        />
      )}
    </>
  );
}
