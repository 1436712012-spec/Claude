// The published single-file build (dist/nightwatch-flak.html) must load and play: module order inside the
// bundle differs from the dev server, so an import cycle that works in dev can break only here.
import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const pg = await b.newPage({ viewport: { width: 1180, height: 820 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto('file://' + (process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'dist/nightwatch-flak.html')));
let up = false;
try { await pg.waitForFunction(() => window.__game && window.__game.game.state === 'title', null, { timeout: 15000 }); up = true; } catch (e) { /* reported below */ }
check('bundle boots to the title', up, errs.slice(0, 2).join(' | '));
if (up) {
  const o = await pg.evaluate(() => {
    const G = window.__game, g = G.game; window.__noRender = true;
    G.begin(); if (g.state === 'pick') g.choose(0);
    const t = g.tank; t.hp = t.hpMax = 99999;
    const e = g.spawnDirect('etank', t.x + 420, 0, -1); e.reload = 0;
    for (let i = 0; i < 240; i++) G.advance(1 / 60);
    e.hp = 1; g.splashAt(e.x, e.y + 50, 50, 50);
    for (let i = 0; i < 120; i++) G.advance(1 / 60);
    g.tank.sk.cd = 0; G.input.virtual = { axis: 0, left: false, right: false, fire: false, mg: false, jump: false, missile: false, overdrive: false, skill: true, aimX: 640, aimY: 200 };
    G.advance(1 / 60); G.input.virtual = null; for (let i = 0; i < 60; i++) G.advance(1 / 60);
    return { state: g.state, wrecks: g.wrecks.length, kills: g.kills, skill: g.tank.sk.cd > 0 };
  });
  check('bundle plays: run starts, enemy tank fights and dies into a wreck, the chassis skill fires', o.state === 'play' && o.wrecks === 1 && o.kills >= 1 && o.skill, JSON.stringify(o));
}
check('no console / page errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close();
const fails = res.filter((x) => !x).length;
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
