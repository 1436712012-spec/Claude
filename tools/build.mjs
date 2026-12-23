// 把源码、字体、海岸线打成一个自包含页面，供离线渲染使用。node tools/build.mjs [war|wcover|covers|vertical]：war 打包新片《永不过时》到 dist/war.html，wcover 打包它的封面；另出 dist/cover.html（封面）或 dist/vertical.html（竖屏短版），不影响正在渲染的 film.html
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const X = process.argv[2], page = `dist/${process.argv[3] || { covers: 'cover', vertical: 'vertical', war: 'war', wcover: 'wcover' }[X] || 'film'}.html`, js = (/^w/.test(X || '') ? ['core', 'meshes', 'shaders', 'gfx', 'film', 'war/wshaders', 'war/wmesh', 'war/wgfx', 'war/wstage', 'war/wshots', 'main', ...(X === 'wcover' ? ['war/wcover'] : [])] : ['core', 'meshes', 'shaders', 'art', 'gfx', 'film', 'shots', 'main', ...(X ? [X] : [])]).map(f => rd(`src/${f}.js`)).join('\n');
const font = (n, f, w = 400) => `@font-face{font-family:${n};font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'assets', f)).toString('base64')}) format('woff2')}`;
const css = [font('Stencil', 'stencil.woff2'), font('Hud', 'hud.woff2', 600), font('Song', 'song.woff2', 900), font('SongL', 'song-l.woff2', 600)].join('\n');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, page), `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${/^w/.test(X || '') ? '永不过时' : '万灯长明'}</title><style>${css}\nhtml,body{margin:0;background:#000}canvas{display:block}</style></head><body><canvas id="c"></canvas><script>const ASSETS={land:${rd('assets/land.json')}};\n${js}\n</script></body></html>`);
console.log('built', (fs.statSync(path.join(root, page)).size / 1024).toFixed(0) + 'KB');
