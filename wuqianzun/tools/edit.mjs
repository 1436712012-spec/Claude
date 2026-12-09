// Keeps src/film/edit.gen.js in step with SCRIPT.md, so the film, the animatic and the score all cut on the same edit.
// Every tool calls syncEdit() before it loads the film code; run `node tools/edit.mjs` to see the edit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseScript } from '../src/film/script.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GEN = path.join(ROOT, 'src/film/edit.gen.js');

export function syncEdit() {
  const E = parseScript(fs.readFileSync(path.join(ROOT, 'SCRIPT.md'), 'utf8'));
  const src = '// Generated from SCRIPT.md by tools/edit.mjs. Do not edit by hand: change the script and run any tool.\n'
    + `export const EDIT = ${JSON.stringify(E, null, 1)};\n`;
  if (!fs.existsSync(GEN) || fs.readFileSync(GEN, 'utf8') !== src) fs.writeFileSync(GEN, src);
  return E;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const E = syncEdit();
  for (const s of E.shots) console.log(`${s.id}  ${s.a.toFixed(1).padStart(5)}–${s.b.toFixed(1).padEnd(5)}  ${s.ink}`);
  console.log(`${E.shots.length} shots, ${E.text.length} lines of text, ${E.duration} s`);
}
