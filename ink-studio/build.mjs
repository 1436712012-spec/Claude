// Assembles src/ into one self-contained page, index.html: open it directly, or publish it as it is.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const read = p => readFileSync(here + p, 'utf8');
const js = readdirSync(here + 'src/js').filter(f => f.endsWith('.js')).sort().map(f => read('src/js/' + f)).join('\n');
const page = read('src/shell.html')
  .replace('/*{{CSS}}*/', () => read('src/style.css'))
  .replace('/*{{JS}}*/', () => '"use strict";\n' + js);
writeFileSync(here + 'index.html', page);
console.log('built', (Buffer.byteLength(page) / 1024).toFixed(1) + ' KB');
