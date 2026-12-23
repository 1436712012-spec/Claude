'use strict';
// node test/playtest.js [runs] [levels file] [levelIndex…]
// How often does a careful bot win a level it has never seen before, with every guard on? One process per CPU core.
const { fork } = require('child_process'), os = require('os'), FILES = (f) => ['core.js', f || 'levels.js', 'game.js'];
if (process.argv[2] === '--child') {
  const X = require('./load.js')(FILES(process.argv[3])), run = require('./courier-bot.js')(X);
  process.on('message', (m) => { if (!m) process.exit(0); process.send({ k: m.k, r: run(m.def || X.LEVELS[m.i], m.seed) }); });
}
function playtest(levels, runs, file) {
  return new Promise((done) => {
    const jobs = [], res = levels.map(() => []); for (let s = 0; s < runs; s++) levels.forEach((L, k) => jobs.push({ k, i: L.i, def: L.def, seed: s + 1 }));
    let left = jobs.length; const n = Math.min(os.cpus().length, 8, left);
    for (let c = 0; c < n; c++) { const p = fork(__filename, ['--child', file || 'levels.js']), next = () => p.send(jobs.length ? jobs.shift() : null); p.on('message', (m) => { res[m.k].push(m.r); if (!--left) done(levels.map((L, k) => summary(L, res[k]))); next(); }); next(); }
  });
}
function summary(L, A) {
  const pc = f => Math.round(A.filter(f).length / A.length * 100), med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }, lost = A.filter(r => !r.win);
  const win = pc(r => r.win), clean = pc(r => r.win && !r.alarms), t = med(A.filter(r => r.win).map(r => r.t));
  return { win, clean, t, text: `${L.name.padEnd(15)} wins ${String(win).padStart(3)}% · without alarm ${String(clean).padStart(3)}% · median ${t.toFixed(0)}s (par ${L.par}) · ${A.length} runs · letters when it fails ${lost.length ? (lost.reduce((a, r) => a + r.boxes, 0) / lost.length).toFixed(1) : '-'} · timeouts ${A.filter(r => r.timeout).length}` };
}
module.exports = playtest;
if (require.main === module && process.argv[2] !== '--child') {
  const file = process.argv[3] || 'levels.js', LV = require('./load.js')(FILES(file)).LEVELS, w = process.argv.slice(4).map(Number), which = w.length ? w : LV.map((_, i) => i);
  playtest(which.map(i => ({ i, name: LV[i].id, par: LV[i].par })), +(process.argv[2] || 24), file).then(rows => { rows.forEach(r => console.log(r.text)); process.exit(0); });
}
