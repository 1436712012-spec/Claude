'use strict';
/* Shared by the browser tests: opens the game in Chromium, collects console errors, counts what holds.
   Needs Playwright. SHOTS=<folder> also saves the screenshots. */
const path = require('path'), { chromium, devices } = require('playwright');
async function kit(name, context) {
  const browser = await chromium.launch(), cx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 780 } }, context)), errors = []; let bad = 0, n = 0;
  const ok = (what, v, note = '') => { n++; if (!v) bad++; console.log(`${v ? 'ok  ' : 'FAIL'} ${name}: ${what}${note !== '' ? '  — ' + (typeof note === 'string' ? note : JSON.stringify(note)) : ''}`); };
  return {
    cx, ok,
    async open() { const pg = await cx.newPage(); pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); }); await pg.goto('file://' + path.join(__dirname, '..', '..', 'index.html'), { waitUntil: 'domcontentloaded' }); await pg.waitForFunction(() => window.SLC && SLC.Game.world); await pg.waitForTimeout(300); return pg; },
    shot: async (pg, what) => { if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/${name}-${what}.png`, scale: 'css' }); },
    async done() { ok('nothing in the error console', !errors.length, errors.slice(0, 3).join(' | ')); await browser.close(); console.log(`${name}: ${n - bad} of ${n} hold`); process.exitCode = bad ? 1 : process.exitCode || 0; },
  };
}
/* in the page: let the solver's route steer the real game, `speed` steps per frame */
const drive = (pg, speed) => pg.evaluate((speed) => {
  const { Game: G, Solver: S, UI } = SLC, sol = S.now(S.solve(UI.pending.L)); if (!sol) return null; const plan = sol.plan, real = G.update; plan.pts.forEach(q => { q.done = false; });
  G.update = function (dt) { if (this !== G || this.mode !== 'play') return real.call(this, dt); for (let k = 0; k < speed && this.mode === 'play'; k++) { S.steer(this, plan, this.t); real.call(this, 1 / 60); } };
  window.undrive = () => { G.update = real; }; return { time: plan.time, jumps: plan.jumps, seen: sol.run.seen, day: UI.pending.L.daily };
}, speed);
module.exports = { kit, drive, devices };
