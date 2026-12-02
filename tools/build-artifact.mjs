// Bundle ink-ecology/ into one self-contained HTML page.
//   node tools/build-artifact.mjs            → dist/ink-ecology.html (standalone, double-click to play)
//   node tools/build-artifact.mjs --artifact → body-only page for the claude.ai artifact wrapper
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'ink-ecology');
const artifact = process.argv.includes('--artifact');
let html = readFileSync(join(root, 'index.html'), 'utf8');

html = html.replace('<link rel="stylesheet" href="css/style.css">', () =>
  `<style>\n${readFileSync(join(root, 'css/style.css'), 'utf8')}\n</style>`);
const scripts = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>\n?/g)].map((m) => m[1]);
html = html.replace(/<script src="js\/[^"]+"><\/script>\n?/g, '');
const js = (artifact ? 'window.INK_ARTIFACT = true;\n' : '') +
  scripts.map((s) => `/* ---- ${s} ---- */\n` + readFileSync(join(root, s), 'utf8')).join('\n');
html = html.replace('</body>', () => `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>\n</body>`);

if (artifact) {
  // the artifact host supplies doctype/html/head/body; keep title, metas, fonts, style, content, script
  html = html
    .replace(/<!doctype html>\s*/i, '')
    .replace(/<html[^>]*>\s*/i, '')
    .replace(/<head>\s*/i, '')
    .replace(/<meta charset="utf-8">\s*/i, '')
    .replace(/<meta name="viewport"[^>]*>\s*/i, '')
    .replace(/<\/head>\s*/i, '')
    .replace(/<body>\s*/i, '')
    .replace(/<\/body>\s*/i, '')
    .replace(/<\/html>\s*/i, '');
}
const out = artifact ? join(root, '..', 'dist', 'ink-ecology.artifact.html') : join(root, '..', 'dist', 'ink-ecology.html');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log('wrote', out, (html.length / 1024).toFixed(1) + ' KB');
