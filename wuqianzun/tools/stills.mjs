// Render the style frames: node tools/stills.mjs outDir width [styles]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { build } from 'esbuild';
import fs from 'node:fs';
import { serve } from './serve.mjs';
const [out = 'out/stills', w = '960', list = '1,2,3,4'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync('dist', { recursive: true });
await build({ entryPoints: ['src/stills.js'], bundle: true, format: 'iife', outfile: 'dist/stills.js', logLevel: 'error' });
fs.copyFileSync('stills.html', 'dist/stills.html');
const srv = await serve('dist');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'] });
const p = await b.newPage({ viewport: { width: +w, height: Math.round(+w / 2.39) } });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.type(), m.text().slice(0, 2000)); });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(`http://localhost:${srv.address().port}/stills.html?w=${w}&cam=${process.env.CAM || 0}&gs=${process.env.GS || 1}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
console.log('march ms', await p.evaluate(() => window.__march()));
if (process.env.BENCH) console.log('march again ms', await p.evaluate(() => window.__march()));
for (const s of list.split(',').map(Number)) {
  const ms = await p.evaluate((s) => window.__style(s), s);
  await p.locator('#wrap').screenshot({ path: `${out}/style${s}.png` });
  console.log('style', s, ms, 'ms');
}
await b.close(); srv.close();
