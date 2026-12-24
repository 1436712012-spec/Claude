/** The two faces are cut down to what the game writes. A sentence added later must not fall back to another face for one character. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { brotliDecompressSync } from 'node:zlib'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** the characters a WOFF2 file can draw: its tables are one brotli stream, and the first known tag is the character map */
function drawn(file) {
  const b = fs.readFileSync(file); assert.equal(b.toString('latin1', 0, 4), 'wOF2'); let p = 48, at = 0, cmap = null;
  const number = () => { let v = 0; for (let i = 0; i < 5; i++) { const x = b[p++]; v = v * 128 + (x & 127); if (x < 128) break; } return v; };
  for (let n = b.readUInt16BE(12); n > 0; n--) { const f = b[p++], tag = f & 63, shape = f >> 6; if (tag === 63) p += 4; let size = number(); if (tag === 10 || tag === 11 ? shape === 0 : shape !== 0) size = number(); if (tag === 0) cmap = [at, size]; at += size; }
  const t = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(cmap[0], cmap[0] + cmap[1]), have = new Set();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const s = t.subarray(t.readUInt32BE(8 + i * 8)), kind = s.readUInt16BE(0);
    if (kind === 12) for (let g = 0; g < s.readUInt32BE(12); g++) for (let c = s.readUInt32BE(16 + g * 12); c <= s.readUInt32BE(20 + g * 12); c++) have.add(c);
    if (kind === 4) { const n = s.readUInt16BE(6) / 2; for (let g = 0; g < n; g++) { const to = s.readUInt16BE(14 + g * 2), from = s.readUInt16BE(16 + n * 2 + g * 2), delta = s.readUInt16BE(16 + n * 4 + g * 2), ro = 16 + n * 6 + g * 2, off = s.readUInt16BE(ro); for (let c = from; c <= to && c < 0xffff; c++) { const id = off ? s.readUInt16BE(ro + off + (c - from) * 2) : c; if (id && ((id + delta) & 0xffff)) have.add(c); } } }
  }
  return have;
}

test('every Chinese character on the screen is in both trimmed faces', () => {
  const used = new Map(), walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.(ts|css)$/.test(e.name)) for (const line of fs.readFileSync(f, 'utf8').split('\n')) for (const c of line.replace(/(^|\s)\/\/.*$|\/\*.*?\*\//g, '')) if (c >= '\u4e00' && c <= '\u9fff') used.set(c, path.relative(ROOT, f)); } }; walk(path.join(ROOT, 'src')); assert.ok(used.size > 400, `${used.size} characters`);
  for (const face of ['wenkai', 'mashan']) { const have = drawn(path.join(ROOT, 'assets/fonts', face + '.woff2')); assert.ok(have.has('夜'.codePointAt(0)) && have.has('A'.codePointAt(0)), 'the map was read'); assert.deepEqual([...used].filter(([c]) => !have.has(c.codePointAt(0))).map(([c, f]) => `${c} ${f}`), [], `${face} lacks characters: run python3 -I tools/fonts.py`); }
});
