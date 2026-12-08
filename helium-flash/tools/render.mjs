// Deterministic frame-by-frame render → ffmpeg (H.264). Usage: node tools/render.mjs out.mp4 [width] [fps] [startFrame] [endFrame]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { serve } from './serve.mjs';
const [out, W = '1920', FPS = '24', S = '0', E = ''] = process.argv.slice(2);
const w = +W, fps = +FPS, total = Math.round(120 * fps), s0 = +S, e0 = E ? +E : total;
const srv = await serve('dist');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: Math.round(w / 2.39) } });
p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await p.goto(`http://localhost:${srv.address().port}/index.html?render=1&w=${w}`);
await p.evaluate(() => window.__ready);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const el = p.locator('#stage');
const t0 = Date.now();
for (let f = s0; f < e0; f++) {
  await p.evaluate((t) => window.__renderFrame(t), f / fps);
  const buf = await el.screenshot({ type: 'jpeg', quality: 93 });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  if ((f - s0) % 24 === 0) console.log(`[${out}] frame ${f}/${e0} ${((Date.now() - t0) / 1000 / (f - s0 + 1)).toFixed(2)}s/f`);
}
ff.stdin.end();
await new Promise((r) => ff.on('close', r));
await b.close(); srv.close();
console.log('done', out, ((Date.now() - t0) / 1000).toFixed(0) + 's');
