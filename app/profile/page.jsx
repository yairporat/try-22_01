'use client';

// הפרופיל האישי: הרשמה (שם ואימייל), ואחריה מטבעות, סטטיסטיקות והיסטוריית הרפתקאות.

import { useSite } from '../../components/Site';
import { createPortal } from 'react-dom';
import MessageBox, { MSG_TEXT } from '../../components/MessageBox';
import { levelFor } from '../../lib/levels';
import { thumb } from '../../lib/img';
import Icon, { achIcon } from '../../components/Icon';
import { useEffect, useState } from 'react';
import { useRouter } from '../../lib/slideRouter';
import TabBar from '../../components/TabBar';
import PersonalList from '../../components/PersonalList';
import {
  START_COINS,
  isValidEmail,
  loadLastDetails,
  loadProfile,
  restoreProfile,
  loadWallet,
  deleteAccount,
  logout,
  ageFrom,
  googleLogin,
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
  const [googleError, setGoogleError] = useState('');
  const [again, setAgain] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('mode') === 'login') setMode('login');
    const to = q.get('next')?.startsWith('/') ? q.get('next') : null;
    if (to) setNext(to);
    // חזרנו מהכניסה עם Google
    const g = q.get('google');
    if (g) window.history.replaceState(window.history.state, '', `/profile?mode=${q.get('mode') || 'signup'}${to ? `&next=${encodeURIComponent(to)}` : ''}`);
    if (g === 'ok' || g === 'new') {
      googleLogin(g === 'new').then((r) => {
        if (r.error) {
          setGoogleError(r.error);
          return setReady(true);
        }
        signedIn(r.profile, r.isNew, to);
        if (!to && !r.isNew) setReady(true);
      });
      return;
    }
    if (q.get('again')) setAgain(true); // צריך להתחבר שוב פעם אחת
    if (g === 'error') setGoogleError('הכניסה עם Google לא הצליחה. נסו שוב, או הירשמו עם אימייל.');
    restoreProfile().then((p) => {
      setProfile(p);
      setReady(true);
    });
  }, []);

  // נרשמו עכשיו (חשבון חדש) – קודם 5 דפי הסבר, אחריהם סיור מודרך עם הרפתקה ראשונה במתנה, ורק אז נכנסים
  function signedIn(p, isNew = false, to = next) {
    setProfile(p);
    if (isNew) {
      try {
        localStorage.setItem('thv-tour-wait', '1'); // סגרו באמצע? הסיור ייפתח בכניסה הבאה
      } catch {}
    }
    if (isNew) return router.replace(`/intro${to ? `?next=${encodeURIComponent(to)}` : ''}`);
    if (to) router.replace(to);
  }

  return (
    <div dir="rtl" style={st.app}>
      <main style={st.page} className="thv-page">
        {ready &&
          (profile ? (
            <Profile profile={profile} onChange={setProfile} />
          ) : mode === 'login' ? (
            <Login again={again} google={{ next, error: googleError }} onDone={signedIn} onSignup={() => setMode('signup')} />
          ) : (
            <SignUp google={{ next, error: googleError }} onDone={signedIn} onLogin={() => setMode('login')} />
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
        {mailProblem ? <p style={st.note}>לא נשלח קוד למייל: {mailProblem}</p> : null}
      </div>
    );
  return (
    <>
      <section style={st.hero}>
        <div style={{ display: 'flex', justifyContent: 'center', color: '#E8782A' }} aria-hidden="true"><Icon name="info" size={48} stroke={1.8} /></div>
        <h1 style={st.title}>{codeSent ? 'בדקו את המייל' : 'סיסמה חדשה'}</h1>
        {note ? <p style={st.sub}>{note}</p> : null}
        {codeSent ? (
          <p style={st.sub}>
            שלחנו קוד בן 6 ספרות אל
            <br />
            <b dir="ltr">{email}</b>
          </p>
        ) : mailProblem ? (
          <p style={st.note}>לא נשלח קוד למייל: {mailProblem}</p>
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
          {resent ? 'נשלח קוד חדש' : 'שליחת קוד חדש'}
        </button>
        <button type="button" style={st.switchLink} onClick={onBack}>→ חזרה</button>
      </form>
    </>
  );
}

// "המשך עם Google" – מוצג רק אם הכניסה עם Google הוגדרה בשרת (lib/google.js)
function GoogleButton({ next, error }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch('/api/auth/google?check=1')
      .then((r) => r.json())
      .then((j) => setOn(!!j.enabled))
      .catch(() => {});
  }, []);
  if (!on && !error) return null;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {error ? <p role="alert" style={{ ...st.error, textAlign: 'center' }}>{error}</p> : null}
      {on ? (
        <>
          <button
            type="button"
            style={{ ...st.google, opacity: busy ? 0.6 : 1 }}
            disabled={busy}
            onClick={() => {
              setBusy(true);
              window.location.href = `/api/auth/google?next=${encodeURIComponent(next || '/')}`;
            }}
          >
            {busy ? 'עוברים ל-Google...' : 'המשך עם Google'}
          </button>
          <div style={st.or}>
            <span style={st.orLine} />
            או עם אימייל
            <span style={st.orLine} />
          </div>
        </>
      ) : null}
    </div>
  );
}

function SignUp({ google, onDone, onLogin }) {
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
        <img src="/phoenix-pin-2.png" alt="" style={st.heroBird} />
        <h1 style={st.title}>הצטרפו ל-THV</h1>
        <p style={st.sub}>פרופיל אישי שמרכז את המטבעות, ההרפתקאות והמקומות שלכם – בכל מכשיר.</p>
      </section>
      <GoogleButton {...google} />
      <form onSubmit={submit} noValidate style={st.card} autoComplete="on">
        <div style={st.avatarPick}>
          <label htmlFor="suAvatar" style={{ ...st.avatar, ...(avatar ? { backgroundImage: `url(${thumb(avatar, 384)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : null), cursor: 'pointer' }}>
            {avatar ? null : <Icon name="camera" size={28} />}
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
        <p style={st.note}>נשלח לכם קוד למייל לאישור (רק בהרשמה) · מתחילים עם {START_COINS} מטבעות</p>
        <p style={st.note}>
          מה נשמר ולמה: <a href="/privacy" style={{ color: '#B4561B', fontWeight: 700 }}>מדיניות הפרטיות</a>
        </p>
        <button type="button" style={st.switchLink} onClick={onLogin}>כבר יש לי חשבון</button>
      </form>
    </>
  );
}

function Login({ again, google, onDone, onSignup }) {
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
        <img src="/phoenix-pin-2.png" alt="" style={st.heroBird} />
        <h1 style={st.title}>שמחים לראות אתכם שוב</h1>
        <p style={st.sub}>{again ? 'שדרגנו את האבטחה, אז צריך להתחבר שוב פעם אחת. המטבעות וההרפתקאות שלך שמורים.' : 'היכנסו עם האימייל או שם המשתמש, והסיסמה.'}</p>
      </section>
      <GoogleButton {...google} />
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
  const { admin } = useSite(); // איפוס המקומות – רק למנהל
  const router = useRouter();
  const [wallet, setWallet] = useState({ coins: 0, history: [] });
  const [visited, setVisited] = useState({});
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const [confirmOut, setConfirmOut] = useState(false);
  const [panel, setPanel] = useState(null); // חלון פתוח: fav / done / ach / me
  const closePanel = () => setPanel(null);
  const [allPlaces, setAllPlaces] = useState(null); // כל המקומות – לאחוז במפה
  useEffect(() => {
    fetch('/api/places?all=1')
      .then((r) => r.json())
      .then((d) => setAllPlaces(Array.isArray(d) ? d : d.places || []))
      .catch(() => {});
  }, []);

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
    const coins = () => setWallet(loadWallet());
    window.addEventListener('thv-coins', coins);
    return () => window.removeEventListener('thv-coins', coins);
  }, []);

  const places = Object.values(visited);
  const trips = wallet.history.filter((h) => h.tripId);
  const adventures = trips.length;

  const lvl = levelFor(adventures);
  const earnedAch = achievements.filter((a) => a.earnedAt);
  // הישגים לשורה: קודם שהושגו (האחרון קודם), ואז הקרובים להשגה
  const achRow = [...earnedAch.sort((a, b) => String(b.earnedAt).localeCompare(String(a.earnedAt))), ...achievements.filter((a) => !a.earnedAt).sort((a, b) => b.value / b.goal - a.value / a.goal)].slice(0, 4);
  const mapPct = allPlaces?.length ? Math.round((places.filter((p) => allPlaces.some((x) => x.id === p.id)).length / allPlaces.length) * 100) : null;

  return (
    <>
      {/* למעלה: שמיים וגבעות, תמונה עם טבעת הרמה, שם ורמה */}
      <section style={st.pHero}>
        <div style={st.sky} aria-hidden="true">
          <span style={{ ...st.hill, right: -30, width: 170, background: '#9BD27A' }} />
          <span style={{ ...st.hill, left: 30, width: 210, background: '#7CC35E' }} />
        </div>
        <button type="button" style={admin ? { ...st.gear, marginTop: 50 } : st.gear} aria-label="הגדרות וחשבון" onClick={() => setPanel('me')}>
          <Icon name="gear" size={22} />
        </button>
        <div style={{ ...st.ring, background: `conic-gradient(#E8782A 0 ${lvl.pct}%, #EADFD0 ${lvl.pct}% 100%)` }} aria-label={`רמה ${lvl.n}`}>
          <label
            htmlFor="pfAvatar"
            style={{ ...st.avatar, width: '100%', height: '100%', border: '3px solid #fff', boxSizing: 'border-box', background: '#FFF4EA', cursor: 'pointer', ...(profile.avatar ? { backgroundImage: `url(${thumb(profile.avatar, 384)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : null) }}
            title="החלפת תמונה"
          >
            {profile.avatar ? null : <span style={{ fontSize: 34, fontWeight: 800, color: '#B4561B' }}>{(profile.name || '?').trim().charAt(0)}</span>}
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
        </div>
        <div style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 2 }}>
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
              <button type="button" className="thv-hit" style={{ ...st.link, color: '#B4561B', textDecoration: 'underline' }} onClick={() => setEditing(true)}>עריכה</button>
            </h1>
          )}
          <p style={st.handle}>
            {profile.username ? <bdi dir="ltr">@{profile.username}</bdi> : null}
            {profile.username && profile.city?.name ? ' · ' : ''}
            {profile.city?.name || ''}
          </p>
          <span style={st.levelPill}>
            <Icon name="flag" size={15} /> רמה {lvl.n} · {lvl.name}
          </span>
          <small style={st.levelNext}>{lvl.next ? `עוד ${lvl.toNext} ${lvl.toNext === 1 ? 'הרפתקה' : 'הרפתקאות'} לרמה ${lvl.n + 1}` : 'הגעתם לרמה הכי גבוהה!'}</small>
        </div>
      </section>

      {/* המונים */}
      <section style={st.statGrid} aria-label="הנתונים שלי">
        <div style={st.statTile}>
          <small style={st.tileLbl}>מטבעות</small>
          <b style={{ ...st.tileNum, color: '#B4561B' }}>
            <img src="/coin.png" alt="" style={{ width: 20, height: 20, verticalAlign: '-2px' }} /> <bdi dir="ltr">{wallet.coins.toLocaleString('he-IL')}</bdi>
          </b>
        </div>
        <div style={st.statTile}>
          <small style={st.tileLbl}>הרפתקאות</small>
          <b style={st.tileNum}>{adventures}</b>
        </div>
        <div style={st.statTile}>
          <small style={st.tileLbl}>מקומות</small>
          <b style={st.tileNum}>{places.length}</b>
        </div>
        <button type="button" style={{ ...st.statTile, cursor: 'pointer', textAlign: 'right', fontFamily: 'inherit' }} onClick={() => setPanel('ach')}>
          <small style={st.tileLbl}>הישגים</small>
          <b style={st.tileNum}>
            <bdi dir="ltr">
              {earnedAch.length}/{achievements.length}
            </bdi>
          </b>
        </button>
      </section>

      {/* הרפתקאות שהמנהל שלח במיוחד אליי */}
      <PersonalList />

      {/* ההרפתקאות השמורות – כולן, ולפחות 3 משבצות */}
      <section style={{ display: 'grid', gap: 8 }}>
        <div style={st.rowHead}>
          <h2 style={st.h2}>ההרפתקאות השמורות</h2>
          <small style={st.tileLbl}>{saved.length || ''}</small>
        </div>
        <div style={st.slots}>
          {Array.from({ length: Math.max(3, saved.length) }, (_, i) => {
            const a = saved[i];
            if (!a)
              return (
                <button key={i} type="button" style={st.slotEmpty} onClick={() => router.push('/new')}>
                  <span style={{ fontSize: 22, lineHeight: 1 }}>+</span>
                  מקום פנוי
                </button>
              );
            return (
              <div key={a.key} style={st.slot}>
                <button type="button" style={st.slotOpen} onClick={() => router.push(a.href)}>
                  <span style={{ ...st.slotTop, background: SLOT_COLORS[i % SLOT_COLORS.length] }} aria-hidden="true">
                    <Icon name="route" size={24} />
                  </span>
                  <b style={st.slotTitle}>{a.title}</b>
                  <small style={st.slotMeta}>{a.stops ? `${a.stops} תחנות` : a.region || ''}</small>
                </button>
                <button
                  type="button"
                  style={st.slotX}
                  aria-label={`מחיקת ${a.title} מההרפתקאות השמורות`}
                  onClick={() => {
                    removeSaved(a.key);
                    setSaved(loadSaved());
                  }}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* הישגים – תגים עגולים */}
      <section style={{ display: 'grid', gap: 8 }}>
        <div style={st.rowHead}>
          <h2 style={st.h2}>הישגים</h2>
          <button type="button" className="thv-hit" style={st.moreLink} onClick={() => setPanel('ach')}>
            לכולם ›
          </button>
        </div>
        <div style={st.badges}>
          {achRow.map((a, i) => (
            <button key={a.id} type="button" style={st.badgeBtn} onClick={() => setPanel('ach')}>
              <span style={{ ...st.badgeCircle, ...(a.earnedAt ? { background: BADGE_COLORS[i % BADGE_COLORS.length][0], color: BADGE_COLORS[i % BADGE_COLORS.length][1] } : st.badgeLocked) }} aria-hidden="true">
                <Icon name={a.earnedAt ? achIcon(a.icon) : 'lock'} size={a.earnedAt ? 24 : 20} />
              </span>
              <small style={{ ...st.badgeLbl, color: a.earnedAt ? INK : MUTED }}>{a.earnedAt ? a.title : <bdi dir="ltr">{a.value}/{a.goal}</bdi>}</small>
            </button>
          ))}
        </div>
      </section>

      {/* המפה שלי */}
      <button type="button" style={st.mapCard} onClick={() => router.push('/map')}>
        <span style={st.mapIcon} aria-hidden="true">
          <Icon name="map" size={24} />
        </span>
        <span style={{ flex: 1, display: 'grid', gap: 5, textAlign: 'right' }}>
          <b style={{ fontSize: 15 }}>המפה שלי</b>
          <span style={st.mapBar}>
            <span style={{ ...st.mapFill, width: `${mapPct || 0}%` }} />
          </span>
        </span>
        <b style={{ color: '#2F8F3E', fontSize: 15 }}>{mapPct === null ? places.length : `${mapPct}%`}</b>
      </button>

      {/* עוד */}
      <nav style={st.menu} aria-label="עוד">
        {[
          ['/build', 'route', 'לבנות הרפתקה ממקומות שהייתי בהם'],
          ['/suggest', 'pin', 'להציע מקום חדש'],
          ['/tour?again=1', 'info', 'סיור היכרות עם האפליקציה'],
          ['fav', 'star', `מועדפים${favorites.length ? ` (${favorites.length})` : ''}`],
          ['done', 'trophy', `הרפתקאות שסיימתי${trips.length + quests.length ? ` (${trips.length + quests.length})` : ''}`],
          ['me', 'gear', 'הגדרות וחשבון'],
        ].map(([id, icon, label], i) => (
          <button key={id} type="button" style={{ ...st.menuRow, ...(i ? { borderTop: '1px solid #F1E9DE' } : null) }} onClick={() => (id[0] === '/' ? router.push(id) : setPanel(id))}>
            <span style={{ color: '#E8782A', display: 'flex' }}>
              <Icon name={icon} size={20} />
            </span>
            <span style={{ flex: 1 }}>{label}</span>
            <span style={{ color: MUTED }} aria-hidden="true">
              ‹
            </span>
          </button>
        ))}
      </nav>

      {panel === 'done' ? (
        <Sheet title="הרפתקאות שסיימתי" onClose={closePanel}>
      {quests.length ? (
        <>
          <h2 style={st.section}>מסעות שסיימתי</h2>
          <ul style={st.list} aria-label="מסעות שסיימתי">
            {quests.map((q) => (
              <li key={q.at} style={st.item}>
                <Icon name="gift" size={26} style={{ color: '#E8782A' }} />
                <span style={{ display: 'grid', gap: 2 }}>
                  <b style={st.itemTitle}>{q.title}</b>
                  <span style={st.itemDate}>{new Date(q.at).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })} · {q.places} מקומות</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {quests.length ? <h2 style={st.section}>הרפתקאות</h2> : null}
      {trips.length ? (
        <ul style={st.list}>
          {trips.map((h) => (
            <li key={h.tripId || h.date} style={st.item}>
              <div style={{ minWidth: 0 }}>
                <b style={st.itemTitle}>{h.reason}</b>
                <span style={st.itemDate}>{formatDate(h.date)}</span>
              </div>
              {h.amount ? <span style={st.plus} dir="ltr">+{h.amount}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <div style={st.card}>
          <p style={{ margin: 0, color: '#6B6157' }}>עוד לא סיימתם הרפתקה. כל הרפתקה שתסיימו תוסיף נקודות לפי התחנות שבה: ברגוע 20, קצת מזיעים 30, באים לעבוד 40.</p>
          <button type="button" style={st.primary} onClick={() => router.push('/new')}>יוצאים להרפתקה</button>
        </div>
      )}
        </Sheet>
      ) : null}

      {panel === 'fav' ? (
        <Sheet title="המועדפים שלי" onClose={closePanel}>
        {favorites.length ? (
          <>
      {favorites.length ? (
        <>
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
            <p style={{ margin: 0, color: '#6B6157' }}>עוד אין מועדפים. לוחצים על ♡ בעמוד של הרפתקה, והיא תופיע כאן.</p>
          </div>
        )}
        </Sheet>
      ) : null}

      {panel === 'ach' ? (
        <Sheet title="הישגים" onClose={closePanel}>
          <p style={st.heroSmall}>כל הישג שווה {ACHIEVEMENT_REWARD} מטבעות</p>
      <ul style={st.list} aria-label="הישגים">
        {achievements.map((a) => (
          <li key={a.id} style={{ ...st.item, opacity: a.earnedAt ? 1 : 0.92 }}>
            <span style={{ ...st.badge, filter: a.earnedAt ? 'none' : 'grayscale(1)', opacity: a.earnedAt ? 1 : 0.55 }} aria-hidden="true"><Icon name={a.earnedAt ? achIcon(a.icon) : 'lock'} size={22} /></span>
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
        </Sheet>
      ) : null}

      {panel === 'me' ? (
        <Sheet title="הגדרות וחשבון" onClose={closePanel}>
        <div style={st.card}>
          <p style={st.email} dir="ltr">{profile.email}</p>
          {profile.birthYear ? <p style={st.since}>גיל {ageFrom(profile.birthYear)}</p> : null}
          {profile.likes?.length ? <p style={st.since}>אוהב/ת: {profile.likes.join(', ')}</p> : null}
          <label style={{ ...st.since, display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={!profile.mapHidden} onChange={(e) => onChange(updateProfile({ mapHidden: !e.target.checked }))} />
            המפה שלי גלויה לכולם
            {profile.username && !profile.mapHidden ? (
              <a href={`/u/${profile.username}`} style={{ color: '#B4561B', fontWeight: 700 }}>
                (לצפייה)
              </a>
            ) : null}
          </label>
          <p style={st.since}>חבר/ה מאז {formatDate(profile.createdAt)}</p>
        </div>
        <div style={st.rows}>
          <button type="button" style={st.row} onClick={() => router.push('/privacy')}>
            <Icon name="lock" size={20} />
            <span style={{ flex: 1 }}>מדיניות פרטיות</span>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" style={st.row} onClick={() => setConfirmOut(true)}>
            <Icon name="walk" size={20} />
            <span style={{ flex: 1 }}>התנתקות</span>
          </button>
          {confirmOut ? (
            <Confirm
              icon="walk"
              title="בטוח שאתם רוצים להתנתק?"
              text="המטבעות והמקומות נשארים שמורים בחשבון."
              yes="כן, להתנתק"
              onYes={() => {
                logout();
                onChange(null);
              }}
              onNo={() => setConfirmOut(false)}
            />
          ) : null}
          {admin ? <ResetVisited /> : null}
          <DeleteAccount />
        </div>
        <a href="/admin" style={st.adminLink}>כניסת מנהל</a>
        </Sheet>
      ) : null}
    </>
  );
}

const SLOT_COLORS = ['#8CC7A1', '#E9B77E', '#9CC6E6'];
const BADGE_COLORS = [
  ['#FFE3C7', '#B4561B'],
  ['#DDF0D3', '#3B6D11'],
  ['#DCEFF8', '#185FA5'],
  ['#F3E1F4', '#8A3A8E'],
];

// חלון שעולה מלמטה
function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div style={st.sheetBack} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div style={st.sheet} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ flex: 1, fontSize: 19 }}>{title}</b>
          <button type="button" style={st.sheetX} onClick={onClose} aria-label="סגירה">
            ✕
          </button>
        </div>
        <div style={{ display: 'grid', gap: 12 }}>{children}</div>
      </div>
    </div>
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

const INK = '#1F2A33';
const MUTED = '#6B6157';
const LINE = '#E6DED2';
const card = { background: '#fff', border: `2px solid ${LINE}`, boxShadow: 'none', borderRadius: 22 };

const st = {
  pHero: { position: 'relative', display: 'grid', justifyItems: 'center', gap: 8, margin: '-22px -18px 0', paddingBottom: 4 },
  sky: { position: 'relative', width: '100%', height: 'calc(96px + env(safe-area-inset-top, 0px))', background: '#BFE3F2', overflow: 'hidden' },
  hill: { position: 'absolute', bottom: -34, height: 68, borderRadius: '50%' },
  gear: { position: 'absolute', top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 14, width: 44, height: 44, borderRadius: '50%', border: 0, background: '#fff', color: INK, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 8px rgba(31,42,51,.12)' },
  ring: { width: 100, height: 100, marginTop: -54, borderRadius: '50%', padding: 5, boxSizing: 'border-box', position: 'relative' },
  levelPill: { display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, background: '#FFF0DF', color: '#9A4A12', borderRadius: 999, padding: '5px 12px', fontSize: 14, fontWeight: 700 },
  levelNext: { fontSize: 12, color: MUTED },
  statGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 },
  statTile: { background: '#fff', borderRadius: 18, padding: '10px 14px', border: `1.5px solid ${LINE}`, display: 'grid', gap: 2 },
  tileLbl: { fontSize: 13, color: MUTED },
  tileNum: { fontSize: 24, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums' },
  rowHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' },
  h2: { margin: 0, fontSize: 18, fontWeight: 800, color: INK },
  moreLink: { background: 'none', border: 0, color: '#B4561B', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', padding: 0 },
  slots: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 },
  slot: { position: 'relative', background: '#fff', borderRadius: 18, border: `1.5px solid ${LINE}`, overflow: 'hidden' },
  slotOpen: { display: 'grid', width: '100%', padding: 0, border: 0, background: 'none', textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit', color: INK },
  slotTop: { height: 58, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' },
  slotTitle: { margin: '6px 8px 0', fontSize: 13, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 34 },
  slotMeta: { margin: '0 8px 8px', fontSize: 11, color: MUTED },
  slotX: { position: 'absolute', top: 0, left: 0, width: 44, height: 44, border: 0, background: 'none', color: '#3B1C05', fontSize: 14, fontWeight: 800, cursor: 'pointer' },
  slotEmpty: { borderRadius: 18, border: '1.5px dashed #D9C8B4', background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, color: '#B4561B', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', minHeight: 120 },
  badges: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 },
  badgeBtn: { background: 'none', border: 0, padding: 0, display: 'grid', justifyItems: 'center', gap: 4, cursor: 'pointer', fontFamily: 'inherit' },
  badgeCircle: { width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  badgeLocked: { background: '#EFEAE3', color: '#A99A8A', border: '1.5px dashed #D9C8B4', boxSizing: 'border-box' },
  badgeLbl: { fontSize: 11, lineHeight: 1.25, textAlign: 'center', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' },
  mapCard: { display: 'flex', alignItems: 'center', gap: 12, background: '#fff', borderRadius: 18, border: `1.5px solid ${LINE}`, padding: '10px 14px', cursor: 'pointer', fontFamily: 'inherit', color: INK, width: '100%' },
  mapIcon: { width: 46, height: 46, borderRadius: 14, background: '#DDF0D3', color: '#3B6D11', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' },
  mapBar: { height: 8, borderRadius: 99, background: '#EFE8DC', overflow: 'hidden', display: 'flex' },
  mapFill: { display: 'block', height: '100%', background: '#3FAE5A', borderRadius: 99 },
  menu: { background: '#fff', borderRadius: 18, border: `1.5px solid ${LINE}`, overflow: 'hidden' },
  menuRow: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '13px 14px', border: 0, background: 'none', fontSize: 15, color: INK, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'right' },
  sheetBack: { position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(31,42,51,.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '88dvh', overflowY: 'auto', background: '#FBF6EE', borderRadius: '24px 24px 0 0', padding: '16px 16px calc(24px + env(safe-area-inset-bottom, 0px))', display: 'grid', gap: 12, boxSizing: 'border-box', direction: 'rtl' },
  sheetX: { width: 34, height: 34, borderRadius: '50%', border: `1.5px solid ${LINE}`, background: '#fff', cursor: 'pointer', color: INK },
  heroCard: { borderRadius: 26, padding: '18px 16px 14px', background: '#fff', color: '#1F2A33', display: 'grid', gap: 14, border: '1.5px solid #E6DED2' },
  heroTop: { display: 'flex', alignItems: 'center', gap: 14 },
  handle: { margin: '2px 0 0', color: '#7A6E60', fontWeight: 700, fontSize: '0.9rem', textAlign: 'right' },
  heroSmall: { margin: '2px 0 0', fontSize: '0.85rem', opacity: 0.9 },
  heroStats: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  heroStat: { background: '#FBF8F3', color: '#1F2A33', borderRadius: 14, padding: '8px 4px', display: 'grid', justifyItems: 'center', gap: 0 },
  heroNum: { fontSize: '1.35rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 },
  heroLabel: { color: '#6B6157', fontSize: 12, fontWeight: 600 },
  tabs: { display: 'flex', gap: 6, overflowX: 'auto', padding: '2px 0', scrollbarWidth: 'none' },
  tab: { flex: '1 0 auto', border: '2px solid #e3e9ef', borderBottomWidth: 4, background: '#fff', borderRadius: 14, padding: '9px 10px', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33', whiteSpace: 'nowrap' },
  tabOn: { background: '#FFF0DF', borderColor: '#E8782A', color: '#A34A15' },
  google: { width: '100%', minHeight: 54, border: '1.5px solid #CFC6B8', borderRadius: 18, background: '#fff', color: '#1F2A33', fontWeight: 700, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit' },
  or: { display: 'flex', alignItems: 'center', gap: 10, color: MUTED, fontSize: 14 },
  orLine: { flex: 1, height: 1, background: '#E6DED2' },
  switchLink: { background: 'none', border: 0, minHeight: 44, padding: 8, color: '#B4561B', fontWeight: 600, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' },
  badge: { width: 44, height: 44, borderRadius: 14, background: '#FFF4EA', color: '#B4561B', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, flex: '0 0 auto' },
  bar: { height: 12, borderRadius: 999, background: '#F3E7D7', marginTop: 6, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999, background: 'linear-gradient(90deg,#FFC24A,#E8782A)' },
  favOpen: { flex: 1, minWidth: 0, background: 'none', border: 0, padding: 0, textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit', color: 'inherit' },
  favX: { width: 40, height: 40, borderRadius: '50%', border: '1px solid #F5C9CB', background: '#FFF0F0', color: '#E5484D', fontSize: 18, cursor: 'pointer', flex: '0 0 auto' },
  app: { minHeight: '100dvh', background: '#FBF8F3', color: INK, fontFamily: '"Rubik", "Heebo", "Assistant", system-ui, -apple-system, sans-serif' },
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
  primary: { marginTop: 6, width: '100%', padding: 16, fontSize: '1.1rem', fontWeight: 800, color: '#3B1C05', background: '#E8782A', border: 0, boxShadow: 'none', borderRadius: 18, cursor: 'pointer', fontFamily: 'inherit' },
  note: { margin: 0, fontSize: '0.8rem', color: MUTED, textAlign: 'center' },
  suggestWrap: { position: 'relative', height: 0 },
  suggest: { position: 'absolute', top: 4, left: 0, right: 0, zIndex: 5, display: 'grid', gap: 2, textAlign: 'start', background: '#fff', border: '2px solid #EE7A16', borderRadius: 12, padding: '10px 12px', boxShadow: '0 6px 18px rgba(20,33,43,.12)', cursor: 'pointer', font: 'inherit', color: INK },
  suggestTitle: { fontSize: '0.8rem', fontWeight: 700, color: '#B4561B' },
  suggestBody: { fontSize: '0.95rem', fontWeight: 700 },
  suggestEmail: { fontSize: '0.9rem', color: MUTED, textAlign: 'right' },
  head: { display: 'flex', alignItems: 'center', gap: 14 },
  avatar: { width: 76, height: 76, borderRadius: '50%', background: '#e6f1f8', border: '3px solid #fff', boxShadow: '0 0 0 2px #EE7A16', display: 'grid', placeItems: 'center', flex: '0 0 auto' },
  avatarImg: { width: 58, height: 58, objectFit: 'contain' },
  name: { margin: 0, fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.2 },
  link: { background: 'none', border: 0, color: '#B4561B', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'inherit' },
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
  adminLink: { justifySelf: 'center', color: '#6B6157', fontSize: 13, padding: 8, textDecoration: 'none' },
rows: { display: 'grid', gap: 8 },
  row: { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 52, padding: '0 14px', border: `1.5px solid ${LINE}`, borderRadius: 14, background: '#fff', color: INK, font: 'inherit', fontSize: 16, fontWeight: 700, textAlign: 'right', cursor: 'pointer', boxSizing: 'border-box' },
  two: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 },
  likes: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  like: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 6px', borderRadius: 12, border: `2px solid ${LINE}`, background: '#fff', font: 'inherit', fontWeight: 700, cursor: 'pointer', color: INK },
  likeOn: { borderColor: '#EE7A16', background: '#FFF0DF' },
  likeBox: { width: 18, height: 18, borderRadius: 5, border: '1.5px solid #9AA8BA', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 },
  likeBoxOn: { borderColor: '#EE7A16', background: '#EE7A16', color: '#3B1C05' },
  avatarPick: { display: 'grid', justifyItems: 'center', gap: 6, marginBottom: 4 },
  cityList: { position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, listStyle: 'none', margin: '4px 0 0', padding: 4, background: '#fff', border: `2px solid ${LINE}`, borderRadius: 12, boxShadow: '0 10px 24px rgba(20,33,61,.12)' },
  cityHit: { display: 'block', width: '100%', textAlign: 'right', background: 'none', border: 0, padding: '8px 10px', font: 'inherit', fontSize: 14, cursor: 'pointer', color: INK, borderRadius: 8 },
  pwShow: { position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: '#B4561B', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', padding: 6, minWidth: 44, minHeight: 44 },
  favLink: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: '#fff', border: '2px solid #e3e9ef', borderBottomWidth: 5, borderRadius: 18, padding: '14px 16px', fontWeight: 800, fontSize: 16, cursor: 'pointer', fontFamily: 'inherit', color: '#1F2A33', marginTop: 8 },
  srOnly: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' },
};

// איפוס כל המקומות שביקרתי בהם (גם במכשירים אחרים – דרך הסנכרון). המטבעות וההישגים נשארים
function ResetVisited() {
  const [ask, setAsk] = useState(false);
  const [done, setDone] = useState(false);
  if (done) return <p style={{ ...st.since, color: '#1C8B5A', fontWeight: 700 }}>המקומות שביקרתם בהם אופסו</p>;
  return ask ? (
    <div style={st.confirm}>
      <span>לאפס את כל המקומות שביקרתם בהם? המפה שלי תתרוקן, ואי אפשר לבטל. המטבעות וההישגים נשארים.</span>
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
    <button type="button" style={st.row} onClick={() => setAsk(true)}>
      <Icon name="map" size={20} />
      <span style={{ flex: 1 }}>איפוס המקומות שביקרתי בהם</span>
    </button>
  );
}

// חלונית "בטוח?" מעל ההגדרות. מצוירת ישר בגוף הדף, כדי שתכסה את כל המסך
function Confirm({ icon, title, text, yes, onYes, onNo, danger = false, busy = false, error = '' }) {
  return createPortal(
    <MessageBox
      icon={icon}
      title={title}
      label={title}
      actions={[
        { label: yes, onClick: onYes, danger, disabled: busy },
        { label: 'ביטול', onClick: onNo, soft: true, disabled: busy },
      ]}
    >
      <p style={MSG_TEXT}>{text}</p>
      {error ? (
        <p role="alert" style={{ ...MSG_TEXT, color: '#B42318', fontWeight: 700 }}>
          {error}
        </p>
      ) : null}
    </MessageBox>,
    document.body
  );
}

// מחיקת החשבון לצמיתות, אחרי אישור בחלונית
function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    const r = await deleteAccount();
    if (!r.error) return window.location.replace('/welcome?deleted=1');
    setError(r.error);
    setBusy(false);
  }
  return (
    <>
      <button type="button" style={{ ...st.row, color: '#B42318' }} onClick={() => setOpen(true)}>
        <Icon name="users" size={20} />
        <span style={{ flex: 1 }}>מחיקת חשבון</span>
      </button>
      {open ? (
        <Confirm
          icon="users"
          title="בטוח שאתם רוצים למחוק את החשבון?"
          text="יימחקו הפרופיל, המטבעות, המפה, ההרפתקאות, הפאזלים, הדירוגים והתמונות שהעליתם. הרפתקה קבוצתית שיצרתם תיסגר גם לחברים. אי אפשר לשחזר."
          yes={busy ? 'מוחקים...' : 'כן, למחוק לצמיתות'}
          danger
          busy={busy}
          error={error}
          onYes={remove}
          onNo={() => {
            setOpen(false);
            setError('');
          }}
        />
      ) : null}
    </>
  );
}
