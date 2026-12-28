'use client';

// הציפור במסך הראשי. במקום להחליף בין 20 תמונות (מה שנראה מקוטע), זו תמונה אחת
// שכל נקודה בה זזה במסלול חלק וסגור, ומצוירת מחדש בכל רענון של המסך.
// הקצב לא אחיד, כמו ציפור אמיתית (createFlight): נפנופים חזקים וחלשים, מהירים ואיטיים, ומדי פעם דאייה קצרה.
import { useEffect, useRef, useState } from 'react';
import { PATH } from '../lib/homeBirdPath';

const SRC = '/bird/home-bird.webp';
const IW = 720, IH = 492; // גודל התמונה
const W = 240, H = 164; // גודל על המסך
const PAD = 18; // שוליים סביב הציפור, כדי שכנף לא תיחתך כשהיא זזה הצידה
const CW = W + PAD * 2, CH = H + PAD * 2;
const BEAT = 0.833; // שניות לנפנוף רגיל
const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * k * (k * (k * 6 - 15) + 10); };

// איך עפים עכשיו: שלב הנפנוף (a), כמה הוא חזק (amp), איפה הציפור (x, y) וכמה היא נוטה (tilt).
// הכול משתנה בהדרגה, ולכן התנועה נשארת חלקה
function createFlight() {
  let t = Math.random() * 60; // כל כניסה למסך מתחילה ממקום אחר
  let a = 0, y = 0, vy = 0, clock = 0;
  let glideAt = 3 + Math.random() * 3, glideFor = 0.7;
  const GO = 0.55; // שניות להיכנס לדאייה ולצאת ממנה
  return function step(dt) {
    t += dt;
    clock += dt;
    const since = clock - glideAt;
    const glide = ease(since / GO) * (1 - ease((since - GO - glideFor) / GO)); // 0 = מנפנפים, 1 = דואים
    const push = since > GO + glideFor ? ease((since - GO - glideFor) / GO) * (1 - ease((since - GO * 2 - glideFor - 0.5) / 1.4)) : 0; // אחרי דאייה: כמה נפנופים חזקים כדי לעלות בחזרה
    if (since > GO * 2 + glideFor + 2) {
      glideAt = clock + 3.5 + Math.random() * 5;
      glideFor = 0.35 + Math.random() * 0.7;
    }
    const mood = 0.6 * Math.sin(t * 0.83) + 0.4 * Math.sin(t * 1.91 + 1.3); // לפעמים נמרצת, לפעמים רגועה
    const amp = (0.92 + 0.2 * mood + 0.2 * push) * (1 - 0.86 * glide);
    const speed = (1 + 0.17 * mood + 0.14 * Math.sin(t * 0.47 + 2) + 0.22 * push) * (1 - 0.55 * glide);
    a = (a + (dt / BEAT) * Math.PI * 2 * speed) % (Math.PI * 2);
    // בדאייה שוקעים קצת, ובנפנוף חזק עולים – עם תנופה, כמו קפיץ רך
    const want = 7 * glide - 7 * push - 2.5 * mood + 2.2 * Math.sin(t * 1.27);
    vy += ((want - y) * 9 - vy * 5.2) * dt;
    y += vy * dt;
    const x = 3.2 * Math.sin(t * 0.61) + 1.8 * Math.sin(t * 1.43 + 0.7);
    const vx = 3.2 * 0.61 * Math.cos(t * 0.61) + 1.8 * 1.43 * Math.cos(t * 1.43 + 0.7);
    return { a, amp, x, y, tilt: vx * 0.008 + 0.012 * Math.sin(t * 0.9 + 2) }; // נוטה לכיוון שאליו היא זזה
  };
}

function createBird(canvas, img) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const prog = gl.createProgram();
  const add = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  };
  add(gl.VERTEX_SHADER, 'attribute vec2 p,q;varying vec2 v;void main(){v=q;gl_Position=vec4(p,0.,1.);}');
  add(gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D m;varying vec2 v;void main(){gl_FragColor=texture2D(m,v);}');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const { gx, gy, m } = PATH;
  const n = (gx + 1) * (gy + 1), part = n * 2;
  const uv = new Float32Array(part), pos = new Float32Array(part), idx = [];
  for (let j = 0, k = 0; j <= gy; j++) for (let i = 0; i <= gx; i++, k++) {
    uv[k * 2] = i / gx;
    uv[k * 2 + 1] = j / gy;
    if (i < gx && j < gy) idx.push(k, k + 1, k + gx + 1, k + 1, k + gx + 2, k + gx + 1);
  }
  const attr = (name, data, use) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    const at = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  };
  attr('q', uv, gl.STATIC_DRAW);
  attr('p', pos, gl.DYNAMIC_DRAW); // נשאר מחובר, כי מעדכנים אותו בכל ציור
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.viewport(0, 0, canvas.width, canvas.height);

  return function draw({ a, amp, x, y, tilt }) {
    const c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(2 * a), s2 = Math.sin(2 * a);
    const ct = Math.cos(tilt), sn = Math.sin(tilt);
    const at = (i) => (m[i] + amp * (m[part + i] * c1 + m[2 * part + i] * s1 + m[3 * part + i] * c2 + m[4 * part + i] * s2)) / 10;
    for (let i = 0; i < part; i += 2) {
      // מיקום הנקודה ביחס למרכז הגוף, ואז נטייה והזזה
      const px = (uv[i] + at(i) / IW - 0.49) * W;
      const py = (uv[i + 1] + at(i + 1) / IH - 0.55) * H;
      pos[i] = ((PAD + 0.49 * W + px * ct - py * sn + x) / CW) * 2 - 1;
      pos[i + 1] = 1 - ((PAD + 0.55 * H + px * sn + py * ct + y) / CH) * 2;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
  };
}

export default function HomeBird() {
  const canvas = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined; // נשארת התמונה העומדת
    let alive = true;
    let raf = 0;
    const fly = createFlight();
    const cv = canvas.current;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(CW * dpr);
    cv.height = Math.round(CH * dpr);
    const img = new Image();
    const start = () => {
      const draw = createBird(cv, img);
      if (!draw) return; // בלי WebGL נשארת התמונה העומדת
      let last = 0;
      const tick = (now) => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
        last = now;
        draw(fly(dt));
      };
      draw(fly(0));
      setReady(true);
      raf = requestAnimationFrame(tick);
    };
    // הטלפון יכול לקחת את הזיכרון של הציור כשהאפליקציה ברקע
    const lost = (e) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      setReady(false);
    };
    const back = () => { if (alive) start(); };
    cv.addEventListener('webglcontextlost', lost);
    cv.addEventListener('webglcontextrestored', back);
    img.src = SRC;
    img.decode().then(back).catch(() => {});
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cv.removeEventListener('webglcontextlost', lost);
      cv.removeEventListener('webglcontextrestored', back);
    };
  }, []);

  return (
    <span style={{ position: 'relative', display: 'block', width: W, height: H }}>
      <img src={SRC} alt="" width={W} height={H} style={{ position: 'absolute', inset: 0, width: W, height: H, opacity: ready ? 0 : 1 }} />
      <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', left: -PAD, top: -PAD, width: CW, height: CH, maxWidth: 'none', pointerEvents: 'none', opacity: ready ? 1 : 0 }} />
    </span>
  );
}
