import { Renderer } from './gfx/renderer.js';
import { Input } from './core/input.js';
import { Game } from './sim/game.js';
import { Bot } from './sim/bot.js';
import { Hud } from './ui/hud.js';
import { AudioEngine } from './audio/audio.js';
import { loadSettings, saveSettings, buildPanel } from './ui/settings.js';
import { DEFS, ORDER } from './sim/arsenal.js';
import { clamp } from './core/math.js';

const params = new URLSearchParams(location.search);
const STEP = 1 / 60;

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const settings = loadSettings();
if (params.has('fx')) settings.fx = +params.get('fx');
const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
const RENDER_OPTS = MOBILE ? { particles: 16384, maxLights: 8 } : {};
let renderer = new Renderer(glCanvas, RENDER_OPTS);
const input = new Input(window);
const isTouch = input.touch.enabled;
if (settings.reduceFlash === null || settings.reduceFlash === undefined) settings.reduceFlash = isTouch;
if (!settings.ctrl) settings.ctrl = settings.autoFire ? 'auto' : (isTouch ? 'auto' : 'manual');
if (params.has('auto')) settings.ctrl = params.get('auto') === '0' ? 'manual' : params.get('auto') === 'assist' ? 'assist' : 'auto';
const audio = new AudioEngine(settings);
const game = new Game(renderer, audio, settings, input);
const hud = new Hud(hudCanvas);
hud.showFps = params.has('fps');

// quality / adaptive resolution ---------------------------------------------------------------
let renderScale = isTouch ? 0.65 : 1, adaptEma = 16.7, adaptCount = 0, lastAdapt = 0;
const QUALITY = { low: 0.6, med: 0.8, high: 1 };
function applySize() {
  const cssW = innerWidth, cssH = innerHeight;
  const dprCap = params.has('dpr') ? +params.get('dpr') : (isTouch ? 1.5 : 2);
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  const q = settings.quality === 'auto' ? renderScale : QUALITY[settings.quality] || 1;
  renderer.resize(cssW * dpr * q, cssH * dpr * q);
  glCanvas.style.width = cssW + 'px'; glCanvas.style.height = cssH + 'px';
  hud.resize(cssW, cssH, Math.min(dpr, 2));
  game.resizeCamera(cssW, cssH);
}
let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(applySize, 180); });
applySize();

// state / menus ---------------------------------------------------------------------------------
const panel = buildPanel(settings, (key) => {
  saveSettings(settings);
  if (key === 'volume' || key === 'music') audio.applyVolume();
  if (key === 'quality') applySize();
}, () => setPaused(false));
panel.style.display = 'none';
document.body.append(panel);

let bot = null;
function startBot() {
  bot = new Bot(); game.bot = bot; input.virtual = bot.v;
}
function stopBot() { bot = null; game.bot = null; input.virtual = null; }

startBot(); // attract mode behind the title
function parseLoadout() {
  const a = params.get('arms');
  if (!a) return null;
  const lv = Math.max(1, Math.min(5, +(params.get('lv') || 1)));
  const ids = a === 'all' ? ORDER.filter((id) => !DEFS[id].passive) : a.split(',').filter((id) => DEFS[id]);
  return ids.map((id) => [id, lv]);
}
if (params.get('tank')) game.tankOverride = params.get('tank');
if (params.get('skin')) game.skinOverride = params.get('skin');
if (params.has('tank') || params.has('skin')) game.startDemo();
if (params.has('autostart')) game.startGame(params.get('seed') || 'shot', parseLoadout() || [['tesla', 1]]);

function begin() {
  audio.init();
  stopBot();
  game.startGame(null, parseLoadout());
  document.body.classList.add('playing');
  if (isTouch) {
    try { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); } catch (e) { /* not allowed */ }
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) { /* unsupported */ }
  }
}
function openHangar() { stopBot(); game.openHangar(); document.body.classList.remove('playing'); }
function closeHangar() { game.closeHangar(); startBot(); }
function hangarClick(r) {
  if (!r) return;
  if (r.kind === 'tab') game.hangarTab(r.id);
  else if (r.kind === 'item') { if (game.hangar.idx === r.id) game.hangarAct(); else game.hangarFocus(r.id); }
  else if (r.kind === 'act') game.hangarAct();
  else if (r.kind === 'demo') game.hangarDemo();
  else if (r.kind === 'back') closeHangar();
}
function setPaused(p) {
  if (p && game.state === 'play') { game.state = 'paused'; panel.style.display = 'block'; document.body.classList.remove('playing'); }
  else if (!p && game.state === 'paused') { game.state = 'play'; panel.style.display = 'none'; document.body.classList.add('playing'); }
}
addEventListener('keydown', (e) => {
  audio.init();
  if (game.state === 'pick') {
    const k = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
    if (k !== undefined) game.choose(k);
    return;
  }
  if (e.code === 'KeyT' && !e.repeat && game.state !== 'title') { const o = ['manual', 'assist', 'auto']; settings.ctrl = o[(o.indexOf(settings.ctrl) + 1) % 3]; saveSettings(settings); game.fx.text(game.tank.x, game.tank.y + 150, { manual: '手动瞄准 · 手动开火', assist: '自动瞄准 · 手动开火', auto: '全自动' }[settings.ctrl], '#7af0ff', 22, 1.2); return; }
  if (game.state === 'hangar') {
    const tabs = ['tank', 'start', 'skin'], h = game.hangar, ti = tabs.indexOf(h.tab), wide = h.tab === 'start';
    if (e.code === 'Escape' || e.code === 'Backspace') closeHangar();
    else if (e.code === 'ArrowLeft' && !wide || e.code === 'KeyQ') game.hangarTab(tabs[(ti + 2) % 3]);
    else if (e.code === 'ArrowRight' && !wide || e.code === 'Tab') { e.preventDefault(); game.hangarTab(tabs[(ti + 1) % 3]); }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') game.hangarFocus(h.idx + (e.code === 'ArrowRight' ? 1 : -1));
    else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') game.hangarFocus(h.idx + (e.code === 'ArrowDown' ? 1 : -1) * (wide ? 2 : 1));
    else if (e.code === 'Enter' || e.code === 'Space') game.hangarAct();
    else if (e.code === 'KeyR') game.hangarDemo();
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') { setPaused(game.state === 'play'); return; }
  if (e.code === 'KeyH' && (game.state === 'title' || game.state === 'win' || (game.state === 'over' && game.overT > 1.5))) { openHangar(); return; }
  if (game.state === 'title' && !e.repeat && e.code !== 'F12') begin();
  else if (game.state === 'win' && e.code === 'KeyE') game.startEndless();
  else if ((game.state === 'over' && game.overT > 1.5) || game.state === 'win') { if (e.code === 'Enter' || e.code === 'Space') begin(); }
});
input.onPointer = (e) => {
  audio.init();
  if (panel.contains(e.target)) return;
  if (game.state === 'hangar') { hangarClick(hud.hitHangar(e.clientX, e.clientY)); return; }
  if (game.state === 'title') {
    if (hud.hitTitle(e.clientX, e.clientY) === 'hangar') { openHangar(); return; }
    const d = hud.hitDiff(e.clientX, e.clientY); if (d) { settings.diff = d; saveSettings(settings); return; }
    begin();
  }
  else if (game.state === 'win') { const b = hud.hitEnd(e.clientX, e.clientY); if (b === 'endless') { game.startEndless(); document.body.classList.add('playing'); } else if (b === 'hangar') openHangar(); else begin(); }
  else if (game.state === 'over' && game.overT > 1.5 && hud.hitEnd(e.clientX, e.clientY) === 'hangar') openHangar();
  else if (game.state === 'pick') { const i = hud.hitCard(e.clientX, e.clientY); if (i >= 0) game.choose(i); }
  else if ((game.state === 'over' && game.overT > 1.5) || game.state === 'win') begin();
};
input.onPause = () => setPaused(game.state === 'play');
for (const ev of ['touchend', 'click', 'keydown']) addEventListener(ev, () => audio.init(), { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
addEventListener('blur', () => setPaused(true));

// GPU reset recovery: tablets drop the WebGL context when overloaded. Rebuild the renderer, keep the run.
let contextLost = false;
glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; hud.notice = '画面恢复中…'; }, false);
glCanvas.addEventListener('webglcontextrestored', () => {
  try {
    renderer = new Renderer(glCanvas, MOBILE ? { particles: 8192, maxLights: 6 } : RENDER_OPTS);
    game.r = renderer; game.fx.P = renderer.particles;
    renderer.initTerrain(game.terrain); game.terrain.dirtyMin = 0; game.terrain.dirtyMax = game.terrain.n - 1;
    renderScale = Math.max(0.55, renderScale - 0.1); game.fx.auto = Math.min(game.fx.auto, 0.7);
    glCanvas.width = 0; applySize();
    window.__game.renderer = renderer;
    contextLost = false; hud.notice = null;
  } catch (err) { console.error('renderer rebuild failed', err); hud.notice = '画面出错，请刷新页面'; }
}, false);

// loop ------------------------------------------------------------------------------------------
let last = performance.now(), acc = 0, frames = 0, frameEma = 16.7;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  dt = Math.min(dt, 0.1);
  acc += dt;
  let n = 0;
  if (window.__freeze) acc = 0; // test hook: hold the simulation still for a screenshot
  while (acc >= STEP && n < 5) {
    game.step(STEP); input.endFrame();
    acc -= STEP; n++;
    if (game.state === 'paused') { acc = 0; break; }
  }
  if (n === 5) acc = 0;
  if (window.__noRender) return; // test hook: skip drawing while stepping headless
  audio.update(game, dt);
  if (!contextLost) game.draw(dt);
  hud.draw(game, input);

  // adaptive resolution
  frameEma += (dt * 1000 - frameEma) * 0.05;
  hud.fps = 1000 / frameEma;
  if (settings.quality === 'auto' && game.state !== 'paused' && !params.has('noadapt')) {
    // only ever step resolution DOWN, at most every 5 s and not during the first seconds (shader warm-up):
    // repeated up/down resizes were the main source of flicker on tablets
    if (++adaptCount > 90 && now > 4000 && now - lastAdapt > 5000) {
      adaptCount = 0;
      if (frameEma > 24 && renderScale > 0.55) { renderScale = Math.max(0.55, renderScale - 0.1); lastAdapt = now; applySize(); game.fx.auto = clamp(renderScale + 0.15, 0.45, 1); }
    }
  }
  frames++;
  window.__stats = { fps: hud.fps, scale: renderScale, frames, particles: renderer.particles.high, enemies: game.enemies.length };
}
requestAnimationFrame(frame);

// test / debug hooks ----------------------------------------------------------------------------
window.__game = {
  game, renderer, hud, settings, input,
  /** run the simulation headless for `sec` seconds (particles keep stepping, nothing is drawn) */
  advance(sec) {
    const n = Math.round(sec / STEP);
    for (let i = 0; i < n; i++) { game.step(STEP); input.endFrame(); if (i % 2 === 1) game.flushParticles(); }
    game.flushParticles();
  },
  stress(count) {
    const P = renderer.particles, t = game.tank;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, sp = 100 + Math.random() * 700, ty = [0, 1, 4, 2][i % 4];
      P.emit(t.x + 200, t.y + 150, Math.cos(a) * sp, Math.sin(a) * sp, 2 + Math.random() * 3, ty === 2 ? 30 : 3, ty, 1, 0.5, 0.2, ty === 2);
      if (P.n >= 11000) { P._flush(); }
    }
  },
  /** place one aircraft of each type inside the view (visual tests) */
  spawnTest() {
    const c = game.camera;
    const mk = (kind, dx, y, dir) => { const e = game.spawnDirect(kind, c.x + dx, y, dir); return e; };
    mk('bomber', -230, 330, 1); mk('scout', 330, 250, -1); mk('diver', 60, 400, 1);
  },
  give(id, lv = 1) { for (let i = 0; i < lv; i++) game.arms.add(id); },
  begin, startBot, stopBot, openHangar, closeHangar,
};
