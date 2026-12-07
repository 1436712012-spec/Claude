// Evolutions (天罚 / 雷暴 / 三叉磁轨) and combos (电磁漩涡 / 奇点贯穿) actually trigger.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const shot = process.argv[2];
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
async function scene(arms, cond, name) {
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&arms=${arms}&lv=5`);
  await pg.waitForFunction(() => window.__game);
  const ok = await pg.evaluate(([cond]) => {
    const G = window.__game, g = G.game; window.__noRender = true;
    G.stopBot(); g.state = 'play'; g.banner = null; g.wave.state = 'idle'; g.wave.n = 5; g.skyPhase = 0.2; g.enemies.length = 0; g.tank.hp = 99999;
    for (const s of g.arms.list) if (!['cannon', 'mg'].includes(s.id)) { if (['ion', 'tesla', 'rail'].includes(s.id)) s.evo = true; s.cd = 0.2; }
    const c = g.camera;
    for (const [k, dx, y, d] of [['bomber', -260, 360, 1], ['bomber', 120, 380, -1], ['scout', -120, 300, 1], ['scout', 260, 330, -1], ['diver', 40, 420, 1], ['bomber', 420, 400, -1]]) { const e = g.spawnDirect(k, c.x + dx, y, d); e.hp = e.maxHp = 6000; e.vx = 0; e.speed = 0; }
    const f = eval(cond);
    for (let i = 0; i < 300; i++) { G.advance(0.05); if (f(g)) return true; }
    return false;
  }, [cond]);
  if (shot) { await pg.evaluate(() => { window.__freeze = true; window.__noRender = false; }); await pg.waitForTimeout(900); await pg.screenshot({ path: `${shot}-${name}.png` }); }
  await pg.close();
  return { ok, errs };
}
let r;
r = await scene('ion', `(g)=>g.arms.by.ion.beams.length>=2`, 'ion'); check('天罚: several orbital pillars in one activation', r.ok && !r.errs.length, r.errs.slice(0, 2).join('|'));
r = await scene('tesla', `(g)=>g.arms.by.tesla.bolts.some(b=>b.big && b.age>0.05)`, 'storm'); check('雷暴: sky lightning strike', r.ok && !r.errs.length, r.errs.slice(0, 2).join('|'));
r = await scene('rail', `(g)=>g.arms.by.rail.beams.length>=3`, 'trident'); check('三叉磁轨: three beams at once', r.ok && !r.errs.length, r.errs.slice(0, 2).join('|'));
r = await scene('gravity,tesla', `(g)=>g.arms.by.gravity.wells.some(w=>w.charged>0 && w.arcs && w.arcs.length>2)`, 'vortex'); check('组合技 电磁漩涡: chain lightning electrifies the well', r.ok && !r.errs.length, r.errs.slice(0, 2).join('|'));
r = await scene('gravity,rail', `(g)=>g.arms.by.gravity.wells.some(w=>w.combo) || (g.__seenCombo = g.__seenCombo || g.fx.texts.some(t=>t.str.includes('奇点贯穿')))`, 'pierce'); check('组合技 奇点贯穿: rail beam collapses the well', r.ok && !r.errs.length, r.errs.slice(0, 2).join('|'));
console.log(res.every(Boolean) ? '\nALL PASSED' : '\nSOME FAILED');
await b.close(); server.close(); process.exit(res.every(Boolean) ? 0 : 1);
