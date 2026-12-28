// "הדבקה חכמה" במסך הניהול: מדביקים את הטקסט המלא על מקום (כמו בפוסט או בוואטסאפ) – שם, תיאור, "איך מגיעים?" וקישורים –
// והפרטים מתחלקים לשדות של הטופס. בלי שרת ובלי AI: לפי הכותרות והמילים שבטקסט. מחזיר רק מה שנמצא.
const URL_RE = /https?:\/\/[^\s<>"״]+/g;
const MAPS = /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.[a-z.]+\/(maps|\?q))/i;
const PARK = /חני|חנה|לחנות|שער|כניסה|רכב|וויז|waze|לנווט|ניווט/i;
const SPOT = /מדוי?י?ק|לתצפית|התצפית|למעי?ין|המעי?ין|לבור|הבור|לבריכה|הבריכה|למפל|המפל|למערה|המערה|המקום עצמו|נקודה/;
const HEADS = [
  ['directions', /^(איך (מגיעים|להגיע)|(דרכי |הוראות |אופן )?הגעה)/],
  ['parking', /^(חני+ה|איפה חונים)/],
  ['hours', /^(שעות( ה?פתיחה| ה?פעילות)?|ימים ושעות)/],
  ['equipment', /^(ציוד|מה (להביא|לקחת|מביאים))/],
  ['season', /^(עונה|מתי( (כדאי|הכי טוב))?( להגיע| לבוא)?|זמן מומלץ)/],
  ['tips', /^(חשוב( לדעת)?|טיפים?|שימו לב|אזהרה|בטיחות)/],
  ['notes', /^הערות/],
];
const SHORT = ['parking', 'hours', 'equipment', 'season']; // נגמרים בשורה ריקה
const EMOJI = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u200D\uFE0F\u20E3]/gu;
const plain = (s) => s.replace(EMOJI, '').replace(/\s+/g, ' ').trim();
const word = (list) => new RegExp(`(^|[^א-ת])(ה|ל|ב|מ|ש|ו)?(${list})(?![א-ת])`);
const TYPE = [
  ['מעיין', word('מעי?ין|עין|מעיינות|ברי?כה|ברי?כת|בור|באר|מפל|מפלים|לגונה|עינות|מאגר')],
  ['תצפית', word('תצפית|מצפה|מצפור|מגדל|נוף')],
  ['היסטוריה', word('מבצר|חורבה|חורבת|חורבות|עתיקות|גן לאומי|ארכאולוגי|ארכיאולוגי|היסטורי|היסטוריה|מנזר')],
  ['מסלול', word('מסלול|שביל|נחל|הליכה|טיול')],
];

export function readPlaceText(raw) {
  const text = String(raw || '').replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069]/g, '').replace(/\r/g, '');
  const out = {};
  const links = [];
  const sections = { description: [] };
  let at = 'description';
  let first = '';
  let label = ''; // השורות שלפני הקישור – אומרות אם זו החניה או המקום עצמו
  const drop = (n) => { // שורת "מיקום לשער:" שהקישור שלה כבר נלקח
    const last = sections[at][sections[at].length - 1];
    if (last && plain(last).length < 45 && (/[:：]$/.test(plain(last)) || /^(מיקום|נקודת|קישור)/.test(plain(last)))) sections[at].pop();
    if (n && !sections[at][sections[at].length - 1]) sections[at].pop();
  };
  for (const line0 of text.split('\n')) {
    let line = line0.trim();
    const coord = line.match(/(?<![\d.])(29|3[0-3])\.\d{3,}\s*,\s*(34|35)\.\d{3,}/);
    const found = [...(line.match(URL_RE) || []).filter((u) => MAPS.test(u)), ...(coord && !URL_RE.test(line) ? [coord[0]] : [])];
    URL_RE.lastIndex = 0;
    if (found.length) {
      let rest = line;
      for (const u of found) rest = rest.replace(u, ' ');
      rest = plain(rest.replace(/Take a look at.*/i, ''));
      for (const url of found) links.push({ url, label: rest || label });
      if (!rest) drop();
      line = rest.length > 45 ? rest : ''; // נשאר משפט של ממש – שומרים אותו
      label = '';
      if (!line) continue;
    }
    if (/^Take a look at/i.test(line)) continue;
    line = line.replace(/#[^\s#]+[^\S\n]*/g, (m) => (/^#\d/.test(m) ? m : '')).trim();
    const p = plain(line);
    if (p) label = p;
    if (line0.trim() && !p) continue; // שורה של תגיות או אימוג'י בלבד
    if (!out.name && p) {
      // השורה הראשונה היא השם, אם היא קצרה. אחרת: 'המקום נקרא "..."'
      if (p.length <= 40 && !/[.!?]\s*\S/.test(p) && !HEADS.some(([, re]) => re.test(p)) && !sections.description.length) {
        first = line;
        out.name = p.replace(/^[\s\-–:"״]+|[\s\-–:"״!?.]+$/g, '');
        continue;
      }
    }
    const head = HEADS.find(([, re]) => {
      const m = p.match(re);
      return m && /^\s*([:?!\-–]|$)/.test(p.slice(m[0].length));
    });
    if (head) {
      at = head[0];
      sections[at] ||= [];
      const tail = p.replace(head[1], '').replace(/^\s*[:?!\-–\s]+/, '').trim();
      if (tail) sections[at].push(tail);
      continue;
    }
    if (!p && SHORT.includes(at) && sections[at].length) at = 'description';
    sections[at].push(line);
  }
  const called = text.match(/(?:נקרא(?:ת)?|שם המקום[: ]|בשם)\s*["״”“']+([^"״”“'\n]{2,40})["״”“']/);
  if (called) {
    out.name = plain(called[1]); // נכתב במפורש איך קוראים לו, אז השורה הראשונה היא חלק מהתיאור
    if (first && plain(first) !== out.name) sections.description.unshift(first);
  }
  for (const [k, lines] of Object.entries(sections)) {
    const v = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (v) out[k] = v;
  }

  // קישור אחד = החניה (לשם מנווטים). שניים: לפי מה שכתוב לידם, ואם לא כתוב – הראשון חניה והשני המקום עצמו
  const uniq = links.filter((l, i) => links.findIndex((x) => x.url === l.url) === i);
  if (uniq.length === 1) out[SPOT.test(uniq[0].label) && !PARK.test(uniq[0].label) ? 'spotLocation' : 'location'] = uniq[0].url;
  else if (uniq.length) {
    const spot = uniq.find((l) => SPOT.test(l.label) && !PARK.test(l.label)) || uniq.find((l) => !PARK.test(l.label) && l !== uniq[0]) || uniq[1];
    const park = uniq.find((l) => l !== spot && PARK.test(l.label)) || uniq.find((l) => l !== spot);
    out.location = park.url;
    out.spotLocation = spot.url;
  }

  const type = TYPE.find(([, re]) => re.test(out.name || '')) || TYPE.find(([, re]) => re.test(text));
  if (type) out.type = type[0];
  const level = text.match(/(?:קושי|מסלול|הליכה)[\s:\-–]*(קלה?|בינונית?|קשה|מאתגרת?)(?![א-ת])/);
  if (level) out.difficulty = /^קל/.test(level[1]) ? 'קל' : /^בינוני/.test(level[1]) ? 'בינוני' : 'מאתגר';
  const time = text.match(/(?:זמן|משך)(?: ה?(?:ביקור|שהייה|שהות|מסלול|טיול))?[^\d\n]{0,14}(\d+(?:[.,]5)?)\s*(?:-\s*\d+\s*)?(שעות|שעה|דק)/);
  if (time) out.visitMinutes = Math.min(600, Math.max(5, Math.round(Number(time[1].replace(',', '.')) * (time[2] === 'דק' ? 1 : 60))));
  return out;
}
