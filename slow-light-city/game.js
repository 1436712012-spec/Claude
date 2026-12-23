'use strict';
/* ============================================================
   慢光之城 · simulation
   ============================================================ */
const WALK = 3.0, DASH = 6.2, BLINK_V = 28, BLINK_D = 6;   // tiles / s, tiles
const PR = 0.3 * TILE;                                     // player half-size
const CONE = 0.62, RANGE_DARK = 6.5, RANGE_LIT = 10;       // watcher eyes
const CHASE = 2.8;                                        // a hunting watcher is a little slower than a walking courier
const ALARM_ON = 1.2;                                     // seconds an alarm lantern stays lit
const ST = { patrol: 0, suspect: 1, alert: 2, search: 3, confused: 4, ret: 5 };

const Game = {
  live: true,            // false for headless simulations (solver, tests): no sound, no UI, no recording
  mode: 'title', t: 0, lvIndex: 0, def: null, world: null,
  player: null, watchers: [], flashes: [], lamps: [], tower: null, pigeons: [], boxes: [], gate: null,
  stats: null, god: false, labTrue: false, input: { x: 0, y: 0, dash: false }, tipsShown: 0, tip: null, events: [],

  sfx(name, arg) { if (this.live || this.audible) Audio.sfx(name, arg); },
  rec() { return this.live && typeof Replay !== 'undefined' ? Replay : null; },
  /* an independent copy of the game that can be run as fast as the CPU allows */
  headless(def) {
    const g = Object.create(Game); g.live = false; g.input = { x: 0, y: 0 }; g.load(def, -1); g.mode = 'play'; return g;
  },

  load(def, index) {
    this.def = def; this.lvIndex = index; this.t = 0;
    const W = this.world = new World(def.map);
    this.flashes = []; this.events = []; this.tipsShown = 0; this.tip = null; this.god = false;
    const ms = W.marks, c = (m) => [(m.x + 0.5) * TILE, (m.y + 0.5) * TILE];
    const P = ms.find(m => m.ch === 'P'); const [px, py] = c(P);
    this.player = {
      x: px, y: py, vx: 0, vy: 0, ang: 0, hist: new Hist(), dashT: 0, dashCD: 0, watchT: 0,
      watch: 3, blinkN: 3, blink: null, trail: [], seenBy: 0, alive: true
    };
    this.player.hist.prefill(0, px, py, 0);
    this.boxes = ms.filter(m => m.ch === 'B').map((m, i) => { const [x, y] = c(m); return { x, y, done: false, i, doneT: 0 }; });
    const G = ms.find(m => m.ch === 'X'); this.gate = G ? { tx: G.x, ty: G.y, x: c(G)[0], y: c(G)[1], open: false, openT: 0 } : null;
    this.lamps = ms.filter(m => m.ch === 'L').map((m, i) => {
      const [x, y] = c(m); const cfg = (def.lamps && def.lamps[m.x + ',' + m.y]) || [3 + hash(i) * 2, 2, hash(i + 9) * 3];
      return { x, y, period: cfg[0], on: cfg[1], phase: cfg[2], R: 3.4 * TILE, vis: this.visPoly(x, y, 3.6 * TILE, 180) };
    });
    const H = ms.find(m => m.ch === 'H');
    if (H && def.tower) {
      const [x, y] = c(H), N = 1440, depth = new Float32Array(N);
      for (let i = 0; i < N; i++) { const a = i / N * TAU; const h = W.march(x, y, Math.cos(a), Math.sin(a), 60 * TILE); depth[i] = h ? h.t : 60 * TILE; }
      this.tower = { x, y, omega: def.tower.omega, arms: def.tower.arms, width: def.tower.width, depth, N, returns: [], cd: 0, lastSweep: -9, segs: [{ t: -1e6, th: -1e6 * def.tower.omega, w: def.tower.omega }] };
    } else this.tower = null;
    this.watchers = (def.watchers || []).map((wd, i) => this.makeWatcher(wd, i));
    this.pigeons = [];
    for (let i = 0; i < (def.pigeons || 0); i++) { const pg = { i, hist: new Hist(), x: 0, y: 0 }; this.pigeonPos(pg, -12); pg.hist.prefill(0, pg.x, pg.y, 0); this.pigeons.push(pg); }
    this.stats = { alarms: 0, watchUsed: 0, oldest: 0, maxBeta: 0, blinks: 0, confused: 0, seen: 0, time: 0 };
    this.won = null; this.overT = 0; this.runId = (this.runId || 0) + 1; const rec = this.rec(); if (rec) rec.reset(this);
  },

  visPoly(x, y, R, n) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU; const h = this.world.march(x, y, Math.cos(a), Math.sin(a), R); const d = h ? h.t : R; pts.push(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    return pts;
  },

  /* ---------- grid paths ---------- */
  bfs(sx, sy, gx, gy) {
    const W = this.world, w = W.w, h = W.h, prev = new Int32Array(w * h).fill(-1), s = sy * w + sx, g = gy * w + gx;
    if (W.solid(gx, gy) || W.solid(sx, sy)) return null;
    const q = [s]; prev[s] = s;
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi]; if (cur === g) break;
      const cx = cur % w, cy = (cur / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, ni = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || prev[ni] >= 0 || W.solid(nx, ny)) continue;
        prev[ni] = cur; q.push(ni);
      }
    }
    if (prev[g] < 0) return null;
    const path = []; for (let k = g; k !== s; k = prev[k]) path.push([(k % w + 0.5) * TILE, (((k / w) | 0) + 0.5) * TILE]);
    return path.reverse();
  },
  tileOf(x, y) { return [clamp(Math.floor(x / TILE), 0, this.world.w - 1), clamp(Math.floor(y / TILE), 0, this.world.h - 1)]; },

  makeWatcher(wd, i) {
    const loop = [];
    for (let k = 0; k < wd.route.length; k++) {
      const a = wd.route[k], b = wd.route[(k + 1) % wd.route.length];
      const seg = this.bfs(a[0], a[1], b[0], b[1]) || [];
      loop.push(...seg);
    }
    const st = [(wd.route[0][0] + 0.5) * TILE, (wd.route[0][1] + 0.5) * TILE];
    if (!loop.length) loop.push(st);
    const w = {
      i, x: st[0], y: st[1], ang: 0, speed: wd.speed * TILE, loop, li: 0, path: null, state: ST.patrol,
      sus: 0, target: null, stT: 0, hist: new Hist(), seen: [], imgs: [], last: null, passive: !!wd.passive, alarmed: false
    };
    const n = loop[0]; w.ang = Math.atan2(n[1] - w.y, n[0] - w.x);
    w.hist.prefill(0, w.x, w.y, w.ang);
    return w;
  },

  pigeonPos(pg, t) {
    const W = this.world, i = pg.i, ax = W.pw * 0.38, ay = W.ph * 0.36;
    const f1 = 0.21 + i * 0.037, f2 = 0.29 + i * 0.051;
    pg.x = W.pw / 2 + ax * Math.sin(t * f1 * TAU * 0.25 * (PHYS.ct / 7) + i * 1.7);
    pg.y = W.ph / 2 + ay * Math.sin(t * f2 * TAU * 0.25 * (PHYS.ct / 7) + i * 2.9);
  },

  towerAngle(te) { const S = this.tower.segs; let i = S.length - 1; while (i > 0 && S[i].t > te) i--; return S[i].th + (te - S[i].t) * S[i].w; },
  setTowerSpeed(v) { const T_ = this.tower; if (!T_ || v === T_.omega) return; T_.segs.push({ t: this.t, th: this.towerAngle(this.t), w: v }); if (T_.segs.length > 200) T_.segs.splice(1, 100); T_.omega = v; },
  lampOn(l, te) { const p = ((te + l.phase) % l.period + l.period) % l.period; return p < l.on; },
  beamAt(x, y, te) {   // is (x,y) inside the true beam whose photons left at te?
    const T_ = this.tower; if (!T_) return false;
    const dx = x - T_.x, dy = y - T_.y, d = Math.hypot(dx, dy); if (d < TILE * 0.7) return false;
    const phi = Math.atan2(dy, dx), di = ((Math.floor(((phi % TAU) + TAU) % TAU / TAU * T_.N)) % T_.N);
    if (d > T_.depth[di]) return false;
    const e = te - d / cpx();
    for (let k = 0; k < T_.arms; k++) if (Math.abs(angDiff(this.towerAngle(e) + k * TAU / T_.arms, phi)) < T_.width) return true;
    return false;
  },
  litAt(x, y, te) {
    for (const l of this.lamps) {
      const d = Math.hypot(x - l.x, y - l.y);
      if (d < l.R && this.lampOn(l, te - d / cpx()) && this.world.los(l.x, l.y, x, y)) return true;
    }
    return this.beamAt(x, y, te);
  },

  flash(x, y, kind, extra) { const f = Object.assign({ x, y, t0: this.t, kind, heard: false, reached: new Set() }, extra || {}); this.flashes.push(f); const rec = this.rec(); if (rec && (this.mode === 'play' || this.mode === 'over')) rec.addFlash(f); return f; },
  /* An alarm is a lantern held up for ALARM_ON seconds. A watcher learns of it only when its light
     reaches them — straight, or off one mirror. Walls stop it like any other light. */
  flashReaches(f, x, y) {
    const c = cpx(), r1 = c * (this.t - f.t0), r0 = r1 - c * ALARM_ON, W = this.world, d = Math.hypot(x - f.x, y - f.y);
    if (d <= r1 && d >= r0 && W.los(f.x, f.y, x, y)) return true;
    if (!f.refl) f.refl = W.imageSources(f.x, f.y);
    for (const e of f.refl) { const dm = Math.hypot(x - e.x, y - e.y); if (dm <= r1 && dm >= r0 && W.viaMirror(f.x, f.y, e, x, y)) return true; }
    return false;
  },
  showTip(html) { this.tip = { html, t: this.t }; if (this.live && typeof UI !== 'undefined') UI.tip(html); },

  /* ---------- player ---------- */
  boxHit(x, y) {
    const W = this.world;
    return W.solidPx(x - PR, y - PR) || W.solidPx(x + PR, y - PR) || W.solidPx(x - PR, y + PR) || W.solidPx(x + PR, y + PR);
  },
  tryDash() {
    const p = this.player; if (!this.def.abilities.dash || p.dashCD > 0 || p.blink) return;
    p.dashT = 0.65; p.dashCD = 2.4; this.sfx('dash'); this.flash(p.x, p.y, 'dash');
  },
  tryWatch() {
    const p = this.player; if (!this.def.abilities.watch || p.watch <= 0 || p.watchT > 0) return;
    p.watch--; p.watchT = 3; this.stats.watchUsed++; this.sfx('watch');
  },
  tryBlink() {
    const p = this.player; if (!this.def.abilities.blink || p.blinkN <= 0 || p.blink) return;
    let dx = this.input.x, dy = this.input.y; if (!dx && !dy) { dx = Math.cos(p.ang); dy = Math.sin(p.ang); }
    const L = Math.hypot(dx, dy); dx /= L; dy /= L;
    let d = 0; const max = BLINK_D * TILE;
    while (d < max && !this.boxHit(p.x + dx * (d + 2), p.y + dy * (d + 2))) d += 2;
    if (d < TILE) return;
    p.blinkN--; this.stats.blinks++;
    p.blink = { sx: p.x, sy: p.y, dx, dy, d, done: 0, t0: this.t };
    p.trail = []; this.sfx('blink');
  },

  updatePlayer(dt) {
    const p = this.player, I = this.input;
    p.dashCD = Math.max(0, p.dashCD - dt); p.dashT = Math.max(0, p.dashT - dt);
    if (p.watchT > 0) { p.watchT -= dt; if (p.watchT <= 0) p.watchT = 0; }
    this.god = p.watchT > 0 || (this.mode === 'lab' && this.labTrue);
    const hist = p.hist;
    if (p.blink) {
      const b = p.blink, v = BLINK_V * TILE, sub = 10;
      for (let k = 1; k <= sub; k++) {
        const tt = this.t - dt + dt * k / sub;
        b.done = Math.min(b.d, b.done + v * dt / sub);
        p.x = b.sx + b.dx * b.done; p.y = b.sy + b.dy * b.done;
        hist.push(tt, p.x, p.y, b.dx * v, b.dy * v, p.ang);
        p.trail.push({ x: p.x, y: p.y, t: tt });
        if (b.done >= b.d) break;
      }
      if (b.done >= b.d) { p.blink = null; p.vx = b.dx * WALK * TILE; p.vy = b.dy * WALK * TILE; }
      this.stats.maxBeta = Math.max(this.stats.maxBeta, BLINK_V / PHYS.ct);
      return;
    }
    let ix = I.x, iy = I.y; const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
    const sp = (p.dashT > 0 ? DASH : WALK) * TILE;
    const k = 1 - Math.exp(-dt * (p.dashT > 0 ? 14 : 11));
    p.vx = lerp(p.vx, ix * sp, k); p.vy = lerp(p.vy, iy * sp, k);
    if (il > 0.1) p.ang = angLerp(p.ang, Math.atan2(iy, ix), 1 - Math.exp(-dt * 14));
    const nx = p.x + p.vx * dt; if (!this.boxHit(nx, p.y)) p.x = nx; else p.vx = 0;
    const ny = p.y + p.vy * dt; if (!this.boxHit(p.x, ny)) p.y = ny; else p.vy = 0;
    hist.push(this.t, p.x, p.y, p.vx, p.vy, p.ang);
    this.stats.maxBeta = Math.max(this.stats.maxBeta, Math.hypot(p.vx, p.vy) / cpx());
  },

  /* ---------- watchers ---------- */
  watcherSees(w) {
    const p = this.player, c = cpx(), out = [];
    const imgs = imagesOf(this.world, p.hist, w.x, w.y, this.t, { maxDist: RANGE_LIT * TILE, face: w.ang, half: CONE });
    for (const q of imgs) {
      const ax = q.path ? q.path[0] : q.x, ay = q.path ? q.path[1] : q.y;
      const dir = Math.atan2(ay - w.y, ax - w.x);
      const lit = this.litAt(q.x, q.y, this.t - q.delay);
      const range = (lit ? RANGE_LIT : RANGE_DARK) * TILE;
      if (q.len > range) continue;
      if (Math.abs(angDiff(w.ang, dir)) > CONE && q.len > 1.1 * TILE) continue;
      q.lit = lit; out.push(q);
    }
    return out;
  },
  goTo(w, x, y) {
    const [sx, sy] = this.tileOf(w.x, w.y), [gx, gy] = this.tileOf(x, y);
    let path = this.bfs(sx, sy, gx, gy);
    if (!path) { // nearest open neighbour of the goal
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { path = this.bfs(sx, sy, gx + dx, gy + dy); if (path) break; }
    }
    w.path = path || [];
  },
  alert(w, x, y, flare) {
    const was = w.state === ST.alert;
    w.state = ST.alert; w.sus = 1; w.target = [x, y]; w.stT = 0; this.goTo(w, x, y);
    if (flare && !was && !w.alarmed) {
      w.alarmed = true; this.stats.alarms++;
      this.flash(w.x, w.y, 'alarm', { report: [x, y], src: w });
    }
  },
  stepAlong(w, dt, sp) {
    if (!w.path || !w.path.length) return true;
    const x0 = w.x, y0 = w.y; let s = sp * dt;
    while (s > 0 && w.path.length) {
      const n = w.path[0], dx = n[0] - w.x, dy = n[1] - w.y, d = Math.hypot(dx, dy);
      if (d <= s) { w.x = n[0]; w.y = n[1]; w.path.shift(); s -= d; } else { w.x += dx / d * s; w.y += dy / d * s; s = 0; }
    }
    const mx = w.x - x0, my = w.y - y0; w.vx = mx / dt; w.vy = my / dt;
    if (mx * mx + my * my > 1e-6) w.ang = angLerp(w.ang, Math.atan2(my, mx), 1 - Math.exp(-dt * 7));
    return !w.path.length;
  },
  updateWatcher(w, dt) {
    const p = this.player; w.vx = 0; w.vy = 0; w.stT += dt;
    const seen = (this.mode === 'lab' || w.passive) ? [] : this.watcherSees(w);
    w.seen = seen;
    if (seen.length) {
      this.stats.seen += dt;
      for (const q of seen) this.stats.oldest = Math.max(this.stats.oldest, q.delay);
      let far = 0; for (const a of seen) for (const b of seen) far = Math.max(far, Math.hypot(a.x - b.x, a.y - b.y));
      if (far > TILE * 1.5 && w.state !== ST.confused) {
        w.state = ST.confused; w.stT = 0; w.sus = Math.max(w.sus, 0.6); this.stats.confused++; this.sfx('confuse');
        this.flash(w.x, w.y, 'confuse');
      }
    }
    const best = seen.reduce((a, q) => (!a || q.delay < a.delay ? q : a), null);
    switch (w.state) {
      case ST.patrol: case ST.ret: {
        if (best) { w.state = ST.suspect; w.stT = 0; break; }
        if (w.state === ST.ret) { if (this.stepAlong(w, dt, w.speed)) w.state = ST.patrol; break; }
        const x0 = w.x, y0 = w.y; let s = w.speed * dt;
        for (let guard = 0; s > 0 && guard < 50; guard++) {
          const n = w.loop[w.li], dx = n[0] - w.x, dy = n[1] - w.y, d = Math.hypot(dx, dy);
          if (d <= s) { w.x = n[0]; w.y = n[1]; w.li = (w.li + 1) % w.loop.length; s -= d; if (w.loop.length === 1) break; } else { w.x += dx / d * s; w.y += dy / d * s; s = 0; }
        }
        const mx = w.x - x0, my = w.y - y0; w.vx = mx / dt; w.vy = my / dt;
        if (mx * mx + my * my > 1e-6) w.ang = angLerp(w.ang, Math.atan2(my, mx), 1 - Math.exp(-dt * 6));
        w.sus = Math.max(0, w.sus - dt * 0.3);
        break;
      }
      case ST.suspect: {
        if (best) {
          const ax = best.path ? best.path[0] : best.x, ay = best.path ? best.path[1] : best.y;
          w.ang = angLerp(w.ang, Math.atan2(ay - w.y, ax - w.x), 1 - Math.exp(-dt * 4));
          const tiles = best.len / TILE;
          // Stepping out of sight does not help at once: images already on their way keep arriving for (distance / c).
          // The farther the watcher, the longer that tail, so the slower they make up their mind.
          const rate = clamp(0.85 - tiles * 0.075, 0.3, 0.85) * (best.lit ? 1.5 : 1) * (tiles < 2.2 ? 2.2 : 1);
          w.sus += rate * dt;
          if (Math.floor(w.sus * 6) !== Math.floor((w.sus - rate * dt) * 6)) this.sfx('sus', w.sus);
          w.lastImg = [best.x, best.y];
          if (w.sus >= 1) this.alert(w, best.x, best.y, true);
        } else {
          w.sus -= dt * 0.35;
          if (w.sus <= 0) { w.sus = 0; w.state = ST.ret; this.returnToLoop(w); }
        }
        break;
      }
      case ST.alert: {
        if (best) { w.target = [best.x, best.y]; if (w.stT > 0.25) { this.goTo(w, best.x, best.y); w.stT = 0; } }
        if (this.stepAlong(w, dt, Math.min(w.speed * 2.1, CHASE * TILE))) { w.state = ST.search; w.stT = 0; w.searchA = w.ang; }
        break;
      }
      case ST.search: {
        w.ang = w.searchA + Math.sin(w.stT * 2.2) * 1.4;
        if (best) { this.alert(w, best.x, best.y, false); break; }
        if (w.stT > 3.6) { w.state = ST.ret; w.sus = 0.3; w.alarmed = false; this.returnToLoop(w); }
        break;
      }
      case ST.confused: {
        w.ang += dt * 5;
        if (w.stT > 2.6) { w.state = ST.suspect; w.stT = 0; }
        break;
      }
    }
    if (!w.passive && this.mode === 'play' && p.alive && Math.hypot(w.x - p.x, w.y - p.y) < TILE * 0.6) this.caught(w);
    const code = w.state * 10 + clamp(w.sus, 0, 0.999) * 9.9;
    w.hist.push(this.t, w.x, w.y, w.vx || 0, w.vy || 0, w.ang, code);
  },
  returnToLoop(w) {
    let bi = 0, bd = 1e9; w.loop.forEach((n, i) => { const d = Math.hypot(n[0] - w.x, n[1] - w.y); if (d < bd) { bd = d; bi = i; } });
    w.li = bi; this.goTo(w, w.loop[bi][0], w.loop[bi][1]);
  },

  caught(w) {
    const p = this.player; p.alive = false; this.sfx('caught'); const rec = this.rec(); if (rec) rec.caughtBy = w.i;
    this.flash(p.x, p.y, 'alarm');
    this.end(false, w);
  },
  end(win, w) {
    if (this.won !== null) return;
    this.won = win; this.mode = 'over'; this.overT = 0; this.stats.time = this.t;
    this.final = Object.assign({}, this.stats);      // the numbers at the decisive moment
    if (this.live) { const run = this.runId; setTimeout(() => { if (this.runId === run && this.mode === 'over' && typeof UI !== 'undefined') UI.result(win, w); }, win ? 900 : 1100); }
  },

  /* ---------- per frame ---------- */
  update(dt) {
    if (this.mode !== 'play' && this.mode !== 'lab' && this.mode !== 'title' && this.mode !== 'over') return;
    if (!(dt > 0)) return;
    this.t += dt;
    const p = this.player, c = cpx();
    if (this.mode === 'play' || this.mode === 'lab') this.updatePlayer(dt);
    else if (this.mode === 'title') this.autoPilot(dt);
    else p.hist.push(this.t, p.x, p.y, 0, 0, p.ang);
    for (const w of this.watchers) this.updateWatcher(w, dt);
    for (const pg of this.pigeons) {
      const ox = pg.x, oy = pg.y; this.pigeonPos(pg, this.t);
      pg.hist.push(this.t, pg.x, pg.y, (pg.x - ox) / dt, (pg.y - oy) / dt, Math.atan2(pg.y - oy, pg.x - ox));
    }
    // mail
    if (this.mode === 'play') {
      for (const b of this.boxes) if (!b.done && Math.hypot(b.x - p.x, b.y - p.y) < TILE * 0.85) {
        b.done = true; b.doneT = this.t; const n = this.boxes.filter(x => x.done).length;
        this.sfx('deliver', n); this.flash(b.x, b.y, 'gold');
        if (n === this.boxes.length && this.gate) {
          this.gate.open = true; this.gate.openT = this.t; this.world.g[this.gate.ty * this.world.w + this.gate.tx] = T.FLOOR;
          this.flash(this.gate.x, this.gate.y, 'gate', { delay: 0 }); this.sfx('gate');
          this.showTip('所有信都送到了。<em>城门已开</em>，等它的光传到，你身边会出现指向它的箭头。');
        }
      }
      if (this.gate && this.gate.open && Math.hypot(this.gate.x - p.x, this.gate.y - p.y) < TILE * 0.7 && p.alive) { this.sfx('win'); this.flash(p.x, p.y, 'gate'); this.end(true); }
      const tips = this.def.tips || [];
      while (this.tipsShown < tips.length && this.t >= tips[this.tipsShown][0]) this.showTip(tips[this.tipsShown++][1]);
    }
    // lighthouse: true-beam hits on the player, light returning to the tower
    const T_ = this.tower;
    if (T_) {
      T_.cd = Math.max(0, T_.cd - dt);
      if (this.beamAt(p.x, p.y, this.t)) {
        if (this.t - T_.lastSweep > 0.6) { this.sfx('beam'); }
        T_.lastSweep = this.t;
        if (this.mode === 'play' && T_.cd <= 0 && p.alive) {
          const d = Math.hypot(p.x - T_.x, p.y - T_.y);
          T_.returns.push({ x: p.x, y: p.y, t0: this.t, arrive: this.t + d / c }); T_.cd = 2.2;
        }
      }
      for (let i = T_.returns.length - 1; i >= 0; i--) {
        const r = T_.returns[i];
        if (this.t >= r.arrive) { T_.returns.splice(i, 1); this.stats.alarms++; this.flash(T_.x, T_.y, 'alarm', { report: [r.x, r.y] }); }
      }
    }
    // flashes: alarms reach watchers at light speed; sounds play when the light reaches you
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i], r = c * (this.t - f.t0);
      if (f.kind === 'alarm' && f.report) for (const w of this.watchers) {
        if (w === f.src || f.reached.has(w.i) || w.passive) continue;
        if (this.flashReaches(f, w.x, w.y)) { f.reached.add(w.i); if (w.state !== ST.alert) { w.alarmed = true; this.alert(w, f.report[0], f.report[1], false); } }
      }
      if (!f.heard && r >= Math.hypot(p.x - f.x, p.y - f.y)) {
        f.heard = true;
        if (f.kind === 'alarm' && this.mode !== 'over') this.sfx('alarm');
        if (f.kind === 'click') this.sfx('flash', f.note);
      }
      if (r > (this.world.pw + this.world.ph) * 2.2) this.flashes.splice(i, 1);
    }
    if (p.trail.length && this.t - p.trail[p.trail.length - 1].t > 8) p.trail = [];
    if (this.mode === 'over') this.overT += dt;
    const rec = this.rec(); if (rec && (this.mode === 'play' || (this.mode === 'over' && this.overT < 0.9))) rec.rec(this);
  },

  /* title screen: a little courier wanders the lab on its own */
  autoPilot(dt) {
    const p = this.player; p.ai = p.ai || { tx: p.x, ty: p.y, cd: 0 };
    const a = p.ai; a.cd -= dt;
    if (Math.hypot(a.tx - p.x, a.ty - p.y) < TILE || a.cd < 0) {
      for (let k = 0; k < 20; k++) { const tx = (2 + Math.random() * (this.world.w - 4)) * TILE, ty = (2 + Math.random() * (this.world.h - 4)) * TILE; if (!this.boxHit(tx, ty)) { a.tx = tx; a.ty = ty; break; } }
      a.cd = 4;
      if (Math.random() < 0.5) this.flash(p.x, p.y, 'click', { note: (Math.random() * 10) | 0, hue: 160 + Math.random() * 60 });
    }
    const dx = a.tx - p.x, dy = a.ty - p.y, d = Math.hypot(dx, dy) || 1;
    this.input.x = dx / d; this.input.y = dy / d;
    this.updatePlayer(dt);
    if (this.boxHit(p.x + dx / d * 6, p.y + dy / d * 6)) a.cd = -1;
  }
};
