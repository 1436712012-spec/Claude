import * as THREE from 'three';
import { MARCH_VS, MARCH_FS } from './glsl/march.js';
import { QUAD_VS, BRIGHT_FS, BLUR_FS, STYLE_FS } from './glsl/styles.js';
import { solve, figurePrims, packFigures, batteryPos } from './rig.js';

const qs = new URLSearchParams(location.search);
const W = +(qs.get('w') || 1920), H = Math.round(W / 2.39);
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
Object.assign(document.getElementById('wrap').style, { width: W + 'px', height: H + 'px' });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.autoClear = false;

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function pass(fs, vs, uniforms) {
  const mat = new THREE.RawShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false });
  const sc = new THREE.Scene(); const m = new THREE.Mesh(tri, mat); m.frustumCulled = false; sc.add(m);
  return { mat, sc, u: uniforms };
}

// ---------- the moment: the column walks out of the light; the girl lifts the ice ----------
const GIRL = [4.86, 13.34], OM = [-1.425, 10.0];
const girlYaw = -1.95;
const girl = solve({
  root: { pos: [GIRL[0], -0.045 * 0.76, GIRL[1]], yaw: girlYaw, scale: 0.76 },
  rot: {
    pelvis: [0, -0.25, 0.03], spine: [-0.12, -0.22, 0.04], chest: [-0.12, -0.3, 0.05], neck: [0.02, 0.25, 0], head: [0.06, 0.32, 0],
    wristL: [0.1, 0, 0], wristR: [-0.5, 0, 0],
    hipL: [-0.42, 0, 0.06], kneeL: [0.32, 0, 0], ankleL: [0.1, 0, 0],
    hipR: [0.38, 0, -0.06], kneeR: [0.16, 0, 0], ankleR: [-0.54, 0, 0],
  },
  ik: {
    armR: { target: [-0.3, 1.86, -0.3], pole: [-0.9, 1.3, 0.1] },     // cocked back, ice above and behind the head
    armL: { target: [0.2, 1.36, 0.62], pole: [0.5, 0.8, 0.0] },       // pointing at him
  },
});
const oldMan = solve({
  root: { pos: [OM[0], -0.03, OM[1]], yaw: 0.05, scale: 1.0 },
  rot: {
    spine: [0.12, 0, 0], chest: [0.2, 0.05, 0], neck: [0.12, 0, 0], head: [0.12, 0.55, 0],
    shoulderL: [-0.12, 0, 0.1], elbowL: [-0.45, 0, 0], shoulderR: [0.16, 0, -0.1], elbowR: [-0.35, 0, 0],
    hipL: [-0.3, 0, 0], kneeL: [0.16, 0, 0], ankleL: [0.14, 0, 0],
    hipR: [0.24, 0, 0], kneeR: [0.3, 0, 0], ankleR: [-0.54, 0, 0],
  },
});
const figs = [
  { S: girl, prims: figurePrims(girl, { headScale: 1.14, ice: { hand: 'R', half: [0.1, 0.075, 0.085], rot: [0.3, 0.5, 0.15] } }) },
  { S: oldMan, prims: figurePrims(oldMan, {}) },
];
const pack = packFigures(figs);

const cam = new THREE.PerspectiveCamera(30, W / H, 0.05, 1000);
const PRESET = +(qs.get('cam') || 0);
if (PRESET === 1) { cam.fov = 26; cam.position.set(4.0, 1.2, 16.6); cam.lookAt(GIRL[0], 1.1, GIRL[1]); }
else if (PRESET === 2) { cam.fov = 22; cam.position.set(-0.6, 1.45, 14.0); cam.lookAt(OM[0], 1.15, OM[1]); }
else { cam.fov = 42; cam.position.set(3.85, 1.02, 16.4); cam.lookAt(1.6, 2.45, -3.6); }
cam.updateProjectionMatrix();
cam.updateMatrixWorld();
const camF = new THREE.Vector3(), camR = new THREE.Vector3(), camU = new THREE.Vector3();
cam.matrixWorld.extractBasis(camR, camU, camF); camF.negate();
const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));

const iceC = girl.P.handR.clone();
const sunDir = iceC.clone().add(new THREE.Vector3(-0.25, 0.75, 0)).sub(cam.position).normalize();
const lampPos = new THREE.Vector3(-8, 22, -80);
const lampDir = new THREE.Vector3(0, 0, 10).sub(lampPos).normalize();
const toUV = (p) => { const v = p.clone().sub(cam.position); const z = v.dot(camF); return new THREE.Vector2(v.dot(camR) / (z * tanH * (W / H)) * 0.5 + 0.5, v.dot(camU) / (z * tanH) * 0.5 + 0.5); };

const heads = [0, 1, 2, 3].map((i) => {
  const f = figs[i]; if (!f) return new THREE.Vector4(0, -100, 0, 0);
  const p = f.S.P.head; return new THREE.Vector4(p.x, p.y, p.z, 0);
});
const headF = [0, 1, 2, 3].map((i) => {
  const f = figs[i]; if (!f) return new THREE.Vector4(0, 0, 1, 0);
  const d = new THREE.Vector3(0, 0, 1).applyQuaternion(f.S.Q.head); return new THREE.Vector4(d.x, d.y, d.z, 0);
});
const batts = [0, 1, 2, 3].map((i) => {
  const f = figs[i]; if (!f) return new THREE.Vector4(0, 0, 0, 0);
  const p = batteryPos(f.S); return new THREE.Vector4(p.x, p.y, p.z, 0.3);
});
const far = new THREE.Vector4(9999, 9999, 0, 0);
const masks = [new THREE.Vector4(GIRL[0], GIRL[1]), new THREE.Vector4(OM[0], OM[1]), far, far, far, far];

const camU_ = { uCamPos: { value: cam.position }, uCamF: { value: camF }, uCamR: { value: camR }, uCamU: { value: camU }, uTanH: { value: tanH }, uAspect: { value: W / H } };
const march = pass(MARCH_FS, MARCH_VS, {
  ...camU_,
  uPrims: { value: pack.tex }, uNumFig: { value: pack.count }, uFigB: { value: pack.bounds }, uFigR: { value: pack.ranges },
  uHead: { value: heads }, uHeadF: { value: headF }, uBatt: { value: batts }, uMask: { value: masks },
  uLampPos: { value: lampPos }, uLampDir: { value: lampDir }, uLampCol: { value: new THREE.Vector3(0.82, 0.9, 1.0).multiplyScalar(1.0) },
  uSunDir: { value: sunDir }, uTime: { value: 0 }, uColFront: { value: 10.8 }, uSkyY: { value: 2.6 },
});

const GS = +(qs.get('gs') || 1), GW = Math.round(W * GS), GH = Math.round(H * GS);
const rtG = new THREE.WebGLRenderTarget(GW, GH, { count: 2, type: THREE.FloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
const q = (d) => new THREE.WebGLRenderTarget(Math.round(W / d), Math.round(H / d), { type: THREE.HalfFloatType, depthBuffer: false });
const rtB1 = q(4), rtB2 = q(4), rtC1 = q(16), rtC2 = q(16);
const bright = pass(BRIGHT_FS, QUAD_VS, { uG0: { value: null }, uTexel: { value: new THREE.Vector2(1 / GW, 1 / GH) }, uThr: { value: 0.8 } });
const blur = pass(BLUR_FS, QUAD_VS, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
const style = pass(STYLE_FS, QUAD_VS, {
  ...camU_, uG0: { value: null }, uG1: { value: null }, uBloomA: { value: rtB1.texture }, uBloomB: { value: rtC1.texture },
  uRes: { value: new THREE.Vector2(W, H) }, uStyle: { value: 1 }, uTime: { value: 0 },
  uLampUV: { value: toUV(lampPos) }, uSunUV: { value: toUV(cam.position.clone().add(sunDir.clone().multiplyScalar(100))) },
  uFocus: { value: cam.position.distanceTo(girl.P.chest) }, uAperture: { value: 0.026 }, uDense: { value: 0.04 },
});

const gl = renderer.getContext();
const sync = () => { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
const tick = () => new Promise((r) => setTimeout(r, 0));

async function tiled(p, target, tilesX = 8, tilesY = 4) {
  const TW = target ? target.width : W, TH = target ? target.height : H;
  const tw = Math.ceil(TW / tilesX), th = Math.ceil(TH / tilesY);
  for (let ty = 0; ty < tilesY; ty++) for (let tx = 0; tx < tilesX; tx++) {
    if (target) { target.scissor.set(tx * tw, ty * th, tw, th); target.scissorTest = true; renderer.setRenderTarget(target); }
    else { renderer.setRenderTarget(null); renderer.setScissor(tx * tw, ty * th, tw, th); renderer.setScissorTest(true); }
    renderer.render(p.sc, ortho);
    if (target) { const f = new Float32Array(4); renderer.readRenderTargetPixels(target, tx * tw, ty * th, 1, 1, f); } else sync();
    await tick();
  }
  if (target) target.scissorTest = false; else renderer.setScissorTest(false);
}
function run(p, target) { renderer.setRenderTarget(target); renderer.render(p.sc, ortho); }

let gDone = false;
window.__march = async () => {
  const t0 = performance.now();
  await tiled(march, rtG);
  bright.u.uG0.value = rtG.textures[0];
  run(bright, rtB1);
  for (const [a, b, d] of [[rtB1, rtB2, 1], [rtB2, rtB1, 0]]) { blur.u.uSrc.value = a.texture; blur.u.uDir.value.set(d ? 1.5 / a.width : 0, d ? 0 : 1.5 / a.height); run(blur, b); }
  blur.u.uSrc.value = rtB1.texture; blur.u.uDir.value.set(0, 0); run(blur, rtC1);
  for (const [a, b, d] of [[rtC1, rtC2, 1], [rtC2, rtC1, 0]]) { blur.u.uSrc.value = a.texture; blur.u.uDir.value.set(d ? 1.5 / a.width : 0, d ? 0 : 1.5 / a.height); run(blur, b); }
  gDone = true;
  return Math.round(performance.now() - t0);
};
window.__style = async (s) => {
  if (!gDone) await window.__march();
  const t0 = performance.now();
  style.u.uG0.value = rtG.textures[0]; style.u.uG1.value = rtG.textures[1]; style.u.uStyle.value = s;
  document.body.dataset.style = s;
  renderer.setRenderTarget(null); renderer.clear();
  await tiled(style, null, 4, 2);
  return Math.round(performance.now() - t0);
};
window.__ready = true;
