'use strict';
/* ============================================================
   慢光之城 · renderer — everything on screen is what light has told you
   ============================================================ */
const R = {
  cv: null, x: null, dpr: 1, s: 1, cx: 0, cy: 0, bg: null, fog: null, fx: null, W: 0, H: 0, frameMs: 0,

  init() {
    this.cv = document.getElementById('cv'); this.x = this.cv.getContext('2d');
    this.fog = document.createElement('canvas'); this.fx = this.fog.getContext('2d');
    addEventListener('resize', () => this.resize()); this.resize();
  },
  /* Smooth motion comes before sharpness: when the picture cannot be filled in time, it is drawn with fewer pixels.
     A step that does not make it faster (a phone saving battery caps the frame rate) is taken back for good. */
  q: 0, good: 0, gaps: [], before: 0, pace: 0, fixed: false, tries: 0, scene: '',
  steps() { const b = Math.min(2, devicePixelRatio || 1); return [b, b * 0.75, b * 0.5].filter((v, i) => !i || v >= 0.7); },
  sharpness(q) { this.q = q; this.gaps = []; this.resize(); },
  tune(ms, scene) {
    if (scene !== this.scene) { this.scene = scene; this.gaps = []; if (this.before) { this.before = 0; this.sharpness(this.good); } return; }      // two scenes cannot be compared
    if (ms > 250 || scene === 'busy' || this.fixed || this.gaps.push(ms) < 24) return;
    const m = this.pace = this.gaps.sort((a, b) => a - b)[12], was = this.before; this.gaps = []; this.before = 0;
    if (was && m > was * 0.88) { this.fixed = true; this.sharpness(this.good); return; }
    this.good = this.q;
    if (m > 25 && this.q < this.steps().length - 1) { this.before = m; this.sharpness(this.q + 1); }
  },
  /* a new run may try one step sharper again if everything has been fluent since (twice at most) */
  hope() { if (this.q && !this.fixed && !this.before && this.pace < 18 && this.tries++ < 2) { this.good = this.q - 1; this.sharpness(this.good); } },
  resize() {
    const st = this.steps(); this.q = Math.min(this.q, st.length - 1); this.dpr = st[this.q];
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
    this.fog.width = Math.ceil(this.cv.width / 2); this.fog.height = Math.ceil(this.cv.height / 2);
  },
  /* how much of the window belongs to panels and thumbs, and how small a tile may get, for each kind of screen */
  layout(mode) {
    const touch = document.body.classList.contains('touch'), narrow = this.W < 760, tall = (id) => document.getElementById(id).offsetHeight;
    const head = this.H < 480 ? 46 : narrow ? 78 : 56;
    if (mode === 'replay') return { top: head, bot: tall('replay') + 22, min: 0.5 };
    if (mode === 'oracle') return { top: head, bot: tall('oracle') + 22, min: Oracle.stage === 'walk' ? 0.5 : 0 };
    if (mode === 'lab' && touch && this.W < this.H) return { top: 84 + tall('lab'), bot: 180, min: 20 / TILE };
    if (touch && this.W > this.H) return { top: 0, bot: 0, min: 20 / TILE, over: [58, 152] };      // the map may scroll past its edge to stay clear of the thumbs
    if (touch) return { top: narrow ? 76 : 64, bot: 180, min: 20 / TILE };
    return { top: 64, bot: 76, min: 22 / TILE };
  },
  camera() {
    const G = Game, wd = G.world, mode = this.as || G.mode;
    if (mode === 'title') { const s = this.s = Math.max(this.W / wd.pw, this.H / wd.ph), vw = this.W / s, vh = this.H / s; this.cx = this.W / 2 - clamp(G.player.x, vw / 2, wd.pw - vw / 2) * s; this.cy = this.H / 2 - clamp(G.player.y, vh / 2, wd.ph - vh / 2) * s; this.eye = null; return; }
    const { top, bot, min, over } = this.layout(mode), free = this.H - top - bot; let s = Math.max(Math.min(this.W / wd.pw, free / wd.ph), min);
    const vw = this.W / s, vh = free / s, o0 = over ? over[0] / s : 0, o1 = over ? over[1] / s : 0;
    let cx = vw >= wd.pw ? wd.pw / 2 : clamp(G.player.x, vw / 2, wd.pw - vw / 2);
    let cy = vh - o0 - o1 >= wd.ph ? wd.ph / 2 : over ? clamp(G.player.y, Math.min(vh / 2 - o0, wd.ph / 2), Math.max(wd.ph - vh / 2 + o1, wd.ph / 2)) : vh >= wd.ph ? wd.ph / 2 : clamp(G.player.y, vh / 2, wd.ph - vh / 2);
    if (mode === 'oracle' && this.eye) { const k = 0.08; s = lerp(this.eye.s, s, k); cx = lerp(this.eye.x, cx, k); cy = lerp(this.eye.y, cy, k); }     // glide from the whole city down to the courier
    this.eye = { s, x: cx, y: cy }; this.s = s; this.cx = this.W / 2 - cx * s; this.cy = top + free / 2 - cy * s;
    this.free = { l: 20, r: this.W - 20, t: (over ? over[0] : top) + 16, b: this.H - (over ? 24 : bot) - 14 };
  },

  /* ---------- static city ---------- */
  buildBG() {
    const wd = Game.world, k = 2, c = document.createElement('canvas'); c.width = wd.pw * k; c.height = wd.ph * k;
    let x = c.getContext('2d'); x.scale(k, k);
    x.fillStyle = '#0a1122'; x.fillRect(0, 0, wd.pw, wd.ph);
    for (let ty = 0; ty < wd.h; ty++) for (let tx = 0; tx < wd.w; tx++) {
      const t = wd.at(tx, ty), X = tx * TILE, Y = ty * TILE, h = hash(tx * 31 + ty * 17);
      if (t === T.FLOOR || t === T.DIAG_F || t === T.DIAG_B) {
        // cobbles: two offset rows of stones per tile
        x.fillStyle = `rgb(${16 + h * 6},${24 + h * 7},${42 + h * 9})`; x.fillRect(X, Y, TILE, TILE);
        x.strokeStyle = 'rgba(120,160,220,0.06)'; x.lineWidth = 1;
        for (let r = 0; r < 2; r++) { const off = (r + ty) % 2 ? 8 : 0; x.beginPath(); x.moveTo(X, Y + r * 16 + .5); x.lineTo(X + TILE, Y + r * 16 + .5); x.stroke(); for (let q = off; q < TILE; q += 16) { x.beginPath(); x.moveTo(X + q + .5, Y + r * 16); x.lineTo(X + q + .5, Y + r * 16 + 16); x.stroke(); } }
      }
    }
    const wc = document.createElement('canvas'); wc.width = c.width; wc.height = c.height; const floor = x; x = wc.getContext('2d'); x.scale(k, k);      // walls on their own layer
    for (let ty = 0; ty < wd.h; ty++) for (let tx = 0; tx < wd.w; tx++) {
      const t = wd.at(tx, ty), X = tx * TILE, Y = ty * TILE, h = hash(tx * 7 + ty * 13);
      if (t === T.WALL || t === T.GATE || t === T.TOWER) {
        x.fillStyle = '#04070f'; x.fillRect(X + 3, Y + 4, TILE, TILE);           // drop shadow
        const g = x.createLinearGradient(X, Y, X, Y + TILE); g.addColorStop(0, `rgb(${38 + h * 10},${46 + h * 10},${72 + h * 12})`); g.addColorStop(1, `rgb(${24 + h * 6},${30 + h * 6},${50 + h * 8})`);
        x.fillStyle = g; x.fillRect(X, Y, TILE, TILE);
        x.fillStyle = 'rgba(180,200,255,0.07)';
        if (wd.at(tx, ty - 1) !== T.WALL) x.fillRect(X, Y, TILE, 2);
        if (wd.at(tx - 1, ty) !== T.WALL) x.fillRect(X, Y, 2, TILE);
        if (h > 0.82 && t === T.WALL) { x.fillStyle = 'rgba(255,200,120,0.09)'; x.fillRect(X + 10, Y + 9, 6, 8); }  // a dim window
      } else if (t === T.MIRROR) {
        x.fillStyle = '#04070f'; x.fillRect(X + 3, Y + 4, TILE, TILE);
        const g = x.createLinearGradient(X, Y, X + TILE, Y + TILE); g.addColorStop(0, '#dfe9ff'); g.addColorStop(0.45, '#7f93c4'); g.addColorStop(0.55, '#b9c9f2'); g.addColorStop(1, '#5c6c98');
        x.fillStyle = g; x.fillRect(X + 1, Y + 1, TILE - 2, TILE - 2);
        x.strokeStyle = 'rgba(255,255,255,.55)'; x.strokeRect(X + 1.5, Y + 1.5, TILE - 3, TILE - 3);
      }
      if (t === T.DIAG_F || t === T.DIAG_B) {
        x.fillStyle = 'rgba(40,50,80,.9)'; x.beginPath(); x.arc(X + 16, Y + 16, 5, 0, TAU); x.fill();
        x.strokeStyle = '#d6e2ff'; x.lineWidth = 3.2; x.lineCap = 'round'; x.beginPath();
        if (t === T.DIAG_F) { x.moveTo(X + 3, Y + TILE - 3); x.lineTo(X + TILE - 3, Y + 3); } else { x.moveTo(X + 3, Y + 3); x.lineTo(X + TILE - 3, Y + TILE - 3); }
        x.stroke(); x.strokeStyle = 'rgba(143,233,255,.5)'; x.lineWidth = 1; x.stroke();
      }
    }
    if (Game.tower) { const T_ = Game.tower; x.fillStyle = '#1b2440'; x.beginPath(); x.arc(T_.x, T_.y, 15, 0, TAU); x.fill(); x.strokeStyle = 'rgba(255,230,170,.5)'; x.lineWidth = 2; x.stroke(); }
    floor.drawImage(wc, 0, 0, wd.pw, wd.ph); this.bg = c; this.walls = wc; this.fans = new Map();
  },

  /* ---------- geometry of perception ---------- */
  // the set of points whose light, emitted at the moment with light-path-sum s, reaches the eye now:
  // an ellipse with foci at the source and the observer (a circle of radius s in the true view)
  ell(ctx, fx, fy, s) {
    if (Game.god) { if (s <= 0) return false; ctx.moveTo(fx + s, fy); ctx.arc(fx, fy, s, 0, TAU); return true; }
    const p = Game.player, d = Math.hypot(p.x - fx, p.y - fy);
    if (s <= d + 0.5) return false;
    const a = s / 2, cf = d / 2, b = Math.sqrt(Math.max(0, a * a - cf * cf)), rot = Math.atan2(p.y - fy, p.x - fx);
    const mx = (fx + p.x) / 2, my = (fy + p.y) / 2;
    ctx.moveTo(mx + Math.cos(rot) * a, my + Math.sin(rot) * a);
    ctx.ellipse(mx, my, a, b, rot, 0, TAU); return true;
  },

  frame() {
    const t0 = performance.now(), G = Game, x = this.x, c = cpx();
    if (!G.world) return;
    if (G.mode === 'replay') { Replay.frame(); return; }
    if (G.mode === 'oracle') { Oracle.frame(); return; }
    this.camera();
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#060a16'; x.fillRect(0, 0, this.cv.width, this.cv.height);
    const S = this.s * this.dpr; x.setTransform(S, 0, 0, S, this.cx * this.dpr, this.cy * this.dpr);
    x.imageSmoothingEnabled = true; x.drawImage(this.bg, 0, 0, G.world.pw, G.world.ph);
    const p = G.player;

    // perceived images of everything that moves (observer = you)
    for (const w of G.watchers) {
      w.imgs = imagesOf(G.world, w.hist, p.x, p.y, G.t, { maxDist: 70 * TILE });
      if (w.imgs.length) { const q = w.imgs.reduce((a, b) => (a.delay < b.delay ? a : b)); w.last = { x: q.x, y: q.y, a: q.a, s: q.s, at: G.t, delay: q.delay }; }
    }

    /* field of view → fog */
    this.fogOf(p);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(this.fog, 0, 0, this.cv.width, this.cv.height); x.restore();
    this.known(x);

    /* light layer: light scattered by the night fog, seen above the roofs */
    x.save(); x.globalCompositeOperation = 'lighter';
    this.lamps(x, c); this.beam(x, c); this.flashes(x, c); this.boxes(x);
    x.restore();

    this.gateDraw(x);
    for (const l of G.lamps) { x.fillStyle = '#2a3150'; x.beginPath(); x.arc(l.x, l.y, 4, 0, TAU); x.fill(); const on = G.lampOn(l, G.t - Math.hypot(l.x - p.x, l.y - p.y) / c); x.fillStyle = on ? '#ffe2a8' : '#5a5040'; x.beginPath(); x.arc(l.x, l.y, 2.6, 0, TAU); x.fill(); }

    // watchers: cones, bodies, labels (as seen) + true positions under the pocket watch
    for (const w of G.watchers) for (const q of w.imgs) this.cone(x, q.x, q.y, q.a, Math.floor(q.s / 10), q.path ? 0.45 : 1);
    for (const w of G.watchers) {
      if (!w.imgs.length && w.last && G.t - w.last.at < 7 && !G.god && G.mode !== 'title') this.lastSeen(x, w);
      for (const q of w.imgs) this.watcher(x, q, p);
      if (G.god) this.trueWatcher(x, w);
      if (w.state === ST.alert && w.target && G.mode !== 'title') this.target(x, w.target);
    }
    // what they think they saw
    for (const w of G.watchers) for (const q of w.seen) this.ghost(x, q);
    if (G.tower) for (const r of G.tower.returns) { const f = (G.t - r.t0) / (r.arrive - r.t0); const rx = lerp(r.x, G.tower.x, f), ry = lerp(r.y, G.tower.y, f); x.save(); x.globalCompositeOperation = 'lighter'; const g = x.createRadialGradient(rx, ry, 0, rx, ry, 14); g.addColorStop(0, 'rgba(255,90,110,1)'); g.addColorStop(1, 'rgba(255,90,110,0)'); x.fillStyle = g; x.beginPath(); x.arc(rx, ry, 14, 0, TAU); x.fill(); x.restore(); x.strokeStyle = 'rgba(255,84,112,.35)'; x.setLineDash([3, 5]); x.beginPath(); x.moveTo(rx, ry); x.lineTo(G.tower.x, G.tower.y); x.stroke(); x.setLineDash([]); }
    for (const pg of G.pigeons) this.pigeon(x, pg, p);
    this.wayOut(x, p); this.pastSelves(x, p); this.playerDraw(x, p); this.signs(x, p);

    // pocket-watch tint
    if (G.god && G.mode !== 'lab') { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = 'rgba(80,220,255,0.06)'; x.fillRect(0, 0, this.cv.width, this.cv.height); }
    // vignette
    x.setTransform(1, 0, 0, 1, 0, 0);
    const vg = x.createRadialGradient(this.cv.width / 2, this.cv.height / 2, Math.min(this.cv.width, this.cv.height) * 0.35, this.cv.width / 2, this.cv.height / 2, Math.max(this.cv.width, this.cv.height) * 0.75);
    vg.addColorStop(0, 'rgba(6,10,22,0)'); vg.addColorStop(1, 'rgba(6,10,22,0.7)'); x.fillStyle = vg; x.fillRect(0, 0, this.cv.width, this.cv.height);
    this.frameMs = lerp(this.frameMs, performance.now() - t0, 0.1);
  },

  /* a courier knows the streets by heart: walls stay readable in the dark, only what moves there is hidden */
  known(x) { if (Game.mode === 'title') return; x.save(); x.globalAlpha = 0.34; x.drawImage(this.walls, 0, 0, Game.world.pw, Game.world.ph); x.restore(); },

  fogOf(p) {
    const G = Game, f = this.fx, k = this.dpr / 2 * this.s;
    f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, this.fog.width, this.fog.height);
    f.fillStyle = G.mode === 'title' ? 'rgba(4,7,16,0.5)' : 'rgba(4,7,16,0.66)'; f.fillRect(0, 0, this.fog.width, this.fog.height);
    f.setTransform(k, 0, 0, k, this.cx * this.dpr / 2, this.cy * this.dpr / 2);
    f.globalCompositeOperation = 'destination-out'; f.fillStyle = '#000';
    const N = 720, rays = [];
    for (let i = 0; i < N; i++) rays.push(G.world.ray(p.x, p.y, i / N * TAU, 60 * TILE, 1));
    f.beginPath(); f.moveTo(rays[0].pts[2], rays[0].pts[3]);
    for (let i = 1; i < N; i++) f.lineTo(rays[i].pts[2], rays[i].pts[3]);
    f.closePath(); f.fill();
    f.globalAlpha = 0.82; f.beginPath();
    for (let i = 0; i < N; i++) {
      const a = rays[i], b = rays[(i + 1) % N];
      if (a.pts.length < 6 || b.pts.length < 6 || a.sid !== b.sid) continue;
      f.moveTo(a.pts[2], a.pts[3]); f.lineTo(a.pts[4], a.pts[5]); f.lineTo(b.pts[4], b.pts[5]); f.lineTo(b.pts[2], b.pts[3]); f.closePath();
    }
    f.fill(); f.globalAlpha = 1;
    this.rays = rays;
  },

  lamps(x, c) {
    const G = Game, p = G.player, t = G.t;
    for (const l of G.lamps) {
      const d = Math.hypot(l.x - p.x, l.y - p.y), maxS = d + 2 * l.R + 4;
      x.save(); x.beginPath(); const v = l.vis; x.moveTo(v[0], v[1]); for (let i = 2; i < v.length; i += 2) x.lineTo(v[i], v[i + 1]); x.closePath(); x.clip();
      x.beginPath(); x.arc(l.x, l.y, l.R, 0, TAU); x.clip();
      const g = x.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.R);
      g.addColorStop(0, 'rgba(255,200,120,0.42)'); g.addColorStop(0.5, 'rgba(255,170,80,0.15)'); g.addColorStop(1, 'rgba(255,150,60,0)');
      x.fillStyle = g;
      // emission-time intervals during which the lamp was on, mapped to light-path sums
      const span = G.god ? (l.R / c + 0.1) : (maxS / c + 0.1);
      const k0 = Math.floor((t - span + l.phase) / l.period) - 1, k1 = Math.floor((t + l.phase) / l.period) + 1;
      for (let k = k0; k <= k1; k++) {
        const a = k * l.period - l.phase, b = a + l.on; if (a > t) continue;
        const sOut = c * (t - a), sIn = c * (t - Math.min(b, t));
        x.beginPath(); const ok = this.ell(x, l.x, l.y, sOut); if (!ok) continue;
        if (sIn > 0) this.ell(x, l.x, l.y, sIn);
        x.fill('evenodd');
        // bright rim where the light front is
        if (sOut < maxS) { x.strokeStyle = 'rgba(255,214,150,0.35)'; x.lineWidth = 1.5; x.beginPath(); this.ell(x, l.x, l.y, sOut); x.stroke(); }
      }
      x.restore();
    }
  },

  beam(x, c) {
    const G = Game, T_ = G.tower; if (!T_) return;
    const p = G.player, t = G.t, Dx = p.x - T_.x, Dy = p.y - T_.y, d = Math.hypot(Dx, Dy);
    const maxR = Math.hypot(G.world.pw, G.world.ph), Tm = (maxR * (G.god ? 1 : 1.6) + d) / c, de = 0.012;
    const radius = (s, th) => {
      if (G.god) return s;
      if (s <= d) return -1;
      const ux = Math.cos(th), uy = Math.sin(th); return (s * s - d * d) / (2 * (s - (ux * Dx + uy * Dy)));
    };
    const depth = (th) => T_.depth[(Math.floor((((th % TAU) + TAU) % TAU) / TAU * T_.N)) % T_.N];
    for (let k = 0; k < T_.arms; k++) {
      let prev = null;
      for (let e = t; e > t - Tm; e -= de) {
        const s = c * (t - e), th = G.towerAngle(e) + k * TAU / T_.arms;
        const a1 = th - T_.width, a2 = th + T_.width, r1 = radius(s, a1), r2 = radius(s, a2);
        const ok = r1 >= 0 && r2 >= 0 && r1 < depth(a1) && r2 < depth(a2) && r1 < maxR;
        const cur = ok ? [T_.x + Math.cos(a1) * r1, T_.y + Math.sin(a1) * r1, T_.x + Math.cos(a2) * r2, T_.y + Math.sin(a2) * r2, (r1 + r2) / 2] : null;
        if (cur && prev) {
          const fade = clamp(1 - cur[4] / (maxR * 0.9), 0, 1);
          x.fillStyle = `rgba(255,236,180,${0.05 + 0.35 * fade * fade})`;
          x.beginPath(); x.moveTo(prev[0], prev[1]); x.lineTo(prev[2], prev[3]); x.lineTo(cur[2], cur[3]); x.lineTo(cur[0], cur[1]); x.closePath(); x.fill();
        }
        prev = cur;
      }
    }
    const g = x.createRadialGradient(T_.x, T_.y, 0, T_.x, T_.y, 40); g.addColorStop(0, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,220,150,0)');
    x.fillStyle = g; x.beginPath(); x.arc(T_.x, T_.y, 40, 0, TAU); x.fill();
  },

  /* clip shapes for a light at (px,py), remembered while the map stays the same */
  fanOf(px, py) {
    const key = Math.round(px) + ',' + Math.round(py); let F = this.fans.get(key); if (F) return F;
    F = Game.world.fan(px, py).map(e => {
      const P = new Path2D();
      if (e.rays) e.rays.forEach((r, i) => { i ? P.lineTo(r.pts[2], r.pts[3]) : P.moveTo(r.pts[2], r.pts[3]); });
      else for (const q of e.quads) { P.moveTo(q[0], q[1]); P.lineTo(q[2], q[3]); P.lineTo(q[4], q[5]); P.lineTo(q[6], q[7]); P.closePath(); }
      return { x: e.x, y: e.y, P, bounced: !e.rays };
    });
    if (this.fans.size > 80) this.fans.clear(); this.fans.set(key, F); return F;
  },
  flashes(x, c) {
    const G = Game, t = G.t;
    const col = { gold: [255, 200, 110], alarm: [255, 84, 112], gate: [143, 233, 255], dash: [143, 233, 255], confuse: [200, 150, 255] };
    for (const f of G.flashes) {
      const s = c * (t - f.t0), rgb = f.hue != null ? hsl(f.hue, 90, 70) : (col[f.kind] || [200, 220, 255]), al = f.kind === 'alarm';
      // it starts to fade when its light reaches you, not when it left
      const age = t - f.t0 - (G.god ? 0 : Math.hypot(G.player.x - f.x, G.player.y - f.y) / c), life = f.kind === 'dash' ? 0.6 : f.kind === 'confuse' ? 0.8 : 3.2, fade = clamp(1 - age / life, 0, 1) * (al ? 1 : 0.85);
      if (age < 0 || fade <= 0 || s <= 0) continue;
      for (const e of this.fanOf(f.x, f.y)) {              // straight light first, then what each mirror throws back
        const k = e.bounced ? 0.75 : 1; x.save(); x.clip(e.P); x.beginPath();
        if (this.ell(x, e.x, e.y, s)) {
          x.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${fade * k})`; x.lineWidth = al ? 3 : 2; x.stroke();
          if (al) this.ell(x, e.x, e.y, s - c * ALARM_ON);     // the alarm lantern stays lit for a while: everyone inside this band can see it
          x.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${fade * k * (al ? 0.2 : 0.07)})`; x.fill('evenodd');
        }
        x.restore();
      }
    }
    // the light boom of a super-luminal jump: wavefronts from every point of the path, their envelope is a cone
    const p = G.player;
    if (p.trail.length) {
      for (let i = 0; i < p.trail.length; i += 2) {
        const q = p.trail[i], s = c * (t - q.t), fade = clamp(1 - (t - q.t) / 2.2, 0, 1); if (fade <= 0) continue;
        x.beginPath(); if (!this.ell(x, q.x, q.y, s)) continue;
        x.strokeStyle = `rgba(160,200,255,${fade * 0.45})`; x.lineWidth = 1.2; x.stroke();
      }
    }
  },

  boxes(x) {
    const G = Game, t = G.t;
    for (const b of G.boxes) {
      const glow = b.done ? 1 : 0.35 + 0.15 * Math.sin(t * 3 + b.i);
      const r = b.done ? 30 : 22, g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
      g.addColorStop(0, b.done ? `rgba(255,210,120,${0.6 * glow})` : `rgba(143,233,255,${0.45 * glow})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(b.x, b.y, r, 0, TAU); x.fill();
    }
  },

  gateDraw(x) {
    const G = Game, g = G.gate, t = G.t; if (!g) return;
    for (const b of G.boxes) {
      x.fillStyle = b.done ? '#ffcf7a' : '#c84a5c'; x.fillRect(b.x - 7, b.y - 9, 14, 16);
      x.fillStyle = '#1a1626'; x.fillRect(b.x - 5, b.y - 5, 10, 2);
      if (!b.done) { x.fillStyle = '#ece6d6'; x.font = '10px sans-serif'; x.textAlign = 'center'; x.fillText('✉', b.x, b.y - 13 + Math.sin(t * 3 + b.i) * 1.5); }
    }
    x.save(); x.translate(g.x, g.y);
    if (g.open) {
      x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { x.strokeStyle = `rgba(143,233,255,${0.5 - i * 0.12})`; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 8 + i * 5 + Math.sin(t * 4 + i) * 2, t * (1 + i) , t * (1 + i) + 4.5); x.stroke(); }
    } else {
      x.fillStyle = '#2b3150'; x.fillRect(-15, -15, 30, 30); x.strokeStyle = '#8fe9ff'; x.globalAlpha = 0.5; x.lineWidth = 1.5;
      for (let i = -9; i <= 9; i += 6) { x.beginPath(); x.moveTo(i, -12); x.lineTo(i, 12); x.stroke(); }
      x.globalAlpha = 1;
    }
    x.restore();
  },

  /* once the light of the opening gate has reached you, chevrons run from you towards it */
  gateKnown(p) { const G = Game, g = G.gate; return G.mode === 'play' && g && g.open && G.t - g.openT >= Math.hypot(g.x - p.x, g.y - p.y) / cpx(); },
  wayOut(x, p) {
    const g = Game.gate; if (!this.gateKnown(p) || Math.hypot(g.x - p.x, g.y - p.y) < 2.5 * TILE) return;
    x.save(); x.translate(p.x, p.y); x.rotate(Math.atan2(g.y - p.y, g.x - p.x)); x.strokeStyle = '#8fe9ff'; x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round';
    for (let k = 0; k < 3; k++) { const u = (Game.t * 1.1 + k / 3) % 1, r = 22 + u * 26; x.globalAlpha = Math.sin(u * Math.PI); x.beginPath(); x.moveTo(r - 5, -7); x.lineTo(r + 2, 0); x.lineTo(r - 5, 7); x.stroke(); }
    x.restore();
  },
  /* letters and the open gate outside the window leave a small sign on its edge, with the distance in tiles */
  signs(x, p) {
    const G = Game, q = this.free; if (G.mode !== 'play' || !q) return;
    const X = (v) => v * this.s + this.cx, Y = (v) => v * this.s + this.cy, sx = clamp(X(p.x), q.l, q.r), sy = clamp(Y(p.y), q.t, q.b);
    x.save(); x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.textAlign = 'center';
    const sign = (o, col, letter) => {
      const ox = X(o.x), oy = Y(o.y); if (ox > 4 && ox < this.W - 4 && oy > 4 && oy < this.H - 4) return;
      const dx = ox - sx, dy = oy - sy, f = Math.min(dx > 0 ? (q.r - sx) / dx : dx < 0 ? (q.l - sx) / dx : 1, dy > 0 ? (q.b - sy) / dy : dy < 0 ? (q.t - sy) / dy : 1, 1), ex = sx + dx * f, ey = sy + dy * f, a = Math.atan2(dy, dx);
      x.save(); x.translate(ex, ey); x.fillStyle = 'rgba(6,10,22,.82)'; x.strokeStyle = col; x.lineWidth = 1.4; x.beginPath(); x.arc(0, 0, 12, 0, TAU); x.fill(); x.stroke();
      if (letter) { x.strokeStyle = '#ece6d6'; x.lineWidth = 1.2; x.strokeRect(-5.5, -4, 11, 8); x.beginPath(); x.moveTo(-5.5, -4); x.lineTo(0, 1); x.lineTo(5.5, -4); x.stroke(); } else { x.strokeStyle = col; x.lineWidth = 1.6; x.beginPath(); x.arc(0, 0, 5.5, Game.t * 2, Game.t * 2 + 4.6); x.stroke(); }
      x.save(); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(18, 0); x.lineTo(13, -4); x.lineTo(13, 4); x.closePath(); x.fill(); x.restore();
      x.font = '600 10px "JetBrains Mono", monospace'; x.fillStyle = '#ece6d6'; x.fillText(Math.round(Math.hypot(o.x - p.x, o.y - p.y) / TILE), 0, ey > this.H / 2 ? -17 : 25); x.restore();
    };
    for (const b of G.boxes) if (!b.done) sign(b, '#ff8a9c', true);
    if (this.gateKnown(p)) sign(G.gate, '#8fe9ff', false);
    x.restore();
  },

  cone(x, wx, wy, ang, state, alpha) {
    const G = Game, n = 36, near = [], far = [];
    const rd = RANGE_DARK * TILE, rl = RANGE_LIT * TILE;
    const red = state === ST.alert, col = red ? '255,84,112' : state === ST.confused ? '200,150,255' : '255,196,107';
    x.save();
    const g = x.createRadialGradient(wx, wy, 0, wx, wy, rd);
    g.addColorStop(0, `rgba(${col},${0.22 * alpha})`); g.addColorStop(1, `rgba(${col},${0.03 * alpha})`);
    x.fillStyle = g; x.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = ang - CONE + 2 * CONE * i / n, r = G.world.ray(wx, wy, a, rd, 1);
      near.push(r);
    }
    x.moveTo(wx, wy); for (const r of near) x.lineTo(r.pts[2], r.pts[3]); x.closePath(); x.fill();
    for (let i = 0; i < n; i++) { const a = near[i], b = near[i + 1]; if (a.pts.length < 6 || b.pts.length < 6 || a.sid !== b.sid) continue; x.beginPath(); x.moveTo(a.pts[2], a.pts[3]); x.lineTo(a.pts[4], a.pts[5]); x.lineTo(b.pts[4], b.pts[5]); x.lineTo(b.pts[2], b.pts[3]); x.fill(); }
    // far outline: how far they see you if you stand in light
    x.strokeStyle = `rgba(${col},${0.22 * alpha})`; x.setLineDash([2, 5]); x.lineWidth = 1; x.beginPath();
    for (let i = 0; i <= n; i += 2) { const a = ang - CONE + 2 * CONE * i / n, h = G.world.march(wx, wy, Math.cos(a), Math.sin(a), rl); const d = h ? h.t : rl; const px = wx + Math.cos(a) * d, py = wy + Math.sin(a) * d; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke(); x.setLineDash([]); x.restore();
  },

  watcher(x, q, p) {
    const G = Game, D = doppler(q, p.x, p.y), lg = Math.log(D);
    const hue = 38 + clamp(lg * -0 + (lg > 0 ? lg * 260 : lg * 90), -38, 175);
    const state = Math.floor(q.s / 10), sus = (q.s % 10) / 9.9, mir = !!q.path;
    const [r, g, b] = hsl(hue, 95, mir ? 78 : 64);
    x.save(); x.translate(q.x, q.y);
    if (mir) x.globalAlpha = 0.72;
    const gl = x.createRadialGradient(0, 0, 0, 0, 0, 26); gl.addColorStop(0, `rgba(${r},${g},${b},.45)`); gl.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gl; x.beginPath(); x.arc(0, 0, 26, 0, TAU); x.fill();
    x.rotate(q.a);
    x.fillStyle = '#0d1020'; x.strokeStyle = `rgb(${r},${g},${b})`; x.lineWidth = 2;
    x.beginPath(); x.moveTo(13, 0); x.lineTo(-9, 10); x.quadraticCurveTo(-14, 0, -9, -10); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = `rgb(${r},${g},${b})`; x.beginPath(); x.arc(5, 0, 3.2, 0, TAU); x.fill();
    x.rotate(-q.a);
    if (sus > 0.02 && state !== ST.alert) { x.strokeStyle = 'rgba(255,84,112,.9)'; x.lineWidth = 2.5; x.beginPath(); x.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + TAU * sus); x.stroke(); }
    const icon = state === ST.suspect ? '?' : state === ST.alert ? '!' : state === ST.search ? '…' : state === ST.confused ? '?!' : '';
    if (icon) { x.font = '700 15px "Noto Sans SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = state === ST.alert ? '#ff5470' : state === ST.confused ? '#c896ff' : '#ffc46b'; x.fillText(icon, 0, -20); }
    if (G.mode !== 'title') {
      x.font = '600 9.5px "JetBrains Mono", monospace'; x.textAlign = 'center'; x.fillStyle = mir ? '#c9d6ff' : 'rgba(236,230,214,.85)';
      x.fillText((mir ? '镜 ' : '') + q.delay.toFixed(1) + 's' + (q.rev ? ' ↺' : ''), 0, 27);
    }
    x.restore();
  },
  trueWatcher(x, w) {
    x.save(); x.strokeStyle = 'rgba(143,233,255,.9)'; x.setLineDash([3, 3]); x.lineWidth = 1.5;
    x.beginPath(); x.arc(w.x, w.y, 12, 0, TAU); x.stroke();
    x.beginPath(); x.moveTo(w.x, w.y); x.lineTo(w.x + Math.cos(w.ang - CONE) * RANGE_DARK * TILE, w.y + Math.sin(w.ang - CONE) * RANGE_DARK * TILE); x.moveTo(w.x, w.y); x.lineTo(w.x + Math.cos(w.ang + CONE) * RANGE_DARK * TILE, w.y + Math.sin(w.ang + CONE) * RANGE_DARK * TILE); x.stroke();
    x.setLineDash([]); x.font = '600 9px "JetBrains Mono", monospace'; x.textAlign = 'center'; x.fillStyle = '#8fe9ff'; x.fillText('此刻', w.x, w.y - 16);
    x.restore();
  },
  lastSeen(x, w) {
    const L = w.last, age = Game.t - L.at, a = clamp(1 - age / 7, 0, 1) * 0.5;
    x.save(); x.globalAlpha = a; x.strokeStyle = '#ffc46b'; x.setLineDash([2, 4]); x.beginPath(); x.arc(L.x, L.y, 11, 0, TAU); x.stroke(); x.setLineDash([]);
    x.font = '9px "JetBrains Mono", monospace'; x.textAlign = 'center'; x.fillStyle = '#ffc46b'; x.fillText('最后目击 ' + (age + L.delay).toFixed(1) + 's', L.x, L.y + 24); x.restore();
  },
  ghost(x, q) {
    const t = Game.t; x.save(); x.translate(q.x, q.y);
    x.strokeStyle = 'rgba(255,84,112,.85)'; x.setLineDash([3, 3]); x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, 10 + Math.sin(t * 10) * 1, 0, TAU); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(255,84,112,.18)'; x.fill();
    x.font = '9px "Noto Sans SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ff8094'; x.fillText('他眼中的你', 0, -15);
    x.restore();
  },
  target(x, tg) {
    const t = Game.t, r = 9 + Math.sin(t * 8) * 2; x.save(); x.strokeStyle = 'rgba(255,84,112,.7)'; x.lineWidth = 1.5;
    x.beginPath(); x.arc(tg[0], tg[1], r, 0, TAU); x.moveTo(tg[0] - r - 4, tg[1]); x.lineTo(tg[0] + r + 4, tg[1]); x.moveTo(tg[0], tg[1] - r - 4); x.lineTo(tg[0], tg[1] + r + 4); x.stroke(); x.restore();
  },
  pigeon(x, pg, p) {
    const imgs = pg.hist.roots(p.x, p.y, Game.t, 12, [], null);
    for (const q of imgs) {
      const D = doppler(q, p.x, p.y), lg = Math.log(D), hue = 130 + clamp(lg > 0 ? lg * 160 : lg * 150, -130, 140);
      const [r, g, b] = hsl(hue, 100, 68), sz = 7 * clamp(Math.pow(D, 0.6), 0.6, 1.8);
      x.save(); x.translate(q.x, q.y); x.globalCompositeOperation = 'lighter';
      const gl = x.createRadialGradient(0, 0, 0, 0, 0, sz * 3); gl.addColorStop(0, `rgba(${r},${g},${b},.55)`); gl.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = gl; x.beginPath(); x.arc(0, 0, sz * 3, 0, TAU); x.fill();
      x.rotate(q.a); const fl = Math.sin(Game.t * 18 + pg.i) * 0.6;
      x.strokeStyle = `rgb(${r},${g},${b})`; x.lineWidth = 2; x.beginPath(); x.moveTo(-sz, -sz * fl); x.lineTo(0, 0); x.lineTo(-sz, sz * fl); x.stroke();
      x.restore();
    }
  },
  /* Outrun your own light and you can turn round and see yourself, still on the way.
     A mirror shows you too, late by the time light needs to go there and back. */
  pastSelves(x, p) {
    const G = Game; if (!p.hist || !p.hist.roots || G.mode === 'title') return;
    const imgs = imagesOf(G.world, p.hist, p.x, p.y, G.t, { maxDist: 14 * TILE });
    let mirrored = 0;
    for (const q of imgs) {
      if (q.delay < 0.06 || Math.hypot(q.x - p.x, q.y - p.y) < 0.45 * TILE) continue;
      if (q.path && ++mirrored > 3) continue;
      const al = q.path ? 0.32 : 0.85; x.save(); x.globalAlpha = al; x.translate(q.x, q.y);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 22); g.addColorStop(0, q.rev ? 'rgba(200,170,255,.55)' : 'rgba(143,233,255,.5)'); g.addColorStop(1, 'rgba(143,233,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 22, 0, TAU); x.fill();
      x.fillStyle = q.rev ? 'rgba(214,190,255,.9)' : 'rgba(190,240,255,.9)'; x.beginPath(); x.arc(0, 0, 7, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(234,252,255,.7)'; x.setLineDash([2, 3]); x.lineWidth = 1; x.beginPath(); x.arc(0, 0, 11, 0, TAU); x.stroke(); x.setLineDash([]);
      if (!q.path) { x.font = '9.5px "Noto Sans SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = q.rev ? '#d6beff' : '#bdf0ff'; x.fillText(q.rev ? '倒着走的你' : q.delay.toFixed(1) + 's 前的你', 0, -16); }
      x.restore();
    }
  },
  playerDraw(x, p) {
    const G = Game, h = p.hist, t = G.t;
    // scarf: the last half second of where you actually were
    x.save(); x.lineCap = 'round';
    for (let k = 1; k < 40 && k < h.len; k++) {
      const i = h.idx(k), j = h.idx(k - 1); if (t - h.t[i] > 0.45) break;
      const a = 1 - (t - h.t[i]) / 0.45; x.strokeStyle = `rgba(143,233,255,${a * 0.5})`; x.lineWidth = 6 * a; x.beginPath(); x.moveTo(h.x[j], h.y[j]); x.lineTo(h.x[i], h.y[i]); x.stroke();
    }
    x.restore();
    const watched = G.watchers.some(w => w.seen.length);
    x.save(); x.translate(p.x, p.y); x.globalCompositeOperation = 'lighter';
    const gl = x.createRadialGradient(0, 0, 0, 0, 0, 34); gl.addColorStop(0, 'rgba(170,240,255,.55)'); gl.addColorStop(1, 'rgba(143,233,255,0)');
    x.fillStyle = gl; x.beginPath(); x.arc(0, 0, 34, 0, TAU); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = p.alive ? '#eafcff' : '#ff5470'; x.beginPath(); x.arc(0, 0, 8, 0, TAU); x.fill();
    x.rotate(p.ang); x.fillStyle = '#ffc46b'; x.fillRect(4, -3, 7, 6); x.rotate(-p.ang);
    if (watched && G.mode === 'play') { x.strokeStyle = 'rgba(255,84,112,.9)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 14 + Math.sin(t * 12) * 1.5, 0, TAU); x.stroke(); }
    if (p.dashT > 0) { x.strokeStyle = 'rgba(143,233,255,.6)'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, 12, 0, TAU); x.stroke(); }
    x.restore();
  }
};

function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
