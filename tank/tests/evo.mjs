// Evolutions and combos: every evolved weapon must do what its card promises, and the offer rule must make them reachable.
// usage: node tests/evo.mjs [screenshotPrefix]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const shot = process.argv[2];
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r)); const port = server.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = []; const check = (n, ok, x = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };

// Each scene: tough, motionless planes over the tank. `setup(g, G)` runs once, `step(g, S)` after every 0.05 s until it returns something truthy.
const scenes = [
  { name: 'ion', arms: 'ion', label: '天罚: several orbital pillars in one activation', step: `(g)=>g.arms.by.ion.beams.length>=2` },
  { name: 'storm', arms: 'tesla', label: '雷暴: sky lightning strike', step: `(g)=>g.arms.by.tesla.bolts.some(b=>b.big && b.age>0.05)` },
  { name: 'trident', arms: 'rail', label: '三叉磁轨: three beams at once', step: `(g)=>g.arms.by.rail.beams.length>=3` },
  { name: 'vortex', arms: 'gravity,tesla', plain: true, label: '组合技 电磁漩涡: chain lightning electrifies the well', step: `(g)=>g.arms.by.gravity.wells.some(w=>w.charged>0 && w.arcs && w.arcs.length>2)` },
  { name: 'pierce', arms: 'gravity,rail', plain: true, label: '组合技 奇点贯穿: rail beam collapses the well', step: `(g,S)=>g.arms.by.gravity.wells.some(w=>w.combo) || (S.seen = S.seen || g.fx.texts.some(t=>t.str.includes('奇点贯穿')))` },
  { name: 'starfall', arms: 'missiles', label: '星陨: ten stars come down one by one along the constellation and pierce tank roofs',
    setup: `(g)=>{ const e = g.spawnDirect('etank', g.camera.x + 330, 60, -1); e.hp = e.maxHp = 9000; e.speed = 0; e.reload = 99; }`,
    step: `(g,S)=>{ const s = g.arms.by.missiles; if (s.sky && !S.sky) { S.sky = s.sky; S.log = []; } if (!S.sky) return;
      for (const n of S.sky.nodes) if (n.done && !S.log.includes(n)) S.log.push(n);
      if (g.fx.texts.some(t=>t.str === '顶甲击穿')) S.roof = true;
      if (S.log.length < 10 || s.falling.length) return; const xs = S.log.map(n=>n.x); return { ok: S.roof && xs.every((x,i)=>!i || x >= xs[i-1] - 60), info: S.log.length + ' stars, roof hit ' + !!S.roof }; }` },
  { name: 'whitehole', arms: 'gravity', label: '白洞: what the well swallows comes back as homing shards',
    step: `(g,S)=>{ const s = g.arms.by.gravity, w = s.wells[0]; if (w && !S.fed && w.age > 0.5) { S.fed = 1; for (let i = 0; i < 8; i++) g.bombs.push({ x: w.x + (i - 4) * 9, y: w.y + 60, vx: 0, vy: 0, rot: 0, t: 0 }); }
      const h = s.whites[0]; // planes caught in the middle leave the stage, so that the shards have to go and find the others
      if (h && !S.h) { S.h = h; g.enemies = g.enemies.filter(e=>Math.hypot(e.x-h.x,e.y-h.y) > 200); S.hp = g.enemies.map(e=>e.hp); }
      if (!S.h || h || s.shards.length) return; const far = g.enemies.map((e,i)=>S.hp[i] - e.hp).filter(d=>d >= 32), q = S.h;
      return { ok: q.ate >= 8 && q.n === Math.min(44, 14 + q.ate * 2) && q.out === q.n && far.length >= 2, info: 'swallowed ' + q.ate + ', ' + q.out + ' shards, distant planes hit ' + far.length }; }` },
  { name: 'kaleido', arms: 'prism', label: '万花筒: closed polygon burns corners and inside, then shatters',
    step: `(g,S)=>{ const s = g.arms.by.prism; if (s.state === 'fire') { S.n = Math.max(S.n || 0, s.V.length); S.hp = S.hp || g.enemies.map(e=>e.hp); const V = s.V; if (!S.in && s.t > 1 && V.length > 3) { const o = g.tank.T(14,72); let x = o.x, y = o.y; for (const e of V) { x += e.x; y += e.y; } x /= V.length + 1; y /= V.length + 1;
        const e = g.spawnDirect('scout', x, y, 1); e.hp = e.maxHp = 6000; e.vx = 0; e.speed = 0; S.in = e; } S.last = V.map(e=>[e, e.hp]); return; }
      if (!S.last) return; const burst = S.last.filter(([e, hp]) => hp - e.hp >= 88).length; return { ok: S.n >= 5 && S.in && S.in.hp < 5950 && burst >= 4, info: S.n + ' corners, inside took ' + Math.round(6000 - S.in.hp) + ', shattered on ' + burst }; }` },
  { name: 'kiku', arms: 'firework', label: '千轮菊: seven seeds pick different planes, the heart writes a character',
    step: `(g,S)=>{ const s = g.arms.by.firework; S.word = Math.max(S.word || 0, s.stars.filter(q=>q.word !== undefined).length); const t = new Set(s.seeds.map(q=>q.tg && q.tg.id).filter(Boolean)); S.tg = Math.max(S.tg || 0, t.size); S.seeds = Math.max(S.seeds || 0, s.seeds.length);
      if (s.word < 2 || S.word < 1) return; return { ok: S.seeds === 7 && S.tg >= 4 && S.word >= 30, info: S.seeds + ' seeds on ' + S.tg + ' planes, ' + S.word + ' sparks in the character' }; }` },
  { name: 'skynet', arms: 'drones', label: '天网: the web drags a group together and shreds bombs',
    step: `(g,S)=>{ const s = g.arms.by.drones, N = s.net; if (N && N.phase === 'close') { if (!S.in) { S.in = g.enemies.filter(e=>Math.hypot(e.x-N.x,e.y-N.y) < N.R); S.w0 = Math.max(...S.in.map(e=>e.x)) - Math.min(...S.in.map(e=>e.x)); S.bombs = [0,1,2].map(i=>({ x: N.x + i * 20 - 20, y: N.y + 10, vx: 0, vy: 0, rot: 0, t: 0 })); g.bombs.push(...S.bombs); } S.w1 = Math.max(...S.in.map(e=>e.x)) - Math.min(...S.in.map(e=>e.x)); return; }
      if (!S.in) return; return { ok: S.in.length >= 2 && S.w1 < S.w0 * 0.55 && !S.bombs.some(q=>g.bombs.includes(q)), info: S.in.length + ' planes, spread ' + Math.round(S.w0) + ' -> ' + Math.round(S.w1) }; }` },
  { name: 'echo', arms: 'pulse', label: '回响: swept bullets and bombs fly back as notes and hit planes',
    setup: `(g)=>{ const t = g.tank; for (let i = 0; i < 12; i++) g.ebullets.push({ x: t.x + (i - 6) * 30, y: t.y + 230, vx: 0, vy: 0, life: 9 }); for (let i = 0; i < 3; i++) g.bombs.push({ x: t.x + (i - 1) * 60, y: t.y + 260, vx: 0, vy: 0, rot: 0, t: 0 }); }`,
    step: `(g,S)=>{ const s = g.arms.by.pulse; S.max = Math.max(S.max || 0, s.notes.length); S.big = S.big || s.notes.some(n=>n.big); if (s.count < 5 || s.waves.length || s.next.length) return; if (s.mel < 5) return; return { ok: S.max >= 15 && S.big, info: S.max + ' notes in the air, ' + s.mel + ' already struck' }; }` },
  { name: 'aurora', arms: 'barrage', label: '天幕: nothing falls through the curtain, planes inside burn',
    step: `(g,S)=>{ const s = g.arms.by.barrage, c = s.curtains[0]; if (!c) return; if (!S.b && c.age > 1) { S.b = [-300,-150,0,150,300].map(d=>({ x: c.x + d, y: c.y1 + 60, vx: 0, vy: -200, rot: 0, t: 0 })); g.bombs.push(...S.b); S.low = 1e9; const e = g.enemies[0]; e.x = c.x; e.y0 = e.y = (c.y0 + c.y1) / 2; S.e = e; S.hp = e.hp; }
      if (!S.b) return; for (const q of S.b) if (g.bombs.includes(q)) S.low = Math.min(S.low, q.y - c.y0); if (c.age < 3.4) return; return { ok: !S.b.some(q=>g.bombs.includes(q)) && S.low > 0 && S.hp - S.e.hp > 80, info: 'bombs stopped ' + Math.round(S.low) + ' above the hem, plane took ' + Math.round(S.hp - S.e.hp) }; }` },
  { name: 'daylight', arms: 'flare', night: true, label: '白昼: a sun at night, dazzled planes hold their fire, then it falls on them',
    setup: `(g)=>{ for (const e of g.enemies) { e.fireCd = 0.1; e.bombs = 9; } }`,
    step: `(g,S)=>{ const s = g.arms.by.flare, u = s.sun; if (u && !S.on) { S.on = 1; S.k0 = 1; } if (u && u.phase === 'burn' && u.age > 1.2) { for (const e of g.enemies) e.fireCd = Math.min(e.fireCd ?? 0, 0); if (!S.t) { S.t = 1; g.ebullets.length = 0; g.bombs.length = 0; S.near = g.enemies.filter(e=>Math.hypot(e.x-u.x,e.y-u.y) < 380); g.enemies = g.enemies.filter(e=>S.near.includes(e)); } S.shots = Math.max(S.shots || 0, g.ebullets.length + g.bombs.length); S.dark = Math.max(S.dark || 0, g.night.k); S.day = Math.max(S.day || 0, s.day.k); S.hp = S.near.map(e=>e.hp); }
      if (!S.t || u) return; const hit = S.near.filter((e,i)=>S.hp[i] - e.hp > 60).length; return { ok: S.near.length >= 3 && S.shots === 0 && S.day > 0.9 && S.dark < 0.35 && hit >= 1, info: S.near.length + ' planes dazzled, ' + S.shots + ' shots, darkness ' + S.dark.toFixed(2) + ', impact hit ' + hit }; }` },
];

async function run(sc) {
  const pg = await b.newPage({ viewport: shot ? { width: 1280, height: 720 } : { width: 640, height: 360 } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&arms=${sc.arms}&lv=5`);
  await pg.waitForFunction(() => window.__game);
  const r = await pg.evaluate(([sc]) => {
    const G = window.__game, g = G.game; window.__noRender = true;
    G.stopBot(); g.state = 'play'; g.banner = null; g.wave.state = 'idle'; g.wave.n = 5; g.enemies.length = 0; g.tank.hp = g.tank.hpMax = 99999;
    const phase = sc.night ? 0.6 : 0.2; g.skyPhase = phase;
    for (const s of g.arms.list) if (!['cannon', 'mg'].includes(s.id)) { s.cd = 0.2; if (!sc.plain) g.arms.evolve(s.id); }
    const c = g.camera;
    for (const [k, dx, y, d] of [['bomber', -260, 360, 1], ['bomber', 120, 380, -1], ['scout', -120, 300, 1], ['scout', 260, 330, -1], ['diver', 40, 420, 1], ['bomber', 420, 400, -1]]) { const e = g.spawnDirect(k, c.x + dx, y, d); e.hp = e.maxHp = 6000; e.vx = 0; e.speed = 0; }
    if (sc.setup) eval(sc.setup)(g, G);
    const f = eval(sc.step), S = {};
    for (let i = 0; i < 420; i++) { g.skyPhase = phase; G.advance(0.05); const o = f(g, S); if (o) return o === true ? { ok: true, info: '' } : o; }
    return { ok: false, info: 'never happened' };
  }, [sc]);
  if (shot) { await pg.evaluate(() => { window.__freeze = true; window.__noRender = false; }); await pg.waitForTimeout(900); await pg.screenshot({ path: `${shot}-${sc.name}.png` }); }
  await pg.close();
  return { ...r, errs };
}

// the offer rule: whoever keeps taking the main weapon's card gets the evolution, in every run
async function offers() {
  const pg = await b.newPage({ viewport: { width: 640, height: 360 } });
  await pg.goto(`http://127.0.0.1:${port}/?noadapt=1&dpr=1&autostart=1&arms=tesla&lv=1`); await pg.waitForFunction(() => window.__game);
  const r = await pg.evaluate(() => {
    const g = window.__game.game; window.__noRender = true; const Arsenal = g.arms.constructor;
    const out = { runs: 0, evolved: 0, picks: 0, three: true, distinct: true, noMain: 0 };
    for (let k = 0; k < 300; k++) {
      const A = new Arsenal(g); let done = 0;
      for (let p = 1; p <= 8 && !done; p++) {
        const o = A.offer(g.rng, 3); out.three = out.three && o.length === 3; out.distinct = out.distinct && new Set(o.map((q) => q.id)).size === 3;
        const m = o.find((q) => q.main) || o.find((q) => !['cannon', 'mg'].includes(q.id)); if (p > 1 && !o.some((q) => q.main)) out.noMain++;
        if (!m) { A.add(o[0].id); continue; }
        if (m.evo) { A.evolve(m.id); done = p; } else A.add(m.id);
      }
      out.runs++; if (done) { out.evolved++; out.picks = Math.max(out.picks, done); }
    }
    return out;
  });
  await pg.close();
  return r;
}

const t0 = Date.now(), out = new Map(), queue = [...scenes];
let off;
await Promise.all([offers().then((r) => { off = r; }), ...[0, 1, 2].map(async () => { while (queue.length) { const sc = queue.shift(); out.set(sc, await run(sc)); } })]);
for (const sc of scenes) { const r = out.get(sc); check(sc.label, r.ok && !r.errs.length, [r.info, ...r.errs.slice(0, 2)].filter(Boolean).join(' | ')); }
check('供给: three distinct cards, the main weapon always among them, evolved within 8 picks', off.three && off.distinct && off.noMain === 0 && off.evolved === off.runs, JSON.stringify(off));
console.log(res.every(Boolean) ? '\nALL PASSED' : '\nSOME FAILED', ((Date.now() - t0) / 1000).toFixed(0) + 's');
await b.close(); server.close(); process.exit(res.every(Boolean) ? 0 : 1);
