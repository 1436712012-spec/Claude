'use strict';
/* ============================================================
   慢光之城 · UI, input, main loop
   ============================================================ */
const $ = (id) => document.getElementById(id);
const store = {
  get() { try { return JSON.parse(localStorage.getItem('slc-progress') || '{}'); } catch (e) { return {}; } },
  set(v) { try { localStorage.setItem('slc-progress', JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};

const UI = {
  screens: ['title', 'select', 'intro', 'pause', 'result'],
  show(id) { for (const s of this.screens) $(s).hidden = s !== id; },
  hud(on) { for (const id of ['hudL', 'hudR', 'abil']) $(id).hidden = !on; $('touch').hidden = !(on && document.body.classList.contains('touch')); },
  tip(html) { const el = $('tip'); el.style.opacity = 0; setTimeout(() => { el.innerHTML = html; el.style.opacity = 1; }, 180); clearTimeout(this.tipT); this.tipT = setTimeout(() => { el.style.opacity = 0; }, 9000); },

  title() {
    PHYS.ct = 7; $('sC').value = 7; $('vC').textContent = 7;
    Game.load(LAB, -1); Game.mode = 'title'; R.buildBG();
    this.show('title'); this.hud(false); $('lab').hidden = true; $('tip').innerHTML = '';
  },
  select() {
    const prog = store.get(), grid = $('lvGrid'); grid.innerHTML = '';
    LEVELS.forEach((L, i) => {
      const b = document.createElement('button'); b.className = 'lv'; b.type = 'button';
      const st = prog[L.id] || 0;
      b.innerHTML = `<span class="no">第 ${i + 1} 街区 · ${L.en}</span><span class="nm">${L.name}</span><span class="st">${'★'.repeat(st)}<span style="color:#2a3350">${'★'.repeat(3 - st)}</span></span><span class="ds">${L.lesson.split('。')[0]}。</span>`;
      b.onclick = () => { Audio.sfx('ui'); this.intro(i); };
      grid.appendChild(b);
    });
    this.show('select');
  },
  intro(i) {
    const L = LEVELS[i]; this.pending = i;
    $('iNo').textContent = `第 ${i + 1} 街区 · ${L.en}`; $('iName').textContent = L.name;
    $('iStory').textContent = L.story; $('iLesson').textContent = L.lesson;
    $('iReq').textContent = `★ 送达全部信件  ★ 不触发任何警报  ★ ${L.par} 秒内完成`;
    Game.load(L, i); Game.mode = 'intro'; R.buildBG();
    this.show('intro'); this.hud(false); $('bGo').focus();
  },
  start() {
    PHYS.ct = 7; const i = this.pending; Game.load(LEVELS[i], i); R.buildBG(); Game.mode = 'play';
    this.show(null); this.hud(true); $('lab').hidden = true;
    const A = Game.def.abilities; $('abDash').classList.toggle('locked', !A.dash); $('abWatch').classList.toggle('locked', !A.watch); $('abBlink').classList.toggle('locked', !A.blink);
    $('hLv').textContent = `${i + 1} · ${Game.def.name}`; $('hStat').hidden = false;
  },
  lab() {
    Game.load(LAB, -1); R.buildBG(); Game.mode = 'lab'; Game.labTrue = false;
    this.show(null); this.hud(true); $('lab').hidden = false; $('hLv').textContent = '光之实验室'; $('hStat').hidden = true;
    $('abDash').classList.remove('locked'); $('abWatch').classList.add('locked'); $('abBlink').classList.remove('locked');
    Game.player.blinkN = 99;
    this.tip('WASD 移动 · Shift 冲刺 · E 跃迁 · <em>点击地面放出闪光</em>');
  },
  pause(on) {
    if (on && Game.mode === 'play') { Game.mode = 'paused'; this.show('pause'); $('bResume').focus(); }
    else if (!on && Game.mode === 'paused') { Game.mode = 'play'; this.show(null); }
  },
  result(win, w) {
    const G = Game, S = G.stats, L = G.def, i = G.lvIndex;
    $('rEye').textContent = win ? '送达' : '被抓住了';
    $('rTitle').textContent = win ? `${L.name} · 完成` : '守望者追上了你';
    let stars = 0;
    if (win) { stars = 1 + (S.alarms === 0 ? 1 : 0) + (G.t <= L.par ? 1 : 0); const prog = store.get(); prog[L.id] = Math.max(prog[L.id] || 0, stars); store.set(prog); }
    $('rStars').innerHTML = win ? '★'.repeat(stars) + `<span class="dim">${'★'.repeat(3 - stars)}</span>` : '';
    $('rLine').textContent = win
      ? (S.alarms === 0 ? '整片街区没有人知道你来过。' : '信送到了，只是有人看见了你。')
      : '他追的是几秒前的你，可你离得太近了。离得越近，延迟越短。';
    const rows = [
      ['用时', G.t.toFixed(1) + ' s'], ['警报', S.alarms], ['被注视的总时长', S.seen.toFixed(1) + ' s'],
      ['守望者看到的你，最旧的一次', S.oldest.toFixed(2) + ' s 前'], ['你的最高速度', S.maxBeta.toFixed(2) + ' c'],
      ['怀表', S.watchUsed + ' 次'], ['跃迁', S.blinks + ' 次'], ['让守望者愣住', S.confused + ' 次']
    ];
    $('rTable').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    $('bNext').hidden = !(win && i < LEVELS.length - 1);
    this.show('result'); this.hud(false); $('tip').innerHTML = ''; ($('bNext').hidden ? $('bRetry') : $('bNext')).focus();
  },
  updateHud() {
    const G = Game, p = G.player; if (!p) return;
    const n = G.boxes.filter(b => b.done).length;
    $('hMail').textContent = `${n}/${G.boxes.length}`; $('hTime').textContent = G.t.toFixed(1); $('hAlarm').textContent = G.stats.alarms;
    $('hC').textContent = `c = ${PHYS.ct} 格/秒 · ${PHYS.ct} 格 = 1 秒前`;
    $('fDash').style.transform = `scaleX(${p.dashT > 0 ? p.dashT / 0.65 : 1 - p.dashCD / 2.4})`;
    $('abDash').classList.toggle('off', p.dashCD > 0 && p.dashT <= 0);
    $('cDash').textContent = (Math.hypot(p.vx, p.vy) / cpx()).toFixed(2) + 'c';
    $('cWatch').textContent = p.watchT > 0 ? p.watchT.toFixed(1) + 's' : '×' + p.watch; $('abWatch').classList.toggle('off', p.watch <= 0 && p.watchT <= 0);
    $('fWatch').style.transform = `scaleX(${p.watchT > 0 ? p.watchT / 3 : (p.watch > 0 ? 1 : 0)})`;
    $('cBlink').textContent = G.mode === 'lab' ? '∞' : '×' + p.blinkN; $('abBlink').classList.toggle('off', p.blinkN <= 0);
    $('fBlink').style.transform = `scaleX(${p.blinkN > 0 ? 1 : 0})`;
  }
};

/* ---------- input ---------- */
const keys = new Set();
function readInput() {
  if (Game.mode === 'title') return;
  let x = 0, y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x--; if (keys.has('KeyD') || keys.has('ArrowRight')) x++;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y--; if (keys.has('KeyS') || keys.has('ArrowDown')) y++;
  if (touch.active) { x = touch.x; y = touch.y; }
  Game.input.x = x; Game.input.y = y;
}
addEventListener('keydown', (e) => {
  Audio.init();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  const live = Game.mode === 'play' || Game.mode === 'lab';
  if (live && (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space')) Game.tryDash();
  if (live && e.code === 'KeyQ') Game.tryWatch();
  if (live && e.code === 'KeyE') Game.tryBlink();
  if (e.code === 'Escape' && Game.mode !== 'replay') { if (Game.mode === 'play') UI.pause(true); else if (Game.mode === 'paused') UI.pause(false); else if (Game.mode === 'lab') UI.title(); }
  if (e.code === 'KeyR' && (Game.mode === 'play' || Game.mode === 'paused' || (Game.mode === 'over'))) { UI.pending = Game.lvIndex; UI.start(); }
  if (e.code === 'Enter' && Game.mode === 'intro') UI.start();
  if (e.code === 'KeyM') toggleMute();
  if (Game.mode === 'replay') {
    if (e.code === 'Space') { Replay.playing = !Replay.playing; if (Replay.playing && Replay.tau >= Replay.T) Replay.tau = 0; }
    if (e.code === 'ArrowLeft') Replay.tau = Math.max(0, Replay.tau - 2);
    if (e.code === 'ArrowRight') Replay.tau = Math.min(Replay.T, Replay.tau + 2);
    if (e.code === 'Escape') Replay.close();
    const d = /^Digit(\d)$/.exec(e.code); if (d) { const v = +d[1] - 1; if (v < Replay.W.length) Replay.setView(v); }
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
function toggleMute() { Audio.setOn(!Audio.on); $('bMute').textContent = Audio.on ? '声音 开' : '声音 关'; }

// click a spot in the lab to set off a flash
$('cv').addEventListener('pointerdown', (e) => {
  Audio.init();
  if (Game.mode !== 'lab') return;
  const wx = (e.clientX - R.cx) / R.s, wy = (e.clientY - R.cy) / R.s;
  Game.flash(wx, wy, 'click', { note: (Math.random() * 10) | 0, hue: 150 + Math.random() * 90 });
});

/* touch joystick */
const touch = { active: false, x: 0, y: 0, id: null };
if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
(function () {
  const st = $('stick'), kn = $('knob');
  const move = (e) => {
    const r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), m = 46;
    if (d > m) { dx = dx / d * m; dy = dy / d * m; }
    kn.style.transform = `translate(${dx}px, ${dy}px)`; touch.x = dx / m; touch.y = dy / m;
  };
  st.addEventListener('pointerdown', (e) => { Audio.init(); touch.active = true; touch.id = e.pointerId; st.setPointerCapture(e.pointerId); move(e); });
  st.addEventListener('pointermove', (e) => { if (touch.active && e.pointerId === touch.id) move(e); });
  const up = () => { touch.active = false; touch.x = touch.y = 0; kn.style.transform = ''; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  $('tDash').addEventListener('pointerdown', () => Game.tryDash());
  $('tWatch').addEventListener('pointerdown', () => Game.tryWatch());
  $('tBlink').addEventListener('pointerdown', () => Game.tryBlink());
})();

/* buttons */
const on = (id, f) => $(id).addEventListener('click', () => { Audio.init(); Audio.sfx('ui'); f(); });
on('bStart', () => { const prog = store.get(); let i = LEVELS.findIndex(L => !prog[L.id]); UI.intro(i < 0 ? 0 : i); });
on('bSelect', () => UI.select());
on('bLab', () => UI.lab());
on('bBack1', () => UI.title());
on('bBack2', () => UI.select());
on('bGo', () => UI.start());
on('bResume', () => UI.pause(false));
on('bRestart', () => { UI.pending = Game.lvIndex; UI.start(); });
on('bMenu', () => UI.title());
on('bMenu2', () => UI.select());
on('bRetry', () => { UI.pending = Game.lvIndex; UI.start(); });
on('bNext', () => UI.intro(Game.lvIndex + 1));
on('bMute', toggleMute);
on('bPause', () => UI.pause(true));
on('bLabExit', () => UI.title());
on('bReplay', () => Replay.open());
on('rpClose', () => Replay.close());
on('rpPlay', () => { Replay.playing = !Replay.playing; if (Replay.playing && Replay.tau >= Replay.T) Replay.tau = 0; });
on('rpSpeed', () => { const s = [0.25, 0.5, 1, 2]; Replay.speed = s[(s.indexOf(Replay.speed) + 1) % s.length]; });
$('rpSlider').addEventListener('input', (e) => { Replay.tau = +e.target.value / 1000 * Replay.T; });
$('sC').addEventListener('input', (e) => { PHYS.ct = +e.target.value; $('vC').textContent = PHYS.ct; });
$('sW').addEventListener('input', (e) => { const v = +e.target.value; $('vW').textContent = v.toFixed(1); if (Game.tower) Game.tower.omega = v; });
on('tPer', () => { Game.labTrue = false; $('tPer').classList.add('on'); $('tTrue').classList.remove('on'); });
on('tTrue', () => { Game.labTrue = true; $('tTrue').classList.add('on'); $('tPer').classList.remove('on'); });

/* ---------- loop ---------- */
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  readInput();
  try { if (Game.mode === 'replay') Replay.step(dt); Game.update(dt); R.frame(); if (Game.mode === 'play' || Game.mode === 'lab') UI.updateHud(); }
  catch (err) { console.error(err); }
  requestAnimationFrame(loop);
}
R.init(); UI.title(); requestAnimationFrame(loop);
window.SLC = { Game, R, UI, PHYS, LEVELS, Replay };
