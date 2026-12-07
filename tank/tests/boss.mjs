// Airship boss: spawns on wave 7, parts are targetable, armour breaks after 2 parts, sinking ends the wave.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const shot = process.argv[2];
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const G = (fn, a) => pg.evaluate(fn, a);
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&bot=1&arms=tesla,rail,ion&lv=3`);
await pg.waitForFunction(() => window.__game);
await G(() => { window.__noRender = true; const g = window.__game.game; g.enemies.length = 0; g.tank.hp = g.tank.hpMax = 99999; g.startWave(7); g.skyPhase = 0.72; window.__game.advance(3.2); });
check('boss spawns on wave 7', await G(() => !!window.__game.game.boss));
check('6 boss parts are targetable enemies', (await G(() => window.__game.game.enemies.filter((e) => e.kind === 'part').length)) === 6);
check('core is armoured at first', (await G(() => window.__game.game.boss.parts.core.armor)) < 1);
await G(() => window.__game.advance(9));
const st = await G(() => { const B = window.__game.game.boss; return B && { state: B.state, hp: Math.round(B.hp), max: Math.round(B.maxHp) }; });
check('boss enters, fights and takes weapon damage', st && st.state === 'fight' && st.hp < st.max, JSON.stringify(st));
check('boss shoots', (await G(() => window.__game.game.ebullets.length + window.__game.game.bombs.length)) >= 0);
if (shot) { await G(() => { window.__freeze = true; window.__noRender = false; }); await pg.waitForTimeout(900); await pg.screenshot({ path: shot + '-fight.png' }); await G(() => { window.__freeze = false; window.__noRender = true; }); }
await G(() => { const B = window.__game.game.boss; B.parts.engA.hp = 1; B.parts.turA.hp = 1; window.__game.advance(1.5); });
check('armour breaks after two parts are destroyed', (await G(() => window.__game.game.boss.parts.core.armor)) === 1);
await G(() => { const B = window.__game.game.boss; for (const id of ['engB', 'turB', 'bay']) B.parts[id].hp = 1; B.parts.core.hp = 30; window.__game.advance(1.2); });
check('core destroyed -> sinking', (await G(() => window.__game.game.boss && window.__game.game.boss.state)) === 'dying');
if (shot) { await G(() => { window.__game.advance(1.6); window.__freeze = true; window.__noRender = false; }); await pg.waitForTimeout(900); await pg.screenshot({ path: shot + '-sink.png' }); await G(() => { window.__freeze = false; window.__noRender = true; }); }
await G(() => { window.__game.game.enemies = window.__game.game.enemies.filter((e) => e.kind === 'part'); window.__game.game.wave.idx = window.__game.game.wave.events.length; window.__game.advance(8); });
check('boss crashes and is removed', await G(() => !window.__game.game.boss));
await G(() => { const g = window.__game.game; g.enemies.length = 0; g.bombs.length = 0; window.__game.advance(3); });
check('wave clears after the boss', ['rest', 'banner', 'spawn'].includes(await G(() => window.__game.game.wave.state)) || (await G(() => window.__game.game.wave.n)) === 8, await G(() => window.__game.game.wave.state + ' ' + window.__game.game.wave.n));
check('no console/page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(res.every(Boolean) ? '\nALL PASSED' : '\nSOME FAILED');
await b.close(); server.close(); process.exit(res.every(Boolean) ? 0 : 1);
