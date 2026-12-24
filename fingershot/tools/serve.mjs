/** Tiny static server + on-demand esbuild bundling, shared by the dev server and the tests. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'video/webm', '.task': 'application/octet-stream', '.tflite': 'application/octet-stream' };

export async function bundle(entry, extra = {}) {
  const r = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'iife', target: 'es2022', sourcemap: 'inline',
    loader: { '.glsl': 'text' }, logLevel: 'error', ...extra });
  return r.outputFiles[0].contents;
}

/** `routes` maps a url path to a string/Buffer or an async function returning one. */
export function serve({ port = 0, root = ROOT, routes = {} } = {}) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let body, type;
      if (routes[url]) { body = typeof routes[url] === 'function' ? await routes[url](req) : routes[url]; type = TYPES[path.extname(url)] ?? 'text/html; charset=utf-8'; }
      else {
        const file = path.join(root, url === '/' ? 'index.html' : url);
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
        body = fs.readFileSync(file); type = TYPES[path.extname(file)] ?? 'application/octet-stream';
      }
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body);
    } catch (e) { console.error(e.message); res.writeHead(500); res.end(String(e.message)); }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port, url: `http://127.0.0.1:${server.address().port}` })));
}
