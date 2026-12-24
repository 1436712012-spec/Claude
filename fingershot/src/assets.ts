/** Where the big files come from: next to the page, or packed into it. Either way they arrive gzipped. */
const cache = new Map<string, Promise<ArrayBuffer>>();
const seen = new Map<string, [number, number]>();
/** how much of these files has arrived, by weight, 0..1 */
export function received(names: string[]) { let a = 0, b = 0; for (const n of names) { const [x, y] = seen.get(n) ?? [0, sizes[n] ?? 1]; a += x; b += y; } return b ? a / b : 0; }

/** compressed sizes, so that a loading bar can tell the truth from the first byte */
declare const __SIZES__: Record<string, number>;
const sizes: Record<string, number> = typeof __SIZES__ === 'undefined' ? {} : __SIZES__;

const gunzip = (s: ReadableStream<Uint8Array<ArrayBuffer>>) => new Response(s.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
function counted(name: string, body: ReadableStream<Uint8Array<ArrayBuffer>>, total: number) {
  seen.set(name, [0, total]);
  return body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(c, out) { const s = seen.get(name)!; s[0] = Math.min(s[1], s[0] + c.length); out.enqueue(c); }, flush() { seen.set(name, [total, total]); } }));
}
async function load(name: string): Promise<ArrayBuffer> {
  const pack = document.getElementById('pack:' + name);
  if (pack) {
    const text = pack.textContent!.trim(), total = text.length; pack.textContent = ''; let at = 0; seen.set(name, [0, total]);
    // decode in slices so that the page never freezes on a ten-megabyte string
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>({ async pull(c) { if (at >= total) { c.close(); return; } const s = atob(text.slice(at, (at += 1 << 20))), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); seen.set(name, [Math.min(at, total), total]); c.enqueue(u); await new Promise((ok) => setTimeout(ok)); } });
    return gunzip(body);
  }
  const r = await fetch(`assets/${name}.bin`); if (!r.ok || !r.body) throw new Error(`cannot load ${name}`);
  return gunzip(counted(name, r.body as ReadableStream<Uint8Array<ArrayBuffer>>, sizes[name] ?? Number(r.headers.get('content-length')) ?? 1));
}
export function asset(name: string): Promise<ArrayBuffer> { let p = cache.get(name); if (!p) { p = load(name); cache.set(name, p); p.catch(() => cache.delete(name)); } return p; }
/** the vision library takes ownership of its buffers, so hand out copies and forget the original */
export const once = async (name: string) => { const b = await asset(name); cache.delete(name); return b; };
