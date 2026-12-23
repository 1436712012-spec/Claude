'use strict';
/* ============================================================
   慢光之城 · UI, input, main loop
   ============================================================ */
const $ = (id) => document.getElementById(id);
const store = {
  get() { try { return JSON.parse(localStorage.getItem('slc-progress') || '{}'); } catch (e) { return {}; } },
  set(v) { try { localStorage.setItem('slc-progress', JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};

const isTouch = () => document.body.classList.contains('touch');
/* whichever hand spoke last decides the layout: thumbs or keyboard */
function setTouch(v) { if (v === isTouch()) return; document.body.classList.toggle('touch', v); if (!$('hudL').hidden) $('touch').hidden = !v; }
/* {Q} and friends in a text become the key, or the place on the screen */
const words = (s) => s.replace(/\{(\w+)\}/g, (_, k) => (isTouch() ? { MOVE: '左下角的摇杆' }[k] || '右下角' : { MOVE: ' WASD 或方向键', S: 'Shift' }[k] || k));

const UI = {
  screens: ['title', 'select', 'intro', 'pause', 'result'], pending: null, job: null,
  show(id) { for (const s of this.screens) $(s).hidden = s !== id; },
  hud(on) { for (const id of ['hudL', 'hudR', 'abil']) $(id).hidden = !on; $('touch').hidden = !(on && isTouch()); $('zone').hidden = Game.mode === 'lab'; },
  tip(html) { const el = $('tip'), run = Game.runId; el.style.opacity = 0; setTimeout(() => { if (Game.runId !== run || (Game.mode !== 'play' && Game.mode !== 'lab')) return; el.innerHTML = words(html); el.style.opacity = 1; }, 180); clearTimeout(this.tipT); this.tipT = setTimeout(() => { el.style.opacity = 0; }, 9000); },
  stars(n) { return `${'★'.repeat(n)}<span style="color:#2a3350">${'★'.repeat(3 - n)}</span>`; },
  load(def, i, mode) { PHYS.ct = def.ct || 7; Game.load(def, i); Game.mode = mode; Game.input.x = Game.input.y = 0; R.buildBG(); },

  title() {
    this.job = null; this.load(LAB, -1, 'title');
    this.show('title'); this.hud(false); $('lab').hidden = true; $('tip').innerHTML = '';
  },

  /* ---------- the day's district ---------- */
  streak(rec, day) { let n = 0, d = rec[Daily.dateOf(day)] ? day : day - 1; while (rec[Daily.dateOf(d)]) { n++; d--; } return n; },
  daily() {
    const day = Daily.dayOf(), def = Daily.known(day); if (def) { this.intro(def, -2); return; }
    this.show('intro'); this.hud(false); $('iNo').textContent = `今日街区 · ${Daily.dateOf(day)}`; $('iName').textContent = '正在铺今天的街道'; $('iStory').textContent = '先让求解器走一遍，确认这张地图真的能不被看见地走完。'; $('iLesson').textContent = ''; $('iReq').textContent = '';
    $('bGo').hidden = $('bOracle').hidden = true; this.job = this.search(day);
  },
  *search(day) {                 // a date the table does not cover: same maps, checked here instead of beforehand
    for (let a = 0; a < 36; a++) {
      const def = Daily.make(day, a); PHYS.ct = def.ct; yield; if (!Daily.sound(def)) continue;
      const sol = yield* Solver.solve(def, { horizon: 80, margins: Solver.MARGINS.slice(0, 2) }); PHYS.ct = def.ct;
      if (sol && !sol.run.seen) { def.par = Daily.parFor(sol.plan.time); return def; }
    }
    return null;
  },
  work() { const t0 = performance.now(); let r; do r = this.job.next(); while (!r.done && performance.now() - t0 < 12); if (r.done) { this.job = null; if (r.value) this.intro(r.value, -2); else { $('iName').textContent = '今天的街道没铺成'; $('iStory').textContent = '求解器没有找到合适的地图，先去别的街区送信吧。'; } } },

  select() {
    const prog = store.get(), best = prog.best || {}, grid = $('lvGrid'), rec = prog.daily || {}, day = Daily.dayOf(), date = Daily.dateOf(day), today = Daily.known(day), mine = rec[date], run = this.streak(rec, day); grid.innerHTML = '';
    const card = (cls, no, nm, st, ds, f) => { const b = document.createElement('button'); b.className = 'lv' + cls; b.type = 'button'; b.innerHTML = `<span class="no">${no}</span><span class="nm">${nm}</span><span class="st">${st}</span><span class="ds">${ds}</span>`; b.onclick = () => { Audio.sfx('ui'); f(); }; grid.appendChild(b); };
    card(' day', `今日街区 · ${date}`, today ? today.name : '今天的街道', this.stars(mine ? mine.s : 0), (today ? `${today.tag}，光速每秒 ${today.ct} 格。` : '') + (mine ? `今天最快 ${mine.t.toFixed(1)} 秒。` : '每天一张新地图。') + (run > 1 ? `已经连续送了 ${run} 天。` : ''), () => this.daily());
    LEVELS.forEach((L, i) => card('', `第 ${i + 1} 街区 · ${L.en}`, L.name, this.stars(prog[L.id] || 0), words(L.lesson).split('。')[0] + '。' + (best[L.id] ? ` 最快 ${best[L.id].toFixed(1)} 秒。` : ''), () => this.intro(L, i)));
    this.show('select');
  },
  intro(L, i) {
    this.pending = { L, i }; const d = L.daily !== undefined, prog = store.get(), rec = prog.daily || {}, mine = rec[L.en];
    $('iNo').textContent = d ? `今日街区 · ${L.en} · ${L.tag}` : `第 ${i + 1} 街区 · ${L.en}`; $('iName').textContent = L.name;
    $('iStory').textContent = L.story; $('iLesson').textContent = words(L.lesson);
    $('iReq').textContent = `★ 送达全部信件  ★ 不触发任何警报  ★ ${L.par} 秒内完成` + (d && mine ? ` · 今天最快 ${mine.t.toFixed(1)} 秒` : '');
    this.load(L, i, 'intro'); $('bGo').hidden = $('bOracle').hidden = false;
    this.show('intro'); this.hud(false); $('tip').innerHTML = ''; $('bGo').focus();
  },
  start() {
    const { L, i } = this.pending; this.load(L, i, 'play');
    R.hope(); this.show(null); this.hud(true); $('lab').hidden = true; this.abilities(L.abilities);
    $('hLv').textContent = L.daily !== undefined ? `今日 · ${L.name}` : `${i + 1} · ${L.name}`; $('hStat').hidden = false; if (document.activeElement) document.activeElement.blur();
  },
  again() { this.pending = { L: Game.def, i: Game.lvIndex }; this.start(); },
  abilities(A) { for (const [k, id, tb] of [['dash', 'abDash', 'tDash'], ['watch', 'abWatch', 'tWatch'], ['blink', 'abBlink', 'tBlink']]) { $(id).classList.toggle('locked', !A[k]); $(tb).hidden = !A[k]; } },
  lab() {
    this.load(LAB, -1, 'lab'); Game.labTrue = false; $('sC').value = PHYS.ct; $('vC').textContent = PHYS.ct; $('sW').value = Game.tower.omega; $('vW').textContent = Game.tower.omega.toFixed(1); $('tPer').classList.add('on'); $('tTrue').classList.remove('on');
    this.show(null); this.hud(true); $('lab').hidden = false; $('hLv').textContent = '光之实验室'; $('hStat').hidden = true; this.abilities({ dash: true, blink: true });
    Game.player.blinkN = 99; this.tip(isTouch() ? '用<em>左下角的摇杆</em>移动，<em>点一下地面</em>放出闪光。它在雾里的回声是一个椭圆，两个焦点是光源和你。' : 'WASD 移动 · Shift 冲刺 · E 跃迁 · <em>点击地面放出闪光</em>');
  },
  pause(on) {
    if (on && Game.mode === 'play') { Game.mode = 'paused'; this.show('pause'); $('bResume').focus(); }
    else if (!on && Game.mode === 'paused') { Game.mode = 'play'; this.show(null); if (document.activeElement) document.activeElement.blur(); }
  },
  result(win) {
    const G = Game, S = G.final, L = G.def, i = G.lvIndex, d = L.daily !== undefined; let stars = 0, note = '';
    $('rEye').textContent = win ? '送达' : '被抓住了'; $('rTitle').textContent = win ? `${L.name} · 完成` : '守望者追上了你';
    if (win) {
      stars = 1 + (S.alarms === 0 ? 1 : 0) + (S.time <= L.par ? 1 : 0); const prog = store.get();
      if (d) { const rec = prog.daily = prog.daily || {}, old = rec[L.en]; rec[L.en] = { s: Math.max(stars, old ? old.s : 0), t: Math.min(S.time, old ? old.t : 1e9) }; for (const k of Object.keys(rec).sort().slice(0, -120)) delete rec[k]; const n = this.streak(rec, L.daily); if (n > 1) note = `已经连续送了 ${n} 天。`; }
      else { prog[L.id] = Math.max(prog[L.id] || 0, stars); const b = prog.best = prog.best || {}; if (b[L.id] && S.time < b[L.id]) note = `比上次快了 ${(b[L.id] - S.time).toFixed(1)} 秒。`; b[L.id] = Math.min(b[L.id] || 1e9, S.time); }
      store.set(prog);
    }
    this.card = { L, stars, t: S.time, alarms: S.alarms };
    $('rStars').innerHTML = win ? '★'.repeat(stars) + `<span class="dim">${'★'.repeat(3 - stars)}</span>` : '';
    $('rLine').textContent = win ? (S.alarms === 0 ? '整片街区没有人知道你来过。' : '信送到了，只是有人看见了你。') + note : '他追的是几秒前的你，可你离得太近了。离得越近，延迟越短。';
    const rows = [['用时', S.time.toFixed(1) + ' s'], ['警报', S.alarms], ['被注视的总时长', S.seen.toFixed(1) + ' s'], ['守望者看到的你，最旧的一次', S.oldest > 0 ? S.oldest.toFixed(2) + ' s 前' : '没有过'], ['你的最高速度', S.maxBeta.toFixed(2) + ' c'], ['怀表', S.watchUsed + ' 次'], ['跃迁', S.blinks + ' 次'], ['让守望者愣住', S.confused + ' 次']];
    $('rTable').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
    $('bNext').hidden = !(win && i >= 0 && i < LEVELS.length - 1); $('bShare').hidden = !(win && d); $('bShare').textContent = '复制战绩'; $('shareBox').hidden = true;
    this.show('result'); this.hud(false); $('tip').innerHTML = ''; ($('bNext').hidden ? $('bRetry') : $('bNext')).focus();
  },
  share() {
    const c = this.card, text = `慢光之城 · 今日街区 ${c.L.en}\n${c.L.name}（${c.L.tag}），光速每秒 ${c.L.ct} 格\n${'★'.repeat(c.stars)}${'☆'.repeat(3 - c.stars)} ${c.t.toFixed(1)} 秒，${c.alarms ? c.alarms + ' 次警报' : '没有人看见我'}`;
    const manual = () => { const b = $('shareBox'); b.hidden = false; b.value = text; b.focus(); b.select(); $('bShare').textContent = '长按或 Ctrl+C 复制'; };
    try { navigator.clipboard.writeText(text).then(() => { $('bShare').textContent = '已复制'; }, manual); } catch (e) { manual(); }
  },
  updateHud() {
    const G = Game, p = G.player; if (!p) return;
    const n = G.boxes.filter(b => b.done).length;
    $('hMail').textContent = `${n}/${G.boxes.length}`; $('hTime').textContent = G.t.toFixed(1); $('hAlarm').textContent = G.stats.alarms;
    $('hC').textContent = $('hC2').textContent = PHYS.ct;
    // each ability shows on its key card and on its touch button: how full, how many left, ready or not
    const show = (k, fill, text, off) => { $('f' + k).style.transform = `scaleX(${fill})`; $('t' + k).style.setProperty('--f', fill); $('c' + k).textContent = $('n' + k).textContent = text; $('ab' + k).classList.toggle('off', off); $('t' + k).classList.toggle('off', off); };
    show('Dash', p.dashT > 0 ? p.dashT / 0.65 : 1 - p.dashCD / 2.4, (Math.hypot(p.vx, p.vy) / cpx()).toFixed(2) + 'c', p.dashCD > 0 && p.dashT <= 0);
    show('Watch', p.watchT > 0 ? p.watchT / 3 : p.watch > 0 ? 1 : 0, p.watchT > 0 ? p.watchT.toFixed(1) + 's' : '×' + p.watch, p.watch <= 0 && p.watchT <= 0);
    show('Blink', p.blinkN > 0 ? 1 : 0, G.mode === 'lab' ? '∞' : '×' + p.blinkN, p.blinkN <= 0);
  }
};

/* ---------- input ---------- */
const keys = new Set();
function readInput() {
  if (Game.mode !== 'play' && Game.mode !== 'lab') return;
  let x = 0, y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x--; if (keys.has('KeyD') || keys.has('ArrowRight')) x++;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y--; if (keys.has('KeyS') || keys.has('ArrowDown')) y++;
  if (touch.active) { x = touch.x; y = touch.y; }
  Game.input.x = x; Game.input.y = y;
}
const ownsKeys = () => ['play', 'lab', 'replay', 'oracle', 'over'].includes(Game.mode);     // elsewhere Space and arrows belong to the buttons
addEventListener('keydown', (e) => {
  Audio.init(); const m = Game.mode, c = e.code, live = m === 'play' || m === 'lab';
  if (e.target && e.target.tagName === 'TEXTAREA') return;
  if (ownsKeys() && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
  if (e.repeat && c !== 'ArrowLeft' && c !== 'ArrowRight') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(c); if (live && /^(Key[WASDQE]|Arrow|Shift|Space)/.test(c)) setTouch(false);
  if (live && (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'Space')) Game.tryDash();
  if (live && c === 'KeyQ') Game.tryWatch();
  if (live && c === 'KeyE') Game.tryBlink();
  if (c === 'KeyM') toggleMute();
  if (c === 'KeyR' && (m === 'play' || m === 'paused' || m === 'over')) { UI.again(); return; }
  if (c === 'Enter' && m === 'intro' && !$('bGo').hidden && (!document.activeElement || document.activeElement.tagName !== 'BUTTON')) UI.start();
  if (c === 'Escape') {
    if (m === 'play') UI.pause(true); else if (m === 'paused') UI.pause(false); else if (m === 'lab') UI.title(); else if (m === 'replay') Replay.close(); else if (m === 'oracle') Oracle.close();
    else if (!$('select').hidden) UI.title(); else if (!$('intro').hidden) UI.back();
    return;
  }
  if (m === 'replay') {
    if (c === 'Space') Replay.toggle();
    if (c === 'ArrowLeft') Replay.tau = Math.max(0, Replay.tau - 2);
    if (c === 'ArrowRight') Replay.tau = Math.min(Replay.T, Replay.tau + 2);
    const d = /^Digit(\d)$/.exec(c); if (d) { const v = +d[1] - 1; if (v < Replay.W.length) Replay.setView(v); }
  }
  if (m === 'oracle' && c === 'Space') Oracle.toggle();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' && ownsKeys()) e.preventDefault(); });
addEventListener('blur', () => keys.clear());
// out of sight, the city holds its breath: no humming from a pocket, and nobody walks on while you look away
document.addEventListener('visibilitychange', () => { Audio.sleep(document.hidden); if (document.hidden) { keys.clear(); touch.release(); UI.pause(true); } });
UI.back = () => { UI.job = null; UI.select(); };
function toggleMute() { Audio.setOn(!Audio.on); $('bMute').textContent = $('bMute2').textContent = Audio.on ? '声音 开' : '声音 关'; }

// click a spot in the lab to set off a flash
$('cv').addEventListener('pointerdown', (e) => {
  Audio.init();
  if (Game.mode !== 'lab') return;
  const wx = (e.clientX - R.cx) / R.s, wy = (e.clientY - R.cy) / R.s;
  if (Game.world.solidPx(wx, wy)) return;
  Game.flash(wx, wy, 'click', { note: (Math.random() * 10) | 0, hue: 150 + Math.random() * 90 });
});

/* touch joystick */
const touch = { active: false, x: 0, y: 0, id: null, release() { this.active = false; this.x = this.y = 0; $('knob').style.transform = $('stick').style.transform = ''; } };
setTouch(matchMedia('(pointer: coarse)').matches);
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') setTouch(true); }, true);
(function () {
  const st = $('stick'), kn = $('knob'), M = 46; let bx = 0, by = 0;
  const move = (e) => {
    let dx = e.clientX - bx, dy = e.clientY - by; const d = Math.hypot(dx, dy);
    if (d > M) { dx = dx / d * M; dy = dy / d * M; }
    kn.style.transform = `translate(${dx}px, ${dy}px)`; touch.x = dx / M; touch.y = dy / M;
  };
  // the stick stands at home; a thumb that lands elsewhere on the left side calls it over
  const down = (e) => {
    Audio.init(); if (touch.active) return; touch.active = true; touch.id = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId);
    const r = st.getBoundingClientRect(), hx = r.left + r.width / 2, hy = r.top + r.height / 2; bx = hx; by = hy;
    if (e.currentTarget !== st) { bx = clamp(e.clientX, 64, innerWidth - 64); by = clamp(e.clientY, 64, innerHeight - 64); st.style.transform = `translate(${bx - hx}px, ${by - hy}px)`; }
    move(e);
  };
  for (const el of [st, $('zone')]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', (e) => { if (touch.active && e.pointerId === touch.id) move(e); }); }
  // listened for on the whole window: the stick may have been hidden under the thumb when the run ended
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (e.pointerId === touch.id) touch.release(); }, true);
  $('tDash').addEventListener('pointerdown', () => Game.tryDash());
  $('tWatch').addEventListener('pointerdown', () => Game.tryWatch());
  $('tBlink').addEventListener('pointerdown', () => Game.tryBlink());
})();

/* buttons */
const on = (id, f) => $(id).addEventListener('click', () => { Audio.init(); Audio.sfx('ui'); f(); });
on('bStart', () => { const prog = store.get(); let i = LEVELS.findIndex(L => !prog[L.id]); if (i < 0) i = 0; UI.intro(LEVELS[i], i); });
on('bDaily', () => UI.daily());
on('bSelect', () => UI.select());
on('bLab', () => UI.lab());
on('bBack1', () => UI.title());
on('bBack2', () => UI.back());
on('bGo', () => UI.start());
on('bOracle', () => Oracle.open(UI.pending.L));
on('bOracle2', () => { UI.pending = { L: Game.def, i: Game.lvIndex }; UI.load(Game.def, Game.lvIndex, 'intro'); Oracle.open(Game.def); });
on('bOracle3', () => { UI.pending = { L: Game.def, i: Game.lvIndex }; UI.load(Game.def, Game.lvIndex, 'intro'); Oracle.open(Game.def); });
on('bResume', () => UI.pause(false));
on('bRestart', () => UI.again());
on('bMenu', () => UI.title());
on('bMenu2', () => UI.select());
on('bRetry', () => UI.again());
on('bNext', () => UI.intro(LEVELS[Game.lvIndex + 1], Game.lvIndex + 1));
on('bShare', () => UI.share());
on('bMute', toggleMute);
on('bMute2', toggleMute);
on('bPause', () => UI.pause(true));
on('bLabExit', () => UI.title());
on('bReplay', () => Replay.open());
on('rpClose', () => Replay.close());
on('rpPlay', () => Replay.toggle());
on('rpSpeed', () => { const v = [0.25, 0.5, 1, 2]; Replay.speed = v[(v.indexOf(Replay.speed) + 1) % v.length]; });
on('ocPlay', () => Oracle.toggle());
on('ocView', () => { Oracle.truth = !Oracle.truth; Oracle.buttons(); });
on('ocSpeed', () => { const v = [1, 2, 4]; Oracle.speed = v[(v.indexOf(Oracle.speed) + 1) % v.length]; Oracle.buttons(); });
on('ocTry', () => Oracle.close('go'));
on('ocClose', () => Oracle.close());
$('rpSlider').addEventListener('input', (e) => { Replay.tau = +e.target.value / 1000 * Replay.T; });
$('sC').addEventListener('input', (e) => { PHYS.ct = +e.target.value; $('vC').textContent = PHYS.ct; });
$('sW').addEventListener('input', (e) => { const v = +e.target.value; $('vW').textContent = v.toFixed(1); Game.setTowerSpeed(v); });
on('tPer', () => { Game.labTrue = false; $('tPer').classList.add('on'); $('tTrue').classList.remove('on'); });
on('tTrue', () => { Game.labTrue = true; $('tTrue').classList.add('on'); $('tPer').classList.remove('on'); });

/* ---------- loop ---------- */
let last = performance.now();
function loop(now) {
  const gap = now - last, dt = Math.min(0.05, gap / 1000); last = now;
  readInput();
  R.tune(gap, UI.job || (Game.mode === 'oracle' && Oracle.stage !== 'walk') ? 'busy' : Game.mode);
  try { if (UI.job) UI.work(); if (Game.mode === 'replay') Replay.step(dt); else if (Game.mode === 'oracle') Oracle.step(dt); else Game.update(dt); R.frame(); if (Game.mode === 'play' || Game.mode === 'lab') UI.updateHud(); }
  catch (err) { console.error(err); }
  requestAnimationFrame(loop);
}
R.init(); UI.title(); requestAnimationFrame(loop);
window.SLC = { Game, R, UI, PHYS, LEVELS, Replay, Solver, Daily, Oracle, Audio };
