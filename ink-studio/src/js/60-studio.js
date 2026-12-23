/* ---------- 60 · studio: tools, event log, undo, time-lapse ----------
 * Everything that touches the paper becomes an event stamped with the lattice step it applies
 * at. Live painting and replay run the same `advance()` loop over that log, so a time-lapse
 * re-grows the painting from the same physics instead of playing back pixels.
 */
const SUB = 3;                       // lattice steps per animation frame
const TIP_DIR = (() => { const d = Math.hypot(-0.62, 0.78); return [-0.62 / d, 0.78 / d]; })();

class Studio {
  constructor(canvas, gl, caps) {
    this.cv = canvas; this.gl = gl;
    this.sim = new InkSim(gl, caps);
    this.rng = mulberry32((Math.random() * 2 ** 31) | 0);
    this.tool = 'brush'; this.hue = 0; this.shade = 1; this.size = 10; this.moisture = 0.5;
    this.tipped = false; this.autoDip = true; this.load = 1;
    this.textOpt = { text: '疏影横斜水清浅', font: 'xing', size: 34, vertical: true };
    this.sealOpt = { text: '墨池', style: 'bai', shape: 'square', size: 46 };
    this.log = []; this.applyIdx = 0; this.step = 0;
    this.tilt = [0, 0]; this.blow = null; this.effects = []; this.snaps = []; this.slot = 0;
    this.mode = 'live'; this.dry = true; this.frame = 0; this.dirty = true;
    this.light = [-0.35, 0.45, 0.8]; this.lightT = [-0.35, 0.45, 0.8];
    this.ptr = null; this.listeners = {};
    this.wet = 0;
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, v) { (this.listeners[ev] || []).forEach(f => f(v)); }

  /* ---- sheet ---- */
  newSheet(type, seed, cssW, cssH, budget, lat) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const aspect = cssW / cssH;
    const k = Math.min(Math.sqrt(budget / (cssW * cssH)), dpr);
    // a shared scroll keeps its original lattice when this device can afford it, so it re-grows identically
    const fits = lat && lat.W * lat.H <= budget * 1.25;
    const W = fits ? lat.W : Math.round(cssW * k), H = fits ? lat.H : Math.round(W / aspect);
    const dW = Math.min(2048, Math.round(cssW * dpr)), dH = Math.round(dW / aspect);
    this.sim.allocate(W, H, dW, dH);
    this.sim.setPaper(generatePaper(type, seed, dW, dH, W, H));
    this.paper = { type, seed, aspect };
    this.log = []; this.applyIdx = 0; this.step = 0; this.tilt = [0, 0]; this.blow = null;
    this.effects = []; this.snaps = []; this.load = 1; this.dry = true; this.dirty = true;
    this.emit('sheet', this.paper); this.emit('history', this.snaps.length);
  }
  cellsPerCss() { return this.sim.W / this.cv.getBoundingClientRect().width; }

  /* ---- event log ---- */
  push(e) { e.s = this.step; this.log.push(e); this.dry = false; return e; }
  strokeParams(kind) {
    const hue = HUES[this.hue], sh = SHADES[this.shade];
    const pig = kind === 'water' ? [0, 0, 0] : hue.pig.map(v => v * hue.k);
    return {
      pig, mix: kind === 'water' ? 0.35 : 0.85, dryK: kind === 'water' ? 0 : 0.42,
      tipAmt: kind === 'brush' && this.tipped ? 0.85 : 0,
      tipConc: SHADES[Math.max(0, this.shade - 2)].conc, tipDir: TIP_DIR,
      seed: (this.rng() * 2 ** 31) >>> 0,
    };
  }
  apply(e) {
    const sim = this.sim;
    switch (e.t) {
      case 'stroke':
        if (this.mode === 'live') this._snapshot();
        sim.resetCoverage(); this.sp = e.p; break;
      case 'segs': sim.inject(e.d, this.sp); break;
      case 'blow': this.blow = e.b; break;
      case 'tilt': this.tilt = e.g; break;
      case 'text': {
        const d = e.d;
        e._m ||= inscriptionMask(d.text, d.font, d.cell, d.vertical);
        sim.uploadMask(e._m.w, e._m.h, e._m.data);
        this.effects = [{ e, s0: e.s, dur: Math.max(1, e._m.chars) * 44 }];
        break;
      }
      case 'seal': this._stamp(e); break;
    }
  }
  _stamp(e) {
    const d = e.d;
    e._seal ||= carveSeal(d.text, d.style, d.shape, d.seed);
    this.sim.setSealMask(e._seal.size, e._seal.data);
    this.sim.stampSeal(d.u, d.v, d.half, d.rot, d.seed, d.ink);
  }
  _effects() {
    for (const fx of this.effects) {
      const d = fx.e.d, m = fx.e._m;
      const win = 0.7 / m.chars;
      const reveal = (this.step - fx.s0) / fx.dur * (1 + win);
      if (reveal > 1 + win) { fx.done = true; continue; }
      this.sim.inject(null, {
        pig: d.pig, mix: 0.9, dryK: 0.42, tipAmt: 0, tipConc: 0, tipDir: TIP_DIR, seed: d.seed,
        mask: { x: d.x, y: d.y - m.h, w: m.w, h: m.h, reveal, window: win, water: d.water, conc: d.conc },
      });
    }
    this.effects = this.effects.filter(f => !f.done);
  }
  advance(n) {
    const st = { tilt: this.tilt, blow: this.blow, evapScale: 1 };
    for (let i = 0; i < n; i++) {
      while (this.applyIdx < this.log.length && this.log[this.applyIdx].s <= this.step) this.apply(this.log[this.applyIdx++]);
      if (this.effects.length) this._effects();
      st.tilt = this.tilt; st.blow = this.blow;
      this.sim.step(st);
      this.step++;
    }
    if (n) this.dirty = true;
  }

  /* ---- undo ---- */
  _snapshot() {
    const slot = this.slot; this.slot = (this.slot + 1) % SNAP_SLOTS;
    this.sim.saveSnapshot(slot);
    this.snaps.push({ slot, step: this.step, idx: this.applyIdx - 1 });
    if (this.snaps.length > SNAP_SLOTS - 1) this.snaps.shift();
    this.emit('history', this.snaps.length);
  }
  undo() {
    if (this.mode !== 'live' || !this.snaps.length) return false;
    this._release();
    const s = this.snaps.pop();
    this.sim.loadSnapshot(s.slot);
    this.log.length = s.idx; this.applyIdx = s.idx; this.step = s.step;
    this.effects = []; this.blow = null;
    this.tilt = [0, 0];
    for (const e of this.log) if (e.t === 'tilt') this.tilt = e.g;
    this._restampSeals();
    this.dry = false; this.dirty = true;
    this.emit('history', this.snaps.length);
    return true;
  }
  _restampSeals() { this.sim.clearSeal(); for (const e of this.log) if (e.t === 'seal') this._stamp(e); }

  /* ---- pointer input ---- */
  toCells(clientX, clientY) {
    const r = this.cv.getBoundingClientRect();
    return [(clientX - r.left) / r.width * this.sim.W, (1 - (clientY - r.top) / r.height) * this.sim.H, (clientX - r.left) / r.width, (clientY - r.top) / r.height];
  }
  hover(clientX, clientY) {
    const r = this.cv.getBoundingClientRect();
    const u = (clientX - r.left) / r.width - 0.5, v = (clientY - r.top) / r.height - 0.5;
    this.lightT = [-0.3 + u * 1.1, 0.4 - v * 1.1, 0.75];
  }
  down(ev, synthetic) {
    if (this.mode !== 'live' || this.ptr) return;
    if (!synthetic) this.emit('interrupt');
    const [x, y, u, v] = this.toCells(ev.clientX, ev.clientY);
    const k = this.cellsPerCss();
    const R = this.size * k;
    const pen = ev.pointerType === 'pen' && ev.pressure > 0 && ev.pressure !== 0.5;
    const t = performance.now();
    const p = { id: ev.pointerId, x, y, t, lx: x, ly: y, moved: false, R, vx: 0, vy: 0 };
    const tool = this.tool;
    if (tool === 'brush' || tool === 'water') {
      const sh = SHADES[this.shade];
      if (this.autoDip) this.load = 1;
      this.push({ t: 'stroke', p: this.strokeParams(tool) });
      p.brush = new Brush({
        R, moisture: tool === 'water' ? 0.85 : this.moisture, pen,
        conc: tool === 'water' ? 0 : sh.conc, water: tool === 'water' ? 1.1 : sh.water, load: tool === 'water' ? 1 : this.load,
      }, x, y, ev.pressure || 0.5, t);
    } else if (tool === 'blow') {
      this.push({ t: 'stroke', p: this.strokeParams('blow') });
      const r = R * 1.5, sh = SHADES[this.shade];
      this.push({ t: 'segs', d: new Float32Array([x, y, x, y, r, r, 0, 0, 1.6, 1.6, sh.conc, sh.conc]) });
      p.ox = x; p.oy = y;
    } else if (tool === 'splat') {
      this.push({ t: 'stroke', p: this.strokeParams('splat') });
      const sh = SHADES[this.shade], d = [];
      for (let i = 0; i < 3; i++) { const a = this.rng() * TAU; d.push(...sprayDrops(this.rng, x, y, Math.cos(a), Math.sin(a), 1.2, R, sh.water, sh.conc * 1.3)); }
      this.push({ t: 'segs', d: new Float32Array(d) });
    } else if (tool === 'text') {
      if (this.effects.length || this._textBusy) { this.emit('toast', '上一行字还在写，稍等片刻'); return; }
      this._textBusy = true;
      ensureFont(FONTS[this.textOpt.font].css, this.textOpt.text).then(() => { this._textBusy = false; if (this.mode === 'live') this.placeText(x, y); });
      return;
    } else if (tool === 'seal') {
      ensureFont(SEAL_FONT, this.sealOpt.text, 900).then(() => { if (this.mode === 'live') this.placeSeal(u, v); });
      return;
    }
    this.ptr = p;
  }
  move(ev) {
    const p = this.ptr;
    if (!p || ev.pointerId !== p.id) return;
    const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
    for (const e of (evs.length ? evs : [ev])) {
      const [x, y] = this.toCells(e.clientX, e.clientY);
      const t = e.timeStamp || performance.now();
      const dt = Math.max(t - p.t, 1);
      p.vx = lerp(p.vx, (x - p.x) / dt, 0.4); p.vy = lerp(p.vy, (y - p.y) / dt, 0.4);
      p.x = x; p.y = y; p.t = t; p.moved = true; p.movedFrame = true;
      if (p.brush) p.brush.move(x, y, e.pressure || 0.5, t);
    }
  }
  up(ev) {
    const p = this.ptr;
    if (!p || (ev && ev.pointerId !== p.id)) return;
    if (p.brush) {
      p.brush.end(performance.now());
      const d = p.brush.take();
      if (d.length) this.push({ t: 'segs', d });
      if (this.tool === 'brush') this.load = p.brush.load;
    }
    if (p.blowing) this.push({ t: 'blow', b: null });
    this.ptr = null;
    this.emit('load', this.load);
  }
  _release() { if (this.ptr) this.up(null); }

  /* Per-frame conversion of held/moving pointers into events. */
  _input(now) {
    const p = this.ptr;
    if (!p) return;
    if (p.brush) {
      if (!p.movedFrame && now - p.brush.t > 30) p.brush.hold(now);
      const d = p.brush.take();
      if (d.length) this.push({ t: 'segs', d });
      this.emit('load', p.brush.load);
    } else if (this.tool === 'blow') {
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 0.02) { p.dir = [p.vx / sp, p.vy / sp]; p.blowS = Math.min(0.01 + sp * 0.03, 0.05); }
      else p.blowS = (p.blowS || 0) * 0.85;
      if (p.dir && p.blowS > 0.002) { p.blowing = true; this.push({ t: 'blow', b: { x: p.x, y: p.y, dx: p.dir[0], dy: p.dir[1], r: p.R * 3, s: p.blowS } }); }
      else if (p.blowing) { p.blowing = false; this.push({ t: 'blow', b: null }); }
      // the blown stream: ink runs ahead of the breath as thin, forking veins
      const d = this._veins(p);
      if (d.length) this.push({ t: 'segs', d: new Float32Array(d) });
    } else if (this.tool === 'splat') {
      const sp = Math.hypot(p.vx, p.vy) / Math.max(p.R * 0.05, 0.25);
      if (p.moved && sp > 0.3) {
        const sh = SHADES[this.shade];
        const d = sprayDrops(this.rng, p.x, p.y, p.vx, p.vy, sp, p.R, sh.water, sh.conc * 1.3);
        if (d.length) this.push({ t: 'segs', d: new Float32Array(d) });
      }
    }
    p.movedFrame = false;
  }

  _veins(p) {
    const out = [], sh = SHADES[this.shade], rng = this.rng;
    p.veins ||= [{ x: p.ox, y: p.oy, r: p.R * 0.32, a: 0 }];
    const main = p.veins[0];
    const dx = p.x - main.x, dy = p.y - main.y, dist = Math.hypot(dx, dy);
    const stepL = Math.max(1.5, p.R * 0.35);
    if (dist < stepL) return out;
    const n = Math.min(8, Math.floor(dist / stepL));
    for (let i = 0; i < n; i++) {
      for (const v of p.veins) {
        if (v.r < 0.45) continue;
        let ang;
        if (v === main) { const ddx = p.x - v.x, ddy = p.y - v.y; ang = Math.atan2(ddy, ddx) + (rng() - 0.5) * 0.9; }
        else { v.a += (rng() - 0.5) * 0.45; ang = v.a; v.left--; if (v.left <= 0) v.r *= 0.55; }
        const L = stepL * (0.7 + rng() * 0.6);
        const nx = v.x + Math.cos(ang) * L, ny = v.y + Math.sin(ang) * L, nr = Math.max(0.4, v.r * (v === main ? 0.975 : 0.84));
        out.push(v.x, v.y, nx, ny, v.r, nr, 0.1, 0.15, 0.6, 0.55, sh.conc * 1.8, sh.conc * 1.8);
        v.x = nx; v.y = ny; v.r = nr;
        if (v === main && rng() < 0.13 && p.veins.length < 30) {
          const side = rng() < 0.5 ? -1 : 1;
          p.veins.push({ x: nx, y: ny, r: nr * 0.75, a: ang + side * (0.35 + rng() * 0.5), left: 6 + (rng() * 10 | 0) });
        }
      }
    }
    p.veins = p.veins.filter(v => v === main || v.r >= 0.45);
    return out;
  }

  placeText(x, y) {
    const o = this.textOpt, k = this.cellsPerCss(), hue = HUES[this.hue], sh = SHADES[Math.min(this.shade, 2)];
    const cell = Math.round(o.size * k);
    this.push({ t: 'stroke', p: this.strokeParams('text') });
    const m = inscriptionMask(o.text, o.font, cell, o.vertical);
    const e = this.push({
      t: 'text', d: {
        text: o.text, font: o.font, cell, vertical: o.vertical,
        x: Math.round(x - (o.vertical ? m.w / 2 : cell * 0.6)), y: Math.round(y + (o.vertical ? cell * 0.6 : m.h / 2)),
        pig: hue.pig.map(v => v * hue.k), conc: sh.conc, water: 0.28 + this.moisture * 0.3, seed: (this.rng() * 2 ** 31) >>> 0,
      },
    });
    e._m = m;
  }
  placeSeal(u, v) {
    const o = this.sealOpt;
    const r = this.cv.getBoundingClientRect();
    this.push({ t: 'stroke', p: this.strokeParams('seal') });
    this.push({ t: 'seal', d: { text: o.text, style: o.style, shape: o.shape, seed: (this.rng() * 2 ** 31) >>> 0, u, v: 1 - v, half: o.size / 2 / r.width, rot: (this.rng() - 0.5) * 0.06, ink: 0.55 + this.rng() * 0.2 } });
  }
  setTilt(gx, gy) {
    const g = [gx * 0.012, gy * 0.012];
    if (Math.abs(g[0] - this.tilt[0]) + Math.abs(g[1] - this.tilt[1]) < 1e-5) return;
    this.push({ t: 'tilt', g });
  }

  /* ---- frame loop ---- */
  tick(now) {
    this.frame++;
    if (this.mode === 'live') {
      this._input(now);
      const pending = this.applyIdx < this.log.length;
      const active = pending || this.ptr || this.effects.length || !this.dry;
      if (active) this.advance(SUB);
      if (active && this.frame % 12 === 0) {
        this.wet = this.sim.wetFraction();
        this.dry = this.wet === 0 && !this.ptr && !this.effects.length && this.applyIdx >= this.log.length && !this.blow;
        this.emit('wet', this.wet);
      }
    } else if (this.mode === 'replay') this._replayTick();
    for (let i = 0; i < 3; i++) this.light[i] = lerp(this.light[i], this.lightT[i], 0.12);
    const lm = Math.abs(this.light[0] - this.lightT[0]) + Math.abs(this.light[1] - this.lightT[1]);
    if (this.dirty || lm > 0.002) { this.draw(); this.dirty = false; }
  }
  draw() {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.sim.render(w, h, this.light, 1);
  }

  /* A still of the sheet at full display-texture resolution under a fixed lamp (for mounting
     and thumbnails). The canvas is resized, drawn, copied and restored within one task, so
     nothing flickers on screen. */
  still(maxW = 4096) {
    const sim = this.sim, cv = this.cv;
    const w = Math.min(maxW, sim.dW), h = Math.round(w * sim.dH / sim.dW);
    const ow = cv.width, oh = cv.height;
    cv.width = w; cv.height = h;
    sim.render(w, h, [-0.32, 0.42, 0.85], 0.6);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(cv, 0, 0);
    cv.width = ow; cv.height = oh;
    this.draw();
    return out;
  }

  /* ---- shared scrolls ---- */
  /* Load a decoded scroll onto the current (freshly made) sheet and let it grow as a replay. */
  playScroll(obj, onDone) {
    this.log = deserializeLog(obj, this.sim.W);
    this.applyIdx = 0;
    this.step = Math.max(obj.end, this.log.length ? this.log[this.log.length - 1].s + 1 : 0);
    return this.startReplay(3, onDone);
  }

  /* ---- time-lapse ---- */
  startReplay(speed = 2, onDone) {
    if (this.mode !== 'live' || !this.log.length) return false;
    this._release();
    this.replay = { endStep: this.step, speed, onDone, startLog: this.log.length };
    this.mode = 'replay';
    this.sim.clear(); this.applyIdx = 0; this.step = 0; this.tilt = [0, 0]; this.blow = null; this.effects = [];
    this.dirty = true;
    return true;
  }
  _replayTick() {
    const R = this.replay;
    const wet = this.sim.wetFraction();
    if (wet === 0 && !this.effects.length) {
      if (this.applyIdx < this.log.length) this.step = Math.max(this.step, this.log[this.applyIdx].s);
      else this.step = R.endStep;
    }
    const n = Math.min(R.speed * SUB, Math.max(0, R.endStep - this.step));
    this.advance(n);
    this.emit('replay', Math.min(1, this.step / Math.max(1, R.endStep)));
    if (this.step >= R.endStep && this.applyIdx >= this.log.length) this._finishReplay();
  }
  /* Skip to the end: simulate the remainder without drawing every frame. */
  finishReplayFast() {
    if (this.mode !== 'replay') return;
    const R = this.replay;
    while (this.applyIdx < this.log.length || this.step < R.endStep) this.advance(Math.min(240, Math.max(1, R.endStep - this.step)));
    this._finishReplay();
  }
  _finishReplay() {
    const R = this.replay;
    this.mode = 'live'; this.replay = null;
    this.dry = false; this.dirty = true;
    this.emit('replay', 1);
    if (R.onDone) R.onDone();
  }
}
