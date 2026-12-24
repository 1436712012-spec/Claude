/** The web version publishes the two hand networks one by one; what is put together from them must be the original again. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { bundle, ROOT } from '../../tools/serve.mjs'; import { plain, unzip } from '../../tools/pack.mjs';
const code = Buffer.from(await bundle(path.join(ROOT, 'src/vision/container.ts'), { format: 'esm', sourcemap: false })).toString(), { container, crc32 } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const F = await plain(), papers = (n) => JSON.parse(F[n]), part = (n) => { const m = papers(n); return { name: m.file, data: new Uint8Array(Buffer.from(m.data, 'base64')), crc: m.crc32 }; };

test('the container holds exactly the two published networks', () => {
  const made = unzip(Buffer.from(container([part('hand-detector.json'), part('hand-landmarks.json')]))), original = unzip(fs.readFileSync(path.join(ROOT, 'assets/models/hand_landmarker.task')));
  assert.deepEqual(Object.keys(made), Object.keys(original)); for (const k of Object.keys(original)) assert.ok(made[k].equals(original[k]), k);
});
test('the weights begin on 16-byte boundaries', () => { const b = Buffer.from(container([part('hand-detector.json'), part('hand-landmarks.json')])); let at = -1, n = 0; while ((at = b.indexOf('TFL3', at + 1, 'latin1')) >= 0) if (b.readUInt32LE(at - 4) === 0x1c) { assert.equal((at - 4) % 16, 0); n++; } assert.equal(n, 2); });
test('a damaged download is noticed', () => { const p = part('face-detector.json'); p.data[1000] ^= 1; assert.throws(() => container([p]), /damaged/); });
test('the checksum is the usual one', () => { const x = Buffer.from('一更 · 松山'); assert.equal(crc32(x), zlib.crc32(x)); });
test('every published file is in a format claude.ai serves, and none is an archive', () => {
  for (const [n, b] of Object.entries(F)) { assert.match(n, /\.(js|json|txt|wasm|woff2|mp3)$/, n); assert.ok(b.length < 32 * 2 ** 20, n); assert.ok(!/^(504b|1f8b|25504446)/.test(b.subarray(0, 4).toString('hex')), n); }
  assert.ok(Object.values(F).reduce((a, b) => a + b.length, 0) < 60 * 2 ** 20); assert.equal(F['vision.wasm'].subarray(0, 4).toString('latin1'), '\0asm'); assert.ok(F['music.mp3'][0] === 0xff);
  for (const n of ['hand-detector.json', 'hand-landmarks.json', 'face-detector.json']) { const m = papers(n); assert.match(m.from, /^https:\/\/storage\.googleapis\.com\/mediapipe-models\//); assert.match(m.licence, /Apache/); assert.match(m.sha256, /^[0-9a-f]{64}$/); assert.equal(m.bytes, Buffer.from(m.data, 'base64').length); }
});
