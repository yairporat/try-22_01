// כל הטקסטים שהמנהל יכול לשנות באתר, עם הטקסט המקורי.
// מה שהמנהל שינה נשמר בנפרד (site_texts), ו"חזרה למקור" מחזיר לטקסט שכאן.
// kind: 'text' (שורה), 'long' (פסקה), 'image' (קישור לתמונה)

export const TEXTS = [
  // מסך הבית
  { key: 'home.hello', group: 'מסך הבית', label: 'ברכה (לפני השם)', value: 'ברוך שובך,' },
  { key: 'home.title', group: 'מסך הבית', label: 'כותרת ראשית', value: 'הרפתקאות מומלצות' },
  { key: 'home.regionsTitle', group: 'מסך הבית', label: 'כותרת האזורים', value: 'לאן בא לכם?' },
  { key: 'home.topPlacesTitle', group: 'מסך הבית', label: 'כותרת המקומות המדורגים', value: 'המקומות שמטיילים הכי אוהבים' },
  { key: 'home.empty', group: 'מסך הבית', label: 'כשאין הרפתקאות מומלצות', value: 'עוד אין הרפתקאות מומלצות. לחצו על + כדי למצוא הרפתקה.' },
  { key: 'img.cover1', group: 'מסך הבית', label: 'תמונת ברירת מחדל 1 לכרטיס', value: '/places/place-mwxzmy602kh.jpg', kind: 'image' },
  { key: 'img.cover2', group: 'מסך הבית', label: 'תמונת ברירת מחדל 2 לכרטיס', value: '/places/place-mwxzgk79bl7.jpg', kind: 'image' },
  { key: 'img.cover3', group: 'מסך הבית', label: 'תמונת ברירת מחדל 3 לכרטיס', value: '/places/place-mwy24nd80zq.jpg', kind: 'image' },

  // סרגל תחתון
  { key: 'tabs.home', group: 'סרגל תחתון', label: 'מומלצים (הכוכב)', value: 'מומלצים' },
  { key: 'tabs.map', group: 'סרגל תחתון', label: 'מפה', value: 'מפה' },
  { key: 'tabs.new', group: 'סרגל תחתון', label: 'הכפתור האמצעי', value: 'הרפתקאה חדשה' },
  { key: 'tabs.favorites', group: 'סרגל תחתון', label: 'מועדפים', value: 'מועדפים' },

  { key: 'tabs.quest', group: 'סרגל תחתון', label: 'סרגל – מסע', value: 'מסע' },
  { key: 'tabs.profile', group: 'סרגל תחתון', label: 'פרופיל', value: 'פרופיל' },

  // הרפתקאה חדשה
  { key: 'new.title', group: 'הרפתקאה חדשה', label: 'כותרת', value: 'לאן יוצאים היום?' },
  { key: 'new.surprise', group: 'הרפתקאה חדשה', label: 'כפתור "הפתע אותי"', value: 'הפתע אותי' },
  { key: 'new.custom', group: 'הרפתקאה חדשה', label: 'כפתור "התאמה אישית"', value: 'התאמה אישית' },
  { key: 'new.surpriseNote', group: 'הרפתקאה חדשה', label: 'הסבר ל"הפתע אותי"', value: 'נבחר בשבילך הרפתקה שמתאימה לזמן ולמקום שממנו יוצאים', kind: 'long' },
  { key: 'new.find', group: 'הרפתקאה חדשה', label: 'הכפתור הכתום', value: 'מצאו לי מסלול' },
  { key: 'new.newOnly', group: 'הרפתקאה חדשה', label: 'סימון "רק מקומות חדשים"', value: 'רק מקומות שעוד לא ביקרתי בהם' },
  { key: 'home.newButton', group: 'מסך הבית', label: 'הכפתור הגדול', value: 'הרפתקאה חדשה' },
  { key: 'home.newButtonSub', group: 'מסך הבית', label: 'שורה מתחת לכפתור הגדול', value: 'בוחרים אזור, זמן ורמה – ויוצאים', kind: 'long' },
  { key: 'home.resume', group: 'מסך הבית', label: 'כרטיס "להמשיך הרפתקה"', value: 'יש לך הרפתקה באמצע' },
  { key: 'adventure.save', group: 'עמוד ההרפתקה', label: 'כפתור שמירה להמשך', value: 'שמירה להמשך' },
  { key: 'adventure.hold', group: 'עמוד ההרפתקה', label: 'הוראה בכפתור היציאה', value: 'החזק כדי לצאת להרפתקה' },
  { key: 'new.trafficNote', group: 'הרפתקאה חדשה', label: 'הערה על פקקים', value: 'זמני הנסיעה מחושבים לפי עומסי התנועה בשעה שתבחרו', kind: 'long' },

  // אין התאמה
  { key: 'nofit.title', group: 'חלון "לא נמצאה הרפתקה"', label: 'כותרת', value: 'לא נמצאה הרפתקה מתאימה' },
  { key: 'nofit.suggestionLabel', group: 'חלון "לא נמצאה הרפתקה"', label: 'כותרת ההמלצה', value: 'ההמלצה שלנו' },
  { key: 'nofit.toSuggestion', group: 'חלון "לא נמצאה הרפתקה"', label: 'כפתור מעבר להמלצה', value: 'מעבר להמלצה' },
  { key: 'nofit.other', group: 'חלון "לא נמצאה הרפתקה"', label: 'כפתור החלפת הרפתקה', value: 'החלפת הרפתקה' },
  { key: 'nofit.origin', group: 'חלון "לא נמצאה הרפתקה"', label: 'כפתור מקום יציאה אחר', value: 'לצאת ממקום אחר' },
  { key: 'nofit.showAnyway', group: 'חלון "לא נמצאה הרפתקה"', label: 'קישור "להציג בכל זאת"', value: 'להציג את ההרפתקה בכל זאת' },

  // עמוד ההרפתקה
  { key: 'adventure.start', group: 'עמוד ההרפתקה', label: 'כפתור היציאה (לא בשימוש – ראו "הוראה בכפתור היציאה")', value: 'יוצאים להרפתקה' },
  { key: 'adventure.reviewsTitle', group: 'עמוד ההרפתקה', label: 'כותרת ההמלצות', value: 'מה מטיילים אומרים' },

  // מסך הפתיחה
  // המסע (התיבה בסרגל): המקומות נבחרים בעמוד המנהל, לשונית "מסע"
  { key: 'quest.places', group: '_quest', label: 'מקומות המסע', value: '[]', kind: 'hidden' },
  // כמה קרוב למקום צריך להיות כדי לאמת הגעה (מטרים). ריק = ברירת המחדל. נערך בניהול → מקומות
  { key: 'arrival.radius', group: '_arrival', label: 'רדיוס אימות כללי', value: '', kind: 'hidden' },
  { key: 'quest.title', group: 'מסע', label: 'כותרת', value: 'המסע הגדול' },
  { key: 'quest.done', group: 'מסע', label: 'הודעת סיום', value: 'כל הכבוד! סיימת את המסע', kind: 'long' },

  // דפי הסבר (אחרי הרשמה)
  { key: 'intro.1.title', group: 'דפי הסבר', label: 'דף 1 – כותרת', value: 'ברוכים הבאים ל-THV' },
  { key: 'intro.1.text', group: 'דפי הסבר', label: 'דף 1 – טקסט', value: 'האפליקציה שמגלה לכם מעיינות, תצפיות ומסלולים נסתרים בטבע של ישראל – ובונה לכם הרפתקה שלמה.', kind: 'long' },
  { key: 'intro.2.title', group: 'דפי הסבר', label: 'דף 2 – כותרת', value: 'הרפתקה בלחיצה' },
  { key: 'intro.2.text', group: 'דפי הסבר', label: 'דף 2 – טקסט', value: 'לחצו על + ובחרו: "התאמה אישית" – אזור, זמן, סגנון וסוגי מקומות. או "הפתע אותי" – ואנחנו נבחר בשבילכם.', kind: 'long' },
  { key: 'intro.3.title', group: 'דפי הסבר', label: 'דף 3 – כותרת', value: 'יוצאים לדרך' },
  { key: 'intro.3.text', group: 'דפי הסבר', label: 'דף 3 – טקסט', value: 'נווטו לכל תחנה בוויז, אשרו כשהגעתם, דרגו את המקום והוסיפו תמונות. בדרך נציע גם עצירות קצרות שוות.', kind: 'long' },
  { key: 'intro.4.title', group: 'דפי הסבר', label: 'דף 4 – כותרת', value: 'אוספים מטבעות' },
  { key: 'intro.4.text', group: 'דפי הסבר', label: 'דף 4 – טקסט', value: 'על כל הרפתקה שמסיימים מקבלים מטבעות. כל מקום שביקרתם בו נכנס למפה האישית שלכם.', kind: 'long' },
  { key: 'intro.5.title', group: 'דפי הסבר', label: 'דף 5 – כותרת', value: 'המפה שלכם, והמפות של כולם' },
  { key: 'intro.5.text', group: 'דפי הסבר', label: 'דף 5 – טקסט', value: 'חפשו חברים וראו איפה הם כבר היו. אפשר לשמור הרפתקאות במועדפים ולחזור אליהן בכל זמן. מוכנים?', kind: 'long' },

  // הסיור המודרך (אחרי דפי ההסבר): הציפור מדריכה, ובסוף יש הרפתקה ראשונה
  { key: 'tour.1.title', group: 'סיור מודרך', label: 'שלב 1 (פתיחה) – כותרת', value: 'היי! אני אדריך אתכם' },
  { key: 'tour.1.text', group: 'סיור מודרך', label: 'שלב 1 (פתיחה) – טקסט', value: 'נבנה יחד הרפתקה ראשונה, מתנה ממני. בכל שלב אסביר מה קורה ומה אפשר לעשות.', kind: 'long' },
  { key: 'tour.2.title', group: 'סיור מודרך', label: 'שלב 2 (לאן) – כותרת', value: 'לאן בא לכם לצאת?' },
  { key: 'tour.2.text', group: 'סיור מודרך', label: 'שלב 2 (לאן) – טקסט', value: 'כל הרפתקה מתחילה באזור. אחר כך תוכלו גם לדייק לאזור קטן יותר, או ללחוץ "הפתע אותי" ולתת לי לבחור.', kind: 'long' },
  { key: 'tour.3.title', group: 'סיור מודרך', label: 'שלב 3 (זמן וסגנון) – כותרת', value: 'כמה זמן, ובאיזה קצב?' },
  { key: 'tour.3.text', group: 'סיור מודרך', label: 'שלב 3 (זמן וסגנון) – טקסט', value: 'לפי הזמן אני מחשב כמה תחנות ייכנסו, כולל הנסיעה. הסגנון קובע כמה מאמץ יהיה.', kind: 'long' },
  { key: 'tour.4.title', group: 'סיור מודרך', label: 'שלב 4 (הצצה) – כותרת', value: 'מצאתי לכם הרפתקה!' },
  { key: 'tour.4.text', group: 'סיור מודרך', label: 'שלב 4 (הצצה) – טקסט', value: 'זו רק הצצה: רואים אזור, זמן וכמות תחנות, והמקומות עצמם נשארים סוד. לא מתאים? מבקשים אחרת, בחינם.', kind: 'long' },
  { key: 'tour.5.title', group: 'סיור מודרך', label: 'שלב 5 (התחנות) – כותרת', value: 'אלה התחנות שלכם' },
  { key: 'tour.5.text', group: 'סיור מודרך', label: 'שלב 5 (התחנות) – טקסט', value: 'מכאן ההרפתקה שלכם, ואפשר לשנות אותה עד שיוצאים.', kind: 'long' },
  { key: 'tour.6.title', group: 'סיור מודרך', label: 'שלב 6 (בדרך) – כותרת', value: 'ככה זה נראה בדרך' },
  { key: 'tour.6.text', group: 'סיור מודרך', label: 'שלב 6 (בדרך) – טקסט', value: 'מנווטים לתחנה, וכשמגיעים לוחצים "אימות נקודה". זה עובד רק כשנמצאים במקום. נסו עכשיו, כתרגול.', kind: 'long' },
  { key: 'tour.7.title', group: 'סיור מודרך', label: 'שלב 7 (דירוג ותמונות) – כותרת', value: 'הגעתם? ספרו איך היה' },
  { key: 'tour.7.text', group: 'סיור מודרך', label: 'שלב 7 (דירוג ותמונות) – טקסט', value: 'נותנים ציפורים לתחנה ומוסיפים תמונות. הן נשמרות במפה שלכם, על הציפור של המקום.', kind: 'long' },
  { key: 'tour.8.title', group: 'סיור מודרך', label: 'שלב 8 (סיום) – כותרת', value: 'ומה מקבלים בסוף' },
  { key: 'tour.8.text', group: 'סיור מודרך', label: 'שלב 8 (סיום) – טקסט', value: 'מי שמגיע לכל התחנות מקבל מטבעות וחלק חדש לספר הפאזלים, וכל מקום נצבע במפה שלו.', kind: 'long' },
  { key: 'tour.9.title', group: 'סיור מודרך', label: 'שלב 9 (ההרפתקה מוכנה) – כותרת', value: 'ההרפתקה הראשונה שלכם מוכנה' },
  { key: 'tour.9.text', group: 'סיור מודרך', label: 'שלב 9 (ההרפתקה מוכנה) – טקסט', value: 'היא שלכם. אפשר לצאת אליה עכשיו, או לשמור אותה ליום אחר.', kind: 'long' },

  // חלוניות הסבר בכניסה הראשונה למסך (components/SpotTips.jsx)
  { key: 'tips.map.1.title', group: 'חלוניות הסבר', label: 'מפה 1 – כותרת', value: 'זו המפה שלכם' },
  { key: 'tips.map.1.text', group: 'חלוניות הסבר', label: 'מפה 1 – טקסט', value: 'על כל מקום שתגיעו אליו תופיע ציפור. לוחצים עליה ורואים את הפרטים ואת התמונות שלכם. לחיצה על אזור מראה כמה מקומות כבר ראיתם בו.', kind: 'long' },
  { key: 'tips.map.2.title', group: 'חלוניות הסבר', label: 'מפה 2 – כותרת', value: 'כמה כבר גיליתם' },
  { key: 'tips.map.2.text', group: 'חלוניות הסבר', label: 'מפה 2 – טקסט', value: 'כאן רואים את המקומות, ההישגים והפאזלים שלכם. לחיצה על "פאזלים" פותחת את ספר הפאזלים.', kind: 'long' },
  { key: 'tips.map.3.title', group: 'חלוניות הסבר', label: 'מפה 3 – כותרת', value: 'המקומות וההרפתקאות שלכם' },
  { key: 'tips.map.3.text', group: 'חלוניות הסבר', label: 'מפה 3 – טקסט', value: 'כאן נמצאת הרשימה המלאה: כל מקום שהייתם בו וכל הרפתקה שסיימתם.', kind: 'long' },
  { key: 'tips.map.4.title', group: 'חלוניות הסבר', label: 'מפה 4 – כותרת', value: 'ומה גילו אחרים?' },
  { key: 'tips.map.4.text', group: 'חלוניות הסבר', label: 'מפה 4 – טקסט', value: 'אפשר להציץ במפות של מטיילים אחרים ולקבל רעיונות.', kind: 'long' },
  { key: 'tips.quest.1.title', group: 'חלוניות הסבר', label: 'מסע 1 – כותרת', value: 'התחנה הבאה שלכם' },
  { key: 'tips.quest.1.text', group: 'חלוניות הסבר', label: 'מסע 1 – טקסט', value: 'השביל עולה מלמטה למעלה, וכל עיגול הוא מקום אמיתי בארץ. הציפור מחכה מעל התחנה הבאה. השאר נעולות עד שמגיעים אליה.', kind: 'long' },
  { key: 'tips.quest.2.title', group: 'חלוניות הסבר', label: 'מסע 2 – כותרת', value: 'איך מגיעים לשם' },
  { key: 'tips.quest.2.text', group: 'חלוניות הסבר', label: 'מסע 2 – טקסט', value: 'לחצו "פרטי המקום" כדי לראות את המקום ולנווט אליו. כשתהיו שם לחצו "הגעתי – אימות מיקום", והציפור תעוף לתחנה הבאה.', kind: 'long' },
  { key: 'tips.quest.3.title', group: 'חלוניות הסבר', label: 'מסע 3 – כותרת', value: 'כמה נשאר לכם' },
  { key: 'tips.quest.3.text', group: 'חלוניות הסבר', label: 'מסע 3 – טקסט', value: 'כאן רואים כמה תחנות עברתם. בסוף השביל מחכה לכם תיבת אוצר.', kind: 'long' },
  { key: 'tips.quest.4.title', group: 'חלוניות הסבר', label: 'מסע 4 – כותרת', value: 'רוצים לראות שוב?' },
  { key: 'tips.quest.4.text', group: 'חלוניות הסבר', label: 'מסע 4 – טקסט', value: 'ההסבר מחכה לכם כאן, בכפתור סימן השאלה.', kind: 'long' },

  { key: 'privacy.contact', group: 'מדיניות פרטיות', label: 'אימייל לפניות (מופיע בעמוד מדיניות הפרטיות)', value: 'Thehiddenvalley@gmail.com' },

  { key: 'welcome.title', group: 'מסך הפתיחה', label: 'כותרת', value: 'ברוכים הבאים ל-' },
  { key: 'welcome.sub', group: 'מסך הפתיחה', label: 'שורת הסבר', value: 'גלו הרפתקאות נסתרות בטבע של ישראל' },
  { key: 'welcome.start', group: 'מסך הפתיחה', label: 'כפתור התחלה', value: 'בואו נתחיל' },
  { key: 'welcome.login', group: 'מסך הפתיחה', label: 'קישור התחברות', value: 'כבר יש לי חשבון' },
];

export const TEXT_DEFAULTS = Object.fromEntries(TEXTS.map((t) => [t.key, t.value]));
export const TEXT_KEYS = new Set(TEXTS.map((t) => t.key));
