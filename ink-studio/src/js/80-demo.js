/* ---------- 80 · opening piece: 墨梅 ----------
 * A ghost hand paints through the same pointer pipeline a person uses: mist washes, an angular
 * plum trunk with the brush laid over so its belly drags out rough bark, quick upright twigs with
 * lifted tails, blossoms set down petal by petal with the loaded tip towards the heart, stamens,
 * an inscription and a seal. Every seed grows a different branch.
 */
class Demo {
  constructor(studio, ui) { this.s = studio; this.ui = ui; this.q = []; this.cur = null; this.on = false; }

  plan(seed) {
    const rng = mulberry32(seed), A = [], P = (u, v) => [u, v];
    const asp = this.s.paper.aspect, box = this.s.cv.getBoundingClientRect(), portrait = asp < 1;
    // brush sizes were composed for a ~900px sheet; scale them to this one
    const sc = clamp(box.width / 900, 0.4, 1.3);
    // petals have to stay wider than the bleeding of the paper: small sheets get fewer, larger flowers
    const fl = clamp(0.85 / this.s.cellsPerCss(), sc, sc * 1.8);
    const set = o => A.push({ k: 'set', o: o.size ? { ...o, size: o.size * sc } : o });
    const line = (pts, ms, gap = 120, lift = false) => A.push({ k: 'line', pts, ms, gap, lift });
    const off = (p, a, d) => P(p[0] + Math.cos(a) * d * fl / box.width, p[1] + Math.sin(a) * d * fl / box.height);   // a point d flower-units away
    const upright = [...POSES.zhong], laid = [...POSES.ce];

    // 1 · mist: pale broad washes behind everything
    set({ tool: 'brush', hue: 0, shade: 4, size: 34, moisture: 1, tipped: false, lean: upright });
    line([P(0.05, 0.16), P(0.3, 0.1), P(0.55, 0.14)], 1500, 200);
    line([P(0.5, 0.92), P(0.75, 0.87), P(0.98, 0.92)], 1100, 250);
    // 2 · trunk: angular zig-zag (plum wood bends abruptly), laid over with a tipped load, slow
    let x = portrait ? 0.1 : 0.02, y = 0.99, ang = portrait ? -1.25 : -0.55;
    const trunk = [P(x, y)];
    const segs = portrait ? 7 : 6;
    for (let i = 0; i < segs; i++) {
      ang += (i % 2 ? 1 : -1) * (0.28 + rng() * 0.3);
      const L = (portrait ? 0.12 : 0.15) * (1 - i * 0.08);
      x += Math.cos(ang) * L / (portrait ? 1 : asp / 1.5); y += Math.sin(ang) * L * (portrait ? 0.75 : 1);
      trunk.push(P(x, y));
    }
    set({ shade: 2, size: 11.5, moisture: 0.2, tipped: true, lean: laid });
    line(trunk.slice(0, 3), 1100, 150);
    set({ size: 8.6 });
    line(trunk.slice(2, 5), 850, 150);
    set({ size: 8, shade: 0, tipped: false, moisture: 0.22, lean: upright });
    line(trunk.slice(4), 650, 150);
    // 3 · branches and twigs
    const tips = [{ p: trunk[trunk.length - 1], a: ang }], joints = [];
    const branch = (o, a, len, size, depth) => {
      const pts = [o]; let [bx, by] = o;
      const n = 2 + (rng() * 2 | 0);
      for (let i = 0; i < n; i++) {
        a += (rng() - 0.5) * 0.9;
        bx += Math.cos(a) * len / n / (asp / 1.5); by += Math.sin(a) * len / n;
        pts.push(P(bx, by));
      }
      set({ size, shade: 0, moisture: 0.25 + rng() * 0.1 });
      line(pts, 220 + len * 1500, 60, true);
      tips.push({ p: pts[pts.length - 1], a });
      pts.slice(1, -1).forEach(p => joints.push({ p, a }));
      if (depth < 1) for (let k = 1; k < pts.length; k++) if (rng() < 0.55) branch(pts[k], a + (rng() < 0.5 ? -1 : 1) * (0.6 + rng() * 0.5), len * 0.5, size * 0.55, depth + 1);
    };
    for (let i = 1; i < trunk.length - 1; i++) {
      const side = i % 2 ? -1 : 1;
      branch(trunk[i], ang + side * (0.7 + rng() * 0.5) - 0.3, 0.2 + rng() * 0.12, 7.5, 0);
    }
    branch(trunk[trunk.length - 1], ang + 0.3, 0.18, 6, 0);
    // 4 · moss dots on the old wood
    set({ size: 3, shade: 0, moisture: 0.35 });
    for (let i = 0; i < 9; i++) {
      const t = trunk[1 + (rng() * (trunk.length - 2) | 0)];
      const d = P(t[0] + (rng() - 0.5) * 0.03, t[1] + (rng() - 0.5) * 0.03);
      line([d, P(d[0] + 0.002, d[1])], 90, 20);
    }
    // 5 · blossoms in rouge. One press of a half-dry brush is one petal: the handle leans outwards,
    //     so the loaded tip lies at the heart and the pale belly rounds off the edge.
    const flowers = [], onSheet = p => p[0] > 0.02 && p[0] < 0.97 && p[1] > 0.04 && p[1] < 0.96;
    const room = (p, d) => flowers.every(f => Math.hypot((p[0] - f.c[0]) * box.width, (p[1] - f.c[1]) * box.height) > (d + f.d) * fl);
    const grow = (c, kind, dir) => { const d = kind === 'open' ? 21 : kind === 'side' ? 15 : 8; if (onSheet(c) && room(c, d)) flowers.push({ c, kind, dir, d, tone: rng() < 0.45 ? 2 : 3, size: 0.9 + rng() * 0.25 }); };
    // ink swallows rouge, so open flowers sit past the tip of a twig or beside the wood, not on it
    tips.forEach(t => { const k = rng(); k < 0.42 ? grow(off(t.p, t.a, 17), 'open', t.a) : grow(t.p, k < 0.78 ? 'side' : 'bud', t.a); });
    joints.forEach(j => { const side = j.a + (rng() < 0.5 ? 1.5 : -1.5), k = rng(); if (k < 0.4) grow(off(j.p, side, 23), 'open', side); else if (k < 0.75) grow(off(j.p, side, 4), 'bud', side); });
    for (let i = 0; i < 8; i++) {
      const k = 1 + (rng() * (trunk.length - 2) | 0), f = rng(), a = Math.atan2((trunk[k + 1][1] - trunk[k][1]) * box.height, (trunk[k + 1][0] - trunk[k][0]) * box.width);
      const on = P(lerp(trunk[k][0], trunk[k + 1][0], f), lerp(trunk[k][1], trunk[k + 1][1], f)), out = a + (rng() < 0.65 ? -1 : 1) * Math.PI / 2;
      grow(off(on, out, 25 + rng() * 10), 'open', out);
    }
    const petal = (c, a, size, tone, reach = 1.55) => {
      A.push({ k: 'set', o: { shade: tone, size: size * fl, lean: [Math.cos(a) * 0.44, Math.sin(a) * 0.44] } });
      const p = off(c, a, size * reach);
      line([p, off(p, a, 1)], 130, 25);
    };
    set({ tool: 'brush', hue: 1, moisture: 0.05, tipped: true });
    flowers.forEach(f => {
      const R = 10 * f.size;
      if (f.kind === 'open') { const rot = rng() * TAU; for (let k = 0; k < 5; k++) petal(f.c, rot + k * 2 / 5 * TAU, R * (0.93 + rng() * 0.14), f.tone); }
      else if (f.kind === 'side') { petal(f.c, f.dir, R, f.tone); petal(f.c, f.dir - 0.95, R * 0.85, f.tone); petal(f.c, f.dir + 0.95, R * 0.85, f.tone); }
      else petal(f.c, f.dir, R * 0.72, 2, 0.8);
    });
    // 6 · stamens in the open flowers, calyxes under the others, in burnt ink
    const fine = size => A.push({ k: 'set', o: { size: Math.max(0.75, size * fl) } });
    set({ hue: 0, shade: 0, moisture: 0.12, tipped: false, lean: upright });
    flowers.forEach(f => {
      if (f.kind === 'open') {
        const n = 6 + (rng() * 3 | 0), rot = rng() * TAU, ends = [];
        fine(0.75);
        for (let k = 0; k < n; k++) { const a = rot + (k + (rng() - 0.5) * 0.5) / n * TAU, e = off(f.c, a, (6 + rng() * 4.5) * f.size); line([off(f.c, a, 1.5), e], 90, 8); ends.push(e); }
        ends.forEach(e => A.push({ k: 'dot', p: e, size: Math.max(0.9, 1.25 * fl) }));
      } else {
        fine(2.1);
        for (const d of f.kind === 'side' ? [-0.7, 0, 0.7] : [-0.45, 0.45]) line([off(f.c, f.dir + Math.PI, 1.5), off(f.c, f.dir + d, 4)], 80, 8);
      }
    });
    // 7 · inscription and seal in the open sky
    A.push({ k: 'text', p: portrait ? P(0.84, 0.06) : P(0.88, 0.08) });
    A.push({ k: 'wait', ms: 2600 });
    A.push({ k: 'seal' });
    return A;
  }

  /* Another branch: one of the seeds whose composition was looked at and liked. */
  again() {
    const L = [42, 7, 5, 11, 64, 77, 88, 99, 2026].filter(n => n !== this.seed);
    return this.start(L[Math.random() * L.length | 0]);
  }
  async start(seed = 42) {
    this.seed = seed;
    const s = this.s;
    await Promise.all([ensureFont(FONTS.xing.css, '疏影横斜水清浅'), ensureFont(SEAL_FONT, '墨池', 900)]);
    this.saved = { tool: s.tool, hue: s.hue, shade: s.shade, size: s.size, moisture: s.moisture, tipped: s.tipped, lean: [...s.lean], textOpt: { ...s.textOpt }, sealOpt: { ...s.sealOpt } };
    this.q = this.plan(seed); this.cur = null; this.on = true;
    const now = performance.now(), r = s.cv.getBoundingClientRect();
    this.at = [r.right + 120, r.bottom + 60];                   // the hand comes in from the right
    this.next = this._fly(now, 900);
    const sc = clamp(s.cv.getBoundingClientRect().width / 900, 0.5, 1.3);
    s.textOpt = { text: '疏影横斜水清浅', font: 'xing', size: Math.round(36 * sc), vertical: true };
    s.sealOpt = { text: '墨池', style: 'bai', shape: 'square', size: Math.round(40 * sc) };
  }
  stop() {
    if (!this.on) return;
    this.on = false;
    if (this.cur) { this.s.up({ pointerId: 99 }); this.cur = null; }
    this.ui.view.fly = null;
    Object.assign(this.s, this.saved);
    this.ui.refresh();
    this.ui.toast('演示已停，纸面归你');
  }
  /* Carry the brush from where it last lifted to where the next mark begins. */
  _fly(now, gap) {
    const n = this.q.find(a => a.k !== 'set'), p = n && (n.k === 'line' ? n.pts[0] : n.p), view = this.ui.view;
    if (!p) { view.fly = null; return now + gap; }
    const e = this.ev(p[0], p[1], now), d = Math.hypot(e.clientX - this.at[0], e.clientY - this.at[1]);
    const t1 = now + Math.max(gap, Math.min(460, 70 + d * 0.5));
    view.fly = { x0: this.at[0], y0: this.at[1], x1: e.clientX, y1: e.clientY, t0: now, t1 };
    return t1;
  }
  ev(u, v, t) {
    const r = this.s.cv.getBoundingClientRect();
    return { clientX: r.left + u * r.width, clientY: r.top + v * r.height, pointerId: 99, pointerType: 'mouse', pressure: 0.5, timeStamp: t, button: 0 };
  }
  tick(now) {
    if (!this.on || this.s.mode !== 'live') return;
    const s = this.s;
    if (this.cur) {
      const c = this.cur, f = clamp((now - c.t0) / c.ms, 0, 1);
      // wood is pressed in, travels and settles into the turn; twigs keep gathering speed and lift off the paper
      const e = c.lift ? Math.pow(f, 1.5) : f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      const pts = c.pts, sidx = e * (pts.length - 1), i = Math.min(Math.floor(sidx), pts.length - 2), t = sidx - i;
      const m = this.ev(lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t), now);
      s.move(m);
      if (f >= 1) { s.up({ pointerId: 99 }); this.at = [m.clientX, m.clientY]; this.cur = null; this.next = this._fly(now, c.gap); }
      return;
    }
    if (now < this.next) return;
    while (this.q.length) {
      const a = this.q.shift();
      if (a.k === 'set') { Object.assign(s, a.o); continue; }
      if (a.k === 'line') {
        this.ui.view.fly = null;
        s.down(this.ev(a.pts[0][0], a.pts[0][1], now), true);
        this.cur = { pts: a.pts, ms: a.ms, gap: a.gap, lift: a.lift, t0: now };
        return;
      }
      if (a.k === 'dot') { s.size = a.size; const m = this.ev(a.p[0], a.p[1], now); s.down(m, true); s.up({ pointerId: 99 }); this.at = [m.clientX, m.clientY]; continue; }
      if (a.k === 'wait') { this.next = now + a.ms; return; }
      if (a.k === 'text') {
        const [x, y] = s.toCells(...Object.values(this.ev(a.p[0], a.p[1], now)).slice(0, 2));
        s.hue = 0; s.shade = 1; s.moisture = 0.45;
        this.ui.view.fly = null;
        s.placeText(x, y);
        this.textAt = a.p; this.next = now + 600; return;
      }
      if (a.k === 'seal') {
        const m = s.log.filter(e => e.t === 'text').pop();
        const r = s.cv.getBoundingClientRect();
        const hCss = m ? m._m.h / s.cellsPerCss() : 200;
        const v = this.textAt[1] + (hCss + 28) / r.height;
        s.placeSeal(this.textAt[0], Math.min(v, 0.93));
        this.next = now + 800; return;
      }
    }
    this.on = false;
    this.ui.view.fly = null;
    Object.assign(s, this.saved);
    this.ui.refresh();
    this.ui.toast('演示完成：换纸开始，或直接在这幅上续笔');
  }
}
