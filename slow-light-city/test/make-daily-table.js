'use strict';
/* node test/make-daily-table.js <days> — decide, ahead of time, which attempt of each day is a good map.
   Good = sound, the solver finds a route nobody ever sees with comfortable margins, and a bot that has never
   seen the map wins sometimes but not always. Writes ../daily-table.js: two base-36 digits per day (attempt, par / 5). */
const { fork } = require('child_process'), fs = require('fs'), path = require('path'), FILES = ['core.js', 'levels.js', 'game.js', 'solver.js', 'daily.js'];
if (process.argv[2] === '--child') {
  const X = require('./load.js')(FILES), run = require('./courier-bot.js')(X), { Solver: S, Daily: D, PHYS } = X, RUNS = 6;
  process.on('message', (day) => {
    if (day === null) process.exit(0);
    let best = null; const log = [];
    for (let a = 0; a < 30 && (a < 5 || !best); a++) {
      const def = D.make(day, a); PHYS.ct = def.ct; if (!D.sound(def)) { log.push('-'); continue; }
      const sol = S.now(S.solve(def, { horizon: 80, margins: S.MARGINS.slice(0, 2) })); if (!sol || sol.run.seen || sol.plan.time < 28) { log.push('x'); continue; }
      let win = 0; for (let s = 1; s <= RUNS; s++) if (run(def, s).win) win++;
      const off = Math.abs(win / RUNS - 0.6), c = { a, par: D.parFor(sol.plan.time), win, off, time: sol.plan.time }; log.push(win + '/' + RUNS); if (!best || off < best.off) best = c; if (win >= 3 && win <= 5) break;
    }
    process.send({ day, best, log: log.join(' ') });
  });
} else {
  const days = +(process.argv[2] || 200), procs = +(process.argv[3] || 3), X = require('./load.js')(FILES), out = Array(days); let next = 0, left = days; const t0 = Date.now();
  for (let k = 0; k < procs; k++) { const p = fork(__filename, ['--child']), go = () => p.send(next < days ? next++ : null); p.on('message', (m) => {
    out[m.day] = m.best; console.log(X.Daily.dateOf(m.day), X.Daily.make(m.day, 0).tag, m.best ? `attempt ${m.best.a} · unseen in ${m.best.time.toFixed(0)}s · par ${m.best.par} · bot ${m.best.win}/6` : 'NOTHING FOUND', '| tried', m.log);
    if (!--left) { const s = out.map(b => (b ? b.a.toString(36) + (b.par / 5).toString(36) : 'zz')).join(''); fs.writeFileSync(path.join(__dirname, '..', 'daily-table.js'), `'use strict';\n/* Written by test/make-daily-table.js — do not edit. Two base-36 digits per day from ${X.Daily.dateOf(0)}: attempt number, par / 5. */\nconst DAILY_TABLE = '${s}';\n`); console.log(`done: ${days} days in ${((Date.now() - t0) / 1000).toFixed(0)}s, missing ${out.filter(b => !b).length}`); }
    go(); }); go(); }
}
