/** The rules the player lives by, without a picture: what a shot does, what a hit costs, what the left hand can do about it. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './_load.mjs';
const { World, DIFFICULTIES, Foe, SHADES, PROGRAMME, Homeward, pack, unpack, restore } = await load('src/game/world.ts', 'src/game/foes.ts', 'src/game/shades.ts', 'src/game/stages.ts', 'src/game/parts.ts'), DT = 1 / 60;
class Dummy extends Foe { constructor(w, sx, sy, z = -20, hp = 2) { super(w, 0); this.place(sx, sy, z); this.hp = hp; this.s = 1; } draw() {} }
const calm = (o = {}) => ({ aim: [0, 0], aimSeen: true, shots: [], held: false, hammer: 1, blade: false, lamp: [-6, -3], lampSeen: true, fist: false, push: false, ...o });
function world(level = 1) { const w = new World(); w.reset(DIFFICULTIES[level]); w.reseed(3); w.heard = []; w.on((h) => w.heard.push(h.type)); return w; }
const run = (w, s, c = calm()) => { for (let t = 0; t < s; t += DT) w.step(DT, typeof c === 'function' ? c(t) : c); }, at = (w, x, y) => w.step(DT, calm({ aim: [x, y], shots: [[x, y]] }));

test('a flick near a target counts; what goes through it, or past it, leaves a star in the night', () => {
  const w = world(), f = w.spawn(new Dummy(w, 3, 1)), g = w.spawn(new Dummy(w, -3, 1, -20, 9)); run(w, 0.2, calm({ aim: [3, 1] })); at(w, 3.55, 1.2); assert.ok(f.dying, 'a near miss is a hit'); assert.equal(w.stats.kills, 1); assert.equal(w.stars.length, 1, 'the shot went on behind it');
  at(w, -3, 1); assert.ok(!g.dying); assert.equal(w.stars.length, 1, 'whoever stands keeps the shot'); at(w, 4, -3); assert.equal(w.stars.length, 2); assert.ok(Math.hypot(w.stars[1].x - 4, w.stars[1].y + 3) < 0.01); assert.deepEqual([w.stats.shots, w.stats.hits], [3, 2]);
});
test('waiting gathers beads, and a charged shot passes through everything in a row', () => {
  const w = world(); run(w, 1.4); assert.equal(w.beads, 4); const row = [-10, -20, -30].map((z) => w.spawn(new Dummy(w, 0, 0, z, 6))); at(w, 0, 0); assert.ok(row.every((f) => f.dying), 'three in a row'); assert.equal(w.beads, 0); assert.equal(w.stats.heavy, 1);
  const v = world(), two = [-10, -20].map((z) => v.spawn(new Dummy(v, 0, 0, z, 1))); at(v, 0, 0); assert.deepEqual(two.map((f) => !!f.dying), [true, false], 'a plain flick stops at the first');
});
test('eight kills in a row double the score, and one hit ends the row', () => {
  const w = world(); for (let i = 0; i < 8; i++) { const f = w.spawn(new Dummy(w, 0, 0, -20, 1)); at(w, 0, 0); assert.ok(f.dying); run(w, 0.05); } assert.equal(w.multiplier, 2); w.crane.inv = 0; w.hurt([0, 0, 0]); assert.equal(w.multiplier, 1); assert.equal(w.stats.maxChain, 8);
  for (let i = 0; i < 3; i++) { w.spawn(new Dummy(w, 0, 0, -20, 1)); at(w, 0, 0); } run(w, 3.6); assert.equal(w.chain, 0, 'the row fades when nothing happens');
});
test('a bullet costs a flame once, clears its surroundings and gives time to breathe', () => {
  const w = world(), c = calm({ lamp: [-2, -1] }); run(w, 0.5, c); w.crane.inv = 0; for (let i = 0; i < 6; i++) w.bullets.add([0, 0, -30], -2, -1, 0, 0, { fly: 1 + i * 0.05 }); run(w, 1.6, c); assert.equal(w.lives, w.maxLives - 1); assert.equal(w.stats.hurts, 1); assert.ok(w.bullets.list.length < 6);
});
test('a bullet that passes close by feeds the ring', () => {
  const w = world(), c = calm({ lamp: [-2, -1] }); run(w, 0.5, c); const e = w.energy, s = w.score; w.bullets.add([0, 0, -30], -2, -1, 0.75, 0, { fly: 1 }); run(w, 1.2, c); assert.equal(w.stats.grazes, 1); assert.equal(w.lives, w.maxLives); assert.ok(w.energy > e && w.score > s);
});
test('a fist slows the world but not the crane, and opening it clears the air', () => {
  const w = world(); w.energy = 1; const far = (t) => { w.bullets.clear(); w.bullets.add([0, 0, -60], 5, 3, 0, 0, { fly: 4, soft: true }); const c = calm({ lamp: [4, 2], fist: t }); w.crane.x = w.crane.y = 0; run(w, 0.35, c); return [w.bullets.list[0].z + 60, w.crane.x]; };
  const [open, crane] = far(false); run(w, 0.4, calm({ fist: true })); const [slow, same] = far(true); assert.ok(slow < open * 0.55, `the bullet flew ${slow.toFixed(1)} instead of ${open.toFixed(1)}`); assert.ok(Math.abs(same - crane) < 0.05, 'the crane keeps its speed');
  w.bullets.add([0, 0, -12], w.crane.x, w.crane.y, 0, 0, { fly: 2 }); run(w, 0.6, calm({ lamp: [4, 2] })); assert.equal(w.stats.bursts, 1); assert.ok(w.heard.includes('burst')); assert.deepEqual(w.bullets.list.map((b) => b.z < -30), [true], 'only the one far away is left'); assert.equal(w.lives, w.maxLives);
});
test('the window only opens with a full ring', () => {
  const w = world(); w.energy = 0.9; run(w, 0.5, calm({ push: true })); assert.equal(w.stats.windows, 0); run(w, 0.1); w.energy = 1; const f = w.spawn(new Dummy(w, 5, 2, -40, 10)); run(w, 1.4, calm({ push: true })); assert.equal(w.stats.windows, 1); assert.ok(f.dying); assert.ok(w.energy < 0.2, 'and takes all of it');
});
test('two fingers cut bullets that a flick cannot stop', () => {
  const w = world(); const hard = () => w.bullets.add([0, 0, -9], 0, 0, 0, 0, { fly: 3, soft: false }); hard(); at(w, 0, 0); assert.equal(w.bullets.list.length, 1, 'ink is not paper'); w.step(DT, calm({ aim: [-3, 0], blade: true })); for (let i = 1; i <= 12; i++) w.step(DT, calm({ aim: [-3 + i * 0.5, 0], blade: true })); assert.equal(w.bullets.list.length, 0); assert.ok(w.heard.includes('cut'));
});
test('out, and lit again: all flames, sixty in a hundred of the score', () => {
  const w = world(); w.score = 1000; for (let i = 0; i < w.maxLives; i++) { w.crane.inv = 0; w.hurt([0, 0, 0]); } assert.ok(w.over); assert.ok(w.heard.includes('out')); at(w, 0, 0); assert.equal(w.stats.shots, 0, 'nobody shoots in the dark'); w.relight(); assert.equal(w.score, 600); assert.equal(w.lives, w.maxLives); assert.ok(!w.over && w.crane.inv > 2);
});
test('nothing hurts at school', () => { const w = world(); w.safe = true; w.hurt([0, 0, 0]); assert.equal(w.lives, w.maxLives); });
test('one hand alone meets fewer bullets', () => { const w = world(), n = () => { w.bullets.clear(); w.bullets.flower([0, 0, -60], 0, 0, 3, 5, { per: 8 }, 0); return w.bullets.list.length; }; run(w, 0.1); const two = n(); run(w, 4, calm({ lampSeen: false })); assert.ok(n() < two, 'the flower is thinner'); });
test('a new evening remembers nothing', () => { const w = world(); w.perks.add('twin'); w.score = 5; w.stars.push({ x: 0, y: 0, size: 1, stage: 0 }); w.spawn(new Dummy(w, 0, 0)); w.reset(DIFFICULTIES[2]); assert.deepEqual([w.perks.size, w.score, w.stars.length, w.foes.length, w.lives], [0, 0, 0, 0, DIFFICULTIES[2].lives]); });
test('when the head moves, a shot still goes to where things are seen', () => {
  const see = (w, f) => { const k = 9 / (9 - f.z); return [w.eye.x + (f.x - w.eye.x) * k, w.eye.y + (f.y - w.eye.y) * k]; };
  for (const z of [-10, -28, -45]) { const w = world(); w.assist = 0; w.eye = { x: 1.3, y: -0.7 }; const f = w.spawn(new Dummy(w, -2, 1, z, 1)), [x, y] = see(w, f); assert.ok(Math.hypot(x - f.sx, y - f.sy) > 0.6, 'the picture has moved'); run(w, 0.3, calm({ aim: [f.sx, f.sy] })); at(w, f.sx, f.sy); assert.ok(!f.dying, 'where it would be for another eye'); run(w, 0.3, calm({ aim: [x, y] })); at(w, x, y); assert.ok(f.dying, `at ${z}`); }
  const w = world(); w.eye = { x: 1.3, y: 0 }; w.bullets.add([0, 0, -30], 0, 0, 0, 0, { fly: 60 }); const b = w.bullets.list[0], k = 9 / 39; run(w, 0.3, calm({ aim: [1.3 - 1.3 * k, 0] })); at(w, 1.3 - 1.3 * k, 0); assert.equal(w.bullets.list.length, 0, 'bullets too'); assert.ok(b);
});
/** a shadow on the sky that has stepped in front of its lamp */
const shadow = (n, w = world()) => { w.stage = 4; const s = w.spawn(new SHADES[n](w)); w.shade = s; run(w, 1.4); w.cocked = w.beads = 0; return [w, s]; };
test('a shadow cannot be hurt: every shot goes through it, opens it a little and still leaves a star', () => {
  for (let n = 0; n < 4; n++) {
    const [w, s] = shadow(n), c = s.rounds()[0], hp = s.hp; at(w, c.x, c.y); assert.equal(s.hp, hp); assert.equal(s.got, 2, `shadow ${n}`); assert.equal(s.cuts().length, 1); assert.equal(w.stars.length, 1); assert.equal(w.heard.filter((h) => h === 'carve').length, 1); assert.ok(w.onShade);
    at(w, -7.8, -4.3); assert.equal(s.got, 2, 'next to it nothing opens'); assert.equal(w.stars.length, 2); assert.ok(!w.onShade); w.shade = null; const [x, y] = [s.rounds()[0].x, s.rounds()[0].y]; at(w, x, y); assert.equal(s.got, 2);
  }
});
test('the cut sits under the crosshair, also for a player who leans to the side, and swims along with the shadow', () => {
  const [w, s] = shadow(3); w.eye = { x: 1.2, y: 0.5 }; const c = s.rounds()[1], k = (9 - s.z) / 9, q = 1 - 1 / k, x = c.x + 1.2 * q, y = c.y + 0.5 * q; at(w, x, y); const [h] = s.cuts(); assert.ok(Math.hypot(w.eye.x + (h[0] - w.eye.x) / k - x, w.eye.y + (h[1] - w.eye.y) / k - y) < 0.06); const before = s.rounds()[1]; run(w, 1.5); const after = s.rounds()[1], [g] = s.cuts(); assert.ok(Math.hypot(after.x - before.x, after.y - before.y) > 0.1); assert.ok(Math.abs((g[0] - h[0]) / k - (after.x - before.x)) < 0.05);
});
test('a shadow full of light burns away; hundreds of shots never need more than 28 cuts; scissors open it too', () => {
  const [w, s] = shadow(2); s.need = 400; for (let i = 0; i < 150; i++) { const c = s.rounds()[i % 3]; at(w, c.x + Math.sin(i * 2.4) * c.r * 0.6, c.y + Math.cos(i * 1.7) * c.r * 0.6); } assert.ok(s.cuts().length <= 28); assert.equal(s.got, 300); s.need = 302; const c = s.rounds()[0]; at(w, c.x, c.y); run(w, 0.1); assert.ok(w.heard.includes('lit')); assert.ok(!s.done, 'it shows itself first'); run(w, 1.8); assert.ok(s.done); run(w, 2); assert.ok(!w.foes.includes(s));
  const [v, t] = shadow(2); let a = 0; for (let i = 0; i < 90; i++) { const r = t.rounds()[0]; a += 0.25; v.step(DT, calm({ aim: [r.x + 1.2 * Math.sin(a), r.y + 0.8 * Math.cos(a * 0.7)], blade: true })); } assert.ok(t.got > 2, `the blade let in ${t.got.toFixed(1)}`); assert.ok(t.got < 20);
});
test('the last watch: four shadows in the old order, a lamp back for each, the window, and everybody goes home', () => {
  const w = world(); w.stage = 4; w.lives = 1; const lit = [], said = []; let homes = 0, order = []; w.on((h) => { if (h.type === 'lit') lit.push(SHADES.findIndex((S) => h.foe instanceof S)); if (h.type === 'warn') said.push(h.text); if (h.type === 'home') homes++; }); w.run(PROGRAMME[4](w));
  for (let t = 0; t < 200 && !w.idle; t += DT) { w.crane.inv = 1; const s = w.shade, c = s?.rounds()[0], p = c ? [c.x, c.y] : [0, 0]; w.step(DT, calm({ aim: p, held: true, push: !!w.sky?.open })); if (s && order.at(-1) !== s) order.push(s); } assert.ok(w.idle, 'it ends'); assert.deepEqual(lit, [0, 1, 2, 3]); assert.equal(order.length, 4); assert.deepEqual(said, ['night', 'shade1', 'shade2', 'shade3', 'push', 'home']); assert.equal(homes, 4); assert.equal(w.lives, 5); assert.equal(w.stats.windows, 1); assert.equal(w.sky, null); assert.equal(w.noFire, false);
  const v = world(); v.stage = 4; v.run(PROGRAMME[4](v)); let t = 0; for (; t < 260 && !v.idle; t += DT) { v.crane.inv = 1; v.step(DT, calm({ aimSeen: false })); } assert.ok(v.idle, 'also when nobody shoots at all'); assert.ok(t > 90 && t < 150, `after ${t.toFixed(0)} s`); assert.ok(Homeward);
});

test('a night is written down and read back: cards, score, record and every hole in the sky', () => {
  const w = world(); w.perks.add('twin').add('wick'); w.score = 5150; Object.assign(w.stats, { shots: 210, hits: 190, kills: 61, seconds: 123.456 }); for (let i = 0; i < 700; i++) w.stars.push({ x: Math.sin(i) * 9, y: Math.cos(i * 2) * 5, size: i % 5 ? 0.6 : 2.32, stage: i % 3 });
  const text = JSON.stringify(pack(w, 3, 2)), k = unpack(JSON.parse(text), new World().stats); assert.ok(k, 'it can be read'); assert.ok(text.length < 24000, `${text.length} characters`); assert.deepEqual([k.watch, k.relit], [3, 2]);
  const v = world(0); restore(v, k); assert.deepEqual([...v.perks], ['twin', 'wick']); assert.deepEqual([v.score, v.maxLives, v.lives], [5150, DIFFICULTIES[0].lives + 2, DIFFICULTIES[0].lives + 2], 'the level of today, and two more lamps from the card'); assert.deepEqual(v.stats, w.stats); assert.equal(v.stars.length, 700); assert.ok(v.stars.every((s, i) => Math.hypot(s.x - w.stars[i].x, s.y - w.stars[i].y) < 0.001 && s.stage === w.stars[i].stage && Math.abs(s.size - w.stars[i].size) < 0.001));
});
test('what makes no sense is not taken for a night', () => {
  const w = world(); w.stars.push({ x: 1, y: 2, size: 0.6, stage: 0 }); const like = new World().stats, good = pack(w, 2, 0), bad = (o) => unpack(o && typeof o === 'object' && !Array.isArray(o) ? JSON.parse(JSON.stringify({ ...good, ...o })) : o, like); assert.ok(bad({}), 'the good one');
  for (const o of [null, undefined, 7, 'x', [], { v: 2 }, { watch: 0 }, { watch: 5 }, { watch: 2.5 }, { watch: '2' }, { perks: ['constructor'] }, { perks: 'twin' }, { score: null }, { score: -5 }, { relit: 'a' }, { stats: null }, { stats: { shots: 1 } }, { holes: [1, 2, 3] }, { holes: [1, 2, 0.6, 9] }, { holes: [1, 'a', 0.6, 1] }, { holes: [1e9, 2, 0.6, 1] }, { holes: {} }]) assert.equal(bad(o), null, JSON.stringify(o));
});
test('a hole is kept where it is in the sky, wherever the head was', () => {
  const w = world(); w.eye = { x: 1.2, y: -0.6 }; at(w, 3, 1); assert.equal(w.stars.length, 1); const [s] = w.stars, seen = [w.eye.x + (s.x * 150 / 9 - w.eye.x) * 9 / 150, w.eye.y + (s.y * 150 / 9 - w.eye.y) * 9 / 150]; assert.ok(Math.hypot(seen[0] - 3, seen[1] - 1) < 1e-6, `seen from there it is under the crosshair: ${seen}`);
});
