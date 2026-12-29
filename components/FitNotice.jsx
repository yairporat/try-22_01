'use client';

// מסך הודעה (בלי הרפתקה מאחוריו) כשלא נמצאה הרפתקה שמתאימה לבחירה (לא נכנסת בזמן כולל נסיעות ופקקים, או שאין מקומות מתאימים).
// שלוש אפשרויות: מעבר להמלצה שכן מתאימה, בחירה אחרת, או יציאה ממקום אחר.

import { useEffect, useState } from 'react';
import { OriginSheet } from './OriginPicker';
import { formatMinutes } from '../lib/travel';
import { loadOriginChoice } from '../lib/origin';
import { T, useSite } from './Site';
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
          <div style={st.sugg}>
            <T k="nofit.suggestionLabel" as="p" style={st.suggLabel} />
            <p style={st.suggTitle}>{s.title}</p>
            {s.change ? <p style={st.suggChange}>{s.change}</p> : null}
            <p style={st.suggMeta}>
              {what} · {s.stops} {s.stops === 1 ? 'תחנה' : 'תחנות'}
              {s.totalMinutes ? ` · כ-${formatMinutes(s.totalMinutes)} כולל נסיעות` : ''}
            </p>
          </div>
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

const st = {
  sugg: { background: '#fff', border: '1.5px solid #E6DED2', borderRadius: 18, padding: 14, display: 'grid', gap: 4, textAlign: 'center' },
  suggLabel: { margin: 0, fontSize: 14, fontWeight: 700, color: '#B4561B' },
  suggTitle: { margin: 0, fontSize: 18, fontWeight: 800 },
  suggChange: { margin: 0, fontSize: 15, fontWeight: 600, color: '#B4561B', lineHeight: 1.5 },
  suggMeta: { margin: 0, fontSize: 15, color: '#6B6157', lineHeight: 1.5 },
};
