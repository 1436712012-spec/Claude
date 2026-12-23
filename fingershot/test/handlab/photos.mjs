/** Real photographs through the same feature code. node test/handlab/photos.mjs <dir-with-jpgs> */
import { load } from '../unit/_load.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { serve, bundle, ROOT } from '../../tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'); const { features } = await load('src/vision/handmath.ts');
const dir = process.argv[2]; const names = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
const js = await bundle(path.join(ROOT, 'test/handlab/lab.ts'));
const routes = { '/lab.html': '<!doctype html><body><script src="/lab.js"></script>', '/lab.js': Buffer.from(js) }; for (const n of names) routes['/p/' + n] = fs.readFileSync(path.join(dir, n));
const s = await serve({ routes }); const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage();
await p.goto(s.url + '/lab.html'); await p.waitForFunction('window.labReady');
const r = await p.evaluate((n) => window.lab.photos(n), names.map((n) => '/p/' + n));
for (const [n, v] of Object.entries(r)) for (const h of v.hands) { const x = features(h, v.w / v.h); console.log(path.basename(n).padEnd(20), h.side.padEnd(6), h.score.toFixed(2), 'ext', x.ext.map((e) => e.toFixed(2)).join(' '), 'thumb', x.thumb.toFixed(2), 'facing', x.facing.toFixed(2), 'px', x.palm[0].toFixed(2)); }
await b.close(); s.server.close();
