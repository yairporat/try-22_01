'use client';

// הציפור במסך הראשי. במקום להחליף בין 20 תמונות (מה שנראה מקוטע), זו תמונה אחת
// שכל נקודה בה זזה במסלול חלק וסגור, ומצוירת מחדש בכל רענון של המסך.
import { useEffect, useRef, useState } from 'react';
import { PATH } from '../lib/homeBirdPath';

const SRC = '/bird/home-bird.webp';
const IW = 720, IH = 492; // גודל התמונה
const W = 240, H = 164; // גודל על המסך
const BEAT = 0.833, HOVER = 2.4; // שניות לנפנוף, ושניות לריחוף למעלה ולמטה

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

  return function draw(sec) {
    const a = (sec / BEAT) * Math.PI * 2;
    const c1 = Math.cos(a), s1 = Math.sin(a), c2 = Math.cos(2 * a), s2 = Math.sin(2 * a);
    const up = -1.5 + 3.5 * Math.cos((sec / HOVER) * Math.PI * 2);
    for (let i = 0; i < part; i++) {
      const d = (m[i] + m[part + i] * c1 + m[2 * part + i] * s1 + m[3 * part + i] * c2 + m[4 * part + i] * s2) / 10;
      if (i % 2) pos[i] = 1 - 2 * (uv[i] + d / IH + up / H);
      else pos[i] = 2 * (uv[i] + d / IW) - 1;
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
    let sec = 0;
    const cv = canvas.current;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const img = new Image();
    const start = () => {
      const draw = createBird(cv, img);
      if (!draw) return; // בלי WebGL נשארת התמונה העומדת
      let last = 0;
      const tick = (now) => {
        raf = requestAnimationFrame(tick);
        sec += Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
        last = now;
        draw(sec);
      };
      draw(sec);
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
      <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: W, height: H, opacity: ready ? 1 : 0 }} />
    </span>
  );
}
