'use client';

// הפרופיל האישי: הרשמה (שם ואימייל), ואחריה מטבעות, סטטיסטיקות והיסטוריית הרפתקאות.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import TabBar from '../../components/TabBar';
import {
  START_COINS,
  isValidEmail,
  loadLastDetails,
  loadProfile,
  restoreProfile,
  loadWallet,
  logout,
  ageFrom,
  passwordLogin,
  saveProfileInfo,
  startAuth,
  updateProfile,
  verifyAuth,
} from '../../lib/profile';
import { saveCustomOrigin } from '../../lib/origin';
import { formatDate, loadVisited } from '../../lib/visited';
import { ACHIEVEMENT_REWARD, achievementStatus, checkAchievements } from '../../lib/achievements';
import { loadFavorites, toggleFavorite } from '../../lib/favorites';
import { loadSaved, removeSaved } from '../../lib/savedAdventures';

export default function ProfilePage() {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('signup'); // 'signup' | 'login'
  const [next, setNext] = useState(null); // לאן חוזרים אחרי ההרשמה (מגיעים ממסך הפתיחה)
  const router = useRouter();

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('mode') === 'login') setMode('login');
    if (q.get('next')?.startsWith('/')) setNext(q.get('next'));
    restoreProfile().then((p) => {
      setProfile(p);
      setReady(true);
    });
  }, []);

  // נרשמו עכשיו (חשבון חדש) – קודם 5 דפי הסבר על האפליקציה, ורק אז נכנסים
  function signedIn(p, isNew = false) {
    setProfile(p);
    if (isNew) return router.replace(`/intro${next ? `?next=${encodeURIComponent(next)}` : ''}`);
    if (next) router.replace(next);
  }

  return (
    <div dir="rtl" style={st.app}>
      <main style={st.page} className="thv-page">
        {ready &&
          (profile ? (
            <Profile profile={profile} onChange={setProfile} />
          ) : mode === 'login' ? (
            <Login onDone={signedIn} onSignup={() => setMode('signup')} />
          ) : (
            <SignUp onDone={signedIn} onLogin={() => setMode('login')} />
          ))}
      </main>
      {/* בזמן הרשמה / כניסה – בלי הסרגל התחתון */}
      {ready && profile && <TabBar active="profile" />}
    </div>
  );
}

const YEARS = Array.from({ length: 90 }, (_, i) => new Date().getFullYear() - 8 - i);
const LIKE_TYPES = ['מעיין', 'תצפית', 'מסלול'];

// תמונת פרופיל: מקטינים במכשיר לריבוע של 200 פיקסלים (כדי שתישמר מהר ותעבור בין מכשירים)
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 200;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const k = Math.max(size / img.width, size / img.height);
      const w = img.width * k;
      const h = img.height * k;
      c.getContext('2d').drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// בחירת עיר מגורים (עם הצעות) – היא גם נקודת היציאה להרפתקאות
function CityField({ value, onChange }) {
  const [q, setQ] = useState(value?.name || '');
  const [hits, setHits] = useState([]);
  useEffect(() => {
    if (!q.trim() || q === value?.name) return setHits([]);
    const t = setTimeout(async () => {
      try {
        setHits(await (await fetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`)).json());
      } catch {
        setHits([]);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ position: 'relative' }}>
      <input
        id="suCity"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          onChange(e.target.value.trim() ? { name: e.target.value.trim() } : null);
        }}
        autoComplete="address-level2"
        placeholder="למשל: חיפה"
        style={st.input}
      />
      {hits.length > 0 && (
        <ul style={st.cityList} role="listbox">
          {hits.slice(0, 5).map((h) => (
            <li key={`${h.lat},${h.lng}`}>
              <button
                type="button"
                style={st.cityHit}
                onClick={() => {
                  onChange({ name: h.name, lat: h.lat, lng: h.lng });
                  setQ(h.name);
                  setHits([]);
                }}
              >
                <b>{h.name}</b>
                {h.detail ? <small style={{ color: MUTED }}> · {h.detail}</small> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// שדה סיסמה עם כפתור הצגה
function PasswordInput({ id, value, onChange, autoComplete = 'current-password', invalid = false }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        dir="ltr"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder="לפחות 6 תווים"
        style={{ ...st.input, ...(invalid ? st.inputError : null), width: '100%', boxSizing: 'border-box', textAlign: 'left', paddingRight: 64 }}
        aria-invalid={invalid}
      />
      <button type="button" onClick={() => setShow((v) => !v)} style={st.pwShow} aria-label={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}>
        {show ? 'הסתר' : 'הצג'}
      </button>
    </div>
  );
}

// שלב הקוד: מקלידים את 6 הספרות שנשלחו למייל
// askPassword: גם קובעים סיסמה חדשה (שכחתי סיסמה / חשבון בלי סיסמה). mailProblem: למה לא נשלח מייל
function CodeStep({ email, codeSent, mailProblem, askPassword = false, note = '', onVerify, onResend, onBack }) {
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resent, setResent] = useState(false);
  async function submit(e) {
    e?.preventDefault();
    if (codeSent && code.length !== 6) return setError('הקלידו את 6 הספרות מהמייל');
    if (askPassword && pw.length < 6) return setError('הסיסמה צריכה להיות לפחות 6 תווים');
    setBusy(true);
    setError('');
    const err = await onVerify(code, pw);
    setBusy(false);
    if (err) setError(err);
  }
  // בלי שירות מיילים – ממשיכים (כניסה בלי קוד), ומראים למה לא נשלח מייל
  useEffect(() => {
    if (!codeSent && !askPassword) {
      const t = setTimeout(submit, 2500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!codeSent && !askPassword)
    return (
      <div style={{ ...st.card, textAlign: 'center' }}>
        <p style={st.sub}>{error || 'נכנסים...'}</p>
        {mailProblem ? <p style={st.note}>⚠️ לא נשלח קוד למייל: {mailProblem}</p> : null}
      </div>
    );
  return (
    <>
      <section style={st.hero}>
        <div style={{ fontSize: 56 }} aria-hidden="true">✉️</div>
        <h1 style={st.title}>{codeSent ? 'בדקו את המייל' : 'סיסמה חדשה'}</h1>
        {note ? <p style={st.sub}>{note}</p> : null}
        {codeSent ? (
          <p style={st.sub}>
            שלחנו קוד בן 6 ספרות אל
            <br />
            <b dir="ltr">{email}</b>
          </p>
        ) : mailProblem ? (
          <p style={st.note}>⚠️ לא נשלח קוד למייל: {mailProblem}</p>
        ) : null}
      </section>
      <form onSubmit={submit} noValidate style={st.card}>
        {codeSent && <label htmlFor="code" style={st.label}>הקוד מהמייל</label>}
        {codeSent && <input
          id="code"
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 6);
            setCode(v);
            setError('');
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          autoFocus
          placeholder="••••••"
          style={{ ...st.input, ...(error ? st.inputError : null), textAlign: 'center', fontSize: '1.6rem', letterSpacing: 8, fontWeight: 800 }}
          aria-invalid={!!error}
        />}
        {askPassword && (
          <>
            <label htmlFor="newPw" style={st.label}>סיסמה חדשה</label>
            <PasswordInput id="newPw" value={pw} onChange={setPw} autoComplete="new-password" />
          </>
        )}
        {error && <p style={st.error} role="alert">{error}</p>}
        <button type="submit" style={{ ...st.primary, opacity: busy ? 0.6 : 1 }} disabled={busy}>
          {busy ? 'בודקים...' : 'כניסה'}
        </button>
        <p style={st.note}>לא הגיע? בדקו גם בתיקיית הספאם / קידומי מכירות.</p>
        <button
          type="button"
          style={st.switchLink}
          disabled={resent}
          onClick={async () => {
            setResent(true);
            const err = await onResend();
            setError(err || '');
            setTimeout(() => setResent(false), 30000);
          }}
        >
          {resent ? 'נשלח קוד חדש ✓' : 'שליחת קוד חדש'}
        </button>
        <button type="button" style={st.switchLink} onClick={onBack}>→ חזרה</button>
      </form>
    </>
  );
}

function SignUp({ onDone, onLogin }) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [city, setCity] = useState(null);
  const [likes, setLikes] = useState([]);
  const [avatar, setAvatar] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [userError, setUserError] = useState('');
  const [step, setStep] = useState(null); // { codeSent } – אחרי שליחת הקוד
  const cleanUser = username.trim().toLowerCase().replace(/^@/, '');
  const nameError = tried && !name.trim() ? 'כתבו את השם שלכם' : '';
  const usernameError = userError || (tried && !/^[a-z0-9_.]{3,20}$/.test(cleanUser) ? 'שם משתמש: 3–20 אותיות באנגלית, ספרות, נקודה או קו תחתון' : '');
  const emailError = tried && !isValidEmail(email) ? 'כתבו כתובת אימייל תקינה, למשל dana@gmail.com' : '';
  const passwordError = tried && password.length < 6 ? 'הסיסמה צריכה להיות לפחות 6 תווים' : '';

  async function submit(e) {
    e.preventDefault();
    setTried(true);
    setUserError('');
    if (!name.trim() || !isValidEmail(email) || !/^[a-z0-9_.]{3,20}$/.test(cleanUser) || password.length < 6) return;
    setBusy(true);
    setFormError('');
    const r = await startAuth({ email, mode: 'signup', username: cleanUser });
    setBusy(false);
    if (r.error) return r.field === 'username' ? setUserError(r.error) : setFormError(r.error);
    setStep({ codeSent: r.codeSent, existing: r.existing, mailProblem: r.mailProblem });
  }

  async function verify(code) {
    const r = await verifyAuth({
      email,
      code,
      mode: 'signup',
      name: name.trim(),
      username: cleanUser,
      profile: { birthYear: birthYear ? Number(birthYear) : undefined, city, likes, avatar: avatar || undefined },
      newPassword: password, // הסיסמה לכניסות הבאות (גם לחשבון קיים – אחרי שאישרו את המייל)
    });
    if (r.error) return r.error;
    // עיר המגורים – נקודת היציאה להרפתקאות
    if (r.isNew && city?.lat) saveCustomOrigin(city);
    if (r.isNew) {
      // מודיעים לבעלי האפליקציה על ההרשמה (אימייל). כישלון כאן לא עוצר את ההרשמה.
      fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: r.profile.name, email: r.profile.email }) }).catch(() => {});
    }
    onDone(r.profile, r.isNew);
    return null;
  }

  if (step)
    return (
      <>
        {step.existing ? <p style={{ ...st.note, fontSize: '0.9rem' }}>האימייל הזה כבר רשום – נכנסים לחשבון הקיים.</p> : null}
        <CodeStep
          email={email.trim().toLowerCase()}
          codeSent={step.codeSent}
          mailProblem={step.mailProblem}
          onVerify={verify}
          onResend={async () => (await startAuth({ email, mode: 'signup', username: cleanUser })).error}
          onBack={() => setStep(null)}
        />
      </>
    );

  return (
    <>
      <section style={st.hero}>
        <img src="/phoenix-pin.png" alt="" style={st.heroBird} />
        <h1 style={st.title}>הצטרפו ל-THV</h1>
        <p style={st.sub}>פרופיל אישי שמרכז את המטבעות, ההרפתקאות והמקומות שלכם – בכל מכשיר.</p>
      </section>
      <form onSubmit={submit} noValidate style={st.card} autoComplete="on">
        <div style={st.avatarPick}>
          <label htmlFor="suAvatar" style={{ ...st.avatar, ...(avatar ? { backgroundImage: `url(${avatar})`, backgroundSize: 'cover', backgroundPosition: 'center' } : null), cursor: 'pointer' }}>
            {avatar ? null : <span style={{ fontSize: 28 }} aria-hidden="true">📷</span>}
          </label>
          <input
            id="suAvatar"
            type="file"
            accept="image/*"
            style={st.srOnly}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setAvatar(await resizeImage(f).catch(() => ''));
            }}
          />
          <span style={st.note}>{avatar ? 'אפשר ללחוץ כדי להחליף' : 'תמונת פרופיל (לא חובה)'}</span>
        </div>

        <label htmlFor="suName" style={st.label}>שם מלא</label>
        <input id="suName" name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={40} placeholder="איך לקרוא לכם?" style={{ ...st.input, ...(nameError ? st.inputError : null) }} aria-invalid={!!nameError} />
        {nameError && <p style={st.error}>{nameError}</p>}

        <label htmlFor="suUser" style={st.label}>שם משתמש</label>
        <input
          id="suUser"
          name="username"
          dir="ltr"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value.replace(/\s/g, ''));
            setUserError('');
          }}
          autoComplete="username"
          autoCapitalize="none"
          maxLength={21}
          placeholder="@dana_hikes"
          style={{ ...st.input, ...(usernameError ? st.inputError : null), textAlign: 'left' }}
          aria-invalid={!!usernameError}
        />
        {usernameError && <p style={st.error}>{usernameError}</p>}

        <label htmlFor="suEmail" style={st.label}>אימייל</label>
        <input id="suEmail" name="email" type="email" inputMode="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="name@example.com" style={{ ...st.input, ...(emailError ? st.inputError : null), textAlign: 'left' }} aria-invalid={!!emailError} />
        {emailError && <p style={st.error}>{emailError}</p>}

        <label htmlFor="suPw" style={st.label}>סיסמה</label>
        <PasswordInput id="suPw" value={password} onChange={setPassword} autoComplete="new-password" invalid={!!passwordError} />
        {passwordError && <p style={st.error}>{passwordError}</p>}

        <div style={st.two}>
          <div style={{ display: 'grid', gap: 8 }}>
            <label htmlFor="suYear" style={st.label}>שנת לידה</label>
            <select id="suYear" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} style={st.input}>
              <option value="">לא חובה</option>
              {YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <label htmlFor="suCity" style={st.label}>עיר מגורים</label>
            <CityField value={city} onChange={setCity} />
          </div>
        </div>

        <span style={st.label}>מה אתם הכי אוהבים? (אפשר כמה)</span>
        <div style={st.likes}>
          {LIKE_TYPES.map((t) => {
            const on = likes.includes(t);
            return (
              <button key={t} type="button" role="checkbox" aria-checked={on} style={{ ...st.like, ...(on ? st.likeOn : null) }} onClick={() => setLikes(on ? likes.filter((x) => x !== t) : [...likes, t])}>
                <span style={{ ...st.likeBox, ...(on ? st.likeBoxOn : null) }} aria-hidden="true">{on ? '✓' : ''}</span>
                {t}
              </button>
            );
          })}
        </div>

        {formError ? <p role="alert" style={st.error}>{formError}</p> : null}
        <button type="submit" style={{ ...st.primary, opacity: busy ? 0.6 : 1 }} disabled={busy}>
          {busy ? 'שולחים קוד...' : 'הרשמה'}
        </button>
        <p style={st.note}>נשלח לכם קוד למייל לאישור (רק בהרשמה) · מתחילים עם {START_COINS} מטבעות 🎁</p>
        <button type="button" style={st.switchLink} onClick={onLogin}>כבר יש לי חשבון</button>
      </form>
    </>
  );
}

function Login({ onDone, onSignup }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(null); // שכחתי סיסמה / אין סיסמה: { codeSent, note }

  useEffect(() => {
    const last = loadLastDetails();
    if (last?.email) setEmail(last.email);
  }, []);

  // שולחים קוד למייל כדי לקבוע סיסמה חדשה
  async function sendCode(note = '') {
    setBusy(true);
    setError('');
    const r = await startAuth({ email, mode: 'login' });
    setBusy(false);
    if (r.error) return setError(r.error);
    setStep({ codeSent: r.codeSent, mailProblem: r.mailProblem, note, shownEmail: r.shownEmail });
  }

  async function submit(e) {
    e.preventDefault();
    if (!email.trim()) return setError('כתבו אימייל או שם משתמש');
    if (!password) return setError('כתבו את הסיסמה');
    setBusy(true);
    setError('');
    const r = await passwordLogin({ email, password });
    setBusy(false);
    if (r.profile) return onDone(r.profile);
    if (r.needsCode) return sendCode('לחשבון הזה עוד אין סיסמה. קבעו סיסמה עכשיו – ומהפעם הבאה נכנסים איתה.');
    setError(r.error);
  }

  if (step)
    return (
      <CodeStep
        email={step.shownEmail || email.trim().toLowerCase()}
        codeSent={step.codeSent}
        mailProblem={step.mailProblem}
        note={step.note}
        askPassword
        onVerify={async (code, newPassword) => {
          const r = await verifyAuth({ email, code, mode: 'login', newPassword });
          if (r.error) return r.error;
          onDone(r.profile);
          return null;
        }}
        onResend={async () => (await startAuth({ email, mode: 'login' })).error}
        onBack={() => setStep(null)}
      />
    );

  return (
    <>
      <section style={st.hero}>
        <img src="/phoenix-pin.png" alt="" style={st.heroBird} />
        <h1 style={st.title}>שמחים לראות אתכם שוב</h1>
        <p style={st.sub}>היכנסו עם האימייל או שם המשתמש, והסיסמה.</p>
      </section>
      <form onSubmit={submit} noValidate style={st.card}>
        <label htmlFor="liEmail" style={st.label}>אימייל או שם משתמש</label>
        <input
          id="liEmail"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          dir="ltr"
          value={email}
          onChange={(e) => setEmail(e.target.value.trim())}
          autoComplete="username"
          placeholder="name@example.com / dana_hikes"
          style={{ ...st.input, textAlign: 'left' }}
        />
        <label htmlFor="liPw" style={st.label}>סיסמה</label>
        <PasswordInput id="liPw" value={password} onChange={setPassword} />
        {error && <p id="liErr" style={st.error} role="alert">{error}</p>}
        <button type="submit" style={{ ...st.primary, opacity: busy ? 0.6 : 1 }} disabled={busy}>
          {busy ? 'נכנסים...' : 'כניסה'}
        </button>
        <button type="button" style={st.switchLink} onClick={() => (email.trim() ? sendCode() : setError('כתבו קודם את האימייל או שם המשתמש'))}>
          שכחתי סיסמה
        </button>
        <button type="button" style={st.switchLink} onClick={onSignup}>אין לי חשבון – הרשמה</button>
      </form>
    </>
  );
}

function Profile({ profile, onChange }) {
  const router = useRouter();
  const [wallet, setWallet] = useState({ coins: 0, history: [] });
  const [visited, setVisited] = useState({});
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const [confirmOut, setConfirmOut] = useState(false);
  const [tab, setTab] = useState('adv');

  const [achievements, setAchievements] = useState([]);
  const [quests, setQuests] = useState([]); // מסעות שסיימתי
  useEffect(() => {
    try {
      setQuests(JSON.parse(localStorage.getItem('thv-quest'))?.completed || []);
    } catch {}
  }, []);
  const [favorites, setFavorites] = useState([]);
  const [saved, setSaved] = useState([]); // הרפתקאות שבחרתי ועוד לא יצאתי אליהן
  useEffect(() => setSaved(loadSaved()), []);

  useEffect(() => {
    try {
      checkAchievements(); // מזכה הישגים שהושגו ועוד לא זוכו
    } catch {}
    setWallet(loadWallet());
    setVisited(loadVisited());
    setAchievements(achievementStatus());
    setFavorites(loadFavorites());
  }, []);

  const places = Object.values(visited);
  const trips = wallet.history.filter((h) => h.tripId);
  const adventures = trips.length;

  const TABS = [
    ['adv', '🎒 הרפתקאות'],
    ['fav', `❤️ מועדפים${favorites.length ? ` (${favorites.length})` : ''}`],
    ['ach', '🏅 הישגים'],
    ['me', '⚙️ פרטים'],
  ];

  return (
    <>
      {/* כרטיס עליון בסגנון משחק: תמונה, שם, ומונים */}
      <section style={st.heroCard}>
        <div style={st.heroTop}>
          <label
            htmlFor="pfAvatar"
            style={{ ...st.avatar, boxShadow: '0 0 0 3px rgba(255,255,255,.7)', cursor: 'pointer', ...(profile.avatar ? { backgroundImage: `url(${profile.avatar})`, backgroundSize: 'cover', backgroundPosition: 'center' } : null) }}
            title="החלפת תמונה"
          >
            {profile.avatar ? null : <img src="/phoenix-pin.png" alt="" style={st.avatarImg} />}
          </label>
          <input
            id="pfAvatar"
            type="file"
            accept="image/*"
            style={st.srOnly}
            aria-label="החלפת תמונת פרופיל"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const avatar = await resizeImage(f).catch(() => '');
              if (avatar) onChange(updateProfile({ avatar }));
            }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
          {editing ? (
            <form
              style={{ display: 'flex', gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                onChange(updateProfile({ name: name.trim() }));
                setEditing(false);
              }}
            >
              <label htmlFor="editName" style={st.srOnly}>שם</label>
              <input id="editName" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} style={{ ...st.input, padding: 8 }} autoFocus />
              <button type="submit" style={st.small}>שמירה</button>
            </form>
          ) : (
            <h1 style={st.name}>
              {profile.name}{' '}
              <button type="button" style={{ ...st.link, color: '#fff', textDecoration: 'underline' }} onClick={() => setEditing(true)}>עריכה</button>
            </h1>
          )}
            {profile.username ? <p style={st.handle} dir="ltr">@{profile.username}</p> : null}
            {profile.city?.name ? <p style={st.heroSmall}>📍 {profile.city.name}</p> : null}
          </div>
        </div>
        <div style={st.heroStats}>
          <div style={st.heroStat}>
            <img src="/coin.png" alt="" style={{ width: 26, height: 26 }} />
            <b style={st.heroNum}>{wallet.coins}</b>
            <small style={st.heroLabel}>מטבעות</small>
          </div>
          <div style={st.heroStat}>
            <span style={{ fontSize: 22 }} aria-hidden="true">🧭</span>
            <b style={st.heroNum}>{adventures}</b>
            <small style={st.heroLabel}>הרפתקאות</small>
          </div>
          <div style={st.heroStat}>
            <span style={{ fontSize: 22 }} aria-hidden="true">📍</span>
            <b style={st.heroNum}>{places.length}</b>
            <small style={st.heroLabel}>מקומות</small>
          </div>
        </div>
      </section>

      {/* לשוניות */}
      <div role="tablist" aria-label="העמוד האישי" style={st.tabs}>
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} style={{ ...st.tab, ...(tab === id ? st.tabOn : null) }} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'adv' ? (
        <>
      {saved.length ? (
        <>
          <h2 style={st.section}>ההרפתקאות שלי 🎒</h2>
          <ul style={st.list} aria-label="ההרפתקאות שלי">
            {saved.map((a) => (
              <li key={a.key} style={st.item}>
                <button type="button" style={st.favOpen} onClick={() => router.push(a.href)}>
                  <b style={st.itemTitle}>{a.title}</b>
                  <span style={st.itemDate}>{[a.region, a.stops ? `${a.stops} תחנות` : ''].filter(Boolean).join(' · ')}</span>
                </button>
                <button
                  type="button"
                  style={st.favX}
                  aria-label={`מחיקת ${a.title} מההרפתקאות שלי`}
                  onClick={() => {
                    removeSaved(a.key);
                    setSaved(loadSaved());
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {quests.length ? (
        <>
          <h2 style={st.section}>מסעות שסיימתי 🏆</h2>
          <ul style={st.list} aria-label="מסעות שסיימתי">
            {quests.map((q) => (
              <li key={q.at} style={st.item}>
                <span style={{ fontSize: 26 }} aria-hidden="true">🎁</span>
                <span style={{ display: 'grid', gap: 2 }}>
                  <b style={st.itemTitle}>{q.title}</b>
                  <span style={st.itemDate}>{new Date(q.at).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })} · {q.places} מקומות</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <h2 style={st.section}>הרפתקאות שסיימתי</h2>
      {trips.length ? (
        <ul style={st.list}>
          {trips.map((h) => (
            <li key={h.tripId || h.date} style={st.item}>
              <div style={{ minWidth: 0 }}>
                <b style={st.itemTitle}>{h.reason}</b>
                <span style={st.itemDate}>{formatDate(h.date)}</span>
              </div>
              <span style={st.plus} dir="ltr">+{h.amount}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div style={st.card}>
          <p style={{ margin: 0, color: '#6b7b88' }}>עוד לא סיימתם הרפתקה. כל הרפתקה שתסיימו תוסיף נקודות לפי התחנות שבה: ברגוע 20, קצת מזיעים 30, באים לעבוד 40.</p>
          <button type="button" style={st.primary} onClick={() => router.push('/new')}>יוצאים להרפתקה</button>
        </div>
      )}

        </>
      ) : null}

      {tab === 'fav' ? (
        favorites.length ? (
          <>
      {favorites.length ? (
        <>
          <h2 style={st.section}>המועדפים שלי</h2>
          <ul style={st.list} aria-label="מועדפים">
            {favorites.map((f) => (
              <li key={f.key} style={st.item}>
                <button type="button" style={st.favOpen} onClick={() => router.push(f.href)}>
                  <b style={st.itemTitle}>{f.title}</b>
                  <span style={st.itemDate}>{[f.region, f.stops ? `${f.stops} תחנות` : ''].filter(Boolean).join(' · ')}</span>
                </button>
                <button
                  type="button"
                  style={st.favX}
                  aria-label={`הסרת ${f.title} מהמועדפים`}
                  onClick={() => {
                    toggleFavorite(f);
                    setFavorites(loadFavorites());
                  }}
                >
                  ♥
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

          </>
        ) : (
          <div style={st.card}>
            <p style={{ margin: 0, color: '#6b7b88' }}>עוד אין מועדפים. לוחצים על ♥ בהרפתקה או במקום – והם יופיעו כאן.</p>
          </div>
        )
      ) : null}

      {tab === 'ach' ? (
        <>
          <p style={st.heroSmall}>כל הישג שווה {ACHIEVEMENT_REWARD} מטבעות 🪙</p>
      <h2 style={st.section}>הישגים</h2>
      <ul style={st.list} aria-label="הישגים">
        {achievements.map((a) => (
          <li key={a.id} style={{ ...st.item, opacity: a.earnedAt ? 1 : 0.92 }}>
            <span style={{ ...st.badge, filter: a.earnedAt ? 'none' : 'grayscale(1)', opacity: a.earnedAt ? 1 : 0.55 }} aria-hidden="true">{a.earnedAt ? a.icon : '🔒'}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <b style={st.itemTitle}>{a.title}</b>
              {a.earnedAt ? (
                <span style={st.itemDate}>הושג ב-{formatDate(a.earnedAt)}</span>
              ) : (
                <>
                  <span style={st.itemDate}>{a.desc} · <bdi dir="ltr">{a.value}/{a.goal}</bdi></span>
                  <div style={st.bar} role="progressbar" aria-valuemin={0} aria-valuemax={a.goal} aria-valuenow={a.value} aria-label={a.title}>
                    <div style={{ ...st.barFill, width: `${(a.value / a.goal) * 100}%` }} />
                  </div>
                </>
              )}
            </div>
            <span style={{ ...st.plus, opacity: a.earnedAt ? 1 : 0.5 }} dir="ltr">+{ACHIEVEMENT_REWARD}</span>
          </li>
        ))}
      </ul>

        </>
      ) : null}

      {tab === 'me' ? (
        <div style={st.card}>
          <p style={st.email} dir="ltr">{profile.email}</p>
          {profile.birthYear ? <p style={st.since}>גיל {ageFrom(profile.birthYear)}</p> : null}
          {profile.likes?.length ? <p style={st.since}>אוהב/ת: {profile.likes.join(', ')}</p> : null}
          <label style={{ ...st.since, display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={!profile.mapHidden} onChange={(e) => onChange(updateProfile({ mapHidden: !e.target.checked }))} />
            המפה שלי גלויה לכולם
            {profile.username && !profile.mapHidden ? (
              <a href={`/u/${profile.username}`} style={{ color: '#EE7A16', fontWeight: 700 }}>
                (לצפייה)
              </a>
            ) : null}
          </label>
          <p style={st.since}>חבר/ה מאז {formatDate(profile.createdAt)}</p>
      {confirmOut ? (
        <div style={st.confirm}>
          <span>להתנתק? המטבעות והמקומות נשארים במכשיר.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={{ ...st.small, flex: 1, background: '#ee6a1f', color: '#fff' }} onClick={() => { logout(); onChange(null); }}>
              התנתקות
            </button>
            <button type="button" style={{ ...st.small, flex: 1 }} onClick={() => setConfirmOut(false)}>ביטול</button>
          </div>
        </div>
      ) : (
        <button type="button" style={st.logout} onClick={() => setConfirmOut(true)}>התנתקות</button>
      )}
      <ResetVisited />
      <a href="/admin" style={st.adminLink}>כניסת מנהל</a>
        </div>
      ) : null}
    </>
  );
}

function Stat({ n, label }) {
  return (
    <div style={st.stat}>
      <b style={st.statBig}>{n}</b>
      <span style={st.statLabel}>{label}</span>
    </div>
  );
}

const INK = '#16324A';
const MUTED = '#6b7b88';
const LINE = '#E5EEF4';
const card = { background: '#fff', border: `2px solid ${LINE}`, boxShadow: `0 5px 0 ${LINE}`, borderRadius: 22 };

const st = {
  heroCard: { borderRadius: 26, padding: '18px 16px 14px', background: 'linear-gradient(135deg, #F26B1D 0%, #FF9A3C 55%, #FFC93C 100%)', color: '#fff', display: 'grid', gap: 14, boxShadow: '0 10px 24px rgba(242,107,29,.30)', borderBottom: '5px solid #C2520F' },
  heroTop: { display: 'flex', alignItems: 'center', gap: 14 },
  handle: { margin: '2px 0 0', color: 'rgba(255,255,255,.9)', fontWeight: 700, fontSize: '0.9rem', textAlign: 'right' },
  heroSmall: { margin: '2px 0 0', fontSize: '0.85rem', opacity: 0.9 },
  heroStats: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  heroStat: { background: 'rgba(255,255,255,.95)', color: '#16324A', borderRadius: 16, padding: '8px 4px', display: 'grid', justifyItems: 'center', gap: 0 },
  heroNum: { fontSize: '1.35rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 },
  heroLabel: { color: '#6b7b88', fontSize: 12, fontWeight: 600 },
  tabs: { display: 'flex', gap: 6, overflowX: 'auto', padding: '2px 0', scrollbarWidth: 'none' },
  tab: { flex: '1 0 auto', border: '2px solid #e3e9ef', borderBottomWidth: 4, background: '#fff', borderRadius: 14, padding: '9px 10px', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', color: '#16324A', whiteSpace: 'nowrap' },
  tabOn: { background: '#FFF0DF', borderColor: '#FFA14A', color: '#B3561A' },
  switchLink: { background: 'none', border: 0, padding: 8, color: '#EE7A16', fontWeight: 600, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  badge: { width: 44, height: 44, borderRadius: 14, background: '#FFF6E5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, flex: '0 0 auto' },
  bar: { height: 12, borderRadius: 999, background: '#F3E7D7', marginTop: 6, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999, background: 'linear-gradient(90deg,#FFC24A,#FF8A2A)' },
  favOpen: { flex: 1, minWidth: 0, background: 'none', border: 0, padding: 0, textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit', color: 'inherit' },
  favX: { width: 40, height: 40, borderRadius: '50%', border: '1px solid #F5C9CB', background: '#FFF0F0', color: '#E5484D', fontSize: 18, cursor: 'pointer', flex: '0 0 auto' },
  app: { minHeight: '100dvh', background: 'linear-gradient(180deg,#5EC8FF 0px,#9EE0FF 160px,#E6F6FF 320px,#FFFFFF 480px) no-repeat, #FFFFFF', color: INK, fontFamily: '"Rubik", "Heebo", "Assistant", system-ui, -apple-system, sans-serif' },
  page: { maxWidth: 480, margin: '0 auto', padding: '22px 18px 120px', boxSizing: 'border-box', display: 'grid', gap: 14 },
  hero: { display: 'grid', justifyItems: 'center', textAlign: 'center', gap: 6, marginTop: 10 },
  heroBird: { width: 110, height: 110, objectFit: 'contain' },
  title: { margin: 0, fontSize: '1.7rem', fontWeight: 800 },
  sub: { margin: 0, color: MUTED, lineHeight: 1.5 },
  card: { ...card, padding: 16, display: 'grid', gap: 8 },
  label: { fontSize: '0.9rem', fontWeight: 700 },
  input: { font: 'inherit', fontSize: '1rem', padding: 12, border: `2px solid ${LINE}`, borderRadius: 12, background: '#fff', color: INK, width: '100%', boxSizing: 'border-box' },
  inputError: { borderColor: '#d92d20' },
  error: { margin: 0, color: '#b42318', fontSize: '0.85rem' },
  primary: { marginTop: 6, width: '100%', padding: 16, fontSize: '1.1rem', fontWeight: 800, color: '#fff', textShadow: '0 1px 0 rgba(150,60,0,.25)', background: '#FFA14A', border: 0, boxShadow: '0 5px 0 #D9741F', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit' },
  note: { margin: 0, fontSize: '0.8rem', color: MUTED, textAlign: 'center' },
  suggestWrap: { position: 'relative', height: 0 },
  suggest: { position: 'absolute', top: 4, left: 0, right: 0, zIndex: 5, display: 'grid', gap: 2, textAlign: 'start', background: '#fff', border: '2px solid #EE7A16', borderRadius: 12, padding: '10px 12px', boxShadow: '0 6px 18px rgba(20,33,43,.12)', cursor: 'pointer', font: 'inherit', color: INK },
  suggestTitle: { fontSize: '0.8rem', fontWeight: 700, color: '#EE7A16' },
  suggestBody: { fontSize: '0.95rem', fontWeight: 700 },
  suggestEmail: { fontSize: '0.9rem', color: MUTED, textAlign: 'right' },
  head: { display: 'flex', alignItems: 'center', gap: 14 },
  avatar: { width: 76, height: 76, borderRadius: '50%', background: '#e6f1f8', border: '3px solid #fff', boxShadow: '0 0 0 2px #EE7A16', display: 'grid', placeItems: 'center', flex: '0 0 auto' },
  avatarImg: { width: 58, height: 58, objectFit: 'contain' },
  name: { margin: 0, fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.2 },
  link: { background: 'none', border: 0, color: '#EE7A16', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'inherit' },
  email: { margin: '2px 0 0', color: MUTED, fontSize: '0.9rem', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis' },
  since: { margin: '2px 0 0', color: MUTED, fontSize: '0.8rem' },
  coins: { ...card, display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: '#fff8e1', borderColor: '#f6d58b' },
  coinBig: { width: 56, height: 56, objectFit: 'contain', flex: '0 0 auto', filter: 'drop-shadow(0 3px 6px rgba(138,90,0,.35))' },
  coinNum: { fontSize: '2rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#8a5a00' },
  coinLabel: { margin: 0, fontSize: '0.85rem', color: '#a07a2a' },
  stats: { display: 'flex', gap: 10 },
  stat: { ...card, flex: 1, padding: '10px 6px', display: 'grid', justifyItems: 'center', gap: 2 },
  statBig: { fontSize: '1.4rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' },
  statLabel: { fontSize: '0.8rem', color: MUTED },
  section: { margin: '6px 0 0', fontSize: '0.85rem', fontWeight: 700, color: MUTED },
  list: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 },
  item: { ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px' },
  itemTitle: { display: 'block', fontWeight: 800 },
  itemDate: { display: 'block', fontSize: '0.82rem', color: MUTED },
  plus: { color: '#17784f', fontWeight: 800, background: '#e6f6ee', borderRadius: 999, padding: '4px 10px', flex: '0 0 auto' },
  confirm: { background: '#fff4e5', borderRadius: 14, padding: 12, display: 'grid', gap: 10, fontSize: 14 },
  small: { font: 'inherit', fontWeight: 800, padding: '8px 14px', border: `2px solid ${LINE}`, borderRadius: 12, background: '#fff', cursor: 'pointer', color: INK },
  adminLink: { justifySelf: 'center', color: '#8A96A8', fontSize: 13, padding: 8, textDecoration: 'none' },
  logout: { background: 'none', border: 0, color: MUTED, fontWeight: 700, padding: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.95rem' },
  two: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  likes: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  like: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 6px', borderRadius: 12, border: `2px solid ${LINE}`, background: '#fff', font: 'inherit', fontWeight: 700, cursor: 'pointer', color: INK },
  likeOn: { borderColor: '#EE7A16', background: '#FFF0DF' },
  likeBox: { width: 18, height: 18, borderRadius: 5, border: '1.5px solid #9AA8BA', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 },
  likeBoxOn: { borderColor: '#EE7A16', background: '#EE7A16', color: '#fff' },
  avatarPick: { display: 'grid', justifyItems: 'center', gap: 6, marginBottom: 4 },
  cityList: { position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, listStyle: 'none', margin: '4px 0 0', padding: 4, background: '#fff', border: `2px solid ${LINE}`, borderRadius: 12, boxShadow: '0 10px 24px rgba(20,33,61,.12)' },
  cityHit: { display: 'block', width: '100%', textAlign: 'right', background: 'none', border: 0, padding: '8px 10px', font: 'inherit', fontSize: 14, cursor: 'pointer', color: INK, borderRadius: 8 },
  pwShow: { position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: '#EE7A16', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', padding: 6 },
  favLink: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: '#fff', border: '2px solid #e3e9ef', borderBottomWidth: 5, borderRadius: 18, padding: '14px 16px', fontWeight: 800, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', color: '#16324A', marginTop: 8 },
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' },
};

// איפוס כל המקומות שביקרתי בהם (גם במכשירים אחרים – דרך הסנכרון). המטבעות וההישגים נשארים
function ResetVisited() {
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(false);
  if (done) return <p style={{ ...st.since, color: '#1C8B5A', fontWeight: 700 }}>✓ המקומות שביקרת בהם אופסו</p>;
  return ask ? (
    <div style={st.confirm}>
      <span>לאפס את כל המקומות שביקרת בהם? המפה שלי תתרוקן, ואי אפשר לבטל. המטבעות וההישגים נשארים.</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          style={{ ...st.small, flex: 1, background: '#D92D20', color: '#fff' }}
          onClick={() => {
            try {
              localStorage.setItem('thv-visited', '{}'); // נשלח גם לשרת, ומשם לשאר המכשירים
            } catch {}
            setDone(true);
          }}
        >
          כן, לאפס
        </button>
        <button type="button" style={{ ...st.small, flex: 1 }} onClick={() => setAsk(false)}>
          ביטול
        </button>
      </div>
    </div>
  ) : (
    <button type="button" style={st.logout} onClick={() => setAsk(true)}>
      🗺️ איפוס המקומות שביקרתי בהם
    </button>
  );
}
