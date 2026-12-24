/**
 * node test/e2e/built.mjs file|web     (after npm run build)
 * The finished product, not the workshop: a filmed player in front of a fake webcam goes from the unlit crane to the
 * first shots. "file" opens the single HTML from disk like a double click does; "web" serves dist/web from an address.
 */
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { serve, ROOT } from '../../tools/serve.mjs'; import { film } from '../handlab/film.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), kind = process.argv[2] ?? 'file', T0 = Date.now(), say = (...a) => console.log(kind.padEnd(5), ((Date.now() - T0) / 1000).toFixed(1).padStart(5) + 's', ...a);
const cam = path.join(ROOT, 'test/.cache/ell.mjpeg'); if (!fs.existsSync(cam)) await film(1, 0, 9, cam);
const s = kind === 'web' ? await serve({ root: path.join(ROOT, 'dist/web') }) : null, home = s ? s.url + '/' : pathToFileURL(path.join(ROOT, 'dist/弹指破夜.html')).href;
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + cam] });
const ctx = await b.newContext({ viewport: { width: 640, height: 360 }, ...(s ? { permissions: ['camera'] } : {}) }), p = await ctx.newPage(), problems = [], outside = [], own = [];
// every request of every thread is written down; nothing but the page's own files may be among them
ctx.on('request', (r) => { const u = r.url(); if (/^(blob|data):/.test(u)) return; (u.startsWith(s ? s.url : 'file://') ? own : outside).push(u); });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|INFO: Created|AudioContext was not/.test(m.text())) { problems.push(m.text()); say('[page]', m.text().slice(0, 600)); } }); p.on('pageerror', (e) => { problems.push(e.message); say('[pageerror]', e.stack?.slice(0, 600)); });
const until = async (what, code, seconds) => { await p.waitForFunction(code, null, { timeout: seconds * 1000, polling: 100 }); say(what); };
try {
  await p.goto(home + '?probe'); // waiting through Playwright counts as a click for the browser, so the unlit crane may be skipped here; sound.mjs looks after that one
  await until('the page is up', "document.querySelector('#load.ask') || document.querySelector('[data-shoot=camera]')?.checkVisibility()", 40); if (await p.$('#load.ask')) await p.click('#load');
  await until('title', "document.querySelector('[data-shoot=camera]')?.checkVisibility()", 20);
  // the picture was drawn and is not what this test is about: without a graphics card it would starve the vision thread
  await p.evaluate(() => { const n = window.__night, f = n.frame.bind(n); n.frame = (dt) => f(dt, false); }); await p.click('[data-shoot=camera]');
  await until('vision ready', "window.__night.pad.kind === 'hands'", 60); await until('both hands accepted, five lanterns to shoot', "document.querySelector('#tutor').classList.contains('on')", 40);
  const { first, side } = await p.evaluate(() => ({ first: window.__night.tracker.stats.fps, side: window.__night.hands.pilot.gunSide })); say(`${first.toFixed(1)} results/s, the gun is the ${side} hand`);
  await p.waitForTimeout(3000); say(`${(await p.evaluate(() => window.__night.tracker.stats.fps)).toFixed(1)} results/s now`); await until('a lantern was shot by hand', 'window.__night.hands.pilot.calibration.samples.length > 0', 45);
  const blocked = await p.evaluate(() => window.__night.tracker.blocked); say('requests the guard refused:', JSON.stringify(blocked));
  say(`${own.length} own files:`, own.map((u) => decodeURIComponent(u.split('/').pop())).join(' '));
  assert.deepEqual(outside, [], 'something tried to leave the computer'); assert.deepEqual(problems, []); say('ok');
} catch (e) { fs.mkdirSync(path.join(ROOT, 'test/out'), { recursive: true }); await p.screenshot({ path: path.join(ROOT, `test/out/built-${kind}.png`) }).catch(() => {}); say('FAILED', e.message.slice(0, 400), '\n outside:', outside.join(' ')); process.exitCode = 1; }
await b.close(); s?.server.close();
