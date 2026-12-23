/* ---------- 67 · mounting (装裱) ----------
 * Composes the finished sheet into a mounted scroll, entirely procedurally:
 *   立轴 hanging scroll — 天头 / 地头 in figured silk (绫), a lighter 圈档 frame, two 惊燕 strips
 *        hanging free from the top rod, a hanging cord, and a turned bottom rod with end knobs.
 *   手卷 handscroll — laid on a desk and unrolled from right to left: 天杆 and ribbon with jade
 *        clasp, 天头, 隔水, an 引首 frontispiece written in large characters, the painting, and a
 *        拖尾 colophon dated in the sexagenary calendar, ending in the still-rolled scroll.
 * Each mount is produced in three layers (background, mounted body, roller) so the preview can
 * animate the scroll unrolling; the export composites them in their final positions.
 */
const SILKS = [
  { id: 'yuebai', name: '月白', c: [208, 216, 212] },
  { id: 'mihuang', name: '米黄', c: [214, 196, 156] },
  { id: 'huqing', name: '湖青', c: [138, 164, 158] },
  { id: 'zhehe', name: '赭褐', c: [128, 94, 70] },
  { id: 'zangqing', name: '藏青', c: [50, 64, 84] },
];
const KNOBS = [
  { id: 'zitan', name: '紫檀', c: [70, 32, 26], hi: [156, 92, 72], grain: 0.12 },
  { id: 'baiyu', name: '白玉', c: [206, 212, 194], hi: [255, 255, 248], grain: 0, jade: true },
  { id: 'niujiao', name: '牛角', c: [40, 28, 20], hi: [168, 118, 64], grain: 0.05 },
];
const ROD_WOOD = { c: [92, 58, 38], hi: [170, 122, 86] };

const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const light = (c, t) => mixc(c, [255, 255, 255], t);
const dark = (c, t) => mixc(c, [0, 0, 0], t);

/* 如意云 cloud head: three lobes meeting in notched cusps over a pointed base, centred on the
   origin and about s across. */
function cloudPath(g, s) {
  const P = Math.PI;
  g.beginPath();
  g.moveTo(0, s * 0.44);
  g.quadraticCurveTo(-s * 0.2, s * 0.24, -s * 0.33, s * 0.1);
  g.arc(-s * 0.25, -s * 0.06, s * 0.18, 0.62 * P, 1.62 * P);
  g.arc(0, -s * 0.22, s * 0.19, 1.08 * P, 1.92 * P);
  g.arc(s * 0.25, -s * 0.06, s * 0.18, 1.38 * P, 2.38 * P);
  g.quadraticCurveTo(s * 0.2, s * 0.24, 0, s * 0.44);
  g.closePath();
}
function curl(g, x, y, r, dir) {
  g.beginPath();
  for (let i = 0; i <= 30; i++) {
    const t = i / 30, a = dir * (t * Math.PI * 2.2 + 0.4), rr = r * (1 - t * 0.8);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.stroke();
}
function cloudMotif(g, x, y, s, fill, line, lw) {
  g.save(); g.translate(x, y);
  cloudPath(g, s);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = line; g.lineWidth = lw; g.stroke();
  g.lineWidth = lw * 0.9;
  curl(g, -s * 0.25, -s * 0.06, s * 0.1, 1);
  curl(g, s * 0.25, -s * 0.06, s * 0.1, -1);
  curl(g, 0, -s * 0.22, s * 0.11, 1);
  g.beginPath();                                  // the trailing tail
  g.moveTo(-s * 0.02, s * 0.44);
  g.bezierCurveTo(s * 0.12, s * 0.62, s * 0.38, s * 0.5, s * 0.5, s * 0.68);
  g.moveTo(s * 0.06, s * 0.44);
  g.bezierCurveTo(s * 0.2, s * 0.56, s * 0.4, s * 0.44, s * 0.56, s * 0.58);
  g.stroke();
  g.restore();
}

/* Figured silk: a twill ground with a staggered field of cloud heads woven in a sheen tone.
   Returned as a repeating pattern; the tile is seamless because motifs sit on its corners too. */
function silkPattern(g, c, s) {
  const T = Math.max(24, Math.round(86 * s));
  const t = document.createElement('canvas'); t.width = t.height = T;
  const x = t.getContext('2d');
  x.fillStyle = rgba(c); x.fillRect(0, 0, T, T);
  const step = Math.max(2, Math.round(2.6 * s));
  x.lineWidth = Math.max(0.6, 0.8 * s);
  for (let i = -T; i < T; i += step) {
    x.strokeStyle = rgba(light(c, 0.5), 0.07);
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + T, T); x.stroke();
    x.strokeStyle = rgba(dark(c, 0.5), 0.05);
    x.beginPath(); x.moveTo(i + step / 2, 0); x.lineTo(i + step / 2 + T, T); x.stroke();
  }
  const fill = rgba(light(c, 0.3), 0.3), line = rgba(light(c, 0.55), 0.4), lw = Math.max(0.8, 1.2 * s);
  const ms = T * 0.42;
  cloudMotif(x, T / 2, T / 2, ms, fill, line, lw);
  for (const [cx, cy] of [[0, 0], [T, 0], [0, T], [T, T]]) cloudMotif(x, cx, cy, ms, fill, line, lw);
  return g.createPattern(t, 'repeat');
}

/* Silk panel with a soft sheen that runs across the weave. */
function silkRect(g, x, y, w, h, pat, c, vertical) {
  g.fillStyle = pat; g.fillRect(x, y, w, h);
  const gr = vertical ? g.createLinearGradient(x, y, x + w, y + h * 0.15) : g.createLinearGradient(x, y, x + w * 0.15, y + h);
  gr.addColorStop(0, rgba(light(c, 0.6), 0.10));
  gr.addColorStop(0.45, rgba(c, 0));
  gr.addColorStop(0.7, rgba(light(c, 0.7), 0.08));
  gr.addColorStop(1, rgba(dark(c, 0.4), 0.10));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}

function paperRect(g, x, y, w, h, base, rng, s) {
  g.fillStyle = rgba(base); g.fillRect(x, y, w, h);
  const n = Math.round(w * h / (260 * s * s));
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = x + rng() * w, py = y + rng() * h, a = rng() * Math.PI, L = (4 + rng() * 22) * s;
    g.strokeStyle = rng() < 0.5 ? rgba(dark(base, 0.5), 0.05) : rgba(light(base, 0.8), 0.12);
    g.lineWidth = (0.4 + rng() * 0.7) * s;
    g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a + 0.5) * L * 0.5, py + Math.sin(a + 0.5) * L * 0.5, px + Math.cos(a) * L, py + Math.sin(a) * L); g.stroke();
  }
}

/* A turned cylinder lying along x (horizontal) or y, lit from the upper left. */
function cylinder(g, x, y, w, h, wood, horizontal, rng, grain = 0.1) {
  const gr = horizontal ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0);
  gr.addColorStop(0, rgba(dark(wood.c, 0.35)));
  gr.addColorStop(0.22, rgba(wood.hi));
  gr.addColorStop(0.4, rgba(wood.c));
  gr.addColorStop(0.85, rgba(dark(wood.c, 0.4)));
  gr.addColorStop(1, rgba(dark(wood.c, 0.6)));
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (!grain) return;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const L = horizontal ? w : h, T = horizontal ? h : w;
  for (let i = 0; i < T * 0.8; i++) {
    const o = rng() * T, a = rng() * L;
    g.strokeStyle = rgba(rng() < 0.6 ? dark(wood.c, 0.5) : wood.hi, grain * (0.4 + rng()));
    g.lineWidth = 0.5 + rng();
    g.beginPath();
    if (horizontal) { g.moveTo(x + a, y + o); g.lineTo(x + a + L * (0.1 + rng() * 0.4), y + o + (rng() - 0.5) * 2); }
    else { g.moveTo(x + o, y + a); g.lineTo(x + o + (rng() - 0.5) * 2, y + a + L * (0.1 + rng() * 0.4)); }
    g.stroke();
  }
  g.restore();
}

/* Roller knob (轴头): a short turned cap with a rounded end face. `dir` is +1/-1 along the axis. */
function knob(g, cx, cy, len, dia, horizontal, dir, k, rng) {
  g.save();
  g.translate(cx, cy);
  if (!horizontal) g.rotate(Math.PI / 2);
  if (dir < 0) g.scale(-1, 1);
  const r = dia / 2;
  // collar
  cylinder(g, 0, -r * 0.82, len * 0.16, r * 1.64, { c: dark(k.c, 0.15), hi: k.hi }, true, rng, 0);
  // body
  g.beginPath();
  g.moveTo(len * 0.14, -r); g.lineTo(len * 0.82, -r);
  g.quadraticCurveTo(len, -r, len, 0); g.quadraticCurveTo(len, r, len * 0.82, r);
  g.lineTo(len * 0.14, r); g.closePath();
  const gr = g.createLinearGradient(0, -r, 0, r);
  gr.addColorStop(0, rgba(dark(k.c, 0.25)));
  gr.addColorStop(0.24, rgba(k.hi));
  gr.addColorStop(0.45, rgba(k.c));
  gr.addColorStop(1, rgba(dark(k.c, k.jade ? 0.25 : 0.55)));
  g.fillStyle = gr; g.fill();
  if (k.jade) {   // jade: a cloudy inner glow and faint veins
    g.save(); g.clip();
    for (let i = 0; i < 5; i++) {
      const rg = g.createRadialGradient(len * (0.3 + rng() * 0.5), (rng() - 0.5) * r, 0, len * 0.5, 0, r * 1.2);
      rg.addColorStop(0, 'rgba(255,255,240,.25)'); rg.addColorStop(1, 'rgba(160,180,150,0)');
      g.fillStyle = rg; g.fillRect(0, -r, len, dia);
    }
    g.strokeStyle = 'rgba(150,140,100,.18)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(len * 0.2, -r * 0.3); g.bezierCurveTo(len * 0.4, r * 0.2, len * 0.6, -r * 0.4, len * 0.9, r * 0.1); g.stroke();
    g.restore();
  } else if (k.grain) {
    g.save(); g.clip();
    for (let i = 0; i < dia * 0.6; i++) {
      g.strokeStyle = rgba(rng() < 0.5 ? k.hi : dark(k.c, 0.5), k.grain * rng());
      const o = (rng() - 0.5) * dia;
      g.beginPath(); g.moveTo(len * 0.14, o); g.lineTo(len, o + (rng() - 0.5) * 3); g.stroke();
    }
    g.restore();
  }
  // specular glint
  g.fillStyle = 'rgba(255,255,255,.28)';
  g.beginPath(); g.ellipse(len * 0.55, -r * 0.5, len * 0.3, r * 0.1, 0, 0, Math.PI * 2); g.fill();
  g.restore();
}

/* Chinese numerals for counts up to 9999 (二百四十一). */
function cnNum(n) {
  const D = '零一二三四五六七八九', U = ['', '十', '百', '千'];
  n = Math.max(0, Math.min(9999, Math.round(n)));
  if (n === 0) return D[0];
  const ds = String(n).split('').map(Number), L = ds.length;
  let out = '', zero = false;
  ds.forEach((d, i) => {
    const u = U[L - 1 - i];
    if (d === 0) { zero = true; return; }
    if (zero && out) out += D[0];
    zero = false;
    out += (d === 1 && u === '十' && i === 0 ? '' : D[d]) + u;
  });
  return out;
}

function ganzhiDate(d = new Date()) {
  const S = '甲乙丙丁戊己庚辛壬癸', B = '子丑寅卯辰巳午未申酉戌亥';
  const y = d.getFullYear(), M = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
  return `${S[(y - 4) % 10]}${B[(y - 4) % 12]}${M[d.getMonth()]}月`;
}

function sealImage(text, style, shape, seed, px) {
  const c = document.createElement('canvas');
  drawSealPreview(c, carveSeal(text, style, shape, seed), '#b3352a');
  const o = document.createElement('canvas');
  o.width = o.height = Math.max(8, Math.round(px));
  const g = o.getContext('2d'); g.globalAlpha = 0.9; g.drawImage(c, 0, 0, o.width, o.height);
  return o;
}

/* Text written in ink on paper: a faint bleed halo under crisp strokes. */
function inkText(g, ch, x, y, size, font) {
  g.font = `${size}px ${font}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save();
  g.shadowColor = 'rgba(20,16,14,.35)'; g.shadowBlur = size * 0.04;
  g.fillStyle = 'rgba(24,20,18,.92)'; g.fillText(ch, x, y);
  g.restore();
}

/*
 * opts: { format: 'li'|'juan', silk, knob, title, font, seal: {text, style, shape}, paperBase,
 *         paperLabel, strokes }
 * returns { w, h, bg, body, roller, roll: {from, to, axis}, final(canvas) }
 */
function mountScroll(paint, opts) {
  const silk = SILKS.find(s => s.id === opts.silk) || SILKS[0];
  const kb = KNOBS.find(k => k.id === opts.knob) || KNOBS[0];
  return opts.format === 'juan' ? mountHandscroll(paint, opts, silk, kb) : mountHanging(paint, opts, silk, kb);
}

function layerCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function mountHanging(paint, opts, silk, kb) {
  const P = paint.width, Ph = paint.height, s = P / 900, rng = mulberry32(opts.seed || 7);
  const m1 = Math.round(P * 0.04), sb = Math.round(P * 0.075);
  const B = P + 2 * (m1 + sb);
  const th = Math.round(B * 0.62), dh = Math.round(B * 0.34);
  const bodyH = th + Ph + 2 * m1 + dh;
  const dr = Math.round(B * 0.05), kl = Math.round(B * 0.07), kd = Math.round(dr * 1.4);
  const padX = Math.round(B * 0.16) + kl, top = Math.round(B * 0.3), bottom = Math.round(B * 0.14);
  const W = B + 2 * padX, H = top + bodyH + dr + bottom;
  const x0 = padX, y0 = top;

  // wall
  const bg = layerCanvas(W, H), b = bg.getContext('2d');
  const wall = [233, 228, 218];
  const wg = b.createRadialGradient(W * 0.45, H * 0.18, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.9);
  wg.addColorStop(0, rgba(light(wall, 0.35))); wg.addColorStop(1, rgba(dark(wall, 0.2)));
  b.fillStyle = wg; b.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 900; i++) { b.fillStyle = rgba(rng() < 0.5 ? [255, 255, 255] : [120, 110, 96], 0.05 * rng()); b.fillRect(rng() * W, rng() * H, 2 * s, 2 * s); }
  // nail and cord
  const nailY = Math.round(top * 0.3), cordW = Math.max(1.5, B * 0.0035);
  const ex1 = x0 + B * 0.27, ex2 = x0 + B * 0.73, ey = y0 - Math.round(B * 0.012);
  b.strokeStyle = 'rgba(70,52,36,.95)'; b.lineWidth = cordW; b.lineCap = 'round';
  for (const ex of [ex1, ex2]) { b.beginPath(); b.moveTo(ex, ey); b.quadraticCurveTo((ex + W / 2) / 2, (ey + nailY) / 2 + B * 0.01, W / 2, nailY); b.stroke(); }
  b.strokeStyle = 'rgba(160,130,90,.5)'; b.lineWidth = cordW * 0.35; b.setLineDash([cordW * 1.2, cordW * 1.6]);
  for (const ex of [ex1, ex2]) { b.beginPath(); b.moveTo(ex, ey); b.quadraticCurveTo((ex + W / 2) / 2, (ey + nailY) / 2 + B * 0.01, W / 2, nailY); b.stroke(); }
  b.setLineDash([]);
  const ng = b.createRadialGradient(W / 2 - cordW, nailY - cordW, 0, W / 2, nailY, cordW * 3);
  ng.addColorStop(0, '#d8d2c4'); ng.addColorStop(1, '#4a4236');
  b.fillStyle = ng; b.beginPath(); b.arc(W / 2, nailY, cordW * 2.6, 0, Math.PI * 2); b.fill();

  // mounted body (transparent around)
  const body = layerCanvas(W, H), g = body.getContext('2d');
  const pat = silkPattern(g, silk.c, s), inner = light(silk.c, 0.3), patIn = silkPattern(g, inner, s * 0.8);
  silkRect(g, x0, y0, B, bodyH, pat, silk.c, true);
  // 圈档 frame and the painting
  const fx = x0 + sb, fy = y0 + th, fw = P + 2 * m1, fh = Ph + 2 * m1;
  silkRect(g, fx, fy, fw, fh, patIn, inner, true);
  g.strokeStyle = rgba(dark(silk.c, 0.4), 0.35); g.lineWidth = Math.max(1, s);
  g.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
  g.drawImage(paint, fx + m1, fy + m1);
  g.strokeStyle = 'rgba(40,30,20,.28)'; g.strokeRect(fx + m1 + 0.5, fy + m1 + 0.5, P - 1, Ph - 1);
  // paper-thickness edge light along the body
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x0, y0, Math.max(1, s), bodyH);
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x0 + B - Math.max(1, s), y0, Math.max(1, s), bodyH);
  // 惊燕: two strips hanging free from the top rod
  const je = Math.round(B * 0.024), jl = Math.round(th * 0.94);
  for (const jx of [x0 + B * 0.36 - je / 2, x0 + B * 0.64 - je / 2]) {
    g.save();
    g.shadowColor = 'rgba(30,24,18,.35)'; g.shadowBlur = 5 * s; g.shadowOffsetX = 1.5 * s; g.shadowOffsetY = 2 * s;
    g.fillStyle = patIn; g.fillRect(jx, y0, je, jl);
    g.restore();
    g.strokeStyle = rgba(dark(inner, 0.35), 0.4); g.lineWidth = Math.max(1, s * 0.8);
    g.beginPath(); g.moveTo(jx + je * 0.18, y0); g.lineTo(jx + je * 0.18, y0 + jl); g.moveTo(jx + je * 0.82, y0); g.lineTo(jx + je * 0.82, y0 + jl); g.stroke();
  }
  // top rod (天杆): flat half-round strip
  const tr = Math.round(B * 0.022);
  cylinder(g, x0 - Math.round(B * 0.004), y0 - Math.round(tr * 0.55), B + Math.round(B * 0.008), tr, ROD_WOOD, true, rng, 0.08);
  g.fillStyle = '#c8b58c';
  for (const ex of [ex1, ex2]) { g.beginPath(); g.arc(ex, ey, cordW * 1.6, 0, Math.PI * 2); g.fill(); }

  // roller (地杆 with 轴头) on its own layer, centred on a horizontal line at y = dr
  const roller = layerCanvas(W, dr * 2 + kd), r = roller.getContext('2d');
  const rc = Math.round(roller.height / 2);
  r.save(); r.shadowColor = 'rgba(30,22,16,.35)'; r.shadowBlur = 8 * s; r.shadowOffsetY = 4 * s;
  cylinder(r, x0, rc - dr / 2, B, dr, ROD_WOOD, true, rng, 0.1);
  r.restore();
  cylinder(r, x0, rc - dr / 2, B, dr, ROD_WOOD, true, rng, 0.1);
  knob(r, x0, rc, kl, kd, true, -1, kb, rng);
  knob(r, x0 + B, rc, kl, kd, true, 1, kb, rng);

  return finishLayers({ w: W, h: H, bg, body, roller, axis: 'y', from: y0 + tr, to: y0 + bodyH, rollerOff: rc, shadow: [B * 0.012, B * 0.02, B * 0.03] });
}

function mountHandscroll(paint, opts, silk, kb) {
  const P = paint.width, Ph = paint.height, s = Ph / 600, rng = mulberry32(opts.seed || 11);
  const eb = Math.round(Ph * 0.045), Hb = Ph + 2 * eb;
  const L1 = Math.round(Ph * 0.42), gw = Math.round(Ph * 0.07), L2 = Math.round(Ph * 1.05), L3 = Math.round(Ph * 0.85);
  const Lb = L1 + gw + L2 + gw + P + gw + L3;
  const rd = Math.round(Ph * 0.17), kl = Math.round(Ph * 0.07), kd = Math.round(rd * 0.62), ts = Math.round(Ph * 0.035);
  const padL = Math.round(Ph * 0.16), padR = Math.round(Ph * 0.75), padY = Math.round(Ph * 0.2) + kl;
  const W = padL + rd + Lb + ts + padR, H = padY * 2 + Hb;
  const xL = padL + rd, xR = xL + Lb, y0 = padY;        // body spans [xL, xR]; the right end is the start

  // desk: dark lacquered wood
  const bg = layerCanvas(W, H), b = bg.getContext('2d');
  const desk = [58, 38, 28];
  const dg = b.createLinearGradient(0, 0, 0, H);
  dg.addColorStop(0, rgba(light(desk, 0.06))); dg.addColorStop(1, rgba(dark(desk, 0.3)));
  b.fillStyle = dg; b.fillRect(0, 0, W, H);
  for (let i = 0; i < H * 0.7; i++) {
    const y = rng() * H, x = rng() * W;
    b.strokeStyle = rgba(rng() < 0.5 ? [20, 12, 8] : [110, 76, 52], 0.12 * rng());
    b.lineWidth = 0.6 + rng() * 1.6 * s;
    b.beginPath(); b.moveTo(x, y); b.bezierCurveTo(x + W * 0.1, y + (rng() - 0.5) * 6 * s, x + W * 0.2, y + (rng() - 0.5) * 6 * s, x + W * (0.3 + rng() * 0.4), y + (rng() - 0.5) * 4 * s); b.stroke();
  }
  const lamp = b.createRadialGradient(W * 0.55, H * 0.35, 0, W * 0.55, H * 0.4, W * 0.6);
  lamp.addColorStop(0, 'rgba(255,220,170,.14)'); lamp.addColorStop(1, 'rgba(0,0,0,.28)');
  b.fillStyle = lamp; b.fillRect(0, 0, W, H);

  const body = layerCanvas(W, H), g = body.getContext('2d');
  const pat = silkPattern(g, silk.c, s), inner = light(silk.c, 0.3), patIn = silkPattern(g, inner, s * 0.8);
  const paper = opts.paperBase && opts.paperBase[0] > 200 && opts.paperBase[1] > 180 ? opts.paperBase : [240, 233, 218];
  silkRect(g, xL, y0, Lb, Hb, pat, silk.c, false);
  let x = xR;
  const section = (len, fn) => { x -= len; fn(x, len); };
  section(L1, () => {});                                                // 天头: the silk itself
  section(gw, (sx, l) => silkRect(g, sx, y0 + eb, l, Ph, patIn, inner, false));     // 隔水
  section(L2, (sx, l) => {                                               // 引首
    paperRect(g, sx, y0 + eb, l, Ph, paper, rng, s);
    const t = [...(opts.title || '墨池清韵')].slice(0, 6), n = t.length;
    const fs = Math.min(Ph * 0.44, l * 0.82 / n);
    const fam = (FONTS[opts.font] || FONTS.xing).css;
    t.forEach((ch, i) => inkText(g, ch, sx + l - l * 0.09 - fs * (i + 0.5) * (l * 0.82 / n / fs), y0 + eb + Ph * 0.47, fs, fam));
    const si = sealImage(opts.seal.text, opts.seal.style, opts.seal.shape, 5, Ph * 0.11);
    g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(si, sx + l * 0.06, y0 + eb + Ph * 0.8 - si.height); g.restore();
  });
  section(gw, (sx, l) => silkRect(g, sx, y0 + eb, l, Ph, patIn, inner, false));
  section(P, sx => {                                                     // 画心
    g.drawImage(paint, sx, y0 + eb);
    g.strokeStyle = 'rgba(40,30,20,.3)'; g.lineWidth = Math.max(1, s); g.strokeRect(sx + 0.5, y0 + eb + 0.5, P - 1, Ph - 1);
  });
  section(gw, (sx, l) => silkRect(g, sx, y0 + eb, l, Ph, patIn, inner, false));
  section(L3, (sx, l) => {                                               // 拖尾 colophon
    paperRect(g, sx, y0 + eb, l, Ph, paper, rng, s);
    const fs = Ph * 0.06, fam = (FONTS[opts.font] || FONTS.xing).css;
    const cols = [
      `${opts.title || '墨池清韵'}`,
      `${opts.paperLabel || '宣纸'}上作凡${cnNum(opts.strokes || 1)}笔`,
      `${ganzhiDate()}记于墨池`,
    ];
    cols.forEach((col, ci) => {
      const cx = sx + l * 0.78 - ci * fs * 1.7;
      [...col].forEach((ch, i) => inkText(g, ch, cx, y0 + eb + Ph * 0.12 + i * fs * 1.08, fs, fam));
    });
    const si = sealImage(opts.seal.text, opts.seal.style, opts.seal.shape, 9, Ph * 0.09);
    g.save(); g.globalCompositeOperation = 'multiply';
    g.drawImage(si, sx + l * 0.78 - 2 * fs * 1.7 - si.width / 2, y0 + eb + Ph * 0.12 + ([...cols[2]].length + 0.6) * fs * 1.08); g.restore();
  });
  // seams between panels
  g.fillStyle = 'rgba(0,0,0,.08)';
  let sx2 = xR; for (const l of [L1, gw, L2, gw, P, gw]) { sx2 -= l; g.fillRect(sx2, y0 + eb, Math.max(1, s), Ph); }
  // 天杆 at the right end, with ribbon and jade clasp lying on the desk
  cylinder(g, xR, y0 - Math.round(eb * 0.2), ts, Hb + Math.round(eb * 0.4), ROD_WOOD, false, rng, 0.08);
  const ry = y0 + Hb * 0.5, rw = Math.max(4, Ph * 0.034);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 6 * s; g.shadowOffsetY = 3 * s;
  g.strokeStyle = rgba(dark(silk.c, 0.2)); g.lineWidth = rw; g.lineCap = 'round';
  const rx0 = xR + ts, rx1 = xR + ts + padR * 0.62;
  g.beginPath(); g.moveTo(rx0, ry);
  g.bezierCurveTo(rx0 + padR * 0.25, ry - Ph * 0.12, rx0 + padR * 0.2, ry + Ph * 0.28, rx1, ry + Ph * 0.22);
  g.stroke();
  g.strokeStyle = rgba(light(silk.c, 0.25), 0.5); g.lineWidth = rw * 0.3;
  g.beginPath(); g.moveTo(rx0, ry - rw * 0.2);
  g.bezierCurveTo(rx0 + padR * 0.25, ry - Ph * 0.12 - rw * 0.2, rx0 + padR * 0.2, ry + Ph * 0.28 - rw * 0.2, rx1, ry + Ph * 0.22 - rw * 0.2);
  g.stroke();
  // jade clasp (玉别子)
  const jx = rx1 + Ph * 0.04, jy = ry + Ph * 0.22, jr = Ph * 0.045;
  const jg = g.createLinearGradient(jx - jr, jy - jr, jx + jr, jy + jr);
  jg.addColorStop(0, '#eef2e2'); jg.addColorStop(0.5, '#bccab0'); jg.addColorStop(1, '#8a9a80');
  g.fillStyle = jg;
  g.beginPath(); g.ellipse(jx, jy, jr * 1.25, jr * 0.62, -0.35, 0, Math.PI * 2); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(90,110,80,.35)'; g.lineWidth = Math.max(1, s);
  g.beginPath(); g.ellipse(jx, jy, jr * 0.6, jr * 0.24, -0.35, 0, Math.PI * 2); g.stroke();

  // the still-rolled end on its own layer: a vertical cylinder centred on x = rd/2 + kl
  const roller = layerCanvas(rd + 2 * kl, H), r = roller.getContext('2d');
  const rc = Math.round(roller.width / 2);
  r.save(); r.shadowColor = 'rgba(0,0,0,.45)'; r.shadowBlur = 12 * s; r.shadowOffsetX = 5 * s; r.shadowOffsetY = 6 * s;
  cylinder(r, rc - rd / 2, y0, rd, Hb, { c: dark(paper, 0.12), hi: light(paper, 0.4) }, false, rng, 0);
  r.restore();
  cylinder(r, rc - rd / 2, y0, rd, Hb, { c: dark(paper, 0.12), hi: light(paper, 0.4) }, false, rng, 0);
  // silk edge bands and layer lines at both ends of the roll
  for (const yy of [y0, y0 + Hb - eb]) {
    r.save(); r.globalAlpha = 0.85; cylinder(r, rc - rd / 2, yy, rd, eb, { c: silk.c, hi: light(silk.c, 0.4) }, false, rng, 0); r.restore();
  }
  r.strokeStyle = 'rgba(60,45,30,.25)'; r.lineWidth = 1;
  for (let i = 1; i < 7; i++) { const yy = y0 + eb + 1 + i * 0.6 * s; r.beginPath(); r.moveTo(rc - rd / 2, yy); r.lineTo(rc + rd / 2, yy); r.stroke(); }
  knob(r, rc, y0, kl, kd, false, -1, kb, rng);
  knob(r, rc, y0 + Hb, kl, kd, false, 1, kb, rng);

  return finishLayers({ w: W, h: H, bg, body, roller, axis: 'x', from: xR, to: xL, rollerOff: rc, shadow: [Ph * 0.01, Ph * 0.018, Ph * 0.03] });
}

/* Composite the three layers with the roller at position `t` (0 = rolled up, 1 = fully open). */
function finishLayers(m) {
  m.compose = (g, t, k = 1) => {
    const pos = m.from + (m.to - m.from) * t;
    g.drawImage(m.bg, 0, 0, m.w * k, m.h * k);
    g.save();
    g.beginPath();
    if (m.axis === 'y') g.rect(0, 0, m.w * k, pos * k);
    else g.rect(pos * k, 0, (m.w - pos) * k, m.h * k);
    g.clip();
    g.shadowColor = 'rgba(30,22,14,.38)'; g.shadowOffsetX = m.shadow[0] * k; g.shadowOffsetY = m.shadow[1] * k; g.shadowBlur = m.shadow[2] * k;
    g.drawImage(m.body, 0, 0, m.w * k, m.h * k);
    g.restore();
    if (m.axis === 'y') g.drawImage(m.roller, 0, (pos - m.rollerOff) * k, m.roller.width * k, m.roller.height * k);
    else g.drawImage(m.roller, (pos - m.rollerOff) * k, 0, m.roller.width * k, m.roller.height * k);
  };
  m.final = () => { const c = layerCanvas(m.w, m.h); m.compose(c.getContext('2d'), 1); return c; };
  return m;
}
