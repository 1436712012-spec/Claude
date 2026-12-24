/**
 * npm run build → dist/web/        a folder for any web server (index.html, app.js, assets/*), every file in its own format
 *                 dist/弹指破夜.html  everything in one file, opens with a double click, needs no network at all
 */
import fs from 'node:fs'; import path from 'node:path'; import { ROOT } from './serve.mjs'; import { HEAD, app, packs, plain, sizes } from './pack.mjs';
const out = path.join(ROOT, 'dist'), web = path.join(out, 'web'), mb = (n) => `${(n / 1e6).toFixed(2)} MB`; fs.rmSync(web, { recursive: true, force: true }); fs.mkdirSync(path.join(web, 'assets'), { recursive: true });
const [P, F] = await Promise.all([packs({ level: 9, minify: true }), plain({ minify: true })]), js = Buffer.from(await app(sizes(F), { minify: true, sourcemap: false, legalComments: 'none' })).toString('utf8');
if (/sourceMappingURL|127\.0\.0\.1/.test(js)) throw new Error('something of the workshop is left in the build');
fs.writeFileSync(path.join(web, 'index.html'), HEAD({ body: '<script src="app.js"></script>' })); fs.writeFileSync(path.join(web, 'app.js'), js); for (const [n, b] of Object.entries(F)) fs.writeFileSync(path.join(web, 'assets', n), b);
// a script element ends at the first "</script", whoever wrote it
const inline = js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'), one = HEAD({ body: Object.entries(P).map(([n, b]) => `<script type="text/plain" id="pack:${n}">${b.toString('base64')}</script>`).join('\n') + `\n<script>${inline}</script>` });
fs.writeFileSync(path.join(out, '弹指破夜.html'), one);
const list = (o) => Object.entries(o).map(([n, b]) => `  ${n.padEnd(20)}${mb(b.length)}`).join('\n'), sum = (o) => Object.values(o).reduce((a, b) => a + b.length, 0), code = Buffer.from(js);
console.log(`web    ${mb(sum(F) + code.length)} in ${Object.keys(F).length + 2} files\n${list({ 'app.js': code, ...F })}\nsingle ${mb(Buffer.byteLength(one))}\n${list(P)}`);
