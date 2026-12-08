// Chassis + skills + stardust progression: per-tank stats, swift's double jump, the three signature skills
// (烛龙 lance, 天穹裂 dome, 回旋 spin), stardust award / buy / equip / persistence, the opening weapon, the hangar.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const base = `http://127.0.0.1:${port}/?noadapt=1&dpr=1`;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };

const PREP = `const G = window.__game, g = G.game; window.__noRender = true;
  G.stopBot(); g.state = 'play'; g.banner = null; g.narr = null; g.wave.state = 'idle'; g.enemies.length = 0; g.tank.hp = 99999; g.skyPhase = 0.55;
  const idle = { axis: 0, left: false, right: false, fire: false, mg: false, jump: false, missile: false, overdrive: false, skill: false, aimX: 640, aimY: 200 };
  const press = (k, n = 1) => { G.input.virtual = { ...idle, [k]: true }; for (let i = 0; i < n; i++) G.advance(1 / 60); G.input.virtual = { ...idle }; };
  const run = (s) => { G.input.virtual = G.input.virtual || { ...idle }; for (let t = 0; t < s; t += 0.05) G.advance(0.05); };
  const tough = (k, x, y, d) => { const e = g.spawnDirect(k, x, y, d); e.hp = e.maxHp = 5000; e.vx = 0; e.speed = 0; return e; };`;

async function scene(query, body, page) {
  const pg = page || await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`${base}&${query}`);
  await pg.waitForFunction(() => window.__game);
  const out = await pg.evaluate((src) => JSON.stringify(eval(src)), PREP + ';\n' + body);
  if (!page) await pg.close();
  return { o: JSON.parse(out), errs };
}
const E = (r) => (r.errs.length ? ' ERR ' + r.errs.slice(0, 2).join('|') : '');
let r;

// ---- chassis stats ---------------------------------------------------------------------------------
const stats = {};
for (const id of ['warden', 'anvil', 'swift']) {
  r = await scene(`autostart=1&arms=tesla&tank=${id}`, `
    const t = g.tank; t.x = g.camera.x; let vmax = 0;
    G.input.virtual = { ...idle, right: true, axis: 1 }; for (let i = 0; i < 90; i++) { G.advance(1 / 60); vmax = Math.max(vmax, Math.abs(t.vx)); }
    G.input.virtual = { ...idle }; run(1.2);
    press('jump', 2); for (let i = 0; i < 120 && t.vy > 150; i++) G.advance(1 / 60);
    const vyBefore = t.vy; press('jump', 2); const vyAfter = t.vy;
    ({ type: t.type, hp: t.hpMax, vmax: Math.round(vmax), jump: t.ty.jump, dbl: vyAfter > vyBefore + 200, skill: t.sk.id })`);
  stats[id] = r.o;
  if (r.errs.length) stats[id].err = r.errs[0];
}
check('stats: armour 150 / 210 / 115, swift is fastest and anvil slowest',
  stats.warden.hp === 150 && stats.anvil.hp === 210 && stats.swift.hp === 115 && stats.swift.vmax > stats.warden.vmax && stats.warden.vmax > stats.anvil.vmax,
  JSON.stringify(stats));
check('double jump: only the swift can jump again in the air', stats.swift.dbl && !stats.warden.dbl && !stats.anvil.dbl,
  ['warden', 'anvil', 'swift'].map((k) => k + ':' + stats[k].dbl).join(' '));
check('each chassis carries its own skill (lance / dome / spin)', stats.warden.skill === 'lance' && stats.anvil.skill === 'dome' && stats.swift.skill === 'spin' && !Object.values(stats).some((s) => s.err));

// ---- 烛龙 lance -------------------------------------------------------------------------------------
r = await scene('autostart=1&arms=tesla&tank=warden', `
  const t = g.tank, N = g.night; N.ang = Math.PI / 2;
  const P = N.lamp(g); const es = [tough('bomber', P.x + 10, P.y + 420, 1), tough('bomber', P.x - 30, P.y + 720, -1), tough('scout', P.x + 40, P.y + 1000, 1)];
  const far = tough('bomber', P.x + 1400, P.y + 300, 1);
  for (let i = 0; i < 4; i++) g.bombs.push({ x: P.x + 6 * i, y: P.y + 500 + 90 * i, vx: 0, vy: 0, rot: 0, t: 0 });
  const nb = g.bombs.length; t.sk.cd = 0; press('skill');
  const on = t.sk.t > 0 && N.lance; run(2.0);
  ({ on, len: N.len, hurt: es.map((e) => 5000 - e.hp), farHurt: 5000 - far.hp, spot: es.map((e) => +e.spot.toFixed(2)), bombs: nb - g.bombs.length, cd: +t.sk.cd.toFixed(1), after: (run(3.5), t.sk.t <= 0 && !N.lance) })`);
check('烛龙: lance lights up, burns every plane in the cone and the bombs in it, spares the rest, ends after 5 s',
  r.o.on && r.o.len > 1200 && r.o.hurt.every((h) => h >= 100) && r.o.farHurt === 0 && r.o.spot.every((s) => s > 0) && r.o.bombs === 4 && r.o.cd > 14 && r.o.after && !r.errs.length,
  JSON.stringify(r.o) + E(r));

// ---- 天穹裂 dome ------------------------------------------------------------------------------------
r = await scene('autostart=1&arms=tesla&tank=anvil', `
  const t = g.tank, tx = t.x + 260, ty = t.y + 620;
  const sc = g.camera.worldToScreen(tx, ty); idle.aimX = sc.x; idle.aimY = sc.y; G.input.virtual = { ...idle }; run(0.3);
  const es = [tough('bomber', tx, ty, 1), tough('bomber', tx + 170, ty + 40, -1), tough('scout', tx - 160, ty - 60, 1)];
  g.ebullets.push({ x: tx + 60, y: ty + 30, vx: 0, vy: -10, life: 4 }); g.bombs.push({ x: tx - 40, y: ty + 20, vx: 0, vy: 0, rot: 0, t: 0 });
  const clouds0 = g.clouds.length; t.sk.cd = 0; press('skill');
  const flying = !!t.sk.shell; let subsSeen = 0, boom = false;
  for (let i = 0; i < 90; i++) { G.advance(1 / 60); if (!t.sk.shell && !boom) { boom = true; subsSeen = t.sk.subs.length; } }
  const sh = { dx: 0 };
  ({ flying, boom, subsSeen, clouds: g.clouds.length - clouds0, hurt: es.map((e) => 5000 - e.hp), bullets: g.ebullets.length, bombs: g.bombs.length, left: t.sk.subs.length })`);
check('天穹裂: giant shell flies to the reticle, splits into 7 flak clouds, wipes bullets and bombs, hurts the formation',
  r.o.flying && r.o.boom && r.o.subsSeen === 7 && r.o.clouds >= 7 && r.o.left === 0 && r.o.hurt[0] >= 200 && r.o.hurt.reduce((a, h) => a + h, 0) >= 500 && r.o.bullets === 0 && r.o.bombs === 0 && !r.errs.length,
  JSON.stringify(r.o) + E(r));

// ---- 回旋 spin --------------------------------------------------------------------------------------
r = await scene('autostart=1&arms=tesla&tank=swift', `
  const t = g.tank, c = g.camera; run(0.5);
  const es = [tough('bomber', c.x - 300, 520, 1), tough('bomber', c.x + 250, 560, -1), tough('scout', c.x + 420, 480, -1)];
  const m0 = g.missiles.length; t.sk.cd = 0; press('skill');
  const up = t.air && t.vy > 600; let spinMax = 0, inv = 9;
  for (let i = 0; i < 150; i++) { G.advance(1 / 60); spinMax = Math.max(spinMax, Math.abs(t.spinA)); if (t.sk.t > 0) inv = Math.min(inv, t.invuln); }
  const fired = t.sk.n; run(3);
  ({ up, spin: +spinMax.toFixed(2), inv: +inv.toFixed(2), fired, hurt: es.map((e) => 5000 - e.hp), back: t.spinA === 0 && !t.air })`);
check('回旋: leaps, turns a full circle while invulnerable, fires 18 homing missiles that find the planes, lands upright',
  r.o.up && r.o.spin > 5.5 && r.o.inv > 0 && r.o.fired === 18 && r.o.hurt.every((h) => h > 0) && r.o.back && !r.errs.length,
  JSON.stringify(r.o) + E(r));

// ---- stardust: award, buy, equip, persistence, opening weapon --------------------------------------
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const pg = await ctx.newPage();
  await pg.goto(base); await pg.evaluate(() => localStorage.clear());
  r = await scene('', `
    const m = g.meta; const fresh = { dust: m.dust, tank: m.sel.tank, own: m.d.own.tank.slice() };
    const poor = m.buy('tank', 'anvil');
    g.set.diff = 'normal'; g.metaBase = null; g.kills = 40; g.wave.n = 4; g.bossKills = 1; g.score = 12345;
    const a1 = m.award(g, false);
    g.kills = 60; g.wave.n = 7; const a2 = m.award(g, false);
    g.set.diff = 'hard'; g.metaBase = null; g.kills = 0; g.wave.n = 1; g.bossKills = 0; const a3 = m.award(g, true);
    const rich = m.dust; const ok = m.buy('tank', 'anvil'); const okStart = m.buy('start', 'rail'); const afterBuy = m.dust;
    m.select('tank', 'swift');
    ({ fresh, poor, a1: a1.total, a1items: a1.items.length, a2: a2.total, a3: a3.total, rich, ok, okStart, afterBuy, sel: { ...m.sel } })`, pg);
  const o1 = r.o;
  check('stardust: fresh profile, cannot afford, award = 0.5/kill + 8/wave + 25/boss, only new progress pays again, hard ×1.4',
    o1.fresh.dust === 0 && o1.fresh.tank === 'warden' && !o1.poor && o1.a1 === 20 + 24 + 25 && o1.a2 === 10 + 24 && o1.a3 > 0 && !r.errs.length,
    JSON.stringify(o1) + E(r));
  check('buy: anvil and the rail opening weapon are bought and equipped, swift (not owned) is not',
    o1.ok && o1.okStart && o1.afterBuy === o1.rich - 200 - 120 && o1.sel.tank === 'anvil' && o1.sel.start === 'rail', JSON.stringify(o1.sel));
  r = await scene('', `
    const m = g.meta; const kept = { dust: m.dust, own: m.d.own.tank.slice(), sel: { ...m.sel } };
    g.startGame('meta-run');
    const run1 = { type: g.tank.type, hp: g.tank.hpMax, rail: !!g.arms.by.rail, lv: g.arms.lv('rail'), state: g.state };
    m.select('start', 'rail'); g.startGame('meta-run2');
    ({ kept, run1, cleared: !g.arms.by.rail && m.sel.start === null })`, pg);
  check('persistence: a reload keeps stardust and purchases; a new run uses the anvil and starts with the rail',
    r.o.kept.dust === o1.afterBuy && r.o.kept.own.includes('anvil') && r.o.kept.sel.tank === 'anvil' && r.o.run1.type === 'anvil' && r.o.run1.hp === 210 && r.o.run1.rail && r.o.run1.state === 'pick' && !r.errs.length,
    JSON.stringify(r.o) + E(r));
  check('tapping the equipped opening weapon again un-equips it', r.o.cleared);
  await pg.evaluate(() => localStorage.setItem('nightwatch-flak-meta-v1', '{"dust":"lots","own":{"tank":["anvil","tiger"]},"sel":{"tank":"tiger","skin":"nope"}}'));
  r = await scene('', `const m = g.meta; ({ dust: m.dust, own: m.d.own.tank, sel: { ...m.sel } })`, pg);
  check('corrupt profile is repaired (unknown ids dropped, warden always owned)',
    r.o.dust === 0 && r.o.own.includes('warden') && !r.o.own.includes('tiger') && r.o.sel.tank === 'warden' && r.o.sel.skin === 'dusk' && !r.errs.length, JSON.stringify(r.o) + E(r));
  await ctx.close();
}

// ---- hangar ----------------------------------------------------------------------------------------
r = await scene('', `
  g.meta.d.dust = 130; g.meta.save();
  g.openHangar(); const st = g.state; const steps = [];
  g.hangarTab('tank'); g.hangarFocus(2); run(0.3); steps.push(g.tank.type);
  g.hangarAct(); steps.push(g.hangar.msg);
  g.hangarDemo(); run(0.4); steps.push(g.tank.sk.cd > 0);
  g.hangarTab('skin'); g.hangarFocus(1); run(0.2); steps.push(g.tankSkin);
  g.hangarAct(); steps.push(g.hangar.msg, g.meta.dust, g.meta.sel.skin);
  g.hangarTab('start'); g.hangarFocus(0); g.hangarAct(); steps.push(g.hangar.msg);
  for (let i = 0; i < 40; i++) { G.advance(1 / 30); }
  g.closeHangar(); run(0.3);
  ({ st, steps, after: g.state, tank: g.tank.type, skin: g.tankSkin })`);
check('hangar: preview swift, too poor for it, demo its skill, buy 赤霞 paint, too poor for missiles, back to the title',
  r.o.st === 'hangar' && r.o.steps[0] === 'swift' && /星屑不足/.test(r.o.steps[1]) && r.o.steps[2] === true && r.o.steps[3] === 'crimson' &&
  /解锁/.test(r.o.steps[4]) && r.o.steps[5] === 10 && r.o.steps[6] === 'crimson' && /星屑不足/.test(r.o.steps[7]) && r.o.after !== 'hangar' && r.o.tank === 'warden' && r.o.skin === 'crimson' && !r.errs.length,
  JSON.stringify(r.o) + E(r));

await b.close(); server.close();
const fails = res.filter((x) => !x).length;
console.log(fails ? `${fails} FAILED` : `all ${res.length} passed`);
process.exit(fails ? 1 : 0);
