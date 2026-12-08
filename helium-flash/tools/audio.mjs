// Render the full soundtrack offline inside the page and save it as WAV.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
const out = process.argv[2] || 'out/score.wav';
const srv = await serve('dist');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 480, height: 200 } });
p.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await p.goto(`http://localhost:${srv.address().port}/index.html?render=1&w=480`);
await p.evaluate(() => window.__ready);
const t0 = Date.now();
const n = await p.evaluate(() => window.__renderAudio());
const parts = [];
for (let i = 0; i < n; i += 4 << 20) parts.push(Buffer.from(await p.evaluate(([i, k]) => window.__wavChunk(i, k), [i, 4 << 20]), 'base64'));
writeFileSync(out, Buffer.concat(parts));
console.log('wav', out, n, 'bytes', ((Date.now() - t0) / 1000).toFixed(1) + 's');
await b.close(); srv.close();
