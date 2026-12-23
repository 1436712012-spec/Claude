/** Bundles TypeScript modules for node:test. */
import esbuild from 'esbuild'; import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url'; import { ROOT } from '../../tools/serve.mjs';
export async function load(...mods) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fs-')), 'm.mjs');
  await esbuild.build({ stdin: { contents: mods.map((m) => `export * from './${m}';`).join('\n'), resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href);
}
export const fixture = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures', n + '.json')));
