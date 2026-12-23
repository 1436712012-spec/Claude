/** node test/gallery/shoot.mjs <out.png> '<json options>' [scene|table|…]   several jobs may be given in a row */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { serve, bundle, ROOT } from '../../tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const jobs = []; for (let i = 2; i < process.argv.length; i += 3) jobs.push({ out: process.argv[i], o: JSON.parse(process.argv[i + 1] ?? '{}'), kind: process.argv[i + 2] ?? 'scene' });
const js = await bundle(path.join(ROOT, 'test/gallery/gallery.ts'));
const s = await serve({ routes: { '/g.html': '<!doctype html><body style="margin:0;background:#000"><canvas></canvas><script src="/g.js"></script>', '/g.js': Buffer.from(js) } });
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
await Promise.all(jobs.map(async (j) => {
  const p = await b.newPage(); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels/.test(m.text())) console.log('[page]', m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto(s.url + '/g.html'); await p.waitForFunction('window.ready');
  const r = await p.evaluate(([k, o]) => window.gallery[k](o), [j.kind, j.o]);
  fs.mkdirSync(path.dirname(path.resolve(j.out)), { recursive: true }); fs.writeFileSync(j.out, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; console.log(j.out, JSON.stringify(r));
}));
await b.close(); s.server.close();
