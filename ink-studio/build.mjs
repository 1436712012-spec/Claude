// Assembles src/ into one self-contained page.
//   index.html      – standalone document (open directly in a browser)
//   dist/page.html  – the same page without the document wrapper, for publishing as an artifact
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const read = p => readFileSync(here + p, 'utf8');
const js = readdirSync(here + 'src/js').filter(f => f.endsWith('.js')).sort().map(f => read('src/js/' + f)).join('\n');
const body = read('src/shell.html')
  .replace('/*{{CSS}}*/', () => read('src/style.css'))
  .replace('/*{{JS}}*/', () => '"use strict";\n' + js);
mkdirSync(here + 'dist', { recursive: true });
writeFileSync(here + 'dist/page.html', body);
writeFileSync(here + 'index.html', '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>\n' + body + '\n</body></html>\n');
console.log('built', (body.length / 1024).toFixed(1) + ' KB');
