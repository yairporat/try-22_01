'use client';

// תקלה במעטפת של האפליקציה עצמה (layout) – צריך לצייר את כל הדף
import CrashScreen from '../components/CrashScreen';

export default function GlobalError({ error }) {
  return (
    <html lang="he" dir="rtl">
      <body style={{ margin: 0 }}>
        <CrashScreen error={error} />
      </body>
    </html>
  );
}
