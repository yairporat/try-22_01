'use client';
// התאמת כל המסכים לטלפון ששוכב על הצד: הסרגל התחתון עובר לימין, והתוכן מתפרס לרוחב.
// הכל כאן במקום אחד. בטלפון זקוף, בטאבלט ובמחשב שום דבר מכאן לא פועל.
import { useEffect } from 'react';
import { LYING } from '../lib/lying';

export default function Lying() {
  // כשמסובבים, הגובה של כל דבר משתנה. זוכרים מה היה בראש המסך וחוזרים אליו
  useEffect(() => {
    const m = window.matchMedia(LYING);
    let spot = null;
    let timer = 0;
    let busy = 0;
    const remember = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (busy) return;
        const y = Math.min(150, window.innerHeight / 3);
        const el = window.scrollY > 40 ? document.elementsFromPoint(window.innerWidth / 2, y).find((e) => e.closest('main') && e !== document.body && !e.matches('main, section, .app') && !fixed(e)) : null;
        spot = el ? { el, top: el.getBoundingClientRect().top } : null;
      }, 120);
    };
    const back = () => {
      if (spot?.el.isConnected) window.scrollBy({ top: spot.el.getBoundingClientRect().top - Math.min(spot.top, window.innerHeight / 3), behavior: 'instant' });
    };
    const onTurn = () => {
      clearTimeout(timer);
      clearTimeout(busy);
      requestAnimationFrame(back);
      busy = setTimeout(() => {
        back();
        busy = 0;
      }, 350);
    };
    window.addEventListener('scroll', remember, { passive: true });
    m.addEventListener('change', onTurn);
    return () => {
      clearTimeout(timer);
      clearTimeout(busy);
      window.removeEventListener('scroll', remember);
      m.removeEventListener('change', onTurn);
    };
  }, []);
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

function fixed(e) {
  for (let x = e; x && x !== document.body; x = x.parentElement) if (/fixed|sticky/.test(getComputedStyle(x).position)) return true;
  return false;
}

// --rail: רוחב הסרגל שבימין. --sl / --sr: המצלמה והפינות העגולות של הטלפון, משמאל ומימין
const css = `
@media ${LYING} {
  html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; --sl: env(safe-area-inset-left, 0px); --sr: env(safe-area-inset-right, 0px); --sb: env(safe-area-inset-bottom, 0px); --rail: 0px; }
  html:has(.l-tabs) { --rail: 76px; }
  body { box-sizing: border-box; padding: 0 calc(var(--rail) + var(--sr)) 0 var(--sl); }
  #thv-splash { padding-bottom: 0; gap: 14px; }
  #thv-splash img { width: auto; height: 46vh; }

  /* הסרגל: עמודה בצד ימין */
  .l-tabs { top: 0 !important; bottom: 0 !important; left: auto !important; right: 0 !important; width: calc(var(--rail) + var(--sr)); }
  .l-tabs > div { width: 100% !important; height: 100% !important; max-width: none !important; padding: 8px var(--sr) 8px 0 !important; box-sizing: border-box !important; border-radius: 22px 0 0 22px !important; border-top: 0 !important; border-left: 1.5px solid #E6DED2; box-shadow: -4px 0 18px rgba(0,80,130,.06) !important; display: flex !important; flex-direction: column; justify-content: space-evenly; }
  .l-tabs > div > div { margin-top: 0 !important; gap: 2px !important; }
  .l-tabs > div > div > button { width: 56px !important; height: 56px !important; }
  .l-tabs > div > div > span { font-size: 10.5px !important; line-height: 1.15; white-space: normal !important; width: 66px; text-align: center; }
  .l-tabs > div > button { padding: 4px 0 !important; }

  /* עמודים רגילים: רחבים יותר, ובלי המקום שנשמר לסרגל התחתון */
  .thv-page, .l-page { max-width: 700px !important; }
  html:has(.l-tabs) .thv-page, html:has(.l-tabs) .l-page { padding-bottom: calc(24px + var(--sb)) !important; }
  .l-foot { left: var(--sl) !important; right: calc(var(--rail) + var(--sr)) !important; }

  /* חלונות: אף פעם לא גבוהים מהמסך */
  .sheetBack > :only-child,
  [style*="fixed"][style*="align-items: flex-end"] > :only-child,
  [style*="fixed"][style*="align-items: center"][style*="justify-content: center"]:not([style*="column"]) > :only-child { max-height: calc(100dvh - 14px) !important; overflow-y: auto !important; max-width: 580px !important; box-sizing: border-box; }

  /* מסך ההתחלה: הציפור בצד אחד והבחירות בצד השני */
  html:root .screen.thv-page.thv-page { max-width: 780px !important; display: grid !important; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 24px !important; padding: 0 18px !important; align-items: stretch; }
  .screen.thv-page .birdHead { position: sticky; top: 0; height: 100dvh; box-sizing: border-box; margin: 0 !important; padding: 12px 0 14px !important; display: flex !important; flex-direction: column; }
  .screen.thv-page .flyer { margin: auto 0 0 !important; }
  .screen.thv-page .q { margin-bottom: auto; font-size: 27px; }
  .screen.thv-page .hero { justify-content: flex-start; padding-top: 14px; }
  .screen.thv-page.start .hero { justify-content: center; padding: 0; }
  .screen.thv-page.start .seg { flex-direction: column; gap: 14px; }
  .screen.thv-page.start .segBtn { padding: 22px 0; font-size: 19px; }
  .screen.thv-page .findBar { bottom: 0; margin: auto 0 0 !important; padding: 12px 0 calc(12px + var(--sb)); }
  .screen.thv-page .find.main { min-height: 56px; font-size: 19px; }

  /* מומלצים: הרפתקאות בצד אחד, מקומות בצד השני */
  .app:has(> .l-rec) { height: 100dvh; overflow: hidden; }
  .screen.l-rec { max-width: 1000px !important; height: 100dvh !important; overflow: hidden; display: grid !important; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr); gap: 8px 22px !important; padding: 12px 18px calc(12px + var(--sb)) !important; }
  .l-rec > .top, .l-rec > .resume { grid-column: 1 / -1; }
  .l-rec > .top { grid-row: 1; } .l-rec > .resume { grid-row: 2; padding: 6px 12px; min-height: 0; }
  .l-rec > .advSection, .l-rec > .placeSection { grid-row: 3; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .l-rec .sectionTitle { margin: 0; font-size: 17px; }
  .l-rec .cards, .l-rec .placeRow { display: flex; flex: 1 1 0; min-height: 0; overflow-x: auto; overflow-y: hidden; padding: 2px 2px 4px; margin: 0; gap: 12px; align-items: stretch; }
  .l-rec .card { flex: 0 0 84%; max-width: 330px; min-height: 0; gap: 6px; }
  .l-rec .placeRow .placeCard { flex: 0 0 62%; max-width: 230px; min-height: 0; grid-template-rows: minmax(0, 1fr) auto auto auto; }
  .l-rec .pic { aspect-ratio: auto; flex: 1 1 0; min-height: 0; }
  .l-rec .placePic, .l-rec .skeleton { aspect-ratio: auto; min-height: 0; }
  .l-rec .cmeta { flex-wrap: nowrap; white-space: nowrap; overflow: hidden; }

  /* פרטי תחנה: הכפתורים בעמודה בצד במקום להסתיר חצי מסך */
  html:has(.l-footSide) body { padding-left: calc(var(--sl) + 276px); }
  .l-footSide { left: 0 !important; right: auto !important; top: 0; width: calc(276px + var(--sl)); box-sizing: border-box; padding: 14px 14px 14px calc(14px + var(--sl)) !important; display: grid; align-content: center; background: #fff !important; border-right: 1.5px solid #E6DED2; overflow-y: auto; }
  html:has(.l-footSide) .thv-page { padding-bottom: calc(24px + var(--sb)) !important; }

  /* מפות על כל המסך: ממשיכות גם מתחת למצלמה */
  html:has(.l-map) body { padding-left: 0; }
  .l-map .l-top { left: auto !important; right: 0 !important; width: 330px; margin: 0 !important; }
  .l-map .l-lists { left: auto !important; right: 12px !important; width: 306px !important; bottom: calc(12px + var(--sb)) !important; box-sizing: border-box; }
  .l-map .l-editBirds { left: auto !important; right: 12px !important; bottom: calc(70px + var(--sb)) !important; }
  .l-map .l-region { left: auto !important; right: 12px !important; width: 306px; bottom: calc(70px + var(--sb)) !important; box-sizing: border-box; }
  .l-map .l-mapbtns { right: auto !important; left: calc(12px + var(--sl)) !important; bottom: calc(24px + var(--sb)) !important; }

  /* באמצע הרפתקה: הסיכום מימין, הכרטיסים למטה משמאל, והמפה פתוחה ביניהם */
  html:has(.l-go) { --panel: 316px; }
  html:has(.l-go) body { padding: 0; }
  .l-go .l-goHead { left: auto !important; right: calc(var(--rail) + var(--sr)) !important; width: var(--panel); box-sizing: border-box; padding: 10px 12px 8px !important; margin: 0 !important; background: none !important; }
  .l-go .l-goHead::before { content: ''; position: absolute; inset: 6px 4px 0; z-index: -1; border-radius: 20px; background: rgba(251,248,243,.94); }
  .l-go .l-goPanel { left: auto !important; right: calc(var(--rail) + var(--sr)) !important; top: 86px; bottom: calc(8px + var(--sb)) !important; width: var(--panel); margin: 0 !important; overflow-y: auto; align-content: end; scrollbar-width: none; }
  .l-go .l-goPanel > .l-stats { margin: 0 4px !important; }
  .l-go .l-cards { position: fixed; left: var(--sl); right: calc(var(--rail) + var(--sr) + var(--panel) + 4px); bottom: calc(10px + var(--sb)); padding: 4px 10px !important; }
  .l-go .l-cards > article { flex: 0 0 min(94%, 360px) !important; }
  .l-go .l-mapbtns { top: 12px !important; bottom: auto !important; right: auto !important; left: calc(12px + var(--sl)) !important; }

  /* הרפתקה מסתורית: המפה בצד אחד, הפרטים בצד השני */
  .l-tease { max-width: 900px !important; display: grid !important; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: repeat(5, auto) minmax(auto, 1fr) auto; gap: 7px 18px !important; padding: 10px 16px calc(10px + var(--sb)) !important; overflow-y: auto !important; }
  .l-tease > * { grid-column: 1; min-width: 0; }
  .l-tease > .l-teaseMap { grid-column: 2; grid-row: 1 / -1; min-height: 0 !important; }
  .l-tease > .l-teaseFoot { grid-row: 7; grid-template-columns: 1.4fr 1fr; align-items: center; }
  .l-tease > .l-teaseFoot > button { padding: 11px 0 !important; font-size: 16px !important; }
  .l-tease section { align-self: start; gap: 4px !important; padding: 7px 12px !important; }
  .l-tease section > div + div { padding-top: 4px !important; }

  /* ספר ההרפתקאות: הספר בגובה המסך, הכפתורים לצידו */
  .thv-page.l-book { max-width: 780px !important; grid-template-columns: 204px minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 0 18px !important; padding: 12px 14px !important; min-height: 0 !important; height: 100dvh; }
  .l-book > header { grid-column: 1; }
  .l-book > header h1 { font-size: 18px !important; }
  .l-book > .l-fb { grid-column: 1 / -1; grid-row: 1 / -1; display: grid !important; grid-template-columns: subgrid; grid-template-rows: subgrid; }
  .l-book > header { position: relative; z-index: 2; grid-row: 1; }
  .l-book .thv-fb { grid-column: 2; grid-row: 1 / -1; height: auto; margin: 0; min-width: 0; clip-path: inset(-20px 0 -20px -20px); }
  .l-book .thv-fbNav { grid-column: 1; grid-row: 2; align-self: end; flex-wrap: wrap; padding-bottom: var(--sb); }
  .l-book .thv-fbNav > button:not([aria-label]) { order: -1; flex: 1 0 100% !important; }

  /* המסע: כל הרוחב הפנוי */
  html:has(.l-quest) body { background: #7CCB48; }
  .l-quest { max-width: 820px !important; }
  .l-quest > header { left: 0 !important; right: auto !important; width: 262px; box-sizing: border-box; }
  .l-quest > header > button { flex-wrap: wrap; }
  .l-quest > header > button > span:last-child { flex: 1 0 100% !important; text-align: center; box-sizing: border-box; }
  .l-quest > .l-road { left: 262px !important; }

  /* דפי ההסבר והפתיחה: תמונה בצד אחד וטקסט בצד השני */
  html:has(.l-intro) body { background: #F4F8FC; }
  html:has(.l-welcome) body { background: #F0F6FC; }
  .l-intro { max-width: 780px !important; min-height: 100dvh; padding: 8px 0 calc(12px + var(--sb)) !important; background: none !important; }
  .l-intro .l-slide { display: grid !important; grid-template-columns: min(56dvh, 230px) minmax(0, 1fr); grid-template-rows: 1fr 1fr; gap: 6px 28px !important; text-align: start !important; padding: 4px 26px !important; }
  .l-intro .l-slide > div { grid-row: 1 / 3; align-self: center; }
  .l-intro .l-slide > h1 { align-self: end; }
  .l-intro .l-slide > p { align-self: start; }
  .l-intro .l-dots { margin: 8px 0 !important; }
  .l-intro > button:last-child { padding: 12px 0 !important; }
  .l-welcome { background: none !important; max-width: 820px !important; display: grid !important; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 4px 28px !important; align-content: center; padding: 14px 20px calc(14px + var(--sb)) !important; }
  .l-welcome > * { grid-column: 1; }
  .l-welcome > svg { grid-column: 2; grid-row: 1 / 8; align-self: center; max-height: calc(100dvh - 40px); }

  /* שיתוף התמונה: התמונה בגובה המסך, הכפתורים לצידה */
  .l-share { max-width: 720px !important; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto 1fr; }
  .l-share > * { grid-column: 1; }
  .l-share > .l-shareImg { grid-column: 2; grid-row: 1 / 4; width: calc((100dvh - 44px) * .8) !important; max-width: none !important; }

  /* הודעות צפות: לא על הסרגל ולא מתחת למצלמה */
  .l-float { left: calc(12px + var(--sl)) !important; right: calc(12px + var(--rail) + var(--sr)) !important; bottom: calc(12px + var(--sb)) !important; }
  .l-floatTop { left: calc(12px + var(--sl)) !important; right: calc(12px + var(--rail) + var(--sr)) !important; }
  .l-edgeR { right: calc(var(--rail) + var(--sr)) !important; }
  .l-edgeL { left: var(--sl) !important; }
  .l-fabL { left: calc(14px + var(--sl)) !important; }
}
`;
