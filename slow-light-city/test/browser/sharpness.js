'use strict';
/* node test/browser/sharpness.js — the rule that trades pixels for smoothness, on made-up devices */
const { kit, devices } = require('./kit.js');
(async () => {
  const { ok, open, done } = await kit('sharpness', devices['iPhone 13']), pg = await open(), res = await pg.evaluate(() => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, make = () => { const r = Object.create(SLC.R); Object.assign(r, { q: 0, good: 0, gaps: [], before: 0, pace: 0, fixed: false, tries: 0, scene: '', log: [] }); r.resize = function () { this.dpr = this.steps()[this.q]; this.log.push(this.dpr); }; r.resize(); return r; }, run = (r, n, f, scene = 'play') => { for (let k = 0; k < n; k++) r.tune(f(r.dpr) * (0.92 + 0.16 * rnd()), scene); }, o = {}; let r;
    r = make(); run(r, 2000, () => 16.7); o.fast = r.log; r = make(); run(r, 2000, d => 8 + 16 * d * d); o.slow = r.log; r = make(); run(r, 2000, d => 4 + 8 * d * d); o.medium = r.log; r = make(); run(r, 2000, () => 33.4); o.saver = r.log; r = make(); run(r, 30, () => 33.4, 'title'); run(r, 2000, () => 33.4); o.saver2 = r.log.slice(-1);
    r = make(); run(r, 60, d => 22 * d); run(r, 600, () => 16.7); r.hope(); run(r, 600, () => 16.7); r.hope(); run(r, 600, () => 16.7); o.hiccup = r.log.slice(-1); r = make(); run(r, 500, () => 60, 'busy'); o.busy = r.log; return o;
  });
  const is = (what, got, want) => ok(what, JSON.stringify(got) === JSON.stringify(want), got.join(' → ')); is('a fast phone keeps every pixel', res.fast, [2]); is('a slow one goes down until it is fluent', res.slow, [2, 1.5, 1]); is('a slightly slow one stops half way', res.medium, [2, 1.5]); is('capped at 30 a second: fewer pixels do not help, so they come back', res.saver, [2, 1.5, 2]); is('…also when the game is started in between', res.saver2, [2]); is('a short hiccup is forgotten after new runs', res.hiccup, [2]); is('time spent by the solver does not count', res.busy, [2]); await done();
})();
