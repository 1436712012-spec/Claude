/** Every bar of the evening must add up, stay inside the reach of its instrument and keep to the five notes. */
import test from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { bundle, ROOT } from '../../tools/serve.mjs';
const js = await bundle(path.join(ROOT, 'src/audio/score.ts'), { format: 'esm', sourcemap: false }), S = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const js2 = await bundle(path.join(ROOT, 'src/audio/band.ts'), { format: 'esm', sourcemap: false }), B = await import('data:text/javascript;base64,' + Buffer.from(js2).toString('base64'));
const REACH = { zheng: [38, 90], xiao: [59, 86], flute: [60, 92], erhu: [55, 86], strings: [24, 93], tremolo: [44, 80], spic: [36, 72], pizz: [28, 64], horn: [36, 74], glass: [70, 88], bowed: [58, 80], chime: [60, 96], bell: [56, 76], handbell: [78, 98], muyu: [46, 58] };
/** plays a piece on paper */
function perform(piece, heat, seconds, dark = false) {
  let now = 0; const heard = [], desk = { clock: () => now, hush() {}, play(bus, inst, midi, at, say) { heard.push({ inst, midi, at, say }); return null; } }, band = new B.Band(desk); band.heat = heat; band.dark = dark; band.play(piece, { on: 'now' }); while (now < seconds) { band.pump(); now += 0.05; } return heard;
}
for (const [id, piece] of Object.entries(S.EVERYTHING)) {
  test(`${id} · ${piece.name}: every bar adds up`, () => { const p = B.prepare(piece); assert.ok(p.order.length >= 2); assert.ok((piece.back ?? 0) < p.order.length); });
  test(`${id} · ${piece.name}: five notes, playable, in order`, () => {
    const len = [...B.prepare(piece).order].reduce((a, k) => a + B.prepare(piece).sections.get(k).bars.length, 0) * piece.beats * 60 / piece.bpm;
    for (const heat of [0, 1, 3]) {
      const h = perform(piece, heat, Math.min(len + 4, 150)); assert.ok(h.length > 20, 'somebody plays');
      for (const { inst, midi, say, at } of h) {
        assert.ok(Number.isFinite(at) && say.vel > 0 && say.vel <= 1.15, `${inst} vel ${say.vel}`); if (midi === null) continue; const pc = ((Math.round(midi) - 59) % 12 + 12) % 12; assert.ok([0, 2, 4, 7, 9].includes(pc) || (pc === 5 && midi < 58), `${inst} plays ${midi}, a note outside the scale`);
        const r = REACH[inst]; assert.ok(r, 'unknown reach of ' + inst); assert.ok(midi >= r[0] && midi <= r[1], `${inst} cannot reach ${midi}`);
      }
    }
  });
}
test('more heat means more players', () => { for (const id of ['pines', 'water', 'fair', 'palace', 'daybreak']) { const n = [0, 1, 2, 3].map((h) => new Set(perform(S.EVERYTHING[id], h, 60).map((c) => c.inst)).size); assert.ok(n[0] < n[1] && n[1] < n[3] && n[2] <= n[3], `${id}: ${n}`); } });
test('the eaten moon leaves only a few', () => { const all = new Set(perform(S.PALACE, 2, 40).map((c) => c.inst)), few = new Set(perform(S.PALACE, 2, 40, true).map((c) => c.inst)); assert.ok(few.size < all.size - 3 && few.size >= 3, [...few].join()); });
