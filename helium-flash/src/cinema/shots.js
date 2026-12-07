import * as THREE from 'three';
import { G } from '../core/G.js';
import { clamp, lerp, seg, sm, ease, easeOut, noise1, fieldHeat } from '../core/util.js';
import { OLD_MAN_FIELD, OLD_SLOT, NARRATOR_POV, NARRATOR_S4, GIRL_POS, OLD_ROW } from '../actors/crowds.js';

// ---------------------------------------------------------------------------------------------
// The director. Every frame of the 120-second film is a pure function of t.
// ---------------------------------------------------------------------------------------------
export const DURATION = 120;
export const frontZ2 = (t) => -180 + (t - 16) * 1.3;
export const FLASH_T = 78;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const vl = (a, b, k) => a.clone().lerp(b, k);
const C = (r, g, b) => new THREE.Color(r, g, b);

function setCam(W, pos, target, fov, { near = 0.1, shake = 0, t = 0, roll = 0 } = {}) {
  const cam = W.camera;
  cam.position.copy(pos);
  if (shake > 0) cam.position.add(V(noise1(t * 7.1) * shake, noise1(t * 6.3 + 9) * shake, noise1(t * 5.7 + 3) * shake));
  cam.up.set(Math.sin(roll), Math.cos(roll), 0);
  cam.lookAt(target);
  cam.fov = fov; cam.near = near; cam.far = 5000;
  cam.updateProjectionMatrix();
}

function defaults(W, t) {
  const U = W.post.U, B = W.post.bloom;
  G.uTime.value = t;
  G.uHeatClock.value = seg(t, 60.8, 72.2);
  G.uWarm.value = 1;
  G.uThermal.value = 0;
  G.uKeyColor.value.setRGB(0, 0, 0);
  G.uFrostAll.value = 0;
  const flash = t >= FLASH_T;
  const soft = sm(t, 96.5, 101);
  G.uAtmos.value = sm(t, 96.5, 101.5);
  G.uAurora.value = sm(t, 99.5, 103.5);
  G.uMelt.value = seg(t, 90, 100);
  G.uCrackFront.value = t >= 93 ? (t - 93) * 330 : -1;
  if (!flash) {
    G.uSunColor.value.setRGB(0.42, 0.52, 0.78); G.uSunInt.value = 0.32;
    G.uAmbSky.value.setRGB(0.05, 0.07, 0.11); G.uAmbGround.value.setRGB(0.028, 0.032, 0.042);
    G.uFogColor.value.setRGB(0.012, 0.016, 0.026); G.uFogDensity.value = 0.0011;
    G.uStars.value = 1; G.uSunCore.value = 1; G.uSunGlare.value = 0; G.uShadow.value = 0;
  } else {
    G.uSunColor.value.copy(C(1.0, 0.95, 0.86).lerp(C(1.0, 0.9, 0.78), soft));
    G.uSunInt.value = lerp(7.5, 4.6, soft);
    G.uAmbSky.value.copy(C(0.16, 0.17, 0.2).lerp(C(0.42, 0.56, 0.82), G.uAtmos.value));
    G.uAmbGround.value.copy(C(0.12, 0.12, 0.13).lerp(C(0.3, 0.32, 0.34), G.uAtmos.value));
    G.uFogColor.value.copy(C(0.06, 0.06, 0.07).lerp(C(0.62, 0.74, 0.9), G.uAtmos.value));
    G.uFogDensity.value = lerp(0.0009, 0.0016, G.uAtmos.value);
    G.uStars.value = 0; G.uSunCore.value = 0; G.uSunGlare.value = lerp(1.0, 0.34, soft); G.uShadow.value = 0.5;
  }
  // grade: cold monochrome before, colour blooms after
  U.uExposure.value = flash ? lerp(0.3, 0.36, soft) : 1.3;
  U.uSat.value = flash ? lerp(0.3, 1.18, sm(t, 88, 103)) : 0.24;
  U.uTint.value.set(0.86, 0.96, 1.1);
  if (flash) U.uTint.value.lerp(new THREE.Vector3(1.04, 1.0, 0.96), sm(t, 84, 100));
  U.uContrast.value = 1.1; U.uLift.value = 0; U.uWhite.value = 0; U.uDevelopOn.value = 0; U.uDevelop.value = 1;
  U.uSharpen.value = flash ? 0.35 * (1 - sm(t, 98, 106)) : 0;
  U.uGrain.value = 0.035; U.uVignette.value = 0.55; U.uCA.value = flash ? 0.0 : 0.4; U.uPOV.value = 0; U.uThermalLook.value = 0;
  U.uFade.value = 1; U.uScan.value = -1; U.uShake.value.set(0, 0); U.uTime.value = t;
  B.strength = flash ? 0.4 : 0.62; B.radius = flash ? 0.3 : 0.22; B.threshold = flash ? 5.5 : 1.1;
  // visibility
  const w = W.world;
  for (const k of ['field', 'fieldShadow', 'column', 'lining', 'row', 'shore']) w.crowds[k].visible = false;
  w.bunker.group.visible = false; w.proj.mesh.visible = false; w.doorFog.visible = false; w.subl.visible = false;
  w.hand.group.visible = false; w.hand.batt.visible = false; w.ice.block.visible = false; w.ice.shards.visible = false;
  for (const h of Object.values(w.heroes)) h.hide();
  w.subl.material.uniforms.uI.value = sm(t, 90, 92.5) * lerp(1, 0.55, sm(t, 101, 110));
}

function showField(W, t, shadows = true) {
  const c = W.world.crowds;
  c.field.visible = true; c.fieldShadow.visible = shadows && t >= FLASH_T; c.shore.visible = true;
  c.field.material.uniforms.uBattGroup.value = 0;
  const old = W.world.heroes.old;
  const r = c.field.userData.radialOf(OLD_MAN_FIELD.x, OLD_MAN_FIELD.z);
  const fh = fieldHeat(G.uHeatClock.value, r, 0.37);
  old.set({ pos: OLD_MAN_FIELD, rotY: Math.PI, heat: fh.heat, frost: fh.frost, batt: 0, battGone: true, crack: 1, frostIn: 0.3 + 0.7 * fh.frost, visorFrost: fh.frost * 0.55, faceFrost: fh.frost, shadow: t >= FLASH_T });
}

const SHOTS = [
  // 0 — black, three lines of context
  { a: 0, b: 8, f(W, t) { W.post.U.uFade.value = 0; setCam(W, V(0, 2, 0), V(0, 2, 10), 40); } },

  // 1 — the sealed door of the control centre opens
  { a: 8, b: 16, f(W, t, lt) {
    const w = W.world, o = ease(seg(t, 8.8, 13.6));
    w.bunker.group.visible = true; w.bunker.setOpen(o); w.bunker.setLights(1.0);
    G.uKeyPos.value.set(0, 9, -318); G.uKeyColor.value.setRGB(0.55, 0.68, 0.9).multiplyScalar(0.2 + 3.5 * o);
    w.crowds.column.visible = true; w.crowds.column.userData.layout(-304 + Math.max(0, t - 12) * 1.45);
    w.crowds.column.material.uniforms.uWalkTime.value = t;
    w.crowds.lining.visible = true; w.crowds.shore.visible = true;
    w.doorFog.visible = true; w.doorFog.material.uniforms.uI.value = o * 0.22;
    const k = ease(lt / 8);
    setCam(W, vl(V(7, 0.9, -262), V(5.2, 1.05, -270), k), vl(V(0, 9.5, -300), V(0, 7.2, -300), k), 36, { near: 0.2, shake: 0.03 * o * (1 - o) * 4, t });
    W.post.U.uFade.value = sm(t, 8, 9.4);
    W.post.bloom.strength = 0.45; W.post.bloom.threshold = 1.6; W.post.U.uExposure.value = 1.15;
  } },

  // 2 — the gauntlet: crowds, thrown ice and stone
  { a: 16, b: 28, f(W, t, lt) {
    const w = W.world, fz = frontZ2(t);
    w.bunker.group.visible = true; w.bunker.setOpen(1); w.bunker.setLights(0.8);
    w.crowds.column.visible = true; w.crowds.column.userData.layout(fz); w.crowds.column.material.uniforms.uWalkTime.value = t;
    w.crowds.lining.visible = true; w.crowds.shore.visible = true;
    w.proj.mesh.visible = true; w.proj.update(t);
    if (t < 21) {
      const z = -232 + (t - 16) * 1.3;
      G.uKeyPos.value.set(10, 16, z + 14); G.uKeyColor.value.setRGB(0.5, 0.6, 0.82).multiplyScalar(0.8);
      setCam(W, V(-8.8, 2.3, z), V(1.5, 1.3, z + 8), 40, { near: 0.1, shake: 0.035, t });
    } else if (t < 24.5) {
      const z = -205 + (t - 21) * 1.3;
      G.uKeyPos.value.set(8, 10, z + 10); G.uKeyColor.value.setRGB(0.5, 0.6, 0.82).multiplyScalar(0.45);
      setCam(W, V(-3.7, 0.42, z), V(-0.5, 0.45, z + 7), 52, { near: 0.05, shake: 0.02, t });
    } else {
      const k = ease(seg(t, 24.5, 28));
      G.uKeyPos.value.set(0, 30, -230); G.uKeyColor.value.setRGB(0.5, 0.6, 0.82).multiplyScalar(2.5);
      setCam(W, vl(V(-19, 21, -263), V(-15, 23.5, -250), k), V(0, 0, -222), 42, { near: 0.5 });
    }
  } },

  // 3 — the anchor, slowed down: a girl, a block of ice, an old man
  { a: 28, b: 38, f(W, t, lt) {
    const w = W.world, col = w.crowds.column, { girl, old } = w.heroes;
    const tau = lt * 0.3;
    // choose the column position so the old man's slot passes the girl at the impact
    const jz = col.userData.memberPos(OLD_SLOT, 0).z;
    const z0 = -149.0 - jz - 6.5 * 0.3 * 1.3;
    const fz = z0 + tau * 1.3;
    col.visible = true; col.userData.layout(fz, OLD_SLOT); col.material.uniforms.uWalkTime.value = 16 + tau;
    w.crowds.lining.visible = true; w.crowds.shore.visible = true;
    const op = col.userData.memberPos(OLD_SLOT, fz);
    old.set({ pos: op, rotY: 0, heat: 0.9, batt: 1, walkPhase: tau * 5.2 + 1.0, walkAmp: 0.45,
      crack: lt < 6.5 ? 0 : easeOut(seg(lt, 6.5, 7.3)) * 0.85 + 0.15 * seg(lt, 7.3, 10), frostIn: seg(lt, 6.8, 10) * 0.85, shadow: false });
    old.visorMat.uniforms.uImpact.value.set(-0.07, 1.645);
    // the girl raises the ice over her head, then throws
    const raise = ease(seg(lt, 0.3, 2.6)), whip = easeOut(seg(lt, 2.6, 3.05));
    const ax = lerp(0, -2.8, raise) + whip * 1.5;
    girl.set({ pos: GIRL_POS, rotY: Math.PI / 2, heat: 0.92, batt: 1, arm: [ax, -0.28, ax, -0.28], sway: 0, shadow: false });
    girl.group.updateMatrixWorld(true); old.group.updateMatrixWorld(true);
    const hands = girl.hand(1).add(girl.hand(-1)).multiplyScalar(0.5).add(V(0.0, 0.07, 0));
    const impact = old.head().add(V(-0.16, 0.02, 0.06));
    const ice = w.ice;
    let icePos;
    if (lt < 3.0) { icePos = hands; ice.block.visible = true; }
    else if (lt < 6.5) {
      const s = (lt - 3.0) / 3.5; icePos = hands.clone().lerp(impact, s); icePos.y += 0.35 * 4 * s * (1 - s); ice.block.visible = true;
    } else { icePos = impact; ice.block.visible = false; ice.shatter(impact, (lt - 6.5) * 0.4); }
    ice.block.position.copy(icePos); ice.block.rotation.set(lt * 0.7, lt * 1.1, lt * 0.4);
    G.uKeyPos.value.set(2, 14, -140); G.uKeyColor.value.setRGB(0.5, 0.6, 0.82).multiplyScalar(0.45);
    if (lt < 3.0) {
      const h = girl.head();
      setCam(W, h.clone().add(V(0.5 - lt * 0.04, 0.0, -0.42 + lt * 0.03)), h.clone().add(V(0.02, 0.0, 0)), 32, { near: 0.02, shake: 0.004, t });
    } else if (lt < 6.1) {
      setCam(W, icePos.clone().add(V(-1.05, 0.16, -0.55)), icePos.clone().add(V(1.5, -0.04, 0.35)), 34, { near: 0.02 });
    } else {
      const h = old.head(), k = 1 - (lt - 6.1) * 0.035;
      const hit = Math.exp(-Math.max(0, lt - 6.5) * 4) * (lt > 6.5 ? 1 : 0);
      setCam(W, h.clone().add(V(-0.74 * k, 0.02, 0.56 * k)), h.clone().add(V(0, -0.01, 0)), 30, { near: 0.02, shake: 0.004 + hit * 0.02, t });
    }
    W.post.U.uSat.value = 0.3;
  } },

  // 4 — "me": the crowd reflected in my visor
  { a: 38, b: 44, f(W, t, lt) {
    const w = W.world, { narr } = w.heroes;
    w.crowds.column.visible = true; w.crowds.column.userData.layout(-118 + (t - 38) * 1.3); w.crowds.column.material.uniforms.uWalkTime.value = t;
    w.crowds.lining.visible = true; w.crowds.shore.visible = true;
    narr.set({ pos: NARRATOR_S4, rotY: -Math.PI / 2, heat: 0.92, batt: 1, reflect: 1.6, clear: 0.1, shadow: false });
    G.uKeyPos.value.set(2, 14, -146); G.uKeyColor.value.setRGB(0.5, 0.6, 0.82).multiplyScalar(0.45);
    narr.group.updateMatrixWorld(true);
    const h = narr.head();
    W.renderCube(h, narr);
    setCam(W, h.clone().add(V(-0.6 + lt * 0.035, 0.02, -0.12)), h.clone().add(V(0, 0.0, 0)), 32, { near: 0.02, shake: 0.003, t });
  } },

  // 5 — batteries pulled, one by one
  { a: 44, b: 52, f(W, t, lt) {
    const w = W.world, { old } = w.heroes;
    w.crowds.lining.visible = true; w.crowds.shore.visible = true;
    G.uKeyPos.value.set(2, 12, -16); G.uKeyColor.value.setRGB(0.45, 0.55, 0.75).multiplyScalar(0.6);
    if (lt < 3.5) {
      const pull = seg(lt, 1.5, 3.0), gone = lt >= 1.5;
      old.set({ pos: OLD_ROW, rotY: 0, heat: 0.9, batt: gone ? 0 : 1, battGone: gone, crack: 1, frostIn: 0.85, shadow: false });
      old.group.updateMatrixWorld(true);
      const socket = old.group.localToWorld(V(0, 1.16, -0.3));
      const appr = ease(seg(lt, 0.2, 1.2));
      const handRel = vl(V(0.55, 0.3, -0.75), V(0.035, 0.0, -0.075), appr).add(V(0.12, 0.22, -0.6).multiplyScalar(ease(pull)));
      const hp = socket.clone().add(handRel);
      w.hand.group.visible = true; w.hand.group.position.copy(hp); w.hand.group.lookAt(socket.clone().add(V(0, 0, 0.1)));
      w.hand.batt.visible = true;
      w.hand.batt.position.copy(gone ? hp.clone().add(V(-0.03, -0.02, 0.05)) : socket);
      w.hand.batt.rotation.set(gone ? -0.6 * pull : 0, 0, gone ? 0.4 * pull : 0);
      w.hand.battMat.uniforms.uEmK.value = 5;
      setCam(W, OLD_ROW.clone().add(V(1.05 - lt * 0.04, 1.62, -1.55)), OLD_ROW.clone().add(V(0.05, 1.28, -0.2)), 34, { near: 0.02, shake: 0.003, t });
    } else {
      w.crowds.row.visible = true;
      old.set({ pos: OLD_ROW, rotY: 0, heat: 0.9, batt: 0, battGone: true, crack: 1, frostIn: 0.85, shadow: false });
      const k = ease(seg(t, 47.5, 52));
      setCam(W, vl(V(-18, 1.7, 1.2), V(-16.5, 1.65, 1.8), k), V(8, 1.15, 6), 30, { near: 0.1, shake: 0.006, t });
    }
  } },

  // 6 — five thousand on the frozen sea, a hundred thousand on the shore
  { a: 52, b: 60, f(W, t, lt) {
    const w = W.world; showField(W, t); w.crowds.lining.visible = true;
    const k = ease(lt / 8);
    setCam(W, vl(V(-26, 30, -105), V(-12, 24, -70), k), vl(V(0, 3, 110), V(0, 5, 140), k), 38, { near: 0.5 });
    W.post.bloom.strength = 1.25;
  } },

  // 7 — one hour, read as heat leaving five thousand bodies
  { a: 60, b: 74, f(W, t, lt) {
    const w = W.world; showField(W, t); w.crowds.lining.visible = true;
    const th = sm(t, 60.0, 61.0) * (1 - sm(t, 72.7, 73.9));
    G.uThermal.value = th; W.post.U.uThermalLook.value = th;
    if (t < 61.2) W.post.U.uScan.value = seg(t, 60.0, 61.1);
    W.post.U.uSat.value = lerp(0.24, 1.0, th); W.post.U.uTint.value.lerp(new THREE.Vector3(1, 1, 1), th);
    W.post.U.uExposure.value = lerp(1.55, 1.0, th); W.post.bloom.strength = lerp(0.95, 0.45, th); W.post.bloom.threshold = lerp(0.9, 0.95, th);
    const k = ease(lt / 14);
    setCam(W, vl(V(-52, 19, -28), V(-40, 14, -12), k), V(4, 0, 92), 36, { near: 0.5 });
  } },

  // 8 — my eyes, on the point where the Sun is
  { a: 74, b: 78, f(W, t, lt) {
    const w = W.world; showField(W, t); w.crowds.lining.visible = true;
    const p = NARRATOR_POV.clone().setY(1.62);
    const k = ease(lt / 4);
    setCam(W, p, p.clone().addScaledVector(G.uSunDir.value, 1000).add(V(0, -40 * (1 - k), 0)), lerp(42, 14, k), { near: 0.1, shake: 0.004, t });
    W.post.U.uPOV.value = 1; W.post.bloom.strength = 0.7;
  } },

  // 9 — blind
  { a: 78, b: 82, f(W, t) {
    const w = W.world; showField(W, t);
    const p = NARRATOR_POV.clone().setY(1.62);
    setCam(W, p, p.clone().addScaledVector(G.uSunDir.value, 1000), 14, { near: 0.1 });
    W.post.U.uPOV.value = 1; W.post.U.uWhite.value = 1;
  } },

  // 10 — the world develops back like a photograph
  { a: 82, b: 90, f(W, t, lt) {
    const w = W.world; showField(W, t); w.crowds.lining.visible = true;
    const p = NARRATOR_POV.clone().setY(1.62);
    setCam(W, p, V(2, 3, 120), lerp(50, 47, lt / 8), { near: 0.1, shake: 0.003, t });
    const U = W.post.U;
    U.uDevelopOn.value = 1; U.uDevelop.value = ease(seg(t, 82.2, 87.6));
    U.uPOV.value = 1 - sm(t, 86.5, 88.8);
    U.uSharpen.value = 0.9 * sm(t, 86, 88);
  } },

  // 11 — dry ice boils, the sea ice splits, the sky turns blue, aurora
  { a: 90, b: 106, f(W, t, lt) {
    const w = W.world; showField(W, t); w.crowds.lining.visible = true; w.subl.visible = true;
    if (t < 93) {
      const k = ease(seg(t, 90, 93));
      setCam(W, vl(V(-1.6, 0.42, -11), V(-1.2, 0.62, -8.5), k), V(2, 1.6, 40), 44, { near: 0.05 });
    } else if (t < 97) {
      const k = ease(seg(t, 93, 97));
      const boom = [93.4, 94.3, 95.0, 95.6, 96.2, 96.6].reduce((s, b) => s + (t >= b ? Math.exp(-(t - b) * 5) : 0), 0);
      setCam(W, vl(V(30, 11, 8), V(27, 12.5, 12), k), V(-6, 0, 120), 46, { near: 0.3, shake: 0.03 + boom * 0.18, t });
      W.post.U.uShake.value.set(noise1(t * 31) * 0.003 * boom, noise1(t * 29 + 5) * 0.003 * boom);
    } else if (t < 100) {
      const k = ease(seg(t, 97, 100));
      setCam(W, vl(V(-24, 5.5, -2), V(-21, 6.2, 2), k), V(0, 14, 200), 52, { near: 0.3 });
    } else {
      const k = ease(seg(t, 100, 106));
      const p = vl(V(-22, 1.5, 64), V(-21, 1.7, 66), k);
      setCam(W, p, p.clone().add(V(-0.62, lerp(0.06, 0.36, k), 0.62)), 66, { near: 0.1 });
    }
  } },

  // 12 — the old man; pull back to five thousand statues in the sunlight
  { a: 106, b: 120.01, f(W, t, lt) {
    const w = W.world; showField(W, t); w.crowds.lining.visible = true; w.subl.visible = true;
    w.heroes.old.set({ pos: OLD_MAN_FIELD, rotY: Math.PI, heat: 0.08, frost: 1, batt: 0, battGone: true, crack: 1, frostIn: 0.55, visorFrost: 0.2, faceFrost: 1, clear: 0.1 });
    w.heroes.old.group.updateMatrixWorld(true);
    const h = w.heroes.old.head();
    const k = ease(seg(lt, 0.4, 13.2));
    const dist = lerp(0.62, 78, Math.pow(k, 1.7));
    const pos = h.clone().add(V(0.05 * (1 - k), lerp(0.02, 38, Math.pow(k, 1.35)), -dist));
    const target = vl(h, V(0, 2, 88), sm(k, 0.12, 0.75));
    setCam(W, pos, target, lerp(30, 44, k), { near: k < 0.05 ? 0.02 : 0.2 });
    W.post.U.uFade.value = 1 - sm(t, 118.6, 120);
  } },
];

export function applyFrame(W, t) {
  t = clamp(t, 0, DURATION);
  defaults(W, t);
  const s = SHOTS.find((x) => t >= x.a && t < x.b) || SHOTS[SHOTS.length - 1];
  s.f(W, t, t - s.a);
  return SHOTS.indexOf(s);
}
export const SHOT_MIDS = SHOTS.map((s) => (s.a + Math.min(s.b, DURATION)) / 2);
