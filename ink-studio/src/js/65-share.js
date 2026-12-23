/* ---------- 65 · scroll codes: the event log as a portable string ----------
 * A painting is shared as its event log, never as pixels: whoever opens it re-runs the same
 * physics from the first touch. Everything except brush geometry is a short JSON list. The
 * segments, which are nearly all of the data, are quantized to fixed point and written as
 * sixteen separate columns: where a segment starts is predicted from where the last one ended
 * (almost always exact, so eight columns are runs of zeros), where it ends from how the last one
 * moved. The columns are zigzag varints; the whole is deflated and written as base64url behind a
 * short tag.
 *
 * A code can come from anyone, so decoding trusts nothing: sizes are capped while inflating,
 * every field is type-checked and clamped, and unknown papers, fonts and shapes are refused.
 */
const CODE_TAG = 'MOCHI1.';
// fixed-point scale per segment field: positions, radii, dryness, water, concentration, tip offset
const SEG_Q = [8, 8, 8, 8, 16, 16, 120, 120, 120, 120, 30, 30, 4, 4, 4, 4];
const SEG_END = [2, 3, 0, 1, 5, 4, 7, 6, 9, 8, 11, 10, 14, 15, 12, 13];   // the same quantity at the other end
const SEG_IS_END = [0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1];
const LIMITS = { code: 6e6, bytes: 48e6, events: 2e5, segs: 1.2e6, cells: 1.6e6, end: 8e6 };

const r4 = v => Math.round(v * 1e4) / 1e4;

async function pump(stream, cap = Infinity) {
  const parts = [], rd = stream.getReader(); let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    if (n > cap) { rd.cancel().catch(() => {}); throw new Error('画卷码过大'); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const deflateBytes = b => pump(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw')));
const inflateBytes = (b, cap) => pump(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')), cap);
function toB64u(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64u(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/* All segments of a log → sixteen varint columns. */
function packColumns(chunks) {
  const n = chunks.reduce((a, d) => a + d.length / 16, 0), cols = Array.from({ length: 16 }, () => new Int32Array(n));
  const prev = new Int32Array(16), q = new Int32Array(16), step = new Int32Array(16);
  let i = 0;
  for (const d of chunks) for (let o = 0; o < d.length; o += 16, i++) {
    for (let f = 0; f < 16; f++) q[f] = Math.round(d[o + f] * SEG_Q[f]);
    for (let f = 0; f < 16; f++) {
      if (SEG_IS_END[f]) { const s = q[f] - q[SEG_END[f]]; cols[f][i] = s - (f < 4 ? step[f] : 0); step[f] = s; }
      else cols[f][i] = q[f] - prev[SEG_END[f]];
    }
    prev.set(q);
  }
  const out = new Uint8Array(n * 16 * 5); let p = 0;
  for (const c of cols) for (let k = 0; k < n; k++) {
    let v = ((c[k] << 1) ^ (c[k] >> 31)) >>> 0;
    while (v > 127) { out[p++] = v & 127 | 128; v >>>= 7; }
    out[p++] = v;
  }
  return out.subarray(0, p);
}
/* Columns → flat segment data in the sender's lattice units. */
function unpackColumns(bytes, n) {
  const cols = []; let p = 0;
  for (let f = 0; f < 16; f++) {
    const c = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let v = 0, s = 0, b;
      do {
        if (p >= bytes.length || s > 28) throw new Error('画卷码不完整');
        b = bytes[p++]; v |= (b & 127) << s; s += 7;
      } while (b > 127);
      v >>>= 0;
      c[k] = (v >>> 1) ^ -(v & 1);
    }
    cols.push(c);
  }
  const d = new Float32Array(n * 16), prev = new Int32Array(16), q = new Int32Array(16), step = new Int32Array(16);
  for (let i = 0; i < n; i++) {
    for (let f = 0; f < 16; f++) if (!SEG_IS_END[f]) q[f] = cols[f][i] + prev[SEG_END[f]];
    for (let f = 0; f < 16; f++) if (SEG_IS_END[f]) { const s = cols[f][i] + (f < 4 ? step[f] : 0); step[f] = s; q[f] = q[SEG_END[f]] + s; }
    for (let f = 0; f < 16; f++) d[i * 16 + f] = q[f] / SEG_Q[f];
    prev.set(q);
  }
  return d;
}

/* The log of the current sheet as { head, chunks }: a JSON-ready header and the raw segment data. */
function serializeLog(studio) {
  const ev = [], chunks = [];
  let last = 0;
  for (const e of studio.log) {
    const ds = e.s - last; last = e.s;
    switch (e.t) {
      case 'stroke': { const p = e.p; ev.push(['k', ds, p.pig.map(r4), r4(p.mix), r4(p.dryK), r4(p.tipAmt), r4(p.tipConc), p.seed, ...(p.b ? p.b.map(v => Math.round(v * 100) / 100) : [])]); break; }
      case 'segs': ev.push(['g', ds, e.d.length / 16]); chunks.push(e.d); break;
      case 'blow': { const b = e.b; ev.push(b ? ['b', ds, ...[b.x, b.y, b.dx, b.dy, b.r, b.s].map(r4)] : ['b', ds]); break; }
      case 'tilt': ev.push(['t', ds, ...e.g.map(v => Math.round(v * 1e5) / 1e5)]); break;
      case 'text': { const d = e.d; ev.push(['x', ds, d.text, d.font, d.vertical ? 1 : 0, d.cell, d.x, d.y, d.pig.map(r4), r4(d.conc), r4(d.water), d.seed]); break; }
      case 'seal': { const d = e.d; ev.push(['s', ds, d.text, d.style, d.shape, d.seed, r4(d.u), r4(d.v), Math.round(d.half * 1e6) / 1e6, r4(d.rot), r4(d.ink)]); break; }
    }
  }
  const P = studio.paper;
  return { head: { v: 1, paper: P.type, seed: P.seed, aspect: r4(P.aspect), W: studio.sim.W, H: studio.sim.H, end: studio.endStep, ev }, chunks };
}

/* Validate a decoded header and segment data and turn them into a scroll: the same shape as a
   studio log, still in the sender's lattice units. */
function readScroll(head, bytes) {
  const bad = () => { throw new Error('画卷码内容有误，可能已损坏'); };
  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : bad());
  const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : bad());
  const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k) ? k : bad();
  const str = (v, n) => { const t = typeof v === 'string' ? [...v.replace(/\s/g, '')].slice(0, n).join('') : bad(); return t || bad(); };
  const pig = v => (Array.isArray(v) && v.length === 3 ? v.map(c => num(c, 0, 3)) : bad());
  const seed = v => int(v, 0, 2 ** 32 - 1);
  if (!head || typeof head !== 'object' || head.v !== 1 || !Array.isArray(head.ev) || head.ev.length > LIMITS.events) bad();
  const W = int(head.W, 48, 4096), H = int(head.H, 48, 4096), aspect = num(head.aspect, 0.25, 4);
  if (W * H > LIMITS.cells || Math.abs(aspect / (W / H) - 1) > 0.1) bad();
  const out = { paper: has(PAPERS, head.paper), seed: int(head.seed, -(2 ** 31), 2 ** 32 - 1), aspect, W, H, end: int(head.end, 0, LIMITS.end), log: [] };
  let n = 0;
  for (const it of head.ev) if (Array.isArray(it) && it[0] === 'g') n += int(it[2], 1, 1e5);
  if (n > LIMITS.segs) bad();
  const segs = unpackColumns(bytes, n), box = [-W, 2 * W, -H, 2 * H];
  for (let i = 0; i < segs.length; i += 16) {
    for (const f of [0, 2]) { segs[i + f] = clamp(segs[i + f], box[0], box[1]); segs[i + f + 1] = clamp(segs[i + f + 1], box[2], box[3]); }
    for (const f of [4, 5]) segs[i + f] = clamp(segs[i + f], 0, W);
    for (const f of [6, 7]) segs[i + f] = clamp(segs[i + f], -1, 1);
    for (const f of [8, 9]) segs[i + f] = clamp(segs[i + f], 0, 3);
    for (const f of [10, 11]) segs[i + f] = clamp(segs[i + f], 0, 40);
    for (const f of [12, 13, 14, 15]) segs[i + f] = clamp(segs[i + f], -W, W);
  }
  let s = 0, o = 0;
  for (const it of head.ev) {
    if (!Array.isArray(it)) bad();
    s += int(it[1], 0, LIMITS.end);
    if (s > LIMITS.end) bad();
    switch (it[0]) {
      case 'k': out.log.push({ t: 'stroke', s, p: { pig: pig(it[2]), mix: num(it[3], 0, 1), dryK: num(it[4], 0, 2), tipAmt: num(it[5], 0, 1), tipConc: num(it[6], 0, 40), seed: seed(it[7]), ...(it.length > 8 ? { b: [num(it[8], 0.1, W), num(it[9], -1, 1), num(it[10], -1, 1)] } : {}) } }); break;
      case 'g': out.log.push({ t: 'segs', s, d: segs.slice(o, o += it[2] * 16) }); break;
      case 'b': out.log.push({ t: 'blow', s, b: it.length > 2 ? { x: num(it[2], -W, 2 * W), y: num(it[3], -H, 2 * H), dx: num(it[4], -1, 1), dy: num(it[5], -1, 1), r: num(it[6], 0.5, W), s: num(it[7], 0, 0.2) } : null }); break;
      case 't': out.log.push({ t: 'tilt', s, g: [num(it[2], -0.05, 0.05), num(it[3], -0.05, 0.05)] }); break;
      case 'x': out.log.push({ t: 'text', s, d: { text: str(it[2], 24), font: has(FONTS, it[3]), vertical: it[4] === 1, cell: num(it[5], 4, 800), x: num(it[6], -W, 2 * W), y: num(it[7], -H, 2 * H), pig: pig(it[8]), conc: num(it[9], 0, 40), water: num(it[10], 0, 3), seed: seed(it[11]) } }); break;
      case 's': out.log.push({ t: 'seal', s, d: { text: str(it[2], 4), style: it[3] === 'zhu' ? 'zhu' : 'bai', shape: it[4] === 'round' ? 'round' : 'square', seed: seed(it[5]), u: num(it[6], -0.5, 1.5), v: num(it[7], -0.5, 1.5), half: num(it[8], 0.001, 0.5), rot: num(it[9], -4, 4), ink: num(it[10], 0, 2) } }); break;
      default: bad();
    }
  }
  return out;
}

/* Fit a scroll's log to a lattice of width W2. Coordinates and radii rescale, steps are kept;
   the finest hairs are not allowed to fall through a coarser grid. */
function fitLog(scroll, W2) {
  const k = W2 / scroll.W;
  if (Math.abs(k - 1) < 1e-6) return scroll.log.map(e => ({ ...e }));
  const rad = r => Math.max(r * k, Math.min(r, 0.8));
  return scroll.log.map(e => {
    switch (e.t) {
      case 'stroke': return e.p.b ? { ...e, p: { ...e.p, b: [e.p.b[0] * k, e.p.b[1], e.p.b[2]] } } : { ...e };
      case 'segs': {
        const d = Float32Array.from(e.d);
        for (let i = 0; i < d.length; i += 16) {
          for (const f of [0, 1, 2, 3, 12, 13, 14, 15]) d[i + f] *= k;
          d[i + 4] = rad(d[i + 4]); d[i + 5] = rad(d[i + 5]);
        }
        return { ...e, d };
      }
      case 'blow': return e.b ? { ...e, b: { ...e.b, x: e.b.x * k, y: e.b.y * k, r: e.b.r * k } } : { ...e };
      case 'text': return { ...e, d: { ...e.d, x: Math.round(e.d.x * k), y: Math.round(e.d.y * k), cell: Math.max(4, Math.round(e.d.cell * k)) } };
      default: return { ...e };
    }
  });
}

async function encodeScroll(studio) {
  const { head, chunks } = serializeLog(studio);
  const json = new TextEncoder().encode(JSON.stringify(head)), cols = packColumns(chunks);
  const all = new Uint8Array(4 + json.length + cols.length);
  new DataView(all.buffer).setUint32(0, json.length);
  all.set(json, 4); all.set(cols, 4 + json.length);
  return CODE_TAG + toB64u(await deflateBytes(all));
}
async function decodeScroll(code) {
  const m = String(code).slice(0, LIMITS.code).match(/MOCHI1\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('这段文字里没有墨池画卷码');
  let head, cols;
  try {
    const all = await inflateBytes(fromB64u(m[1]), LIMITS.bytes), n = new DataView(all.buffer).getUint32(0);
    if (n + 4 > all.length) throw 0;
    head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n)));
    cols = all.subarray(4 + n);
  } catch (e) { throw e instanceof Error && e.message.startsWith('画卷码') ? e : new Error('画卷码不完整，请重新复制整段'); }
  return readScroll(head, cols);
}
/* Fonts used by inscriptions and seals must be loaded before the replay reaches them. */
function scrollFonts(log) {
  return Promise.all(log.map(e => e.t === 'text' ? ensureFont(FONTS[e.d.font].css, e.d.text)
    : e.t === 'seal' ? ensureFont(SEAL_FONT, e.d.text, 900) : null).filter(Boolean));
}
