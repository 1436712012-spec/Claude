// Showcase: a transport dropping paratroopers and a turret near the tank.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = process.argv[2] || '/tmp/ground';
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&arms=tesla&lv=1`);
await pg.waitForFunction(() => window.__game);
const log = [];
const r = await pg.evaluate(() => {
  const G = window.__game, g = G.game; window.__noRender = true;
  G.stopBot(); g.state = 'play'; g.banner = null; g.wave.state = 'idle'; g.wave.n = 6; g.skyPhase = 0.2; g.enemies.length = 0; g.tank.hp = 99999; g.arms.by.tesla.cd = 999;
  g.set.ctrl = 'manual';
  const e = g.spawnDirect('transport', g.camera.x - 500, 430, 1); e.turretCrate = true; e.cargo = 5;
  const out = [];
  for (let k = 0; k < 7; k++) { G.advance(1); out.push(g.enemies.map((x) => x.kind + (x.phase ? ':' + x.phase : '')).join(' ')); }
  return out;
});
await pg.evaluate(() => { window.__freeze = true; window.__noRender = false; });
await pg.waitForTimeout(900);
await pg.screenshot({ path: out + '-drop.png' });
const r2 = await pg.evaluate(() => { const G = window.__game, g = G.game; window.__freeze = false; window.__noRender = true; G.advance(7); return g.enemies.map((x) => x.kind + (x.phase ? ':' + x.phase : '')).join(' '); });
await pg.evaluate(() => { window.__freeze = true; window.__noRender = false; });
await pg.waitForTimeout(900);
await pg.screenshot({ path: out + '-land.png' });
console.log(r.join('\n')); console.log('after 14s:', r2); console.log(errs.length ? 'ERR ' + errs.slice(0, 3).join(' | ') : 'no errors');
await b.close(); server.close();
