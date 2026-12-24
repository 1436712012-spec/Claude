import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './_load.mjs';
const { Governor } = await load('src/render/governor.ts');
/** a machine: milliseconds the graphics card needs at a given scale, and the beat of its screen */
function live({ gpu, screen = 60, seconds = 40, pixels = 1920 * 1080, each }) { let s = 1; const g = new Governor(() => pixels, (v) => { s = v; }), first = s, P = 1000 / screen, log = []; let t = 0, n = 0; while (t < seconds) { const need = gpu(s, t), ms = Math.max(P, Math.ceil(need / P - 0.02) * P) + Math.sin(n++ * 1.7) * 0.4; g.watch(each ? each(ms, n) : ms); t += ms / 1000; log.push([t, s, ms]); } return { g, first, s, log, last: log.slice(-60).reduce((a, x) => a + x[2], 0) / 60 }; }
test('a 50 Hz screen keeps its sharpness', () => { const r = live({ gpu: () => 6, screen: 50 }); assert.equal(r.s, r.first); assert.ok(Math.abs(r.g.rhythm - 20) < 1); });
test('a 30 Hz power saver keeps its sharpness', () => { const r = live({ gpu: () => 8, screen: 30 }); assert.equal(r.s, r.first); });
test('a busy processor is not blamed on the resolution', () => { const r = live({ gpu: () => 24, screen: 144 }); assert.equal(r.s, r.first); });
test('a slow graphics card gets fewer pixels until it is fluent', () => { const r = live({ gpu: (s) => 4 + 30 * s * s }); assert.ok(r.s < r.first * 0.75, `scale ${r.s}`); assert.ok(r.last < 18, `${r.last} ms`); });
test('half the frames missed: two steps without visible gain are not given up', () => { const r = live({ gpu: (s) => 2 + 24 * s * s }); assert.ok(r.last < 18, `${r.last} ms at ${r.s}`); });
test('single stutters do not matter', () => { const r = live({ gpu: () => 9, each: (ms, n) => (n % 240 === 0 ? 180 : ms) }); assert.equal(r.s, r.first); });
test('sharpness returns when the scene gets lighter', () => { const r = live({ gpu: (s, t) => (t < 12 ? 4 + 30 * s * s : 3 + 8 * s * s), seconds: 150 }); assert.ok(r.s > 0.85 * r.first, `scale ${r.s}`); });
test('a very large window starts modestly', () => { const r = live({ gpu: () => 5, pixels: 5120 * 2880, seconds: 1 }); assert.ok(r.first < 0.4 && r.first > 0.3); });
test('fixed settings stay fixed', () => { let s = 1; const g = new Governor(() => 2e6, (v) => { s = v; }); g.set('high'); for (let i = 0; i < 900; i++) g.watch(40); assert.equal(s, 1); g.set('low'); assert.ok(s < 0.63); });
test('it settles: hardly any slow second once the right size is found', () => { for (const need of [(s) => 4 + 30 * s * s, (s) => 2 + 24 * s * s, (s) => 4 + 60 * s * s]) { const r = live({ gpu: need, seconds: 240 }), late = r.log.filter((x) => x[0] > 20), slow = late.filter((x) => x[2] > 25).reduce((a, x) => a + x[2] / 1000, 0); assert.ok(slow < 6, `${slow.toFixed(1)} slow seconds out of 220`); } });
