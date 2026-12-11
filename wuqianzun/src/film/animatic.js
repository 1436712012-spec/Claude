// Caption-rhythm animatic for the fourth draft: the whole 3:00 laid out in time from SCRIPT.md.
// Every version of the archive is drawn in the language of whoever recorded it (media.js): the state's Bauhaus poster,
// the street's flat cartoon, the academy's HUD, the rumour's collage, the light, the escort's single line.
// The archive's own pieces (cards, the opening, the burn, the white page, the title and seals) are woodcut print.
// The woodcut witness shots are print-state placeholders with their slate, or real footage where it exists (11, 14, 15).
import { BATCHES, batchTime, landed, layout, LEAF, viewHalf } from './leaflet.js';
import { makeMedia } from './media.js';
import { schedule, rise, COLS, OLD_MAN, N as FIVE_THOUSAND } from './hour.js';
import { makeRetime } from './retime.js';

const D = __EDIT__;                        // the screen clock (the sixth draft's accelerated edit)
const O = __EDIT5__;                       // the choreography clock everything was animated on (the fifth draft)
const RT = makeRetime(D, O);
const CREDIT = __CREDIT__;
const q = new URLSearchParams(location.search);
const W = +q.get('w') || 1920, H = +q.get('h') || 804, S = H / 804;
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const ctx = cv.getContext('2d');
const COL = { paper: '#e8e0cf', ink: '#131211', spot: '#d94f1a' };
const FONT = '"Noto Serif SC", "WenQuanYi Zen Hei", serif';
const DRAW_FPS = 12;                       // the whole film is animated on twos

function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const hashStr = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => x * x * (3 - 2 * x);

// ---------- textures ----------
function paperTex() {
  const c = mk(W, H), g = c.getContext('2d'); const r = rng(11);
  g.fillStyle = COL.paper; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {                                   // slow mottling of the sheet
    const x = r() * W, y = r() * H, rad = (60 + 220 * r()) * S;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() < 0.5 ? 'rgba(120,108,88,0.035)' : 'rgba(255,252,244,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.lineCap = 'round';
  for (let i = 0; i < W * H / 140; i++) {                           // fibres
    const x = r() * W, y = r() * H, a = r() * Math.PI, l = (2 + 12 * r()) * S;
    g.strokeStyle = r() < 0.6 ? `rgba(110,98,80,${0.04 + 0.07 * r()})` : `rgba(255,255,250,${0.06 + 0.1 * r()})`;
    g.lineWidth = (0.5 + r()) * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  return c;
}
function inkTex() {
  const c = mk(W, H), g = c.getContext('2d'); const r = rng(12);
  g.fillStyle = COL.ink; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 300; k++) {                                   // the grain of the block
    const y0 = r() * H, ph = r() * 6.28, amp = (2 + 7 * r()) * S, fr = (0.0015 + 0.004 * r()) / S;
    g.strokeStyle = `rgba(58,54,48,${0.1 + 0.2 * r()})`; g.lineWidth = (0.6 + 1.2 * r()) * S; g.beginPath();
    for (let x = 0; x <= W; x += 12) { const y = y0 + amp * Math.sin(x * fr + ph) + amp * 0.4 * Math.sin(x * fr * 3.1 + ph * 2); x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  for (let k = 0; k < 2200; k++) {                                  // where the paper bit through thin ink
    g.fillStyle = `rgba(232,224,207,${0.08 + 0.4 * r()})`; const w = (0.8 + 2.6 * r()) * S; g.fillRect(r() * W, r() * H, w, w * (0.4 + 0.5 * r()));
  }
  return c;
}
function hatchTex() {                                               // the grey state: a second, finer cut of diagonal lines
  const c = mk(W, H), g = c.getContext('2d'); const r = rng(13);
  g.drawImage(PAPER, 0, 0);
  g.strokeStyle = 'rgba(19,18,17,0.42)'; g.lineWidth = 1.6 * S;
  for (let d = -H; d < W; d += 7 * S) { g.beginPath(); for (let y = 0; y <= H; y += 24 * S) { const x = d + y + (r() - 0.5) * 1.2 * S; y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  g.strokeStyle = 'rgba(19,18,17,0.22)';
  for (let d = 0; d < W + H; d += 11 * S) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d - H, H); g.stroke(); }
  return c;
}
let PAPER, INK, HATCH;

// ---------- carved and printed type ----------
const cache = new Map();
// text cut into a block: chips are knocked out of the strokes; an outline in the other colour keeps it legible on any ground
function glyphs(str, px, weight, fill, outline = null, spacing = 0.08) {
  const key = [str, px, weight, fill, outline, spacing].join('|');
  if (cache.has(key)) return cache.get(key);
  const font = `${weight} ${px}px ${FONT}`;
  const m = mk(4, 4).getContext('2d'); m.font = font; m.letterSpacing = `${spacing}em`;
  const ow = outline ? px * 0.14 : 0;
  const w = m.measureText(str).width + px * 0.4 + ow * 2, h = px * 1.6;
  const c = mk(w, h), g = c.getContext('2d');
  g.font = font; g.letterSpacing = `${spacing}em`; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (outline) { g.strokeStyle = outline; g.lineWidth = ow * 2; g.strokeText(str, px * 0.2 + ow, h / 2); }
  g.fillStyle = fill; g.fillText(str, px * 0.2 + ow, h / 2);
  const r = rng(hashStr(key));
  g.globalCompositeOperation = 'source-atop';                        // knife chips: specks of the other colour inside the strokes
  g.fillStyle = outline || (fill === COL.paper ? COL.ink : COL.paper);
  for (let i = 0, n = Math.round(w * h / 380); i < n; i++) { const s = (0.5 + 1.5 * r()) * px / 48; g.globalAlpha = 0.35 + 0.6 * r(); g.fillRect(r() * w, r() * h, s, s * (0.5 + r())); }
  g.globalAlpha = 1;
  cache.set(key, c); return c;
}
// draw centred; reveal < 1 cuts it in from the left behind a ragged knife edge
function text(str, cx, cy, px, weight, fill, { outline = null, reveal = 1, spacing = 0.08, align = 'center' } = {}) {
  if (reveal <= 0) return;
  const c = glyphs(str, px, weight, fill, outline, spacing);
  const x0 = align === 'center' ? cx - c.width / 2 : cx, y0 = cy - c.height / 2;
  if (reveal >= 1) { ctx.drawImage(c, x0, y0); return; }
  const r = rng(hashStr(str)), rx = c.width * reveal;
  ctx.save(); ctx.beginPath(); ctx.moveTo(x0, y0);
  for (let i = 0; i <= 8; i++) ctx.lineTo(x0 + rx + (r() - 0.5) * px * 0.3, y0 + c.height * i / 8);
  ctx.lineTo(x0, y0 + c.height); ctx.closePath(); ctx.clip(); ctx.drawImage(c, x0, y0); ctx.restore();
  ctx.fillStyle = fill; for (let i = 0; i < 5; i++) ctx.fillRect(x0 + rx + r() * px * 0.35, y0 + c.height * (0.25 + 0.5 * r()), 2.2 * S, 1.6 * S);
}
const carveDur = (str) => Math.min(1.8, 0.09 * [...str].length + 0.2);

// ---------- blocks and seals ----------
function blockPath(x, y, w, h, seed, j = 3) {
  const r = rng(seed); ctx.beginPath();
  const side = (ax, ay, bx, by, n) => { for (let i = 0; i < n; i++) { const k = i / n; ctx.lineTo(lerp(ax, bx, k) + (r() - 0.5) * j * S, lerp(ay, by, k) + (r() - 0.5) * j * S); } };
  ctx.moveTo(x, y); side(x, y, x + w, y, 24); side(x + w, y, x + w, y + h, 12); side(x + w, y + h, x, y + h, 24); side(x, y + h, x, y, 12); ctx.closePath();
}
function inkBlock(x, y, w, h, seed, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; blockPath(x, y, w, h, seed); ctx.clip(); ctx.drawImage(INK, 0, 0); ctx.restore();
}
function seal(x, y, colour, pressK = 1) {                            // 重建 · credit ; colour = ink at the head, spot at the tail
  const label = CREDIT ? `重建 · ${CREDIT}` : '重建';
  const g = glyphs(label, 24 * S, 700, COL.paper, null, 0.04);
  const w = g.width + 18 * S, h = 52 * S, k = pressK;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.globalAlpha = k > 1 ? 0.75 : 1;
  ctx.fillStyle = colour; blockPath(-w, -h, w, h, 77, 2.4); ctx.fill();
  ctx.drawImage(g, -w + (w - g.width) / 2, -h + (h - g.height) / 2); ctx.restore();
  return w;
}
function smallSeal(x, y, chars, colour) {                            // a square seal, characters stacked
  const s = 64 * S; ctx.fillStyle = colour; blockPath(x - s, y - s, s, s, 91, 2); ctx.fill();
  [...chars].forEach((ch, i) => text(ch, x - s / 2, y - s + s * (0.29 + 0.43 * i), 25 * S, 900, COL.paper, { spacing: 0 }));
}

// ---------- placeholders ----------
function lines(colour, alpha, seed, horizon = 0.56) {               // a carved ground running to the horizon
  const r = rng(seed); ctx.strokeStyle = colour; ctx.globalAlpha = alpha;
  for (let k = 1; k < 40; k++) {
    const y = H * horizon + H * (1 - horizon) * Math.pow(k / 40, 1.8);
    ctx.lineWidth = (0.6 + 2.2 * k / 40) * S; ctx.beginPath();
    for (let x = -20; x < W; x += (40 + 160 * r()) * S) { const l = (20 + 140 * r()) * S; ctx.moveTo(x, y + (r() - 0.5) * 2 * S); ctx.lineTo(x + l, y + (r() - 0.5) * 2 * S); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function ground(state, seed) {
  if (state === '墨' || state === '黑') { ctx.drawImage(INK, 0, 0); if (state === '墨') lines(COL.paper, 0.6, seed); }
  else if (state === '灰') { ctx.drawImage(HATCH, 0, 0); lines(COL.ink, 0.55, seed); }
  else { ctx.drawImage(PAPER, 0, 0); if (state === '纸') lines(COL.ink, 0.5, seed); }
}
function slate(s, dark) {                                           // animatic annotation, not part of the film
  ctx.fillStyle = dark ? 'rgba(205,196,178,0.55)' : 'rgba(50,46,40,0.55)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.letterSpacing = '0px';
  ctx.font = `700 ${22 * S}px ${FONT}`; ctx.fillText(`${s.id}   ${s.lens}`, 30 * S, 24 * S);
  ctx.font = `400 ${19 * S}px ${FONT}`;
  let line = '', y = 58 * S, n = 0;
  for (const ch of s.what.replace(/\*\*/g, '')) {
    if (ctx.measureText(line + ch).width > 1180 * S) { ctx.fillText(line, 30 * S, y); y += 27 * S; line = ''; if (++n === 3) { line = '…'; break; } }
    line += ch;
  }
  if (line) ctx.fillText(line, 30 * S, y);
}

// ---------- designed pieces ----------
const parseCard = (str) => { const [head, source = ''] = str.split('｜'); const [n, title = ''] = head.split(' · '); return { n, title, source }; };
function card(n, title, u, source) {
  ctx.drawImage(PAPER, 0, 0);
  const bw = 620 * S, bh = 380 * S, x = (W - bw) / 2, y = (H - bh) / 2 - 22 * S, first = u < 1 / DRAW_FPS + 1e-3;
  inkBlock(x, y, bw, bh, hashStr(n), first ? 0.72 : 1);
  text(n, W / 2, y + bh * 0.25, 34 * S, 700, COL.paper);
  text(title, W / 2, y + bh * 0.6, 124 * S, 900, COL.paper, { spacing: 0.12 });
  if (source && u >= 0.35) text(source, W / 2, y + bh + 48 * S, 26 * S, 700, COL.ink, { reveal: (u - 0.35) / Math.min(0.9, carveDur(source)) });   // the provenance, cut after the title
}

// sixth draft: a version is no longer a page to read but a block slammed onto the archive, six frames long.
// Drawing one lands oversize, tilted and not yet fully inked; drawings two and three are the print. Its source moves
// to the running head over the pictures that follow.
function stamp(n, title, k) {
  ctx.drawImage(PAPER, 0, 0);
  const bw = 620 * S, bh = 380 * S, sc = k === 0 ? 1.16 : 1, rot = k === 0 ? -0.04 : -0.012 + (hashStr(n) % 7 - 3) * 0.002;
  ctx.save(); ctx.translate(W / 2, H / 2 - 12 * S); ctx.rotate(rot); ctx.scale(sc, sc);
  ctx.save(); ctx.globalAlpha = k === 0 ? 0.72 : 1; blockPath(-bw / 2, -bh / 2, bw, bh, hashStr(n)); ctx.clip(); ctx.drawImage(INK, -W / 2, -H / 2); ctx.restore();
  text(n, 0, -bh / 2 + bh * 0.25, 34 * S, 700, COL.paper);
  text(title, 0, -bh / 2 + bh * 0.6, 124 * S, 900, COL.paper, { spacing: 0.12 });
  ctx.restore();
}
// the archive's running head: which version this is, and who recorded it
function runningHead(c, light, pos) {
  const k = parseCard(c.text), head = (k.title ? `${k.n} · ${k.title}` : k.n) + (k.source ? `　${k.source}` : '');
  const fill = light ? COL.ink : COL.paper, outline = light ? COL.paper : COL.ink, px = 19 * S;
  const g = glyphs(head, px, 700, fill, outline, 0.12);
  const x = pos.right ? W - 44 * S - g.width : 44 * S, y = (pos.y || 40) * S;
  ctx.save(); ctx.globalAlpha = 0.88; ctx.drawImage(g, x, y - g.height / 2);
  ctx.fillStyle = fill; ctx.fillRect(x + 4 * S, y + g.height * 0.36, g.width - 8 * S, 1.2 * S); ctx.restore();   // the rule under a page head
}

let OPENING = null;
function opening(t, tN) {                                         // t on the choreography clock, tN on the screen's
  const line = OPENING;
  const k = ease(clamp((t - 4.8) / 0.6));                          // the black closes in to a block on a page
  if (k <= 0) ctx.drawImage(INK, 0, 0); else ctx.drawImage(PAPER, 0, 0);
  const bw = lerp(W, 1060 * S, k), bh = lerp(H, 400 * S, k), x = (W - bw) / 2, y = (H - bh) / 2;
  if (k > 0) inkBlock(x, y, bw, bh, 5);
  if (line && tN >= line.a) {
    const px = lerp(54, 40, k) * S;
    text(line.text, W / 2, H / 2, px, 700, COL.paper, { reveal: (tN - line.a) / carveDur(line.text) });
  }
  if (t >= 5.8) seal(x + bw - 4 * S, y + bh + 68 * S, COL.ink, t < 5.8 + 1 / DRAW_FPS + 1e-3 ? 1.08 : 1);
}

let CELLS = null;

function sunPush(u, dur) {                                          // 25: the small ring in the middle of the sky, brightening
  ctx.drawImage(INK, 0, 0);
  const k = clamp(u / dur), cx = W / 2, cy = H * 0.44, rad = lerp(7, 46, k * k) * S;
  ctx.strokeStyle = COL.paper; ctx.lineWidth = lerp(2.5, 9, k) * S; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
  const r = rng(41), n = Math.round(lerp(6, 90, k));
  ctx.lineWidth = 1.6 * S;
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, a0 = rad * (1.3 + r() * 0.4), a1 = a0 + (10 + 120 * r() * k) * S; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * a0, cy + Math.sin(a) * a0); ctx.lineTo(cx + Math.cos(a) * a1, cy + Math.sin(a) * a1); ctx.stroke(); }
}
function burst(u) {                                                 // 26: the ring bursts; radial cuts eat the block; the ink is gone
  ctx.drawImage(INK, 0, 0);
  const k = clamp(u / 0.5), cx = W / 2, cy = H * 0.44, R = Math.hypot(W, H);
  ctx.save(); ctx.beginPath();
  const r = rng(43), n = 72;
  for (let i = 0; i < n; i++) {
    const a = (i + r() * 0.5) / n * Math.PI * 2, wdt = lerp(0.01, Math.PI * 2 / n * 1.2, k * k), len = R * clamp(k * 1.6 + r() * 0.3);
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - wdt) * len, cy + Math.sin(a - wdt) * len); ctx.lineTo(cx + Math.cos(a + wdt) * len, cy + Math.sin(a + wdt) * len); ctx.closePath();
  }
  ctx.arc(cx, cy, 46 * S + R * k * k, 0, Math.PI * 2);
  ctx.clip(); ctx.drawImage(PAPER, 0, 0); ctx.restore();
  if (k >= 1) ctx.drawImage(PAPER, 0, 0);
}

const FOOTAGE = new Set(__FOOTAGE__);       // shots with a ray-marched render: their frames replace the placeholder
async function footImg(id, u) {
  const i = Math.floor(u * 24 + 1e-3) + 1, img = new Image();
  img.src = __FINAL__ ? `final_foot/${id}/${String(i).padStart(4, '0')}.png` : `anim_foot/${id}/${String(i).padStart(4, '0')}.jpg`;
  try { await img.decode(); return img; } catch { return null; }
}
const drawImg = (img) => ctx.drawImage(img, 0, 0, W, H);


// ---------- 36: chips off the knife ----------
function knifeChips(u, x) {
  const r = rng(360);
  ctx.fillStyle = COL.paper;
  for (let i = 0; i < 160; i++) {
    const born = r() * 3, y0 = r() * H, vx = -(120 + 260 * r()) * S, vy = -(60 + 220 * r()) * S, life = 0.35 + 0.4 * r(), sz = (2 + 4 * r()) * S, spin = r() * 6;
    const dt = u - born; if (dt < 0 || dt > life) continue;
    const px = born / 3 * W + vx * dt, py = y0 + vy * dt + 900 * S * dt * dt;
    ctx.save(); ctx.translate(px, py); ctx.rotate(spin + dt * 14); ctx.globalAlpha = 1 - dt / life; ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2); ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---------- 37: the five thousand rise into the night sky and settle as the points of the title ----------
const TB = () => { const bw = 900 * S, bh = 360 * S; return { bw, bh, x: (W - bw) / 2, y: (H - bh) / 2 - 40 * S }; };
const STAR_Y = () => TB().y + 46 * S;
let TITLE = null;
function buildTitle() {
  const { y, bh } = TB(), g = glyphs('五千尊', 150 * S, 900, COL.paper, null, 0.3);
  const gx = W / 2 - g.width / 2, gy = y + bh / 2 - g.height / 2, a = g.getContext('2d').getImageData(0, 0, g.width, g.height).data;
  const sample = (step) => { const c = []; for (let yy = 0; yy < g.height; yy += step) for (let xx = 0; xx < g.width; xx += step) if (a[(Math.floor(yy) * g.width + Math.floor(xx)) * 4 + 3] > 140) c.push([gx + xx, gy + yy]); return c; };
  let step = 1; while (sample(step * 1.05).length >= FIVE_THOUSAND) step *= 1.05;
  const cand = sample(step), r = rng(37);
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
  const tgt = cand.slice(0, FIVE_THOUSAND).sort((p, q) => p[0] - q[0]);
  const src = [...Array(FIVE_THOUSAND).keys()].sort((p, q) => (p % COLS) - (q % COLS) || p - q);   // the formation, column by column
  const T = new Float32Array(FIVE_THOUSAND * 2); src.forEach((k, rank) => { T[2 * k] = tgt[rank][0]; T[2 * k + 1] = tgt[rank][1]; });
  // the old man's point goes to the heart of 尊; whoever held that place takes his
  const hx = gx + g.width * 0.79, hy = gy + g.height * 0.5; let best = 0, bd = 1e9;
  for (let k = 0; k < FIVE_THOUSAND; k++) { const dd = (T[2 * k] - hx) ** 2 + (T[2 * k + 1] - hy) ** 2; if (dd < bd) { bd = dd; best = k; } }
  [T[2 * best], T[2 * OLD_MAN]] = [T[2 * OLD_MAN], T[2 * best]]; [T[2 * best + 1], T[2 * OLD_MAN + 1]] = [T[2 * OLD_MAN + 1], T[2 * best + 1]];
  TITLE = { T, R: [...Array(FIVE_THOUSAND).keys()].map(rise) };
}
function titleRise(u, dur) {
  const { bw, bh, x, y } = TB(), shrink = ease(clamp((u - 2.5) / 0.6));
  if (shrink <= 0) ctx.drawImage(INK, 0, 0);
  else { ctx.drawImage(HATCH, 0, 0); inkBlock(lerp(-10 * S, x, shrink), lerp(-10 * S, y, shrink), lerp(W + 20 * S, bw, shrink), lerp(H + 20 * S, bh, shrink), 37); }
  ctx.fillStyle = COL.paper; ctx.beginPath(); ctx.arc(W / 2, STAR_Y(), 3.5 * S, 0, Math.PI * 2); ctx.fill();   // the star the camera tilted up to: the sun
  const fill = clamp((u - 2.15) / 0.35);
  if (fill > 0) { ctx.globalAlpha = fill; text('五千尊', W / 2, y + bh / 2, 150 * S, 900, COL.paper, { spacing: 0.3 }); ctx.globalAlpha = 1; }
  let old = null;
  for (let k = 0; k < FIVE_THOUSAND; k++) {
    const { start, flight } = TITLE.R[k]; if (u < start) continue;
    const p = clamp((u - start) / flight), e = 1 - Math.pow(1 - p, 3), i = k % COLS, j = Math.floor(k / COLS);
    const sx = W * (0.06 + 0.88 * i / (COLS - 1)), sy = H + 8 * S + j * 5 * S, tx = TITLE.T[2 * k], ty = TITLE.T[2 * k + 1];
    const cx = lerp(sx, tx, 0.5) + Math.sin(k * 7.1) * 140 * S, cy = lerp(ty, sy, 0.25);
    const px = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * cx + e * e * tx, py = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * cy + e * e * ty;
    if (k === OLD_MAN) { old = [px, py]; continue; }
    if (fill >= 1) continue;
    ctx.globalAlpha = (1 - fill) * (p < 1 ? 0.75 : 1); ctx.fillStyle = COL.paper; ctx.fillRect(px - 1.1 * S, py - 1.1 * S, 2.2 * S, 2.2 * S);
  }
  ctx.globalAlpha = 1;
  if (old) {                                                           // one point stays orange: the one whose battery came back
    const land = TITLE.R[OLD_MAN].start + TITLE.R[OLD_MAN].flight, since = u - land;
    const glow = since < 0 ? 0.12 : 0.16 + 0.5 * Math.exp(-since * 2.6), rad = (since < 0 ? 16 : 22 + 14 * Math.exp(-since * 2.6)) * S;
    const g = ctx.createRadialGradient(old[0], old[1], 0, old[0], old[1], rad);
    g.addColorStop(0, 'rgba(217,79,26,0.9)'); g.addColorStop(0.35, 'rgba(217,79,26,0.35)'); g.addColorStop(1, 'rgba(217,79,26,0)');
    ctx.globalAlpha = glow; ctx.fillStyle = g; ctx.fillRect(old[0] - rad, old[1] - rad, rad * 2, rad * 2); ctx.globalAlpha = 1;
    ctx.fillStyle = COL.spot; ctx.beginPath(); ctx.arc(old[0], old[1], 6 * S, 0, Math.PI * 2); ctx.fill();
  }
  if (shrink > 0) {
    text('据刘慈欣《流浪地球》改编 · 同人影像习作', x, y + bh + 46 * S, 24 * S, 700, COL.ink, { outline: COL.paper, align: 'left', reveal: (u - 3.0) / 1.2 });
    if (u >= 3.4) seal(x + bw - 78 * S, y + bh + 76 * S, COL.spot, u < 3.4 + 1 / DRAW_FPS + 1e-3 ? 1.08 : 1);
    if (u >= 3.9) smallSeal(x + bw, y + bh + 88 * S, '归档', COL.spot);
  }
  const fade = clamp((u - (dur - 1.2)) / 1.0);
  if (fade > 0) { ctx.globalAlpha = fade; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

// ---------- the frame ----------
const shotAt = (t) => D.shots.find((s) => t >= s.a && t < s.b) || D.shots[D.shots.length - 1];
const active = (t, kind) => D.text.filter((x) => x.kind === kind && t >= x.a && t < x.b);
const LIGHT = new Set(['纸', '白', '卡', '灰']);
const LINE_SHOTS = new Set(['32', '33', '34', '35']), LINE_BG = '#0B1320';   // the escort's sketch: its night ground (media.js LN.bg)

let M = null;
const NO_HEAD = new Set(['01', '26', '27', '36', '37']);   // 26: the flash frame must be pure white
async function frame(t, d) {
  // t is the screen; the shot's picture is taken from its choreography: u and dur are on the fifth draft's clock,
  // uN and durN on the screen's. Captions, carved lines and stamps live on the screen.
  const c = RT.at(t), s = c.s, u = c.uOld, dur = c.o.b - c.o.a, uN = c.uNew, durN = s.b - s.a, tO = c.tOld;
  const st = { '木': '墨' }[s.ink.split('→')[0]] || s.ink.split('→')[0];   // 木 = a witness's woodcut: the heavy-ink state
  let light = LIGHT.has(st), subsMid = false, drawCarved = false;
  ctx.globalAlpha = 1; ctx.letterSpacing = '0px';
  const subsIn = () => D.text.filter((x) => x.kind === '印' && x.a >= s.a && x.a < s.b).sort((a, b) => a.a - b.a).map((x) => ({ ...x, a: RT.unwarp(x.a) }));
  const img = FOOTAGE.has(s.id) ? await footImg(s.id, u) : null;
  if (s.id === '01') { opening(tO, t); }
  else if (s.ink === '卡') { const c = active(t, '卡')[0]; const k = parseCard(c ? c.text : ''); if (durN < 1) stamp(k.n, k.title, Math.floor(uN * DRAW_FPS + 1e-3)); else card(k.n, k.title, uN, k.source); }
  else if (s.id === '03') { M.bauhaus(u); light = true; }
  else if (s.id === '05') { M.flat(u); light = false; }
  else if (s.id === '06') { M.diptych(u, tO, subsIn()); light = false; }
  else if (s.id === '07') { M.push(u); light = false; }
  else if (s.id === '08') { M.collageRun(u); light = true; }
  else if (s.id === '09') { M.collageCrowd(u, dur); light = true; }
  else if (s.id === '13') { if (img) { drawImg(img); M.tally(u); } else M.verdict(u); light = false; }   // the vote, tallied in 正 round the block's edge
  else if (s.id === '22') { M.hudThermal(u, dur); light = false; }
  else if (s.id === '23') { const d22 = O.shots.find((x) => x.id === '22'); M.morphToInk(u, img ? () => drawImg(img) : () => M.hourInk(u, d22.b - d22.a, dur), d22.b - d22.a); light = false; }
  else if (s.id === '25') { img ? drawImg(img) : sunPush(u, dur); }
  else if (s.id === '26') { img ? drawImg(img) : burst(u); }
  else if (s.id === '27') {
    ctx.drawImage(PAPER, 0, 0); subsMid = true;
    const c = active(t, '卡')[0];
    if (c) {                                                           // the sixth block was burnt: only its scorch, its number and its source are left
      const k = parseCard(c.text), bw = 620 * S, bh = 380 * S, x = (W - bw) / 2, y = (H - bh) / 2 - 60 * S;
      ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#5a4630'; blockPath(x, y, bw, bh, hashStr('六'), 6); ctx.fill(); ctx.restore();
      text(k.n, W / 2, y + bh * 0.25, 34 * S, 700, COL.ink);
      if (k.source) text(k.source, W / 2, y + bh * 0.25 + 46 * S, 24 * S, 700, COL.ink);
    }
  }
  else if (s.id === '28') { M.auroraField(u, tO); light = false; }
  else if (s.id === '29') { M.auroraShore(u, tO); light = false; }
  else if (s.id === '30') { M.auroraCracks(u, tO); light = false; }
  else if (['32', '33', '34', '35'].includes(s.id)) { M.lineArt(s.id, u, dur, d); light = false; }
  else if (s.id === '36') {                                            // the knife re-cuts the escort's line drawing into a grey print
    const k = clamp(u / 3), x = k * W, tilt = ease(clamp((u - (dur - 4.5)) / 3.5)), sky = H * tilt;
    if (k < 1) M.lineField(d);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x, H); ctx.clip(); if (img) drawImg(img); else { ground('灰', 36); slate(s, false); } ctx.restore();
    if (k > 0 && k < 1) { ctx.fillStyle = COL.paper; ctx.fillRect(x - 2 * S, 0, 3 * S, H); knifeChips(u, x); }
    if (!img) {                                                        // placeholder only: the render carries its own orange point and the tilt to the star
      if (k >= 0.5) { ctx.fillStyle = COL.spot; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.62 + sky, 7 * S, 0, Math.PI * 2); ctx.fill(); }
      if (tilt > 0) {
        ctx.save(); blockPath(-20 * S, -H, W + 40 * S, sky + H, 361, 5); ctx.clip(); ctx.drawImage(INK, 0, 0); ctx.restore();
        ctx.fillStyle = COL.paper; ctx.beginPath(); ctx.arc(W / 2, sky - H + STAR_Y(), 3.5 * S, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawCarved = true; light = tilt < 0.5;
  }
  else if (s.id === '37') { titleRise(u, dur); }
  else if (img) { drawImg(img); light = false; }
  else { ground(st, hashStr(s.id)); slate(s, !light); }
  ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.setLineDash([]);

  // the running head: the last version stamped before this picture, over every picture of that version
  if (s.ink !== '卡' && !NO_HEAD.has(s.id)) {
    const cardNow = D.text.filter((x) => x.kind === '卡' && x.a <= t).pop();
    if (cardNow) runningHead(cardNow, light, s.id === '22' ? { right: true } : s.id === '13' ? { y: 40 + 2.4 * 30 } : {});
  }

  // printed subtitles
  for (const x of active(t, '印')) {
    if (s.id === '08') { M.ransomLine(x.text, t - x.a); continue; }   // the rumour cuts the archive's caption up into a ransom note
    if (s.id === '09') { M.copyLine(x.text, t - x.a); continue; }     // and photocopies it until it is all there is
    const fill = light ? COL.ink : COL.paper, outline = light ? COL.paper : COL.ink, px = (subsMid ? 46 : 40) * S;
    let cy = subsMid ? H * 0.64 : H - 64 * S;
    if (s.id === '13') cy -= 34 * S;                                   // clear the bottom row of the 正 tally
    if (LINE_SHOTS.has(s.id)) {                                        // the escort's pen runs under the archive's caption, not through it
      const g = glyphs(x.text, px, 700, fill, outline);
      ctx.save(); ctx.beginPath(); ctx.rect(W / 2 - g.width / 2, cy - g.height * 0.34, g.width, g.height * 0.68); ctx.clip();
      ctx.fillStyle = LINE_BG; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 0.06; ctx.drawImage(PAPER, 0, 0); ctx.restore();   // the same night ground, so the band is invisible
    }
    text(x.text, W / 2, cy, px, 700, fill, { outline });
  }
  // carved lines of the coda: the archive's own voice, so they are cut into a block of its own, pressed and then carved
  if (drawCarved) for (const x of active(t, '刻')) {
    // lower third: the first line lands while the old man still kneels at the centre, the last while the star sits above it
    const g = glyphs(x.text, 46 * S, 900, COL.paper, null, 0.08), bw = g.width + 64 * S, bh = 46 * S * 2.2, cy = H * 0.8;
    inkBlock((W - bw) / 2, cy - bh / 2, bw, bh, hashStr(x.text), t - x.a < 1 / DRAW_FPS + 1e-3 ? 0.72 : 1);
    text(x.text, W / 2, cy, 46 * S, 900, COL.paper, { reveal: (t - x.a) / carveDur(x.text) });
  }
}

window.__init = async () => {
  const all = D.text.map((x) => x.text).join('') + D.shots.map((s) => s.what + s.lens + s.id).join('') + '抬头看看第版重建归档据刘慈欣流浪地球改编同人影像习作…·' + (CREDIT || '') + '0123456789=+−×∫√Σλ∂';
  for (const w of [400, 600, 700, 900]) await document.fonts.load(`${w} 40px "Noto Serif SC"`, all);
  await document.fonts.ready;
  PAPER = paperTex(); INK = inkTex(); HATCH = hatchTex();
  CELLS = layout(W / H);
  OPENING = D.text.find((x) => x.kind === '刻');
  const len = (id) => { const x = O.shots.find((s) => s.id === id); return x.b - x.a; };   // the hour is animated on the choreography clock
  const HOUR = schedule(len('22'), len('23'));
  M = makeMedia({ ctx, W, H, S, rng, hashStr, clamp, lerp, ease, mk, text, glyphs, COL, CELLS, LEAF, batchTime, landed, viewHalf, INK, PAPER, BATCHES, HOUR });
  M.init(); buildTitle();
  return { drawings: Math.round(D.duration * DRAW_FPS) };
};
// draw drawing d (12 per second) and hand it back as a JPEG (review) or a PNG (the formal pass)
window.__draw = async (d, png = false) => { await frame(d / DRAW_FPS + 1e-4, d); const u = png ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.93); return u.slice(u.indexOf(',') + 1); };
