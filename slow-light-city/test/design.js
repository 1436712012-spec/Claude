'use strict';
// node test/design.js <levels file> [levelIndex…] — everything a map must pass before it ships
const path = require('path'), fs = require('fs');
const X = require('./load.js')(['core.js', process.argv[2] || 'levels.js', 'game.js', 'solver.js']);
const { Solver: S, LEVELS, Game, TILE, World } = X, which = process.argv.length > 3 ? process.argv.slice(3).map(Number) : LEVELS.map((_, i) => i);
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// an unsteady hand: always a little early or late, drifting smoothly. sd in seconds
function hand(seed, sd) { const R = rng(seed * 991 + 7), N = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R()); let v = N() * sd, last = 0; return (t) => { while (last < t) { last += 1 / 60; v += -v / 60 / 1.2 + sd * Math.sqrt(2 / 1.2 / 60) * N(); } return v; }; }
function check(i) {
  const L = LEVELS[i], bad = []; if (L.map.length !== 21 || L.map.some(r => r.length !== 36)) bad.push('size ' + L.map.map((r, y) => r.length !== 36 ? `row ${y}: ${r.length}` : '').filter(Boolean).join(', '));
  const g = Game.headless(L), W = g.world, s = g.tileOf(g.player.x, g.player.y), gi = g.gate.ty * W.w + g.gate.tx; W.g[gi] = 0;
  g.boxes.forEach(b => { const q = g.tileOf(b.x, b.y); if (!g.bfs(s[0], s[1], q[0], q[1])) bad.push('unreachable letter box ' + q); }); if (!g.bfs(s[0], s[1], g.gate.tx, g.gate.ty)) bad.push('unreachable gate'); W.g[gi] = 5;
  L.watchers.forEach((w, j) => w.route.forEach((q, k) => { const r = w.route[(k + 1) % w.route.length]; if (W.solid(q[0], q[1])) bad.push(`watcher ${j} waypoint ${q} is solid`); else if (w.route.length > 1 && !g.bfs(q[0], q[1], r[0], r[1])) bad.push(`watcher ${j} cannot walk ${q} → ${r}`); }));
  const marks = W.marks.filter(m => m.ch === 'L').map(m => m.x + ',' + m.y); Object.keys(L.lamps || {}).forEach(k => { if (!marks.includes(k)) bad.push('lamp setting without lamp ' + k); }); marks.forEach(k => { if (!(L.lamps || {})[k]) bad.push('lamp without setting ' + k); });
  console.log(`\n== ${L.id}: ${bad.length ? 'PROBLEMS ' + bad.join('; ') : 'structure ok'}`); if (bad.length) return;
  if (g.tower && process.env.BEAM) { let out = ''; for (let y = 0; y < W.h; y++) { for (let x = 0; x < W.w; x++) { const ch = L.map[y][x]; if (W.g[y * W.w + x] !== 0) { out += ch; continue; } let hit = 0; for (let t = 5; t < 8 && !hit; t += 1 / 60) hit = g.beamAt((x + .5) * TILE, (y + .5) * TILE, t) ? 1 : 0; out += hit ? '*' : (ch === '.' ? ' ' : ch); } out += '\n'; } console.log(out); }
  const t0 = Date.now(), tracks = S.tracks(L, 114), sol = {};
  for (const mode of L.abilities.blink ? ['walk only', 'with blink'] : ['walk only']) {
    let done = false;
    for (let m = 0; m < S.MARGINS.length && !done; m++) {
      const p = S.now(S.plan(L, { margin: S.MARGINS[m], tracks, horizon: 110, blink: mode !== 'walk only' })); if (!p) continue;
      const r = S.now(S.walk(L, p)); if (!r.win || r.alarms) { console.log(`   ${mode}: plan at margin ${m} failed when walked (win ${r.win}, alarms ${r.alarms}, t ${r.time.toFixed(1)}/${p.time.toFixed(1)})`); continue; }
      const human = [0.15, 0.3].map(sd => { let ok = 0; const n = 16; for (let q = 1; q <= n; q++) { const z = S.now(S.walk(L, p, null, hand(q, sd))); if (z.win && !z.alarms) ok++; } return `±${sd}s ${Math.round(ok / n * 100)}%`; });
      console.log(`   ${mode}: never seen in ${p.time.toFixed(1)}s (margin ${m}, waits ${p.waits.toFixed(1)}s, jumps ${p.jumps}, ${p.states} states) · clean finish with an unsteady hand ${human.join(', ')}`); done = true; sol[mode] = p;
    }
    if (!done) {
      // which errand is the impossible one?
      const only = (keep, lettersOnly) => { let n = -1; const map = L.map.map(r => r.replace(/B/g, () => (++n === keep ? 'B' : '.'))); const p = S.now(S.plan(Object.assign({}, L, { map }), { margin: S.MARGINS[1], tracks, horizon: 70, blink: mode !== 'walk only', lettersOnly })); return p ? p.time.toFixed(0) + 's' : 'IMPOSSIBLE'; };
      console.log(`   ${mode}: NO unseen route exists on the solver's grid · each letter alone: ${g.boxes.map((b, n) => `(${g.tileOf(b.x, b.y)}) ${only(n, true)}`).join(', ')} · gate alone: ${only(-2, false)}`);
    }
  }
  console.log(`   ${Date.now() - t0} ms`);
}
if (which.length > 1) {        // one process per level
  const { execFile } = require('child_process'); let k = 0; const next = () => { if (k >= which.length) return; const i = which[k++]; execFile(process.execPath, [__filename, process.argv[2] || 'levels.js', String(i)], { env: process.env, maxBuffer: 1e7 }, (e, out, err) => { process.stdout.write(out + (err || '')); next(); }); };
  for (let c = 0; c < Math.min(4, which.length); c++) next();
} else for (const i of which) check(i);
