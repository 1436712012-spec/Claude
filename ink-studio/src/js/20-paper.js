/* ---------- 20 · procedural papers ----------
 * Each sheet is generated twice from one seeded fibre list: at display resolution (albedo,
 * relief, gold leaf, fibre detail) and at simulation resolution (fibre density, height,
 * pinning noise, blocking) so that what you see is what the water feels.
 */
const CINNABAR = [0.74, 0.16, 0.11, 0];      // seal paste: colour, then how metallic it is; a paper may ask for its own
const PAPERS = {
  sheng: {
    label: '生宣', note: '未上矾的生纸：吸水快、洇得开，纤维毛边清晰',
    base: [245, 241, 232], fibers: 1.0, fiberLen: [30, 170], fiberAlpha: 0.5, cloud: 0.05, flecks: 0.25,
    phys: { theta: 0.30, dep: 0.009, evap: 0.0004, evapEdge: 0.0075, lift: 0.00003, stain: 0.0005, block: 0.36, fric: 0.10, tau: 0.8 },
  },
  shu: {
    label: '熟宣', note: '刷过胶矾：墨不洇，水痕与积墨边缘分明',
    base: [241, 235, 221], fibers: 0.28, fiberLen: [12, 60], fiberAlpha: 0.25, cloud: 0.025, flecks: 0.05,
    phys: { theta: 0.9, dep: 0.0032, evap: 0.00045, evapEdge: 0.0035, lift: 0.00025, stain: 0.0022, block: 0.12, fric: 0.05, tau: 0.75 },
  },
  juan: {
    label: '绢本', note: '熟绢：经纬织纹，墨色沉稳，几乎不走水',
    base: [226, 209, 172], fibers: 0, fiberLen: [10, 30], fiberAlpha: 0, cloud: 0.04, flecks: 0, weave: true,
    phys: { theta: 1.15, dep: 0.0045, evap: 0.0005, evapEdge: 0.003, lift: 0.00015, stain: 0.0012, block: 0.2, fric: 0.07, tau: 0.75 },
  },
  sajin: {
    label: '洒金', note: '朱红洒金笺：半熟纸底，金箔随灯光闪烁，印用泥金',
    base: [158, 36, 30], fibers: 0.45, fiberLen: [20, 90], fiberAlpha: 0.3, cloud: 0.05, flecks: 0, gold: true, seal: [0.87, 0.69, 0.34, 1],
    phys: { theta: 0.6, dep: 0.006, evap: 0.0005, evapEdge: 0.004, lift: 0.0001, stain: 0.0012, block: 0.22, fric: 0.07, tau: 0.78 },
  },
  fanggu: {
    label: '仿古', note: '仿古笺：茶染旧色，带水渍与霉点，半生半熟',
    base: [219, 196, 150], fibers: 0.7, fiberLen: [25, 120], fiberAlpha: 0.4, cloud: 0.07, flecks: 0.4, aged: true,
    phys: { theta: 0.5, dep: 0.008, evap: 0.0005, evapEdge: 0.004, lift: 0.00008, stain: 0.001, block: 0.28, fric: 0.08, tau: 0.8 },
  },
};

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
/* Multi-octave value noise by upscaling tiny random canvases (cheap, smooth, seeded). */
function cloudLayer(w, h, rng, octaves) {
  const [c, g] = canvas2d(w, h);
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  for (const [cells, amp] of octaves) {
    const sw = Math.max(2, Math.round(cells * w / Math.max(w, h))), sh = Math.max(2, Math.round(cells * h / Math.max(w, h)));
    const [s, sg] = canvas2d(sw, sh);
    const id = sg.createImageData(sw, sh);
    for (let i = 0; i < sw * sh; i++) { const v = (rng() * 255) | 0; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
    sg.putImageData(id, 0, 0);
    g.globalAlpha = amp; g.drawImage(s, 0, 0, w, h);
  }
  g.globalAlpha = 1;
  return g.getImageData(0, 0, w, h).data;
}

function makeFibres(type, rng, longSide) {
  const def = PAPERS[type];
  const list = [];
  const n = Math.round(def.fibers * 9000);
  for (let i = 0; i < n; i++) {
    const len = Math.exp(lerp(Math.log(def.fiberLen[0]), Math.log(def.fiberLen[1]), Math.pow(rng(), 1.6))) / 2048;
    const a = rng() * TAU, bend = (rng() - 0.5) * 1.2;
    const x = rng(), y = rng();
    list.push({ x, y, len, a, bend, w: 0.4 + Math.pow(rng(), 3) * 1.6, al: def.fiberAlpha * (0.35 + rng() * 0.65), dark: rng() < 0.22 });
  }
  // a few fibre bundles (纤维团) on raw papers
  const bundles = Math.round(def.fibers * 26);
  for (let i = 0; i < bundles; i++) {
    const cx = rng(), cy = rng();
    for (let k = 0; k < 14; k++) list.push({ x: cx + (rng() - 0.5) * 0.012, y: cy + (rng() - 0.5) * 0.012, len: (8 + rng() * 26) / 2048, a: rng() * TAU, bend: (rng() - 0.5) * 3, w: 0.5 + rng(), al: def.fiberAlpha, dark: rng() < 0.5 });
  }
  return list;
}
function drawFibres(list, w, h, filter) {
  const [c, g] = canvas2d(w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  const S = Math.max(w, h);
  for (const f of list) {
    if (filter && !filter(f)) continue;
    const L = f.len * S, x0 = f.x * w, y0 = f.y * h;
    const x1 = x0 + Math.cos(f.a) * L, y1 = y0 + Math.sin(f.a) * L;
    const mx = (x0 + x1) / 2 + Math.cos(f.a + 1.57) * L * f.bend * 0.3, my = (y0 + y1) / 2 + Math.sin(f.a + 1.57) * L * f.bend * 0.3;
    g.strokeStyle = `rgba(255,255,255,${f.al})`;
    g.lineWidth = Math.max(0.35, f.w * S / 2048);
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
  }
  return g.getImageData(0, 0, w, h).data;
}
function goldFlakes(w, h, rng) {
  const [c, g] = canvas2d(w, h);
  const [c2, g2] = canvas2d(w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g2.fillStyle = 'rgb(128,128,0)'; g2.fillRect(0, 0, w, h);
  const S = Math.max(w, h) / 2048;
  const n = 560;
  for (let i = 0; i < n; i++) {
    // clustered scatter: flakes like blown leaf
    const cl = rng() < 0.6;
    const x = rng() * w, y = rng() * h;
    const size = (cl ? 1.5 + Math.pow(rng(), 3) * 20 : 0.8 + rng() * 3) * S;
    const verts = 4 + ((rng() * 4) | 0), rot = rng() * TAU;
    g.beginPath(); g2.beginPath();
    for (let k = 0; k < verts; k++) {
      const ang = rot + k / verts * TAU + (rng() - 0.5) * 0.9, rr = size * (0.45 + rng() * 0.7);
      const px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr * (0.6 + rng() * 0.6);
      k ? (g.lineTo(px, py), g2.lineTo(px, py)) : (g.moveTo(px, py), g2.moveTo(px, py));
    }
    g.closePath(); g2.closePath();
    g.fillStyle = `rgba(255,255,255,${0.75 + rng() * 0.25})`; g.fill();
    g2.fillStyle = `rgb(${(rng() * 255) | 0},${(rng() * 255) | 0},0)`; g2.fill();
  }
  return [g.getImageData(0, 0, w, h).data, g2.getImageData(0, 0, w, h).data];
}
function agedStains(w, h, rng) {
  const [c, g] = canvas2d(w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const S = Math.max(w, h);
  for (let i = 0; i < 7; i++) {
    const x = rng() * w, y = rng() * h, r = (0.06 + rng() * 0.2) * S;
    const gr = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.82, 'rgba(255,255,255,0.18)');
    gr.addColorStop(0.9, 'rgba(255,255,255,0.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rng() * 0.5), rng() * 3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 160; i++) {
    const x = rng() * w, y = rng() * h, r = (0.0008 + Math.pow(rng(), 3) * 0.004) * S;
    g.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.5})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // darker margins, as old sheets toned from the edge in
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, S * 0.75);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.55)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}

function generatePaper(type, seed, dw, dh, sw, sh) {
  const def = PAPERS[type];
  const rng = mulberry32(seed);
  const fibres = makeFibres(type, rng, Math.max(dw, dh));
  const fibLight = drawFibres(fibres, dw, dh, f => !f.dark);
  const fibDark = drawFibres(fibres, dw, dh, f => f.dark);
  const cloud = cloudLayer(dw, dh, mulberry32(seed ^ 0x9e37), [[6, 1], [22, 0.55], [80, 0.35], [320, 0.25]]);
  const fine = cloudLayer(dw, dh, mulberry32(seed ^ 0x51ed), [[700, 1], [1400, 0.6]]);
  let gold = null, goldN = null, aged = null;
  if (def.gold) [gold, goldN] = goldFlakes(dw, dh, mulberry32(seed ^ 0x7777));
  if (def.aged) aged = agedStains(dw, dh, mulberry32(seed ^ 0x4242));
  const frng = mulberry32(seed ^ 0x1234);
  const disp = new Uint8Array(dw * dh * 4), aux = new Uint8Array(dw * dh * 4);
  const [br, bg, bb] = def.base;
  for (let y = 0; y < dh; y++) {
    const row = (dh - 1 - y) * dw;   // GL rows run bottom-up
    for (let x = 0; x < dw; x++) {
      const i = (y * dw + x) * 4, o = (row + x) * 4;
      const fl = fibLight[i] / 255, fd = fibDark[i] / 255;
      const cl = (cloud[i] - 128) / 128, fn = (fine[i] - 128) / 128;
      let shade = 1 + cl * def.cloud + fn * 0.012 + fl * 0.035 - fd * 0.05;
      let r = br * shade, g = bg * shade, b = bb * (shade + fd * 0.01);
      let h = 0.5 + fl * 0.32 + fd * 0.2 + fn * 0.12 + cl * 0.05;
      if (def.weave) {
        const wx = Math.sin(x * 2.35 + Math.sin(y * 0.031) * 2), wy = Math.sin(y * 2.35 + Math.sin(x * 0.027) * 2);
        const thr = 0.5 + 0.5 * Math.max(wx, wy);
        h = 0.32 + thr * 0.42 + fn * 0.08;
        const k = 0.95 + thr * 0.08 + fn * 0.02;
        r *= k; g *= k; b *= k;
      }
      if (aged) { const a = aged[i] / 255; r -= a * 46; g -= a * 52; b -= a * 50; }
      if (def.flecks && frng() < 0.00004 * def.flecks) { r -= 60; g -= 60; b -= 55; }
      disp[o] = clamp(r, 0, 255); disp[o + 1] = clamp(g, 0, 255); disp[o + 2] = clamp(b, 0, 255);
      disp[o + 3] = clamp(h * 255, 0, 255);
      aux[o] = gold ? gold[i] : 0;
      aux[o + 1] = clamp(128 + (fl - fd) * 90 + fn * 50, 0, 255);
      aux[o + 2] = goldN ? goldN[i] : 128; aux[o + 3] = goldN ? goldN[i + 1] : 128;
    }
  }
  // simulation resolution: what the water feels
  const sf = drawFibres(fibres, sw, sh);
  const scl = cloudLayer(sw, sh, mulberry32(seed ^ 0x2468), [[14, 1], [60, 0.6], [200, 0.4]]);
  const srng = mulberry32(seed ^ 0xabcd);
  const sim = new Uint8Array(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    const row = (sh - 1 - y) * sw;
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4, o = (row + x) * 4;
      let fib = Math.min(1, sf[i] / 255 * 1.6);
      const c = (scl[i] - 128) / 128;
      const white = srng();
      let h = 0.45 + fib * 0.3 + (white - 0.5) * 0.35 + c * 0.1;
      if (def.weave) { const t = 0.5 + 0.5 * Math.max(Math.sin(x * 1.9), Math.sin(y * 1.9)); h = 0.3 + t * 0.45 + (white - 0.5) * 0.2; fib = t * 0.5; }
      const pin = clamp(0.55 * white + 0.45 * (0.5 + c * 0.9), 0, 1);
      sim[o] = fib * 255; sim[o + 1] = clamp(h, 0, 1) * 255; sim[o + 2] = pin * 255;
      sim[o + 3] = clamp(def.phys.block * (0.35 + fib * 1.1 + (white - 0.5) * 0.3), 0, 0.9) * 255;
    }
  }
  return { disp, aux, sim, phys: def.phys, base: def.base, seal: def.seal || CINNABAR };
}
