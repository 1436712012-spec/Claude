// Runs every test file in parallel worker processes and prints one summary.
//   node tests/all.mjs            all of them
//   node tests/all.mjs touch evo  only these
// The bundle is rebuilt first, because dist.mjs checks the file that gets published.
import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.resolve(here, '..');
const SLOW_FIRST = ['etank', 'tanks', 'evo', 'interaction', 'modes', 'touch'];
const found = fs.readdirSync(here).filter((f) => f.endsWith('.mjs') && f !== 'all.mjs').map((f) => f.slice(0, -4));
const want = process.argv.slice(2), names = want.length ? want : [...SLOW_FIRST.filter((n) => found.includes(n)), ...found.filter((n) => !SLOW_FIRST.includes(n))];
for (const n of names) if (!found.includes(n)) { console.error(`no such test: ${n}`); process.exit(2); }
if (names.includes('dist')) { const b = spawnSync('node', ['tools/build.mjs'], { cwd: root, encoding: 'utf8' }); if (b.status) { console.error(b.stdout + b.stderr); process.exit(1); } }
const queue = names.slice(), out = new Map(), t0 = Date.now();
const run = (n) => new Promise((done) => {
  const t = Date.now(), p = spawn('node', [path.join('tests', n + '.mjs')], { cwd: root }); let log = '';
  p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  const kill = setTimeout(() => { log += '\nTIMEOUT after 150 s'; p.kill('SIGKILL'); }, 150e3);
  p.on('close', (code) => { clearTimeout(kill); out.set(n, { code, log }); console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${n.padEnd(14)}${String((log.match(/^PASS/gm) || []).length).padStart(3)} checks  ${((Date.now() - t) / 1000).toFixed(0).padStart(3)} s`); done(); });
});
await Promise.all(Array.from({ length: Math.min(3, Math.max(1, os.cpus().length - 1)) }, async () => { while (queue.length) await run(queue.shift()); }));
const bad = names.filter((n) => out.get(n).code !== 0);
for (const n of bad) console.log(`\n---- ${n} ----\n` + out.get(n).log.trim().split('\n').filter((l) => !/^PASS/.test(l)).slice(-25).join('\n'));
console.log(`\n${names.length - bad.length}/${names.length} test files passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad.length ? 1 : 0);
