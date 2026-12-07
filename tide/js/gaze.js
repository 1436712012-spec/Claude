// 涨潮之前 · 眼动：MediaPipe 人脸关键点 → 9 点校准 → 岭回归映射到屏幕
const TV = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const gaze = { ready: false, valid: false, closed: false, sx: 0, sy: 0, seen: -9, model: null, onBlink: null };
let fl = null, vid = null, lastVT = -1, closedAt = 0, skip = 0, fE = null, sampler = null, T = 0;

async function pull(url, size, cb) {
  const r = await fetch(url); if (!r.ok) throw new Error('下载失败 ' + r.status);
  const tot = +r.headers.get('content-length') || size, rd = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; cb(Math.min(1, got / tot)); }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

export async function startGaze(video, progress) {
  if (!window.isSecureContext || !navigator.mediaDevices) throw new Error('需要用 https 打开才能使用摄像头');
  let st;
  try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? '摄像头权限被拒绝了，请在浏览器的网站设置里允许后刷新' : `打不开摄像头（${e.name}）`); }
  vid = video; vid.srcObject = st; await vid.play();
  const v = await import(TV + '/vision_bundle.mjs');
  await pull(TV + '/wasm/vision_wasm_internal.wasm', 9.4e6, p => progress(p * .72));
  const buf = await pull(MODEL, 3.7e6, p => progress(.72 + p * .28));
  const fs = await v.FilesetResolver.forVisionTasks(TV + '/wasm');
  const o = d => ({ baseOptions: { modelAssetBuffer: buf.slice(), delegate: d }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  try { fl = await v.FaceLandmarker.createFromOptions(fs, o('GPU')); } catch (e) { fl = await v.FaceLandmarker.createFromOptions(fs, o('CPU')); }
  gaze.ready = true;
}

export function trackGaze(t) {
  T = t;
  if (!fl || vid.readyState < 2 || vid.currentTime === lastVT) return;
  lastVT = vid.currentTime;
  let r; try { r = fl.detectForVideo(vid, performance.now()); } catch (e) { return; }
  if (!r.faceLandmarks || !r.faceLandmarks.length || !r.faceBlendshapes.length) { if (T - gaze.seen > .5) gaze.valid = false; return; }
  gaze.seen = T;
  const b = {}; for (const c of r.faceBlendshapes[0].categories) b[c.categoryName] = c.score;
  const Lm = r.faceLandmarks[0], m = (r.facialTransformationMatrixes && r.facialTransformationMatrixes[0] && r.facialTransformationMatrixes[0].data) || new Array(16).fill(0);
  const closed = (b.eyeBlinkLeft + b.eyeBlinkRight) / 2 > .5;
  if (closed && !gaze.closed) { closedAt = T; gaze.onBlink && gaze.onBlink('close'); }
  if (!closed && gaze.closed) { skip = 3; gaze.onBlink && gaze.onBlink('open', T - closedAt); }
  gaze.closed = closed;
  if (closed) return;
  if (skip > 0) { skip--; return; }
  const eye = (a, bb, c) => {
    const A = Lm[a], B = Lm[bb], C = Lm[c], ex = B.x - A.x, ey = B.y - A.y, w2 = ex * ex + ey * ey || 1e-6;
    return [((C.x - A.x) * ex + (C.y - A.y) * ey) / w2, (C.y - (A.y + B.y) / 2) / Math.sqrt(w2)];
  };
  const e1 = Lm.length > 473 ? eye(33, 133, 468) : [0, 0], e2 = Lm.length > 473 ? eye(362, 263, 473) : [0, 0];
  const f = [
    (b.eyeLookOutLeft - b.eyeLookInLeft + b.eyeLookInRight - b.eyeLookOutRight) / 2,
    (b.eyeLookUpLeft + b.eyeLookUpRight - b.eyeLookDownLeft - b.eyeLookDownRight) / 2,
    (e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2,
    Math.atan2(m[8], m[10]), Math.atan2(-m[9], Math.hypot(m[8], m[10]))
  ];
  fE = fE ? fE.map((v, i) => v + (f[i] - v) * .35) : f;
  if (sampler) sampler(fE);
  if (gaze.model) {
    const p = predict(gaze.model, fE);
    gaze.sx = clamp(p.x, 0, innerWidth); gaze.sy = clamp(p.y, 0, innerHeight); gaze.valid = true;
  }
}

/* ---------- 回归 ---------- */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const k = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= k * A[i][c]; b[r] -= k * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
export function fit(S) {
  const d = S[0].f.length, N = S.length, mu = new Array(d).fill(0), sd = new Array(d).fill(0);
  for (const s of S) s.f.forEach((v, i) => mu[i] += v / N);
  for (const s of S) s.f.forEach((v, i) => sd[i] += (v - mu[i]) ** 2 / N);
  for (let i = 0; i < d; i++) sd[i] = Math.max(Math.sqrt(sd[i]), 1e-4);
  const Z = S.map(s => [1, ...s.f.map((v, i) => (v - mu[i]) / sd[i])]), lam = N * .02;
  const one = k => {
    const A = Array.from({ length: d + 1 }, () => new Array(d + 1).fill(0)), b = new Array(d + 1).fill(0);
    Z.forEach((z, r) => { const t = S[r][k]; for (let i = 0; i <= d; i++) { b[i] += z[i] * t; for (let j = 0; j <= d; j++) A[i][j] += z[i] * z[j]; } });
    for (let i = 1; i <= d; i++) A[i][i] += lam; return solve(A, b);
  };
  return { mu, sd, bx: one('x'), by: one('y') };
}
export function predict(M, f) {
  const z = [1, ...f.map((v, i) => (v - M.mu[i]) / M.sd[i])]; let x = 0, y = 0;
  z.forEach((v, i) => { x += v * M.bx[i]; y += v * M.by[i]; });
  return { x: x * innerWidth, y: y * innerHeight };
}

/* ---------- 9 点校准：天上依次睁开的眼睛 ---------- */
function almond(g, r, h) { g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -h * 2, r, 0); g.quadraticCurveTo(0, h * 2, -r, 0); g.closePath(); }
function drawEye(g, x, y, r, open, col) {
  g.save(); g.translate(x, y); const h = Math.max(.5, r * .5 * open);
  almond(g, r, h); g.fillStyle = '#fff'; g.fill(); g.save(); g.clip();
  g.fillStyle = col; g.beginPath(); g.arc(0, 0, r * .44, 0, TAU); g.fill();
  g.fillStyle = '#2b1d44'; g.beginPath(); g.arc(0, 0, r * .2, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-r * .13, -r * .13, r * .09, 0, TAU); g.fill(); g.restore();
  almond(g, r, h); g.strokeStyle = '#3a2a5c'; g.lineWidth = Math.max(1.5, r * .07); g.stroke();
  if (open > .6) { g.lineCap = 'round'; g.beginPath(); for (const s of [.25, .5, .75]) { const ex = r * (2 * s - 1), ey = -4 * h * s * (1 - s); g.moveTo(ex, ey); g.lineTo(ex * 1.18, ey - r * .22); } g.stroke(); }
  g.restore();
}
export function calibrate(cv, say) {
  return new Promise(resolve => {
    const g = cv.getContext('2d'), PTS = [[.5, .5], [.14, .2], [.5, .2], [.86, .2], [.86, .5], [.86, .8], [.5, .8], [.14, .8], [.14, .5]], STEP = 1.7, COLL = .8;
    let i = 0, t = 0, S = [], last = performance.now();
    gaze.model = null; gaze.valid = false;
    sampler = f => { if (t > STEP - COLL && i < PTS.length) S.push({ f: f.slice(), x: PTS[i][0], y: PTS[i][1] }); };
    const loop = now => {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(191,224,255,.86)'); gr.addColorStop(1, 'rgba(255,217,236,.86)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const seen = T - gaze.seen < .5;
      if (seen) t += dt;
      say(seen ? `校准：盯住睁开的那只眼睛 · ${Math.min(i + 1, PTS.length)}/${PTS.length}` : '看不到你的脸，把手机举到正前方');
      if (t >= STEP) {
        i++; t = 0;
        if (i >= PTS.length) {
          if (S.length < 60) { i = 0; S = []; }
          else { sampler = null; gaze.model = fit(S); g.clearRect(0, 0, W, H); resolve(); return; }
        }
      }
      const p = PTS[i], x = p[0] * W, y = p[1] * H, sc = Math.min(W, H) / 400 + .4;
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 40 * sc, 0, TAU); g.stroke();
      g.strokeStyle = '#ff7eb6'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, 40 * sc, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, t / STEP)); g.stroke();
      drawEye(g, x, y, 30 * sc, clamp(t / .3, .05, 1), '#ff7eb6');
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}
