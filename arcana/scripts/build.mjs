// Bundles Arcana into single self-contained HTML files:
//   dist/index.html     a complete standalone page (open it from disk)
//   dist/artifact.html  the same page as a fragment for an Artifact viewer
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const css = readFileSync(join(root, 'src/styles.css'), 'utf8');
const pick = (tag) => {
  const m = html.match(new RegExp(`<!--ARCANA:${tag}-->([\\s\\S]*?)<!--/ARCANA:${tag}-->`));
  if (!m) throw new Error(`missing ${tag} section`);
  return m[1].trim();
};
const head = pick('HEAD');
const body = pick('BODY');

const out = await build({
  entryPoints: [join(root, 'src/main.js')],
  bundle: true, minify: true, format: 'iife', target: ['es2020'], write: false, legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const style = `<style>\n${css}\n</style>`;
const script = `<script>\n${js}\n</script>`;

mkdirSync(join(root, 'dist'), { recursive: true });
const standalone = `<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n${style}\n</head>\n<body>\n${body}\n${script}\n</body>\n</html>\n`;
writeFileSync(join(root, 'dist/index.html'), standalone);
// The artifact viewer supplies doctype/html/head/body itself.
const fragment = `${head}\n${style}\n${body}\n${script}\n`;
writeFileSync(join(root, 'dist/artifact.html'), fragment);
console.log(`built dist/index.html (${(standalone.length / 1024).toFixed(1)} KB), dist/artifact.html`);
