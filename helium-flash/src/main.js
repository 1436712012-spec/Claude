import * as THREE from 'three';
import { createSky } from './world/sky.js';
import { createTerrain } from './world/terrain.js';
import { createBunker } from './world/bunker.js';
import { createCrowds } from './actors/crowds.js';
import { Hero } from './actors/suit.js';
import { createProjectiles, createSteam, createHand, createIceBlock } from './fx/props.js';
import { createPipeline } from './post/pipeline.js';
import { applyFrame, frontZ2, DURATION, SHOT_MIDS } from './cinema/shots.js';
import { createSubtitles } from './cinema/subtitles.js';
import { buildAudio, encodeWav } from './audio/engine.js';

{
  const qs = new URLSearchParams(location.search);
  const RENDER = qs.has('render');
  if (RENDER) document.body.classList.add('render');
  const mobile = !RENDER && (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 560);
  const $ = (s) => document.querySelector(s);
  const stage = $('#stage'), canvas = $('#gl'), cover = $('#cover'), bar = $('#bar'), prog = $('#prog i'), status = $('#status');
  const setStatus = (s) => { if (status) status.textContent = s; };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, preserveDrawingBuffer: RENDER, powerPreference: 'high-performance' });
  } catch (e) {
    setStatus('这台设备无法启动 WebGL，暂时放映不了。');
    throw e;
  }
  renderer.setPixelRatio(RENDER ? 1 : Math.min(devicePixelRatio, mobile ? 1 : 1.5));
  renderer.autoClear = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 2.39, 0.1, 5000);
  scene.add(createSky());
  scene.add(createTerrain());
  const bunker = createBunker(scene);
  const crowds = createCrowds(scene, { mobile });
  const proj = createProjectiles(scene, crowds, frontZ2);
  const doorFog = createSteam(scene, { count: mobile ? 180 : 420, box: [-13, 13, 0, 1.5, -306, -297], rise: 0.35, drift: [0, 0, 1.7], size: [2.5, 8], life: 9, seed: 11 });
  const subl = createSteam(scene, { count: mobile ? 700 : 1800, box: [-140, 140, 0, 0.2, -40, 160], rise: 0.32, drift: [0.4, 0, 0.25], size: [1.4, 5.5], life: 8, color: [0.92, 0.93, 0.95], seed: 12 });
  const hand = createHand(scene);
  const ice = createIceBlock(scene);
  const heroes = {
    girl: new Hero({ child: true, brow: 0.48, skin: [0.46, 0.34, 0.29], seed: 0.71, tint: [0.2, 0.21, 0.24] }),
    old: new Hero({ beard: true, brow: 0.1, skin: [0.4, 0.31, 0.27], seed: 0.37, tint: [0.27, 0.28, 0.31] }),
    narr: new Hero({ brow: 0.26, skin: [0.42, 0.32, 0.27], seed: 0.53, tint: [0.19, 0.2, 0.22] }),
  };
  Object.values(heroes).forEach((h) => h.addTo(scene));
  heroes.old.visorMat.uniforms.uCrackSeed.value = 5.0;

  const cubeRT = new THREE.WebGLCubeRenderTarget(mobile ? 64 : 128, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.05, 2500, cubeRT);
  scene.add(cubeCam);
  heroes.narr.visorMat.uniforms.uEnv.value = cubeRT.texture;
  heroes.narr.visorMat.uniforms.uUseEnv.value = 1;

  const post = createPipeline(renderer, scene, camera, { mobile });
  const W = {
    camera, post,
    world: { bunker, crowds, proj, doorFog, subl, hand, ice, heroes },
    renderCube(pos, hero) {
      const vis = hero.group.visible; hero.group.visible = false;
      cubeCam.position.copy(pos); cubeCam.update(renderer, scene);
      hero.group.visible = vis;
    },
  };
  const pxMats = [crowds.shore.material, doorFog.material, subl.material];
  const subs = createSubtitles($('#subs'));

  function resize() {
    let w, h;
    if (RENDER) { w = +qs.get('w') || 1920; h = Math.round(w / 2.39); stage.style.width = w + 'px'; stage.style.height = h + 'px'; }
    else { const r = stage.getBoundingClientRect(); w = Math.max(2, Math.round(r.width)); h = Math.max(2, Math.round(r.height)); }
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    post.setSize(w, h);
  }
  resize();
  if (!RENDER) new ResizeObserver(resize).observe(stage);

  function frame(t) {
    applyFrame(W, t);
    const H = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    const px = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const m of pxMats) m.uniforms.uPx.value = px;
    post.render();
    subs(t);
  }

  const audioOpts = () => ({
    throws: proj.throws,
    rowOff: Array.from({ length: 46 }, (_, i) => crowds.row.geometry.attributes.aInfo2.array[i * 4]).filter((_, i) => i !== 13),
  });

  // --------------------------- offline render API (MP4) ---------------------------
  window.__renderFrame = (t) => { frame(t); return true; };
  window.__renderAudio = async () => {
    const oc = new OfflineAudioContext(2, 48000 * DURATION, 48000);
    buildAudio(oc, 0, audioOpts());
    const buf = await oc.startRendering();
    window.__wav = encodeWav(buf);
    return window.__wav.length;
  };
  window.__wavChunk = (i, n) => {
    const b = window.__wav.subarray(i, i + n); let s = '';
    for (let k = 0; k < b.length; k += 0x8000) s += String.fromCharCode.apply(null, b.subarray(k, k + 0x8000));
    return btoa(s);
  };

  // --------------------------- live screening ---------------------------
  let actx = null, t0 = 0, playing = false, perfStart = 0, perfPausedAt = 0, ended = false;
  const now = () => (actx ? actx.currentTime - t0 : (playing ? (performance.now() - perfStart) / 1000 : perfPausedAt));
  function loop() {
    if (!playing) return;
    const t = now();
    if (t >= DURATION) { finish(); return; }
    frame(Math.max(0, t));
    prog.style.transform = `scaleX(${Math.max(0, t) / DURATION})`;
    requestAnimationFrame(loop);
  }
  async function start() {
    ended = false; document.body.classList.remove('ended');
    try {
      if (actx) { try { await actx.close(); } catch (e) { /* ignore */ } }
      actx = new (window.AudioContext || window.webkitAudioContext)();
      await actx.resume();
      t0 = actx.currentTime + 0.2;
      buildAudio(actx, t0, audioOpts());
    } catch (e) {
      actx = null; perfStart = performance.now() + 200;
    }
    cover.classList.add('gone'); document.body.classList.add('playing');
    playing = true; requestAnimationFrame(loop);
  }
  function finish() {
    playing = false; ended = true; frame(DURATION);
    document.body.classList.add('ended'); document.body.classList.remove('playing');
    if (actx) actx.suspend();
  }
  async function toggle() {
    if (ended) { start(); return; }
    if (!document.body.classList.contains('playing') && !playing && cover.classList.contains('gone') === false) return;
    if (playing) {
      playing = false; document.body.classList.add('paused');
      if (actx) await actx.suspend(); else perfPausedAt = now();
    } else {
      if (actx) await actx.resume(); else perfStart = performance.now() - perfPausedAt * 1000;
      document.body.classList.remove('paused'); playing = true; requestAnimationFrame(loop);
    }
  }
  function fullscreen() {
    const el = document.documentElement;
    try { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.().catch(() => {}); } catch (e) { /* refused */ }
  }

  $('#play').addEventListener('click', () => start());
  $('#pp').addEventListener('click', () => toggle());
  $('#fs').addEventListener('click', () => fullscreen());
  $('#again').addEventListener('click', () => start());
  stage.addEventListener('click', (e) => { if (e.target === canvas && cover.classList.contains('gone')) toggle(); });
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); if (cover.classList.contains('gone')) toggle(); else start(); }
    if (e.key === 'f' || e.key === 'F') fullscreen();
  });
  let idle;
  addEventListener('pointermove', () => { document.body.classList.add('ui'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.remove('ui'), 2200); });

  // --------------------------- warm up every shot's shaders ---------------------------
  async function warm() {
    const ts = RENDER ? [] : SHOT_MIDS.concat([62, 79, 84, 95, 102]);
    for (let i = 0; i < ts.length; i++) {
      setStatus(`正在铸造五千尊……${Math.round((i / ts.length) * 100)}%`);
      frame(ts[i]);
      await new Promise((r) => setTimeout(r, 0));
    }
    frame(0);
    if (document.fonts) await document.fonts.ready;
    setStatus('');
    document.body.classList.add('ready');
  }
  window.__ready = warm();
  if (qs.has('t')) window.__ready.then(() => { cover.classList.add('gone'); frame(+qs.get('t')); });
}
