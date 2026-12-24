/**
 * The real camera path, end to end: fake webcam → getUserMedia → vision worker → hand pilot.
 * Also proves the privacy promise. MediaPipe reports usage metrics to Google once a minute; the
 * test speeds that timer up and runs twice: with the guard nothing may leave, and as a control the
 * same worker without the guard must be caught trying (Playwright cuts the request off).
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve, bundle, ROOT } from '../../tools/serve.mjs';
import { film } from '../handlab/film.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const cam = path.join(ROOT, 'test/.cache/ell.mjpeg');
if (!fs.existsSync(cam)) await film(1, 0, 9, cam);
const page = `
import { Tracker } from './src/vision/tracker';
import { HandPilot } from './src/vision/hands';
const buf = (u: string) => () => fetch(u).then((r) => r.arrayBuffer());
const T = new Tracker({ worker: buf('/worker.js'), loader: buf('/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js'), wasm: buf('/node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm'), hand: buf('/assets/models/hand_landmarker.task'), face: buf('/assets/models/blaze_face.tflite') });
const P = new HandPilot(); const log: any = { n: 0, both: 0, fired: 0, poses: {}, lamp: {}, face: 0, progress: [] };
T.onProgress = (v) => log.progress.push(+v.toFixed(2));
T.onResult = (r) => { log.n++; if (r.hands.length === 2) log.both++; if (r.face) log.face++; P.update(r.hands as any, r.aspect, r.t); if (P.gun.fired) log.fired++; log.poses[P.gun.pose] = (log.poses[P.gun.pose] ?? 0) + 1; log.lamp[P.lamp.pose] = (log.lamp[P.lamp.pose] ?? 0) + 1; };
(window as any).go = async (d: any) => { await T.load(d); await T.openCamera(); };
(window as any).report = () => ({ ...log, stats: T.stats, delegate: T.delegate, blocked: T.blocked.count, hosts: [...T.blocked.hosts], video: [T.video.videoWidth, T.video.videoHeight] });
`;
const app = await bundle(undefined, { entryPoints: undefined, stdin: { contents: page, resolveDir: ROOT, loader: 'ts' } });
const worker = Buffer.from(await bundle(path.join(ROOT, 'src/vision/worker.ts'), { sourcemap: false, banner: { js: 'const _si = self.setInterval; self.setInterval = (f, t, ...a) => _si(f, t === 60000 ? 1500 : t, ...a);' } })).toString();
// the control only loses the refusal: the same function also hands the recogniser over in memory, and that has to go on working
const unguarded = worker.replace(/return Promise\.reject\(new TypeError\(["']blocked[^)]*\)\)/, 'return realFetch(input, init)'); assert.notEqual(worker, unguarded);
const delegate = process.argv[2] ?? 'CPU', seconds = Number(process.argv[3] ?? 12);

async function run(js, secs) {
  const s = await serve({ routes: { '/t.html': '<!doctype html><body><script src="/app.js"></script>', '/app.js': Buffer.from(app), '/worker.js': js } });
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + cam] });
  const ctx = await b.newContext({ permissions: ['camera'] }); const p = await ctx.newPage(); const outside = [];
  await ctx.route((u) => !u.href.startsWith(s.url) && !/^(blob|data):/.test(u.href), (r) => { outside.push(r.request().url()); return r.abort(); });
  p.on('console', (m) => { if (m.type() === 'error' && !/INFO: Created|net::ERR_FAILED/.test(m.text())) console.log('[page]', m.text().slice(0, 200)); }); p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto(s.url + '/t.html');
  const t0 = Date.now(); await p.evaluate((d) => window.go(d), delegate); const ready = Date.now() - t0;
  await p.waitForTimeout(secs * 1000);
  const r = await p.evaluate(() => window.report());
  await b.close(); s.server.close();
  return { ...r, ready, outside };
}
const [r, control] = [await run(worker, seconds), await run(unguarded, 6)];
console.log(`${r.delegate}: ready in ${r.ready} ms, ${r.n} results, both hands ${r.both}, face ${r.face}, shots ${r.fired}, ${r.stats.ms.toFixed(0)} ms per frame`, JSON.stringify(r.poses), JSON.stringify(r.lamp));
console.log(`guard on : ${r.outside.length} requests left, ${r.blocked} refused (${r.hosts.join()})`);
console.log(`guard off: ${control.outside.length} requests tried to leave (${[...new Set(control.outside.map((u) => new URL(u).host))].join()})`);
assert.equal(r.outside.length, 0, 'something tried to leave the computer'); assert.ok(r.blocked > 0, 'the guard was really exercised');
assert.ok(control.outside.length > 0, 'the control shows that this test can see a leak');
// software rendering manages about six frames a second, so hands leap between frames; how well they are
// recognised is measured on 30 fps recordings in test/unit, this only checks that the plumbing works
assert.ok(r.n > 20, 'results arrive'); assert.ok(r.both / r.n > 0.65, 'both hands are seen'); assert.ok((r.poses.gun ?? 0) / r.n > 0.7, 'gun pose is recognised');
console.log('ok');
