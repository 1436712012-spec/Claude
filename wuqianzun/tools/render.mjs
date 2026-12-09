// Film renderer: node tools/render.mjs --from 864 --to 1320 [--w 1920] [--gs 0.5] [--out out/cut] [--workers 1] [--chunk 240] [--stills f1,f2,..]
// Renders [from, to) in chunks; each chunk is piped as raw RGBA into ffmpeg. Finished chunks are skipped (resumable).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { serve } from './serve.mjs';
import { syncEdit } from './edit.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ') || true]; }));
const W = +(A.w || 1920), H = 2 * Math.round(W / 2.39 / 2), GS = +(A.gs || 0.5);   // even height for 4:2:0
const OUT = A.out || 'out/cut', CHUNK = +(A.chunk || 240), WORKERS = +(A.workers || 1);
fs.mkdirSync(path.join(OUT, 'chunks'), { recursive: true });

syncEdit();                                                             // the film cuts on SCRIPT.md as it stands
let credit = '';
try { credit = JSON.parse(fs.readFileSync('credits.local.json', 'utf8')).credit || ''; } catch { /* no credit file: the seal reads only 重建 */ }
await build({ entryPoints: ['src/film/main.js'], bundle: true, format: 'iife', outfile: 'dist/film.js', logLevel: 'error', define: { __CREDIT__: JSON.stringify(credit) } });
fs.copyFileSync('film.html', 'dist/film.html');
const srv = await serve('dist');
const url = `http://localhost:${srv.address().port}/film.html?w=${W}&h=${H}&gs=${GS}`;
const log = (s) => { const line = `[${new Date().toISOString().slice(11, 19)}] ${s}`; console.log(line); fs.appendFileSync(path.join(OUT, 'progress.log'), line + '\n'); };

async function openPage() {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] });
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('console', (m) => { if (m.type() === 'error') log('CONSOLE ' + m.text().slice(0, 500)); });
  p.on('pageerror', (e) => log('PAGEERROR ' + e.message));
  await p.goto(url); await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  return { b, p };
}
async function grab(p) { return Buffer.from(await p.evaluate(() => window.__readFrame()), 'base64'); }

// single frames to PNG (for checks and contact sheets); env OVER='{"cam":{...}}' looks at the frame from elsewhere
if (A.stills) {
  const { b, p } = await openPage();
  const over = process.env.OVER ? JSON.parse(process.env.OVER) : undefined;
  for (const f of String(A.stills).split(',').map(Number)) {
    const t0 = Date.now(); await p.evaluate(([f, o]) => window.__renderFrame(f, o), [f, over]); const buf = await grab(p);
    await new Promise((res) => { const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-vf', 'vflip', '-frames:v', '1', path.join(OUT, `f${String(f).padStart(5, '0')}.png`)]); ff.on('close', res); ff.stdin.end(buf); });
    log(`still ${f} ${Date.now() - t0} ms`);
  }
  await b.close(); srv.close(); process.exit(0);
}

const from = +A.from, to = +A.to;
const chunks = []; for (let a = from; a < to; a += CHUNK) chunks.push([a, Math.min(to, a + CHUNK)]);
const file = ([a, b]) => path.join(OUT, 'chunks', `c${String(a).padStart(5, '0')}_${String(b).padStart(5, '0')}.mp4`);
const todo = chunks.filter((c) => !fs.existsSync(file(c)));
log(`render ${from}-${to} (${to - from} frames) ${W}x${H} gs=${GS}: ${todo.length}/${chunks.length} chunks to do, ${WORKERS} worker(s)`);

async function worker(id) {
  const { b, p } = await openPage();
  while (todo.length) {
    const c = todo.shift(); const [a, z] = c; const tmp = file(c) + '.tmp.mp4';
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '24', '-i', '-',
      '-vf', 'vflip', '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-pix_fmt', 'yuv420p', '-r', '24', tmp]);
    ff.stderr.on('data', (d) => log('ffmpeg: ' + String(d).trim()));
    ff.stdin.on('error', (e) => log('ffmpeg stdin: ' + e.message));
    const done = new Promise((res, rej) => ff.on('close', (code) => code ? rej(new Error('ffmpeg ' + code)) : res()));
    const t0 = Date.now(); let last = null, rendered = 0;
    for (let f = a; f < z; f++) {
      const r = await p.evaluate((f) => window.__renderFrame(f), f);
      if (!r.reused || !last) { last = await grab(p); rendered++; }
      if (!ff.stdin.write(last)) await new Promise((res) => ff.stdin.once('drain', res));
    }
    ff.stdin.end(); await done; fs.renameSync(tmp, file(c));
    const s = (Date.now() - t0) / 1000;
    log(`w${id} chunk ${a}-${z}: ${rendered} drawn / ${z - a} frames in ${s.toFixed(0)} s (${(s / Math.max(1, rendered)).toFixed(2)} s per drawing); ${todo.length} chunks left`);
  }
  await b.close();
}
await Promise.all(Array.from({ length: WORKERS }, (_, i) => worker(i)));
// join
const list = path.join(OUT, 'list.txt');
fs.writeFileSync(list, chunks.map((c) => `file '${path.resolve(file(c))}'`).join('\n'));
await new Promise((res) => { const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', path.join(OUT, 'video.mp4')]); ff.on('close', res); });
log(`joined -> ${path.join(OUT, 'video.mp4')}`);
srv.close();
