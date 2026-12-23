'use strict';
/* ============================================================
   慢光之城 · core — constants, grid optics, light-cone solver, audio
   ============================================================ */
const TILE = 32;
const PHYS = { ct: 7 };                 // light speed in tiles / s (mutable in the lab)
const cpx = () => PHYS.ct * TILE;       // light speed in px / s

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function angLerp(a, b, t) { return a + angDiff(a, b) * t; }
function hash(i) { let x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

/* ---------------- tile world ---------------- */
// 0 floor · 1 wall · 2 mirror block · 3 '/' · 4 '\' · 5 gate (closed) · 6 lighthouse
const T = { FLOOR: 0, WALL: 1, MIRROR: 2, DIAG_F: 3, DIAG_B: 4, GATE: 5, TOWER: 6 };

class World {
  constructor(rows) {
    this.h = rows.length; this.w = rows[0].length;
    this.g = new Uint8Array(this.w * this.h);
    this.marks = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const ch = rows[y][x] || '#';
      let t = T.FLOOR;
      if (ch === '#') t = T.WALL; else if (ch === 'M') t = T.MIRROR;
      else if (ch === '/') t = T.DIAG_F; else if (ch === '\\') t = T.DIAG_B;
      else if (ch === 'X') t = T.GATE; else if (ch === 'H') t = T.TOWER;
      this.g[y * this.w + x] = t;
      if ('PBXLH'.includes(ch)) this.marks.push({ ch, x, y });
    }
    this.pw = this.w * TILE; this.ph = this.h * TILE;
    this.buildMirrors();
  }
  at(x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? T.WALL : this.g[y * this.w + x]; }
  solid(x, y) { return this.at(x, y) !== T.FLOOR; }
  opaque(t) { return t === T.WALL || t === T.MIRROR || t === T.GATE || t === T.TOWER; }
  solidPx(px, py) { return this.solid(Math.floor(px / TILE), Math.floor(py / TILE)); }

  buildMirrors() {
    // every reflecting segment, in px, used by the method-of-images solver
    const M = []; const open = (x, y) => { const t = this.at(x, y); return t === T.FLOOR; };
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const t = this.at(x, y), X = x * TILE, Y = y * TILE;
      if (t === T.MIRROR) {
        if (open(x - 1, y)) M.push(seg(X, Y, X, Y + TILE, -1, 0));
        if (open(x + 1, y)) M.push(seg(X + TILE, Y, X + TILE, Y + TILE, 1, 0));
        if (open(x, y - 1)) M.push(seg(X, Y, X + TILE, Y, 0, -1));
        if (open(x, y + 1)) M.push(seg(X, Y + TILE, X + TILE, Y + TILE, 0, 1));
      } else if (t === T.DIAG_F) M.push(seg(X, Y + TILE, X + TILE, Y, 0, 0, true));
      else if (t === T.DIAG_B) M.push(seg(X, Y, X + TILE, Y + TILE, 0, 0, true));
    }
    this.mirrors = M;
    function seg(x1, y1, x2, y2, nx, ny, two) { return { x1, y1, x2, y2, nx, ny, two: !!two, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 }; }
  }

  /* DDA march in px space. Returns first hit {t,x,y,type,side,diag} within maxD or null. */
  march(ox, oy, dx, dy, maxD, skip) {
    const x = ox / TILE, y = oy / TILE, maxT = maxD / TILE;
    let tx = Math.floor(x), ty = Math.floor(y);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : 1e9, tdy = dy !== 0 ? Math.abs(1 / dy) : 1e9;
    let tmx = dx !== 0 ? (dx > 0 ? (tx + 1 - x) : (x - tx)) * tdx : 1e9;
    let tmy = dy !== 0 ? (dy > 0 ? (ty + 1 - y) : (y - ty)) * tdy : 1e9;
    let t = 0, side = -1;
    for (let guard = 0; guard < 400; guard++) {
      const ty_ = this.at(tx, ty);
      const tExit = Math.min(tmx, tmy);
      if (ty_ === T.DIAG_F || ty_ === T.DIAG_B) {
        let s;
        if (ty_ === T.DIAG_F) { const den = dx + dy; s = den !== 0 ? ((tx + ty + 1) - x - y) / den : -1; }
        else { const den = dx - dy; s = den !== 0 ? ((tx - ty) - (x - y)) / den : -1; }
        if (s > t - 1e-6 && s <= tExit + 1e-6 && s > (skip || 0) && s <= maxT)
          return { t: s * TILE, x: (x + dx * s) * TILE, y: (y + dy * s) * TILE, type: ty_, side: -1, tx, ty };
      } else if (t > 0 && this.opaque(ty_)) {
        if (t > maxT) return null;
        return { t: t * TILE, x: (x + dx * t) * TILE, y: (y + dy * t) * TILE, type: ty_, side, tx, ty };
      }
      if (tExit > maxT) return null;
      if (tmx < tmy) { t = tmx; tmx += tdx; tx += sx; side = 0; } else { t = tmy; tmy += tdy; ty += sy; side = 1; }
    }
    return null;
  }

  /* ray with up to `bounces` reflections. Returns polyline [x0,y0,x1,y1,...] and leg count */
  ray(ox, oy, ang, maxD, bounces) {
    let dx = Math.cos(ang), dy = Math.sin(ang), x = ox, y = oy, left = maxD;
    const pts = [x, y]; let sid = '', first = null;
    for (let b = 0; b <= bounces; b++) {
      const h = this.march(x, y, dx, dy, left, b > 0 ? 1e-4 : 0);
      if (!h) { pts.push(x + dx * left, y + dy * left); break; }
      pts.push(h.x, h.y); left -= h.t;
      const refl = h.type === T.MIRROR || h.type === T.DIAG_F || h.type === T.DIAG_B;
      if (!refl || b === bounces || left <= 1) break;
      // one name per mirror plane, so neighbouring mirror blocks act as one long mirror
      sid += (h.type === T.MIRROR ? (h.side === 0 ? 'x' + Math.round(h.x) : 'y' + Math.round(h.y)) : h.tx + ',' + h.ty) + ';'; if (!first) first = h;
      if (h.type === T.MIRROR) { if (h.side === 0) dx = -dx; else dy = -dy; x = h.x - (h.side === 0 ? -dx : 0) * 0 ; y = h.y; x = h.x + dx * 0.02; y = h.y + dy * 0.02; }
      else if (h.type === T.DIAG_F) { const ndx = -dy, ndy = -dx; dx = ndx; dy = ndy; x = h.x + dx * 0.02; y = h.y + dy * 0.02; }
      else { const ndx = dy, ndy = dx; dx = ndx; dy = ndy; x = h.x + dx * 0.02; y = h.y + dy * 0.02; }
    }
    return { pts, sid, first };
  }

  /* Everywhere light from (x,y) can go: the straight light, and one patch per mirror it meets.
     A patch looks as if its light came from a second source behind the mirror. */
  fan(x, y, maxD = 60 * TILE, N = 720) {
    const rays = [], out = [{ x, y, quads: null, rays }]; for (let i = 0; i < N; i++) rays.push(this.ray(x, y, i / N * TAU, maxD, 1));
    const by = new Map();
    for (let i = 0; i < N; i++) {
      const a = rays[i], b = rays[(i + 1) % N]; if (a.pts.length < 6 || b.pts.length < 6 || a.sid !== b.sid) continue;
      let e = by.get(a.sid);
      if (!e) {
        const h = a.first, X = h.tx * TILE, Y = h.ty * TILE;
        const [ix, iy] = h.type === T.MIRROR ? (h.side === 0 ? [2 * Math.round(h.x) - x, y] : [x, 2 * Math.round(h.y) - y]) : reflectPt(x, y, h.type === T.DIAG_F ? { x1: X, y1: Y + TILE, x2: X + TILE, y2: Y } : { x1: X, y1: Y, x2: X + TILE, y2: Y + TILE });
        e = { x: ix, y: iy, quads: [] }; by.set(a.sid, e); out.push(e);
      }
      e.quads.push([a.pts[2], a.pts[3], a.pts[4], a.pts[5], b.pts[4], b.pts[5], b.pts[2], b.pts[3]]);
    }
    return out;
  }

  los(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
    if (d < 1) return true;
    const h = this.march(ax, ay, dx / d, dy / d, d - 0.5);
    return !h;
  }

  /* mirror images of a fixed light source: every mirror the source can shine on becomes a second source */
  imageSources(x, y) {
    const out = [];
    for (const m of this.mirrors) {
      if (!m.two && (m.nx * (x - m.cx) + m.ny * (y - m.cy)) <= 0) continue;
      let lit = false;
      for (let s = 0.1; s < 1 && !lit; s += 0.2) { const qx = lerp(m.x1, m.x2, s), qy = lerp(m.y1, m.y2, s), d = Math.hypot(x - qx, y - qy) || 1; lit = this.los(x, y, qx + (x - qx) / d * 2.5, qy + (y - qy) / d * 2.5); }
      if (lit) { const [ix, iy] = reflectPt(x, y, m); out.push({ x: ix, y: iy, m }); }
    }
    return out;
  }
  /* does light from (sx,sy) reach (x,y) by way of the mirror of image source e? */
  viaMirror(sx, sy, e, x, y) {
    const m = e.m, a = sideOf(x, y, m), b = sideOf(sx, sy, m); if (a * b <= 0) return false;
    const f = a / (a + b), mx = lerp(x, e.x, f), my = lerp(y, e.y, f), ex = m.x2 - m.x1, ey = m.y2 - m.y1;
    const u = ((mx - m.x1) * ex + (my - m.y1) * ey) / (ex * ex + ey * ey); if (u < 0.02 || u > 0.98) return false;
    const d1 = Math.hypot(x - mx, y - my) || 1, d2 = Math.hypot(sx - mx, sy - my) || 1;
    return this.los(x, y, mx + (x - mx) / d1 * 2.5, my + (y - my) / d1 * 2.5) && this.los(mx + (sx - mx) / d2 * 2.5, my + (sy - my) / d2 * 2.5, sx, sy);
  }
}

/* reflect point across a segment's line */
function reflectPt(px, py, m) {
  const ex = m.x2 - m.x1, ey = m.y2 - m.y1, L2 = ex * ex + ey * ey;
  const u = ((px - m.x1) * ex + (py - m.y1) * ey) / L2;
  const fx = m.x1 + ex * u, fy = m.y1 + ey * u;
  return [2 * fx - px, 2 * fy - py];
}
function sideOf(px, py, m) { return (m.x2 - m.x1) * (py - m.y1) - (m.y2 - m.y1) * (px - m.x1); }

/* ---------------- light-cone history ----------------
   Every moving thing remembers where it has been. To see it, an observer
   solves  c·(t − tₑ) = |O − P(tₑ)|  for every emission time tₑ.
   Sub-luminal motion gives one root; super-luminal motion gives several. */
class Hist {
  constructor(n = 4096) {
    this.n = n; this.head = -1; this.len = 0;
    this.t = new Float64Array(n); this.x = new Float32Array(n); this.y = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n); this.a = new Float32Array(n); this.s = new Float32Array(n);
  }
  push(t, x, y, vx, vy, a, st = 0) {
    const h = this.head = (this.head + 1) % this.n;
    this.t[h] = t; this.x[h] = x; this.y[h] = y; this.vx[h] = vx; this.vy[h] = vy; this.a[h] = a; this.s[h] = st;
    if (this.len < this.n) this.len++;
  }
  prefill(t, x, y, a, span = 12) { for (let s = span; s >= 0; s -= 0.25) this.push(t - s, x, y, 0, 0, a); }
  idx(k) { return (this.head - k + this.n) % this.n; }
  /* append roots for observer (ox,oy); path length = |O − P| (+extra). */
  roots(ox, oy, tNow, maxDelay, out, tag) {
    const c = cpx(); let prevG = 0, pi = -1;
    for (let k = 0; k < this.len; k++) {
      const i = this.idx(k), age = tNow - this.t[i];
      const g = c * age - Math.hypot(ox - this.x[i], oy - this.y[i]);
      if (pi >= 0 && ((prevG <= 0 && g > 0) || (prevG > 0 && g <= 0))) {
        const f = prevG / (prevG - g);
        out.push({
          x: lerp(this.x[pi], this.x[i], f), y: lerp(this.y[pi], this.y[i], f),
          vx: lerp(this.vx[pi], this.vx[i], f), vy: lerp(this.vy[pi], this.vy[i], f),
          a: angLerp(this.a[pi], this.a[i], f), delay: lerp(tNow - this.t[pi], age, f),
          s: f < 0.5 ? this.s[pi] : this.s[i], rev: prevG > 0, tag
        });
      }
      if (age > maxDelay) break;
      prevG = g; pi = i;
    }
    return out;
  }
}

/* Images of a history as seen from (ox,oy): direct + single-bounce mirror paths. */
function imagesOf(world, hist, ox, oy, tNow, opt) {
  const maxD = opt.maxDist || 3000, out = [], c = cpx();
  const direct = hist.roots(ox, oy, tNow, maxD / c + 0.1, [], null);
  for (const q of direct) {
    if (opt.noLos || world.los(ox, oy, q.x, q.y)) { q.path = null; q.len = Math.hypot(q.x - ox, q.y - oy); out.push(q); }
  }
  if (opt.mirrors === false) return out;
  for (const m of world.mirrors) {
    const so = sideOf(ox, oy, m);
    if (!m.two && (m.nx * (ox - m.cx) + m.ny * (oy - m.cy)) <= 0) continue;
    const mdx = m.cx - ox, mdy = m.cy - oy, md = Math.hypot(mdx, mdy); if (md > maxD) continue;
    // an eye that only looks one way can skip every mirror outside its cone
    if (opt.face !== undefined && md > TILE && Math.abs(angDiff(opt.face, Math.atan2(mdy, mdx))) > opt.half + TILE * 0.75 / md) continue;
    const [rx, ry] = reflectPt(ox, oy, m);
    const rs = hist.roots(rx, ry, tNow, maxD / c + 0.1, [], m);
    for (const q of rs) {
      const sq = sideOf(q.x, q.y, m);
      if (sq * so <= 0) continue;
      // crossing point of O'→Q with the mirror line
      const s1 = sideOf(rx, ry, m), f = s1 / (s1 - sq);
      const mx = lerp(rx, q.x, f), my = lerp(ry, q.y, f);
      const ex = m.x2 - m.x1, ey = m.y2 - m.y1;
      const u = ((mx - m.x1) * ex + (my - m.y1) * ey) / (ex * ex + ey * ey);
      if (u < 0.02 || u > 0.98) continue;
      const d1 = Math.hypot(ox - mx, oy - my), d2 = Math.hypot(q.x - mx, q.y - my);
      if (d1 + d2 > maxD) continue;
      const n1x = mx + (ox - mx) / d1 * 2.5, n1y = my + (oy - my) / d1 * 2.5;
      const n2x = mx + (q.x - mx) / d2 * 2.5, n2y = my + (q.y - my) / d2 * 2.5;
      if (!world.los(ox, oy, n1x, n1y) || !world.los(n2x, n2y, q.x, q.y)) continue;
      q.path = [mx, my]; q.len = d1 + d2; out.push(q);
    }
  }
  return out;
}

/* relativistic Doppler factor of an image as seen from (ox,oy) via arrival point */
function doppler(q, ox, oy) {
  const ax = q.path ? q.path[0] : ox, ay = q.path ? q.path[1] : oy;
  const dx = ax - q.x, dy = ay - q.y, d = Math.hypot(dx, dy) || 1;
  const beta = clamp((q.vx * dx + q.vy * dy) / d / cpx(), -0.97, 0.97);
  return Math.sqrt((1 + beta) / (1 - beta));
}

/* ---------------- audio: small synth, all procedurally generated ---------------- */
const Audio = {
  ctx: null, master: null, on: true, pad: null,
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = this.ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
      this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.7 : 0; this.master.connect(comp);
      const verb = ctx.createConvolver(); const len = ctx.sampleRate * 2.4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      verb.buffer = buf; this.verb = ctx.createGain(); this.verb.gain.value = 0.35; this.verb.connect(verb); verb.connect(this.master);
      this.startPad();
    } catch (e) { this.ctx = null; }
  },
  sleep(v) { if (this.ctx) (v ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); },
  setOn(v) { this.on = v; if (this.master) this.master.gain.setTargetAtTime(v ? 0.7 : 0, this.ctx.currentTime, 0.05); },
  out(node, wet = 0.5) { node.connect(this.master); if (this.verb) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(this.verb); } },
  startPad() {
    const ctx = this.ctx, g = ctx.createGain(); g.gain.value = 0.05;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(g); this.out(g, 0.9);
    const notes = [110, 164.81, 220, 246.94];
    this.pad = notes.map((f, i) => { const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 6; o.connect(lp); o.start(); return o; });
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 300; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    this.padGain = g;
  },
  tone(f, dur, type = 'sine', vol = 0.2, when = 0, wet = 0.5, glide) {
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); this.out(g, wet); o.start(t0); o.stop(t0 + dur + 0.05);
  },
  bell(f, vol = 0.18, when = 0) { this.tone(f, 2.2, 'sine', vol, when, 0.8); this.tone(f * 2.76, 1.2, 'sine', vol * 0.35, when, 0.8); this.tone(f * 5.4, 0.6, 'sine', vol * 0.15, when, 0.8); },
  revBell(f, vol = 0.16) { // a bell played backwards: super-luminal arrival
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime;
    [1, 2.76, 5.4].forEach((m, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol / (1 + i * 2), t0 + 0.55); g.gain.linearRampToValueAtTime(0.0001, t0 + 0.58);
      o.connect(g); this.out(g, 0.6); o.start(t0); o.stop(t0 + 0.6);
    });
  },
  noise(dur, f0, f1, vol = 0.2, q = 1) {
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = b; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(bp); bp.connect(g); this.out(g, 0.4); s.start(t0);
  },
  sfx(name, arg) {
    if (!this.ctx || !this.on) return;
    const P = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
    switch (name) {
      case 'deliver': { const i = arg || 0; this.bell(P[(i * 2) % P.length]); this.bell(P[(i * 2 + 2) % P.length] * 1, 0.1, 0.12); break; }
      case 'gate': [0, 2, 4, 5, 7].forEach((k, i) => this.bell(P[k], 0.12, i * 0.09)); break;
      case 'dash': this.noise(0.35, 2400, 300, 0.18, 0.8); break;
      case 'blink': this.revBell(659.25); this.tone(1800, 0.25, 'sawtooth', 0.04, 0.5, 0.3, 120); break;
      case 'watch': for (let i = 0; i < 6; i++) this.tone(2400, 0.03, 'square', 0.04, i * 0.5, 0.2); this.tone(196, 1.6, 'sine', 0.08, 0, 0.9, 392); break;
      case 'alarm': this.tone(220, 0.45, 'square', 0.07, 0, 0.4, 180); this.tone(220, 0.45, 'square', 0.07, 0.5, 0.4, 180); break;
      case 'sus': this.tone(330 + (arg || 0) * 300, 0.12, 'triangle', 0.035, 0, 0.2); break;
      case 'caught': this.tone(392, 1.4, 'sawtooth', 0.09, 0, 0.6, 98); this.noise(0.8, 600, 80, 0.15); break;
      case 'win': [0, 2, 4, 7, 9].forEach((k, i) => this.bell(P[k] * 2, 0.12, i * 0.11)); break;
      case 'beam': this.noise(0.5, 300, 1600, 0.05, 2); break;
      case 'confuse': this.tone(520, 0.18, 'sine', 0.06, 0, 0.3, 780); this.tone(780, 0.18, 'sine', 0.05, 0.16, 0.3, 520); break;
      case 'flash': this.bell(P[(arg || 0) % P.length] * 2, 0.07); break;
      case 'ui': this.tone(880, 0.08, 'sine', 0.05, 0, 0.3); break;
    }
  }
};
