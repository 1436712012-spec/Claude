'use strict';
/* node test/rules.js [--levels] — every law the game talks about, checked against the running simulation.
   --levels also walks the solver's route through each of the five districts. */
const X = require('./load.js')(['core.js', 'levels.js', 'game.js', 'solver.js', 'replay.js']), { Game, TILE, PHYS, imagesOf, LEVELS, Solver, Replay, doppler, ST, cpx } = X;
let bad = 0; const ok = (name, v, note = '') => { if (!v) bad++; console.log(`${v ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? '  — ' + note : ''}`); };
const open = (marks, w = 36, h = 21) => { const g = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x && y && x < w - 1 && y < h - 1 ? '.' : '#'))); for (const [x, y, c] of marks) g[y][x] = c; return g.map(r => r.join('')); };
const make = (marks, o = {}) => Game.headless(Object.assign({ id: 'test', name: 'test', par: 60, abilities: { dash: true, watch: true, blink: true }, map: open(marks), watchers: [], tips: [] }, o));
const run = (g, s, each) => { for (let k = 0; k < s * 60 && g.mode === 'play'; k++) { g.update(1 / 60); if (each) each(g); } }, at = (n) => (n + 0.5) * TILE;
PHYS.ct = 7;

{ // you see everything as it was
  const g = make([[2, 10, 'P']], { watchers: [{ route: [[12, 4], [30, 4], [30, 16], [12, 16]], speed: 1.7, passive: true }] }), w = g.watchers[0]; let worst = 0, lag = 0, n = 0;
  run(g, 20, () => { for (const q of imagesOf(g.world, w.hist, g.player.x, g.player.y, g.t, { maxDist: 3000 })) { n++; worst = Math.max(worst, Math.abs(q.delay * cpx() - Math.hypot(q.x - g.player.x, q.y - g.player.y))); lag = Math.max(lag, Math.hypot(q.x - w.x, q.y - w.y) / TILE); } });
  ok('an image is exactly distance / c old', n > 1000 && worst < 0.05, `${n} images, worst error ${worst.toFixed(4)} px; the real watcher was up to ${lag.toFixed(1)} tiles away from the one you saw`);
}
{ // mirrors: longer way, older image
  const g = make([[4, 10, 'P'], ...[10, 11, 12, 13, 14, 15, 16].map(x => [x, 3, 'M'])], { watchers: [{ route: [[20, 7], [20, 13]], speed: 1.5, passive: true }] }); let n = 0, worst = 0, older = true;
  run(g, 15, () => { const I = imagesOf(g.world, g.watchers[0].hist, g.player.x, g.player.y, g.t, { maxDist: 3000 }), d = I.find(q => !q.path); for (const q of I) if (q.path) { n++; const [mx, my] = q.path; worst = Math.max(worst, Math.abs(q.delay * cpx() - Math.hypot(mx - g.player.x, my - g.player.y) - Math.hypot(q.x - mx, q.y - my))); if (d && q.delay <= d.delay) older = false; } });
  ok('a mirror image is as old as its whole detour, and older than the direct one', n > 100 && worst < 0.1 && older, `${n} mirror images, worst error ${worst.toFixed(4)} px`);
}
{ // jump at a watcher
  const g = make([[14, 10, 'P'], [15, 9, 'L']], { lamps: { '15,9': [4, 4, 0] }, watchers: [{ route: [[5, 10]], speed: 1 }] }), p = g.player; run(g, 0.3); g.input.x = -1; g.tryBlink(); g.input.x = 0; const t0 = g.t; let first = 0, old = 0, rev = 0, most = 0;
  run(g, 1.6, () => { const S = g.watchers[0].seen; most = Math.max(most, S.length); for (const q of S) { if (q.rev) rev++; if (q.x < at(9)) first = first || g.t - t0; if (q.x > at(13.5)) old = g.t - t0; } });
  ok('jumping at a watcher: he sees you arrive before he sees you leave', first > 0 && first < old, `arrival after ${first.toFixed(2)}s, departure image stays until ${old.toFixed(2)}s`); ok('…with one of you running backwards, and he freezes', rev > 0 && most >= 2 && g.stats.confused >= 1, `${most} of you at once`);
}
{ // dashing
  const speed = (c) => { PHYS.ct = c; const g = make([[2, 10, 'P']]); g.input.x = 1; run(g, 0.5); g.tryDash(); run(g, 0.65); return g.stats.maxBeta; }, a = speed(7), b = speed(5); PHYS.ct = 7;
  ok('a dash reaches 0.89 c, and beats light on slow-light days', a > 0.86 && a < 0.89 && b > 1.2, `${a.toFixed(3)} c at 7 tiles/s, ${b.toFixed(3)} c at 5`);
}
{ // news of an alarm
  const reach = (marks, x, y) => { const g = make([[2, 10, 'P'], ...marks]); g.flash(at(5), at(10), 'alarm'); const f = g.flashes[0]; for (let k = 0; k < 600; k++) { g.t += 1 / 60; if (g.flashReaches(f, x, y)) return g.t; } return null; }, wall = [...Array(19)].map((_, i) => [12, i + 1, '#']), gap = wall.filter(q => q[1] > 3).concat([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(x => [x, 1, 'M']));
  const t = reach([], at(19), at(10)), through = reach(wall, at(19), at(10)), round = reach(gap, at(19), at(10)); ok('an alarm travels at c', Math.abs(t - 2) < 0.02, `14 tiles in ${t.toFixed(2)}s`); ok('…is stopped by walls', through === null); ok('…and gets round a corner in a mirror, later', round > t + 0.2, round && `after ${round.toFixed(2)}s`);
}
{ // hunting an afterimage
  const g = make([[10, 10, 'P']], { watchers: [{ route: [[5, 10]], speed: 1.4 }] }), w = g.watchers[0], p = g.player, log = []; run(g, 6, () => { log.push([p.x, p.y]); if (w.state === ST.alert) g.mode = 'hold'; }); g.mode = 'play'; g.input.y = 1; g.tryDash(); let gap = 0, true_ = 0, n = 0;
  run(g, 0.6, () => { log.push([p.x, p.y]); if (w.seen.length && w.target) { n++; gap = Math.max(gap, Math.hypot(w.target[0] - p.x, w.target[1] - p.y) / TILE); if (log.some(q => Math.hypot(q[0] - w.target[0], q[1] - w.target[1]) < 4)) true_++; } });
  ok('a hunter runs to where he sees you, which is where you were', n > 5 && true_ === n && gap > 1.5, `up to ${gap.toFixed(1)} tiles behind you`);
}
{ // lighthouse
  const g = make([[6, 10, 'P'], [18, 10, 'H']], { tower: { omega: 1.5, arms: 2, width: 0.12 } }), hit = (r) => { for (let k = 0; k < 4000; k++) if (g.beamAt(g.tower.x + r * TILE, g.tower.y + 0.01, 20 + k / 1000)) return 20 + k / 1000; }, a = hit(3), b = hit(13), per = Math.PI / 1.5, lag = (((b - a) % per) + per) % per;
  ok('the beam is bent: far tiles are swept later', Math.abs(lag - 10 / 7) < 0.01, `10 tiles farther out, ${lag.toFixed(3)}s later`); let lit = 0, rang = 0; const d = Math.hypot(g.player.x - g.tower.x, g.player.y - g.tower.y) / cpx(); run(g, 8, () => { if (!lit && g.tower.returns.length) lit = g.t; if (!rang && g.stats.alarms) rang = g.t; }); ok('…and it only learns of you when your light is back', Math.abs(rang - lit - d) < 0.03, `${(rang - lit).toFixed(2)}s after the hit, light needs ${d.toFixed(2)}s`);
}
{ // colour
  const q = { x: 0, y: 0, vx: 100, vy: 0 }; ok('approaching images turn blue, receding ones red', doppler(q, 500, 0) > 1.2 && doppler(q, -500, 0) < 0.8, `${doppler(q, 500, 0).toFixed(2)} and ${doppler(q, -500, 0).toFixed(2)}`);
}
{ // the recording
  const g = make([[4, 10, 'P'], ...[10, 11, 12, 13, 14, 15, 16].map(x => [x, 3, 'M'])], { watchers: [{ route: [[20, 7], [20, 13]], speed: 1.5, passive: true }, { route: [[28, 4], [28, 16], [24, 16]], speed: 1.8, passive: true }] }), live = []; Replay.reset(g); let k = 0;
  run(g, 14, () => { if (++k % 90 === 0) { g.player.blinkN = 3; g.input.x = [1, 0, -1, 0][(k / 90) % 4]; g.input.y = [0, 1, 0, -1][(k / 90) % 4]; g.tryBlink(); } Replay.rec(g); if (k % 5 === 0) for (const w of g.watchers) for (const q of imagesOf(g.world, g.player.hist, w.x, w.y, g.t, { maxDist: 900 })) live.push([w.i, g.t, q.x, q.y, q.delay, !!q.path, !!q.rev]); });
  let worst = 0; for (const [i, t, x, y, d, m, r] of live) { const o = Replay.W[i].at(t); worst = Math.max(worst, Math.min(...imagesOf(g.world, Replay.P, o.x, o.y, t, { maxDist: 900 }).filter(q => !!q.path === m && !!q.rev === r).map(q => Math.hypot(q.x - x, q.y - y) + Math.abs(q.delay - d) * TILE))); }
  ok('the replay shows each watcher what he saw', live.length > 300 && worst < 0.01, `${live.length} images (${live.filter(q => q[5]).length} mirrored, ${live.filter(q => q[6]).length} backwards), worst difference ${worst.toFixed(5)} px`);
}
if (process.argv.includes('--levels')) for (const L of LEVELS) { const s = Solver.now(Solver.solve(L)); ok(`${L.name}: a route nobody sees`, s && s.run.win && !s.run.alarms && !s.run.seen && s.plan.time < L.par, s && `${s.plan.time.toFixed(1)}s, par ${L.par}, searches ${s.rounds + 1}`); }
console.log(bad ? `${bad} FAILED` : 'all rules hold'); process.exit(bad ? 1 : 0);
