'use strict';
/* node test/check-daily-table.js [first] [last] [step] [--fix] — does daily-table.js still match the generator and the rules?
   For every day: the tabled map is sound, the solver finds a route on it, a courier who walks that route in the real
   simulation wins without being seen for a single frame, and the tabled par is the par that route gives.
   --fix rewrites the pars that changed (attempts are never touched: that would swap the map of the day). */
const fs = require('fs'), path = require('path'), X = require('./load.js')(['core.js', 'levels.js', 'game.js', 'solver.js', 'daily-table.js', 'daily.js']), { Solver: S, Daily: D, PHYS } = X;
const fix = process.argv.includes('--fix'), nums = process.argv.slice(2).filter(a => a !== '--fix').map(Number), first = nums[0] || 0, last = nums[1] !== undefined ? nums[1] : 199, step = nums[2] || 1;
const bad = [], pars = new Map(), t0 = Date.now(); let n = 0, again = 0;
for (let day = first; day <= last; day += step) {
  const def = D.known(day), date = D.dateOf(day); n++; if (!def) { bad.push(date + ' not in the table'); continue; }
  PHYS.ct = def.ct; if (!D.sound(def)) { bad.push(date + ' not sound'); continue; }
  const sol = S.now(S.solve(def, { horizon: 80, margins: S.MARGINS.slice(0, 2) })); if (!sol) { bad.push(date + ' no route'); continue; }
  const r = sol.run, par = D.parFor(sol.plan.time); if (sol.rounds) again++;
  if (!r.win || r.alarms || r.seen > 0) bad.push(`${date} walk: win ${r.win} alarms ${r.alarms} seen ${r.seen}`); if (par !== def.par) { bad.push(`${date} par ${def.par}, route gives ${par}`); pars.set(day, par); }
}
console.log(`days ${first}…${last} step ${step}: ${n} checked, ${bad.length} wrong, ${again} needed a second search, ${((Date.now() - t0) / 1000).toFixed(0)}s`); bad.forEach(b => console.log('  ' + b));
if (fix && pars.size) {
  const file = path.join(__dirname, '..', 'daily-table.js'), src = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, src.replace(/'([0-9a-z]{100,})'/, (_, s) => { const a = s.split(''); for (const [day, par] of pars) a[day * 2 + 1] = (par / 5).toString(36); return `'${a.join('')}'`; })); console.log(`rewrote ${pars.size} par(s)`);
}
process.exit(bad.length && !fix ? 1 : 0);
