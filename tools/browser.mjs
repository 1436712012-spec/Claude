// 启动渲染用的无头浏览器（CPU：Mesa llvmpipe）
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function launch(W, H, threads = process.env.TH || '4', page = process.env.PAGE || 'film') {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=gl-egl', '--no-sandbox', '--ignore-gpu-blocklist'], ignoreDefaultArgs: ['--use-angle=swiftshader-webgl', '--use-angle=swiftshader', '--disable-gpu', '--enable-unsafe-swiftshader'], env: { ...process.env, EGL_PLATFORM: 'surfaceless', LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe', LP_NUM_THREADS: threads } });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.setDefaultTimeout(0);
  p.on('console', m => /GPU stall|GL_INVALID/.test(m.text()) || console.log('[page]', m.text())); p.on('pageerror', e => console.log('[err]', e.message.slice(0, 1500)));
  await p.goto('file://' + path.join(root, `dist/${page}.html`)); await p.evaluate(([w, h]) => init(w, h), [W, H]); return { b, p };
}
