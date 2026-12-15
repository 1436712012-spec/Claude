// Enemy armour 铁蝎: roll-in, range keeping, telegraphed lob (lock, ground marker, dodge), interception,
// roof armour, stomp, ram, kill -> wreck + flying turret, airdrop, wave schedule, first-encounter card, auto-gunner.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };

// a quiet field west of the town, no auxiliary weapons firing, the player's tank parked
const PREP = `const G = window.__game, g = G.game; window.__noRender = true;
  G.stopBot(); g.state = 'play'; g.banner = null; g.narr = null; g.wave.state = 'idle'; g.wave.n = 3; g.enemies.length = 0; g.skyPhase = 0.3;
  g.arms.update = () => {}; const t = g.tank; t.x = 4200; t.y = g.terrain.heightAt(t.x); t.vx = 0; t.hp = t.hpMax = 99999; g.camera.x = t.x;
  const idle = { axis: 0, left: false, right: false, fire: false, mg: false, jump: false, missile: false, overdrive: false, skill: false, aimX: 640, aimY: 200 };
  G.input.virtual = { ...idle };
  const step = (n) => { for (let i = 0; i < n; i++) G.advance(1 / 60); };
  const run = (s) => step(Math.round(s * 60));
  const mk = (dx, dir) => g.spawnDirect('etank', t.x + dx, 0, dir);`;

async function scene(body, query = 'autostart=1&arms=flare&lv=1') {
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&${query}`);
  await pg.waitForFunction(() => window.__game);
  const out = await pg.evaluate((src) => JSON.stringify(eval(src)), PREP + ';\n' + body);
  await pg.close();
  return { o: JSON.parse(out), errs };
}
const E = (r) => (r.errs.length ? ' ERR ' + r.errs.slice(0, 2).join('|') : '');
let r;

// ---- roll-in and range keeping ------------------------------------------------------------------
r = await scene(`
  const k = g.enemies.length; g._spawnEvent({ kind: 'etank', side: 1 });
  const e1 = g.enemies[k]; const off0 = Math.round(e1.x - g.camera.x);
  const tip = !!g.tip; e1.reload = 99; run(9);
  ({ off0, halfW: g.camera.halfW, dist: Math.round(Math.abs(e1.x - t.x)), range: Math.round(e1.range), faces: e1.dir === Math.sign(t.x - e1.x), onGround: Math.abs(e1.y - (g.terrain.heightAt(e1.x) + 30)) < 1, tip })`);
check('roll-in: appears just past the edge of the view, drives in and holds its firing range, facing the player',
  r.o.off0 > r.o.halfW && r.o.off0 < r.o.halfW + 200 && Math.abs(r.o.dist - r.o.range) < 200 && r.o.faces && r.o.onGround && !r.errs.length, JSON.stringify(r.o) + E(r));
check('first encounter shows the rules card', r.o.tip === true);

// ---- telegraphed shot: lock, marker, hit when standing still -----------------------------------
r = await scene(`
  const e = mk(520, -1); e.range = 520; e.reload = 0; const hp0 = t.hp; let aimSeen = false, lockX = null;
  for (let i = 0; i < 120 && e.mode !== 'aim'; i++) step(1);
  aimSeen = e.mode === 'aim'; step(Math.round(e.aimMax * 60) + 2);
  const sh = g.ebullets.find((b) => b.heavy);
  const marker = sh ? { dx: Math.round(sh.ix - t.x), tt: +sh.tt.toFixed(2) } : null;
  for (let i = 0; i < 300 && g.ebullets.some((b) => b.heavy); i++) step(1);
  ({ aimSeen, marker, dmg: Math.round(hp0 - t.hp), reload: +e.reload.toFixed(1) })`);
check('lob: aims for ~1 s with the laser, fires a shell whose ground marker sits on the player, hits a tank that stays put',
  r.o.aimSeen && r.o.marker && Math.abs(r.o.marker.dx) < 60 && r.o.marker.tt > 0.6 && r.o.dmg >= 8 && r.o.reload > 1.5 && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- dodge: drive away once the lock freezes -----------------------------------------------------
r = await scene(`
  const e = mk(520, -1); e.range = 520; e.reload = 0; const hp0 = t.hp;
  for (let i = 0; i < 120 && e.mode !== 'aim'; i++) step(1);
  for (let i = 0; i < 200 && !(e.mode === 'aim' && e.aimT > e.aimMax - 0.3); i++) step(1);
  G.input.virtual = { ...idle, left: true, axis: -1 }; run(2.6); G.input.virtual = { ...idle }; run(1);
  ({ dmg: Math.round(hp0 - t.hp), moved: Math.round(4200 - t.x) })`);
check('dodge: driving off after the lock freezes takes no damage', r.o.dmg === 0 && r.o.moved > 250 && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- interception by a flak cloud -----------------------------------------------------------------
r = await scene(`
  const e = mk(520, -1); e.range = 520; e.reload = 0; const hp0 = t.hp;
  for (let i = 0; i < 200 && !g.ebullets.some((b) => b.heavy); i++) step(1);
  const sh = g.ebullets.find((b) => b.heavy); const s0 = g.score;
  // park a flak cloud on its arc a little ahead
  for (let i = 0; i < 18; i++) step(1);
  g.clouds.push({ x: sh.x + sh.vx * 0.2, y: sh.y + sh.vy * 0.2 - 0.5 * sh.g * 0.04, R: 90, age: 0, life: 5, dps: 0, tick: 9, puffs: [{ ox: 0, oy: 0, r: 40, rot: 0, seed: 1, spin: 0 }], plasma: false, tier: 1 });
  run(1.0);
  ({ gone: !g.ebullets.some((b) => b.heavy), score: g.score - s0, dmg: Math.round(hp0 - t.hp) })`);
check('interception: a flak cloud on the arc detonates the shell in the air (+60, no damage)', r.o.gone && r.o.score >= 60 && r.o.dmg === 0 && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- roof armour --------------------------------------------------------------------------------
r = await scene(`
  const e = mk(400, -1); e.reload = 99; step(2);
  let h0 = e.hp; g.splashAt(e.x + 60, e.y, 40, 40); const side = h0 - e.hp;
  h0 = e.hp; g.splashAt(e.x, e.y + 60, 40, 40); const top = h0 - e.hp;
  ({ side: Math.round(side), top: Math.round(top) })`);
check('roof armour: the same burst does ~1.5x from above than from the side', r.o.top > r.o.side * 1.3 && r.o.side > 0 && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- stomp -----------------------------------------------------------------------------------------
for (const [tk, expectKill] of [['warden', false], ['anvil', true], ['swift', false]]) {
  r = await scene(`
    const e = mk(0, -1); e.reload = 99; step(2); e.x = t.x; e.vx = 0; const hp0 = e.hp;
    t.air = true; t.y = e.gy + 160; t.vy = -700; t.canDbl = false;
    let bounced = false, txt = false;
    for (let i = 0; i < 30; i++) { step(1); if (t.vy > 300 && t.air) bounced = true; }
    ({ dealt: Math.round(hp0 - Math.max(0, e.hp)), dead: !g.enemies.includes(e), bounced, dbl: t.canDbl, wrecks: g.wrecks.length })`, `autostart=1&arms=flare&lv=1&tank=${tk}`);
  if (tk === 'warden') check('stomp: landing on it from a jump hurts it a lot and bounces the tank back up', r.o.dealt >= 150 && r.o.bounced && !r.errs.length, JSON.stringify(r.o) + E(r));
  if (tk === 'anvil') check('stomp: the anvil flattens it in one go (wreck left behind)', r.o.dead && r.o.wrecks === 1 && !r.errs.length, JSON.stringify(r.o) + E(r));
  if (tk === 'swift') check('stomp: the swift gets its second jump back', r.o.bounced && r.o.dbl === true && !r.errs.length, JSON.stringify(r.o) + E(r));
}

// ---- ram ----------------------------------------------------------------------------------------
r = await scene(`
  const e = mk(260, -1); e.reload = 99; step(2); const hp0 = e.hp, ex0 = e.x;
  G.input.virtual = { ...idle, right: true, axis: 1 }; let hit = false, maxGap = 0;
  for (let i = 0; i < 120; i++) { step(1); if (e.hp < hp0) hit = true; }
  G.input.virtual = { ...idle }; run(0.6);
  ({ hit, dealt: Math.round(hp0 - e.hp), pushed: Math.round(e.x - ex0), gap: Math.round(e.x - t.x) })`);
check('ram: driving into it at speed damages it, shoves it back, and the tanks never overlap', r.o.hit && r.o.dealt >= 30 && r.o.pushed > 20 && r.o.gap >= 90 && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- kill: wreck, flying turret, the wave does not wait for the wreck ---------------------------------
r = await scene(`
  const e = mk(380, -1); e.reload = 99; step(2);
  e.hp = 1; g.splashAt(e.x, e.y + 50, 50, 50);
  const removed = (step(2), !g.enemies.includes(e)); const k = g.wrecks[0];
  const tur0 = k && k.tur.y; let flew = 0; for (let i = 0; i < 40; i++) { step(1); flew = Math.max(flew, k.tur.y - tur0); }
  run(2.5); const landed = k.tur.done, cooked = k.cook.length === 0;
  run(8.5);
  ({ removed, wreck: !!k, flew: Math.round(flew), landed, cooked, cleared: g.wrecks.length === 0, kills: g.kills })`);
check('kill: tank leaves the enemy list at once; turret flies up and lands; ammo cooks off; wreck burns out', r.o.removed && r.o.wreck && r.o.flew > 80 && r.o.landed && r.o.cooked && r.o.cleared && r.o.kills >= 1 && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- airdrop ----------------------------------------------------------------------------------------
r = await scene(`
  g.wave.n = 6; const e2 = g.spawnDrop(1);
  const y0 = Math.round(e2.y - g.terrain.heightAt(e2.x)); let retro = false, t0 = 0;
  for (let i = 0; i < 900 && e2.mode === 'drop'; i++) { step(1); retro = retro || e2.retro; t0 = i; }
  ({ y0, retro, landed: e2.mode === 'move', secs: +(t0 / 60).toFixed(1), onView: Math.abs(e2.x - g.camera.x) < g.camera.halfW })`);
check('airdrop: falls under canopies from above the view, fires retro-rockets, lands inside the view and drives', r.o.y0 > 300 && r.o.retro && r.o.landed && r.o.secs < 8 && r.o.onView && !r.errs.length, JSON.stringify(r.o) + E(r));

// ---- schedule + auto gunner ---------------------------------------------------------------------------
r = await scene(`
  const per = {}; for (const n of [1, 2, 3, 6, 8]) { g.startWave(n); per[n] = g.wave.events.filter((ev) => ev.kind === 'etank').length; }
  g.wave.state = 'idle'; g.enemies.length = 0;
  const e = mk(380, -1); e.reload = 99; mk(-2600, 1);
  g.set.ctrl = 'auto'; G.input.virtual = null; step(3);
  const o = g.gunner.out, aim = g.camera.screenToWorld(o.aimX, o.aimY);
  ({ per, target: o.target === e, above: Math.round(aim.y - e.y) })`);
check('schedule: none in wave 1, from wave 2 on, more later', r.o.per[1] === 0 && r.o.per[2] >= 1 && r.o.per[8] >= 2 && !r.errs.length, JSON.stringify(r.o.per) + E(r));
check('auto-gunner engages a tank on screen and bursts just above its roof', r.o.target && r.o.above > 10 && r.o.above < 45, JSON.stringify(r.o));

await b.close(); server.close();
const fails = res.filter((x) => !x).length;
console.log(fails ? `${fails} FAILED` : `all ${res.length} passed`);
process.exit(fails ? 1 : 0);
