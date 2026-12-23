import * as THREE from 'three';
import { HandLandmarker } from '@mediapipe/tasks-vision';
import { HandPuppet } from './puppet';
import { STYLES, makePerformance, makeReel, rng, type HandState } from './scenario';

const W = 640, H = 480;
const HAND = '/node_modules/@webxr-input-profiles/assets/dist/profiles/generic-hand/right.glb';

function room(seed: number, light: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!; const r = rng(seed * 7 + 1);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, `hsl(${30 + 30 * r()} 18% ${38 * light}%)`); bg.addColorStop(1, `hsl(${200 + 40 * r()} 14% ${24 * light}%)`);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.filter = 'blur(6px)';
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `hsla(${360 * r()} ${10 + 30 * r()}% ${20 + 45 * r()}% / .7)`;
    g.fillRect(W * r() - 40, H * r() * 0.8 - 40, 30 + 120 * r(), 30 + 160 * r());
  }
  // a person sitting in front of the camera
  g.filter = 'blur(2px)';
  g.fillStyle = '#4a5568'; g.beginPath(); g.ellipse(W / 2, H * 1.02, 190, 190, 0, 0, 7); g.fill();
  g.fillStyle = '#caa088'; g.beginPath(); g.ellipse(W / 2, H * 0.36, 58, 78, 0, 0, 7); g.fill();
  g.fillStyle = '#231a17'; g.beginPath(); g.ellipse(W / 2, H * 0.25, 64, 48, 0, 0, 7); g.fill();
  g.fillStyle = '#2a201d'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + s * 22, H * 0.35, 7, 4, 0, 0, 7); g.fill(); }
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function setup(styleIndex: number) {
  // indices 10+ play the gesture reel in the same style
  const style = STYLES[styleIndex % 10];
  const perf = styleIndex >= 10 ? makeReel(style) : makePerformance(style);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false); document.body.append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = room(style.seed, style.light);
  const cam = new THREE.PerspectiveCamera(45, W / H, 0.05, 5);
  scene.add(new THREE.HemisphereLight(0xfff2e0, 0x3a3f55, 1.6 * style.light));
  const key = new THREE.DirectionalLight(0xffffff, 2.2 * style.light); key.position.set(0.4, 0.9, 1); scene.add(key);
  const rim = new THREE.DirectionalLight(0xaac4ff, 0.8); rim.position.set(-1, 0.4, -0.6); scene.add(rim);
  const right = await new HandPuppet(false).load(HAND, style.skin);
  const left = await new HandPuppet(true).load(HAND, style.skin);
  scene.add(right.root, left.root);
  const put = (h: HandPuppet, s: HandState) => { h.setPose(s.pose); h.place(s.knuckle, s.dir, s.up); };
  const draw = (t: number) => { const s = perf.sample(t); put(right, s.right); put(left, s.left); renderer.render(scene, cam); return s; };
  return { perf, draw, renderer, canvas: renderer.domElement, scene, cam, right, left };
}

const w = window as any;
w.lab = {
  STYLES,
  async record(styleIndex: number, fps: number, from = 0, to = 1e9, thumbs: number[] = []) {
    const L = await setup(styleIndex);
    const lm = await HandLandmarker.createFromOptions(
      { wasmLoaderPath: '/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', wasmBinaryPath: '/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: '/assets/models/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    const frames: any[] = []; const shots: string[] = [];
    const n0 = Math.floor(from * fps), n1 = Math.min(Math.floor(to * fps), Math.floor(L.perf.duration * fps));
    let ms = 0;
    for (let i = n0; i < n1; i++) {
      const t = i / fps; const s = L.draw(t);
      const a = performance.now();
      const res = lm.detectForVideo(L.canvas, Math.round(t * 1000) + 1);
      ms += performance.now() - a;
      const q = (v: number) => Math.round(v * 1e5) / 1e5;
      frames.push({
        truth: s.truth,
        hands: res.landmarks.map((l, k) => ({
          side: res.handedness[k][0].categoryName, score: q(res.handedness[k][0].score),
          lm: l.flatMap((p) => [q(p.x), q(p.y), q(p.z)]), wl: res.worldLandmarks[k].flatMap((p) => [q(p.x), q(p.y), q(p.z)]),
        })),
      });
      if (thumbs.includes(i)) shots.push(L.canvas.toDataURL('image/jpeg', 0.9));
    }
    return { style: L.perf.style, fps, duration: L.perf.duration, fires: L.perf.fires, fists: L.perf.fists, frames, shots, msPerFrame: ms / Math.max(1, n1 - n0) };
  },
  /** real photographs: sanity check for landmarks, handedness and gesture labels */
  async photos(names: string[]) {
    const lm = await HandLandmarker.createFromOptions(
      { wasmLoaderPath: '/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', wasmBinaryPath: '/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: '/assets/models/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numHands: 2 });
    const out: any = {};
    for (const n of names) {
      const img = new Image(); img.src = n; await img.decode();
      const res = lm.detect(img);
      out[n] = { w: img.naturalWidth, h: img.naturalHeight, hands: res.landmarks.map((l, k) => ({ side: res.handedness[k][0].categoryName, score: res.handedness[k][0].score,
        lm: l.flatMap((p) => [p.x, p.y, p.z]), wl: res.worldLandmarks[k].flatMap((p) => [p.x, p.y, p.z]) })) };
    }
    return out;
  },
};
w.labReady = true;

/** Which finger-gun postures can the model actually see? Sweeps pitch / roll / yaw / thumb. */
w.lab.sweep = async (pitches: number[], rolls: number[], yaws: number[], conf = 0.4) => {
  const L = await setup(0);
  const mk = (mode: 'IMAGE' | 'VIDEO') => HandLandmarker.createFromOptions(
    { wasmLoaderPath: '/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', wasmBinaryPath: '/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm' },
    { baseOptions: { modelAssetPath: '/assets/models/hand_landmarker.task', delegate: 'CPU' }, runningMode: mode, numHands: 2, minHandDetectionConfidence: conf, minHandPresenceConfidence: conf, minTrackingConfidence: conf });
  const lm = await mk('IMAGE'); const out: any[] = [];
  const { POSES } = await import('./puppet');
  const shots: string[] = [];
  L.left.root.visible = false;
  for (const roll of rolls) for (const pitch of pitches) for (const yaw of yaws) for (const th of [1, 0]) {
    const pose = { ...POSES.gun, thumb: th };
    L.right.setPose(pose);
    const k = new THREE.Vector3(-0.1, -0.07, -0.45);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const up = new THREE.Vector3(Math.sin(roll), Math.cos(roll), -0.25 - Math.sin(pitch));
    L.right.place(k, dir, up);
    L.renderer.render(L.scene, L.cam);
    const res = lm.detect(L.canvas);
    if (yaw === yaws[0] && roll === rolls[0]) shots.push(L.canvas.toDataURL('image/jpeg', 0.8));
    out.push({ roll, pitch, yaw, th, hands: res.landmarks.map((l, i) => ({ side: res.handedness[i][0].categoryName, score: res.handedness[i][0].score,
      lm: l.flatMap((p) => [p.x, p.y, p.z]), wl: res.worldLandmarks[i].flatMap((p) => [p.x, p.y, p.z]) })) });
  }
  return { out, shots };
};

/** Re-render chosen moments with the recorded landmarks drawn on top. */
w.lab.overlay = async (styleIndex: number, times: number[], frames: any[], fps: number) => {
  const L = await setup(styleIndex); const c = document.createElement('canvas');
  const cw = 480, ch = 360, cols = Math.min(4, times.length); c.width = cw * cols; c.height = ch * Math.ceil(times.length / cols); const g = c.getContext('2d')!;
  times.forEach((t, k) => {
    const i = Math.round(t * fps); L.draw(i / fps); const ox = (k % cols) * cw, oy = Math.floor(k / cols) * ch;
    g.drawImage(L.canvas, ox, oy, cw, ch);
    for (const h of frames[i].hands) {
      g.strokeStyle = h.side === 'Right' ? '#ffd257' : '#59e1ff'; g.fillStyle = g.strokeStyle; g.lineWidth = 2;
      const P = (j: number) => [ox + h.lm[j * 3] * cw, oy + h.lm[j * 3 + 1] * ch] as const;
      for (const ch2 of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]) { g.beginPath(); ch2.forEach((j, n) => { const [x, y] = P(j); n ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
      for (let j = 0; j < 21; j++) { const [x, y] = P(j); g.beginPath(); g.arc(x, y, j === 4 || j === 8 ? 5 : 2.5, 0, 7); g.fill(); }
    }
    g.fillStyle = '#fff'; g.font = '16px monospace'; g.fillText(`${t.toFixed(2)}s aim ${frames[i].truth.aim.map((v: number) => v.toFixed(2))} thumb ${frames[i].truth.thumb.toFixed(1)}`, ox + 8, oy + 20);
  });
  return c.toDataURL('image/jpeg', 0.85);
};

/** Frame grabbing for film.mjs: a chosen player in front of the camera, one exact frame at a time. */
let staged: Awaited<ReturnType<typeof setup>> | null = null;
w.lab.stage = async (styleIndex: number) => { staged = await setup(styleIndex); return staged.perf.duration; };
w.lab.frames = (a: number, z: number, fps: number) => {
  const out: string[] = [];
  for (let i = a; i < z; i++) { staged!.draw(i / fps); out.push(staged!.canvas.toDataURL('image/jpeg', 0.94)); }
  return out;
};
