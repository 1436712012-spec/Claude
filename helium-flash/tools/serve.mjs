import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
export function serve(dir, port = 0) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      const p = join(dir, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
      if (!existsSync(p)) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); r.end(readFileSync(p));
    }).listen(port, () => res(s));
  });
}
