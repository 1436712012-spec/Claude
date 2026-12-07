// Weather: schedule, sandstorm (gusts, dust hiding, static), rain (slides, shorter beam), thunderstorm (strikes, reveal, overdrive charge, wells).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const shot = process.argv[2];
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };

async function scene(arms, setup, body, name, shotCond) {
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&arms=${arms}&lv=3`);
  await pg.waitForFunction(() => window.__game);
  const out = await pg.evaluate(([setup, body]) => {
    const G = window.__game, g = G.game; window.__noRender = true;
    G.stopBot(); g.state = 'play'; g.banner = null; g.narr = null; g.wave.state = 'idle'; g.enemies.length = 0; g.tank.hp = 99999;
    eval(setup);
    return eval(body);
  }, [setup, body]);
  if (shot) {
    if (shotCond) await pg.evaluate((c) => { const G = window.__game, g = G.game, f = eval(c); for (let i = 0; i < 400 && !f(g); i++) G.advance(0.02); }, shotCond);
    await pg.evaluate(() => { window.__freeze = true; window.__noRender = false; }); await pg.waitForTimeout(900); await pg.screenshot({ path: `${shot}-${name}.png` });
  }
  await pg.close();
  return { out, errs };
}
const spawnRow = `const c = g.camera; const E = []; for (const [k, dx, y, d] of SPAWN) { const e = g.spawnDirect(k, c.x + dx, y, d); e.hp = e.maxHp = 5000; e.vx = 0; e.speed = 0; E.push(e); }`;
let r;

// schedule
r = await scene('tesla', ``, `const out = {}; for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) { g.startWave(n); out[n] = g.weather.kind; } JSON.stringify(out)`, 'sched');
check('schedule: wave 3 sand, 5 rain, 6 storm, others clear', r.out === JSON.stringify({ 1: 'clear', 2: 'clear', 3: 'sand', 4: 'clear', 5: 'rain', 6: 'storm', 7: 'clear', 8: 'clear' }) && !r.errs.length, r.out + ' ' + r.errs.slice(0, 2).join('|'));

// sandstorm
r = await scene('tesla', `g.wave.n = 3; g.skyPhase = 0.3; g.weather.set('sand', g.time); g.weather.sand = 1; const SPAWN = [['bomber', -150, 380, 1], ['bomber', 120, 420, -1], ['scout', 760, 420, -1], ['bomber', -820, 400, 1]]; ${spawnRow} g.__E = E;`,
  `let wmax = 0; for (let i = 0; i < 80; i++) { G.advance(0.05); wmax = Math.max(wmax, Math.abs(g.wind.v)); } const E = g.__E; JSON.stringify({ wind: wmax, near: E.slice(0, 2).map(e => +e.vis.toFixed(2)), far: E.slice(2).map(e => +e.vis.toFixed(2)), beam: g.night.on })`, 'sand');
{ const o = JSON.parse(r.out); check('沙暴: gusting wind, near planes visible, far planes lost in dust, searchlight on', o.wind > 1.2 && o.near.every((v) => v > 0.6) && o.far.every((v) => v < 0.32) && o.beam > 0.5 && !r.errs.length, r.out + ' ' + r.errs.slice(0, 2).join('|')); }

// rain
r = await scene('missiles', `g.wave.n = 5; g.skyPhase = 0.55; g.weather.set('rain', g.time); g.weather.rain = 0.8; const SPAWN = [['bomber', -200, 380, 1], ['bomber', 250, 420, -1]]; ${spawnRow}`,
  `for (let i = 0; i < 20; i++) G.advance(0.05); g.tank.vx = 340; window.__game.input && 0; const t0 = g.tank.x; G.advance(0.4); JSON.stringify({ vx: Math.round(g.tank.vx), beam: Math.round(g.night.len), slid: Math.round(g.tank.x - t0) })`, 'rain');
{ const o = JSON.parse(r.out); check('雨夜: tank slides on wet ground, searchlight shorter', o.vx > 60 && o.beam < 900 && !r.errs.length, r.out + ' ' + r.errs.slice(0, 2).join('|')); }

// thunderstorm
r = await scene('missiles', `g.wave.n = 6; g.skyPhase = 0.6; g.weather.set('storm', g.time); g.weather.storm = 1; g.weather.rain = 1; g.weather.boltT = 1.2; g.combo.meter = 0; const SPAWN = [['bomber', -300, 380, 1], ['bomber', 200, 430, -1], ['scout', 420, 480, -1], ['bomber', -40, 520, 1]]; ${spawnRow} g.__E = E;`,
  `let seen = false, revealAll = false; for (let i = 0; i < 300 && !seen; i++) { G.advance(0.05); if (g.weather.strikes > 0) seen = true; } for (let i = 0; i < 6; i++) G.advance(0.05); revealAll = g.__E.every(e => e.state === 'dying' || e.vis > 0.9 && e.spot > 0); JSON.stringify({ strikes: g.weather.strikes, hurt: g.__E.filter(e => e.hp < e.maxHp).length, meter: Math.round(g.combo.meter), revealAll, reveal: +g.weather.reveal.toFixed(2) })`, 'storm', `(g)=>g.weather.fT < 0.05 && g.weather.strikes > 1`);
{ const o = JSON.parse(r.out); check('雷暴: lightning strikes a plane, exposes the sky, charges overdrive', o.strikes >= 1 && o.hurt >= 1 && o.meter >= 12 && o.revealAll && !r.errs.length, r.out + ' ' + r.errs.slice(0, 2).join('|')); }

// thunderstorm + gravity well: the bolt goes into the well
r = await scene('gravity', `g.wave.n = 6; g.skyPhase = 0.6; g.weather.set('storm', g.time); g.weather.storm = 1; g.weather.rain = 1; g.weather.boltT = 2.5; const SPAWN = [['bomber', -200, 400, 1], ['bomber', 220, 420, -1], ['scout', 60, 460, 1]]; ${spawnRow} g.arms.by.gravity.cd = 0.1;`,
  `let hit = false; for (let i = 0; i < 400 && !hit; i++) { G.advance(0.05); if (g.weather.strikes > 0 && g.weather.tgt && g.weather.tgt.well) hit = true; if (g.weather.strikes > 3) break; } JSON.stringify({ hit, strikes: g.weather.strikes, charged: g.arms.by.gravity.wells.some(w => w.charged > 0) })`, 'well');
{ const o = JSON.parse(r.out); check('雷暴 + 引力奇点: lightning is drawn into the well', o.hit && !r.errs.length, r.out + ' ' + r.errs.slice(0, 2).join('|')); }

console.log(res.every(Boolean) ? '\nALL PASSED' : '\nSOME FAILED');
await b.close(); server.close(); process.exit(res.every(Boolean) ? 0 : 1);
