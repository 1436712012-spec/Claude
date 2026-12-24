/** MediaPipe reads its two hand networks from one uncompressed zip. It is put together here, in memory, from the parts. */
export interface Part { name: string; data: Uint8Array<ArrayBuffer>; /** crc32 the data must have */ crc: number }

let table: Uint32Array | null = null;
export function crc32(data: Uint8Array) {
  if (!table) { table = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[i] = c >>> 0; } }
  let c = 0xffffffff; for (let i = 0; i < data.length; i++) c = table[(c ^ data[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0;
}

/** throws when a part is not what its papers say, so that a damaged download is noticed here and not inside the recogniser */
export function container(parts: Part[]): ArrayBuffer {
  const text = new TextEncoder(), P = parts.map((p) => ({ ...p, label: text.encode(p.name), at: 0, pad: 0 })); let at = 0;
  for (const p of P) { if (crc32(p.data) !== p.crc) throw new Error(`${p.name} arrived damaged`); p.at = at; p.pad = (16 - ((at + 30 + p.label.length) % 16)) % 16; if (p.pad && p.pad < 4) p.pad += 16; at += 30 + p.label.length + p.pad + p.data.length; }
  const start = at; for (const p of P) at += 46 + p.label.length; const out = new Uint8Array(at + 22), v = new DataView(out.buffer);
  const common = (o: number, p: (typeof P)[number], pad: number) => { v.setUint16(o, 10, true); v.setUint16(o + 8, 0x569a, true); v.setUint32(o + 10, p.crc, true); v.setUint32(o + 14, p.data.length, true); v.setUint32(o + 18, p.data.length, true); v.setUint16(o + 22, p.label.length, true); v.setUint16(o + 24, pad, true); };
  let c = start;
  for (const p of P) {
    // the padding is the alignment field that Android's zipalign writes; the weights begin on a 16-byte boundary
    v.setUint32(p.at, 0x04034b50, true); common(p.at + 4, p, p.pad); out.set(p.label, p.at + 30); if (p.pad) { const x = p.at + 30 + p.label.length; v.setUint16(x, 0xd935, true); v.setUint16(x + 2, p.pad - 4, true); } out.set(p.data, p.at + 30 + p.label.length + p.pad);
    v.setUint32(c, 0x02014b50, true); v.setUint16(c + 4, 10, true); common(c + 6, p, 0); v.setUint32(c + 42, p.at, true); out.set(p.label, c + 46); c += 46 + p.label.length;
  }
  v.setUint32(c, 0x06054b50, true); v.setUint16(c + 8, P.length, true); v.setUint16(c + 10, P.length, true); v.setUint32(c + 12, c - start, true); v.setUint32(c + 16, start, true); return out.buffer;
}
