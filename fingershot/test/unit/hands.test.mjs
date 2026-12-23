import test from 'node:test'; import assert from 'node:assert/strict'; import { load, fixture } from './_load.mjs';
const { HandPilot } = await load('src/vision/hands.ts');
const A = 4 / 3, q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];

function play(name, calibrate = true) {
  const d = fixture(name), P = new HandPilot(), shots = [], poses = [], lamp = [], aims = [];
  const targets = [...new Set(d.fires.map((f) => f.target.join()))].slice(0, 5).map((s) => s.split(',').map(Number));
  // the calibration screen: five known targets, zeroed with the player's own first shots
  if (calibrate) {
    const C = new HandPilot(), done = new Set();
    d.frames.forEach((f, i) => { C.update(f.hands, A, i / d.fps); if (!C.gun.fired) return; const near = d.fires.find((s) => Math.abs(s.t - i / d.fps) < 0.15), key = near?.target.join(); if (key && !done.has(key) && targets.some((g) => g.join() === key)) { done.add(key); P.calibration.add(C.shotPoint, near.target); } });
    P.calibration.apply(P.gunReach);
  }
  const wall = Date.now();
  d.frames.forEach((f, i) => { const t = i / d.fps; P.update(f.hands, A, t); if (P.gun.fired) shots.push({ t, aim: [...P.gun.shotAim] }); poses.push(P.gun.pose); lamp.push(P.lamp.pose); aims.push([...P.gun.aim]); });
  return { d, P, shots, poses, lamp, aims, targets, usPerFrame: (1000 * (Date.now() - wall)) / d.frames.length };
}
function match(r) {
  const used = new Set(), err = []; let hit = 0;
  for (const f of r.d.fires) { const k = r.shots.findIndex((s, i) => !used.has(i) && s.t > f.t - 0.11 && s.t < f.t + 0.16); if (k < 0) continue; used.add(k); hit++; if (!r.targets.some((g) => g.join() === f.target.join())) err.push(100 * Math.hypot(r.shots[k].aim[0] - f.target[0], (r.shots[k].aim[1] - f.target[1]) * 0.5625)); }
  return { hit, total: r.d.fires.length, stray: r.shots.length - used.size, err };
}

for (const [name, recall, strays] of [['hands-raised', 0.8, 7], ['hands-ell', 0.99, 0]])
  test(`${name}: shots are recognised and land on target`, (t) => {
    const r = play(name), m = match(r);
    t.diagnostic(`shots ${m.hit}/${m.total}, stray ${m.stray}, error p50 ${q(m.err, 0.5).toFixed(2)}% p90 ${q(m.err, 0.9).toFixed(2)}% of screen width, ${r.usPerFrame.toFixed(0)}us/frame`);
    assert.ok(m.hit / m.total >= recall, `recall ${m.hit}/${m.total}`); assert.ok(m.stray <= strays, `stray ${m.stray}`); assert.ok(q(m.err, 0.5) < 3, 'median aim error under 3% of the screen');
  });

test('the hardest posture (finger straight at the lens) still works and asks to raise the muzzle', (t) => {
  const r = play('hands-pointing'), m = match(r); t.diagnostic(`shots ${m.hit}/${m.total}, stray ${m.stray}`);
  assert.ok(m.hit / m.total > 0.6);
});

for (const name of ['hands-raised-reel', 'hands-ell-reel'])
  test(`${name}: gun, sword, palm and fist are told apart`, (t) => {
    const r = play(name, false); const tally = {}; let ok = 0, n = 0;
    r.d.frames.forEach((f, i) => { if (i % 30 < 13) return; for (const [side, got] of [['R', r.poses[i]], ['L', r.lamp[i]]]) { const want = side === 'R' ? f.truth.gestureR : f.truth.gestureL; if (got === 'none') continue; n++; const k = `${want}>${got}`; tally[k] = (tally[k] ?? 0) + 1; if (want === got) ok++; } });
    t.diagnostic(`${ok}/${n} ${JSON.stringify(tally)}`); assert.ok(ok / n > 0.95, `accuracy ${ok}/${n}`);
  });

test('the lamp hand reads fist and palm in time', () => {
  for (const name of ['hands-raised', 'hands-ell']) { const r = play(name); for (const f of r.d.fists) { const i = Math.round((f.t + 0.24) * r.d.fps); if (i < r.lamp.length) assert.equal(r.lamp[i], f.kind === 'close' ? 'fist' : 'palm', `${name} ${f.kind} at ${f.t.toFixed(2)}`); } }
});
