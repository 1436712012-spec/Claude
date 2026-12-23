'use strict';
/* ============================================================
   慢光之城 · oracle — every version of you that nobody has seen

   1 flood     the solver's search, drawn as it happens: all couriers who could be
               standing somewhere at this moment without ever having been seen.
               If the answer is glimpsed when walked for real, the spot is marked red
               and the flood starts again around it
   2 collapse  the first of them to reach the gate is the answer; walk back along it
   3 walk      a courier walks that route in a real copy of the game, while the screen
               shows whose light reaches whom
   ============================================================ */
const Oracle = {
  FIELDS: ['def', 'world', 't', 'player', 'watchers', 'flashes', 'lamps', 'tower', 'pigeons', 'boxes', 'gate', 'stats', 'god', 'won'],
  stage: '', def: null, back: 'intro', truth: true, playing: true, speed: 1,

  open(def, back) {
    this.def = def; this.back = back; this.stage = 'flood'; this.tau = 0; this.tier = def.tier || 0; this.plan = null; this.demo = null; this.spare = null; this.avoid = []; this.round = 0; this.playing = true; this.speed = 1; this.truth = true; this.note = '';
    PHYS.ct = def.ct || 7; Game.mode = 'oracle'; Game.god = true;
    const W = Game.world; this.heat = new Float32Array(W.w * W.h); this.got = new Uint8Array(W.w * W.h); this.edge = new Float32Array(W.w * W.h); this.was = new Uint8Array(W.w * W.h); this.letters = Game.boxes.length;
    this.px = document.createElement('canvas'); this.px.width = W.w; this.px.height = W.h;
    this.tracks = Solver.tracks(def, 114); this.gen = Solver.plan(def, { margin: Solver.MARGINS[this.tier], tracks: this.tracks });
    UI.show(null); UI.hud(false); $('tip').innerHTML = ''; $('oracle').hidden = false; $('rpHead').hidden = false; this.buttons();
  },
  close(next) { $('oracle').hidden = true; $('rpHead').hidden = true; this.stage = ''; this.gen = null; this.demo = null; Game.god = false; if (next === 'go') UI.start(); else UI.intro(this.def, Game.lvIndex); },
  buttons() {
    const w = this.stage === 'walk'; $('ocPlay').hidden = $('ocView').hidden = $('ocSpeed').hidden = !w;
    $('ocPlay').textContent = this.demo && this.demo.mode !== 'play' ? '再看一遍' : this.playing ? '暂停' : '播放'; $('ocView').textContent = this.truth ? '换成你的视角' : '换成真实视角'; $('ocSpeed').textContent = this.speed + '×';
  },
  restart() { this.demo = Game.headless(this.def); this.demo.audible = true; this.plan.pts.forEach(q => { q.done = false; }); this.acc = 0; this.playing = true; this.buttons(); },
  toggle() { if (this.stage !== 'walk') return; if (this.demo.mode !== 'play') this.restart(); else { this.playing = !this.playing; this.buttons(); } },

  /* ---------- time ---------- */
  step(dt) {
    if (this.stage === 'flood') {
      const r = Solver.slice(this.gen, PHYS.ct, 12, v => v);         // one step of the city's time per frame, or as much as fits
      if (!r.done) { if (r.value) this.front(r.value); return; }
      if (r.value) { this.found = r.value; this.stage = 'check'; this.gen = Solver.walk(this.def, r.value); return; }
      this.tighter();                                                // nobody got through with that much room
    } else if (this.stage === 'check') {                             // no answer is shown before it has been walked for real
      const r = Solver.slice(this.gen, PHYS.ct, 12); if (!r.done) return; const run = r.value, safe = run.win && run.alarms === 0;
      if (safe && !run.seen) { this.accept(this.found, run); return; }
      if (safe && (!this.spare || run.seen < this.spare.run.seen)) this.spare = { plan: this.found, run };
      if (!run.glimpses.length || this.round >= Solver.REFINE) { this.tighter(); return; }
      this.round++; this.avoid.push(...run.glimpses); this.say(`真走一遍，第 ${run.glimpses[0].t.toFixed(1)} 秒被看见了，绕开那里重找`); this.flood();
    } else if (this.stage === 'collapse') {
      this.u += dt / 1.8; for (let i = 0; i < this.heat.length; i++) { this.heat[i] *= Math.exp(-dt * 2.2); this.edge[i] *= Math.exp(-dt * 4); }
      if (this.u >= 1.25) { this.stage = 'walk'; this.restart(); }
    } else if (this.stage === 'walk' && this.playing && this.demo.mode === 'play') {
      this.acc = Math.min(this.acc + dt * this.speed, 0.25);
      while (this.acc >= 1 / 60 && this.demo.mode === 'play') { this.acc -= 1 / 60; Solver.steer(this.demo, this.plan, this.demo.t); this.demo.update(1 / 60); }
      if (this.demo.mode !== 'play') this.buttons();
    } else if (this.stage === 'walk' && this.playing) this.demo.update(dt);   // let the last light fade
  },
  say(text) { this.note = text; this.noteT = performance.now(); },      // why the light is pouring in again: shown for a moment, then the count returns
  flood() { this.stage = 'flood'; this.heat.fill(0); this.was.fill(0); this.tau = 0; this.gen = Solver.plan(this.def, { margin: Solver.MARGINS[this.tier], tracks: this.tracks, avoid: this.avoid }); },
  tighter() {                                                        // squeeze a little closer to the light; settle for an alarm-free walk only at the very end
    this.avoid = []; this.round = 0;
    if (++this.tier < Solver.MARGINS.length) { this.say('没有路，贴着光再近一点，重新出发'); this.flood(); } else if (this.spare) this.accept(this.spare.plan, this.spare.run); else this.stage = 'none';
  },
  accept(plan, run) { this.plan = plan; this.run = run; this.stage = 'collapse'; this.u = 0; Audio.sfx('win'); },
  front(v) {
    this.tau = v.k * Solver.STEP; const now = new Uint8Array(this.heat.length); this.got.fill(0); this.alive = v.front.length;
    for (const st of v.front) { const i = st % v.N; let m = ((st % v.NM) / v.N) | 0, n = 0; while (m) { n += m & 1; m >>= 1; } if (now[i] < 255) now[i]++; if (n > this.got[i]) this.got[i] = n; }
    // still water is dim, the moving shoreline glows
    for (let i = 0; i < now.length; i++) { this.edge[i] = now[i] && !this.was[i] ? 1 : this.edge[i] * 0.72; this.heat[i] = now[i] ? lerp(this.heat[i], 0.5 + 0.09 * Math.min(4, Math.log2(now[i])), 0.6) : this.heat[i] * 0.72; this.was[i] = now[i] ? 1 : 0; }
  },

  /* ---------- drawing ---------- */
  frame() {
    const G = Game, x = R.x, keep = {}; for (const f of this.FIELDS) keep[f] = G[f];
    try {
      if (this.stage === 'walk') { for (const f of this.FIELDS) G[f] = this.demo[f]; G.god = this.truth || this.demo.god; if (this.truth) this.drawTruth(x); else this.drawEyes(x); }
      else { G.god = true; G.t = this.tau; G.flashes = []; this.drawFlood(x); }
    } finally { Object.assign(G, keep); G.mode = 'oracle'; }
    const head = this.caption(); if ($('rpHead').textContent !== head) $('rpHead').textContent = head;
    const f = this.stage === 'walk' ? this.demo.t / this.plan.time : this.stage === 'flood' ? this.tau / 110 : 1; $('ocFill').style.transform = `scaleX(${clamp(f, 0, 1)})`;
    $('ocTime').textContent = this.stage === 'walk' ? `${Math.min(this.demo.t, this.plan.time).toFixed(1)} / ${this.plan.time.toFixed(1)} s` : `${this.tau.toFixed(1)} s`;
  },
  caption() {
    const P = this.plan, d = this.demo;
    if (this.stage === 'flood') return this.note && performance.now() - this.noteT < 2200 ? this.note : `第 ${this.tau.toFixed(1)} 秒，还有 ${this.alive || 1} 个你没被看见`;
    if (this.stage === 'check') return '找到一条路，先走一遍确认';
    if (this.stage === 'none') return '在求解器的走法里，没有人能不被看见地走到城门';
    if (this.stage === 'collapse') return `搜过 ${P.states.toLocaleString('zh-CN')} 种没被看见的可能，这一个最早走到城门`;
    if (d.mode !== 'play') return d.won ? `${P.time.toFixed(1)} 秒，` + (d.stats.seen ? '有人瞥见过他一眼，但没有拉响警报' : '没有一个守望者看见过他') : '演示中断了';
    const k = Math.floor(d.t / Solver.STEP), left = d.boxes.filter(b => !b.done).length; let n = 0; while (P.pts[k + 1 + n] && !P.pts[k + 1 + n].jump && P.pts[k + 1 + n].x === P.pts[k].x && P.pts[k + 1 + n].y === P.pts[k].y) n++;
    if (P.pts.slice(k + 1, k + 4).some(q => q.jump)) return '看准空隙，跃迁';
    if (n > 1) return `在这里等 ${(n * Solver.STEP).toFixed(1)} 秒`;
    return left ? `还有 ${left} 封信` : '信送完了，去城门';
  },
  hue(f, w) {                                // no letters yet → all delivered: cyan, violet, rose, gold
    const S = [[70, 205, 255], [142, 118, 255], [255, 104, 168], [255, 198, 92]], q = f * 3, i = Math.min(2, q | 0), u = q - i; return [0, 1, 2].map(k => lerp(lerp(S[i][k], S[i + 1][k], u), 255, w));
  },
  base(x, dim) {
    const wd = Game.world; R.camera(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#060a16'; x.fillRect(0, 0, R.cv.width, R.cv.height);
    const S = R.s * R.dpr; x.setTransform(S, 0, 0, S, R.cx * R.dpr, R.cy * R.dpr); x.drawImage(R.bg, 0, 0, wd.pw, wd.ph); x.fillStyle = `rgba(4,7,16,${dim})`; x.fillRect(0, 0, wd.pw, wd.ph);
  },
  watcherAt(x, q, alpha) { x.save(); x.globalAlpha = alpha; R.cone(x, q.x, q.y, q.a, Math.floor(q.s / 10), 1); x.restore(); x.save(); x.translate(q.x, q.y); x.rotate(q.a); x.fillStyle = '#0d1020'; x.strokeStyle = '#ffc46b'; x.lineWidth = 2; x.beginPath(); x.moveTo(13, 0); x.lineTo(-9, 10); x.quadraticCurveTo(-14, 0, -9, -10); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#ffc46b'; x.beginPath(); x.arc(5, 0, 3.2, 0, TAU); x.fill(); x.restore(); },
  drawFlood(x) {
    const wd = Game.world, c = this.px.getContext('2d'), im = c.createImageData(wd.w, wd.h), D = im.data;
    this.base(x, 0.45);
    for (let i = 0; i < this.heat.length; i++) { const e = this.edge[i], q = this.hue(this.got[i] / (this.letters || 1), e * 0.45); D[i * 4] = q[0]; D[i * 4 + 1] = q[1]; D[i * 4 + 2] = q[2]; D[i * 4 + 3] = 255 * clamp(this.heat[i] * 0.82 + e * 0.4, 0, 1); }
    c.putImageData(im, 0, 0);
    x.save(); x.globalCompositeOperation = 'lighter'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(this.px, 0, 0, wd.pw, wd.ph);
    if (Game.tower) { x.globalAlpha = 0.55; R.beam(x, cpx()); } x.restore();
    x.drawImage(R.walls, 0, 0, wd.pw, wd.ph);
    x.save(); x.globalCompositeOperation = 'lighter';                 // one grain of light per possible courier position
    for (let i = 0; i < this.heat.length; i++) { const h = this.heat[i], e = this.edge[i]; if (h < 0.2) continue; const q = this.hue(this.got[i] / (this.letters || 1), 0.55); x.fillStyle = `rgba(${q[0] | 0},${q[1] | 0},${q[2] | 0},${clamp(h * 0.7 + e * 0.5, 0, 1)})`; x.beginPath(); x.arc((i % wd.w + 0.5) * TILE, (((i / wd.w) | 0) + 0.5) * TILE, 1.1 + 1.1 * h + 1.6 * e, 0, TAU); x.fill(); }
    R.boxes(x); x.restore(); R.gateDraw(x);
    const k = Math.min(Math.round(this.tau * 60), this.tracks[0] ? this.tracks[0].x.length - 1 : 0), al = this.stage === 'collapse' ? clamp(1 - this.u, 0.25, 1) : 1;
    for (const T_ of this.tracks) this.watcherAt(x, { x: T_.x[k], y: T_.y[k], a: T_.a[k], s: 0 }, al);
    for (const b of this.avoid) { const r = 5 + 2 * Math.sin(performance.now() / 160); x.save(); x.strokeStyle = 'rgba(255,84,112,.9)'; x.fillStyle = 'rgba(255,84,112,.25)'; x.lineWidth = 1.6; x.beginPath(); x.arc(b.x, b.y, r + 4, 0, TAU); x.fill(); x.stroke(); x.restore(); }
    if (this.stage === 'collapse') this.route(x, clamp(this.u, 0, 1), 1);
  },
  /* the plan as a line, drawn backwards from the gate, with the places where patience is needed */
  route(x, u, alpha) {
    const P = this.plan.pts, from = Math.floor((1 - u) * (P.length - 1)); x.save(); x.globalAlpha = alpha; x.lineCap = x.lineJoin = 'round';
    for (const [w, col] of [[9, 'rgba(255,207,122,.18)'], [2.6, 'rgba(255,224,160,.95)']]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(P[from].x, P[from].y); for (let i = from + 1; i < P.length; i++) { if (P[i].jump) { x.stroke(); x.beginPath(); x.setLineDash([5, 6]); x.moveTo(P[i - 1].x, P[i - 1].y); x.lineTo(P[i].x, P[i].y); x.stroke(); x.setLineDash([]); x.beginPath(); x.moveTo(P[i].x, P[i].y); } else x.lineTo(P[i].x, P[i].y); } x.stroke(); }
    x.font = '600 10px "JetBrains Mono", monospace'; x.textAlign = 'center';
    for (let i = from; i < P.length - 1; i++) { let n = 0; while (P[i + n + 1] && !P[i + n + 1].jump && P[i + n + 1].x === P[i].x && P[i + n + 1].y === P[i].y) n++; if (n > 1) { x.fillStyle = 'rgba(6,10,22,.85)'; x.strokeStyle = '#ffcf7a'; x.lineWidth = 1.4; x.beginPath(); x.arc(P[i].x, P[i].y, 11, 0, TAU); x.fill(); x.stroke(); x.fillStyle = '#ffe2a8'; x.fillText((n * Solver.STEP).toFixed(1), P[i].x, P[i].y + 3.5); } i += n; }
    x.restore();
  },
  /* the same walk as the courier perceives it: the ordinary game view, with the route laid over it */
  drawEyes(x) { Game.mode = 'play'; R.as = 'oracle'; try { R.frame(); } finally { R.as = null; } const S = R.s * R.dpr; x.setTransform(S, 0, 0, S, R.cx * R.dpr, R.cy * R.dpr); this.route(x, 1, 0.3); },
  /* the true city, and which moment of the courier each watcher is receiving right now */
  drawTruth(x) {
    const G = Game, p = G.player, c = cpx(), t = G.t, W = G.world; this.base(x, 0.3);
    x.save(); x.globalCompositeOperation = 'lighter'; R.lamps(x, c); R.beam(x, c); R.flashes(x, c); R.boxes(x); x.restore(); R.gateDraw(x); this.route(x, 1, 0.4);
    // light leaving the courier, one ring per step of the plan; walls stop it and mirrors throw it back
    for (let k = Math.floor(t / Solver.STEP); k >= 0; k--) {
      const te = k * Solver.STEP, s = c * (t - te), max = (RANGE_LIT + 1) * TILE; if (s > max) break; if (s < 4) continue;
      const i = p.hist.idx(clamp(Math.round((t - te) * 60), 0, p.hist.len - 1));
      for (const e of R.fanOf(p.hist.x[i], p.hist.y[i])) { x.save(); x.clip(e.P); x.strokeStyle = `rgba(143,233,255,${(e.bounced ? 0.4 : 0.55) * (1 - s / max)})`; x.lineWidth = 1.3; x.beginPath(); x.arc(e.x, e.y, s, 0, TAU); x.stroke(); x.restore(); }
    }
    for (const w of G.watchers) this.watcherAt(x, { x: w.x, y: w.y, a: w.ang, s: w.hist.s[w.hist.head] }, 1);
    for (const w of G.watchers) {
      const q = p.hist.roots(w.x, w.y, t, RANGE_LIT / PHYS.ct + 0.1, [], null).sort((a, b) => a.delay - b.delay)[0]; if (!q) continue;
      const d = Math.hypot(q.x - w.x, q.y - w.y); if (d > RANGE_LIT * TILE) continue;
      const dx = (q.x - w.x) / d, dy = (q.y - w.y) / d, h = W.march(q.x, q.y, -dx, -dy, d - 0.5), lit = G.litAt(q.x, q.y, t - q.delay), far = d > (lit ? RANGE_LIT : RANGE_DARK) * TILE, back = Math.abs(angDiff(w.ang, Math.atan2(dy, dx))) > CONE;
      const col = h ? '138,148,173' : far ? '110,130,180' : back ? '143,233,255' : '255,84,112';
      x.save(); x.strokeStyle = `rgba(${col},${h ? 0.35 : 0.75})`; x.lineWidth = 1.2; x.setLineDash(h ? [2, 5] : [6, 4]); x.beginPath(); x.moveTo(q.x, q.y); if (h) x.lineTo(h.x, h.y); else x.lineTo(w.x, w.y); x.stroke(); x.setLineDash([]);
      if (h) { x.beginPath(); x.moveTo(h.x - 3, h.y - 3); x.lineTo(h.x + 3, h.y + 3); x.moveTo(h.x + 3, h.y - 3); x.lineTo(h.x - 3, h.y + 3); x.stroke(); }
      else { x.font = '10px "Noto Sans SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = `rgb(${col})`; x.fillText(far ? '太暗太远' : back ? '背对着光' : '看见了', w.x, w.y + 27); }
      x.restore();
    }
    R.pastSelves(x, p); R.playerDraw(x, p);
  }
};
