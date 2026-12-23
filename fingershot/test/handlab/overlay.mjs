/** node test/handlab/overlay.mjs <styleIndex> <name> t1 t2 ... → contact sheet with landmarks */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { serve, bundle, ROOT } from '../../tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [idx, name, ...ts] = process.argv.slice(2);
const js = await bundle(path.join(ROOT, 'test/handlab/lab.ts'));
const s = await serve({ routes: { '/lab.html': '<!doctype html><body><script src="/lab.js"></script>', '/lab.js': Buffer.from(js) } });
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage();
await p.goto(s.url + '/lab.html'); await p.waitForFunction('window.labReady');
const d = JSON.parse(fs.readFileSync(path.join(ROOT, `test/fixtures/hands-${name}.json`)));
const u = await p.evaluate(([i, t, f, fps]) => window.lab.overlay(i, t, f, fps), [Number(idx), ts.map(Number), d.frames, d.fps]);
fs.writeFileSync(path.join(ROOT, `test/.cache/overlay-${name}.jpg`), Buffer.from(u.split(',')[1], 'base64')); await b.close(); s.server.close();
