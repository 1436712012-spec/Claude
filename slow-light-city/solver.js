'use strict';
/* ============================================================
   慢光之城 · solver — a path through space-time that nobody's light ever catches

   Stealth in this city is a question about light cones. Standing on tile P at time tₑ
   is safe only if, for every watcher, the light leaving P at tₑ arrives at a moment t
   when they are not looking:      c·(t − tₑ) = |W(t) − P|
   The solver searches (tile, time, letters delivered) breadth-first, so the first
   arrival at the open gate is the fastest walk that is never seen at all.
   Every answer is then walked for real in a headless copy of the game before it counts.
   The search looks at the city a few times per second, so a lamp that flares up in between can
   give the walker away for a frame or two. That moment becomes a forbidden spot, and it searches again.
   ============================================================ */
const Solver = {
  STEP: 0.36,                      // seconds per tile: a little slower than full walking speed
  // how much room a plan must leave: [cone rad, range tiles, beam seconds, half-steps early or late]. Roomiest first
  MARGINS: [[0.20, 0.9, 0.30, 2], [0.15, 0.6, 0.20, 1], [0.08, 0.3, 0.10, 1], [0.04, 0.12, 0.04, 0]],

  /* where every watcher will be if nobody disturbs them */
  tracks(def, T_) {
    const g = Game.headless(def), HZ = 60, n = Math.ceil(T_ * HZ) + 2; g.watchers.forEach(w => { w.passive = true; }); g.tower = null;
    const tr = g.watchers.map(() => ({ x: new Float32Array(n), y: new Float32Array(n), a: new Float32Array(n) }));
    g.player.alive = false; g.boxes = []; g.gate = null;
    for (let k = 0; k < n; k++) { g.watchers.forEach((w, j) => { tr[j].x[k] = w.x; tr[j].y[k] = w.y; tr[j].a[k] = w.ang; }); g.update(1 / HZ); }
    return tr;
  },

  /* generator: yields now and then so a page can keep drawing — null in between, the whole front after each step of time.
     Returns a plan, or null if nobody can get through. */
  *plan(def, opt = {}) {
    const horizon = opt.horizon || 110, [mA, mR, mB, mT] = opt.margin || this.MARGINS[1], STEP = this.STEP, HZ = 60;
    const g = Game.headless(def), W = g.world, w = W.w, N = W.w * W.h, c = cpx();
    const tr = opt.tracks || this.tracks(def, horizon + 4), last = tr.length ? tr[0].x.length - 1 : 0;
    const K = Math.floor(horizon / STEP), RL = (RANGE_LIT + mR) * TILE, RD = (RANGE_DARK + mR) * TILE, half = CONE + mA;
    const cx = (i) => (i % w + 0.5) * TILE, cy = (i) => (((i / w) | 0) + 0.5) * TILE;
    const gate = g.gate ? g.gate.ty * w + g.gate.tx : -1, start = (() => { const [x, y] = g.tileOf(g.player.x, g.player.y); return y * w + x; })();
    const boxAt = new Int8Array(N).fill(-1); g.boxes.forEach((b, i) => { const [x, y] = g.tileOf(b.x, b.y); boxAt[y * w + x] = i; });
    const M = 1 << g.boxes.length, full = M - 1, NM = N * M;
    const B = def.abilities.blink && opt.blink !== false ? (opt.blink || 3) : 0;          // charges the plan may spend

    // mirrors each point can possibly use are found once and remembered
    const mirrorCache = new Map();
    const mirrorsOf = (key, px, py) => {
      let L = mirrorCache.get(key); if (L) return L; L = [];
      for (const m of W.mirrors) {
        if (!m.two && (m.nx * (px - m.cx) + m.ny * (py - m.cy)) <= 0) continue;
        if (Math.hypot(m.cx - px, m.cy - py) > RL) continue;
        let vis = false;
        for (let s = 0.1; s < 1; s += 0.2) { const qx = lerp(m.x1, m.x2, s), qy = lerp(m.y1, m.y2, s), d = Math.hypot(px - qx, py - qy) || 1; if (W.los(px, py, qx + (px - qx) / d * 2.5, qy + (py - qy) / d * 2.5)) { vis = true; break; } }
        if (vis) { const [rx, ry] = reflectPt(px, py, m); L.push({ m, rx, ry, side: sideOf(px, py, m) }); }
      }
      mirrorCache.set(key, L); return L;
    };
    const fatLos = (ax, ay, bx, by) => {      // would light get through for a courier a little off the planned line?
      if (W.los(ax, ay, bx, by)) return true;
      const d = Math.hypot(bx - ax, by - ay) || 1, ox = -(by - ay) / d * 7, oy = (bx - ax) / d * 7;
      return W.los(ax, ay, bx + ox, by + oy) || W.los(ax, ay, bx - ox, by - oy);
    };
    const seen = (key, px, py, te) => {
      let lit = -1;
      for (let j = 0; j < tr.length; j++) {
        const T_ = tr[j], at = (t) => clamp(Math.round(t * HZ), 0, last);
        let k = at(te), d = Math.hypot(T_.x[k] - px, T_.y[k] - py);
        if (d < 1.3 * TILE) return true;                                   // about to bump into them
        if (d < RL + 3 * TILE) {
          for (let it = 0; it < 3; it++) { k = at(te + d / c); d = Math.hypot(T_.x[k] - px, T_.y[k] - py); }
          if (d <= RL && (Math.abs(angDiff(T_.a[k], Math.atan2(py - T_.y[k], px - T_.x[k]))) <= half || d < 1.4 * TILE)) {
            if (d > RD && lit < 0) lit = g.litAt(px, py, te) ? 1 : 0;
            if ((d <= RD || lit) && fatLos(T_.x[k], T_.y[k], px, py)) return true;
          }
        }
        for (const e of mirrorsOf(key, px, py)) {
          k = at(te); d = Math.hypot(T_.x[k] - e.rx, T_.y[k] - e.ry); if (d > RL + 3 * TILE) continue;
          for (let it = 0; it < 3; it++) { k = at(te + d / c); d = Math.hypot(T_.x[k] - e.rx, T_.y[k] - e.ry); }
          if (d > RL) continue;
          const wx = T_.x[k], wy = T_.y[k], sw = sideOf(wx, wy, e.m); if (sw * e.side <= 0) continue;
          if (Math.abs(angDiff(T_.a[k], Math.atan2(e.ry - wy, e.rx - wx))) > half) continue;
          if (d > RD) { if (lit < 0) lit = g.litAt(px, py, te) ? 1 : 0; if (!lit) continue; }
          const sr = sideOf(e.rx, e.ry, e.m), f = sw / (sw - sr), mx = lerp(wx, e.rx, f), my = lerp(wy, e.ry, f);
          const ex = e.m.x2 - e.m.x1, ey = e.m.y2 - e.m.y1, u = ((mx - e.m.x1) * ex + (my - e.m.y1) * ey) / (ex * ex + ey * ey);
          if (u < -0.12 || u > 1.12) continue;
          const uu = clamp(u, 0.03, 0.97), qx = e.m.x1 + ex * uu, qy = e.m.y1 + ey * uu, d1 = Math.hypot(wx - qx, wy - qy) || 1, d2 = Math.hypot(px - qx, py - qy) || 1;
          if (W.los(wx, wy, qx + (wx - qx) / d1 * 2.5, qy + (wy - qy) / d1 * 2.5) && W.los(qx + (px - qx) / d2 * 2.5, qy + (py - qy) / d2 * 2.5, px, py)) return true;
        }
      }
      return false;
    };
    // lighthouse: does a beam pass over (px,py) at any moment of [t0,t1]?
    const Tw = g.tower, swept = (px, py, t0, t1) => {
      if (!Tw) return false;
      const dx = px - Tw.x, dy = py - Tw.y, d = Math.hypot(dx, dy); if (d < TILE * 0.7) return false;
      const phi = Math.atan2(dy, dx), dep = (a) => Tw.depth[Math.floor((((a % TAU) + TAU) % TAU) / TAU * Tw.N) % Tw.N], da = 7 / d;
      if (d > dep(phi) && d > dep(phi + da) && d > dep(phi - da)) return false;
      const m = Tw.width + Tw.omega * mB + 0.12 * TILE / d, per = TAU / Tw.arms, a0 = Tw.omega * (t0 - d / c), a1 = Tw.omega * (t1 - d / c);
      const off = (((phi - a0 + m) % per) + per) % per; return off <= (a1 - a0) + 2 * m;
    };

    // memo tables: −1 unknown, 0 safe, 1 seen
    const cen = new Int8Array(N * (2 * K + 8)).fill(-1), midH = new Int8Array(N * (K + 1)).fill(-1), midV = new Int8Array(N * (K + 1)).fill(-1);
    const cenSeen = (i, h) => { const q = h * N + i; if (cen[q] < 0) cen[q] = seen(i, cx(i), cy(i), h * STEP / 2) ? 1 : 0; return cen[q] === 1; };
    const risky = (i, h) => { for (let q = -mT; q <= mT; q++) if (cenSeen(i, Math.max(0, h + q))) return true; return false; };   // …even a little early or late
    const DX = [0, 1, -1, 0, 0], DY = [0, 0, 0, 1, -1];
    // spots in space-time where an earlier answer turned out to be visible: would this move pass through one?
    const bad = opt.avoid || [], burnt = (i, d, n, k, v) => bad.some(b => [-0.1, 0, 0.1].some(e => { const u = b.t + e - k * STEP; if (u < 0 || u > STEP) return false; const s = Math.min(n, u * v) * TILE; return Math.hypot(cx(i) + DX[d] * s - b.x, cy(i) + DY[d] * s - b.y) < 0.6 * TILE; }));
    const step = (i, mv, k) => {            // may the courier make this move during step k?
      const j = i + DX[mv] + DY[mv] * w;
      if (risky(j, 2 * k + 2) || (bad.length && burnt(i, mv, 1, k, 1 / STEP))) return false;
      if (mv === 0) { if (cenSeen(i, 2 * k + 1)) return false; return !swept(cx(i), cy(i), k * STEP, (k + 1) * STEP); }
      const tab = DX[mv] ? midH : midV, a = Math.min(i, j), q = k * N + a;
      if (tab[q] < 0) tab[q] = seen(N + a * 2 + (DX[mv] ? 0 : 1), (cx(i) + cx(j)) / 2, (cy(i) + cy(j)) / 2, (k + 0.5) * STEP) ? 1 : 0;
      if (tab[q] === 1) return false;
      if (Tw) for (let s = 0; s < 4; s++) { const f = (s + 0.5) / 4; if (swept(lerp(cx(i), cx(j), f), lerp(cy(i), cy(j), f), (k + s / 4) * STEP, (k + (s + 1) / 4) * STEP)) return false; }
      return true;
    };

    // a jump covers up to BLINK_D tiles at BLINK_V, then the courier waits out the rest of the step
    const jump = (i, dir) => { let n = 0; while (n < BLINK_D && W.g[i + (n + 1) * (DX[dir] + DY[dir] * w)] === T.FLOOR) n++; return n; };
    const jumpSafe = (i, dir, n, k) => {
      const e = DX[dir] + DY[dir] * w, t0 = k * STEP, end = i + n * e;
      if (risky(end, 2 * k + 2) || cenSeen(end, 2 * k + 1) || (bad.length && burnt(i, dir, n, k, BLINK_V))) return false;
      for (let q = 1; q <= n; q++) { const a = i + q * e, te = t0 + q / BLINK_V; if (seen(a, cx(a), cy(a), te) || (mT && (seen(a, cx(a), cy(a), te + 0.15) || seen(a, cx(a), cy(a), Math.max(0, te - 0.15)))) || swept(cx(a), cy(a), te - 0.03, q === n ? t0 + STEP : te + 0.03)) return false; }
      return true;
    };

    const from = [];
    let cur = [start], work = 0, states = 1;
    for (let k = 0; k < K; k++) {
      const par = new Int8Array(NM * (B + 1)).fill(-1), next = [], trans = new Uint16Array(N);   // bits 0–4 walk ok, 5 walk computed, 6–9 jump ok, 10–13 jump computed
      for (const st of cur) {
        const used = (st / NM) | 0, mask = ((st % NM) / N) | 0, i = st % N, base = used * NM;
        if (!(trans[i] & 32)) {
          let bits = 32;
          for (let mv = 0; mv < 5; mv++) { const x = i % w + DX[mv], y = ((i / w) | 0) + DY[mv], j = y * w + x; if (W.g[j] !== T.FLOOR && j !== gate) continue; if (step(i, mv, k)) bits |= 1 << mv; }
          trans[i] = bits; if (++work % 40 === 0) yield null;
        }
        for (let mv = 0; mv < 5; mv++) {
          if (!(trans[i] & (1 << mv))) continue;
          const j = i + DX[mv] + DY[mv] * w; if (j === gate && mask !== full) continue;
          const b = boxAt[j], m2 = b >= 0 ? mask | (1 << b) : mask, s2 = base + m2 * N + j;
          if (par[s2] >= 0) continue;
          par[s2] = mv * 2 + (m2 !== mask ? 1 : 0); next.push(s2);
          if (j === gate || (opt.lettersOnly && m2 === full)) {      // the letters are delivered and the gate is reached
            from.push(par);
            const pts = []; let s = s2;
            for (let q = k; q >= 0; q--) {
              const v = from[q][s], jj = s % N, uu = (s / NM) | 0, mm = ((s % NM) / N) | 0, pt = { t: (q + 1) * STEP, x: cx(jj), y: cy(jj) }; pts.push(pt);
              if (v >= 16) { const dir = (v - 16) & 3, n = ((v - 16) >> 2) + 1, d = dir + 1; pt.jump = [DX[d], DY[d]]; s = (uu - 1) * NM + mm * N + jj - n * (DX[d] + DY[d] * w); }
              else s = uu * NM + ((v & 1) ? mm & ~(1 << boxAt[jj]) : mm) * N + jj - DX[v >> 1] - DY[v >> 1] * w;
            }
            pts.push({ t: 0, x: cx(start), y: cy(start) }); pts.reverse();
            return { pts, time: (k + 1) * STEP, margin: opt.margin, jumps: used, states, waits: pts.filter((p, n) => n && p.x === pts[n - 1].x && p.y === pts[n - 1].y).length * STEP };
          }
        }
        if (used >= B) continue;
        for (let dir = 1; dir < 5; dir++) {
          const n = jump(i, dir); if (n < 3) continue;
          const j = i + n * (DX[dir] + DY[dir] * w), s2 = base + NM + mask * N + j; if (par[s2] >= 0) continue;
          const bit = 1 << (dir + 5);
          if (!(trans[i] & bit << 4)) { trans[i] |= bit << 4; if (jumpSafe(i, dir, n, k)) trans[i] |= bit; if (++work % 40 === 0) yield null; }
          if (trans[i] & bit) { par[s2] = 16 + (n - 1) * 4 + dir - 1; next.push(s2); }
        }
      }
      from.push(par); states += next.length; if (!next.length) return null;
      cur = next; yield { k: k + 1, front: cur, N, NM };          // everyone who could be out there now, unseen
    }
    return null;
  },

  /* steer a courier along a plan; analog input keeps them on schedule */
  steer(g, plan, t) {
    const P = plan.pts, STEP = this.STEP, k0 = Math.floor(t / STEP + 1e-6), J = P[k0 + 1];
    if (J && J.jump && !J.done && g.player.blinkN > 0) {          // jump at the start of the step
      J.done = true; g.input.x = J.jump[0]; g.input.y = J.jump[1]; g.tryBlink(); return;
    }
    if (g.player.blink) return;
    if (J && J.jump) { const p = g.player; g.input.x = clamp((J.x - p.x) / 14, -1, 1); g.input.y = clamp((J.y - p.y) / 14, -1, 1); return; }
    const at = (q) => { const f = clamp(q / STEP, 0, P.length - 1), i = Math.min(f | 0, P.length - 2), u = f - i; return [lerp(P[i].x, P[i + 1].x, u), lerp(P[i].y, P[i + 1].y, u)]; };
    const p = g.player, cap = P[k0 + 2] && P[k0 + 2].jump ? (k0 + 1) * STEP : 1e9, a = at(Math.min(t + 0.09, cap)), b = at(Math.min(t + 0.13, cap)), v = [(b[0] - a[0]) / 0.04, (b[1] - a[1]) / 0.04], here = at(t), k = 7;
    let ux = (v[0] + (here[0] - p.x) * k) / (WALK * TILE), uy = (v[1] + (here[1] - p.y) * k) / (WALK * TILE);
    if (t > plan.time) { const G_ = g.gate; ux = (G_.x - p.x) / 20; uy = (G_.y - p.y) / 20; }
    const L = Math.hypot(ux, uy); if (L > 1) { ux /= L; uy /= L; }
    g.input.x = ux; g.input.y = uy;
  },

  /* walk the plan in a real headless game. The result is what actually happened. */
  *walk(def, plan, onStep, late) {
    const g = Game.headless(def), glimpses = []; let n = 0, worst = 0; for (const q of plan.pts) q.done = false;
    while (g.mode === 'play' && g.t < plan.time + 4) {
      this.steer(g, plan, Math.max(0, g.t - (late ? late(g.t) : 0))); g.update(1 / 60);
      for (const w of g.watchers) { worst = Math.max(worst, w.sus); for (const q of w.seen) if (glimpses.length < 40) glimpses.push({ x: q.x, y: q.y, t: g.t - q.delay }); }      // where and when that light left
      if (onStep) onStep(g); if (++n % 30 === 0) yield g.t / plan.time;
    }
    return { win: g.won === true, alarms: g.stats.alarms, seen: g.stats.seen, sus: worst, time: g.stats.time || g.t, game: g, glimpses };
  },

  /* Plan with the roomiest margins that work, and only return routes that survive a real walk unseen.
     Failing that, the best walk that at least raised no alarm (run.seen > 0 says so). */
  REFINE: 6,
  *solve(def, opt = {}) {
    const horizon = opt.horizon || 110, tracks = this.tracks(def, horizon + 4), list = opt.margins || this.MARGINS.slice(def.tier || 0); let spare = null;
    for (let i = 0; i < list.length; i++) {
      const avoid = [];
      for (let round = 0; round <= this.REFINE; round++) {
        const plan = yield* this.plan(def, { horizon, margin: list[i], tracks, avoid }); if (!plan) break;
        const run = yield* this.walk(def, plan), sol = { plan, run, tier: i, rounds: round };
        if (run.win && run.alarms === 0) { if (!run.seen) return sol; if (!spare || run.seen < spare.run.seen) spare = sol; }
        if (!run.glimpses.length) break; avoid.push(...run.glimpses);
      }
    }
    return spare;
  },
  /* run a generator for a few milliseconds under the light speed of the level it belongs to */
  slice(gen, ct, ms, stop) {
    const keep = PHYS.ct, t0 = performance.now(); let r; PHYS.ct = ct;
    try { do r = gen.next(); while (!r.done && !(stop && stop(r.value)) && performance.now() - t0 < ms); } finally { PHYS.ct = keep; }
    return r;
  },
  now(gen) { let r = gen.next(); while (!r.done) r = gen.next(); return r.value; }      // for tests: run to the end at once
};
