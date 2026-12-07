// 涨潮之前 · 游戏主循环：搜（记忆）· 打（住户 / 拍立得）· 撤（彩虹光柱）
import * as THREE from 'three';
import { buildWorld, heightAt } from './world.js';
import { gaze, startGaze, trackGaze, calibrate } from './gaze.js';

const $ = s => document.querySelector(s), TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- 渲染器 ---------- */
const cv = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
let PR = Math.min(devicePixelRatio || 1, 1.6); renderer.setPixelRatio(PR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, .1, 1400); camera.rotation.order = 'YXZ';
const world = buildWorld(scene);
let W = 1, H = 1;
function resize() {
  W = innerWidth; H = innerHeight; renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.fov = W < H ? 80 : 66; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- 记忆物品 ---------- */
const ITEMS = [
  { n: '褪色的拍立得', v: 60, c: 1, r: 0 }, { n: '生日蜡烛', v: 40, c: 1, r: 0 }, { n: '一罐玻璃弹珠', v: 75, c: 2, r: 0 },
  { n: '泳池小鸭', v: 90, c: 2, r: 0 }, { n: '磁带《夏天》', v: 120, c: 1, r: 1 }, { n: '旧发条兔子', v: 170, c: 2, r: 1 },
  { n: '没寄出的明信片', v: 150, c: 1, r: 1 }, { n: '夏令营徽章', v: 130, c: 1, r: 1 },
  { n: '外婆家的钥匙', v: 240, c: 1, r: 2 }, { n: '八音盒', v: 320, c: 3, r: 2 }, { n: '粉色转盘电话', v: 280, c: 3, r: 2 }
];
const RAR = ['#ffffff', '#7cc8ff', '#ffc94a'], CAP = 12;
function pickItem() {
  const w = ITEMS.map(i => [3, 1.6, .7][i.r]); let s = Math.random() * w.reduce((a, b) => a + b);
  for (let i = 0; i < ITEMS.length; i++) { s -= w[i]; if (s <= 0) return { ...ITEMS[i] }; }
  return { ...ITEMS[0] };
}

/* ---------- 住户 ---------- */
const MS = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .5, ...o });
function mkFlamingo() {
  const g = new THREE.Group(), pink = MS('#ff7fb0', { roughness: .35 }), dark = MS('#2b1d33'), leg = MS('#e0608f');
  const body = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 14), pink); body.scale.set(.75, .62, 1.15); body.position.y = 1.15;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.3, .4), new THREE.Vector3(0, 1.75, .6), new THREE.Vector3(0, 2.05, .22), new THREE.Vector3(0, 2.3, .42)]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .075, 8), pink);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), pink); head.position.set(0, 2.34, .48);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(.065, .3, 8), dark); beak.rotation.x = Math.PI / 2 + .6; beak.position.set(0, 2.27, .66);
  g.add(body, neck, head, beak);
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, 1, 6), leg); l.position.set(s * .1, .5, 0); g.add(l);
    const e = new THREE.Mesh(new THREE.SphereGeometry(.03, 6, 6), dark); e.position.set(s * .11, 2.38, .55); g.add(e);
  }
  return g;
}
function mkDuck() {
  const g = new THREE.Group(), y = MS('#ffd84a', { roughness: .22 }), o = MS('#ff9a3c', { roughness: .3 }), k = MS('#1d1530');
  const body = new THREE.Mesh(new THREE.SphereGeometry(.8, 22, 16), y); body.scale.set(1, .72, 1.25); body.position.y = .65;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.45, 18, 14), y); head.position.set(0, 1.45, .55);
  const beak = new THREE.Mesh(new THREE.SphereGeometry(.25, 14, 8), o); beak.scale.set(1, .35, 1.4); beak.position.set(0, 1.36, .98);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(.3, .6, 10), y); tail.rotation.x = -Math.PI / 2.6; tail.position.set(0, 1, -.95);
  g.add(body, head, beak, tail);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 8), k); e.position.set(s * .19, 1.58, .9); g.add(e); }
  return g;
}
function mkNeighbor() {
  const g = new THREE.Group(), skin = MS('#f4e6ea', { roughness: .28 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.3, 1.3, 6, 14), skin); body.position.y = 1.0;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .3, 8), skin); neck.position.y = 1.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.26, 18, 14), skin); head.scale.set(1, 1.15, 1); head.position.y = 2.25;
  g.add(body, neck, head);
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .95, 4, 8), skin); a.position.set(s * .4, 1.2, 0); a.rotation.z = s * .06; g.add(a); }
  return g;
}
const RT = {
  flamingo: { mk: mkFlamingo, sp: 3.4, h: 2.4, name: '火烈鸟' },
  duck: { mk: mkDuck, sp: 2.7, h: 1.9, name: '泳池鸭' },
  neighbor: { mk: mkNeighbor, sp: 4.4, h: 2.4, name: '无脸邻居' }
};
let residents = [];
function addRes(type, x, z, wake) {
  const g = RT[type].mk(); g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  scene.add(g);
  residents.push({ type, g, x, z, y: heightAt(x, z), h: RT[type].h, yaw: Math.random() * TAU, state: 'idle', wake: wake ?? rnd(50, 140), flash: 0, moving: false, obs: false, st: 0, ph: Math.random() * 6 });
}

/* ---------- 散落的记忆 ---------- */
const lootGeo = new THREE.OctahedronGeometry(.22, 0);
let loot = [];
function addLoot(x, z, item) {
  const col = RAR[item.r], g = new THREE.Group();
  const m = new THREE.Mesh(lootGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .7, roughness: .25 }));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.glow, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(1.7, 1.7, 1); g.add(m, s);
  const y = heightAt(x, z); g.position.set(x, y + .75, z); scene.add(g);
  loot.push({ x, z, y, g, m, item, gone: false, ph: Math.random() * 6 });
}

/* ---------- 声音 ---------- */
let AC = null, master = null;
function audioInit() {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); AC.resume();
    if (!master) { master = AC.createGain(); master.gain.value = .9; master.connect(AC.destination); }
  } catch (e) { AC = null; }
}
function tone(f, { v = .08, d = 1.2, type = 'sine', pan = 0, at = 0, glide = 0 } = {}) {
  if (!AC || !master) return;
  const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0004, t + d);
  o.connect(g);
  if (AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(master); } else g.connect(master);
  o.start(t); o.stop(t + d + .05);
}
function noise(d = .2, v = .2, f = 3000, q = 1) {
  if (!AC || !master) return;
  const b = AC.createBuffer(1, AC.sampleRate * d, AC.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length);
  const s = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = b; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = v;
  s.connect(bp); bp.connect(g); g.connect(master); s.start();
}
const LULL = [0, 4, 7, 9, 7, 4, 2, 4, 0, -3, 0, 2, 4, 2, 0, -5];
let mbI = 0, mbT = 0;
function musicBox(dt) {
  if (!AC) return; mbT -= dt; if (mbT > 0) return; mbT = .6;
  const prog = state === 'play' ? clamp(runT / 300, 0, 1) : 0, semi = LULL[mbI++ % LULL.length];
  const f = 880 * 2 ** (semi / 12) * (1 - .07 * prog) * (1 + Math.sin(T * 1.3) * .006 * prog);
  tone(f, { v: .03, d: 2 }); if (mbI % 4 === 1) tone(f / 2, { v: .018, d: 2.6, type: 'triangle' });
}
function stepSound(r, d) {
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw), dx = r.x - P.x, dz = r.z - P.z, l = Math.hypot(dx, dz) || 1;
  const pan = (dx * rx + dz * rz) / l, v = .13 * (1 - d / 26);
  if (r.type === 'duck') tone(760, { v, d: .16, glide: .55, pan });
  else if (r.type === 'flamingo') tone(2300, { v: v * .4, d: .05, type: 'square', pan });
  else tone(95, { v: v * 1.7, d: .26, pan });
}

/* ---------- 状态 ---------- */
let state = 'title', eyeMode = false, T = 0, runT = 0, L = .3, wave1 = false, wave2 = false, tipI = 0, aOpened = false;
const P = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, san: 3, film: 3, inv: [], hurtT: -9, drown: 0, bob: 0, ext: 0 };
const used = () => P.inv.reduce((s, i) => s + i.c, 0), worth = () => P.inv.reduce((s, i) => s + i.v, 0);
const levelAt = t => t <= 300 ? .3 + 6 * (t / 300) ** 1.3 : 6.3 + (t - 300) * .22;
function bank(add = 0) { let b = 0; try { b = +localStorage.getItem('tide-bank') || 0; if (add) { b += add; localStorage.setItem('tide-bank', b); } } catch (e) {} return b; }

function resetRun() {
  runT = 0; L = .3; wave1 = wave2 = false; tipI = 0; aOpened = false;
  Object.assign(P, { x: world.start.x, z: world.start.z, yaw: world.start.yaw, pitch: -.04, san: 3, film: 3, inv: [], hurtT: -9, drown: 0, bob: 0, ext: 0 });
  residents.forEach(r => scene.remove(r.g)); residents = [];
  const sp = [...world.spawns].sort(() => Math.random() - .5);
  ['neighbor', 'flamingo', 'duck', 'flamingo', 'duck', 'neighbor', 'flamingo'].forEach((t, i) => addRes(t, sp[i][0], sp[i][1]));
  loot.forEach(l => scene.remove(l.g)); loot = [];
  [...world.lootSpots].sort(() => Math.random() - .5).slice(0, 22).forEach(s => addLoot(s[0], s[1], pickItem()));
  for (const p of world.pillars) p.alpha = p.id === 'A' ? .07 : 1;
  sanUI(); bagUI();
}

/* ---------- 输入 ---------- */
const joy = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 }, look = { id: null, x: 0, y: 0 }, keys = {};
const joyEl = $('#joy');
function joyHome() { joyEl.style.transform = `translate(${Math.max(84, W * .16)}px,${H - 150}px)`; joyEl.firstElementChild.style.transform = ''; joyEl.classList.remove('on'); }
cv.addEventListener('pointerdown', e => {
  if (state !== 'play') return; audioInit(); $('#bag').hidden = true;
  if (e.pointerType !== 'mouse' && e.clientX < W * .45 && joy.id === null) {
    joy.id = e.pointerId; joy.x0 = e.clientX; joy.y0 = e.clientY; joy.dx = joy.dy = 0;
    joyEl.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; joyEl.classList.add('on');
  } else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId === joy.id) {
    let dx = e.clientX - joy.x0, dy = e.clientY - joy.y0; const l = Math.hypot(dx, dy), R = 52;
    if (l > R) { dx *= R / l; dy *= R / l; }
    joy.dx = dx / R; joy.dy = dy / R; joyEl.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
  } else if (e.pointerId === look.id) {
    const k = e.pointerType === 'mouse' ? .0042 : .0056;
    P.yaw -= (e.clientX - look.x) * k; P.pitch = clamp(P.pitch - (e.clientY - look.y) * k, -1.25, 1.1);
    look.x = e.clientX; look.y = e.clientY;
  }
});
const release = e => {
  if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; joyHome(); }
  if (e.pointerId === look.id) look.id = null;
};
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
addEventListener('keydown', e => {
  keys[e.code] = true; if (state !== 'play') return; audioInit();
  if (e.code === 'KeyE') pick(); if (e.code === 'KeyF') photo(); if (e.code === 'KeyB') toggleBag();
});
addEventListener('keyup', e => { keys[e.code] = false; });
$('#bPick').onclick = () => pick();
$('#bPhoto').onclick = () => { audioInit(); photo(); };
$('#bBag').onclick = () => toggleBag();

/* ---------- 玩家 ---------- */
function updatePlayer(dt) {
  let fx = joy.dx, fy = joy.dy;
  if (keys.KeyW || keys.ArrowUp) fy = -1; if (keys.KeyS || keys.ArrowDown) fy = 1;
  if (keys.KeyA || keys.ArrowLeft) fx = -1; if (keys.KeyD || keys.ArrowRight) fx = 1;
  const mag = Math.min(1, Math.hypot(fx, fy)), gy = heightAt(P.x, P.z), depth = L - gy;
  const sp = 4.6 * (depth > .4 ? clamp(1 - (depth - .4) * .45, .45, 1) : 1);
  if (mag > .06) {
    const s = Math.sin(P.yaw), c = Math.cos(P.yaw), mx = -s * -fy + c * fx, mz = -c * -fy - s * fx, ml = Math.hypot(mx, mz) || 1;
    P.x += mx / ml * mag * sp * dt; P.z += mz / ml * mag * sp * dt; P.bob += dt * mag * sp * 2;
  }
  for (const h of world.houses) {
    const hx = P.x - h.x, hz = P.z - h.z, d = Math.hypot(hx, hz), r = h.r + .3;
    if (d < r && d > .01) { P.x = h.x + hx / d * r; P.z = h.z + hz / d * r; }
  }
  const pr = Math.hypot(P.x, P.z); if (pr > 84) { P.x *= 84 / pr; P.z *= 84 / pr; }
  P.y = heightAt(P.x, P.z);
  const eye = P.y + 1.62 + Math.sin(P.bob) * .045;
  camera.position.set(P.x, eye, P.z); camera.rotation.set(P.pitch, P.yaw, 0); camera.updateMatrixWorld();
  const sub = L - (eye - .1);
  if (sub > 0) { if (P.drown === 0) toast('潮水没过头顶了，快往高处走！'); P.drown += dt; } else P.drown = Math.max(0, P.drown - dt * 1.5);
  $('#fxWater').style.opacity = sub > 0 ? .85 : depth > .4 ? clamp((depth - .4) * .25, 0, .25) : 0;
  if (P.drown > 3) endRun(false, '潮水淹过了头顶');
}

/* ---------- 住户：注视冻结 · 眨眼前跳 ---------- */
const tv = new THREE.Vector3(), tv2 = new THREE.Vector3();
const focalPx = () => H / 2 / Math.tan(camera.fov * Math.PI / 360);
const gazeR = () => Math.min(W, H) * .17 + 26;
function observed(r, d) {
  tv.set(r.x, r.y + r.h * .55, r.z).project(camera);
  if (tv.z > 1 || Math.abs(tv.x) > 1.08 || Math.abs(tv.y) > 1.08) return false;
  if (eyeMode) {
    if (!gaze.valid || gaze.closed) return false;
    const sx = (tv.x + 1) / 2 * W, sy = (1 - tv.y) / 2 * H;
    return Math.hypot(sx - gaze.sx, sy - gaze.sy) < gazeR() + r.h * .5 / Math.max(d, 1) * focalPx() * .6;
  }
  return Math.hypot(tv.x * camera.aspect, tv.y) < .42;
}
gaze.onBlink = ph => {
  if (ph !== 'close' || state !== 'play') return; let n = 0;
  for (const r of residents) {
    if (r.state !== 'hunt' || T < r.flash) continue;
    const dx = P.x - r.x, dz = P.z - r.z, d = Math.hypot(dx, dz), s = Math.min(.9, d - 1.3);
    if (d > 32 || s <= 0) continue; r.x += dx / d * s; r.z += dz / d * s; r.yaw = Math.atan2(dx, dz); n++;
  }
  if (n) noise(.12, .12, 5200, 4);
};
function updateRes(dt) {
  for (const r of residents) {
    const dx = P.x - r.x, dz = P.z - r.z, d = Math.hypot(dx, dz) || 1e-3;
    if (r.state === 'idle' && (d < 28 || runT > r.wake)) r.state = 'hunt';
    r.obs = observed(r, d);
    const frozen = r.obs || T < r.flash; r.moving = false;
    if (r.state === 'hunt' && !frozen) {
      const step = Math.min(d - .6, RT[r.type].sp * (d > 22 ? 1.35 : 1) * dt);
      if (step > 0) { r.x += dx / d * step; r.z += dz / d * step; r.moving = true; }
      r.yaw = Math.atan2(dx, dz);
      for (const h of world.houses) {
        const hx = r.x - h.x, hz = r.z - h.z, hd = Math.hypot(hx, hz);
        if (hd < h.r && hd > .01) { r.x = h.x + hx / hd * h.r; r.z = h.z + hz / hd * h.r; }
      }
    }
    const gy = heightAt(r.x, r.z); r.y = r.type === 'duck' ? Math.max(gy, L - .5) : gy;
    r.g.position.set(r.x, r.y, r.z); r.g.rotation.y = r.yaw;
    if (r.moving) { r.ph += dt * 9; r.g.rotation.z = Math.sin(r.ph) * .08; r.g.position.y += Math.abs(Math.sin(r.ph)) * .08; }
    else r.g.rotation.z = r.type === 'duck' && L > gy ? Math.sin(T * 1.5 + r.ph) * .05 : 0;
    if (r.moving && d < 26) { r.st -= dt; if (r.st <= 0) { r.st = .42; stepSound(r, d); } }
    if (d < 1.05 && T - P.hurtT > 2 && state === 'play') hurt(r);
  }
}
function hurt(r) {
  P.san--; P.hurtT = T; sanUI();
  const fx = $('#fxHurt'); fx.style.transition = 'none'; fx.style.opacity = 1; requestAnimationFrame(() => { fx.style.transition = 'opacity .8s'; fx.style.opacity = 0; });
  tone(520, { v: .14, d: .7, type: 'triangle', glide: .4 }); tone(530, { v: .1, d: .7, type: 'triangle', glide: .38 });
  if (P.inv.length) { const it = P.inv.splice((Math.random() * P.inv.length) | 0, 1)[0]; toast(`被${RT[r.type].name}吓了一跳，弄丢了「${it.n}」`); bagUI(); }
  else toast(`被${RT[r.type].name}吓了一跳`);
  const a = Math.random() * TAU; r.x = P.x + Math.cos(a) * 16; r.z = P.z + Math.sin(a) * 16; r.flash = T + 1.5;
  if (P.san <= 0) endRun(false, '被住户吓醒了');
}

/* ---------- 拍立得 ---------- */
function photo() {
  if (state !== 'play') return;
  if (P.film <= 0) { toast('胶片用完了'); return; }
  P.film--; filmUI();
  const fl = $('#fxFlash'); fl.style.transition = 'none'; fl.style.opacity = .95; requestAnimationFrame(() => { fl.style.transition = 'opacity .6s'; fl.style.opacity = 0; });
  noise(.09, .35, 2400, .7); tone(1800, { v: .05, d: .08, type: 'square', at: .05 });
  let best = null, bc = .36, n = 0;
  for (const r of residents) {
    const d = Math.hypot(r.x - P.x, r.z - P.z); if (d > 40) continue;
    tv.set(r.x, r.y + r.h * .55, r.z).project(camera);
    if (tv.z > 1 || Math.abs(tv.x) > 1 || Math.abs(tv.y) > 1) continue;
    r.flash = T + 4.5; n++;
    const c = Math.hypot(tv.x * camera.aspect, tv.y); if (c < bc && d < 24) { bc = c; best = r; }
  }
  if (best) {
    const it = { n: `异常照片 · ${RT[best.type].name}`, v: (190 + Math.random() * 140) | 0, c: 1, r: 2 };
    if (used() + 1 <= CAP) { P.inv.push(it); bagUI(); setTimeout(() => toast(`拍到了「${it.n}」`), 250); }
    else toast('拍到了，可是背包满了');
  } else toast(n ? `闪光定住了 ${n} 个住户` : '闪光照亮了空无一人的院子');
}

/* ---------- 拾取 / 背包 ---------- */
function nearestLoot() {
  let best = null, bd = 2.7; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  for (const l of loot) {
    if (l.gone) continue; const dx = l.x - P.x, dz = l.z - P.z, d = Math.hypot(dx, dz);
    if (d < bd && (d < 1.4 || (dx * fx + dz * fz) / d > .2)) { bd = d; best = l; }
  }
  return best;
}
function pick() {
  const l = nearestLoot(); if (!l || state !== 'play') return;
  if (used() + l.item.c > CAP) { toast('背包装不下了，点背包丢掉点东西'); return; }
  P.inv.push(l.item); l.gone = true; scene.remove(l.g); bagUI();
  const base = [660, 880, 1046][l.item.r]; tone(base, { v: .08, d: .5 }); tone(base * 1.5, { v: .06, d: .7, at: .08 });
  toast(`拾取「${l.item.n}」`);
}
function toggleBag() { const b = $('#bag'); b.hidden = !b.hidden; if (!b.hidden) bagUI(); }
function bagUI() {
  $('#bagTxt').textContent = `背包 ${used()}/${CAP} · ${worth()}`;
  const ul = $('#bagList'); ul.textContent = '';
  if (!P.inv.length) { const li = document.createElement('li'); li.textContent = '还是空的。发光的小晶体就是记忆。'; li.style.cursor = 'default'; ul.appendChild(li); return; }
  P.inv.forEach((it, i) => {
    const li = document.createElement('li'), dot = document.createElement('i'), n = document.createElement('span'), em = document.createElement('em');
    dot.style.background = RAR[it.r]; dot.style.boxShadow = '0 0 0 1px rgba(58,42,92,.25)';
    n.textContent = it.n; em.textContent = `${it.c} 格 · ${it.v}`;
    li.append(dot, n, em);
    li.onclick = () => { P.inv.splice(i, 1); addLoot(P.x - Math.sin(P.yaw) * 1.2, P.z - Math.cos(P.yaw) * 1.2, it); bagUI(); };
    ul.appendChild(li);
  });
}
function updateLoot(dt) {
  for (const l of loot) {
    if (l.gone) continue;
    if (L > l.y + .45) { l.gone = true; scene.remove(l.g); continue; }
    l.ph += dt; l.m.rotation.y += dt * 1.6; l.g.position.y = l.y + .75 + Math.sin(l.ph * 2) * .1;
  }
  const n = nearestLoot(), b = $('#bPick');
  if (n) { const t = `拾取 · ${n.item.n}（${n.item.c}格）`; if (b.textContent !== t) b.textContent = t; b.hidden = false; } else b.hidden = true;
}

/* ---------- 撤离点 ---------- */
function updatePillars(dt) {
  for (const p of world.pillars) {
    if (p.id === 'B') { p.open = L < p.y + .45; p.why = p.open ? '' : '已被淹没'; }
    else {
      p.open = runT > 75 && ((runT - 75) % 45) < 36;
      p.why = runT <= 75 ? `${Math.ceil(75 - runT)} 秒后出现` : p.open ? '' : '云遮住了太阳';
      if (p.open && !aOpened) { aOpened = true; toast('山顶出现了彩虹'); tone(1046, { v: .06, d: 1.4 }); tone(1318, { v: .05, d: 1.6, at: .12 }); }
    }
    p.alpha += ((p.open ? 1 : .07) - p.alpha) * Math.min(1, dt * 3);
  }
  const near = world.pillars.find(p => p.open && Math.hypot(P.x - p.x, P.z - p.z) < 2.9);
  if (near) { if (P.ext === 0) tone(523, { v: .05, d: 5, type: 'triangle', glide: 2 }); P.ext += dt; if (P.ext >= 5) endRun(true, '', near); }
  else P.ext = Math.max(0, P.ext - dt * 2);
  const on = P.ext > 0; $('#ext').hidden = !on; $('#extTxt').hidden = !on;
  if (on) $('#extArc').style.strokeDashoffset = 276.5 * (1 - P.ext / 5);
}
function marker(el, p) {
  const top = p.y + 5;
  tv.set(p.x, top, p.z).applyMatrix4(camera.matrixWorldInverse);
  const inFront = tv.z < 0; let x = 0, y = 0, edge = false;
  if (inFront) { tv2.set(p.x, top, p.z).project(camera); x = (tv2.x + 1) / 2 * W; y = (1 - tv2.y) / 2 * H; }
  const mx = 40, myT = 110, myB = 170;
  if (!inFront || x < mx || x > W - mx || y < myT || y > H - myB) {
    edge = true; let ax = tv.x, ay = -tv.y; if (!inFront) { ay = Math.abs(ay) + 1; }
    const k = Math.min((W / 2 - mx) / Math.max(Math.abs(ax), 1e-4), ((ay < 0 ? H / 2 - myT : H / 2 - myB)) / Math.max(Math.abs(ay), 1e-4));
    x = W / 2 + ax * k; y = H / 2 + ay * k;
    el.firstElementChild.style.transform = `rotate(${Math.atan2(ay, ax) * 180 / Math.PI + 90}deg)`;
  }
  el.classList.toggle('edge', edge); el.classList.toggle('off', !p.open);
  el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
  const d = Math.hypot(P.x - p.x, P.z - p.z) | 0, t = `${p.label} ${d}m${p.why ? ' · ' + p.why : ''}`;
  const sp = el.lastElementChild; if (sp.textContent !== t) sp.textContent = t;
}

/* ---------- 节奏：增援与提示 ---------- */
const TIPS = [[1, '潮水会在 5 分钟内淹没这里'], [6, () => eyeMode ? '盯住住户，它们就不敢动' : '把住户放在屏幕中间，它们就不敢动'],
  [12, '发光的小晶体是记忆，靠近就能拾取'], [19, () => eyeMode ? '别随便眨眼，它们会趁机往前跳' : '拍立得的闪光能定住视野里所有住户'], [27, '彩虹光柱是出口，站满 5 秒就能醒来']];
function pacing() {
  if (tipI < TIPS.length && runT > TIPS[tipI][0]) { const t = TIPS[tipI++][1]; toast(typeof t === 'function' ? t() : t); }
  if (!wave1 && runT > 110) { wave1 = true; const h = world.hillSpawns; addRes('neighbor', h[0][0], h[0][1], runT + 25); addRes('duck', h[1][0], h[1][1], runT + 25); toast('潮水把住户赶上了高处'); }
  if (!wave2 && runT > 190) { wave2 = true; const h = world.hillSpawns; addRes('flamingo', h[2][0], h[2][1], runT + 10); addRes('neighbor', h[3][0], h[3][1], runT + 10); toast('山顶附近又多了几个住户'); }
}

/* ---------- HUD ---------- */
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600); }
const EYE_OPEN = '<svg viewBox="0 0 24 14"><path d="M1 7Q12-3 23 7Q12 17 1 7Z" fill="#fff" stroke="#3a2a5c" stroke-width="1.6"/><circle cx="12" cy="7" r="3.4" fill="#ff7eb6"/><circle cx="12" cy="7" r="1.5" fill="#2b1d44"/></svg>';
const EYE_SHUT = '<svg viewBox="0 0 24 14"><path d="M1 6Q12 14 23 6" fill="none" stroke="#3a2a5c" stroke-width="1.8" stroke-linecap="round" opacity=".45"/></svg>';
function sanUI() { $('#san').innerHTML = [0, 1, 2].map(i => i < P.san ? EYE_OPEN : EYE_SHUT).join(''); }
function filmUI() { $('#filmN').textContent = P.film; $('#filmTxt').textContent = `胶片 ${P.film}`; }
let gzx = 0, gzy = 0;
function hud(dt) {
  const left = Math.max(0, 300 - runT), m = Math.floor(left / 60), s = Math.floor(left % 60);
  $('#tideT').textContent = runT < 300 ? `${m}:${String(s).padStart(2, '0')}` : '漫过';
  $('#tideFill').style.width = `${clamp((L - .3) / 6, 0, 1) * 100}%`;
  marker($('#mkA'), world.pillars[0]); marker($('#mkB'), world.pillars[1]);
  if (eyeMode) {
    const lost = !gaze.valid; $('#faceWarn').hidden = !lost; $('#gz').hidden = lost;
    gzx += (gaze.sx - gzx) * Math.min(1, dt * 18); gzy += (gaze.sy - gzy) * Math.min(1, dt * 18);
    $('#gz').style.transform = `translate(${gzx}px,${gzy}px)`; $('#gz').style.opacity = gaze.closed ? .2 : 1;
  }
}

/* ---------- 开局 / 结算 ---------- */
function startRun() {
  resetRun(); state = 'play';
  $('#title').hidden = true; $('#end').hidden = true; $('#hud').hidden = false; $('#bag').hidden = true;
  $('#gz').hidden = !eyeMode; $('#faceWarn').hidden = true; $('#cam').hidden = !eyeMode; joyHome(); filmUI();
}
function endRun(ok, reason, pillar) {
  if (state !== 'play') return; state = 'end';
  $('#hud').hidden = true; $('#fxWater').style.opacity = 0; joy.id = look.id = null; joy.dx = joy.dy = 0;
  const ul = $('#endList'); ul.textContent = ''; ul.classList.toggle('lost', !ok);
  for (const it of P.inv) { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = it.n; b.textContent = it.v; li.append(a, b); ul.appendChild(li); }
  const total = worth();
  if (ok) {
    const b = bank(total);
    $('#endH').textContent = '醒来了';
    $('#endSub').textContent = P.inv.length ? `你从${pillar.label}里醒来，带出了 ${P.inv.length} 段记忆。` : `你从${pillar.label}里醒来，可是手里空空的。`;
    $('#endTotal').textContent = `这次带出 ${total} · 累计 ${b}`;
    [0, 4, 7, 12].forEach((s, i) => tone(523 * 2 ** (s / 12), { v: .08, d: 1.6, at: i * .12 }));
  } else {
    $('#endH').textContent = '惊醒了';
    $('#endSub').textContent = `${reason}。这一局带进梦里的东西，都没能带出来。`;
    $('#endTotal').textContent = total ? `失去了 ${total}` : '';
    tone(330, { v: .1, d: 1.6, type: 'triangle', glide: .5 });
  }
  $('#end').hidden = false;
}
$('#again').onclick = () => { audioInit(); startRun(); };
$('#toTitle').onclick = () => { state = 'title'; $('#end').hidden = true; $('#title').hidden = false; $('#cam').hidden = true; titleBank(); };
function titleBank() { const b = bank(); $('#bankTxt').textContent = b ? `已经从梦里带出了 ${b} 的记忆` : ''; }
titleBank();

function setLoad(t, p) { $('#load').hidden = t == null; if (t != null) { $('#loadTxt').textContent = t; $('#loadBar').style.width = `${(p || 0) * 100}%`; } }
let busy = false;
$('#goEye').onclick = async () => {
  if (busy) return; busy = true; audioInit(); $('#err').textContent = '';
  try {
    if (!gaze.ready) { setLoad('正在打开前置摄像头…', 0); await startGaze($('#cam'), p => setLoad('正在下载视觉引擎和眼睛模型（只有第一次）', p)); }
  } catch (e) { setLoad(null); $('#err').textContent = `${e.message || e}。也可以先用手指模式玩。`; busy = false; return; }
  setLoad(null); eyeMode = true; $('#title').hidden = true; $('#cam').hidden = false;
  state = 'calib'; const c = $('#cal'), msg = $('#calMsg'); c.hidden = false; msg.hidden = false;
  await calibrate(c, t => { if (msg.textContent !== t) msg.textContent = t; });
  c.hidden = true; msg.hidden = true; busy = false; startRun();
};
$('#goTouch').onclick = () => { audioInit(); eyeMode = false; startRun(); };

/* ---------- 标题漫游镜头 ---------- */
let tourS = 6;
function titleCam(dt) {
  tourS += dt * 2.4;
  const a = world.tourAt(tourS), b = world.tourAt(tourS + 9), y = heightAt(a[0], a[1]) + 2.3;
  camera.position.set(a[0], y, a[1]);
  const yaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) + Math.sin(T * .25) * .35;
  camera.rotation.set(-.04 + Math.sin(T * .17) * .03, yaw, 0); camera.updateMatrixWorld();
}

/* ---------- 性能自适应 ---------- */
let pfT = 0, pfN = 0, pfStage = 0;
function perfAdapt(dt) {
  pfT += dt; pfN++; if (pfT < 4) return;
  const fps = pfN / pfT; pfT = 0; pfN = 0;
  if (fps < 34 && pfStage === 0) { pfStage = 1; PR = 1; renderer.setPixelRatio(PR); resize(); }
  else if (fps < 26 && pfStage === 1) { pfStage = 2; world.sun.castShadow = false; }
}

/* ---------- 主循环 ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
  if (gaze.ready && (state === 'calib' || (state === 'play' && eyeMode))) trackGaze(T);
  if (state === 'play') {
    runT += dt; L = levelAt(runT);
    updatePlayer(dt); if (state === 'play') updateRes(dt);
    if (state === 'play') { updateLoot(dt); updatePillars(dt); pacing(); hud(dt); }
  } else if (state === 'title' || state === 'calib') { titleCam(dt); L = .3 + Math.sin(T * .3) * .06; }
  musicBox(dt);
  world.update(T, dt, L, camera);
  renderer.render(scene, camera);
  perfAdapt(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__tide = { P, get residents() { return residents; }, get loot() { return loot; }, get state() { return state; }, set runT(v) { runT = v; }, get runT() { return runT; }, startRun, pick, photo, world, camera, keys, joy };
