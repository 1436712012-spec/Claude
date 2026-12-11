// The archive's other voices. Each chapter of the film is a record left by someone else, drawn in their language:
//   the state      -> Bauhaus kinetic poster     (03)
//   the street     -> flat vector explainer       (05, right half of 06, 07)
//   the academy    -> HUD / FUI                   (left half of 06; the thermal record in 22)
//   the rumour     -> collage / cut-out           (08, 09)
//   the light      -> aurora & liquid colour      (28–30)
//   the escort     -> one continuous line, boiling (32–35)
// The sun is a circle in every one of them; that circle is where one language turns into the next.
// Orange belongs only to warmth that was taken: no palette here uses it except the HUD's body heat.
// The rumour hijacks the archive's own captions (08–09); the vote is tallied in 正 round the frame (13);
// the five thousand die on one shared table (hour.js), which the sound reads too.

import { RUN0, TYPE0, TYPE_RATE, COPIES, copyTime, tallyCells, tallyCount } from './leaflet.js';
import { COLS, ROWS, OLD_MAN } from './hour.js';

export function makeMedia(E) {
  const { ctx, W, H, S, rng, hashStr, clamp, lerp, ease, mk, text, glyphs, COL, CELLS, LEAF, batchTime, landed, viewHalf, INK, PAPER, BATCHES, HOUR } = E;
  const SANS = '"WenQuanYi Zen Hei", sans-serif', MONO = '"WenQuanYi Zen Hei Mono", monospace', SERIF = '"Noto Serif SC", serif';
  const TAU = Math.PI * 2;
  const outBack = (x) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const io = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const label = (s, x, y, px, col, font = SANS, align = 'left', weight = 700) => { ctx.font = `${weight} ${px}px ${font}`; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); };

  // ================= the state: Bauhaus =================
  const BH = { paper: '#F1E9DA', red: '#E03C31', yellow: '#F2B705', blue: '#1E4FA3', black: '#111111' };
  function bauhaus(u) {
    // the poster moves only on the beat (120 BPM): every move takes the first 40% of its beat and then holds still
    const M = H / 6, beat = u * 2, b = Math.floor(beat), f = beat - b;
    const step = (k) => (b > k ? 1 : b === k ? io(clamp(f / 0.4)) : 0);
    const moved = (k) => (b >= k ? (b - k) + step(b) : 0);              // whole modules travelled since beat k
    ctx.fillStyle = BH.paper; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.25; ctx.drawImage(PAPER, 0, 0); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(17,17,17,0.07)'; ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += M) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += M) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // the clock of the plan: a yellow quarter turning a quarter on every beat
    ctx.save(); ctx.translate(M, M); ctx.rotate((b - 1 + step(b)) * Math.PI / 2);
    ctx.fillStyle = BH.yellow; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, M, 0, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.restore();
    // a blue half-disc walking along the top edge, one module every second beat
    { const x = 3 * M + moved(0) / 2 * M; ctx.fillStyle = BH.blue; ctx.beginPath(); ctx.arc(x + M / 2, 0, M / 2, 0, Math.PI); ctx.fill(); }
    // the sun: a red disc. First caption (u 0.6): it splits into quarters that turn one by one on the beat,
    // then closes up again, a size larger (u 3.5)
    const sx = 10.5 * M, sy = 3 * M, CLOSE = 7;                         // beat 7 = u 3.5
    const R = (b < CLOSE ? 2.1 : lerp(2.1, 2.5, b > CLOSE ? 1 : step(CLOSE))) * M;
    const open = b < 2 ? 0 : b < CLOSE ? step(2) : 1 - (b > CLOSE ? 1 : step(CLOSE));
    for (let q = 0; q < 4; q++) {
      const turn = step(3 + q), gap = 0.2 * M * open, a0 = q * Math.PI / 2, dir = a0 + Math.PI / 4 + turn * Math.PI / 2;   // the gap turns with the piece: the empty slot walks round like a clock hand
      ctx.save(); ctx.translate(sx + Math.cos(dir) * gap, sy + Math.sin(dir) * gap); ctx.rotate(turn * Math.PI / 2);
      ctx.fillStyle = BH.red; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a0 + Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // the Earth: a blue disc. Second caption (u 4.6): black engine bars rise on the side facing the sun, one a beat;
    // yellow thrust flips with the beat; then the Earth leaves, one module a beat, until it is off the poster
    const BARS = 9, GO = 12;                                            // beats 9.. bars, 12.. leaving
    const ex = 3.5 * M - moved(GO) * M, ey = 3 * M, er = 1.05 * M;
    const bars = Math.max(0, Math.min(5, b - BARS + 1));
    for (let i = 0; i < bars; i++) {
      const by = ey - 0.9 * M + i * 0.45 * M, grow = i === bars - 1 ? step(BARS + i) : 1, bx = ex + er * 0.55;
      ctx.fillStyle = BH.black; ctx.fillRect(bx, by - 0.09 * M, 0.85 * M * grow, 0.18 * M);
      if (b >= BARS + 2) {
        const fl = (b + i) % 2 ? 1 : 0.6; ctx.fillStyle = BH.yellow; ctx.beginPath();
        ctx.moveTo(bx + 0.85 * M, by - 0.16 * M); ctx.lineTo(bx + 0.85 * M + 0.7 * M * fl, by); ctx.lineTo(bx + 0.85 * M, by + 0.16 * M); ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = BH.blue; ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
    ctx.fillStyle = BH.black; ctx.fillRect(0, H - 0.42 * M, W, 0.42 * M);
    label('联合政府 · 公告', 0.35 * M, H - 0.21 * M, 20 * S, BH.paper);
    label('逃逸计划 · 第 ' + String(b + 1).padStart(2, '0') + ' 拍', W - 0.35 * M, H - 0.21 * M, 20 * S, BH.paper, SANS, 'right');
  }

  // ================= the street: flat vector =================
  const FL = { sky: '#2E64E8', sun: '#FFC928', hill: '#163C9C', hill2: '#1E50C8', head: '#F4EBDD', visor: '#14213D', cloud: '#FFFFFF' };
  function flatSun(cx, cy, r, u, settleAt = 1.25) {
    // drop in: anticipation, stretch, squash, overshoot, settle
    let y = cy, sxk = 1, syk = 1;
    if (u < 0.15) { y = -r * 2 - 10 * S * ease(u / 0.15); }
    else if (u < 0.55) { const k = (u - 0.15) / 0.4; y = lerp(-r * 2, cy, k * k); sxk = 0.82; syk = 1.25; }
    else if (u < 0.75) { const k = (u - 0.55) / 0.2; y = cy + r * 0.12 * Math.sin(k * Math.PI); sxk = lerp(1.3, 1, k); syk = lerp(0.72, 1, k); }
    else if (u < settleAt) { const k = (u - 0.75) / (settleAt - 0.75); y = cy - r * 0.18 * Math.sin(k * Math.PI) * (1 - k); }
    ctx.save(); ctx.translate(cx, y + r); ctx.scale(sxk, syk); ctx.translate(0, -r);
    if (u >= settleAt) {
      const k = clamp((u - settleAt) / 0.3), s = k < 0.6 ? lerp(0, 1.15, k / 0.6) : lerp(1.15, 1, (k - 0.6) / 0.4);
      ctx.strokeStyle = FL.sun; ctx.lineCap = 'round'; ctx.lineWidth = r * 0.16;
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3); ctx.lineTo(Math.cos(a) * r * (1.3 + 0.35 * s), Math.sin(a) * r * (1.3 + 0.35 * s)); ctx.stroke(); }
    }
    ctx.fillStyle = FL.sun; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.restore();
  }
  function flatHead(x, y, r, k, look) {                               // a geometric helmeted head; k = pop-in progress, look = how far it has tipped up
    if (k <= 0) return;
    const s = k < 0.6 ? lerp(0, 1.15, k / 0.6) : lerp(1.15, 1, (k - 0.6) / 0.4);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = FL.hill2; ctx.beginPath(); ctx.roundRect(-r * 1.25, r * 0.7, r * 2.5, r * 2.2, r * 0.9); ctx.fill();
    ctx.rotate(-0.55 * look);
    ctx.fillStyle = FL.head; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = FL.visor; ctx.beginPath(); ctx.ellipse(r * 0.18, -r * 0.18 - r * 0.25 * look, r * 0.62, r * 0.4, -0.3 - 0.4 * look, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function flatWorld(x0, x1, u, { sun = true, personK = 0, heads = true, settled = false } = {}) {
    const w = x1 - x0, cx = x0 + w / 2, sunX = x0 + w * lerp(0.5, 0.72, clamp(personK));
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, w, H); ctx.clip();
    ctx.fillStyle = FL.sky; ctx.fillRect(x0, 0, w, H);
    ctx.fillStyle = FL.cloud; ctx.globalAlpha = 0.9;
    for (let i = 0; i < 3; i++) { const cx2 = x0 + ((i * 0.37 + 0.1 + u * 0.02) % 1) * w, cy2 = H * (0.16 + 0.1 * i); ctx.beginPath(); ctx.roundRect(cx2, cy2, 150 * S, 34 * S, 17 * S); ctx.fill(); ctx.beginPath(); ctx.arc(cx2 + 60 * S, cy2 + 4 * S, 30 * S, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (sun) flatSun(sunX, H * 0.3, 70 * S, settled ? 9 : u);
    ctx.fillStyle = FL.hill; ctx.beginPath(); ctx.ellipse(cx, H * 1.18, w * 0.75, H * 0.48, 0, 0, TAU); ctx.fill();
    if (heads) {                                                      // heads pop up 3 frames apart, each with an overshoot, then tip up to the sun
      const n = Math.max(6, Math.round(w / (86 * S))), r = rng(55);
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) / n * w + (r() - 0.5) * 20 * S, y = H * (0.8 + 0.06 * Math.abs(i / n - 0.5)) + r() * 12 * S, rad = (26 + 8 * r()) * S, lag = r() * 0.2;
        const k = settled ? 1 : clamp((u - 1.4 - i * 0.125) / 0.25), look = settled ? 1 : ease(clamp((u - 1.9 - i * 0.125 - lag) / 0.5));
        flatHead(x, y, rad, k, look);
      }
    }
    if (personK > 0) {                                                // one figure, one straight arm, one sun
      const px = x0 + w * 0.36, py = H * 0.56, r = 34 * S, k = clamp(personK), s = k < 0.6 ? lerp(0, 1.12, k / 0.6) : lerp(1.12, 1, (k - 0.6) / 0.4);
      ctx.save(); ctx.translate(px, H * 0.92); ctx.scale(s, s); ctx.translate(-px, -H * 0.92);
      ctx.fillStyle = FL.hill2; ctx.beginPath(); ctx.roundRect(px - r * 1.3, py + r * 0.8, r * 2.6, r * 4, r); ctx.fill();
      ctx.strokeStyle = FL.head; ctx.lineCap = 'round'; ctx.lineWidth = r * 0.5;
      const tx = sunX - 60 * S, ty = H * 0.3 + 50 * S, ang = Math.atan2(ty - (py + r), tx - (px + r * 0.6));
      ctx.beginPath(); ctx.moveTo(px + r * 0.6, py + r * 1.2); ctx.lineTo(px + r * 0.6 + Math.cos(ang) * r * 3.4, py + r * 1.2 + Math.sin(ang) * r * 3.4); ctx.stroke();
      flatHead(px, py, r, 1, 1);
      ctx.restore();
    }
    ctx.restore();
  }
  const flat = (u) => flatWorld(0, W, u);

  // ================= the academy: HUD =================
  const HD = { bg: '#031014', line: '#00E5FF', dim: 'rgba(0,229,255,0.18)', red: '#FF3B3B', heat: '#FF7A1A' };
  let HEX = null;
  function hexTex() {
    const c = mk(W, H), g = c.getContext('2d'), s = 26 * S;
    g.fillStyle = HD.bg; g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7); gr.addColorStop(0, 'rgba(0,80,90,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,229,255,0.07)'; g.lineWidth = 1;
    for (let row = 0, y = 0; y < H + s; row++, y += s * 0.866) for (let x = (row % 2) * s * 0.75; x < W + s; x += s * 1.5) {
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; const px = x + Math.cos(a) * s * 0.5, py = y + Math.sin(a) * s * 0.5; k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke();
    }
    for (let y = 0; y < H; y += 3) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y, W, 1); }   // scanlines
    return c;
  }
  const TYPED = ['日核监测 · 第 3812 次计算', '预测：氦闪 · 置信度 99.97%', '建议：维持逃逸加速'];
  const digits = (seed, n) => { const r = rng(seed); let s = ''; for (let i = 0; i < n; i++) s += r() < 0.1 ? '.' : Math.floor(r() * 10); return s; };
  function rings(cx, cy, R, u) {
    ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = HD.line; ctx.shadowColor = HD.line; ctx.shadowBlur = 8 * S;
    [[1, 0.4, 72], [0.78, -0.7, 36], [1.22, 0.2, 120]].forEach(([k, sp, n], j) => {
      ctx.save(); ctx.rotate(u * sp); ctx.lineWidth = (j === 0 ? 2 : 1.2) * S; ctx.globalAlpha = j === 2 ? 0.5 : 0.9;
      ctx.beginPath(); ctx.arc(0, 0, R * k, 0.2, TAU - 0.6); ctx.stroke();
      for (let i = 0; i < n; i++) { const a = i / n * TAU, l = i % 6 ? 5 : 12; ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * k, Math.sin(a) * R * k); ctx.lineTo(Math.cos(a) * (R * k + l * S), Math.sin(a) * (R * k + l * S)); ctx.stroke(); }
      ctx.restore();
    });
    const sweep = (u * 1.6) % TAU;                                     // radar sweep
    const cg = ctx.createConicGradient(sweep, 0, 0); cg.addColorStop(0, 'rgba(0,229,255,0.28)'); cg.addColorStop(0.12, 'rgba(0,229,255,0)'); cg.addColorStop(1, 'rgba(0,229,255,0)');
    ctx.shadowBlur = 0; ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, R * 1.22, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function spark(x, y, w, h, u, { title, unit, from = 0.55, to = 0.96, thr = 0.97 }) {
    ctx.save(); ctx.strokeStyle = HD.dim; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
    label(title, x, y - 14 * S, 16 * S, HD.line, MONO);
    const ty = y + h * (1 - thr); ctx.strokeStyle = HD.red; ctx.setLineDash([6 * S, 5 * S]); ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x + w, ty); ctx.stroke(); ctx.setLineDash([]);
    label('氦闪阈值', x + w - 4 * S, ty - 12 * S, 14 * S, HD.red, MONO, 'right');
    const r = rng(77); ctx.strokeStyle = HD.line; ctx.shadowColor = HD.line; ctx.shadowBlur = 6 * S; ctx.lineWidth = 2 * S; ctx.beginPath();
    let v = from; const N = 90;
    for (let i = 0; i <= N; i++) { const k = i / N; if (k > u) break; v = from + (to - from) * Math.pow(k, 1.6) + (r() - 0.5) * 0.02; const px = x + k * w, py = y + h * (1 - v); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke(); ctx.shadowBlur = 0;
    label(`${(v * 100).toFixed(2)} ${unit}`, x + w, y + h + 16 * S, 18 * S, HD.line, MONO, 'right');
    ctx.restore();
  }
  function typed(lines, x, y, u, rate = TYPE_RATE) {
    if (u <= 0) return;
    let budget = Math.floor(u * rate);
    lines.forEach((s, i) => { const n = Math.min([...s].length, budget); budget -= n; if (n <= 0 && i > 0) return; const shown = [...s].slice(0, n).join('') + (n < [...s].length && Math.floor(u * 4) % 2 ? '▌' : '');
      label(shown, x, y + i * 26 * S, 17 * S, HD.line, MONO); });
  }
  function hudCalc(x0, x1, u, typeU = u) {                                        // the academy's calculation: precise, and unreadable from the street
    const w = x1 - x0;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, w, H); ctx.clip();
    ctx.drawImage(HEX, x0 - (W - w) / 2, 0);
    const cx = x0 + w * 0.5, cy = H * 0.46, R = H * 0.2;
    rings(cx, cy, R, u);
    // the sun in section. Its surface is the same circle the street points at, and it does not change;
    // inside it the helium core grows. Same circle, two views: what can be seen, and what is
    const k = clamp((u - 3) / 7), rs = R * 0.5;
    ctx.strokeStyle = HD.line; ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.arc(cx, cy, rs, 0, TAU); ctx.stroke();
    ctx.setLineDash([3 * S, 4 * S]); ctx.lineWidth = 1 * S;
    for (const q of [0.72, 0.46]) { ctx.beginPath(); ctx.arc(cx, cy, rs * q, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
    const rc = rs * lerp(0.1, 0.34, io(k)) * (1 + 0.04 * Math.sin(u * 11)), gc = ctx.createRadialGradient(cx, cy, 0, cx, cy, rc);
    gc.addColorStop(0, 'rgba(255,90,90,1)'); gc.addColorStop(1, 'rgba(255,59,59,0.3)'); ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(cx, cy, rc, 0, TAU); ctx.fill();
    ctx.strokeStyle = HD.red; ctx.lineWidth = 1.5 * S; ctx.beginPath(); ctx.arc(cx, cy, rc, 0, TAU); ctx.stroke();
    label('He', cx, cy, 13 * S, '#FFFFFF', MONO, 'center');
    ctx.strokeStyle = HD.dim; ctx.lineWidth = 1 * S;
    ctx.beginPath(); ctx.moveTo(cx + rs * 0.71, cy - rs * 0.71); ctx.lineTo(cx + rs * 1.25, cy - rs * 1.25); ctx.lineTo(cx + rs * 1.25 + 90 * S, cy - rs * 1.25); ctx.stroke();
    label('表面 · 无变化', cx + rs * 1.25 + 4 * S, cy - rs * 1.25 - 12 * S, 14 * S, HD.line, MONO);
    ctx.beginPath(); ctx.moveTo(cx + rc * 0.71, cy + rc * 0.71); ctx.lineTo(cx + rs * 1.1, cy + rs * 1.05); ctx.lineTo(cx + rs * 1.1 + 90 * S, cy + rs * 1.05); ctx.stroke();
    label('核心 · 氦 ' + (34 + 52 * io(k)).toFixed(1) + '% ↑', cx + rs * 1.1 + 4 * S, cy + rs * 1.05 + 12 * S, 14 * S, HD.red, MONO);
    for (let c = 0; c < 2; c++) for (let i = 0; i < 16; i++) {          // rolling data columns
      const roll = Math.floor(u * 12 + i * 3 + c * 7);
      ctx.globalAlpha = 0.35 + 0.5 * ((i + roll) % 5 === 0); label(digits(roll * 31 + i + c * 997, 9), x0 + 24 * S + c * 130 * S, H * 0.14 + i * 22 * S, 14 * S, HD.line, MONO);
    }
    ctx.globalAlpha = 1;
    spark(x0 + w - 330 * S, H * 0.62, 300 * S, 130 * S, clamp(u / 6), { title: '核心氦含量', unit: '%' });
    typed(TYPED, x0 + 24 * S, H * 0.86, typeU);
    ctx.restore();
  }
  function diptych(u, t, subs) {
    // the academy slides in from the left and takes half the frame; the street keeps the other half and a man points at the sun
    const x = lerp(0, W / 2, io(clamp(u / 0.45)));
    if (x > 1) { ctx.save(); ctx.translate(x - W / 2, 0); hudCalc(0, W / 2, u + 3, u - TYPE0); ctx.restore(); }
    flatWorld(x, W, 9, { personK: clamp((u - 0.35) / 0.3), settled: true });
    if (x > 1) { ctx.fillStyle = COL.ink; ctx.fillRect(x - 5 * S, 0, 10 * S, H); }
    const [a, b] = subs;                                               // the panel being spoken about is lit; the other waits in shade
    const dimL = b && t >= b.a, dimR = a && t >= a.a && !(b && t >= b.a);
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; if (dimL) ctx.fillRect(0, 0, x - 5 * S, H); if (dimR) ctx.fillRect(x + 5 * S, 0, W - x, H);
  }
  function push(u) {                                                   // 07: the street pushes the numbers off the screen
    const k = io(clamp((u - 0.2) / 0.8)), x = lerp(W / 2, 0, k);
    if (x > 1) { ctx.save(); ctx.translate(x - W / 2, 0); hudCalc(0, W / 2, u + 10, 99); ctx.restore(); }
    flatWorld(x, W, 9, { personK: 1, settled: true });
    if (x > 1) { ctx.fillStyle = COL.ink; ctx.fillRect(x - 5 * S, 0, 10 * S, H); }
  }

  // ================= the rumour: collage =================
  let NEWS = null, LEAF2 = null, LEAF_ST = null, PRINTOUT = null, FACES = null;
  function newsTex() {
    const c = mk(W, H), g = c.getContext('2d'), r = rng(61);
    g.fillStyle = '#E6DEC9'; g.fillRect(0, 0, W, H); g.globalAlpha = 0.35; g.drawImage(PAPER, 0, 0); g.globalAlpha = 1;
    const colW = 150 * S, gap = 18 * S;
    for (let x = 20 * S; x < W; x += colW + gap) {
      let y = 20 * S;
      while (y < H) {
        if (r() < 0.08) { g.fillStyle = 'rgba(30,28,25,0.8)'; g.fillRect(x, y, colW * (0.6 + 0.4 * r()), 14 * S); y += 26 * S; continue; }
        g.fillStyle = `rgba(40,38,34,${0.25 + 0.2 * r()})`; g.fillRect(x, y, colW * (r() < 0.15 ? 0.5 + 0.4 * r() : 1), 3 * S); y += 7 * S;
      }
    }
    return c;
  }
  function halftoneSun(g, cx, cy, R, seed = 1) {                       // a newspaper photograph of the sun: dots, not light
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    g.fillStyle = '#F4E3A1'; g.fillRect(cx - R, cy - R, R * 2, R * 2);
    const step = Math.max(4, R / 16);
    for (let y = cy - R; y < cy + R; y += step) for (let x = cx - R + ((Math.round((y - cy) / step) & 1) * step) / 2; x < cx + R; x += step) {
      const d = Math.hypot(x - cx, y - cy) / R, dark = clamp(0.15 + 0.85 * d * d + 0.1 * Math.sin(x * 0.07 + seed));
      g.fillStyle = '#1B1A18'; g.beginPath(); g.arc(x, y, step * 0.5 * Math.sqrt(dark), 0, TAU); g.fill();
    }
    g.restore();
  }
  function scissorEdge(g, draw, w = 6) {                                // white scissor-cut edge with a soft shadow: draw() traces the outline
    g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 10; g.shadowOffsetX = 4; g.shadowOffsetY = 5;
    g.fillStyle = '#FFFFFF'; draw(w); g.fill(); g.restore();
  }
  // The rumour's letters are cut out of the official record itself: the state's poster, the academy's screen,
  // the street's cartoon, the witnesses' woodcut, a newspaper. Its evidence is made of their fragments.
  const SCRAP = {
    state(g, s) { g.fillStyle = BH.red; g.fillRect(-s * 0.62, -s * 0.66, s * 1.24, s * 1.32); g.fillStyle = BH.black; g.fillRect(-s * 0.62, s * 0.46, s * 1.24, s * 0.12); return [BH.paper, SANS, 900]; },
    academy(g, s) { g.fillStyle = HD.bg; g.fillRect(-s * 0.62, -s * 0.66, s * 1.24, s * 1.32); g.fillStyle = 'rgba(0,229,255,0.1)'; for (let y = -s * 0.66; y < s * 0.66; y += 3) g.fillRect(-s * 0.62, y, s * 1.24, 1); g.strokeStyle = HD.line; g.lineWidth = 1; g.strokeRect(-s * 0.55, -s * 0.59, s * 1.1, s * 1.18); return [HD.line, MONO, 700]; },
    street(g, s) { g.fillStyle = FL.sky; g.beginPath(); g.roundRect(-s * 0.62, -s * 0.66, s * 1.24, s * 1.32, s * 0.25); g.fill(); return [FL.sun, SANS, 900]; },
    witness(g, s) { g.fillStyle = COL.ink; g.fillRect(-s * 0.62, -s * 0.66, s * 1.24, s * 1.32); g.fillStyle = 'rgba(232,224,207,0.35)'; for (let i = 0; i < 14; i++) { const a = Math.sin(i * 91.7) * 0.5, b = Math.sin(i * 37.3) * 0.6; g.fillRect(a * s, b * s, 2, 1.5); } return [COL.paper, SERIF, 900]; },
    news(g, s) { g.fillStyle = '#F4F1E8'; g.fillRect(-s * 0.62, -s * 0.66, s * 1.24, s * 1.32); g.fillStyle = 'rgba(40,38,34,0.25)'; for (let y = -s * 0.6; y < s * 0.6; y += 5) g.fillRect(-s * 0.6, y, s * 1.2, 1.2); return ['#111', SERIF, 700]; },
  };
  const KINDS = ['state', 'academy', 'street', 'witness', 'news'];
  function scrap(g, ch, x, y, s, rot, kind) {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = '#FFFFFF'; g.fillRect(-s * 0.68, -s * 0.72, s * 1.36, s * 1.44); g.restore();   // white scissor margin
    const [fg, font, wt] = SCRAP[kind](g, s);
    g.font = `${wt} ${s}px ${font}`; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, s * 0.04);
    g.restore();
  }
  function ransom(g, str, x, y, px, seed, kinds = ['state', 'academy', 'street', 'witness']) {   // 抬头看看: one letter from each official record
    const r = rng(seed); let cx = x;
    [...str].forEach((ch, i) => { const s = px * (0.85 + 0.35 * r()), rot = (r() - 0.5) * 0.35; scrap(g, ch, cx + s * 0.6, y + (r() - 0.5) * px * 0.2, s, rot, kinds[i % kinds.length]); cx += s * 1.22; });
  }
  function buildLeaf2(stage = 3) {                                    // stage 1: the photo; 2: + the stripe; 3: + the letters
    const w = 320, h = 428, c = mk(w, h), g = c.getContext('2d');
    g.fillStyle = '#EDE6D3'; g.fillRect(0, 0, w, h); g.drawImage(NEWS, -40, -60);
    if (stage >= 2) { g.fillStyle = '#D8342C'; g.save(); g.translate(w / 2, h * 0.45); g.rotate(-0.42); g.fillRect(-w, -26, w * 2, 52); g.fillStyle = '#111'; g.fillRect(-w, 30, w * 2, 16); g.restore(); }
    scissorEdge(g, (e) => { g.beginPath(); g.arc(w / 2, 150, 96 + e, 0, TAU); });
    halftoneSun(g, w / 2, 150, 96, 3);
    if (stage >= 3) ransom(g, '抬头看看', 24, 340, 50, 9);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    return c;
  }
  function buildPrintout() {                                           // the academy's calculation, printed out: the same numbers on paper
    const w = 1380, h = 960, c = mk(w, h), g = c.getContext('2d'), r = rng(62);
    g.fillStyle = '#F4F2EC'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#222'; g.font = `600 18px ${MONO}`; g.textBaseline = 'top';
    g.fillText('日核监测 · 第 3812 次计算 · 氦闪预测 · 置信度 99.97%', 40, 30);
    for (let row = 0; row < 32; row++) g.fillText(digits(row * 13 + 5, 70), 40, 80 + row * 22);
    g.strokeStyle = '#222'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60; const x = 860 + k * 460, y = 880 - 300 * Math.pow(k, 1.6) - r() * 8; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.setLineDash([10, 8]); g.beginPath(); g.moveTo(860, 570); g.lineTo(1320, 570); g.stroke();
    return c;
  }
  function buildFaces() {                                               // three cut-out heads, photocopied, tipped back to look up
    return [0, 1, 2].map((v) => {
      const s = 200, c = mk(s, s), g = c.getContext('2d'), r = rng(70 + v);
      const draw = (e) => { g.beginPath(); g.ellipse(s / 2, s * 0.52, s * 0.36 + e, s * 0.4 + e, 0, 0, TAU); };
      scissorEdge(g, draw, 6);
      g.save(); draw(0); g.clip();
      g.fillStyle = '#CFCBC2'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 6) for (let x = (y / 6 & 1) * 3; x < s; x += 6) {
        const d = clamp(0.25 + 0.6 * (x / s) + 0.15 * Math.sin(y * 0.1 + v)); g.fillStyle = '#1D1C1A'; g.beginPath(); g.arc(x, y, 3 * Math.sqrt(d), 0, TAU); g.fill();
      }
      g.fillStyle = '#121212'; g.beginPath(); g.ellipse(s * 0.52, s * 0.42, s * 0.24, s * 0.16, -0.25, 0, TAU); g.fill();   // visor, turned to the sky
      halftoneSun(g, s * 0.55, s * 0.4, s * 0.08, v);
      g.restore();
      return c;
    });
  }
    function collageRun(u) {
    if (u < 0.6) {                                                     // the scissors go round the street's yellow sun
      flatWorld(0, W, 9, { personK: 1, settled: true });
      const cx = W * 0.72, cy = H * 0.3, R = 96 * S, a = -Math.PI / 2 + TAU * clamp(u / 0.55);
      ctx.save(); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3 * S; ctx.setLineDash([10 * S, 8 * S]);
      ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, a); ctx.stroke(); ctx.setLineDash([]);
      const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R, op = 0.35 * Math.abs(Math.sin(u * 40));   // the blades, opening and closing
      ctx.translate(px, py); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = '#C9CED6'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2 * S;
      for (const sg of [-1, 1]) { ctx.save(); ctx.rotate(sg * op); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(70 * S, sg * 7 * S); ctx.lineTo(0, sg * 10 * S); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(-34 * S, sg * 16 * S, 18 * S, 11 * S, 0, 0, TAU); ctx.stroke(); ctx.restore(); }
      ctx.restore();
      return;
    }
    const runU = u - RUN0, h = runU < 0.25 ? 1.1 : viewHalf(runU), sc = H / (2 * h), P = (x, y) => [W / 2 + x * sc, H / 2 + y * sc];
    ctx.drawImage(NEWS, 0, 0);
    { const [nx, ny] = P(-2.3, -1.6); ctx.save(); ctx.translate(nx, ny); ctx.rotate(-0.03); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 12; ctx.drawImage(PRINTOUT, 0, 0, 4.6 * sc, 3.2 * sc); ctx.restore(); }
    const lw = LEAF.w * sc, lh = LEAF.h * sc;
    if (runU < 0.25) {                                                 // the first leaflet is pasted up on top of the calculation, piece by piece
      const st = u < 0.75 ? 0 : u < 0.9 ? 1 : 2, since = u - [0.6, 0.75, 0.9][st], s = since < 1 / 12 + 1e-3 ? 1.06 : 1;
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-0.02); ctx.drawImage(LEAF_ST[st], -lw * s / 2, -lh * s / 2, lw * s, lh * s); ctx.restore();
      return;
    }
    const n = landed(runU), r = rng(31);
    for (let i = 0; i < n; i++) {
      const c = CELLS[i], rot = (r() - 0.5) * 0.22, jx = (r() - 0.5) * 0.12, jy = (r() - 0.5) * 0.12;
      const [x, y] = P(c.x + jx, c.y + jy);
      if (x < -lw || x > W + lw || y < -lh || y > H + lh) continue;
      const k = 31 - Math.clz32(i + 1), fresh = runU - batchTime(k) < 1 / 12 + 1e-3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (fresh) ctx.globalAlpha = 0.8; ctx.drawImage(LEAF2, -lw / 2, -lh / 2, lw, lh); ctx.restore();
    }
    for (let k = 0; k < BATCHES; k++) lightBar(runU - batchTime(k), k);  // the photocopier's light bar, once per batch
    copierCounter(n);
  }
  function lightBar(d, k) {
    if (d < 0 || d > 0.17) return;
    const y = lerp(-0.2, 1.2, d / 0.17) * H, g = ctx.createLinearGradient(0, y - 120 * S, 0, y + 120 * S);
    g.addColorStop(0, 'rgba(220,255,240,0)'); g.addColorStop(0.5, `rgba(235,255,245,${Math.max(0.2, 0.55 - k * 0.03)})`); g.addColorStop(1, 'rgba(220,255,240,0)');
    ctx.fillStyle = g; ctx.fillRect(0, y - 120 * S, W, 240 * S);
  }
  function copierCounter(n) {                                          // the copier's own display, cut out and pasted in the corner
    const x = W - 300 * S, y = 30 * S, w = 260 * S, h = 92 * S;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(0.035);
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 8 * S; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-w / 2 - 6 * S, -h / 2 - 6 * S, w + 12 * S, h + 12 * S); ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#2B2F2C'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.fillStyle = '#9FD6A8'; ctx.fillRect(-w / 2 + 12 * S, -h / 2 + 30 * S, w - 24 * S, h - 42 * S);
    label('份数', -w / 2 + 12 * S, -h / 2 + 15 * S, 15 * S, '#C9CEC9', SANS);
    label(String(n).padStart(5, '0'), w / 2 - 22 * S, h / 2 - 27 * S, 40 * S, '#16301C', MONO, 'right');
    ctx.restore();
  }
  const hash2 = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  function collageCrowd(u, dur = 4) {
    // the match cut: the field of sun photos becomes a field of cut-out heads, each with a sun in its visor;
    // the camera rises and the same three cut-outs, copied, run all the way to the horizon
    const e = io(clamp(u / dur)), camH = lerp(1.2, 9, e), yH = H * lerp(0.36, 0.17, e), f = H * 1.1;
    ctx.drawImage(NEWS, 0, 0);
    ctx.save(); ctx.translate(W * 0.62, yH * 0.5); ctx.rotate(-0.38); ctx.fillStyle = '#D8342C'; ctx.fillRect(-W, -46 * S, W * 2, 92 * S); ctx.fillStyle = '#111'; ctx.fillRect(-W, 58 * S, W * 2, 22 * S); ctx.restore();
    ctx.fillStyle = '#B79B6E'; ctx.fillRect(0, yH, W, H - yH);         // kraft paper ground
    const gz = 1.0, ZMAX = 110, zCut = Math.min(ZMAX, f * 0.95 / (7 * S));
    const yCut = yH + f * camH / zCut;
    ctx.fillStyle = '#8B8578'; ctx.fillRect(0, yH, W, yCut - yH);    // beyond the last legible row: a grey of dots
    ctx.fillStyle = 'rgba(30,28,25,0.5)'; for (let y = yH; y < yCut; y += 4 * S) for (let x = ((y / (4 * S)) & 1) * 2 * S; x < W; x += 4 * S) ctx.fillRect(x, y, 1.6 * S, 1.6 * S);
    for (let j = Math.floor(zCut / gz); j >= 1; j--) {
      const z = j * gz + 0.3, y = yH + f * camH / z, s0 = f * 0.95 / z;
      if (y - s0 > H) continue;
      const half = (W / 2 + s0) * z / f;
      for (let i = Math.floor(-half / 0.9); i <= Math.ceil(half / 0.9); i++) {
        const hv = hash2(i, j), s = s0 * (0.85 + 0.5 * hv), x = W / 2 + f * (i * 0.9 + (hash2(j, i) - 0.5) * 0.4) / z;
        ctx.save(); ctx.translate(x, y - s * 0.35); ctx.rotate((hv - 0.5) * 0.35); ctx.drawImage(FACES[Math.floor(hash2(i + 7, j) * 3)], -s / 2, -s / 2, s, s); ctx.restore();
      }
    }
  }

  // ================= the record: thermal HUD =================
  let DOT = null, DOTOFF = null;
  function dotSprites() {
    const s = 24, a = mk(s, s), g = a.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, '#FFE2C2'); gr.addColorStop(0.3, HD.heat); gr.addColorStop(1, 'rgba(255,122,26,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    const b = mk(s, s), h = b.getContext('2d'); h.strokeStyle = 'rgba(0,229,255,0.35)'; h.lineWidth = 1.2; h.beginPath(); h.arc(s / 2, s / 2, s * 0.18, 0, TAU); h.stroke();
    return [a, b];
  }
  function hudThermal(u, dur, held = false) {
    ctx.drawImage(HEX, 0, 0);
    const fx0 = W * 0.2, fx1 = W * 0.8, fy0 = H * 0.2, fy1 = H * 0.84, dx = (fx1 - fx0) / COLS, dy = (fy1 - fy0) / ROWS, ds = Math.max(dx, dy) * 1.6;
    let alive = 0;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const on = HOUR.t[j * COLS + i] > u, x = fx0 + (i + 0.5) * dx, y = fy0 + (j + 0.5) * dy;
      if (on) alive++;
      ctx.drawImage(on ? DOT : DOTOFF, x - ds / 2, y - ds / 2, ds, ds);
    }
    ctx.strokeStyle = HD.dim; ctx.lineWidth = 1; ctx.strokeRect(fx0 - 10 * S, fy0 - 10 * S, fx1 - fx0 + 20 * S, fy1 - fy0 + 20 * S);
    label('生命体征', 40 * S, 60 * S, 18 * S, HD.line, MONO);
    label(String(alive).padStart(4, '0'), 40 * S, 104 * S, 54 * S, HD.heat, MONO);
    label('/ 5000', 200 * S, 112 * S, 18 * S, HD.line, MONO);
    label('海面 · 方阵 100 × 50 · 第 ' + String(Math.floor(u / dur * 60)).padStart(2, '0') + ' 分', 40 * S, H - 40 * S, 16 * S, HD.line, MONO);
    spark(W - 300 * S, H * 0.3, 260 * S, 150 * S, clamp(u / dur), { title: '太阳核心', unit: '% He', from: 0.6, to: 0.965 });
    const lk = held ? 1 : clamp((u - (dur - 1.4)) / 0.25);              // lock brackets snap onto the old man, among the last warm points
    if (u > dur - 1.4) {
      const cx = fx0 + 50.5 * dx, cy = fy0 + 25.5 * dy, s = lerp(1.4, 1, 1 - Math.pow(1 - lk, 3)) * 34 * S, l = 12 * S;
      ctx.strokeStyle = HD.red; ctx.lineWidth = 2.5 * S;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.beginPath(); ctx.moveTo(cx + sx * s, cy + sy * (s - l)); ctx.lineTo(cx + sx * s, cy + sy * s); ctx.lineTo(cx + sx * (s - l), cy + sy * s); ctx.stroke(); }
      if (lk >= 1) label('锁定', cx + s + 10 * S, cy - s, 16 * S, HD.red, MONO);
    }
  }
  function morphToInk(u, drawInk, d22) {                                // the locked point opens into the woodcut
    drawInk();
    const k = clamp(u / 0.5); if (k >= 1) return;
    const cx = W * 0.2 + 50.5 * (W * 0.6 / COLS), cy = H * 0.2 + 25.5 * (H * 0.64 / ROWS), R = Math.hypot(W, H) * k * k;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, R, 0, TAU, true); ctx.clip('evenodd'); hudThermal(d22 + u, d22, true); ctx.restore();
    ctx.strokeStyle = HD.heat; ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  }

  // ================= the light: aurora & liquid colour =================
  const AU = ['#7B3FF2', '#2F5BFF', '#1FD6E8', '#E040C8', '#3A2DB0'];
  let NOISE = null;
  function noiseTex() { const c = mk(512, 512), g = c.getContext('2d'), im = g.createImageData(512, 512), r = rng(81); for (let i = 0; i < im.data.length; i += 4) { const v = r() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 18; } g.putImageData(im, 0, 0); return c; }
  function auroraSky(t, y0 = 0, y1 = H) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, y1 - y0); ctx.clip();
    ctx.fillStyle = '#07061A'; ctx.fillRect(0, y0, W, y1 - y0);
    ctx.globalCompositeOperation = 'screen';
    AU.forEach((c, i) => {
      const x = W * (0.5 + 0.38 * Math.sin(t * 0.21 + i * 1.7)), y = H * (0.3 + 0.18 * Math.cos(t * 0.17 + i * 2.3)), R = W * (0.3 + 0.05 * i);
      const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, c + 'CC'); g.addColorStop(1, c + '00'); ctx.fillStyle = g; ctx.fillRect(0, y0, W, y1 - y0);
    });
    ctx.globalCompositeOperation = 'source-over';
    for (let x = 0; x < W; x += 512) for (let y = y0; y < y1; y += 512) ctx.drawImage(NOISE, x, y);
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.5; ctx.drawImage(PAPER, 0, 0); ctx.globalAlpha = 1;   // printed on the archive's paper
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
  function sunDisc(x, y, r, glow) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, glow); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(200,230,255,0.25)'); g.addColorStop(1, 'rgba(200,230,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - glow, y - glow, glow * 2, glow * 2); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function statue(x, y, s, fill, rim, hunch = 0) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(-0.32, 0); ctx.lineTo(-0.36, -0.95); ctx.quadraticCurveTo(-0.3 - hunch * 0.2, -1.4, 0.05 + hunch * 0.15, -1.45 + hunch * 0.12); ctx.lineTo(0.34, -1.2); ctx.lineTo(0.32, 0); ctx.closePath();
    ctx.moveTo(0.2 + hunch * 0.2, -1.65 + hunch * 0.15); ctx.arc(hunch * 0.2, -1.65 + hunch * 0.15, 0.2, 0, TAU);
    ctx.fillStyle = fill; ctx.fill(); if (rim) { ctx.strokeStyle = rim; ctx.lineWidth = 0.06; ctx.stroke(); }
    ctx.restore();
  }
  function statuePath(x, y, s, hunch = 0) {                            // the same outline as statue(), left in the current path (device space)
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.beginPath();
    ctx.moveTo(-0.32, 0); ctx.lineTo(-0.36, -0.95); ctx.quadraticCurveTo(-0.3 - hunch * 0.2, -1.4, 0.05 + hunch * 0.15, -1.45 + hunch * 0.12); ctx.lineTo(0.34, -1.2); ctx.lineTo(0.32, 0); ctx.closePath();
    ctx.moveTo(0.2 + hunch * 0.2, -1.65 + hunch * 0.15); ctx.arc(hunch * 0.2, -1.65 + hunch * 0.15, 0.2, 0, TAU);
    ctx.restore();
  }
  // a suited person seen from behind: helmet on a neck ring, broad padded shoulders, arms hanging, two legs.
  // look > 0 tips the helmet back to look up; look < 0 bows it. Left in the current path, device space.
  function backPath(x, y, s, { look = 0, hunch = 0, seed = 0, waist = false } = {}) {
    const r = rng(seed), wv = 1 + (r() - 0.5) * 0.12, sh = -1.36 + hunch * 0.1, hx = hunch * 0.06, hy = -1.6 + hunch * 0.16 - look * 0.03 + Math.max(0, -look) * 0.1;
    ctx.save(); ctx.translate(x, y); ctx.scale(s * wv, s); ctx.beginPath();
    if (waist) { ctx.moveTo(0, -0.2); ctx.lineTo(-0.46, -0.2); ctx.lineTo(-0.45, -0.82); }                 // waist-up: one block below the arms, out of frame
    else {
      ctx.moveTo(-0.08, 0); ctx.lineTo(-0.27, 0); ctx.lineTo(-0.29, -0.5); ctx.lineTo(-0.31, -0.84);          // left leg, up to the hip
      ctx.lineTo(-0.4, -0.72); ctx.quadraticCurveTo(-0.46, -0.74, -0.45, -0.82);                           // left hand
    }
    ctx.lineTo(-0.42, -1.2); ctx.quadraticCurveTo(-0.42 + hx, sh - 0.02, -0.25 + hx, sh);                   // up the arm to the shoulder
    ctx.lineTo(-0.11 + hx, sh - 0.06); ctx.lineTo(-0.1 + hx, hy + 0.13);                                    // the neck ring
    ctx.lineTo(0.1 + hx, hy + 0.13); ctx.lineTo(0.11 + hx, sh - 0.06); ctx.lineTo(0.25 + hx, sh);
    ctx.quadraticCurveTo(0.42 + hx, sh - 0.02, 0.42, -1.2); ctx.lineTo(0.45, -0.82);
    if (waist) ctx.lineTo(0.46, -0.2);
    else { ctx.quadraticCurveTo(0.46, -0.74, 0.4, -0.72); ctx.lineTo(0.31, -0.84); ctx.lineTo(0.29, -0.5); ctx.lineTo(0.27, 0); ctx.lineTo(0.08, 0); ctx.lineTo(0.03, -0.52); ctx.lineTo(-0.03, -0.52); }   // between the legs
    ctx.closePath();
    ctx.moveTo(hx + 0.19, hy); ctx.ellipse(hx, hy - look * 0.02, 0.19, 0.2 - Math.abs(look) * 0.02, look * 0.25, 0, TAU);   // the helmet
    ctx.restore();
  }
  // a figure cut the way the woodcut cuts a body: horizontal knife lines whose width follows width(px, py) in [0, 1]
  // (1 = the line is as wide as its spacing, 0 = no line). Each line is one filled ribbon, so a crowd is cheap.
  function carvedFigure(x, y, s, { hunch = 0, base, line, width, sp = 6 * S, seed = 1, path = null }) {
    const r = rng(seed);
    ctx.save(); (path || (() => statuePath(x, y, s, hunch)))(); ctx.clip();
    if (typeof base === 'string') { ctx.fillStyle = base; ctx.fillRect(x - s * 0.62, y - s * 1.9, s * 1.24, s * 1.92); } else ctx.drawImage(base, 0, 0);
    ctx.fillStyle = line;
    const x0 = x - s * 0.6, x1 = x + s * 0.6, n = Math.max(8, Math.round((x1 - x0) / (5 * S)));
    for (let yy = y - s * 1.88, k = 0; yy < y + sp; yy += sp, k++) {
      const ph = r() * 6.28, top = [], bot = [];
      for (let i = 0; i <= n; i++) {
        const px = lerp(x0, x1, i / n), wob = Math.sin(px * 0.021 / S + ph) * sp * 0.12, h = sp * 0.5 * clamp(width(px, yy));
        top.push([px, yy + wob - h]); bot.push([px, yy + wob + h]);
      }
      ctx.beginPath(); ctx.moveTo(...top[0]); for (const q of top) ctx.lineTo(...q); for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(...bot[i]); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function develop(u) { const k = clamp(u / 0.8); if (k < 1) { ctx.globalAlpha = 1 - ease(k); ctx.drawImage(PAPER, 0, 0); ctx.globalAlpha = 1; } }
  function auroraField(u, t) {                                         // 28
    const hz = H * 0.6;
    auroraSky(t, 0, hz);
    ctx.save(); ctx.globalAlpha = 0.45; ctx.translate(0, hz * 1.55); ctx.scale(1, -0.55); auroraSky(t, 0, hz); ctx.restore();   // the ice: liquid glass, mirroring the sky
    ctx.fillStyle = 'rgba(7,6,26,0.35)'; ctx.fillRect(0, hz, W, H - hz);
    sunDisc(W * 0.5, hz - 6 * S, 16 * S, H * 0.55);
    const r = rng(91);
    for (let row = 0; row < 7; row++) {
      const k = row / 6, y = lerp(hz + 6 * S, H * 1.05, k * k), s = lerp(10, 120, k * k) * S, n = Math.round(lerp(60, 9, k));
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 + (row % 2) * 0.5) / n * W + (r() - 0.5) * s * 0.3, col = AU[(i + row) % 4], hunch = r() < 0.1 ? 1 : 0;
        if (s < 34 * S) { statue(x, y, s, '#0B0820', col + 'CC', hunch); continue; }
        const side = Math.sign(W * 0.5 - x) || 1;                        // the light comes from the white disc on the horizon: carve that side
        const path = () => backPath(x, y, s, { hunch, seed: row * 100 + i });
        carvedFigure(x, y, s, { hunch, path, base: '#0B0820', line: col, sp: Math.max(4, s / 26), seed: row * 100 + i,
          width: (px, py) => Math.pow(clamp(((px - x) * side / (s * 0.36) + 0.15) * 1.1), 1.6) * (0.55 + 0.45 * clamp((y - py) / (s * 1.6))) });
        ctx.save(); path(); ctx.strokeStyle = col + 'CC'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.stroke(); ctx.restore();
      }
    }
    develop(u);
  }
  function auroraShore(u, t) {                                         // 29: everyone washed out by the light; one man still printed in ink
    auroraSky(t, 0, H);
    sunDisc(W * 0.5, -H * 0.1, 30 * S, H * 1.2);
    const r = rng(93), cx = W * 0.5, cy = -H * 0.1;
    // waist-up, two rows on the shore; the helmets at about a quarter of the frame. "I" stands in the front row.
    const rows = [{ n: 6, s: 400, head: 0.24, off: 0.5 }, { n: 4, s: 560, head: 0.3, off: 0 }];
    let me = null;
    rows.forEach((row, ri) => {
      for (let i = 0; i < row.n; i++) {
        const s = (row.s + 40 * (r() - 0.5)) * S, x = (i + 0.5 + (ri ? 0 : row.off - 0.5)) / row.n * W + (r() - 0.5) * 50 * S, y = H * row.head + 1.6 * s;
        if (ri === 1 && i === 2) { me = [x, y, s]; continue; }
        const path = () => backPath(x, y, s, { look: 1, seed: 290 + ri * 10 + i, waist: true });
        ctx.save(); ctx.shadowColor = '#FFFFFF'; ctx.shadowBlur = 30 * S; path(); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill(); ctx.restore();   // the glow round each body
        const inkC = ['#2B1C63', '#1D2A6B', '#14476A', '#4A1A5C'][(i + ri) % 4];
        carvedFigure(x, y, s, { path, base: '#F6F4FF', line: inkC, sp: (ri ? 8 : 6) * S, seed: 290 + ri * 10 + i,   // the light eats the carving where it falls hardest
          width: (px, py) => { const lit = clamp(1.25 - Math.hypot(px - cx, py - cy) / (H * 1.05)); return Math.pow(1 - lit, 2.2) * 0.85; } });
      }
    });
    const [x, y, s] = me;                                               // "I": a woodcut cut-out, head down, the only body the light did not reach
    { const gx = x - s * 0.47, gy = y - s * 1.08, R = 120 * S, g = ctx.createRadialGradient(gx, gy, 0, gx, gy, R);   // the pocket is on his front: its warmth only shows round his side
      g.addColorStop(0, 'rgba(217,79,26,0.95)'); g.addColorStop(0.35, 'rgba(217,79,26,0.5)'); g.addColorStop(1, 'rgba(217,79,26,0)'); ctx.fillStyle = g; ctx.fillRect(gx - R, gy - R, 2 * R, 2 * R); }
    carvedFigure(x, y, s, { path: () => backPath(x, y, s, { look: -1, seed: 295, waist: true }), base: INK, line: COL.paper, sp: 9 * S, seed: 295,
      width: (px, py) => 0.32 * clamp((x - s * 0.12 - px) / (s * 0.3)) * clamp((py - (y - s * 1.0)) / (s * 0.2)) });
  }
  function auroraCracks(u, t) {                                        // 30: the ice breaking in lines of light, stopping at the statues
    auroraSky(t, 0, H);
    ctx.fillStyle = 'rgba(7,6,26,0.45)'; ctx.fillRect(0, H * 0.28, W, H);
    const rowY = H * 0.86;
    for (let i = 0; i < 26; i++) { const x = (i + 0.5) / 26 * W; ctx.fillStyle = '#0B0820'; ctx.beginPath(); ctx.arc(x, rowY, 13 * S, 0, TAU); ctx.fill(); ctx.strokeStyle = '#1FD6E8AA'; ctx.lineWidth = 2 * S; ctx.stroke(); }
    ctx.save(); ctx.strokeStyle = '#E9FBFF'; ctx.shadowColor = '#1FD6E8'; ctx.shadowBlur = 14 * S; ctx.lineCap = 'round';
    for (let c = 0; c < 9; c++) {                                      // each crack runs toward the statues and stops at their feet
      const q = rng(200 + c), steps = 60, start = 0.25 * c * q(), reach = clamp((u - start) / 2.4) * steps;
      let x = W * (0.1 + 0.8 * q()), y = H * (0.3 + 0.1 * q());
      ctx.lineWidth = (1.5 + 2 * q()) * S; ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < steps; s++) { x += (q() - 0.5) * 34 * S; const ny = y + (rowY - 16 * S - y) / (steps - s + 1) + q() * 4 * S; if (s < reach) ctx.lineTo(x, ny); y = ny; }
      ctx.stroke();
    }
    ctx.restore();
    for (let k = 0; k < 7; k++) {                                       // aurora curtains
      const x = W * (0.08 + k * 0.14) + Math.sin(t * 0.4 + k) * 30 * S, g = ctx.createLinearGradient(0, 0, 0, H * 0.3);
      g.addColorStop(0, AU[k % 4] + '00'); g.addColorStop(0.6, AU[k % 4] + '66'); g.addColorStop(1, AU[k % 4] + '00');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 60 * S, H * 0.3);
    }
  }

  // ================= the escort: one line, boiling =================
  const LN = { bg: '#0B1320', ink: '#DCE6F0' };
  const arc = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  // one continuous outline of a suited figure facing right: up the back (with the pack, and the slot in it), round the
  // helmet, down the front, the left hand folded to the chest pocket, down to the front foot.
  // bow > 0 lowers the head forward, bow < 0 tips it back to look up
  function figurePts(x, y, s, { hunch = 0, limp = true, bow = 0, hand = true, crack = false, slot = false } = {}) {
    const P = [];
    const hx = x + s * (0.05 + hunch * 0.25 + 0.12 * bow), hy = y - s * (1.62 - hunch * 0.18 - 0.08 * Math.max(0, bow) + 0.03 * Math.min(0, bow));
    P.push([x - s * 0.3, y], [x - s * 0.28, y - s * 0.5]);
    P.push([x - s * 0.52, y - s * 0.52]);                                         // the pack
    if (slot) P.push([x - s * 0.52, y - s * 0.66], [x - s * 0.43, y - s * 0.66], [x - s * 0.43, y - s * 0.84], [x - s * 0.52, y - s * 0.84]);
    P.push([x - s * 0.52, y - s * (1.02 - hunch * 0.05)], [x - s * 0.34, y - s * (1.05 - hunch * 0.05)]);
    P.push(...arc(x - s * 0.05 + hunch * s * 0.1, y - s * 1.1, s * 0.3 + hunch * s * 0.06, Math.PI, Math.PI * 1.5, 10));
    const a0 = Math.PI * 0.6 + bow * 0.5;
    P.push(...arc(hx, hy, s * 0.2, a0, a0 + Math.PI * 1.8, 22));
    if (crack) P.push([hx + s * 0.13, hy - s * 0.08], [hx + s * 0.03, hy + s * 0.0], [hx + s * 0.11, hy + s * 0.05], [hx + s * 0.02, hy + s * 0.14]);
    P.push([x + s * 0.3, y - s * 1.2], [x + s * 0.33, y - s * 0.6]);
    if (hand) P.push([x + s * 0.12, y - s * 0.95], [x - s * 0.02, y - s * 1.05], [x + s * 0.1, y - s * 0.9]);
    P.push([x + s * 0.3, y - s * 0.5], [x + s * (limp ? 0.42 : 0.3), y]);
    return P;
  }
  function boil(P, seed, amp) { const r = rng(seed); return P.map(([x, y]) => [x + (r() - 0.5) * amp, y + (r() - 0.5) * amp]); }
  // draw the first `frac` of the polyline; the points are re-jittered on every drawing (= every two frames) unless frozen
  function drawLine(P, frac, d, { tip = 1, alpha = 1 } = {}) {
    const Q = boil(P, 1000 + d, 1.4 * S);
    let total = 0; const L = [0]; for (let i = 1; i < Q.length; i++) { total += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); L.push(total); }
    const lim = total * clamp(frac); let tipP = Q[0];
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = LN.ink; ctx.lineWidth = 3 * S; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(Q[0][0], Q[0][1]);
    for (let i = 1; i < Q.length; i++) {
      if (L[i] <= lim) { ctx.lineTo(Q[i][0], Q[i][1]); tipP = Q[i]; continue; }
      const k = (lim - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]); tipP = [lerp(Q[i - 1][0], Q[i][0], k), lerp(Q[i - 1][1], Q[i][1], k)]; ctx.lineTo(...tipP); break;
    }
    ctx.stroke(); ctx.restore();
    if (tip > 0) { const g = ctx.createRadialGradient(tipP[0], tipP[1], 0, tipP[0], tipP[1], 22 * S); g.addColorStop(0, `rgba(235,245,255,${0.9 * tip})`); g.addColorStop(1, 'rgba(235,245,255,0)'); ctx.fillStyle = g; ctx.fillRect(tipP[0] - 22 * S, tipP[1] - 22 * S, 44 * S, 44 * S); }
  }
  function horizonPts(y, x0, x1, seed = 101) {                         // the horizon, the far statues drawn as bumps of the same line
    const P = [[x0, y]], r = rng(seed);
    for (let x = x0 + 40 * S; x < x1 - 30 * S; x += (46 + 30 * r()) * S) {
      const s = (22 + 10 * r()) * S, hu = r() < 0.12 ? 0.12 : 0;           // shoulders, a helmet, shoulders; now and then a hunched one
      P.push([x, y], [x + s * 0.04, y - s * 0.62], [x + s * 0.2, y - s * (0.74 - hu)], ...arc(x + s * (0.36 + hu), y - s * (0.95 - hu * 1.5), s * 0.17, Math.PI * 0.75, Math.PI * 2.25, 8), [x + s * 0.52, y - s * 0.74], [x + s * 0.68, y - s * 0.62], [x + s * 0.72, y]);
    }
    P.push([x1, y]); return P;
  }
  function lineBg() { ctx.fillStyle = LN.bg; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 0.06; ctx.drawImage(PAPER, 0, 0); ctx.globalAlpha = 1; }
  function lineArt(id, u, dur, d) {
    lineBg();
    if (id === '32') {                                                  // the horizon, the statues, and one small walking man
      const y = H * 0.64, walkX = W * 0.56;
      const P = horizonPts(y, 0, walkX - 60 * S).concat(figurePts(walkX, y, 150 * S, { limp: true, hand: true }), horizonPts(y, walkX + 60 * S, W, 102).slice(1));
      drawLine(P, u / dur * 1.05, d, { tip: u / dur * 1.05 < 1 ? 1 : 0 });
    } else if (id === '33') {                                           // the hunched statue: the same crack, the empty slot; a hand takes a battery out
      const y = H * 0.94, x = W * 0.34, s = 380 * S;
      const P = [[-30 * S, y], [x - s * 0.3, y]].slice(0, 1).concat(figurePts(x, y, s, { hunch: 1, limp: false, hand: false, crack: true, slot: true }));
      P.push([W + 30 * S, y], [W + 30 * S, H * 0.5]);                    // the line runs off the right edge and comes back in as an arm
      P.push([W * 0.86, H * 0.5], [W * 0.78, H * 0.47], [W * 0.735, H * 0.45],
             [W * 0.735, H * 0.41], [W * 0.665, H * 0.41], [W * 0.665, H * 0.6], [W * 0.735, H * 0.6], [W * 0.735, H * 0.56],   // the battery in the fingers
             [W * 0.78, H * 0.62], [W * 0.86, H * 0.6], [W + 30 * S, H * 0.6]);
      const fr = u / dur * 1.12;
      drawLine(P, fr, d, { tip: fr < 1 ? 1 : 0 });
    } else if (id === '34') {                                           // the battery goes into the slot. Click. The fill never comes
      const cx = W * 0.47, cy = H * 0.5, sw = 270 * S, sh = 400 * S, pad = 34 * S, inK = io(clamp((u - 0.3) / 1.7)), CLICK = 2.0;
      const slotP = [[cx - sw / 2 - pad, cy - sh / 2 - pad], [cx + sw / 2 + pad, cy - sh / 2 - pad], [cx + sw / 2 + pad, cy + sh / 2 + pad], [cx - sw / 2 - pad, cy + sh / 2 + pad], [cx - sw / 2 - pad, cy - sh / 2 - pad]];
      const bx = lerp(W * 1.15, cx, inK);
      const batt = [[bx - sw / 2, cy - sh / 2], [bx + sw / 2, cy - sh / 2], [bx + sw / 2, cy + sh / 2], [bx - sw / 2, cy + sh / 2], [bx - sw / 2, cy - sh / 2]];
      const after = u - CLICK, frozen = after > 0.5;                    // half a second after the click the line stops boiling: the drawing has died
      const dd = frozen ? Math.round((CLICK + 0.5) * 12) : d;
      drawLine(slotP, 1, dd, { tip: 0 });
      drawLine(batt, 1, dd + 1, { tip: after < 0 ? 1 : clamp(1 - after / 0.5) });
    } else if (id === '35') {                                           // a line rises from his head to a star; then his head is redrawn, lowered
      const y = H * 1.02, x = W * 0.5, s = 420 * S;
      const bow = u < 1.8 ? -0.7 : lerp(-0.7, 0.9, ease(clamp((u - 1.8) / 1.0)));
      const P = figurePts(x, y, s, { limp: true, hand: true, bow });
      const hx = x + s * (0.05 + 0.12 * -0.7), hy = y - s * (1.62 - 0.03 * 0.7) - s * 0.22;
      const up = clamp(u / 1.5), starY = H * 0.08;
      drawLine(P, 1, d, { tip: 0 });
      if (u < 1.8) drawLine([[hx, hy], [hx, lerp(hy, starY, up)]], 1, d, { tip: up < 1 ? 1 : 0, alpha: u < 1.5 ? 1 : 1 - (u - 1.5) / 0.3 });
      if (up >= 1) { ctx.fillStyle = LN.ink; ctx.beginPath(); ctx.arc(hx, starY, 4 * S, 0, TAU); ctx.fill(); }
    }
  }
  // 36's starting picture: rows of statues in line, seen from above as the camera begins to rise
  function lineField(d) {
    lineBg();
    for (let k = 0; k < 6; k++) { const y = H * (0.3 + k * 0.13); drawLine(horizonPts(y, 0, W, 110 + k), 1, d + k, { tip: 0, alpha: 0.5 + 0.1 * k }); }
  }


  // ================= 23: the hour, in the witnesses' woodcut =================
  // The locked point opens into a woodcut of the formation, the camera sinking to the ice. The thirty still warm go out
  // one by one on the shared table; the old man, front and centre, is the last.
  let FROST = null, MASK = null;
  function frostTex() {                                                // white frost, carved as specks
    const c = mk(W, H), g = c.getContext('2d'), r = rng(140); g.fillStyle = COL.paper;
    for (let i = 0; i < W * H / 70; i++) { const z = (0.7 + 1.9 * r()) * S; g.globalAlpha = 0.45 + 0.55 * r(); g.fillRect(r() * W, r() * H, z, z * (0.5 + r() * 0.6)); }
    return c;
  }
  function statueShape(g, x, yF, sc, old) {
    const h = 1.7 * sc, w = 0.5 * sc, hunch = old ? 0.14 : 0, hx = x + hunch * sc, hy = yF - h * (0.9 - hunch * 0.45);
    g.beginPath(); g.roundRect(x - w / 2, yF - h * 0.78, w, h * 0.78, w * 0.3); g.moveTo(hx + w * 0.38, hy); g.arc(hx, hy, w * 0.38, 0, TAU);
    return [hx, hy, w];
  }
  function hourInk(u, d22, d23) {
    ctx.drawImage(INK, 0, 0);
    const e = io(clamp(u / d23)), camH = lerp(7, 1.7, e), yH = H * lerp(-0.9, 0.38, e), f = H * 1.05, gap = 1.3, camZ = 25 * gap - 5.14;
    ctx.strokeStyle = COL.paper; ctx.globalAlpha = 0.35;              // the sea ice, cut in long horizontal strokes
    for (let q = 1; q < 40; q++) { const z = 0.8 * Math.pow(1.12, q), y = yH + camH * f / z; if (y < 0 || y > H) continue; ctx.lineWidth = Math.max(0.6, 1.8 * S * 6 / z); ctx.beginPath(); for (let x = (q * 53) % 90 * S; x < W; x += 140 * S) { ctx.moveTo(x, y); ctx.lineTo(x + 70 * S, y); } ctx.stroke(); }
    ctx.globalAlpha = 1;
    const mg = MASK.getContext('2d'); mg.clearRect(0, 0, W, H); mg.fillStyle = '#fff';
    const warm = []; let crack = null;
    for (let j = ROWS - 1; j >= 0; j--) {
      const z = j * gap - camZ; if (z < 2.3) continue;
      const sc = f / z, yF = yH + camH * sc;
      if (yF - 1.8 * sc > H || yF < 0) continue;
      const half = (W / 2) / sc / gap + 1;
      for (let i = Math.max(0, Math.floor(50 - half)); i <= Math.min(COLS - 1, Math.ceil(50 + half)); i++) {
        const k = j * COLS + i, x = W / 2 + (i - 50) * gap * sc, old = k === OLD_MAN;
        const [hx, hy, w] = statueShape(ctx, x, yF, sc, old);
        ctx.fillStyle = COL.ink; ctx.fill(); ctx.globalAlpha = clamp(1.1 - z / 60); ctx.strokeStyle = COL.paper; ctx.lineWidth = Math.max(0.8, sc * 0.02); ctx.stroke(); ctx.globalAlpha = 1;
        statueShape(mg, x, yF, sc, old); mg.fill();
        if (HOUR.t[k] > d22 + u) warm.push([x, yF - 1.7 * sc * 0.5, sc]);
        if (old) crack = [hx, hy, w];
      }
    }
    mg.globalCompositeOperation = 'source-in'; mg.drawImage(FROST, 0, 0); mg.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.8; ctx.drawImage(MASK, 0, 0); ctx.globalAlpha = 1;
    if (crack) { const [hx, hy, w] = crack; ctx.strokeStyle = COL.paper; ctx.lineWidth = Math.max(1.5, w * 0.06); ctx.beginPath(); ctx.moveTo(hx - w * 0.26, hy - w * 0.22); ctx.lineTo(hx - w * 0.02, hy + w * 0.02); ctx.lineTo(hx + w * 0.16, hy + w * 0.26); ctx.stroke(); }
    ctx.fillStyle = COL.spot; for (const [x, y, sc] of warm) { ctx.beginPath(); ctx.arc(x, y, Math.max(2.2 * S, 0.06 * sc), 0, TAU); ctx.fill(); }
  }

  // ================= 13: the verdict, by show of hands, tallied in 正 =================
  function verdict(u) {
    ctx.drawImage(INK, 0, 0);
    const vx = W / 2, vy = H * 0.34, f = H * 0.95, camH = 1.6, r = rng(130), items = [];
    for (let row = 0; row < 70; row++) {                               // the crowds that line the road, both sides, deepening into the distance
      const z = 4.6 + row * 0.9;
      for (const side of [-1, 1]) for (let c = 0; c < 9; c++) items.push({ z: z + r() * 0.6, x: side * (2.6 + c * 0.62 + r() * 0.3), crowd: true, d: r(), lean: r() - 0.5 });
    }
    for (let g = 0; g < 7; g++) for (let q = 0; q < 9; q++) for (let c = 0; c < 4; c++)   // the column, in groups, walking away down the middle
      items.push({ z: 6 + g * 9.5 + q * 0.75 + u * 1.1 + r() * 0.2, x: -1.1 + c * 0.73 + (r() - 0.5) * 0.15, crowd: false, d: r() });
    items.sort((a, b) => b.z - a.z);
    for (const p of items) {
      const sc = f / p.z, x = vx + p.x * sc, yF = vy + camH * sc, h = 1.7 * sc, w = 0.46 * sc;
      if (x < -w * 3 || x > W + w * 3 || yF - h > H) continue;
      const fog = clamp(1.15 - p.z / 60);
      ctx.globalAlpha = fog;
      if (p.crowd) {                                                   // ink bodies outlined by the knife; arms carved white as they rise
        const raise = ease(clamp((u - 0.3 - p.z * 0.012 - p.d * 0.25) / 0.35));
        ctx.fillStyle = COL.ink; ctx.strokeStyle = COL.paper; ctx.lineWidth = Math.max(0.8, sc * 0.025);
        ctx.beginPath(); ctx.roundRect(x - w / 2, yF - h * 0.8, w, h * 0.8, w * 0.3); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, yF - h * 0.9, w * 0.36, 0, TAU); ctx.fill(); ctx.stroke();
        if (raise > 0) {
          const sx = x + (p.x > 0 ? -w * 0.38 : w * 0.38), sy = yF - h * 0.74, a = lerp(Math.PI * 0.5, -Math.PI * 0.5 + p.lean * 0.4, raise), L = h * 0.62;
          ctx.strokeStyle = COL.paper; ctx.lineWidth = Math.max(1.2, sc * 0.09); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * L * 0.2, sy + Math.sin(a) * L); ctx.stroke();
        }
      } else {                                                         // the condemned: solid ink, a white rim cut by the knife
        ctx.fillStyle = COL.ink; ctx.strokeStyle = COL.paper; ctx.lineWidth = Math.max(0.8, sc * 0.018);
        ctx.beginPath(); ctx.roundRect(x - w / 2, yF - h * 0.8, w, h * 0.8, w * 0.3); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, yF - h * 0.9, w * 0.36, 0, TAU); ctx.fill(); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    tally(u);
  }
  let TCELLS = null;
  function tally(u) {
    if (!TCELLS) TCELLS = tallyCells(W / H);
    const { nx, ny, cells, strokes } = TCELLS, cell = H / 26.8, ox = (W - nx * cell) / 2, oy = (H - ny * cell) / 2;
    const n = tallyCount(u, strokes), SEG = [[0.16, 0.2, 0.84, 0.2], [0.5, 0.2, 0.5, 0.84], [0.5, 0.52, 0.78, 0.52], [0.27, 0.48, 0.27, 0.84], [0.1, 0.84, 0.9, 0.84]];
    ctx.save(); ctx.strokeStyle = COL.paper; ctx.lineWidth = cell * 0.1; ctx.lineCap = 'butt';
    for (let m = 0; m < n; m++) {
      const [cx, cy] = cells[Math.floor(m / 5)], [a, b, c, d] = SEG[m % 5], j = Math.sin(m * 12.7) * 0.04;
      const x0 = ox + cx * cell, y0 = oy + cy * cell;
      ctx.globalAlpha = m >= n - 6 ? 1 : 0.86;
      ctx.beginPath(); ctx.moveTo(x0 + (a + j) * cell, y0 + (b - j) * cell); ctx.lineTo(x0 + (c - j) * cell, y0 + (d + j) * cell); ctx.stroke();
    }
    ctx.restore();
  }

  // ================= 08–09: the rumour takes over the archive's captions =================
  function ransomLine(str, since) {                                    // the caption is cut up and pasted back as a ransom note
    const r = rng(hashStr(str)), chars = [...str], base = 42 * S, sizes = chars.map(() => base * (0.88 + 0.32 * r()));
    const total = sizes.reduce((a, b) => a + b * 1.2, 0); let x = W / 2 - total / 2;
    chars.forEach((ch, i) => {
      const s = sizes[i], at = i * 0.075, rot = (r() - 0.5) * 0.3, dy = (r() - 0.5) * base * 0.25, kind = KINDS[Math.floor(r() * KINDS.length)];
      if (since >= at) { const fresh = since - at < 1 / 12 + 1e-3; scrap(ctx, ch, x + s * 0.6, H - 70 * S + dy, s * (fresh ? 1.18 : 1), rot, kind); }
      x += s * 1.2;
    });
  }
  const STRIPS = new Map();
  function strip(str, gen) {                                           // one photocopy of the caption; each generation a copy of the last
    const key = str + gen; if (STRIPS.has(key)) return STRIPS.get(key);
    const px = 40, w = Math.ceil(px * ([...str].length + 1.6)), h = Math.ceil(px * 2), c = mk(w, h), g = c.getContext('2d'), r = rng(hashStr(key));
    g.fillStyle = gen ? `rgb(${236 - gen * 6},${233 - gen * 6},${224 - gen * 7})` : '#ECE8DC'; g.fillRect(0, 0, w, h);
    g.font = `700 ${px}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#121110';
    if (gen) { g.strokeStyle = '#121110'; g.lineWidth = gen * 0.7; g.strokeText(str, w / 2, h / 2); }   // the toner fattens the strokes
    g.fillText(str, w / 2, h / 2);
    g.fillStyle = 'rgba(18,17,16,0.8)'; for (let i = 0; i < gen * 90; i++) g.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r());   // toner specks
    if (gen) { g.fillStyle = `rgba(18,17,16,${0.15 + gen * 0.08})`; g.fillRect(0, 0, w, 3 + gen); g.fillRect(0, h - 2 - gen, w, 2 + gen); }  // the copier's grey edges
    STRIPS.set(key, c); return c;
  }
  function copyLine(str, since) {                                      // the caption is photocopied: 1, 2, 4 … 1023 copies, until it is the whole frame
    text(str, W / 2, H - 64 * S, 40 * S, 700, COL.ink, { outline: COL.paper });
    const base = strip(str, 0), bw = 560 * S, bh = bw * base.height / base.width;
    for (let k = 0; k < COPIES; k++) {
      const t0 = copyTime(k); if (since < t0) break;
      const r = rng(700 + k), n = 1 << k, fresh = since - t0 < 1 / 12 + 1e-3, img = strip(str, Math.min(5, k));
      for (let q = 0; q < n; q++) {
        const x = k === 0 ? W / 2 + 14 * S : r() * W, y = k === 0 ? H - 60 * S : r() * H, rot = k === 0 ? -0.04 : (r() - 0.5) * 0.6, s = k === 0 ? 1 : 0.45 + 0.6 * r();
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot); if (fresh) ctx.globalAlpha = 0.85;
        if (k < 4) { ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 6 * S; } ctx.drawImage(img, -bw * s / 2, -bh * s / 2, bw * s, bh * s); ctx.restore();
      }
      lightBar(since - t0, k);
    }
  }

  function init() { HEX = hexTex(); NEWS = newsTex(); LEAF_ST = [1, 2, 3].map(buildLeaf2); LEAF2 = LEAF_ST[2]; PRINTOUT = buildPrintout(); FACES = buildFaces(); [DOT, DOTOFF] = dotSprites(); NOISE = noiseTex(); FROST = frostTex(); MASK = mk(W, H); }
  return { init, bauhaus, flat, diptych, push, collageRun, collageCrowd, hudThermal, morphToInk, auroraField, auroraShore, auroraCracks, lineArt, lineField, hourInk, verdict, tally, ransomLine, copyLine };
}
