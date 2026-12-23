/* ---------- 72 · the visible brush (看得见的笔) ----------
 * A speckled-bamboo brush drawn over the sheet in the exact pose the simulation is using: the
 * handle leans as it is held, the tuft shortens and folds under pressure, and its tip trails or
 * swings beside the belly just as the footprint does on the paper. The same view follows the
 * painter's hand, the opening demonstration and every replay, so a scroll sent by someone else
 * is painted again by a brush you can watch.
 *
 * It lives on a small canvas that is moved by a transform; only the pose is redrawn. Heights
 * above the paper are shown in an oblique projection (up and a little to the right).
 */
const BV = { size: 640, up: [0.24, -0.87], sun: [0.5, 0.34], handle: 236 };

class BrushView {
  constructor(studio) {
    this.s = studio;
    this.cv = $('brushCv'); this.g = this.cv.getContext('2d');
    this.on = true; this.alpha = 0; this.z = 26; this.lean = [...POSES.zhong];
    this.over = null;            // client position of a hovering mouse
    this.fly = null;             // {x0, y0, x1, y1, t0, t1}: the demonstration's hand between strokes
    this.tex = new Map();
    this.last = '';
  }

  /* What the brush should look like right now, or null when there is nothing to show. */
  target(now) {
    const s = this.s, r = s.cv.getBoundingClientRect(), k = r.width / s.sim.W;
    const at = (cx, cy) => [r.left + cx * k, r.top + (s.sim.H - cy) * k];
    const p = s.ptr;
    if (s.mode === 'replay') return this._replayTarget(at, k, r);
    if (s.effects.length && s.effects[0].hand) return this._writing(s.effects[0], at, k);
    if (p && p.brush) {
      if (p.pen) return null;                           // a real pen is already in the hand
      const b = p.brush, [x, y] = at(b.x, b.y);
      return { x, y, q: [b.q[0] * k, -b.q[1] * k], r: b.prev.r * k, R: b.o.R * k, z: 0, lean: [b.lean[0], -b.lean[1]], load: b.load, hue: s.hue, shade: s.shade, water: s.tool === 'water' };
    }
    const idle = (x, y, z, R = s.size) => ({ x, y, q: [0, 0], r: 0, R, z, lean: s.lean, load: s.load, hue: s.hue, shade: s.shade, water: s.tool === 'water' });
    if (this.fly) {
      const f = this.fly, t = clamp((now - f.t0) / Math.max(1, f.t1 - f.t0), 0, 1), e = t * t * (3 - 2 * t);
      const hop = Math.min(40, 8 + Math.hypot(f.x1 - f.x0, f.y1 - f.y0) * 0.12);
      return idle(lerp(f.x0, f.x1, e), lerp(f.y0, f.y1, e), 2 + hop * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)));
    }
    if (this.over && !p && (s.tool === 'brush' || s.tool === 'water') && this.over.x >= r.left && this.over.x <= r.right && this.over.y >= r.top && this.over.y <= r.bottom)
      return idle(this.over.x, this.over.y, 11);
    return null;
  }
  /* The inscription is laid down through a mask; the brush follows the writing order inside it. */
  _writing(fx, at, k) {
    const s = this.s, d = fx.e.d, m = fx.e._m, H = m.hand;
    if (!H || !H.length) return null;
    const f = clamp((s.step - fx.s0) / fx.dur * (1 + 0.7 / m.chars), 0, 1) * (H.length - 1);
    const i = Math.min(Math.floor(f), H.length - 2), t = f - i;
    if (i < 0) return null;
    const hx = lerp(H[i][0], H[i + 1][0], t), hy = lerp(H[i][1], H[i + 1][1], t);
    const [x, y] = at(d.x + hx, d.y - hy);
    const R = d.cell * k * 0.12, press = 0.55 + 0.45 * Math.sin(f * 1.7);
    return { x, y, q: [-R * 0.7, -R * 0.9], r: R * press, R: R * 1.5, z: 0, lean: POSES.zhong, load: 1, hue: s.hue, shade: Math.min(s.shade, 1), ink: d.pig, water: false };
  }
  _replayTarget(at, k, r) {
    const s = this.s, h = s.hand;
    if (s.effects.length && s.effects[0].hand) return this._writing(s.effects[0], at, k);
    if (!h || !h.b) return null;
    const [R, lx, ly] = h.b, base = { R: R * k, lean: [lx, -ly], load: 0.8, ink: h.p.pig, water: h.p.pig[0] + h.p.pig[1] + h.p.pig[2] === 0 };
    const [x, y] = at(h.x, h.y);
    if (s.step - h.step <= 4) return { ...base, x, y, q: [h.qx * k, -h.qy * k], r: h.r * k, z: 0 };
    // between strokes: travel to where the next one starts
    const n = h.next;
    if (!n || n.s <= h.step) return s.step - h.step < 60 ? { ...base, x, y, q: [0, 0], r: 0, z: 14 } : null;
    const span = Math.min(n.s - h.step, 150), t = clamp(1 - (n.s - s.step) / span, 0, 1), e = t * t * (3 - 2 * t);
    const [nx, ny] = at(n.x, n.y);
    return { ...base, x: lerp(x, nx, e), y: lerp(y, ny, e), q: [0, 0], r: 0, z: 4 + 26 * Math.sin(Math.PI * clamp(0.15 + t * 0.85, 0, 1)) };
  }

  tick(now) {
    const T = this.on ? this.target(now) : null;
    this.alpha = T ? lerp(this.alpha, 1, 0.3) : this.alpha * 0.72;
    const live = this.on && !!(T || this.fly) || (this.on && this.over && (this.s.tool === 'brush' || this.s.tool === 'water') && !this.s.penPose);
    if (live !== this._cur) { this._cur = live; $('sheet').classList.toggle('brushon', !!live); }
    if (!T && this.alpha < 0.02) { if (this.shown) { this.cv.style.display = 'none'; this.shown = false; this.last = ''; } return; }
    if (T) {
      this.z = lerp(this.z, T.z, T.z < this.z ? 0.5 : 0.35);
      this.lean = [lerp(this.lean[0], T.lean[0], 0.25), lerp(this.lean[1], T.lean[1], 0.25)];
      this.pose = T;
    }
    const P = this.pose;
    if (!this.shown) { this.cv.style.display = 'block'; this.shown = true; }
    const S = BV.size;
    this.cv.style.transform = `translate3d(${(P.x - S / 2).toFixed(1)}px,${(P.y - S / 2).toFixed(1)}px,0)`;
    this.cv.style.opacity = this.alpha.toFixed(2);
    const key = [P.q[0], P.q[1], P.r, P.R, this.z, this.lean[0] * 60, this.lean[1] * 60, P.load * 8, P.hue, P.shade, P.water ? 1 : 0].map(v => Math.round(v * 4)).join();
    if (key !== this.last) { this.last = key; this.draw(P); }
  }

  /* Pigment colour as it looks soaked into hair. */
  _ink(P) {
    if (P.water) return [150, 158, 158];
    const h = P.ink || HUES[P.hue].pig, c = P.ink ? 2.6 : Math.max(1.1, SHADES[P.shade].conc * 0.7);
    return h.map(v => Math.round(Math.pow(Math.pow(0.8, 2.2) * Math.exp(-v * c), 1 / 2.2) * 255));
  }

  /* The handle is turned once per width and then only rotated and foreshortened. */
  _handle(hw) {
    const key = Math.round(hw * 2);
    if (this.tex.has(key)) return this.tex.get(key);
    hw = key / 2;
    const L = BV.handle, k = 3, W = hw * 2, c = document.createElement('canvas');
    c.width = (L + 8) * k; c.height = (W + 8) * k;
    const g = c.getContext('2d'), rng = mulberry32(51);
    g.scale(k, k); g.translate(4, 4);
    const round = (x0, x1, base, hi, lo) => {
      const gr = g.createLinearGradient(0, 0, 0, W);
      gr.addColorStop(0, rgba(mixc(base, lo, 0.45))); gr.addColorStop(0.2, rgba(hi)); gr.addColorStop(0.36, rgba(mixc(base, hi, 0.35)));
      gr.addColorStop(0.62, rgba(base)); gr.addColorStop(1, rgba(lo));
      g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, W);
    };
    const bamboo = [192, 150, 92], bhi = [240, 220, 170], blo = [96, 62, 30], horn = [44, 32, 30], hhi = [150, 124, 108], hlo = [14, 10, 10];
    const fe = 20, cap = L - 11;
    round(fe, cap, bamboo, bhi, blo);
    g.save(); g.beginPath(); g.rect(fe, 0, cap - fe, W); g.clip();
    for (let i = 0; i < 26; i++) {                         // 湘妃竹 tear marks
      const x = fe + 34 + rng() * (cap - fe - 40), y = rng() * W, a = 1.2 + rng() * 4.2, b = a * (0.35 + rng() * 0.3);
      g.fillStyle = `rgba(86,40,30,${0.25 + rng() * 0.35})`; g.beginPath(); g.ellipse(x, y, a, b, rng() * 0.6, 0, TAU); g.fill();
      if (rng() < 0.5) { g.fillStyle = 'rgba(214,170,116,.55)'; g.beginPath(); g.ellipse(x + a * 0.15, y, a * 0.45, b * 0.45, 0, 0, TAU); g.fill(); }
    }
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(90,60,28,${rng() * 0.12})`; g.lineWidth = 0.4; const y = rng() * W, x = fe + rng() * L * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + rng() * 60, y + (rng() - 0.5)); g.stroke(); }
    g.restore();
    for (const x of [fe + L * 0.34, fe + L * 0.67]) {      // nodes
      round(x - 1.6, x + 1.6, mixc(bamboo, blo, 0.35), bhi, blo);
      g.fillStyle = 'rgba(70,42,20,.55)'; g.fillRect(x - 0.5, -0.4, 1, W + 0.8);
    }
    if (hw >= 4) {                                         // maker's mark, cut into the bamboo and filled with green
      g.save(); g.fillStyle = 'rgba(34,64,46,.8)'; g.font = `${Math.min(W * 0.62, 11)}px "Ma Shan Zheng", "Kaiti SC", serif`; g.textBaseline = 'middle'; g.textAlign = 'center';
      [...'墨池'].forEach((ch, i) => { g.save(); g.translate(fe + 24 + i * Math.min(W * 0.72, 12.5), W * 0.52); g.rotate(-Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); });
      g.restore();
    }
    round(0, fe, horn, hhi, hlo); round(fe - 2.4, fe - 1.2, [150, 112, 60], [236, 208, 150], [84, 56, 26]);
    round(cap, L, horn, hhi, hlo); round(cap + 1.2, cap + 2.4, [150, 112, 60], [236, 208, 150], [84, 56, 26]);
    const t = { c, L, W, k };
    this.tex.set(key, t);
    return t;
  }

  /* The handle's shadow, prepared once: tight and dark where it leaves the tuft, wide and faint
     towards the raised end. */
  _shadow() {
    if (this.sh) return this.sh;
    const w = 160, h = 56, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / (w - 1), v = (y + 0.5) / h * 2 - 1, s = lerp(0.26, 0.5, u), o = (y * w + x) * 4;
      d.data[o] = 28; d.data[o + 1] = 24; d.data[o + 2] = 20;
      d.data[o + 3] = 255 * lerp(0.34, 0.05, Math.sqrt(u)) * Math.exp(-v * v / (s * s)) * smooth(0, 0.04, u) * smooth(1, 0.8, u);
    }
    g.putImageData(d, 0, 0);
    return this.sh = c;
  }

  draw(P) {
    const g = this.g, S = BV.size, D = Math.min(window.devicePixelRatio || 1, 2);
    if (this.cv.width !== S * D) { this.cv.width = this.cv.height = S * D; }
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, S, S); g.translate(S / 2, S / 2);
    const [lx, ly] = this.lean, hz = Math.sqrt(Math.max(0.05, 1 - lx * lx - ly * ly)), z0 = P.z === 0 ? 0 : this.z;
    const pj = (x, y, z) => [x + z * BV.up[0], y + z * BV.up[1]], sd = (x, y, z) => [x + z * BV.sun[0], y + z * BV.sun[1]];
    const hw = clamp(2.6 + P.R * 0.26, 3, 10), len = clamp(P.R * 3.1 + 5, 13, 118);
    const ql = Math.hypot(P.q[0], P.q[1]), laid = Math.min(ql, len * 0.75), stand = len - laid * 0.8 - Math.min(P.r * 0.5, len * 0.15);
    const F = [lx * stand, ly * stand, z0 + hz * stand];                 // where the hair leaves the handle
    const E = [F[0] + lx * BV.handle, F[1] + ly * BV.handle, F[2] + hz * BV.handle];

    // shadow: darkest and tightest at the paper, softer the higher the handle rises. The tuft's is cast by a
    // shape parked off the canvas.
    const shade = (a, b, w0, w1, blur, alpha) => {
      const o = 4000, n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n;
      g.save(); g.shadowColor = `rgba(28,24,20,${alpha})`; g.shadowBlur = blur * D; g.shadowOffsetX = o * D; g.fillStyle = '#000';
      g.beginPath(); g.moveTo(a[0] - o + nx * w0, a[1] + ny * w0); g.lineTo(b[0] - o + nx * w1, b[1] + ny * w1); g.lineTo(b[0] - o - nx * w1, b[1] - ny * w1); g.lineTo(a[0] - o - nx * w0, a[1] - ny * w0); g.closePath(); g.fill();
      g.restore();
    };
    const sF = sd(...F), sE = sd(...E), s0 = sd(0, 0, z0), sl = Math.hypot(sE[0] - sF[0], sE[1] - sF[1]);
    shade(s0, sF, Math.max(1, P.r * 0.7), Math.max(hw, P.r * 0.8), 3 + z0 * 0.2, 0.3);
    g.save(); g.translate(sF[0], sF[1]); g.rotate(Math.atan2(sE[1] - sF[1], sE[0] - sF[0]));
    g.drawImage(this._shadow(), -hw, -hw * 3.2, sl + hw, hw * 6.4); g.restore();

    // tuft: from the ferrule down to the belly, then out along the paper to the tip
    const T = [P.q[0], P.q[1], z0], a = pj(...F), d = pj(...T);
    const bend = ql > 1 ? [P.q[0] * 0.08, P.q[1] * 0.08, z0] : [lx * len * 0.35, ly * len * 0.35, z0 + hz * len * 0.35];
    const b = pj(F[0] - lx * stand * 0.62, F[1] - ly * stand * 0.62, F[2] - hz * stand * 0.62), c = pj(...bend);
    const wb = Math.max(hw * 1.12, Math.min(P.r, len * 0.5)), N = 18, Lp = [], Rp = [], mid = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      const x = u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], y = u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1];
      let tx = 3 * u * u * (b[0] - a[0]) + 6 * u * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]), ty = 3 * u * u * (b[1] - a[1]) + 6 * u * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1]);
      const n = Math.hypot(tx, ty) || 1; tx /= n; ty /= n;
      const peak = ql > 1 ? 0.62 : 0.34;
      const w = t < peak ? lerp(hw * 0.96, wb, smooth(0, peak, t)) : 0.5 + wb * Math.pow(1 - Math.pow((t - peak) / (1 - peak), ql > 1 ? 1.9 : 1.25), 1.15);
      Lp.push([x - ty * w, y + tx * w]); Rp.push([x + ty * w, y - tx * w]); mid.push([x, y, tx, ty, w]);
    }
    const ink = this._ink(P), hair = [176, 128, 74], soak = P.water ? 0.35 : 1;
    const gr = g.createLinearGradient(a[0], a[1], d[0], d[1]);
    gr.addColorStop(0, rgba(hair)); gr.addColorStop(0.16, rgba(mixc(hair, ink, 0.45 * soak))); gr.addColorStop(0.42, rgba(mixc(hair, ink, 0.94 * soak))); gr.addColorStop(1, rgba(P.water ? mixc(hair, ink, 0.6) : dark(ink, 0.12)));
    g.beginPath(); g.moveTo(...Lp[0]); for (const q of Lp) g.lineTo(...q); for (const q of Rp.reverse()) g.lineTo(...q); g.closePath();
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.lineCap = 'round';                                   // wet gleam along the lit side, then single hairs
    for (const [w, al] of [[0.5, 0.07], [0.3, 0.09], [0.14, 0.13]]) {
      g.strokeStyle = `rgba(255,250,240,${al * (P.water ? 1.6 : 1)})`; g.lineWidth = Math.max(0.8, wb * w);
      g.beginPath(); for (let i = 2; i < N * 0.66; i++) { const m = mid[i], x = m[0] + m[3] * m[4] * 0.45, y = m[1] - m[2] * m[4] * 0.45; i === 2 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
    }
    g.lineWidth = 0.6;
    for (let h = -3; h <= 3; h++) {
      g.strokeStyle = h % 2 ? 'rgba(20,14,10,.28)' : 'rgba(240,224,196,.12)';
      g.beginPath(); mid.forEach((m, i) => { const o = h / 3.6 * m[4]; i ? g.lineTo(m[0] + m[3] * o, m[1] - m[2] * o) : g.moveTo(m[0] + m[3] * o, m[1] - m[2] * o); }); g.stroke();
    }
    g.restore();

    // handle: the turned texture, rotated onto its projected axis; nearer the eye it widens a little
    const h = this._handle(hw), e = pj(...E), ax = e[0] - a[0], ay = e[1] - a[1], al = Math.hypot(ax, ay);
    g.save(); g.translate(a[0], a[1]); g.rotate(Math.atan2(ay, ax));
    const flip = ax < 0 ? -1 : 1;                          // keep the lit side up
    g.scale(al / h.L, flip);
    g.drawImage(h.c, -4, -h.W / 2 - 4, h.L + 8, h.W + 8);
    g.restore();
    // hanging loop
    const ux = ax / al, uy = ay / al;
    g.strokeStyle = 'rgba(150,40,34,.95)'; g.lineWidth = 1.3; g.beginPath();
    g.moveTo(e[0] - uy * 1.5, e[1] + ux * 1.5);
    g.bezierCurveTo(e[0] + ux * 14 - uy * 9, e[1] + uy * 14 + ux * 9 + 3, e[0] + ux * 14 + uy * 7, e[1] + uy * 14 - ux * 7 + 5, e[0] + uy * 1.5, e[1] - ux * 1.5);
    g.stroke();
  }
}
