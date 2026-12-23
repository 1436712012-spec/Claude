/* ---------- 50 · seal carving and inscription masks ---------- */
const FONTS = {
  kai: { label: '楷', css: '"Ma Shan Zheng", "Kaiti SC", "STKaiti", "KaiTi", serif' },
  xing: { label: '行', css: '"Zhi Mang Xing", "Ma Shan Zheng", "Kaiti SC", "KaiTi", serif' },
  cao: { label: '草', css: '"Liu Jian Mao Cao", "Zhi Mang Xing", "Kaiti SC", "KaiTi", serif' },
};
const SEAL_FONT = '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';

async function ensureFont(css, text, weight = 400) {
  if (!document.fonts || !document.fonts.load) return;
  const fam = css.split(',')[0];
  try { await Promise.race([document.fonts.load(`${weight} 64px ${fam}`, text), new Promise(r => setTimeout(r, 4000))]); } catch (e) { /* fallback faces still render */ }
}

/* Seal layout follows convention: columns read right to left, top to bottom. */
function sealCells(n) {
  if (n <= 1) return [[0, 0, 1, 1]];
  if (n === 2) return [[0.5, 0, 0.5, 1], [0, 0, 0.5, 1]];
  if (n === 3) return [[0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [0, 0, 0.5, 1]];
  return [[0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [0, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5]];
}
function carveSeal(text, style, shape, seed, size = 256) {
  const chars = [...(text || '墨').replace(/\s/g, '')].slice(0, 4);
  const rng = mulberry32(seed);
  const [c, g] = canvas2d(size, size);
  g.clearRect(0, 0, size, size);
  const pad = size * 0.06, inner = size - pad * 2;
  const round = shape === 'round';
  const outline = () => {
    g.beginPath();
    if (round) g.ellipse(size / 2, size / 2, inner / 2, inner / 2, 0, 0, TAU);
    else g.roundRect ? g.roundRect(pad, pad, inner, inner, size * 0.03) : g.rect(pad, pad, inner, inner);
  };
  const baiwen = style === 'bai';
  g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  if (baiwen) { outline(); g.fill(); }
  else { g.lineWidth = size * 0.055; outline(); g.stroke(); }
  const cells = sealCells(chars.length);
  const m = baiwen ? size * 0.1 : size * 0.12;
  const area = round ? inner * 0.74 : inner - m * 2 + size * 0.02;
  const ox = (size - area) / 2;
  g.globalCompositeOperation = baiwen ? 'destination-out' : 'source-over';
  g.textBaseline = 'alphabetic';
  chars.forEach((ch, i) => {
    const [cx, cy, cw, chh] = cells[i];
    const x = ox + cx * area, y = ox + cy * area, w = cw * area, h = chh * area;
    const gap = size * 0.018;
    g.font = `${baiwen ? 900 : 700} 100px ${SEAL_FONT}`;
    const mt = g.measureText(ch);
    const gw = (mt.actualBoundingBoxLeft + mt.actualBoundingBoxRight) || 100;
    const gh = (mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent) || 100;
    g.save();
    g.translate(x + gap, y + gap);
    g.scale((w - gap * 2) / gw, (h - gap * 2) / gh);
    g.fillStyle = '#fff';
    g.fillText(ch, mt.actualBoundingBoxLeft || 0, mt.actualBoundingBoxAscent || 88);
    g.restore();
  });
  g.globalCompositeOperation = 'source-over';
  // weathering: blur-then-threshold with noise gives stone-cut edges, plus chips and pits
  const src = g.getImageData(0, 0, size, size).data;
  const a = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) a[i] = src[i * 4 + 3] / 255;
  const b = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0, n = 0;
    for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
      const yy = y + j, xx = x + k;
      if (yy >= 0 && xx >= 0 && yy < size && xx < size) { s += a[yy * size + xx]; n++; }
    }
    b[y * size + x] = s / n;
  }
  const noise = cloudLayer(size, size, rng, [[18, 1], [60, 0.7], [140, 0.5]]);
  const chips = [];
  for (let i = 0; i < 5 + rng() * 5; i++) {
    const t = rng() * TAU, rr = size * (0.4 + rng() * 0.08);
    chips.push([size / 2 + Math.cos(t) * rr * (round ? 1 : 1.25), size / 2 + Math.sin(t) * rr * (round ? 1 : 1.25), size * (0.01 + rng() * 0.035)]);
  }
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const nz = (noise[i * 4] - 128) / 128;
    let v = smooth(0.38, 0.62, b[i] + nz * 0.16);
    for (const [cx, cy, cr] of chips) if (Math.hypot(x - cx, y - cy) < cr) v = 0;
    if (v > 0 && rng() < 0.004) v *= 0.2;
    const o = ((size - 1 - y) * size + x) * 4;          // GL rows bottom-up
    out[o] = out[o + 1] = out[o + 2] = out[o + 3] = v * 255;
  }
  return { size, data: out };
}
/* Paint a carved seal into a small preview canvas (y-down). */
function drawSealPreview(cv, seal, color = '#b8342a') {
  const g = cv.getContext('2d'), s = seal.size;
  const id = g.createImageData(s, s);
  const rgb = color.match(/\w\w/g).map(h => parseInt(h, 16));
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = (y * s + x) * 4, o = ((s - 1 - y) * s + x) * 4;
    id.data[i] = rgb[0]; id.data[i + 1] = rgb[1]; id.data[i + 2] = rgb[2]; id.data[i + 3] = seal.data[o];
  }
  cv.width = s; cv.height = s;
  g.putImageData(id, 0, 0);
}

/* Inscription mask at lattice resolution: R = glyph coverage, G = writing order (0..1).
   `hand` traces the middle of whatever is being written, in cells from the top left corner. */
function inscriptionMask(text, fontKey, cell, vertical) {
  const chars = [...text.replace(/\s/g, '')].slice(0, 24);
  const n = Math.max(chars.length, 1);
  const step = cell * 1.04;
  const w = Math.ceil(vertical ? cell * 1.15 : step * n + cell * 0.15), h = Math.ceil(vertical ? step * n + cell * 0.15 : cell * 1.15);
  const [c, g] = canvas2d(w, h);
  const order = new Float32Array(w * h).fill(2);
  const css = FONTS[fontKey].css;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  chars.forEach((ch, i) => {
    g.clearRect(0, 0, w, h);
    g.font = `${Math.round(cell * 0.92)}px ${css}`;
    const cx = vertical ? w / 2 : cell * 0.6 + i * step, cy = vertical ? cell * 0.6 + i * step : h / 2;
    g.fillText(ch, cx, cy);
    const d = g.getImageData(0, 0, w, h).data;
    for (let k = 0; k < w * h; k++) if (d[k * 4 + 3] > 8 && order[k] > 1) {
      const y = Math.floor(k / w), x = k % w;
      const local = vertical ? (y - (cy - cell / 2)) / cell : (y - (cy - cell / 2)) / cell * 0.7 + (x - (cx - cell / 2)) / cell * 0.3;
      order[k] = (i + clamp(local, 0, 0.999)) / n;
    }
  });
  g.clearRect(0, 0, w, h);
  chars.forEach((ch, i) => {
    g.font = `${Math.round(cell * 0.92)}px ${css}`;
    g.fillText(ch, vertical ? w / 2 : cell * 0.6 + i * step, vertical ? cell * 0.6 + i * step : h / 2);
  });
  const d = g.getImageData(0, 0, w, h).data;
  const bins = n * 14, acc = new Float64Array(bins * 3);
  for (let k = 0; k < w * h; k++) if (order[k] <= 1 && d[k * 4 + 3] > 90) {
    const b = Math.min(bins - 1, order[k] * bins | 0) * 3;
    acc[b] += k % w; acc[b + 1] += Math.floor(k / w); acc[b + 2]++;
  }
  const hand = [];
  for (let b = 0; b < bins; b++) if (acc[b * 3 + 2]) hand.push([acc[b * 3] / acc[b * 3 + 2], acc[b * 3 + 1] / acc[b * 3 + 2]]);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, o = ((h - 1 - y) * w + x) * 4;
    out[o] = d[k * 4 + 3]; out[o + 1] = order[k] > 1 ? 255 : order[k] * 255; out[o + 3] = 255;
  }
  return { w, h, data: out, chars: n, hand };
}
