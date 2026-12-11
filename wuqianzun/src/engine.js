// Render core shared by the style-frame tool and the film: one call renders one frame from a plain state object.
import * as THREE from 'three';
import { MARCH_VS, MARCH_FS } from './glsl/march.js';
import { QUAD_VS, BRIGHT_FS, BLUR_FS, STYLE_FS } from './glsl/styles.js';
import { solve, figurePrims, packFigures, batteryPos, batteryGlow, propPrims } from './rig.js';
import { CENTRE } from './glsl/world.js';

// vertical field of view for a spherical lens on a 2.39:1 Super 35 extraction (10.4 mm tall)
export const lens = (mm) => THREE.MathUtils.radToDeg(2 * Math.atan(5.2 / mm));

export function createEngine({ canvas, W, H, gs = 0.5 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.autoClear = false;
  const gl = renderer.getContext();
  const GW = Math.round(W * gs), GH = Math.round(H * gs);

  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (fs, vs, uniforms) => {
    const mat = new THREE.RawShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false });
    const sc = new THREE.Scene(); const m = new THREE.Mesh(tri, mat); m.frustumCulled = false; sc.add(m);
    return { mat, sc, u: uniforms };
  };
  const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4();
  const cam = { uCamPos: { value: V3() }, uCamF: { value: V3() }, uCamR: { value: V3() }, uCamU: { value: V3() }, uTanH: { value: 1 }, uAspect: { value: W / H } };
  const far4 = () => new THREE.Vector4(9999, 9999, 0, 0);
  const march = pass(MARCH_FS, MARCH_VS, {
    ...cam,
    uPrims: { value: null }, uNumFig: { value: 0 }, uFigB: { value: [V4(), V4(), V4(), V4()] }, uFigR: { value: [V4(), V4(), V4(), V4()] },
    uHead: { value: [V4(), V4(), V4(), V4()] }, uHeadF: { value: [V4(), V4(), V4(), V4()] }, uBatt: { value: [V4(), V4(), V4(), V4()] },
    uMask: { value: [far4(), far4(), far4(), far4(), far4(), far4()] }, uClear: { value: new THREE.Vector4(0, -1, 0, -1) },
    uLampPos: { value: V3() }, uLampDir: { value: V3() }, uLampCol: { value: V3() },
    uSunDir: { value: V3() }, uTime: { value: 0 }, uColFront: { value: 0 }, uSkyY: { value: 2.6 },
    uScene: { value: new THREE.Vector4(1, 1, 0, 0) }, uGateZ: { value: -1e4 }, uShoreZ: { value: 1e4 }, uRaise: { value: -1 }, uHide: { value: -1 }, uConvex: { value: 0 },
    uScene2: { value: new THREE.Vector4() }, uDeath: { value: null }, uHour: { value: 1e4 }, uLookUp: { value: 0 }, uSeaLight: { value: 0 }, uFrost: { value: new THREE.Vector2(-1, 0) },
  });
  const rtG = new THREE.WebGLRenderTarget(GW, GH, { count: 2, type: THREE.FloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const q = (d) => new THREE.WebGLRenderTarget(Math.round(W / d), Math.round(H / d), { type: THREE.HalfFloatType, depthBuffer: false });
  const rtB1 = q(4), rtB2 = q(4), rtC1 = q(16), rtC2 = q(16);
  const bright = pass(BRIGHT_FS, QUAD_VS, { uG0: { value: rtG.textures[0] }, uTexel: { value: new THREE.Vector2(1 / GW, 1 / GH) }, uThr: { value: 0.8 } });
  const blur = pass(BLUR_FS, QUAD_VS, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  const style = pass(STYLE_FS, QUAD_VS, {
    ...cam, uG0: { value: rtG.textures[0] }, uG1: { value: rtG.textures[1] }, uBloomA: { value: rtB1.texture }, uBloomB: { value: rtC1.texture },
    uRes: { value: new THREE.Vector2(W, H) }, uStyle: { value: 3 }, uTime: { value: 0 },
    uLampUV: { value: new THREE.Vector2() }, uSunUV: { value: new THREE.Vector2() },
    uFocus: { value: 10 }, uAperture: { value: 0.026 }, uDense: { value: 0.04 },
    uCentre: { value: 0 }, uGateZ: { value: -1e4 }, uDoorUV: { value: new THREE.Vector2(-9, -9) }, uKey: { value: 1 }, uMirror: { value: new THREE.Vector3() }, uFrostFig: { value: -1 }, uWarmPt: { value: new THREE.Vector3(-9, -9, 0) }, uGrey: { value: 0 }, uInk: { value: 0 }, uKeyDir: { value: new THREE.Vector4(-0.5, 0.75, 0.45, 0) }, uStar: { value: new THREE.Vector2(1, 0) },
  });

  let deathArr = null, deathTex = null;
  const sync = () => { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  async function tiled(p, target, tilesX, tilesY) {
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
  const run = (p, target) => { renderer.setRenderTarget(target); renderer.render(p.sc, ortho); };

  // ---------- per-frame state -> uniforms ----------
  const camObj = new THREE.PerspectiveCamera(30, W / H, 0.05, 1000);
  let lastTex = null;
  function setState(st) {
    const c = st.cam;
    camObj.fov = c.mm ? lens(c.mm) : c.fov; camObj.position.set(...c.pos);
    camObj.up.set(...(c.up || [0, 1, 0])); camObj.lookAt(...c.look);
    if (c.roll) camObj.rotateZ(c.roll);
    camObj.updateProjectionMatrix(); camObj.updateMatrixWorld();
    const F = cam.uCamF.value, R = cam.uCamR.value, U = cam.uCamU.value;
    camObj.matrixWorld.extractBasis(R, U, F); F.negate();
    cam.uCamPos.value.copy(camObj.position);
    cam.uTanH.value = Math.tan(THREE.MathUtils.degToRad(camObj.fov / 2));
    const toUV = (p) => { const v = p.clone().sub(camObj.position); const z = v.dot(F); if (z <= 0.01) return new THREE.Vector2(-9, -9);
      return new THREE.Vector2(v.dot(R) / (z * cam.uTanH.value * (W / H)) * 0.5 + 0.5, v.dot(U) / (z * cam.uTanH.value) * 0.5 + 0.5); };

    // figures
    const figs = (st.figs || []).slice(0, 4).map((f) => { const S = solve(f.pose); return { S, prims: figurePrims(S, f.opt || {}), opt: f.opt || {} }; });
    for (const pr of st.props || []) if (figs.length < 4) figs.push({ S: null, prims: pr.parts ? pr.parts.flatMap((q) => propPrims(q)) : propPrims(pr), opt: {} });   // loose props take a free slot (parts: several pieces in one)
    const mu = march.u;
    if (figs.length) {
      const pk = packFigures(figs);
      if (lastTex) lastTex.dispose(); lastTex = pk.tex;
      mu.uPrims.value = pk.tex; mu.uNumFig.value = pk.count;
      pk.bounds.forEach((b, i) => mu.uFigB.value[i].copy(b)); pk.ranges.forEach((r, i) => mu.uFigR.value[i].copy(r));
    } else mu.uNumFig.value = 0;
    for (let i = 0; i < 4; i++) {
      const f = figs[i];
      if (!f || !f.S) { mu.uHead.value[i].set(0, -100, 0, 0); mu.uHeadF.value[i].set(0, 0, 1, 0); mu.uBatt.value[i].set(0, 0, 0, 0); continue; }
      const h = f.S.P.head; mu.uHead.value[i].set(h.x, h.y, h.z, f.opt.scratch ? 1 : 0);
      const d = new THREE.Vector3(0, 0, 1).applyQuaternion(f.S.Q.head); mu.uHeadF.value[i].set(d.x, d.y, d.z, f.opt.crack || 0);
      const bp = batteryPos(f.S, f.opt); mu.uBatt.value[i].set(bp.x, bp.y, bp.z, batteryGlow(f.opt));
    }
    const masks = st.masks || [];
    for (let i = 0; i < 6; i++) { const m = masks[i]; if (m) mu.uMask.value[i].set(m[0], m[1], 0, 0); else mu.uMask.value[i].set(9999, 9999, 0, 0); }
    if (st.clear) mu.uClear.value.set(...st.clear); else mu.uClear.value.set(0, -1, 0, -1);
    const L = st.lamp;
    mu.uLampPos.value.set(...L.pos); mu.uLampDir.value.set(...L.target).sub(mu.uLampPos.value).normalize(); mu.uLampCol.value.set(...(L.col || [0.82, 0.9, 1.0]));
    mu.uSunDir.value.set(...st.sunDir).normalize();
    mu.uTime.value = st.time || 0; mu.uColFront.value = st.colFront ?? 10.8; mu.uSkyY.value = st.skyY ?? 2.6;
    mu.uScene.value.set(...(st.scene || [1, 1, 0, 0])); mu.uGateZ.value = st.gateZ ?? -1e4; mu.uShoreZ.value = st.shoreZ ?? 1e4; mu.uRaise.value = st.raise ?? -1;
    mu.uConvex.value = st.mirror ? 1 : 0;
    mu.uScene2.value.set(...(st.scene2 || [0, 0, 0, 0])); mu.uHour.value = st.hour ?? 1e4; mu.uLookUp.value = st.lookUp ?? 0; mu.uSeaLight.value = st.seaLight ?? 0;
    mu.uFrost.value.set(st.frost ? st.frost.fig : -1, st.frost && st.frost.warm ? 1 : 0); style.u.uFrostFig.value = st.frost ? st.frost.fig : -1;
    if (st.death && st.death !== deathArr) {                             // when each of the five thousand goes cold (hour.js)
      deathArr = st.death; if (deathTex) deathTex.dispose();
      deathTex = new THREE.DataTexture(st.death, 100, 50, THREE.RedFormat, THREE.FloatType);
      deathTex.minFilter = deathTex.magFilter = THREE.NearestFilter; deathTex.needsUpdate = true;
    }
    if (!deathTex) { deathTex = new THREE.DataTexture(new Float32Array(5000).fill(-1), 100, 50, THREE.RedFormat, THREE.FloatType); deathTex.needsUpdate = true; }
    mu.uDeath.value = deathTex;
    mu.uHide.value = st.hide ?? -1;                                        // a hero the camera stands in: seen only in mirrors

    const su = style.u;
    su.uStyle.value = st.style ?? 3; su.uTime.value = st.time || 0; su.uKey.value = st.key ?? 1; su.uGrey.value = st.grey ? 1 : 0; su.uInk.value = st.ink ? 1 : 0; su.uKeyDir.value.set(...(st.keyDir || [-0.5, 0.75, 0.45]), st.glint ? 1 : 0); su.uStar.value.set(...(st.star || [1, 0]));
    if (st.mirror) {                                                       // the convex visor: where it is on screen, how big
      const c = new THREE.Vector3(...st.mirror.c), uv = toUV(c);
      const e = toUV(c.clone().add(new THREE.Vector3().copy(cam.uCamU.value).multiplyScalar(st.mirror.r)));
      su.uMirror.value.set(uv.x, uv.y, Math.abs(e.y - uv.y) * H);
    } else su.uMirror.value.set(0, 0, 0);
    su.uLampUV.value.copy(toUV(mu.uLampPos.value));
    su.uCentre.value = mu.uScene.value.z; su.uGateZ.value = mu.uGateZ.value;
    su.uDoorUV.value.copy(toUV(new THREE.Vector3(0, CENTRE.doorH * 0.5, mu.uGateZ.value)));
    su.uSunUV.value.copy(toUV(camObj.position.clone().add(mu.uSunDir.value.clone().multiplyScalar(500))));
    if (st.warmPoint) {                     // the one warm point: never smaller than a few pixels, however far
      const wp = new THREE.Vector3(...st.warmPoint), uv = toUV(wp), z = wp.clone().sub(camObj.position).length();
      const rpx = Math.max(0.05 / (z * cam.uTanH.value) * H * 0.5, 2.4 * H / 804);
      su.uWarmPt.value.set(uv.x, uv.y, rpx < 6 * H / 804 ? rpx : 0);
    } else su.uWarmPt.value.set(-9, -9, 0);
    const fp = st.focus ?? (figs[0] && figs[0].S ? camObj.position.distanceTo(figs[0].S.P.chest) : 10);
    su.uFocus.value = fp; su.uAperture.value = st.aperture ?? 0.026; su.uDense.value = st.dense ?? 0.04;
    return { figs };
  }

  async function render(st) {
    setState(st);
    if (!st.skipMarch) {
      await tiled(march, rtG, 4, 2);
      run(bright, rtB1);
      for (const [a, b, d] of [[rtB1, rtB2, 1], [rtB2, rtB1, 0]]) { blur.u.uSrc.value = a.texture; blur.u.uDir.value.set(d ? 1.5 / a.width : 0, d ? 0 : 1.5 / a.height); run(blur, b); }
      blur.u.uSrc.value = rtB1.texture; blur.u.uDir.value.set(0, 0); run(blur, rtC1);
      for (const [a, b, d] of [[rtC1, rtC2, 1], [rtC2, rtC1, 0]]) { blur.u.uSrc.value = a.texture; blur.u.uDir.value.set(d ? 1.5 / a.width : 0, d ? 0 : 1.5 / a.height); run(blur, b); }
    }
    renderer.setRenderTarget(null); renderer.clear();
    await tiled(style, null, 2, 1);
  }

  // RGBA of the canvas, bottom row first (GL order)
  function readFrame() { const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }

  return { render, readFrame, renderer, W, H };
}
