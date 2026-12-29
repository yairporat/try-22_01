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

export default function FitNotice({ adventure, onPick, onChooseOther, onOriginChange, onClose }) {
  const { t } = useSite();
  const [originOpen, setOriginOpen] = useState(false);
  const fit = adventure.fit;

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
        title={<T k="nofit.title" as="span" />}
        label={t('nofit.title')}
        actions={[s ? { label: t('nofit.toSuggestion'), onClick: () => onPick(s) } : null, { label: t('nofit.other'), onClick: onChooseOther, soft: !!s }]}
      >
        <p style={MSG_TEXT}>
          {fit.why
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
