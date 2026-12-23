/* ---------- 65 · scroll codes: the event log as a portable string ----------
 * A painting is shared as its event log, never as pixels: whoever opens it re-runs the same
 * physics from the first stroke. Segment data are quantized to fixed point, delta-coded against
 * the previous segment of the same stroke (consecutive capsules share endpoints, so most deltas
 * are zero), then deflated and written as base64url behind a short tag.
 */
const CODE_TAG = 'MOCHI1.';
const SEG_Q = [8, 8, 8, 8, 16, 16, 200, 200, 200, 200, 50, 50];   // fixed-point scale per segment field

const r4 = v => Math.round(v * 1e4) / 1e4;

async function deflateBytes(bytes, inflate) {
  const s = new Blob([bytes]).stream().pipeThrough(inflate ? new DecompressionStream('deflate-raw') : new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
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

/* Segments: each field quantized; x1,y1 are coded against the previous segment's x2,y2 and every
   other field against the same field of the previous segment. */
function packSegs(d) {
  const out = [], prev = new Array(12).fill(0);
  for (let i = 0; i < d.length; i += 12) {
    for (let f = 0; f < 12; f++) {
      const q = Math.round(d[i + f] * SEG_Q[f]);
      const ref = f < 2 ? prev[f + 2] : prev[f];
      out.push(q - ref);
      prev[f] = q;
    }
  }
  return out;
}
function unpackSegs(a, scale) {
  const n = a.length / 12 | 0, d = new Float32Array(n * 12), prev = new Array(12).fill(0);
  for (let s = 0; s < n; s++) {
    for (let f = 0; f < 12; f++) {
      const ref = f < 2 ? prev[f + 2] : prev[f];
      const q = a[s * 12 + f] + ref;
      prev[f] = q;
      d[s * 12 + f] = q / SEG_Q[f] * (f < 6 ? scale : 1);
    }
  }
  return d;
}

function serializeLog(studio) {
  const ev = [];
  let last = 0;
  for (const e of studio.log) {
    const ds = e.s - last; last = e.s;
    switch (e.t) {
      case 'stroke': { const p = e.p; ev.push(['k', ds, p.pig.map(r4), r4(p.mix), r4(p.dryK), r4(p.tipAmt), r4(p.tipConc), p.seed]); break; }
      case 'segs': ev.push(['g', ds, packSegs(e.d)]); break;
      case 'blow': { const b = e.b; ev.push(['b', ds, b ? [b.x, b.y, b.dx, b.dy, b.r, b.s].map(r4) : 0]); break; }
      case 'tilt': ev.push(['t', ds, e.g.map(r4)]); break;
      case 'text': { const d = { ...e.d, pig: e.d.pig.map(r4) }; ev.push(['x', ds, d]); break; }
      case 'seal': ev.push(['s', ds, { ...e.d }]); break;
    }
  }
  const P = studio.paper;
  return { v: 1, paper: P.type, seed: P.seed, aspect: r4(P.aspect), W: studio.sim.W, H: studio.sim.H, end: studio.step, ev };
}

/* Rebuild a log for a lattice of width W2 (coordinates and radii rescale; steps are kept). */
function deserializeLog(obj, W2) {
  const k = W2 / obj.W, log = [];
  let s = 0;
  for (const it of obj.ev) {
    s += it[1];
    const v = it[2];
    switch (it[0]) {
      case 'k': log.push({ t: 'stroke', s, p: { pig: v, mix: it[3], dryK: it[4], tipAmt: it[5], tipConc: it[6], tipDir: TIP_DIR, seed: it[7] } }); break;
      case 'g': log.push({ t: 'segs', s, d: unpackSegs(v, k) }); break;
      case 'b': log.push({ t: 'blow', s, b: v ? { x: v[0] * k, y: v[1] * k, dx: v[2], dy: v[3], r: v[4] * k, s: v[5] } : null }); break;
      case 't': log.push({ t: 'tilt', s, g: v }); break;
      case 'x': log.push({ t: 'text', s, d: { ...v, x: Math.round(v.x * k), y: Math.round(v.y * k), cell: Math.max(4, Math.round(v.cell * k)) } }); break;
      case 's': log.push({ t: 'seal', s, d: { ...v } }); break;
    }
  }
  return log;
}

async function encodeScroll(studio) {
  const json = JSON.stringify(serializeLog(studio));
  return CODE_TAG + toB64u(await deflateBytes(new TextEncoder().encode(json)));
}
async function decodeScroll(code) {
  const m = String(code).trim().match(/MOCHI1\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('不是墨池画卷码');
  const obj = JSON.parse(new TextDecoder().decode(await deflateBytes(fromB64u(m[1]), true)));
  if (obj.v !== 1 || !PAPERS[obj.paper] || !Array.isArray(obj.ev)) throw new Error('画卷码无法识别');
  return obj;
}
/* Fonts used by inscriptions and seals must be loaded before the replay reaches them. */
function scrollFonts(log) {
  return Promise.all(log.map(e => e.t === 'text' ? ensureFont(FONTS[e.d.font].css, e.d.text)
    : e.t === 'seal' ? ensureFont(SEAL_FONT, e.d.text, 900) : null).filter(Boolean));
}
