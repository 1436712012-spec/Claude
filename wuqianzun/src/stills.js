import { createEngine } from './engine.js';

const qs = new URLSearchParams(location.search);
const W = +(qs.get('w') || 1920), H = Math.round(W / 2.39);
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
Object.assign(document.getElementById('wrap').style, { width: W + 'px', height: H + 'px' });
const engine = createEngine({ canvas, W, H, gs: +(qs.get('gs') || 1) });

// ---------- the reference moment: the column walks out of the light; the girl lifts the ice ----------
const GIRL = [4.86, 13.34], OM = [-1.425, 10.0];
const girl = {
  pose: {
    root: { pos: [GIRL[0], -0.045 * 0.76, GIRL[1]], yaw: -1.95, scale: 0.76 },
    rot: {
      pelvis: [0, -0.25, 0.03], spine: [-0.12, -0.22, 0.04], chest: [-0.12, -0.3, 0.05], neck: [0.02, 0.25, 0], head: [0.06, 0.32, 0],
      wristL: [0.1, 0, 0], wristR: [-0.5, 0, 0],
      hipL: [-0.42, 0, 0.06], kneeL: [0.32, 0, 0], ankleL: [0.1, 0, 0],
      hipR: [0.38, 0, -0.06], kneeR: [0.16, 0, 0], ankleR: [-0.54, 0, 0],
    },
    ik: { armR: { target: [-0.3, 1.86, -0.3], pole: [-0.9, 1.3, 0.1] }, armL: { target: [0.2, 1.36, 0.62], pole: [0.5, 0.8, 0.0] } },
  },
  opt: { headScale: 1.14, ice: { hand: 'R', half: [0.1, 0.075, 0.085], rot: [0.3, 0.5, 0.15] } },
};
const oldMan = {
  pose: {
    root: { pos: [OM[0], -0.03, OM[1]], yaw: 0.05, scale: 1.0 },
    rot: {
      spine: [0.12, 0, 0], chest: [0.2, 0.05, 0], neck: [0.12, 0, 0], head: [0.12, 0.55, 0],
      shoulderL: [-0.12, 0, 0.1], elbowL: [-0.45, 0, 0], shoulderR: [0.16, 0, -0.1], elbowR: [-0.35, 0, 0],
      hipL: [-0.3, 0, 0], kneeL: [0.16, 0, 0], ankleL: [0.14, 0, 0], hipR: [0.24, 0, 0], kneeR: [0.3, 0, 0], ankleR: [-0.54, 0, 0],
    },
  },
  opt: {},
};
const PRESET = +(qs.get('cam') || 0);
const cam = PRESET === 1 ? { fov: 26, pos: [4.0, 1.2, 16.6], look: [GIRL[0], 1.1, GIRL[1]] }
  : PRESET === 2 ? { fov: 22, pos: [-0.6, 1.45, 14.0], look: [OM[0], 1.15, OM[1]] }
  : { fov: 42, pos: [3.85, 1.02, 16.4], look: [1.6, 2.45, -3.6] };
const state = {
  cam, figs: [girl, oldMan], masks: [GIRL, OM],
  lamp: { pos: [-8, 22, -80], target: [0, 0, 10] },
  sunDir: [0.4, 0.55, -1.0], colFront: 10.8, aperture: 0.026,
};

let style = 3;
window.__march = async () => { const t0 = performance.now(); await engine.render({ ...state, style }); return Math.round(performance.now() - t0); };
window.__style = async (s) => {
  style = s; document.body.dataset.style = s;
  const t0 = performance.now(); await engine.render({ ...state, style: s }); return Math.round(performance.now() - t0);
};
window.__ready = true;
