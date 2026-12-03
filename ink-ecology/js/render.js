/* 墨迹生态 · render — ink on paper.
 *
 * Layers: procedural paper (rice paper, or indigo 磁青 paper flecked with gold
 * in the dark theme) → a persistent trail layer where every creature leaves
 * faint ink as it swims, so the ecosystem slowly paints its own history →
 * moss dots (点苔) → creatures as tapered brush ribbons → effects.
 */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  const U = Ink.util;
  const { clamp, lerp, smoothstep, rand, TAU, hsl } = U;
  const N = Ink.genome.N;

  const THEMES = {
    light: {
      key: 'light', dark: false,
      paper: [44, 22, 89], fiber: 'rgba(120,104,78,', fleck: null,
      pig: [[28, 10, 13], [6, 64, 43], [212, 44, 30], [38, 78, 40], [152, 34, 32], [338, 54, 37]],
      moss: [[96, 20, 46], [100, 26, 27]],
      ink: 'rgba(28,26,24,', paperCss: '#ebe6da', eye: '#f3efe4',
      blend: 'multiply',
    },
    dark: {
      key: 'dark', dark: true,
      paper: [224, 40, 13], fiber: 'rgba(150,170,215,', fleck: [44, 70, 62],
      pig: [[42, 60, 68], [12, 82, 67], [205, 50, 84], [46, 88, 64], [146, 44, 66], [334, 74, 77]],
      moss: [[150, 22, 40], [140, 34, 60]],
      ink: 'rgba(226,210,170,', paperCss: '#131a2b', eye: '#0f1524',
      blend: 'screen',
    },
  };

  const PREVIEW_W = 9; // px of brush width per unit of ink

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.w = 1; this.h = 1;
      this.theme = THEMES.light;
      this.paper = document.createElement('canvas');
      this.trail = document.createElement('canvas');
      this.tctx = this.trail.getContext('2d');
      this.fx = [];
      this.ghosts = [];
      this.X = new Float32Array(N); this.Y = new Float32Array(N); this.HW = new Float32Array(N);
      this.lx = new Float32Array(N); this.ly = new Float32Array(N); this.rx = new Float32Array(N); this.ry = new Float32Array(N);
      this.colorCache = new Map();
      this.fadeAcc = 0;
      this.time = 0;
      this.flakes = [];
    }

    setTheme(name) {
      this.theme = THEMES[name] || THEMES.light;
      this.colorCache.clear();
      this.buildPaper();
      // trails were painted in the other palette; let them go
      this.tctx.clearRect(0, 0, this.trail.width, this.trail.height);
    }

    resize(w, h, dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      const old = document.createElement('canvas');
      old.width = this.trail.width; old.height = this.trail.height;
      if (old.width && old.height) old.getContext('2d').drawImage(this.trail, 0, 0);
      this.trail.width = Math.round(w * dpr);
      this.trail.height = Math.round(h * dpr);
      this.tctx = this.trail.getContext('2d');
      if (old.width) this.tctx.drawImage(old, 0, 0);
      this.tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.buildPaper();
    }

    /* ---------- paper ---------- */
    buildPaper() {
      const T = this.theme, w = this.w, h = this.h, dpr = this.dpr;
      const c = this.paper;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const [ph, ps, pl] = T.paper;
      x.fillStyle = hsl(ph, ps, pl);
      x.fillRect(0, 0, w, h);
      const r = U.mulberry32(77);
      // cloudy mottling of the pulp
      for (let i = 0; i < 46; i++) {
        const cx = r() * w, cy = r() * h, rr = 80 + r() * 320;
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
        const dl = (r() - 0.5) * (T.dark ? 6 : 5);
        g.addColorStop(0, hsl(ph + (r() - 0.5) * 8, ps, pl + dl, 0.35));
        g.addColorStop(1, hsl(ph, ps, pl + dl, 0));
        x.fillStyle = g;
        x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      // fibres
      const fibres = Math.round((w * h) / 520);
      x.lineCap = 'round';
      for (let i = 0; i < fibres; i++) {
        const fx = r() * w, fy = r() * h, len = 3 + r() * r() * 26, a = r() * TAU, bend = (r() - 0.5) * len * 0.8;
        x.strokeStyle = T.fiber + (0.03 + r() * (T.dark ? 0.06 : 0.09)).toFixed(3) + ')';
        x.lineWidth = 0.35 + r() * 0.7;
        x.beginPath();
        x.moveTo(fx, fy);
        x.quadraticCurveTo(fx + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, fy + Math.sin(a) * len * 0.5 + Math.cos(a) * bend, fx + Math.cos(a) * len, fy + Math.sin(a) * len);
        x.stroke();
      }
      // speckles
      const specks = Math.round((w * h) / 300);
      for (let i = 0; i < specks; i++) {
        x.fillStyle = T.fiber + (0.04 + r() * 0.08).toFixed(3) + ')';
        x.fillRect(r() * w, r() * h, 0.6 + r(), 0.6 + r());
      }
      // 洒金: gold flakes on indigo paper
      if (T.fleck) {
        const n = Math.round((w * h) / 9000);
        for (let i = 0; i < n; i++) {
          const fx = r() * w, fy = r() * h, s = 0.6 + r() * r() * 3.2;
          x.fillStyle = hsl(T.fleck[0] + (r() - 0.5) * 10, T.fleck[1], T.fleck[2] + (r() - 0.5) * 16, 0.25 + r() * 0.5);
          x.beginPath();
          const k = 3 + ((r() * 3) | 0);
          for (let j = 0; j < k; j++) {
            const aa = (j / k) * TAU + r() * 0.8, rr = s * (0.5 + r());
            j ? x.lineTo(fx + Math.cos(aa) * rr, fy + Math.sin(aa) * rr) : x.moveTo(fx + Math.cos(aa) * rr, fy + Math.sin(aa) * rr);
          }
          x.fill();
        }
      }
      // vignette: the sheet darkens toward its edges
      const vg = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, T.dark ? 'rgba(0,0,8,0.45)' : 'rgba(90,70,40,0.16)');
      x.fillStyle = vg;
      x.fillRect(0, 0, w, h);
    }

    /* ---------- colour ---------- */
    spColor(sp) {
      let c = this.colorCache.get(sp.id);
      if (!c) {
        const p = this.theme.pig[sp.pigment % 6];
        const l = clamp(p[2] + (this.theme.dark ? -0.6 : 1) * sp.dl, 8, 92);
        const h = p[0] + sp.dh, s = p[1];
        c = { h, s, l, css: hsl(h, s, l), deep: hsl(h, s, l + (this.theme.dark ? 10 : -9)), soft: hsl(h, s * 0.8, l, 0.16) };
        this.colorCache.set(sp.id, c);
      }
      return c;
    }
    pigmentCss(i) { const p = this.theme.pig[i % 6]; return hsl(p[0], p[1], p[2]); }

    /* ---------- pose: genome + motion → world-space spine and widths ---------- */
    pose(c, out) {
      const g = c.g, s = g.s, w = g.w, n = w.length, tr = g.tr, R = c.R;
      const X = out ? out.X : this.X, Y = out ? out.Y : this.Y, HW = out ? out.HW : this.HW;
      const amp = 0.06 + 0.1 * tr.agile, k = 0.8 + 1.4 * tr.agile, ph = c.phase;
      const co = Math.cos(c.a), si = Math.sin(c.a);
      const hx = s[0];
      const shake = c.hurt > 0 ? (rand() - 0.5) * 0.06 : 0;
      const ring = tr.closed > 0.5;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        let x = s[2 * i], y = s[2 * i + 1];
        if (ring) {
          const sc = 1 + 0.12 * tr.closed * Math.sin(ph - u * 1.3);
          x *= sc; y *= 1 + (sc - 1) * 0.6;
        } else {
          y += amp * Math.pow(u, 1.15) * Math.sin(ph - u * Math.PI * k);
        }
        const dx = x - hx;
        y += c.bend * 0.16 * dx * dx + shake;
        X[i] = c.x + (x * co - y * si) * R;
        Y[i] = c.y + (x * si + y * co) * R;
        HW[i] = w[i] * R * 0.15 * (1 - 0.74 * smoothstep(0.62, 1, u)) + 0.6;
      }
      if (c.birth > 0 && c.drawn) {
        const t = U.easeInOut(1 - c.birth);
        const d = c.drawn;
        for (let i = 0; i < n; i++) {
          X[i] = lerp(d.xs[i], X[i], t);
          Y[i] = lerp(d.ys[i], Y[i], t);
          HW[i] = lerp(d.ws[i] * PREVIEW_W * 0.5, HW[i], t);
        }
      }
      return n;
    }

    /* outline of a tapered brush ribbon: blunt head (起笔), pointed tail (收锋) */
    ribbon(ctx, X, Y, HW, n, grow, add) {
      const lx = this.lx, ly = this.ly, rx = this.rx, ry = this.ry;
      let n0x = 0, n0y = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        let tx = X[b] - X[a], ty = Y[b] - Y[a];
        const l = Math.hypot(tx, ty) || 1;
        tx /= l; ty /= l;
        const nx = -ty, ny = tx, hw = HW[i] * grow + add;
        lx[i] = X[i] + nx * hw; ly[i] = Y[i] + ny * hw;
        rx[i] = X[i] - nx * hw; ry[i] = Y[i] - ny * hw;
        if (i === 0) { n0x = nx; n0y = ny; }
      }
      ctx.moveTo(lx[0], ly[0]);
      for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(lx[i], ly[i], (lx[i] + lx[i + 1]) / 2, (ly[i] + ly[i + 1]) / 2);
      // tail tip
      const tdx = X[n - 1] - X[n - 2], tdy = Y[n - 1] - Y[n - 2], tl = Math.hypot(tdx, tdy) || 1;
      ctx.lineTo(X[n - 1] + (tdx / tl) * (HW[n - 1] * grow + add) * 1.6, Y[n - 1] + (tdy / tl) * (HW[n - 1] * grow + add) * 1.6);
      ctx.lineTo(rx[n - 1], ry[n - 1]);
      for (let i = n - 2; i > 0; i--) ctx.quadraticCurveTo(rx[i], ry[i], (rx[i] + rx[i - 1]) / 2, (ry[i] + ry[i - 1]) / 2);
      ctx.lineTo(rx[0], ry[0]);
      const a0 = Math.atan2(n0y, n0x);
      ctx.arc(X[0], Y[0], HW[0] * grow + add, a0 + Math.PI, a0, true);
      ctx.closePath();
    }

    drawBody(ctx, c, sp, col, alpha, opts) {
      opts = opts || {};
      const n = this.pose(c);
      const X = this.X, Y = this.Y, HW = this.HW, tr = c.g.tr;
      // ink bleed halo
      ctx.globalAlpha = alpha * (this.theme.dark ? 0.16 : 0.1);
      ctx.fillStyle = col.css;
      ctx.beginPath();
      this.ribbon(ctx, X, Y, HW, n, 1.7, 1.6);
      ctx.fill();
      // shell wash inside closed bodies
      if (tr.closed > 0.4) {
        ctx.globalAlpha = alpha * 0.14 * tr.closed;
        ctx.beginPath();
        ctx.moveTo(X[0], Y[0]);
        for (let i = 1; i < n; i++) ctx.lineTo(X[i], Y[i]);
        ctx.closePath();
        ctx.fill();
      }
      // body
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      this.ribbon(ctx, X, Y, HW, n, 1, 0);
      ctx.fill();
      // ink pools → sense organs
      const pools = tr.pools;
      if (pools.length) {
        ctx.fillStyle = col.deep;
        for (const i of pools) {
          ctx.beginPath();
          ctx.arc(X[i], Y[i], HW[i] * 1.12, 0, TAU);
          ctx.fill();
        }
      }
      const R = c.R, hx = X[0], hy = Y[0];
      const dx = X[0] - X[Math.min(2, n - 1)], dy = Y[0] - Y[Math.min(2, n - 1)], dl = Math.hypot(dx, dy) || 1;
      const fx = dx / dl, fy = dy / dl, nx = -fy, ny = fx;
      // feelers for keen-sensed creatures
      if (tr.sense > 0.42 && c.birth <= 0) {
        ctx.strokeStyle = col.css;
        ctx.lineWidth = 0.9;
        ctx.globalAlpha = alpha * 0.8;
        const L = R * (0.35 + 0.5 * tr.sense);
        for (const side of [-1, 1]) {
          const sw = Math.sin(this.time * 3 + c.id + side) * 0.25;
          const bx = hx + nx * side * HW[0] * 0.5, by = hy + ny * side * HW[0] * 0.5;
          const ex = bx + (fx * 0.9 + nx * side * (0.45 + sw)) * L, ey = by + (fy * 0.9 + ny * side * (0.45 + sw)) * L;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + fx * L * 0.7, by + fy * L * 0.7, ex, ey);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ex, ey, 1.1, 0, TAU);
          ctx.fillStyle = col.css;
          ctx.fill();
        }
      }
      // mandibles for fanged hunters
      if (tr.fang > 0.55 && c.birth <= 0) {
        const open = c.state === 'hunt' ? 0.55 + 0.35 * Math.sin(this.time * 14 + c.id) : 0.25;
        ctx.strokeStyle = col.deep;
        ctx.lineWidth = Math.max(1.2, HW[0] * 0.45);
        ctx.lineCap = 'round';
        ctx.globalAlpha = alpha;
        const L = R * 0.32;
        for (const side of [-1, 1]) {
          const bx = hx + fx * HW[0] * 0.6 + nx * side * HW[0] * 0.5, by = hy + fy * HW[0] * 0.6 + ny * side * HW[0] * 0.5;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + (fx + nx * side * open) * L, by + (fy + ny * side * open) * L, bx + (fx * 0.8 - nx * side * 0.15) * L * 1.3, by + (fy * 0.8 - ny * side * 0.15) * L * 1.3);
          ctx.stroke();
        }
      }
      // eyes
      if (HW[0] > 2.6) {
        const er = Math.max(1, HW[0] * 0.34);
        for (const side of [-1, 1]) {
          const ex = hx + fx * HW[0] * 0.3 + nx * side * HW[0] * 0.48, ey = hy + fy * HW[0] * 0.3 + ny * side * HW[0] * 0.48;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = this.theme.eye;
          ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
          ctx.fillStyle = col.deep;
          ctx.beginPath(); ctx.arc(ex + fx * er * 0.3, ey + fy * er * 0.3, er * 0.55, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      return n;
    }

    /* ---------- events from the world ---------- */
    onEvent(e, world) {
      const sp = (id) => world.species.get(id);
      switch (e.type) {
        case 'birth': {
          const col = this.spColor(sp(e.c.sp));
          this.fx.push({ k: 'ring', x: e.x, y: e.y, r: e.c.R * 1.8, t: 0, d: 0.9, col: col.css });
          break;
        }
        case 'drawn': {
          const col = this.spColor(e.sp);
          this.fx.push({ k: 'ring', x: e.c.x, y: e.c.y, r: e.c.R * 3.2, t: 0, d: 1.4, col: col.css, w: 2 });
          this.fx.push({ k: 'label', x: e.c.x, y: e.c.y - e.c.R - 18, t: 0, d: 2.6, text: e.sp.name, col: col.css, big: true });
          break;
        }
        case 'death': {
          const c = e.c, col = this.spColor(sp(c.sp));
          // the body lingers, then dissolves into the paper
          const g = { X: new Float32Array(N), Y: new Float32Array(N), HW: new Float32Array(N) };
          this.pose(c, g);
          this.ghosts.push({ ...g, n: N, t: 0, d: 1.6, col });
          this.bloom(c.x, c.y, c.R, col, e.cause === 'eaten' ? 1.3 : 1);
          break;
        }
        case 'kill': {
          const col = this.spColor(sp(e.victim.sp));
          for (let i = 0; i < 7; i++) {
            const a = rand() * TAU, d = 6 + rand() * e.victim.R;
            this.fx.push({ k: 'dot', x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, r: 1 + rand() * 2.6, t: 0, d: 1.2 + rand(), col: col.css });
          }
          break;
        }
        case 'bite': {
          const col = this.spColor(sp(e.victim.sp));
          this.fx.push({ k: 'dot', x: e.x + (rand() - 0.5) * 10, y: e.y + (rand() - 0.5) * 10, r: 1 + rand() * 1.5, t: 0, d: 0.8, col: col.css });
          break;
        }
        case 'speciate': {
          const col = this.spColor(e.sp);
          this.fx.push({ k: 'ring', x: e.x, y: e.y, r: 70, t: 0, d: 1.8, col: this.theme.dark ? hsl(44, 70, 66) : hsl(6, 64, 45), w: 1.6 });
          this.fx.push({ k: 'label', x: e.x, y: e.y - 30, t: 0, d: 3.2, text: (e.hybrid ? '杂交 · ' : '新种 · ') + e.sp.name, col: col.css });
          break;
        }
      }
    }

    /* an ink bloom stamped into the trail layer */
    bloom(x, y, R, col, k) {
      const t = this.tctx;
      t.save();
      for (let i = 0; i < 6; i++) {
        const a = rand() * TAU, d = rand() * R * 0.6, rr = R * (0.25 + rand() * 0.4) * k;
        const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d;
        const g = t.createRadialGradient(cx, cy, 0, cx, cy, rr);
        g.addColorStop(0, hsl(col.h, col.s, col.l, this.theme.dark ? 0.07 : 0.05));
        g.addColorStop(0.7, hsl(col.h, col.s, col.l, 0.018));
        g.addColorStop(1, hsl(col.h, col.s, col.l, 0));
        t.fillStyle = g;
        t.beginPath(); t.arc(cx, cy, rr, 0, TAU); t.fill();
      }
      t.fillStyle = hsl(col.h, col.s, col.l, 0.22);
      for (let i = 0; i < 5; i++) {
        const a = rand() * TAU, d = R * (0.6 + rand() * 0.9);
        t.beginPath(); t.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + rand() * 1.6, 0, TAU); t.fill();
      }
      t.restore();
    }

    washRipple(x, y, r) {
      this.fx.push({ k: 'ring', x, y, r, t: 0, d: 0.7, col: this.theme.ink + '0.5)', w: 1.2, from: 0.6 });
    }

    /* ---------- frame ---------- */
    draw(world, dt, ui) {
      this.time += dt;
      const ctx = this.ctx, T = this.theme, dpr = this.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.paper, 0, 0);
      // trails: slowly fade, slowly accumulate
      this.fadeAcc += dt;
      if (this.fadeAcc > 1.5) {
        this.fadeAcc = 0;
        const t = this.tctx;
        t.save();
        t.globalCompositeOperation = 'destination-out';
        t.fillStyle = 'rgba(0,0,0,0.016)';
        t.fillRect(0, 0, this.w, this.h);
        t.restore();
      }
      ctx.drawImage(this.trail, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.seasonWash(ctx, world.season);
      this.drawMoss(ctx, world);

      // ghosts of the dead, bleeding out
      for (let i = this.ghosts.length - 1; i >= 0; i--) {
        const g = this.ghosts[i];
        g.t += dt;
        const k = g.t / g.d;
        if (k >= 1) { this.ghosts.splice(i, 1); continue; }
        ctx.fillStyle = g.col.css;
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.beginPath();
        this.ribbon(ctx, g.X, g.Y, g.HW, g.n, 1 + k * 1.6, k * 3);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // trail deposits + creatures
      const hl = ui && ui.highlight;
      const t = this.tctx;
      for (const c of world.creatures) {
        const sp = world.species.get(c.sp);
        const col = this.spColor(sp);
        c.trailT -= dt;
        if (c.trailT <= 0 && c.birth <= 0) {
          c.trailT = 0.22;
          const tx = c.x - Math.cos(c.a) * c.R * 0.6, ty = c.y - Math.sin(c.a) * c.R * 0.6;
          t.fillStyle = hsl(col.h, col.s, col.l, T.dark ? 0.04 : 0.03);
          t.beginPath(); t.arc(tx, ty, 1.2 + c.R * 0.09, 0, TAU); t.fill();
        }
        if (hl && hl === c.sp) {
          ctx.fillStyle = col.soft;
          ctx.beginPath(); ctx.arc(c.x, c.y, c.R * 1.5, 0, TAU); ctx.fill();
        }
        const life = clamp(c.e / c.maxE * 2.6, 0, 1), old = 1 - smoothstep(0.85, 1, c.age / c.maxAge) * 0.5;
        this.drawBody(ctx, c, sp, col, (0.45 + 0.55 * life) * old);
      }

      // selection
      if (ui && ui.selected && !ui.selected.dead) {
        const c = ui.selected;
        ctx.strokeStyle = T.ink + '0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 5]);
        ctx.beginPath(); ctx.arc(c.x, c.y, c.R * 1.6 + 6 + Math.sin(this.time * 3) * 2, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.25;
        ctx.beginPath(); ctx.arc(c.x, c.y, c.senseR, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      this.drawFlakes(ctx, world.season, dt);
      this.drawFx(ctx, dt);
      if (ui && ui.stroke) this.drawStroke(ctx, ui.stroke, ui.strokeColor);
      if (ui && ui.cursor) this.drawCursor(ctx, ui.cursor);
    }

    clearTrail() {
      this.tctx.save();
      this.tctx.setTransform(1, 0, 0, 1, 0, 0);
      this.tctx.clearRect(0, 0, this.trail.width, this.trail.height);
      this.tctx.restore();
      this.ghosts.length = 0;
      this.flakes.length = 0;
    }

    /* ---------- the turning year ---------- */
    seasonWeights(S) {
      // smooth weights for 春 夏 秋 冬 centred mid-season
      const w = [0, 0, 0, 0];
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        let d = Math.abs(S.p - (k * 0.25 + 0.125));
        d = Math.min(d, 1 - d);
        w[k] = Math.exp(-Math.pow(d / 0.11, 2));
        sum += w[k];
      }
      for (let k = 0; k < 4; k++) w[k] /= sum;
      return w;
    }
    seasonWash(ctx, S) {
      if (!S) return;
      const [spr, , aut, win] = this.seasonWeights(S);
      const dk = this.theme.dark;
      const layers = dk
        ? [[spr, 150, 40, 40, 0.05], [aut, 28, 60, 40, 0.07], [win, 212, 40, 72, 0.08]]
        : [[spr, 96, 40, 58, 0.06], [aut, 32, 62, 52, 0.08], [win, 205, 30, 97, 0.32]];
      for (const [k, h, sa, l, a] of layers) {
        if (k < 0.02) continue;
        ctx.fillStyle = hsl(h, sa, l, a * k);
        ctx.fillRect(0, 0, this.w, this.h);
      }
    }
    drawFlakes(ctx, S, dt) {
      if (!S) return;
      const [spr, , aut, win] = this.seasonWeights(S);
      const dk = this.theme.dark;
      const area = (this.w * this.h) / 1e6;
      // spawn: petals in spring, leaves in autumn, snow in winter
      const kinds = [['petal', spr * 5], ['leaf', aut * 4], ['snow', win * 22]];
      for (const [kind, rate] of kinds) {
        let n = rate * area * dt;
        while (n > 0 && this.flakes.length < 160) {
          if (rand() > n) break;
          n -= 1;
          this.flakes.push({
            kind, x: rand() * this.w, y: -10 - rand() * 40,
            vx: (rand() - 0.3) * (kind === 'snow' ? 10 : 22), vy: kind === 'snow' ? 14 + rand() * 18 : 18 + rand() * 16,
            r: kind === 'snow' ? 0.8 + rand() * 1.8 : 2.4 + rand() * 2.6,
            rot: rand() * TAU, spin: (rand() - 0.5) * 3, ph: rand() * TAU, t: 0,
            hue: kind === 'petal' ? 340 + rand() * 18 : 18 + rand() * 26,
          });
        }
      }
      for (let i = this.flakes.length - 1; i >= 0; i--) {
        const f = this.flakes[i];
        f.t += dt;
        f.ph += dt * 1.6;
        f.x += (f.vx + Math.sin(f.ph) * 16) * dt;
        f.y += f.vy * dt;
        f.rot += f.spin * dt;
        if (f.y > this.h + 12 || f.x < -20 || f.x > this.w + 20) { this.flakes.splice(i, 1); continue; }
        const a = Math.min(1, f.t / 1.2) * (1 - smoothstep(this.h * 0.75, this.h, f.y) * 0.85);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        if (f.kind === 'snow') {
          ctx.globalAlpha = a * 0.9;
          ctx.fillStyle = dk ? '#eef3ff' : '#ffffff';
          ctx.beginPath(); ctx.arc(0, 0, f.r, 0, TAU); ctx.fill();
          if (!dk) { ctx.globalAlpha = a * 0.25; ctx.strokeStyle = '#8a96a8'; ctx.lineWidth = 0.5; ctx.stroke(); }
        } else if (f.kind === 'petal') {
          ctx.globalAlpha = a * 0.75;
          ctx.fillStyle = hsl(f.hue, dk ? 70 : 62, dk ? 80 : 78);
          ctx.beginPath(); ctx.ellipse(0, 0, f.r, f.r * 0.6 * Math.abs(Math.cos(f.ph)) + 0.4, 0, 0, TAU); ctx.fill();
        } else {
          ctx.globalAlpha = a * 0.8;
          ctx.fillStyle = hsl(f.hue, 62, dk ? 58 : 44);
          ctx.beginPath();
          ctx.moveTo(-f.r * 1.3, 0);
          ctx.quadraticCurveTo(0, -f.r * 0.8, f.r * 1.3, 0);
          ctx.quadraticCurveTo(0, f.r * 0.8, -f.r * 1.3, 0);
          ctx.fill();
          ctx.globalAlpha = a * 0.5;
          ctx.strokeStyle = hsl(f.hue, 50, dk ? 40 : 30);
          ctx.lineWidth = 0.5;
          ctx.beginPath(); ctx.moveTo(-f.r * 1.3, 0); ctx.lineTo(f.r * 1.3, 0); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    drawMoss(ctx, world) {
      const T = this.theme;
      const [a, b] = T.moss;
      // two passes: young pale dots, then mature dark ones
      for (let pass = 0; pass < 2; pass++) {
        const m = pass ? b : a;
        ctx.fillStyle = hsl(m[0], m[1], m[2], pass ? 0.78 : 0.42);
        ctx.beginPath();
        for (let i = 0; i < world.pn; i++) {
          const e = world.pe[i];
          if ((e > 0.6) !== !!pass) continue;
          const s = world.ps[i];
          const r = 0.7 + 2.3 * e;
          const age = world.pa[i], life = 110 + (s % 90);
          const wither = 1 - smoothstep(life - 12, life, age);
          const rr = r * (0.4 + 0.6 * wither);
          const x = world.px[i], y = world.py[i];
          ctx.moveTo(x + rr, y);
          ctx.ellipse(x, y, rr, rr * (0.55 + (s & 7) / 16), ((s >> 3) & 31) / 5, 0, TAU);
        }
        ctx.fill();
      }
    }

    drawFx(ctx, dt) {
      for (let i = this.fx.length - 1; i >= 0; i--) {
        const f = this.fx[i];
        f.t += dt;
        const k = f.t / f.d;
        if (k >= 1) { this.fx.splice(i, 1); continue; }
        if (f.k === 'ring') {
          ctx.strokeStyle = f.col;
          ctx.globalAlpha = (1 - k) * 0.55;
          ctx.lineWidth = (f.w || 1) * (1 - k * 0.6);
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * ((f.from || 0.15) + U.easeOutCubic(k) * (1 - (f.from || 0.15))), 0, TAU); ctx.stroke();
        } else if (f.k === 'dot') {
          ctx.fillStyle = f.col;
          ctx.globalAlpha = (1 - k) * 0.8;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + k * 0.6), 0, TAU); ctx.fill();
        } else if (f.k === 'label') {
          const fade = k < 0.12 ? k / 0.12 : 1 - smoothstep(0.65, 1, k);
          ctx.globalAlpha = fade;
          ctx.fillStyle = f.col;
          ctx.font = `${f.big ? 26 : 19}px "Ma Shan Zheng", "STKaiti", "KaiTi", serif`;
          ctx.textAlign = 'center';
          ctx.fillText(f.text, f.x, f.y - k * 22);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* the stroke being painted right now */
    drawStroke(ctx, raw, color) {
      if (raw.length < 2) {
        if (raw.length === 1) {
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.arc(raw[0].x, raw[0].y, 3, 0, TAU); ctx.fill();
        }
        return;
      }
      let L = 0;
      for (let i = 1; i < raw.length; i++) L += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
      const n = clamp(Math.round(L / 5), 2, 400);
      const b = Ink.genome.binStroke(raw, n);
      if (!b) return;
      const X = b.xs, Y = b.ys, HW = new Float32Array(n);
      for (let i = 0; i < n; i++) HW[i] = b.ws[i] * PREVIEW_W * 0.5;
      if (this.lx.length < n) {
        this.lx = new Float32Array(n * 2); this.ly = new Float32Array(n * 2); this.rx = new Float32Array(n * 2); this.ry = new Float32Array(n * 2);
      }
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.12;
      ctx.beginPath(); this.ribbon(ctx, X, Y, HW, n, 1.6, 1.5); ctx.fill();
      ctx.globalAlpha = 0.92;
      ctx.beginPath(); this.ribbon(ctx, X, Y, HW, n, 1, 0); ctx.fill();
      ctx.globalAlpha = 1;
    }

    drawCursor(ctx, cur) {
      ctx.strokeStyle = this.theme.ink + '0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash(cur.dash ? [2, 4] : []);
      ctx.beginPath(); ctx.arc(cur.x, cur.y, cur.r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }

    /* ---------- standalone pictures ---------- */
    thumbnail(g, sp, size, phase) {
      const cv = document.createElement('canvas');
      const d = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
      cv.width = cv.height = Math.round(size * d);
      this.paintSpecimen(cv.getContext('2d'), g, sp, size, d, phase || 0);
      return cv;
    }
    paintSpecimen(x, g, sp, size, d, phase, angle) {
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, size, size);
      const R = size * 0.36;
      const c = { g, R, x: size / 2, y: size / 2, a: angle === undefined ? -Math.PI / 2 + 0.5 : angle, phase, bend: 0, hurt: 0, birth: 0, id: 1, state: 'wander', e: 1, maxE: 1, age: 0, maxAge: 1 };
      // shift so the centroid sits in the middle (the head drawn above)
      const col = this.spColor(sp);
      const saveTime = this.time;
      this.time = phase;
      this.drawBody(x, c, sp, col, 1);
      this.time = saveTime;
    }
  }

  Ink.Renderer = Renderer;
  Ink.THEMES = THEMES;
  Ink.PREVIEW_W = PREVIEW_W;
})(typeof window !== 'undefined' ? window : globalThis);
