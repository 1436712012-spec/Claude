// Night-combat showcase: midnight sky, a few aircraft (one running dark), searchlight sweeping.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = process.argv[2] || '/tmp/night';
const extra = process.argv[3] || '';
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&auto=1${extra}`);
await pg.waitForFunction(() => window.__game);
const info = await pg.evaluate(() => {
  const G = window.__game, g = G.game; window.__noRender = true;
  G.stopBot(); g.state = 'play'; g.banner = null; g.wave.state = 'idle'; g.wave.n = 5; g.skyPhase = 0.55; g.enemies.length = 0; g.tank.hp = 99999;
  g.set.ctrl = 'auto';
  const c = g.camera, mk = (k, dx, y, d, dark) => { const e = g.spawnDirect(k, c.x + dx, y, d); e.hp = e.maxHp = 9999; e.vx *= 0.25; e.speed *= 0.25; e.dark = dark; return e; };
  mk('bomber', -380, 470, 1, false); mk('bomber', 260, 520, -1, true); mk('scout', 480, 360, -1, false); mk('bomber', -60, 600, 1, true);
  for (let i = 0; i < 30; i++) { G.advance(0.05); g.skyPhase = 0.55; }
  window.__freeze = true; window.__noRender = false;
  return { k: +g.night.k.toFixed(2), vis: g.enemies.map((e) => [e.kind, e.dark ? 'dark' : 'lit', +(e.vis ?? 1).toFixed(2), e.spot > 0]) };
});
await pg.waitForTimeout(900);
await pg.screenshot({ path: out + '.png' });
console.log(JSON.stringify(info), errs.length ? 'ERR ' + errs.slice(0, 3).join(' | ') : 'no errors');
await b.close(); server.close();
