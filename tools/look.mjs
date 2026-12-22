// 定妆照：node tools/look.mjs <backend> <W> <n> name@t ...
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = process.env.OUT || '/tmp/claude-0/s/190199148972/scratchpad/look'; fs.mkdirSync(out, { recursive: true });
const [be, W, n, ...names] = process.argv.slice(2), H = Math.round(W * 804 / 1920 / 2) * 2;
const EGL = { EGL_PLATFORM: 'surfaceless', LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe', LP_NUM_THREADS: process.env.TH || '4' };
const [args, extra] = { swift: [['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], {}], egl: [['--use-gl=angle', '--use-angle=gl-egl'], EGL], egl512: [['--use-gl=angle', '--use-angle=gl-egl'], { ...EGL, LP_NATIVE_VECTOR_WIDTH: '512' }] }[be];
const b = await chromium.launch({ args: [...args, '--no-sandbox', '--ignore-gpu-blocklist'], ignoreDefaultArgs: be === 'swift' ? [] : ['--use-angle=swiftshader-webgl', '--use-angle=swiftshader', '--disable-gpu', '--enable-unsafe-swiftshader'], env: { ...process.env, ...extra } }), p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('console', m => m.text().includes('GPU stall') || console.log('[page]', m.text())); p.on('pageerror', e => console.log('[err]', e.message.slice(0, 1500)));
await p.goto('file://' + path.join(root, 'dist/film.html')); let t0 = Date.now(); console.log(await p.evaluate(([w, h]) => init(w, h), [+W, H]), 'init', Date.now() - t0, 'ms');
for (const s of names) { const [nm, t] = s.split('@'); const r = await p.evaluate(([a, t, n]) => look(a, t, n), [nm, +t || 0, +n]); fs.writeFileSync(path.join(out, `${nm}_${t || 0}.jpg`), Buffer.from(r.url.split(',')[1], 'base64')); console.log(nm, t, Math.round(r.ms) + 'ms', r.prof || ''); }
await b.close();
