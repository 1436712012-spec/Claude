'use strict';
/* ============================================================
   慢光之城 · replay — rewatch a run through anyone's eyes
   The whole run is logged; any observer at any moment can then
   solve the light-cone equation against the log, so the replay
   shows exactly what that watcher saw, and when.
   ============================================================ */
class LogHist {             // duck-types Hist.roots() over a recorded log
  constructor() { this.t = []; this.x = []; this.y = []; this.vx = []; this.vy = []; this.a = []; this.s = []; this.seen = []; }
  push(t, x, y, vx, vy, a, s, seen) { this.t.push(t); this.x.push(x); this.y.push(y); this.vx.push(vx); this.vy.push(vy); this.a.push(a); this.s.push(s || 0); this.seen.push(seen ? 1 : 0); }
  last(tau) { let lo = 0, hi = this.t.length - 1; if (hi < 0 || this.t[0] > tau) return -1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.t[m] <= tau) lo = m; else hi = m - 1; } return lo; }
  at(tau) {
    const i = this.last(tau); if (i < 0) return null; const j = Math.min(i + 1, this.t.length - 1);
    const f = j > i ? clamp((tau - this.t[i]) / (this.t[j] - this.t[i] || 1), 0, 1) : 0;
    return { x: lerp(this.x[i], this.x[j], f), y: lerp(this.y[i], this.y[j], f), vx: this.vx[i], vy: this.vy[i], a: angLerp(this.a[i], this.a[j], f), s: this.s[i], delay: 0, seen: this.seen[i] };
  }
  roots(ox, oy, tNow, maxDelay, out, tag) {
    const c = cpx(); let prevG = 0, pi = -1;
    for (let i = this.last(tNow); i >= 0; i--) {
      const age = tNow - this.t[i], g = c * age - Math.hypot(ox - this.x[i], oy - this.y[i]);
      if (pi >= 0 && ((prevG <= 0 && g > 0) || (prevG > 0 && g <= 0))) {
        const f = prevG / (prevG - g);
        out.push({ x: lerp(this.x[pi], this.x[i], f), y: lerp(this.y[pi], this.y[i], f), vx: lerp(this.vx[pi], this.vx[i], f), vy: lerp(this.vy[pi], this.vy[i], f),
          a: angLerp(this.a[pi], this.a[i], f), delay: lerp(tNow - this.t[pi], age, f), s: f < 0.5 ? this.s[pi] : this.s[i], rev: prevG > 0, tag });
      }
      if (age > maxDelay) break;
      prevG = g; pi = i;
    }
    return out;
  }
}

const Replay = {
  P: null, W: [], flashes: [], lastPT: -1e9, tau: 0, T: 0, view: -1, playing: true, speed: 1, prevMode: 'over', caughtBy: -1,

  reset(G) {
    this.P = new LogHist(); this.flashes = []; this.lastPT = -1e9; this.caughtBy = -1;
    const p = G.player; this.P.push(-14, p.x, p.y, 0, 0, p.ang, 0, 0); this.lastPT = -14;
    this.W = G.watchers.map(w => { const L = new LogHist(); L.push(-14, w.x, w.y, 0, 0, w.ang, 0, 0); return L; });
  },
  addFlash(f) { if (this.P) this.flashes.push(f); },
  rec(G) {
    if (!this.P) return;
    const h = G.player.hist, fresh = [];
    for (let k = 0; k < h.len; k++) { const i = h.idx(k); if (h.t[i] <= this.lastPT) break; fresh.push(i); }
    for (let n = fresh.length - 1; n >= 0; n--) { const i = fresh[n]; this.P.push(h.t[i], h.x[i], h.y[i], h.vx[i], h.vy[i], h.a[i], 0, 0); }
    if (fresh.length) this.lastPT = h.t[fresh[0]];
    G.watchers.forEach((w, j) => { const H = w.hist, i = H.idx(0); this.W[j].push(H.t[i], H.x[i], H.y[i], H.vx[i], H.vy[i], H.a[i], H.s[i], w.seen.length > 0); });
  },

  /* ---------- open / controls ---------- */
  open() {
    const G = Game; this.prevMode = G.mode; G.mode = 'replay';
    this.T = Math.max(this.P.t[this.P.t.length - 1], 0.1);
    // default view: whoever caught you, otherwise whoever watched you the longest
    let best = -1, bestN = 0;
    this.W.forEach((L, j) => { const n = L.seen.reduce((a, b) => a + b, 0); if (n > bestN) { bestN = n; best = j; } });
    this.view = this.caughtBy >= 0 ? this.caughtBy : best;
    const L = this.view >= 0 ? this.W[this.view] : null, first = L ? L.seen.indexOf(1) : -1;
    this.tau = first > 0 ? Math.max(0, L.t[first] - 3) : 0;
    this.playing = true; this.speed = 1;
    UI.show(null); UI.hud(false); $('tip').innerHTML = ''; $('replay').hidden = false; $('rpHead').hidden = false;
    this.buildViews(); this.strip(); this.sync();
  },
  toggle() { this.playing = !this.playing; if (this.playing && this.tau >= this.T) this.tau = 0; },
  close() { $('replay').hidden = true; $('rpHead').hidden = true; Game.mode = this.prevMode; UI.show('result'); },
  setView(v) { this.view = v; [...$('rpViews').children].forEach((b, i) => { b.classList.toggle('on', i - 1 === v); b.setAttribute('aria-pressed', i - 1 === v); }); this.strip(); },
  buildViews() {
    const box = $('rpViews'); box.innerHTML = '';
    const mk = (v, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'hbtn' + (v === this.view ? ' on' : ''); b.setAttribute('aria-pressed', v === this.view); b.textContent = label; b.onclick = () => { Audio.sfx('ui'); this.setView(v); }; box.appendChild(b); };
    mk(-1, '你');
    this.W.forEach((L, j) => mk(j, `守望者 ${j + 1}` + (j === this.caughtBy ? ' ✕' : L.seen.includes(1) ? ' ●' : '')));
  },
  strip() {
    const cv = $('rpStrip'), w = cv.width = 600, h = cv.height = 8, x = cv.getContext('2d');
    x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(143,233,255,.12)'; x.fillRect(0, 3, w, 2);
    const Ls = this.view >= 0 ? [this.W[this.view]] : this.W;
    x.fillStyle = 'rgba(255,84,112,.85)';
    for (const L of Ls) for (let i = 1; i < L.t.length; i++) if (L.seen[i]) { const a = L.t[i - 1] / this.T * w, b = L.t[i] / this.T * w; x.fillRect(a, 1, Math.max(1, b - a), 6); }
    x.fillStyle = '#ece6d6';
    for (const f of this.flashes) if (f.kind === 'alarm' && f.t0 >= 0) x.fillRect(f.t0 / this.T * w - 1, 0, 2, 8);
  },
  sync() {
    $('rpTime').textContent = `${this.tau.toFixed(1)} / ${this.T.toFixed(1)} s`;
    $('rpSlider').value = String(Math.round(this.tau / this.T * 1000));
    $('rpPlay').textContent = this.playing ? '暂停' : '播放';
    $('rpSpeed').textContent = this.speed + '×';
  },
  step(dt) {
    if (this.playing) { this.tau += dt * this.speed; if (this.tau >= this.T) { this.tau = this.T; this.playing = false; } }
    this.sync();
  },

  /* ---------- drawing: borrow the live renderer, swap in the past ---------- */
  frame() {
    const G = Game, x = R.x, tau = this.tau;
    const obs = this.view < 0 ? this.P.at(tau) : this.W[this.view].at(tau);
    if (!obs) return;
    const keep = { t: G.t, player: G.player, flashes: G.flashes, god: G.god, boxes: G.boxes, gate: G.gate, watchers: G.watchers };
    G.t = tau; G.god = false;
    G.player = { x: obs.x, y: obs.y, ang: obs.a, trail: [], hist: { len: 0 }, alive: true };
    G.flashes = this.flashes.filter(f => f.t0 <= tau).map(f => Object.assign({}, f));
    G.boxes = keep.boxes.map(b => Object.assign({}, b, { done: b.done && b.doneT <= tau }));
    G.gate = keep.gate && Object.assign({}, keep.gate, { open: keep.gate.open && keep.gate.openT <= tau });
    let head = '';
    try {
      R.camera();
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#060a16'; x.fillRect(0, 0, R.cv.width, R.cv.height);
      const S = R.s * R.dpr; x.setTransform(S, 0, 0, S, R.cx * R.dpr, R.cy * R.dpr);
      x.drawImage(R.bg, 0, 0, G.world.pw, G.world.ph);
      R.fogOf(obs);
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(R.fog, 0, 0, R.cv.width, R.cv.height); x.restore(); R.known(x);
      x.save(); x.globalCompositeOperation = 'lighter'; R.lamps(x, cpx()); R.beam(x, cpx()); R.flashes(x, cpx()); R.boxes(x); x.restore();
      R.gateDraw(x);
      const maxD = 70 * TILE;
      // every other watcher, as this observer saw them
      this.W.forEach((L, j) => {
        if (j === this.view) return;
        const imgs = imagesOf(G.world, L, obs.x, obs.y, tau, { maxDist: maxD });
        for (const q of imgs) R.cone(x, q.x, q.y, q.a, Math.floor(q.s / 10), q.path ? 0.45 : 1);
        for (const q of imgs) R.watcher(x, q, obs);
      });
      const you = this.P.at(tau);
      if (this.view < 0) {
        this.youDot(x, you, 1); R.pastSelves(x, { x: obs.x, y: obs.y, hist: this.P });
        head = '你的眼睛 · 你看到的守望者全都来自过去';
      } else {
        const me = obs, st = Math.floor(me.s / 10);
        R.cone(x, me.x, me.y, me.a, st, 1);
        R.watcher(x, Object.assign({}, me, { delay: 0, path: null, vx: 0, vy: 0 }), me);
        x.save(); x.strokeStyle = '#ece6d6'; x.lineWidth = 1.5; x.setLineDash([6, 4]); x.beginPath(); x.arc(me.x, me.y, 22, 0, TAU); x.stroke(); x.restore();
        // the courier as this watcher saw them, and where they really were
        const imgs = imagesOf(G.world, this.P, me.x, me.y, tau, { maxDist: maxD });
        this.youDot(x, you, 0.55, true);
        let lag = null;
        for (const q of imgs) {
          const ax = q.path ? q.path[0] : q.x, ay = q.path ? q.path[1] : q.y;
          const inCone = Math.abs(angDiff(me.a, Math.atan2(ay - me.y, ax - me.x))) <= CONE || q.len < 1.1 * TILE;
          const inRange = q.len <= RANGE_LIT * TILE;
          this.seenDot(x, q, inCone && inRange);
          x.save(); x.strokeStyle = 'rgba(236,230,214,.35)'; x.setLineDash([2, 4]); x.beginPath(); x.moveTo(q.x, q.y); x.lineTo(you.x, you.y); x.stroke(); x.restore();
          if (q.path) { x.save(); x.strokeStyle = 'rgba(201,214,255,.5)'; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(q.x, q.y); x.lineTo(q.path[0], q.path[1]); x.lineTo(me.x, me.y); x.stroke(); x.restore(); }
          const gap = Math.hypot(q.x - you.x, q.y - you.y) / TILE;
          if (!lag || q.delay < lag.delay) lag = { delay: q.delay, gap, n: imgs.length };
        }
        const name = `守望者 ${this.view + 1} 的眼睛`;
        if (!lag) head = `${name} · 他看不见你`;
        else head = `${name} · 他看到的你是 ${lag.delay.toFixed(2)} 秒前的，离真实的你 ${lag.gap.toFixed(1)} 格` + (lag.n > 1 ? ` · 他眼前有 ${lag.n} 个你` : '');
      }
    } finally {
      Object.assign(G, keep);
    }
    // vignette
    x.setTransform(1, 0, 0, 1, 0, 0);
    const vg = x.createRadialGradient(R.cv.width / 2, R.cv.height / 2, Math.min(R.cv.width, R.cv.height) * 0.35, R.cv.width / 2, R.cv.height / 2, Math.max(R.cv.width, R.cv.height) * 0.75);
    vg.addColorStop(0, 'rgba(6,10,22,0)'); vg.addColorStop(1, 'rgba(6,10,22,0.7)'); x.fillStyle = vg; x.fillRect(0, 0, R.cv.width, R.cv.height);
    if ($('rpHead').textContent !== head) $('rpHead').textContent = head;
  },
  youDot(x, p, alpha, label) {
    x.save(); x.globalAlpha = alpha; x.translate(p.x, p.y);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 28); g.addColorStop(0, 'rgba(170,240,255,.6)'); g.addColorStop(1, 'rgba(143,233,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 28, 0, TAU); x.fill();
    x.fillStyle = '#eafcff'; x.beginPath(); x.arc(0, 0, 7, 0, TAU); x.fill();
    if (label) { x.globalAlpha = 1; x.font = '10px "Noto Sans SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = '#8fe9ff'; x.fillText('真实的你', 0, 22); }
    x.restore();
  },
  seenDot(x, q, noticed) {
    const col = noticed ? '255,84,112' : '255,196,107';
    x.save(); x.translate(q.x, q.y);
    x.strokeStyle = `rgba(${col},.95)`; x.lineWidth = 2; x.setLineDash([3, 3]); x.beginPath(); x.arc(0, 0, 11, 0, TAU); x.stroke(); x.setLineDash([]);
    x.fillStyle = `rgba(${col},.22)`; x.fill();
    x.font = '600 10px "Noto Sans SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = `rgb(${col})`;
    x.fillText((noticed ? '他眼中的你' : '在他身后的你') + (q.rev ? ' ↺' : ''), 0, -16);
    x.font = '600 9.5px "JetBrains Mono", monospace'; x.fillText((q.path ? '镜 ' : '') + q.delay.toFixed(2) + 's 前', 0, 25);
    x.restore();
  }
};
