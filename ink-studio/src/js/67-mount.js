/* ---------- 67 · mounting (装裱) ----------
 * Builds the finished sheet into a mounted scroll, entirely procedurally:
 *   立轴 hanging scroll — 天头 / 地头 in figured silk (绫), a lighter 圈档 frame, an optional 诗堂
 *        panel for the title, two 惊燕 ribbons hanging free from the top, and silk-wrapped rods with
 *        turned end knobs (轴头).
 *   手卷 handscroll — brocade wrapper with a title slip (题签), 天头, 隔水, an 引首 frontispiece in
 *        large characters, the painting, and a dated 拖尾 colophon.
 * A mount knows how to draw itself at any point of unrolling. The rolled part is a real roll: it
 * thins as the scroll pays out, its surface turns without slipping, and what you see on it is the
 * back of the scroll (wrapper silk, then lining paper, then the silk pocket of the end rod).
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

/* How a colophon is dated: the sexagenary year, then the nearest solar term if one has just passed
   (丙午冬至后一日), otherwise the lunar month and day (丙午冬月十五). */
function colophonDate(d = new Date()) {
  const terms = '小寒大寒立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至'.match(/../g);
  let year = '', md = '';
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { year: 'numeric', month: 'long', day: 'numeric' }).formatToParts(d).map(p => [p.type, p.value]));
    year = parts.yearName || ''; const m = (parts.month || '').replace(/^十一月$/, '冬月').replace(/^十二月$/, '腊月').replace(/^一月$/, '正月'), n = parseInt(parts.day, 10);
    const day = Number.isNaN(n) ? parts.day || '' : (n < 11 ? '初' + (n === 10 ? '十' : cnNum(n)) : n < 20 ? cnNum(n) : n === 20 ? '二十' : n < 30 ? '廿' + cnNum(n - 20) : '三十');
    md = m + day;
  } catch { /* no lunar calendar here */ }
  if (!/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(year)) {
    // the lunar year turns around early February
    const y = d.getFullYear() - (d.getMonth() < 1 || (d.getMonth() === 1 && d.getDate() < 4) ? 1 : 0);
    year = '甲乙丙丁戊己庚辛壬癸'[(y + 6) % 10] + '子丑寅卯辰巳午未申酉戌亥'[(y + 8) % 12]; md = '';
  }
  // apparent solar longitude (good to about 0.01°, i.e. a quarter of an hour)
  const sun = t => {
    const T = (t / 86400000 + 2440587.5 - 2451545) / 36525, M = (357.52911 + 35999.05029 * T) * Math.PI / 180;
    const L = 280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M) - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * Math.PI / 180);
    return ((L % 360) + 360) % 360;
  };
  const midnight = k => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).getTime();
  for (let k = 0; k <= 3; k++) {                 // did the sun cross a 15° mark on the day k days ago?
    const a = Math.floor(sun(midnight(-k)) / 15), b = Math.floor(sun(midnight(1 - k)) / 15);
    if (a !== b) { const name = terms[(b + 5) % 24]; return year + name + (k ? `后${cnNum(k)}日` : '日'); }
  }
  return year + (md || '年');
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

const layerCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/* ---- where the scroll is shown ---- */
function wallScene(w, h, s, seed = 7) {
  const c = layerCanvas(w, h), b = c.getContext('2d'), rng = mulberry32(seed), wall = [231, 226, 215];
  const wg = b.createRadialGradient(w * 0.42, h * 0.2, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.85);
  wg.addColorStop(0, rgba(light(wall, 0.35))); wg.addColorStop(0.6, rgba(wall)); wg.addColorStop(1, rgba(dark(wall, 0.24)));
  b.fillStyle = wg; b.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / (700 * s * s); i++) { b.fillStyle = rgba(rng() < 0.5 ? [255, 255, 255] : [120, 110, 96], 0.06 * rng()); b.fillRect(rng() * w, rng() * h, (1 + rng() * 2) * s, (1 + rng() * 2) * s); }
  return c;
}
function deskScene(w, h, s, seed = 7) {
  const c = layerCanvas(w, h), b = c.getContext('2d'), rng = mulberry32(seed), desk = [62, 40, 29];
  const dg = b.createLinearGradient(0, 0, 0, h);
  dg.addColorStop(0, rgba(light(desk, 0.07))); dg.addColorStop(1, rgba(dark(desk, 0.3)));
  b.fillStyle = dg; b.fillRect(0, 0, w, h);
  for (let i = 0; i < h * 0.8 / s; i++) {
    const y = rng() * h, x = -w * 0.2 + rng() * w, l = w * (0.2 + rng() * 0.6), j = () => (rng() - 0.5) * 7 * s;
    b.strokeStyle = rgba(rng() < 0.5 ? [20, 12, 8] : [116, 80, 54], 0.13 * rng()); b.lineWidth = (0.6 + rng() * 1.8) * s;
    b.beginPath(); b.moveTo(x, y); b.bezierCurveTo(x + l * 0.3, y + j(), x + l * 0.6, y + j(), x + l, y + j()); b.stroke();
  }
  const lamp = b.createRadialGradient(w * 0.5, h * 0.36, 0, w * 0.5, h * 0.42, w * 0.65);
  lamp.addColorStop(0, 'rgba(255,220,170,.16)'); lamp.addColorStop(1, 'rgba(0,0,0,.34)');
  b.fillStyle = lamp; b.fillRect(0, 0, w, h);
  return c;
}

/* ---- the roll ---- */
/* Flat cloth or lining paper to wrap around a roll: `len` along the roll, repeating every `turn`. */
function rollSkin(len, turn, horizontal, paint) {
  const over = Math.ceil(turn * 0.35), c = horizontal ? layerCanvas(len, turn + over) : layerCanvas(turn + over, len);
  paint(c.getContext('2d'), c.width, c.height);
  return { c, turn };
}
/* The visible half of a roll of radius R centred on `c`, lying along [a0, a0 + len]. The sheet comes
   away at material coordinate `pos`; around the front the surface shows pos + R(π/2 + φ), with φ
   from 0 at the far edge to π where the sheet emerges. `skin(s)` picks what lies there. */
function drawRoll(g, horizontal, a0, len, c, R, pos, skin) {
  const n = 22, P = Math.PI;
  for (let i = 0; i < n; i++) {
    const p0 = P * i / n, ds = R * P / n, u0 = R * Math.cos(p0), u1 = R * Math.cos(P * (i + 1) / n), s0 = pos + R * (P / 2 + p0);
    const [k, at] = skin(s0 + ds / 2), w = horizontal ? -(at + ds / 2) : at - ds / 2, t = ((w % k.turn) + k.turn) % k.turn;
    const lap = (horizontal ? i > 0 : i < n - 1) ? 0.8 : 0;          // overlap the neighbour, but never spill past the edge
    if (horizontal) g.drawImage(k.c, 0, t, k.c.width, ds, a0, c + u1, len, u0 - u1 + lap);
    else g.drawImage(k.c, t, 0, ds, k.c.height, c - u0, a0, u0 - u1 + lap, len);
  }
  const gr = horizontal ? g.createLinearGradient(0, c - R, 0, c + R) : g.createLinearGradient(c - R, 0, c + R, 0);
  for (const [o, col] of [[0, 'rgba(0,0,0,.34)'], [0.14, 'rgba(0,0,0,.06)'], [0.3, 'rgba(255,255,255,.34)'], [0.46, 'rgba(255,255,255,.04)'], [0.8, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,.6)']]) gr.addColorStop(o, col);
  g.fillStyle = gr;
  horizontal ? g.fillRect(a0, c - R, len, 2 * R) : g.fillRect(c - R, a0, 2 * R, len);
}
/* An end knob drawn once and reused every frame; `ox, oy` is where its base sits in the bitmap. */
function knobSprite(len, dia, horizontal, dir, kb, rng) {
  const m = 4, c = horizontal ? layerCanvas(len + 2 * m, dia + 2 * m) : layerCanvas(dia + 2 * m, len + 2 * m);
  const ox = horizontal ? (dir > 0 ? m : m + len) : c.width / 2, oy = horizontal ? c.height / 2 : (dir > 0 ? m : m + len);
  knob(c.getContext('2d'), ox, oy, len, dia, horizontal, dir, kb, rng);
  return { c, ox, oy };
}
/* Only the shadow of a rectangle: the rectangle itself is parked far off the canvas. Canvas shadow
   offsets ignore the transform, so the current scale k is passed in. */
function dropShadow(g, x, y, w, h, k, dx, dy, blur, a) {
  const off = 2e4;
  g.save(); g.shadowColor = `rgba(24,17,11,${a})`; g.shadowOffsetX = (dx + off) * k; g.shadowOffsetY = dy * k; g.shadowBlur = blur * k; g.fillStyle = '#000';
  g.fillRect(x - off, y, w, h); g.restore();
}
/* Diameter of what is still rolled: the rod plus `rest` length of scroll of thickness tau. */
const rollDia = (rod, rest, tau) => Math.sqrt(rod * rod + 4 * Math.max(0, rest) * tau / Math.PI);

/* A silk-wrapped rod seen from the front. */
function silkRod(len, dia, pat, horizontal) {
  const c = horizontal ? layerCanvas(len, dia) : layerCanvas(dia, len), g = c.getContext('2d');
  g.fillStyle = pat; g.fillRect(0, 0, c.width, c.height);
  const gr = horizontal ? g.createLinearGradient(0, 0, 0, dia) : g.createLinearGradient(0, 0, dia, 0);
  for (const [o, col] of [[0, 'rgba(0,0,0,.22)'], [0.28, 'rgba(255,255,255,.4)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.5)']]) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  return c;
}
function stamp(g, img, x, y, rot = 0) {
  g.save(); g.globalCompositeOperation = 'multiply'; g.translate(x + img.width / 2, y + img.height / 2); g.rotate(rot); g.drawImage(img, -img.width / 2, -img.height / 2); g.restore();
}
const lining = (rng, s) => (g, w, h) => paperRect(g, 0, 0, w, h, [226, 217, 198], rng, s);

/*
 * opts: { format: 'li'|'juan', silk, knob, title, poem, font, seal: {text, style, shape}, paperBase,
 *         paperLabel, strokes, seed }
 * A mount is { kind, w, h, s, scene(w, h), from, to, box(t), draw(g, t, k, sway) }: `t` runs from 0
 * (rolled up) to 1 (open), `k` is the scale already set on the context, `sway` moves the ribbons.
 */
function mountScroll(paint, opts) {
  const silk = SILKS.find(s => s.id === opts.silk) || SILKS[0];
  const kb = KNOBS.find(k => k.id === opts.knob) || KNOBS[0];
  return opts.format === 'juan' ? mountHandscroll(paint, opts, silk, kb) : mountHanging(paint, opts, silk, kb);
}
/* The whole object on its own background, for saving. */
function mountImage(m) {
  const c = m.scene(m.w, m.h), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  m.draw(g, 1, 1, null);
  return c;
}
const TITLE_MAX = 8;
/* Length of the 引首, in painting heights: long enough for large characters. */
const introLen = title => clamp([...(title || '墨池清韵')].slice(0, TITLE_MAX).length * 0.36, 0.95, 2);
/* Pixels a saved mount would take, to keep it inside what the device's canvas can hold. */
function mountPixels(P, Ph, opts) {
  if (opts.format === 'juan') return (P + Ph * (2.6 + introLen(opts.title))) * Ph * 1.7;
  const B = P * 1.23; return B * 1.46 * (B * 1.4 + Ph + P * (opts.poem ? 0.37 : 0.08));
}

function mountHanging(paint, opts, silk, kb) {
  const P = paint.width, Ph = paint.height, s = P / 900, rng = mulberry32((opts.seed ^ 7) >>> 0);
  const m1 = Math.round(P * 0.04), sb = Math.round(P * 0.075), B = P + 2 * (m1 + sb);
  const hs = opts.poem ? Math.round(P * 0.26) : 0, gap = hs ? Math.round(m1 * 0.8) : 0;
  const th = Math.round(B * 0.6), dh = Math.round(B * 0.33), fh = Ph + 2 * m1 + hs + gap, bodyH = th + fh + dh;
  const rod = Math.round(B * 0.046), kl = Math.round(B * 0.062), kd = Math.round(rod * 1.3), tau = B * 0.0014;
  const padX = Math.round(B * 0.16) + kl, top = Math.round(B * 0.27), bottom = Math.round(B * 0.15);
  const w = B + 2 * padX, h = top + bodyH + rod + bottom, x0 = padX, y0 = top;
  const inner = light(silk.c, 0.3), fam = (FONTS[opts.font] || FONTS.xing).css;
  const paper = opts.paperBase && opts.paperBase[0] > 200 && opts.paperBase[1] > 180 ? opts.paperBase : [240, 233, 218];

  // the mounted sheet
  const body = layerCanvas(B, bodyH), g = body.getContext('2d');
  const pat = silkPattern(g, silk.c, s), patIn = silkPattern(g, inner, s * 0.8);
  silkRect(g, 0, 0, B, bodyH, pat, silk.c, true);
  const fx = sb, fy = th, fw = P + 2 * m1;
  silkRect(g, fx, fy, fw, fh, patIn, inner, true);
  g.strokeStyle = rgba(dark(silk.c, 0.4), 0.35); g.lineWidth = Math.max(1, s);
  g.strokeRect(fx + 0.5, fy + 0.5, fw - 1, fh - 1);
  if (hs) {                                                             // 诗堂: the title, read from the right
    const px = fx + m1, py = fy + m1, t = [...(opts.title || '墨池清韵')].slice(0, TITLE_MAX), n = t.length;
    paperRect(g, px, py, P, hs, paper, rng, s);
    const fs = Math.min(hs * 0.66, P * 0.74 / n), adv = Math.min(fs * 1.16, P * 0.76 / n), x1 = px + P / 2 + adv * n / 2 + P * 0.03;
    t.forEach((ch, i) => inkText(g, ch, x1 - adv * (i + 0.5), py + hs * 0.51, fs, fam));
    const small = hs * 0.085, sx = Math.max(px + P * 0.055, x1 - adv * n - P * 0.07);
    [...colophonDate()].forEach((ch, i) => inkText(g, ch, sx, py + hs * 0.13 + i * small * 1.12, small, fam));
    const si = sealImage(opts.seal.text, opts.seal.style, opts.seal.shape, 5, hs * 0.13);
    stamp(g, si, sx - si.width / 2, py + hs * 0.13 + ([...colophonDate()].length + 0.1) * small * 1.12);
    g.strokeStyle = 'rgba(40,30,20,.22)'; g.strokeRect(px + 0.5, py + 0.5, P - 1, hs - 1);
  }
  const ix = fx + m1, iy = fy + m1 + hs + gap;
  g.drawImage(paint, ix, iy);
  g.strokeStyle = 'rgba(40,30,20,.28)'; g.strokeRect(ix + 0.5, iy + 0.5, P - 1, Ph - 1);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, Math.max(1, s), bodyH);
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(B - Math.max(1, s), 0, Math.max(1, s), bodyH);

  // nail and cord
  const hang = layerCanvas(B, top), b = hang.getContext('2d'), nailY = top * 0.3, cw = Math.max(1.5, B * 0.0035), ex = [B * 0.27, B * 0.73], ey = top - B * 0.01;
  const cord = () => { for (const e of ex) { b.beginPath(); b.moveTo(e, ey); b.quadraticCurveTo((e + B / 2) / 2, (ey + nailY) / 2 + B * 0.01, B / 2, nailY); b.stroke(); } };
  b.lineCap = 'round'; b.save(); b.shadowColor = 'rgba(40,30,20,.35)'; b.shadowBlur = 4 * s; b.shadowOffsetX = 3 * s; b.shadowOffsetY = 5 * s;
  b.strokeStyle = 'rgb(74,54,38)'; b.lineWidth = cw; cord(); b.restore();
  b.strokeStyle = 'rgba(170,140,98,.6)'; b.lineWidth = cw * 0.35; b.setLineDash([cw * 1.2, cw * 1.6]); cord(); b.setLineDash([]);
  const ng = b.createRadialGradient(B / 2 - cw, nailY - cw, 0, B / 2, nailY, cw * 3); ng.addColorStop(0, '#d8d2c4'); ng.addColorStop(1, '#4a4236');
  b.fillStyle = ng; b.beginPath(); b.arc(B / 2, nailY, cw * 2.6, 0, TAU); b.fill();

  // 天杆: a flat half-round strip inside the silk, with brass eyes for the cord
  const tr = Math.round(B * 0.02), rodTop = silkRod(B, tr, pat, true), rt = rodTop.getContext('2d');
  for (const e of ex) { const eg = rt.createRadialGradient(e - cw * 0.5, tr * 0.4, 0, e, tr * 0.5, cw * 1.9); eg.addColorStop(0, '#f2dfae'); eg.addColorStop(1, '#7c6232'); rt.fillStyle = eg; rt.beginPath(); rt.arc(e, tr * 0.5, cw * 1.8, 0, TAU); rt.fill(); }

  // 惊燕: two ribbons hanging free
  const je = Math.round(B * 0.024), jl = Math.round(th * 0.93), rib = layerCanvas(je, jl), rg = rib.getContext('2d');
  rg.fillStyle = silkPattern(rg, inner, s * 0.55); rg.fillRect(0, 0, je, jl);
  rg.strokeStyle = rgba(dark(inner, 0.38), 0.5); rg.lineWidth = Math.max(1, s * 0.8);
  rg.strokeRect(je * 0.16, -4, je * 0.68, jl + 4 - je * 0.16);
  rg.fillStyle = rgba(dark(silk.c, 0.25)); rg.fillRect(0, jl - Math.max(2, 3 * s), je, Math.max(2, 3 * s));
  const ribX = [B * 0.36 - je / 2, B * 0.64 - je / 2];

  // what the roll shows as it turns
  const T = Math.max(24, Math.round(86 * s)), silkSkin = rollSkin(B, T * 3, true, (q, a, c) => { q.fillStyle = pat; q.fillRect(0, 0, a, c); }), back = rollSkin(B, Math.round(B * 0.3), true, lining(rng, s));
  const skin = m => m < th * 0.5 || m > bodyH ? [silkSkin, m] : [back, m];
  const knobs = [knobSprite(kl, kd, true, -1, kb, rng), knobSprite(kl, kd, true, 1, kb, rng)];

  return {
    kind: 'li', w, h, s, scene: (a, c, q = s) => wallScene(a, c, q, opts.seed), from: tr, to: bodyH, axis: 'y', reach: bodyH, x0, y0, B,
    at(t) { const pos = tr + (bodyH - tr) * t; return { pos, R: rollDia(rod, bodyH - pos, tau) / 2 }; },
    draw(c, t, k, sway) {
      const { pos, R } = this.at(t), cy = y0 + pos + R * 0.15;
      c.drawImage(hang, x0, 0);
      dropShadow(c, x0, y0, B, pos, k, B * 0.012, B * 0.018, B * 0.03, 0.42);
      c.drawImage(body, 0, 0, B, pos, x0, y0, B, pos);
      // ribbons: drawn in slices so they can bend; a slightly offset shade lifts them off the silk
      const m = 16, vis = Math.min(jl, pos);
      for (let pass = 0; pass < 2; pass++) ribX.forEach((rx, r) => {
        for (let i = 0; i < m; i++) {
          const a = jl * i / m, z = Math.min(jl / m, vis - a); if (z <= 0) break;
          const f = (a + z / 2) / jl, off = sway ? sway.a * Math.pow(f, 1.7) * Math.sin(sway.p - f * 1.5 + r * 0.8) : 0;
          if (pass) c.drawImage(rib, 0, a, je, z, x0 + rx + off, y0 + a, je, z + 0.6);
          else { c.fillStyle = 'rgba(30,22,14,.2)'; c.fillRect(x0 + rx + off * 1.25 + 3 * s, y0 + a + 3 * s, je, z + 0.6); }
        }
      });
      // the sheet curves away into the roll
      const cg = c.createLinearGradient(0, cy - R * 2.6, 0, cy - R * 0.6); cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(1, 'rgba(0,0,0,.26)');
      c.fillStyle = cg; c.fillRect(x0, Math.max(y0, cy - R * 2.6), B, Math.min(R * 2, pos));
      dropShadow(c, x0 - kl * 0.8, cy - R * 0.7, B + kl * 1.6, R * 1.5, k, B * 0.01, B * 0.022, B * 0.028, 0.45);
      for (const [q, x] of [[knobs[0], x0 + 1], [knobs[1], x0 + B - 1]]) c.drawImage(q.c, x - q.ox, cy - q.oy);
      drawRoll(c, true, x0, B, cy, R, pos, skin);
      c.drawImage(rodTop, x0 - B * 0.004, y0 - tr * 0.5, B * 1.008, tr);
    },
  };
}

function mountHandscroll(paint, opts, silk, kb) {
  const P = paint.width, Ph = paint.height, s = Ph / 600, rng = mulberry32((opts.seed ^ 11) >>> 0);
  const eb = Math.round(Ph * 0.045), Hb = Ph + 2 * eb;
  const L1 = Math.round(Ph * 0.46), gw = Math.round(Ph * 0.07), L2 = Math.round(Ph * introLen(opts.title)), L3 = Math.round(Ph * 0.85);
  const Lb = L1 + gw + L2 + gw + P + gw + L3, rod = Math.round(Ph * 0.075), tau = Ph * 0.0042;
  const kl = Math.round(Ph * 0.06), kd = Math.round(rod * 1.25), ts = Math.round(Ph * 0.03);
  const padL = Math.round(Ph * 0.3), padR = Math.round(Ph * 0.75), padY = Math.round(Ph * 0.24) + kl;
  const w = padL + Lb + ts + padR, h = padY * 2 + Hb, xL = padL, xR = xL + Lb, y0 = padY;   // the right end is the start
  const inner = light(silk.c, 0.3), fam = (FONTS[opts.font] || FONTS.xing).css, title = opts.title || '墨池清韵';
  const paper = opts.paperBase && opts.paperBase[0] > 200 && opts.paperBase[1] > 180 ? opts.paperBase : [240, 233, 218];

  const body = layerCanvas(Lb, Hb), g = body.getContext('2d');
  const pat = silkPattern(g, silk.c, s), patIn = silkPattern(g, inner, s * 0.8);
  silkRect(g, 0, 0, Lb, Hb, pat, silk.c, false);
  let x = Lb; const seams = [];
  const section = (len, fn) => { x -= len; fn(x, len); seams.push(x); };
  const strip = (sx, l) => silkRect(g, sx, eb, l, Ph, patIn, inner, false);
  section(L1, () => {});                                                // 天头: the silk itself
  section(gw, strip);                                                   // 隔水
  section(L2, (sx, l) => {                                              // 引首
    paperRect(g, sx, eb, l, Ph, paper, rng, s);
    const t = [...title].slice(0, TITLE_MAX), n = t.length, fs = Math.min(Ph * 0.4, l * 0.8 / n), adv = l * 0.84 / n;
    t.forEach((ch, i) => inkText(g, ch, sx + l * 0.91 - adv * (i + 0.5), eb + Ph * 0.47, fs, fam));
    const si = sealImage(opts.seal.text, opts.seal.style, opts.seal.shape, 5, Ph * 0.11);
    stamp(g, si, sx + l * 0.055, eb + Ph * 0.8 - si.height);
  });
  section(gw, strip);
  const px = x - P;
  section(P, sx => {                                                    // 画心
    g.drawImage(paint, sx, eb);
    g.strokeStyle = 'rgba(40,30,20,.3)'; g.lineWidth = Math.max(1, s); g.strokeRect(sx + 0.5, eb + 0.5, P - 1, Ph - 1);
  });
  section(gw, strip);
  section(L3, (sx, l) => {                                              // 拖尾 colophon
    paperRect(g, sx, eb, l, Ph, paper, rng, s);
    const fs = Ph * 0.06, date = `${colophonDate()}记于墨池`;
    const cols = [title, `${opts.paperLabel || '宣纸'}上作凡${cnNum(opts.strokes || 1)}笔`, date];
    cols.forEach((col, ci) => [...col].forEach((ch, i) => inkText(g, ch, sx + l * 0.78 - ci * fs * 1.7, eb + Ph * 0.12 + i * fs * 1.08, fs, fam)));
    const si = sealImage(opts.seal.text, opts.seal.style, opts.seal.shape, 9, Ph * 0.09);
    stamp(g, si, sx + l * 0.78 - 2 * fs * 1.7 - si.width / 2, eb + Ph * 0.12 + ([...date].length + 0.1) * fs * 1.08);
  });
  g.fillStyle = 'rgba(0,0,0,.09)'; for (const q of seams.slice(0, -1)) g.fillRect(q, eb, Math.max(1, s), Ph);
  // 骑缝章: seals set across both edges of the painting, so it cannot be cut out unnoticed
  const s1 = sealImage(opts.seal.text, 'zhu', 'round', 21, Ph * 0.075), s2 = sealImage(opts.seal.text, 'zhu', 'square', 23, Ph * 0.07);
  stamp(g, s1, px + P - s1.width / 2, eb + Ph * 0.075, 0.05); stamp(g, s2, px - s2.width / 2, eb + Ph * 0.84, -0.03);

  // 天杆 with its ribbon and jade clasp lying on the desk
  const head = layerCanvas(ts + padR, h), hc = head.getContext('2d'), rod1 = silkRod(Hb * 1.012, ts, pat, false);
  const ry = y0 + Hb * 0.5, rw = Math.max(4, Ph * 0.034), rx1 = ts + padR * 0.62;
  const path = o => { hc.beginPath(); hc.moveTo(ts * 0.5, ry + o); hc.bezierCurveTo(ts + padR * 0.25, ry - Ph * 0.12 + o, ts + padR * 0.2, ry + Ph * 0.28 + o, rx1, ry + Ph * 0.22 + o); hc.stroke(); };
  hc.save(); hc.shadowColor = 'rgba(0,0,0,.45)'; hc.shadowBlur = 7 * s; hc.shadowOffsetX = 3 * s; hc.shadowOffsetY = 4 * s; hc.lineCap = 'round';
  hc.strokeStyle = rgba(dark(silk.c, 0.2)); hc.lineWidth = rw; path(0);
  const jx = rx1 + Ph * 0.04, jy = ry + Ph * 0.22, jr = Ph * 0.045, jg = hc.createLinearGradient(jx - jr, jy - jr, jx + jr, jy + jr);
  jg.addColorStop(0, '#eef2e2'); jg.addColorStop(0.5, '#bccab0'); jg.addColorStop(1, '#8a9a80');
  hc.fillStyle = jg; hc.beginPath(); hc.ellipse(jx, jy, jr * 1.25, jr * 0.62, -0.35, 0, TAU); hc.fill(); hc.restore();
  hc.lineCap = 'round'; hc.strokeStyle = rgba(light(silk.c, 0.25), 0.5); hc.lineWidth = rw * 0.3; path(-rw * 0.2);
  hc.strokeStyle = 'rgba(90,110,80,.35)'; hc.lineWidth = Math.max(1, s); hc.beginPath(); hc.ellipse(jx, jy, jr * 0.6, jr * 0.24, -0.35, 0, TAU); hc.stroke();
  hc.drawImage(rod1, 0, y0 - Hb * 0.006);

  // the back: brocade wrapper carrying the title slip, lining paper, then the end rod's pocket
  const R0 = rollDia(rod, Lb, tau) / 2, wrap = rollSkin(Hb, Math.max(L1 + R0 * 6, 64), false, (q, a, c) => {
    const br = [Math.round(silk.c[0] * 0.55 + 20), Math.round(silk.c[1] * 0.5 + 16), Math.round(silk.c[2] * 0.5 + 18)];
    q.fillStyle = silkPattern(q, br, s * 0.7); q.fillRect(0, 0, a, c);
    const sw = Ph * 0.092, sl = Hb * 0.56, sx = Math.PI * R0 - sw / 2, sy = Hb * 0.05, t = [...title].slice(0, TITLE_MAX);     // 题签, facing up when closed
    q.save(); q.shadowColor = 'rgba(0,0,0,.3)'; q.shadowBlur = 3 * s; q.shadowOffsetY = 1; q.fillStyle = 'rgb(240,232,212)'; q.fillRect(sx, sy, sw, sl); q.restore();
    q.strokeStyle = 'rgba(60,40,24,.6)'; q.lineWidth = Math.max(1, s * 0.8); q.strokeRect(sx + sw * 0.1, sy + sw * 0.1, sw * 0.8, sl - sw * 0.2);
    const fs = Math.min(sw * 0.7, sl * 0.72 / t.length), si = sealImage(opts.seal.text, opts.seal.style, opts.seal.shape, 13, sw * 0.42);
    t.forEach((ch, i) => inkText(q, ch, sx + sw / 2, sy + sl * 0.08 + fs * (0.5 + i * 1.12), fs, fam));
    stamp(q, si, sx + sw / 2 - si.width / 2, sy + sl * 0.93 - si.height);
  });
  const T = Math.max(24, Math.round(86 * s)), silkSkin = rollSkin(Hb, T * 3, false, (q, a, c) => { q.fillStyle = pat; q.fillRect(0, 0, a, c); }), back = rollSkin(Hb, Math.round(Ph * 0.6), false, lining(rng, s));
  const skin = m => m < L1 + R0 * 5 ? [wrap, m] : m > Lb ? [silkSkin, m] : [back, m];
  const knobs = [knobSprite(kl, kd, false, -1, kb, rng), knobSprite(kl, kd, false, 1, kb, rng)];

  return {
    kind: 'juan', w, h, s, scene: (a, c, q = s) => deskScene(a, c, q, opts.seed), from: 0, to: Lb, axis: 'x', reach: Lb, xL, xR, y0, Hb, Ph,
    at(t) { const pos = Lb * t; return { pos, R: rollDia(rod, Lb - pos, tau) / 2 }; },
    draw(c, t, k) {
      const { pos, R } = this.at(t), cx = xR - pos - R * 0.15;
      c.drawImage(head, xR, 0);
      if (pos > 1) {
        dropShadow(c, xR - pos, y0, pos, Hb, k, Ph * 0.008, Ph * 0.016, Ph * 0.024, 0.5);
        c.drawImage(body, Lb - pos, 0, pos, Hb, xR - pos, y0, pos, Hb);
        const cg = c.createLinearGradient(cx + R * 2.8, 0, cx + R * 0.6, 0); cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(1, 'rgba(0,0,0,.34)');
        c.fillStyle = cg; c.fillRect(cx, y0, Math.min(R * 2.8, xR - cx), Hb);
      }
      dropShadow(c, cx - R * 0.7, y0 - kl * 0.8, R * 1.6, Hb + kl * 1.6, k, R * 0.35, R * 0.4, R * 0.7, 0.6);
      for (const [q, y] of [[knobs[0], y0 + 1], [knobs[1], y0 + Hb - 1]]) c.drawImage(q.c, cx - q.ox, y - q.oy);
      drawRoll(c, false, y0, Hb, cx, R, pos, skin);
    },
  };
}
