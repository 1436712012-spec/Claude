/** The rules the player lives by, without a picture: what a shot does, what a hit costs, what the left hand can do about it. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './_load.mjs';
const { World, DIFFICULTIES, Foe } = await load('src/game/world.ts', 'src/game/foes.ts'), DT = 1 / 60;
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
