// Screenshot key moments of the film for visual review.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
const out = process.argv[2] || 'out/shots';
const times = (process.argv[3] || '4,12,14.5,18,22.5,26,29.5,32,35,37,41,45.5,48.5,51.5,56,60.6,64,68,72,75.5,79,83,85,87,89,91.5,94.5,96.5,98.5,103,106.5,110,114,117').split(',').map(Number);
const w = +(process.argv[4] || 1280);
const { mkdirSync } = await import('node:fs'); mkdirSync(out, { recursive: true });
const srv = await serve('dist');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: Math.round(w / 2.39) } });
const errs = [];
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
await p.goto(`http://localhost:${srv.address().port}/index.html?render=1&w=${w}`);
await p.evaluate(() => window.__ready);
await p.evaluate(() => document.getElementById('cover').classList.add('gone'));
for (const t of times) {
  const t0 = Date.now();
  await p.evaluate((t) => window.__renderFrame(t), t);
  await p.locator('#stage').screenshot({ path: `${out}/t${String(t).padStart(6, '0')}.png` });
  console.log(t, (Date.now() - t0) + 'ms');
}
console.log('ERRORS:', [...new Set(errs)].slice(0, 20).join('\n'));
await b.close(); srv.close();
