/** Opens the real page in a headless browser with the clock in our hands. Shared by the tests that play the game. */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { serve, ROOT } from '../../tools/serve.mjs'; import { HEAD, app, plain, sizes } from '../../tools/pack.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function open({ w = 960, h = 540, query = 'manual', args = [], context = {}, init = '' } = {}) {
  const F = await plain(), routes = { '/': HEAD({ body: '<script src="/app.js"></script>' }), '/app.js': Buffer.from(await app(sizes(F))) }; for (const [n, b] of Object.entries(F)) routes[`/assets/${n}`] = b;
  const s = await serve({ routes }), b = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader', ...args] }), ctx = await b.newContext({ viewport: { width: w, height: h }, ...context }); if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(), problems = [], outside = []; await ctx.route((u) => !u.href.startsWith(s.url) && !/^(blob|data):/.test(u.href), (r) => { outside.push(r.request().url()); return r.abort(); });
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|INFO: Created|AudioContext was not/.test(m.text())) { problems.push(m.text().slice(0, 900)); console.log('[page]', m.text().slice(0, 900)); } }); p.on('pageerror', (e) => { problems.push(e.message); console.log('[pageerror]', e.stack?.slice(0, 900)); });
  await p.goto(`${s.url}/?${query}`); if (/manual/.test(query)) await p.waitForFunction('window.__night', null, { timeout: 90000 });
  /** advance the game; `each` is code run before every frame (n = night) */
  const step = (seconds, each = '', dt = 1 / 30) => p.evaluate(async ([T, code, dt]) => { const n = window.__night, f = new Function('n', 'w', 't', code); let t = 0; while (t < T) { if (f(n, n.w, t) === 'stop') break; n.frame(dt, false); t += dt; await null; await null; await null; if (Math.round(t / dt) % 30 === 0) { n.view.box.sheets.flush(); await new Promise((ok) => setTimeout(ok)); } } return t; }, [seconds, each, dt]);
  const shot = async (name) => { await p.evaluate(() => { window.__night.frame(1 / 60, true); }); await p.waitForTimeout(950); fs.mkdirSync(path.join(ROOT, 'test/out'), { recursive: true }); await p.screenshot({ path: path.join(ROOT, `test/out/${name}.png`) }); };
  return { p, ctx, step, shot, problems, outside, url: s.url, close: async () => { await b.close(); s.server.close(); } };
}
