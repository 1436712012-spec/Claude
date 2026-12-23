'use strict';
/* A stand-in for a careful human player, used to measure difficulty with every guard switched on.
   It only knows what the screen shows: delayed images, their printed delay, last sightings, view cones
   including their mirrored parts, lamp light, and the red "they see you" ghosts. It reacts late,
   guesses imperfectly, waits when the way is watched, runs and hides when spotted.
   It never uses the pocket watch. */
module.exports = function makeBot(X) {
  const { Game, TILE, ST, CONE, RANGE_DARK, RANGE_LIT, imagesOf, clamp, T, TAU } = X;
  const rng = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  return function run(def, seed, opt = {}) {
    const R = rng(seed * 7919 + 17), g = Game.headless(def), W = g.world, w = W.w, N = W.w * W.h, p = g.player;
    const skill = 0.6 + R() * 0.4, react = 0.18 + R() * 0.2, patience = 6 + R() * 6, wait0 = R() * 4, NB = [1, -1, w, -w];
    const cx = i => (i % w + 0.5) * TILE, cy = i => ((i / w | 0) + 0.5) * TILE, tile = (x, y) => clamp(y / TILE | 0, 0, W.h - 1) * w + clamp(x / TILE | 0, 0, w - 1);
    const lampNear = new Uint8Array(N); for (let i = 0; i < N; i++) for (const l of g.lamps) if (Math.hypot(cx(i) - l.x, cy(i) - l.y) < l.R && W.los(l.x, l.y, cx(i), cy(i))) lampNear[i] = 1;
    const know = g.watchers.map(() => null), field = (src) => { const d = new Int16Array(N).fill(999), q = []; for (const s of src) { d[s] = 0; q.push(s); } for (let h = 0; h < q.length; h++) for (const e of NB) { const j = q[h] + e; if (W.g[j] === T.FLOOR && d[j] === 999) { d[j] = d[q[h]] + 1; q.push(j); } } return d; };
    let next = 0, waited = 0, spotted = -1, fleeing = false, lastSeenT = -9, path = [];
    const ahead = (k, lead) => {          // where is that watcher after `lead` more seconds?
      let x = k.x + k.vx * lead, y = k.y + k.vy * lead; for (let b = lead; W.solidPx(x, y) && b > 0; b -= 0.1) { x = k.x + k.vx * b; y = k.y + k.vy * b; } return [x, y, k.a];
    };
    while (g.mode === 'play' && g.t < 170) {
      if (g.t >= next) {
        next = g.t + 0.12;
        g.watchers.forEach((o, j) => { const im = imagesOf(W, o.hist, p.x, p.y, g.t, { maxDist: 45 * TILE }); if (im.length) { const q = im.reduce((a, b) => a.delay < b.delay ? a : b); know[j] = { x: q.x, y: q.y, vx: q.vx, vy: q.vy, a: q.a, st: Math.floor(q.s / 10), at: g.t - q.delay, saw: g.t }; } });
        const seers = g.watchers.filter(o => o.seen.length); if (seers.length) { if (spotted < 0) spotted = g.t; lastSeenT = g.t; } else spotted = -1;
        const danger = new Float32Array(N), here = tile(p.x, p.y), hunters = [];
        know.forEach((k) => {
          if (!k) return; const age = g.t - k.at, hunting = k.st === ST.alert || k.st === ST.search; if (g.t - k.saw > 4) return;
          if (hunting && g.t - k.saw < 3) hunters.push(tile(k.x, k.y));
          for (const s of [0.1, 0.9, 1.8]) {
            const [x, y, a] = ahead(k, Math.min(age * skill + s, 2.8)), wt = (s < 1 ? 1 : 0.6) * (hunting ? 1.4 : 1);
            for (let r = -10; r <= 10; r++) {
              const ray = W.ray(x, y, a + r / 10 * (CONE + 0.12), (RANGE_LIT + 0.3) * TILE, 1).pts; let run_ = 0;
              for (let q = 2; q < ray.length; q += 2) { const dx = ray[q] - ray[q - 2], dy = ray[q + 1] - ray[q - 1], L = Math.hypot(dx, dy) || 1; for (let d = 0; d < L; d += TILE * 0.7) { const i = tile(ray[q - 2] + dx / L * d, ray[q - 1] + dy / L * d), D = (run_ + d) / TILE; if (D <= RANGE_DARK + 0.4 || lampNear[i]) danger[i] = Math.max(danger[i], wt); } run_ += L; }
            }
            const c = tile(x, y); for (let yy = -2; yy <= 2; yy++) for (let xx = -2; xx <= 2; xx++) { const i = c + yy * w + xx; if (i >= 0 && i < N && Math.hypot(xx, yy) < 2) danger[i] = Math.max(danger[i], 1.7 * wt); }
          }
        });
        if (g.tower) for (let i = 0; i < N; i++) if (W.g[i] === T.FLOOR) { const d = Math.hypot(cx(i) - g.tower.x, cy(i) - g.tower.y); if (d > TILE * 0.7 && d <= g.tower.depth[Math.floor(((Math.atan2(cy(i) - g.tower.y, cx(i) - g.tower.x) + TAU) % TAU) / TAU * g.tower.N) % g.tower.N]) danger[i] = Math.max(danger[i], 0.35); }
        // decide: run and hide, or go on delivering
        if (spotted >= 0 && g.t - spotted > react) { if (!fleeing) g.tryDash(); fleeing = true; }
        if (fleeing && g.t - lastSeenT > 1.2 && !hunters.length) fleeing = false;
        let goal = -1;
        if (fleeing) {
          const src = hunters.concat(seers.map(o => know[o.i] ? tile(know[o.i].x, know[o.i].y) : tile(o.x, o.y))), D = field(src.length ? src : [here]), M = field([here]); let bs = -1e9;
          for (let i = 0; i < N; i++) if (M[i] > 0 && M[i] < 13 && D[i] > M[i] + 1) { const hid = !src.some(s => W.los(cx(s), cy(s), cx(i), cy(i))), sc = Math.min(D[i], 20) * 0.6 - M[i] * 0.5 + (hid ? 5 : 0) - danger[i] * 4; if (sc > bs) { bs = sc; goal = i; } }
        }
        if (goal < 0) {
          const M = field([here]); let bd = 1e9; const left = g.boxes.filter(b => !b.done).map(b => tile(b.x, b.y)); if (!left.length) left.push(g.gate.ty * w + g.gate.tx);
          for (const q of left) { const c = M[q] + danger[q] * 6; if (c < bd) { bd = c; goal = q; } }
        }
        const cost = new Float64Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), hc = [0], hi = [here]; cost[here] = 0;   // 64-bit: with 32-bit costs equal paths look "shorter" and re-queue forever
        while (hi.length) {
          const c0 = hc[0], i = hi[0], lc = hc.pop(), li = hi.pop();
          if (hi.length) { let k = 0; for (;;) { let m = 2 * k + 1; if (m >= hi.length) break; if (m + 1 < hi.length && hc[m + 1] < hc[m]) m++; if (hc[m] >= lc) break; hc[k] = hc[m]; hi[k] = hi[m]; k = m; } hc[k] = lc; hi[k] = li; }
          if (c0 > cost[i]) continue; if (i === goal) break;
          for (const d of NB) { const j = i + d; if (W.g[j] !== T.FLOOR) continue; const nc = c0 + 1 + danger[j] * (fleeing ? 4 : 14); if (nc >= cost[j]) continue; cost[j] = nc; prev[j] = i; let k = hi.length; hc.push(nc); hi.push(j); while (k > 0) { const q = (k - 1) >> 1; if (hc[q] <= nc) break; hc[k] = hc[q]; hi[k] = hi[q]; k = q; } hc[k] = nc; hi[k] = j; }
        }
        const pt = []; if (prev[goal] >= 0) for (let k = goal; k !== here; k = prev[k]) pt.unshift(k);
        const ahead2 = pt.length ? Math.max(danger[pt[0]], danger[pt[1] ?? pt[0]]) : 0;
        // the way stays watched: jump across it, if a straight jump lands somewhere calm and much nearer to the goal
        if (!fleeing && def.abilities.blink && p.blinkN > 0 && ahead2 > 0.55 && Math.hypot(cx(here) - p.x, cy(here) - p.y) < 0.25 * TILE) {
          const G_ = field([goal]); let best = 5, dir = 0;
          for (const e of NB) { let n = 0; while (n < 6 && W.g[here + (n + 1) * e] === T.FLOOR) n++; const j = here + n * e; if (n >= 4 && danger[j] < 0.5 && G_[here] - G_[j] > best) { best = G_[here] - G_[j]; dir = e; } }
          if (dir) { g.input.x = dir === 1 ? 1 : dir === -1 ? -1 : 0; g.input.y = dir === w ? 1 : dir === -w ? -1 : 0; g.tryBlink(); path = []; next = g.t + 0.4; }
        }
        if (!fleeing && ahead2 > 0.55 && danger[here] < 0.5 && waited < patience) { waited += 0.12; path = []; }
        else if (!fleeing && danger[here] > 0.55) { let bi = -1, bs = 1e9; const M = field([here]); for (let i = 0; i < N; i++) if (M[i] < 7 && danger[i] < 0.4 && M[i] < bs) { bs = M[i]; bi = i; } path = pt; if (bi >= 0 && bi !== here) { const q = field([bi]); path = []; let k = here; while (k !== bi && path.length < 8) { const n = NB.map(d => k + d).filter(j => q[j] < q[k]); if (!n.length) break; n.sort((a, b) => danger[a] - danger[b]); k = n[0]; path.push(k); } } }
        else { if (ahead2 <= 0.55) waited = Math.max(0, waited - 0.05); path = pt; }
      }
      g.input.x = g.input.y = 0;
      if (g.t >= wait0 || fleeing) { while (path.length && Math.hypot(cx(path[0]) - p.x, cy(path[0]) - p.y) < 0.22 * TILE) path.shift(); if (path.length) { const dx = cx(path[0]) - p.x, dy = cy(path[0]) - p.y, d = Math.hypot(dx, dy) || 1; g.input.x = dx / d; g.input.y = dy / d; } }
      if (opt.onStep) opt.onStep(g);
      g.update(1 / 60);
    }
    return { win: g.won === true, timeout: g.won === null, t: g.t, alarms: g.stats.alarms, boxes: g.boxes.filter(b => b.done).length, seen: g.stats.seen };
  };
};
