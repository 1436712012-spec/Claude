/**
 * Render a virtual player to a video file that Chromium can use as a fake webcam.
 *   node test/handlab/film.mjs <style> <from> <to> <out.mjpeg>
 * Frames are grabbed one by one, so the film is exact no matter how slow this machine is.
 * An .mjpeg file is nothing but JPEGs back to back; Chromium plays it in a loop at 30 fps.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve, bundle, ROOT } from '../../tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

export async function film(style, from, to, out, fps = 30, script = null) {
  const js = await bundle(path.join(ROOT, 'test/handlab/lab.ts'));
  const s = await serve({ routes: { '/lab.html': '<!doctype html><body style="margin:0;background:#000"><script src="/lab.js"></script>', '/lab.js': Buffer.from(js) } });
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 660, height: 500 } });
  p.on('pageerror', (e) => console.log('[lab]', e.message));
  await p.goto(s.url + '/lab.html'); await p.waitForFunction('window.labReady');
  await p.evaluate(([i, sc]) => window.lab.stage(i, sc), [style, script]);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const fd = fs.openSync(out, 'w');
  const n0 = Math.round(from * fps), n1 = Math.round(to * fps), BATCH = 30;
  for (let i = n0; i < n1; i += BATCH) {
    const shots = await p.evaluate(([a, z, f]) => window.lab.frames(a, z, f), [i, Math.min(n1, i + BATCH), fps]);
    for (const u of shots) fs.writeSync(fd, Buffer.from(u.split(',')[1], 'base64'));
  }
  fs.closeSync(fd);
  await b.close(); s.server.close();
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [style, from, to, out] = process.argv.slice(2);
  await film(Number(style), Number(from), Number(to), path.resolve(out));
  console.log('wrote', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
}
