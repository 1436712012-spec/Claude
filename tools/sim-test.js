// Headless ecosystem run: seeds the demo strokes and reports populations over time.
// usage: node tools/sim-test.js [seed] [minutes] [W] [H]
const Ink = require('./load')(['util.js', 'genome.js', 'strokes.js', 'world.js']);
const seed = +(process.argv[2] || 1), minutes = +(process.argv[3] || 15);
const W = +(process.argv[4] || 1600), H = +(process.argv[5] || 900);
Ink.util.setSeed(seed);
const w = new Ink.World(W, H);
w.seedPlants(Math.round(w.plantCap() * 0.55));
for (const d of Ink.strokes.demoSet(W, H)) {
  const g = Ink.genome.fromStroke(d.raw);
  w.spawnDrawn(g, d.pigment, g.cx, g.cy);
}
const t0 = Date.now();
const dt = 1 / 30;
let next = 30, ev = { speciate: 0, extinct: 0, kill: 0, hybrid: 0 };
while (w.t < minutes * 60) {
  w.step(dt);
  for (const e of w.events) {
    if (e.type === 'speciate') { ev.speciate++; if (e.hybrid) ev.hybrid++; }
    if (e.type === 'extinct') ev.extinct++;
    if (e.type === 'kill') ev.kill++;
  }
  w.events.length = 0;
  if (w.t >= next) {
    next += 30;
    const alive = w.aliveSpecies().sort((a, b) => b.count - a.count);
    const herb = w.creatures.filter((c) => c.diet < 0.3).length, carn = w.creatures.filter((c) => c.diet > 0.7).length;
    console.log(`${Ink.util.fmtTime(w.t)} pop ${String(w.creatures.length).padStart(3)} (草${herb} 肉${carn}) plants ${String(w.pn).padStart(4)} sp ${alive.length} maxGen ${w.stats.maxGen} | ` +
      alive.slice(0, 6).map((s) => `${s.name}${s.count}`).join(' '));
  }
}
const ms = Date.now() - t0;
console.log('events', ev, 'stats', w.stats, `sim ${minutes}min in ${ms}ms (${(minutes * 60 * 30 / ms).toFixed(0)} steps/ms*1000)`);
