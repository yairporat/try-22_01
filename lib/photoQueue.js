'use client';

// בחירת תמונות שמופיעות על המסך מיד, ועולות לשרת ברקע.
// התמונה שמוצגת היא זו שבטלפון (גם אחרי שעלתה – lib/img.js), אז לא מחכים להורדה שלה בחזרה.
// ההקטנה והשליחה בתורים נפרדים: כולן מוכנות לתצוגה מהר, ושלוש עולות במקביל. הסדר נשאר כמו שנבחרו.
import { useCallback, useEffect, useRef, useState } from 'react';
import { keepLocal, shrinkPhoto } from './img';
import { sendPhoto } from './uploadPhoto';

const FULL_PREVIEWS = 6; // תמונות מלאות כבדות לזיכרון: מעבר לזה התצוגה מופיעה אחרי ההקטנה
const limit = (max) => {
  const wait = [];
  let on = 0;
  const next = () => {
    if (on >= max || !wait.length) return;
    on++;
    const { job, ok, no } = wait.shift();
    job().then(ok, no).finally(() => {
      on--;
      next();
    });
  };
  return (job) => new Promise((ok, no) => { wait.push({ job, ok, no }); next(); });
};
const shrinking = limit(2);
const sending = limit(3);
const toFile = async (f) => new File([await shrinkPhoto(f)], 'photo.jpg', { type: 'image/jpeg' });
let ids = 0;

// onAdd(urls) – קישורים של תמונות שעלו. onBusy(עולות עכשיו?, כמה נכשלו). מחזיר pending: [{ id, src }] – מוצגות ועוד עולות
export function usePhotoQueue({ onAdd, onBusy, prepare = toFile, send = sendPhoto }) {
  const [pending, setPending] = useState([]);
  const [error, setError] = useState('');
  const items = useRef([]);
  const cb = useRef({});
  cb.current = { onAdd, onBusy, prepare, send };
  const failed = useRef(0); // כמה לא עלו מאז שהתור היה ריק
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const show = () => live.current && setPending(items.current.map(({ id, src }) => ({ id, src })));
  // מה שמוכן בראש התור עובר לרשימה, לפי הסדר
  const flush = useCallback(() => {
    const ok = [];
    while (items.current[0]?.done) {
      const x = items.current.shift();
      if (x.url) ok.push(x.url);
    }
    if (ok.length) cb.current.onAdd(ok);
    show();
    if (!items.current.length) {
      cb.current.onBusy?.(false, failed.current);
      failed.current = 0;
    }
  }, []);

  const add = useCallback((files) => {
    if (!files.length) return;
    setError('');
    cb.current.onBusy?.(true);
    const fresh = files.map((file, i) => ({ id: ++ids, file, src: i < FULL_PREVIEWS ? URL.createObjectURL(file) : '', url: '', done: false }));
    items.current = [...items.current, ...fresh];
    show();
    for (const x of fresh) {
      (async () => {
        try {
          let small;
          try {
            small = await shrinking(() => cb.current.prepare(x.file));
          } catch {
            throw new Error('לא הצלחנו לפתוח את אחת התמונות. נסו תמונה אחרת.');
          }
          const full = x.src;
          x.src = URL.createObjectURL(small);
          show();
          if (full) setTimeout(() => URL.revokeObjectURL(full), 1500);
          if (!x.gone) {
            const go = () => cb.current.send(small);
            x.url = await sending(go).catch(async (e) => {
              if (e.final) throw e;
              await new Promise((r) => setTimeout(r, 900)); // רשת חלשה בשטח: ניסיון נוסף
              return sending(go);
            });
            keepLocal(x.url, x.src);
          }
        } catch (e) {
          if (!x.gone) failed.current += 1;
          if (live.current && !x.gone) setError(e.message || 'ההעלאה נכשלה. נסו שוב.');
        }
        x.done = true;
        flush();
      })();
    }
  }, [flush]);

  const drop = useCallback((id) => {
    const x = items.current.find((y) => y.id === id);
    if (x) x.gone = true;
    items.current = items.current.filter((y) => y.id !== id);
    flush();
  }, [flush]);

  return { pending, add, drop, error };
}
