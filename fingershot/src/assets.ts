/**
 * Where the big files come from. Next to the page every file lies in its own format; in the offline page everything is
 * gzipped and written into the document. The rest of the game only knows the names below.
 */
import { container, type Part } from './vision/container';

const FILES: Record<string, string[]> = {
  worker: ['worker.js'], 'vision-loader': ['vision.js'], 'vision-wasm': ['vision.wasm'], hand: ['hand-detector.json', 'hand-landmarks.json'], face: ['face-detector.json'],
  'font-mashan': ['mashan.woff2'], 'font-wenkai': ['wenkai.woff2'], music: ['music.json', 'music.mp3'], licences: ['licences.txt'],
};
/** sizes of the served files, so that a loading bar can tell the truth from the first byte */
declare const __SIZES__: Record<string, number>;
const sizes: Record<string, number> = typeof __SIZES__ === 'undefined' ? {} : __SIZES__;

type Bytes = Uint8Array<ArrayBuffer>;
const cache = new Map<string, Promise<ArrayBuffer>>(), got = new Map<string, number>(), whole = new Map<string, number>();
const total = (name: string) => whole.get(name) ?? (FILES[name] ?? []).reduce((a, f) => a + (sizes[f] ?? 1), 0);
/** how much of these files has arrived, by weight, 0..1 */
export function received(names: string[]) { let a = 0, b = 0; for (const n of names) { const t = total(n); a += Math.min(t, got.get(n) ?? 0); b += t; } return b ? a / b : 0; }
const arrive = (name: string, n: number) => got.set(name, (got.get(name) ?? 0) + n);

/** decoded in slices, so that the page never freezes on a ten-megabyte string */
async function* unbase64(text: string, step = 1 << 20): AsyncGenerator<[Bytes, number]> {
  for (let at = 0; at < text.length; at += step) { const s = atob(text.slice(at, at + step)), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); yield [u, Math.min(step, text.length - at)]; await new Promise((ok) => setTimeout(ok)); }
}

async function packed(name: string, el: HTMLElement) {
  const text = el.textContent!.trim(); el.textContent = ''; whole.set(name, text.length); got.set(name, 0); const slices = unbase64(text);
  const body = new ReadableStream<Bytes>({ async pull(c) { const r = await slices.next(); if (r.done) { c.close(); return; } arrive(name, r.value[1]); c.enqueue(r.value[0]); } });
  return new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function served(name: string, file: string) {
  const r = await fetch('assets/' + file); if (!r.ok || !r.body) throw new Error(`cannot load ${file} (${r.status})`);
  return new Response((r.body as ReadableStream<Bytes>).pipeThrough(new TransformStream<Bytes, Bytes>({ transform(c, out) { arrive(name, c.length); out.enqueue(c); } }))).arrayBuffer();
}
/** weights travel as text together with their origin, licence and checksum */
async function weights(raw: ArrayBuffer): Promise<Part> {
  const m = JSON.parse(new TextDecoder().decode(raw)) as { file: string; bytes: number; crc32: number; data: string }, data = new Uint8Array(m.bytes); let at = 0;
  for await (const [u] of unbase64(m.data)) { data.set(u, at); at += u.length; } return { name: m.file, data, crc: m.crc32 };
}

async function load(name: string): Promise<ArrayBuffer> {
  const pack = document.getElementById('pack:' + name); if (pack) return packed(name, pack);
  got.set(name, 0); const raw = await Promise.all(FILES[name].map((f) => served(name, f)));
  if (name === 'hand') return container(await Promise.all(raw.map(weights)));
  if (name === 'face') { const p = await weights(raw[0]); container([p]); return p.data.buffer; }
  if (name === 'music') { const all = new Uint8Array(4 + raw[0].byteLength + raw[1].byteLength); new DataView(all.buffer).setUint32(0, raw[0].byteLength, true); all.set(new Uint8Array(raw[0]), 4); all.set(new Uint8Array(raw[1]), 4 + raw[0].byteLength); return all.buffer; }
  return raw[0];
}
export function asset(name: string): Promise<ArrayBuffer> { let p = cache.get(name); if (!p) { p = load(name); cache.set(name, p); p.catch(() => cache.delete(name)); } return p; }
/** the vision library takes ownership of its buffers, so hand out copies and forget the original */
export const once = async (name: string) => { const b = await asset(name); cache.delete(name); return b; };
