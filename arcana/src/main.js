// Arcana: wiring the language, the stage and the controls together.

import { parse, formatValue, nodeLabel } from './lang/parser.js';
import { lineCol } from './lang/lexer.js';
import { perform, countNaiveCalls } from './lang/interpreter.js';
import { EXAMPLES, DEFAULT_EXAMPLE } from './lang/examples.js';
import { schedule, eventAt, DUR } from './stage/schedule.js';
import { Renderer } from './stage/renderer.js';
import { pairFrames, morphBounds } from './stage/morph.js';
import { Camera } from './stage/camera.js';
import { THEMES } from './stage/themes.js';
import { SigilAtlas } from './stage/atlas.js';
import { sigilToSVG } from './sigil/svg.js';
import { layoutSigil } from './sigil/layout.js';
import { Chimes } from './audio/chimes.js';
import { Editor } from './ui/editor.js';
import { Timeline } from './ui/timeline.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(`arcana:${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`arcana:${k}`, v); } catch { /* storage unavailable */ } },
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();

// ------------------------------------------------------------------ state
const S = {
  program: null,
  ritual: null,
  script: null,
  t: 0,
  playing: false,
  speed: 1,
  speedMode: 'auto',
  follow: true,
  rotate: !reducedMotion,
  overview: false,
  labels: false,
  sound: store.get('sound') !== 'off',
  memo: store.get('memo') === 'on',
  morph: null,
  lastEvent: -2,
  soundEvent: -1,
  exampleId: DEFAULT_EXAMPLE,
  compiledSource: null,
  firstLoad: true,
};

const canvas = $('stage');
const renderer = new Renderer(canvas);
const camera = new Camera();
const chimes = new Chimes();
const editor = new Editor($('code'), $('hl'));
const timeline = new Timeline($('timeline'), {
  onSeek: (t) => seek(t),
  onHover: (t, x, y) => showTimelineTip(t, x, y),
});

// ------------------------------------------------------------------ theme
function effectiveTheme() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'light') return THEMES.talisman;
  if (attr === 'dark') return THEMES.night;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? THEMES.talisman : THEMES.night;
}
function applyTheme() {
  const th = effectiveTheme();
  if (renderer.theme === th) return;
  renderer.setTheme(th);
  timeline.setTheme(th);
  $('btnTheme').textContent = th.id === 'night' ? '符纸' : '星夜';
  renderShelf();
}
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
$('btnTheme').addEventListener('click', () => {
  const next = effectiveTheme().id === 'night' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  store.set('theme', next);
});
{
  const saved = store.get('theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
}

// ------------------------------------------------------------------ examples
const select = $('example');
for (const ex of EXAMPLES) {
  const o = document.createElement('option');
  o.value = ex.id;
  o.textContent = `${ex.title} · ${ex.shape}`;
  select.append(o);
}
select.addEventListener('change', () => loadExample(select.value, true));

function loadExample(id, autoplay) {
  const ex = EXAMPLES.find((e) => e.id === id) || EXAMPLES[0];
  S.exampleId = ex.id;
  select.value = ex.id;
  $('blurb').textContent = ex.blurb;
  editor.value = ex.code;
  store.set('draft', '');
  compileAndPerform({ autoplay });
}

// ------------------------------------------------------------------ compile
function setStatus(text, kind = '') {
  const el = $('status');
  el.textContent = text;
  el.className = `status ${kind}`;
}

function compile(source) {
  try {
    const program = parse(source);
    editor.setError(null);
    editor.setSpells(program.spells.map((s) => s.name));
    return program;
  } catch (e) {
    if (e.start === undefined) throw e;
    const { line, col } = lineCol(source, e.start);
    setStatus(`第 ${line} 行第 ${col} 列：${e.message}`, 'bad');
    editor.setError({ start: e.start, end: e.end });
    return null;
  }
}

function compileAndPerform({ autoplay = true } = {}) {
  const source = editor.value;
  const program = compile(source);
  if (!program) return false;
  S.morph = null;
  const ritual = perform(program, {}, { memo: S.memo });
  ritual.naiveCalls = ritual.stats.echoes ? countNaiveCalls(program) : null;
  const script = schedule(ritual, program);
  S.program = program; S.ritual = ritual; S.script = script;
  S.compiledSource = source;
  renderer.load(program, ritual, script);
  timeline.load(script, ritual, renderer.theme);
  S.lastEvent = -2;
  S.soundEvent = -1;
  chooseAutoSpeed();
  renderShelf();
  const calls = ritual.stats.calls;
  const echoes = ritual.stats.echoes;
  if (ritual.error) setStatus(`施放到一半出错了：${ritual.error.message}`, 'bad');
  else if (ritual.truncated) setStatus(`法阵太大：只展示了前 ${ritual.frames.length - 1} 次召唤，完整结果 = ${formatValue(ritual.result)}${S.memo ? '' : '。试试打开“忆”'}`, 'good');
  else if (echoes) setStatus(`${calls} 次召唤 + ${echoes} 次回响，结果 = ${formatValue(ritual.result)}；不记忆要召唤 ${bigNumber(ritual.naiveCalls)} 次`, 'good');
  else setStatus(`共 ${calls} 次召唤，最深 ${ritual.stats.maxDepth} 层，结果 = ${formatValue(ritual.result)}`, 'good');
  $('result').hidden = true;

  if (autoplay) {
    S.t = 0;
    S.overview = false;
    setToggle('btnOverview', false);
    S.follow = true; setToggle('tgFollow', true);
    play(true);
  } else {
    // first visit: show the finished mandala at rest
    S.t = script.total;
    S.overview = true;
    setToggle('btnOverview', true);
    pause();
  }
  updateCamera(0, true);
  return true;
}

function chooseAutoSpeed() {
  if (!S.script) return;
  if (S.speedMode === 'auto') {
    const target = 26; // seconds for a whole ritual
    const raw = S.script.total / target;
    const NICE = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128];
    S.speed = NICE.reduce((best, v) => (Math.abs(Math.log(v / raw)) < Math.abs(Math.log(best / raw)) ? v : best), 1);
  } else {
    S.speed = Number(S.speedMode);
  }
}

$('cast').addEventListener('click', () => { chimes.unlock(); compileAndPerform({ autoplay: true }); });
let typingTimer = 0;
$('code').addEventListener('input', () => {
  editor.render();
  store.set('draft', editor.value);
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    const p = compile(editor.value);
    if (p) setStatus(editor.value === S.compiledSource ? '' : '咒文已就绪：按「施放」或 Ctrl + Enter', '');
    if (p) renderShelf(p);
  }, 260);
});

// ------------------------------------------------------------------ playback
function play(fromCast = false) {
  if (!S.script) return;
  S.morph = null;
  if (S.t >= S.script.total - 1e-6 && !fromCast) S.t = 0;
  S.playing = true;
  $('btnPlay').classList.add('playing');
  $('btnPlay').setAttribute('aria-label', '暂停');
}
function pause() {
  S.playing = false;
  $('btnPlay').classList.remove('playing');
  $('btnPlay').setAttribute('aria-label', '播放');
}
function seek(t) {
  if (!S.script) return;
  S.t = Math.max(0, Math.min(S.script.total, t));
  S.soundEvent = eventAt(S.script, S.t); // no sounds for jumps
}
function stepEvent(dir) {
  if (!S.script) return;
  pause();
  const n = S.ritual.events.length;
  const i = eventAt(S.script, S.t);
  const cur = S.script.times[i];
  let j;
  if (dir > 0) j = Math.min(n, i + 1);
  else j = S.t - cur > 0.02 ? i : Math.max(0, i - 1);
  const target = j >= n ? S.script.total : S.script.times[j] + (j < n ? (S.script.times[j + 1] - S.script.times[j]) * 0.999 : 0);
  seek(dir > 0 && j < n ? S.script.times[j] + (S.script.times[j + 1] - S.script.times[j]) * 0.6 : target);
}

$('btnPlay').addEventListener('click', () => { chimes.unlock(); S.playing ? pause() : play(); });
$('btnRestart').addEventListener('click', () => { chimes.unlock(); seek(0); play(true); });
$('btnBack').addEventListener('click', () => stepEvent(-1));
$('btnFwd').addEventListener('click', () => stepEvent(1));
$('speed').addEventListener('change', (e) => { S.speedMode = e.target.value; chooseAutoSpeed(); });

function setToggle(id, on) { $(id).setAttribute('aria-pressed', on ? 'true' : 'false'); }
$('tgFollow').addEventListener('click', () => { S.follow = !S.follow; if (S.follow) S.overview = false; setToggle('tgFollow', S.follow); setToggle('btnOverview', S.overview); });
$('tgRotate').addEventListener('click', () => { S.rotate = !S.rotate; setToggle('tgRotate', S.rotate); });
$('btnOverview').addEventListener('click', () => { S.overview = !S.overview; if (S.overview) S.follow = false; else S.follow = true; setToggle('btnOverview', S.overview); setToggle('tgFollow', S.follow); });
$('tgLabels').addEventListener('click', () => { S.labels = !S.labels; setToggle('tgLabels', S.labels); });
$('tgSound').addEventListener('click', () => {
  S.sound = !S.sound; chimes.unlock(); chimes.setEnabled(S.sound); setToggle('tgSound', S.sound);
  store.set('sound', S.sound ? 'on' : 'off');
});
setToggle('tgSound', S.sound); chimes.setEnabled(S.sound);

// Memoisation. Toggling it on a compiled spell plays the memory collapse:
// the plain mandala folds into the memoised one (or unfolds back).
setToggle('tgMemo', S.memo);
$('tgMemo').addEventListener('click', () => {
  S.memo = !S.memo;
  setToggle('tgMemo', S.memo);
  store.set('memo', S.memo ? 'on' : 'off');
  const same = S.program && editor.value === S.compiledSource && renderer.data;
  const before = same ? { ritual: S.ritual, mandala: renderer.data.mandala } : null;
  if (!compileAndPerform({ autoplay: false })) return;
  if (!before || reducedMotion) return;
  const after = { ritual: S.ritual, mandala: renderer.data.mandala };
  const plain = S.memo ? before : after, memo = S.memo ? after : before;
  if (!memo.ritual.stats.echoes || plain.ritual.error || memo.ritual.error) return;
  S.morph = { start: performance.now(), dur: 3.4, dir: S.memo ? 1 : -1, plain, memo, pairs: pairFrames(plain.ritual.frames, memo.ritual.frames) };
  if (S.sound) chimes.play('echo', { depth: 2 });
});

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function bigNumber(n) {
  if (n === null || n === undefined) return '?';
  if (n < 1e7) return Math.round(n).toLocaleString('zh-CN');
  const e = Math.floor(Math.log10(n));
  return `${(n / 10 ** e).toFixed(1)} × 10${String(e).split('').map((c) => SUP[c]).join('')}`;
}
function longTime(sec) {
  const units = [[31557600, '年'], [86400, '天'], [3600, '小时'], [60, '分钟']];
  for (const [u, name] of units) if (sec >= u) {
    const v = sec / u;
    return v >= 1e6 ? `${bigNumber(v)} ${name}` : `${v >= 100 ? Math.round(v).toLocaleString('zh-CN') : v.toFixed(1)} ${name}`;
  }
  return `${Math.round(sec)} 秒`;
}
setToggle('tgRotate', S.rotate);

// ------------------------------------------------------------------ panel
const app = $('app');
$('panelToggle').addEventListener('click', () => {
  const closed = app.classList.toggle('panel-closed');
  $('panelToggle').setAttribute('aria-expanded', closed ? 'false' : 'true');
  layout();
});
if (window.matchMedia('(max-width: 860px)').matches) { app.classList.add('panel-closed'); $('panelToggle').setAttribute('aria-expanded', 'false'); }

// ------------------------------------------------------------------ keyboard
window.addEventListener('keydown', (e) => {
  const inEditor = e.target === $('code');
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); chimes.unlock(); compileAndPerform({ autoplay: true }); return; }
  if (inEditor || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === ' ') { e.preventDefault(); chimes.unlock(); S.playing ? pause() : play(); }
  else if (e.key === 'ArrowRight' && e.target !== $('timeline')) stepEvent(1);
  else if (e.key === 'ArrowLeft' && e.target !== $('timeline')) stepEvent(-1);
  else if (e.key === 'Home') { seek(0); }
  else if (e.key === 'f' || e.key === 'F') $('tgFollow').click();
  else if (e.key === 'o' || e.key === 'O') $('btnOverview').click();
  else if (e.key === 'l' || e.key === 'L') $('tgLabels').click();
  else if (e.key === 'm' || e.key === 'M') $('tgSound').click();
  else if (e.key === 'y' || e.key === 'Y') $('tgMemo').click();
});

// ------------------------------------------------------------------ stage pointer
const pointers = new Map();
let dragMoved = 0;
let pinchStart = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  dragMoved = 0;
  canvas.classList.add('dragging');
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: camera.zoom };
  }
});
canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) { hoverStage(e); return; }
  const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (dragMoved < 4) return;
  takeManualControl();
  if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const z = pinchStart.zoom * (d / pinchStart.d);
    camera.zoom = camera.target.zoom = Math.max(0.0005, Math.min(4, z));
    return;
  }
  const [w0x, w0y] = camera.toWorld(prev[0], prev[1]);
  const [w1x, w1y] = camera.toWorld(e.clientX, e.clientY);
  camera.x -= w1x - w0x; camera.y -= w1y - w0y;
  camera.target.x = camera.x; camera.target.y = camera.y;
});
const endPointer = (e) => {
  const wasClick = pointers.size === 1 && dragMoved < 4;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchStart = null;
  canvas.classList.remove('dragging');
  if (wasClick && e.type === 'pointerup') clickStage(e);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { $('tip').hidden = true; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  takeManualControl();
  const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
  const [wx, wy] = camera.toWorld(e.clientX, e.clientY);
  camera.zoom = Math.max(0.0005, Math.min(4, camera.zoom * f));
  const [nx, ny] = camera.toWorld(e.clientX, e.clientY);
  camera.x += wx - nx; camera.y += wy - ny;
  Object.assign(camera.target, { x: camera.x, y: camera.y, zoom: camera.zoom, angle: camera.angle });
}, { passive: false });
canvas.addEventListener('dblclick', () => { S.follow = true; S.overview = false; setToggle('tgFollow', true); setToggle('btnOverview', false); });

function takeManualControl() {
  if (S.follow || S.overview) {
    S.follow = false; S.overview = false;
    setToggle('tgFollow', false); setToggle('btnOverview', false);
    Object.assign(camera.target, { x: camera.x, y: camera.y, zoom: camera.zoom, angle: camera.angle });
  }
}

function frameTitle(fid) {
  const f = S.ritual.frames[fid];
  return fid === 0 ? '施放' : `${f.spell}(${f.args.map(formatValue).join(', ')})`;
}
function hoverStage(e) {
  if (!S.script) return;
  const fid = renderer.pick(camera, e.clientX, e.clientY, S.t);
  const tip = $('tip');
  if (fid < 0) { tip.hidden = true; return; }
  const f = S.ritual.frames[fid];
  const fs = S.script.frames[fid];
  const done = fs.exit[0] <= S.t;
  tip.textContent = `${frameTitle(fid)}${done ? ` = ${formatValue(fs.values[0])}` : ''}\n第 ${f.order} 次召唤 · 深度 ${f.depth} · 召唤了 ${f.children.length} 个\n点击跳到它被召唤的时刻`;
  tip.style.whiteSpace = 'pre-line';
  placeTip(e.clientX, e.clientY);
}
function clickStage(e) {
  if (!S.script) return;
  const fid = renderer.pick(camera, e.clientX, e.clientY, S.t);
  if (fid <= 0) return;
  seek(S.script.frames[fid].callT + DUR.call * 0.5);
  S.follow = true; S.overview = false;
  setToggle('tgFollow', true); setToggle('btnOverview', false);
}
function placeTip(x, y) {
  const tip = $('tip');
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.min(window.innerWidth - r.width - 8, x + 14)}px`;
  tip.style.top = `${Math.max(8, y - r.height - 12)}px`;
}
function showTimelineTip(t, x, y) {
  const tip = $('tip');
  if (t === null || !S.script) { tip.hidden = true; return; }
  const i = eventAt(S.script, t);
  tip.textContent = describe(i);
  tip.style.whiteSpace = 'normal';
  placeTip(x, y - 10);
}

// ------------------------------------------------------------------ narration
function describe(i) {
  if (!S.ritual || i < 0) return '';
  if (S.script && S.t >= S.script.end && i === S.ritual.events.length - 1 && S.script.ok) return `施放完成 = ${formatValue(S.ritual.result)}`;
  const e = S.ritual.events[i];
  const sg = S.program.sigils[S.ritual.frames[e.frame].sigil];
  const where = `〔${frameTitle(e.frame)}〕`;
  switch (e.type) {
    case 'enter': return `${where} 求值 ${snippet(sg.nodes[e.node])}`;
    case 'exit': return `${where} ${snippet(sg.nodes[e.node])} → ${formatValue(e.value)}`;
    case 'call': return `${where} 召唤 ${frameTitle(e.child)}`;
    case 'return': return `〔${frameTitle(e.frame)}〕 回归 → ${formatValue(e.value)}`;
    case 'echo': return `〔${frameTitle(e.frame)}〕 回响：答案早已算过 = ${formatValue(e.value)}（第 ${S.ritual.frames[e.source].order} 次召唤记得它）`;
    case 'error': return `${where} 法阵崩裂：${e.message}`;
    default: return '';
  }
}
function snippet(node) {
  const text = S.program.source.slice(node.start, node.end).replace(/\s+/g, ' ');
  return text.length > 38 ? `${nodeLabel(node)} …` : text;
}

function updateHud(i) {
  const r = S.ritual, s = S.script;
  if (!r) return;
  $('hudStep').textContent = describe(i);
  let calls = 0, echoes = 0, depth = 0;
  if (i >= 0) {
    for (let k = 1; k < r.frames.length; k++) if (s.frames[k].callT <= S.t) { if (r.frames[k].status === 'echo') echoes++; else calls++; }
    const e = r.events[i];
    depth = r.frames[e.type === 'call' ? e.child : e.frame].depth;
  }
  $('chipCalls').textContent = `召唤 ${calls} / ${r.frames.length - 1 - r.stats.echoes}${r.stats.echoes ? ` · 回响 ${echoes}` : ''}`;
  $('chipDepth').textContent = `深度 ${depth}`;
  $('chipStep').textContent = `第 ${Math.max(0, i + 1)} / ${r.events.length} 步`;
  const res = $('result');
  const finished = S.t >= s.end - 1e-6 && !S.morph;
  if (finished) {
    res.hidden = false;
    if (r.error) {
      res.className = 'result bad';
      res.innerHTML = `<span class="r-label">法阵崩裂</span><span class="r-value"></span>`;
      res.querySelector('.r-value').textContent = r.error.message;
    } else {
      res.className = 'result';
      res.innerHTML = `<span class="r-label">${r.truncated ? '完整结果（只展示了一部分）' : '施放结果'}</span><span class="r-value"></span><span class="r-note"></span>`;
      res.querySelector('.r-value').textContent = formatValue(r.result);
      res.querySelector('.r-note').textContent = r.truncated
        ? `完整运行共 ${r.stats.full?.calls ?? '?'} 次召唤`
        : `${r.stats.calls} 次召唤${r.stats.echoes ? ` · ${r.stats.echoes} 次回响` : ''} · 最深 ${r.stats.maxDepth} 层 · ${r.events.length} 步`;
      if (r.stats.echoes && r.naiveCalls) {
        // what forgetting would have cost, in ritual time at 1x
        const perCall = s.end / Math.max(1, r.stats.calls);
        const memo = document.createElement('span');
        memo.className = 'r-memo';
        memo.textContent = `不记忆要召唤 ${bigNumber(r.naiveCalls)} 次${r.naiveCalls > 50 * r.stats.calls ? `，这场仪式要演约 ${longTime(r.naiveCalls * perCall)}` : ''}`;
        res.appendChild(memo);
      }
    }
  } else res.hidden = true;
}

// ------------------------------------------------------------------ shelf + codex
function renderShelf(program = S.program) {
  const box = $('sigils');
  box.textContent = '';
  if (!program || !renderer.theme) return;
  program.spells.forEach((sp) => {
    const geo = layoutSigil(sp, program);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'sigil-card';
    card.title = `查看 ${sp.name} 的法阵印记`;
    const c = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(88 * dpr);
    drawSigil(c, geo, 88 * dpr);
    const label = document.createElement('span');
    label.textContent = `${sp.name}(${sp.params.map((p) => p.name).join(', ')})`;
    card.append(c, label);
    card.addEventListener('click', () => openCodex(sp, geo));
    box.append(card);
  });
}

function drawSigil(c, geo, size) {
  const g = c.getContext('2d');
  const th = renderer.theme;
  const atlas = new SigilAtlas(geo, th);
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  g.translate(c.width / 2, c.height / 2);
  const s = size / 2140;
  g.scale(s, s);
  for (const layer of ['band', 'star', 'core']) atlas.drawLayer(g, layer, s, th.glow && size > 300);
  g.restore();
}

let codexSVG = '';
let codexName = '';
function openCodex(sp, geo) {
  const th = renderer.theme;
  $('codexTitle').textContent = `${sp.name}(${sp.params.map((p) => p.name).join(', ')}) 的印记`;
  $('codexSrc').textContent = S.program ? sp.text : '';
  const c = $('codexCanvas');
  const bg = c.getContext('2d');
  bg.setTransform(1, 0, 0, 1, 0, 0);
  const grad = bg.createRadialGradient(360, 330, 0, 360, 360, 520);
  grad.addColorStop(0, th.bg0); grad.addColorStop(1, th.bg1);
  bg.fillStyle = grad; bg.fillRect(0, 0, 720, 720);
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = 720;
  drawSigil(tmp, geo, 700);
  bg.drawImage(tmp, 0, 0);
  codexSVG = sigilToSVG(geo, th, { title: `${sp.name} · Arcana` });
  codexName = sp.name;
  $('codexDownload').hidden = inFrame;
  $('codexNote').textContent = '';
  $('codex').showModal();
}
$('codexClose').addEventListener('click', () => $('codex').close());
$('codex').addEventListener('click', (e) => { if (e.target === $('codex')) $('codex').close(); });
$('codexCopy').addEventListener('click', () => {
  const done = () => { $('codexNote').textContent = '已复制 SVG，可直接粘贴到设计工具或网页里'; };
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = codexSVG; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch { $('codexNote').textContent = '复制被浏览器拒绝了，请换用下载'; }
    ta.remove();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(codexSVG).then(done, fallback);
  else fallback();
});
$('codexDownload').addEventListener('click', () => {
  const blob = new Blob([codexSVG], { type: 'image/svg+xml' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${codexName}-sigil.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// ------------------------------------------------------------------ layout + camera
function layout() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.resize(w, h, dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  const narrow = window.matchMedia('(max-width: 860px)').matches;
  const panel = $('grimoire').getBoundingClientRect();
  const dock = $('dock').getBoundingClientRect();
  const left = !narrow ? panel.right + 8 : 0;
  const top = narrow ? 56 : 8;
  const bottom = dock.top - 8;
  const vw = Math.max(200, w - left), vh = Math.max(160, bottom - top);
  camera.setView(left + vw / 2, top + vh / 2, vw, vh);
}
window.addEventListener('resize', layout);

function updateCamera(dt, snap = false) {
  if (!S.script) return;
  const d = renderer.data;
  if (S.overview) {
    camera.fit(d.mandala.bounds);
  } else if (S.follow) {
    const f = renderer.focus(S.t);
    if (f.finale) camera.fit(d.mandala.bounds);
    else {
      const crowd = 1 + 0.32 * Math.log2(Math.max(1, (S.playing ? S.speed : 1) / 3));
      const zoom = (Math.min(camera.view.w, camera.view.h) * 0.4) / f.r / crowd;
      camera.aim(f.x, f.y, zoom, S.rotate ? -f.rot : 0);
    }
  }
  if (snap) camera.snap(); else camera.update(dt, S.playing && S.speed > 6 ? 0.6 : 0.42);
  // a short tremor when a circle cracks
  const te = S.t - d.errorT;
  if (te >= 0 && te < 0.7 && !reducedMotion) {
    const a = (1 - te / 0.7) * 9;
    camera.shakeX = Math.sin(te * 90) * a; camera.shakeY = Math.cos(te * 77) * a;
  } else { camera.shakeX = 0; camera.shakeY = 0; }
}

// ------------------------------------------------------------------ main loop
let lastTime = performance.now();
let liveSpan = null;
function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (S.script) {
    const prevT = S.t;
    if (S.playing) {
      S.t = Math.min(S.script.total, S.t + dt * S.speed);
      if (S.t >= S.script.total) pause();
      // sounds for every event crossed in this step
      const i0 = eventAt(S.script, prevT), i1 = eventAt(S.script, S.t);
      if (S.sound && i1 > S.soundEvent) {
        for (let i = Math.max(i0 + 1, S.soundEvent + 1); i <= i1; i++) {
          const e = S.ritual.events[i];
          if (e.type === 'call') chimes.play('call', { depth: S.ritual.frames[e.child].depth });
          else if (e.type === 'return') chimes.play('return', { depth: S.ritual.frames[e.frame].depth });
          else if (e.type === 'error') chimes.play('error');
          else if (e.type === 'echo') chimes.play('echo', { depth: S.ritual.frames[e.frame].depth });
          else if (e.type === 'exit' && S.speed <= 4) chimes.play('exit', { ring: S.program.sigils[S.ritual.frames[e.frame].sigil].nodes[e.node].depth });
        }
      }
      S.soundEvent = Math.max(S.soundEvent, i1);
      if (S.sound && prevT < S.script.end && S.t >= S.script.end && S.script.ok) chimes.play('finale');
    }
    const i = eventAt(S.script, S.t);
    if (i !== S.lastEvent) {
      S.lastEvent = i;
      updateHud(i);
      const e = S.ritual.events[i];
      const fin = S.t >= S.script.end;
      if (e && !fin && (e.type === 'enter' || e.type === 'exit' || e.type === 'error')) {
        const node = S.program.sigils[S.ritual.frames[e.frame].sigil].nodes[e.node];
        liveSpan = { start: node.start, end: node.end };
      } else if (e && !fin && e.type === 'call') {
        const node = S.program.sigils[S.ritual.frames[e.frame].sigil].nodes[e.node];
        liveSpan = { start: node.start, end: node.end };
      } else liveSpan = null;
      if (editor.value === S.compiledSource) { editor.setLive(liveSpan); if (S.playing) editor.reveal(liveSpan); }
      else editor.setLive(null);
    }
    if (S.morph) {
      const p = clamp01((now - S.morph.start) / 1000 / S.morph.dur);
      const pp = S.morph.dir > 0 ? p : 1 - p;
      camera.fit(S.morph.box || morphBounds(S.morph, pp), 0.74);
      if (p === 0) camera.snap(); else camera.update(dt, 0.25);
      renderer.renderMorph(S.morph, pp, camera, { ambient: now / 1000, reduced: reducedMotion });
      if (p >= 1) { S.morph = null; S.lastEvent = -2; }
    } else {
      updateCamera(dt);
      renderer.render(S.t, camera, { ambient: now / 1000, labels: S.labels, reduced: reducedMotion });
    }
    timeline.draw(S.t);
    $('clock').textContent = `${S.t.toFixed(1)}s / ${S.script.total.toFixed(1)}s · ${S.speed}×`;
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ boot
function boot() {
  applyTheme();
  layout();
  const hash = location.hash.replace('#', '');
  const draft = store.get('draft');
  if (hash && EXAMPLES.some((e) => e.id === hash)) {
    loadExample(hash, false);
  } else if (draft) {
    editor.value = draft;
    $('blurb').textContent = '你上次写到这里的咒文。';
    select.value = '';
    if (!compileAndPerform({ autoplay: false })) loadExample(DEFAULT_EXAMPLE, false);
  } else {
    loadExample(DEFAULT_EXAMPLE, false);
  }
  requestAnimationFrame((t) => { lastTime = t; frame(t); });
  if (document.fonts?.ready) document.fonts.ready.then(() => { layout(); renderShelf(); });
}
window.addEventListener('hashchange', () => {
  const id = location.hash.replace('#', '');
  if (EXAMPLES.some((e) => e.id === id)) loadExample(id, true);
});
boot();

// exposed for automated checks
window.__arcana = { S, camera, renderer, seek, play, pause, loadExample, toggleMemo: () => $('tgMemo').click() };
