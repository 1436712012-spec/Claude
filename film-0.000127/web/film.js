// The projector: the picture arrives in pieces of six seconds, the words and the film grain are laid over it here.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const pause = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- the picture
export class Stream {
  constructor(video, base) { this.video = video; this.base = base; this.ahead = 9; this.bells = new Set(); this.plain = false; for (const e of ['timeupdate', 'seeking', 'playing']) video.addEventListener(e, () => this.ring()); video.addEventListener('seeking', () => this.jump()); }
  ring() { for (const f of this.bells) f(); this.bells.clear(); }
  wait(ms = 400) { return new Promise(r => { const t = setTimeout(r, ms); this.bells.add(() => { clearTimeout(t); r(); }); }); }
  async open() {
    const MS = self.ManagedMediaSource || self.MediaSource, table = n => fetch(this.base + n + '.json').then(r => { if (!r.ok) throw Error(n + ' ' + r.status); return r.json(); });
    try {
      if (!MS) throw Error('no media source');
      const [h, m] = await Promise.all([table('h'), table('m')]); this.tiers = { h, m }; for (const t of [h, m]) t.rate = t.segments.reduce((s, x) => s + x[1], 0) * 8 / t.duration;
      this.type = c => `video/mp4; codecs="${c}, mp4a.40.2"`; if (!MS.isTypeSupported(this.type(h.codec))) throw Error('codec');
      this.duration = h.duration; const ms = this.ms = new MS(); this.video.disableRemotePlayback = true; const url = URL.createObjectURL(ms); this.video.src = url;
      await new Promise((ok, no) => { ms.addEventListener('sourceopen', ok, { once: true }); setTimeout(() => no(Error('source did not open')), 8000); }); URL.revokeObjectURL(url);
      this.sb = ms.addSourceBuffer(this.type(h.codec)); this.now = h.codec; ms.duration = h.duration; this.pump().catch(e => this.fallback(e));
    } catch (e) { this.fallback(e); }
  }
  fallback(e) {                                               // one small file for browsers without media sources, or if a piece cannot be had
    if (this.plain) return; this.plain = true; console.info('single file:', String(e && e.message || e)); const v = this.video, t = v.currentTime, going = !v.paused; v.src = this.base + 'small.mp4';
    v.addEventListener('loadedmetadata', () => { if (t > .1) v.currentTime = t; if (going) v.play().catch(() => {}); }, { once: true }); v.load();
  }
  start(i) { return this.tiers.h.segments[i][0]; }
  end(i) { const s = this.tiers.h.segments; return i + 1 < s.length ? s[i + 1][0] : this.duration; }
  index(t) { const s = this.tiers.h.segments; let i = 0; while (i + 1 < s.length && s[i + 1][0] <= t + .01) i++; return i; }
  has(i) { const b = this.sb.buffered, a = this.start(i) + .15, z = this.end(i) - .15; for (let k = 0; k < b.length; k++) if (b.start(k) <= a && b.end(k) >= z) return true; return false; }
  next() { const t = this.video.currentTime, n = this.tiers.h.segments.length; for (let i = this.index(t); i < n && this.start(i) < t + this.ahead; i++) if (!this.has(i)) return i; return -1; }
  pick() { const wide = this.video.clientWidth * (devicePixelRatio || 1) > 1400; if (navigator.connection && navigator.connection.saveData) return 'm'; return wide && (!this.rate || this.rate > this.tiers.h.rate * 1.5) ? 'h' : 'm'; }
  jump() { if (this.job && this.sb && this.job.i !== this.index(this.video.currentTime) && !this.has(this.index(this.video.currentTime))) this.job.stop.abort(); }
  get ready() { const b = this.video.buffered; return this.plain ? 1 : b.length ? clamp(b.end(b.length - 1) / 6) : this.job ? .9 * clamp(this.job.got / this.job.size) : 0; }
  done() { return new Promise((ok, no) => { this.sb.addEventListener('updateend', ok, { once: true }); this.sb.addEventListener('error', () => no(Error('append')), { once: true }); }); }
  async pump() {
    let miss = 0;
    while (!this.plain) {
      const i = this.next();
      if (i < 0) { if (this.has(this.tiers.h.segments.length - 1) && this.ms.readyState === 'open' && !this.sb.updating) this.ms.endOfStream(); await this.wait(); continue; }
      const q = this.pick(), tier = this.tiers[q], stop = new AbortController(), t0 = performance.now(); this.job = { i, stop, got: 0, size: tier.segments[i][1] };
      let data;
      try {
        const r = await fetch(`${this.base}${q}${String(i).padStart(2, '0')}.mp4`, { signal: stop.signal }); if (!r.ok) throw Error('piece ' + i + ' ' + r.status);
        const reader = r.body.getReader(), parts = []; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); this.job.got += value.length; if (this.tick) this.tick(); }
        data = new Uint8Array(this.job.got); let o = 0; for (const p of parts) { data.set(p, o); o += p.length; } const dt = (performance.now() - t0) / 1000; if (data.length > 2e5 && dt > .02) this.rate = this.rate ? this.rate * .6 + .4 * data.length * 8 / dt : data.length * 8 / dt; miss = 0;
      } catch (e) { this.job = null; if (e.name === 'AbortError') continue; if (++miss > 4) throw e; await pause(500 * miss); continue; }
      if (this.now !== tier.codec && this.sb.changeType) { this.sb.changeType(this.type(tier.codec)); this.now = tier.codec; }
      const t = this.video.currentTime, b = this.sb.buffered; if (b.length && b.start(0) < t - 45) { const d = this.done(); this.sb.remove(0, t - 20); await d; }
      for (let k = 0; ; k++) try { const d = this.done(); this.sb.appendBuffer(data); await d; break; } catch (e) { if (e.name !== 'QuotaExceededError' || k > 3) throw e; const d = this.done(); this.sb.remove(0, Math.max(.1, this.video.currentTime - 4)); await d; this.ahead = Math.max(12, this.ahead * .7); }
      this.job = null; if (this.tick) this.tick();
    }
  }
}

// ---------------------------------------------------------------- the words
const month = (t, [a, b]) => { const u = clamp(((t - a) / (b - a) - .03) / .89), m = 1 + 10.2 * u * u * u * (u * (6 * u - 15) + 10), i = Math.floor(m + .5); return `${1972 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}    海面温度距平  ERA5`; };
const D0 = Date.UTC(2022, 10, 8, 14), D1 = Date.UTC(2022, 11, 18, 20, 44), day = (t, [a, b]) => new Date(D0 + (D1 - D0) * clamp((t - a) / (b - a))).toISOString().slice(0, 16).replace('T', '  ');
export class Words {
  constructor(film, el) {                                     // el: sub, cap: [two lines], digits, last, credits
    this.film = film; this.el = el; this.lang = 'zh'; this.cache = new Map();
    el.digits.replaceChildren(...film.digits.map(([c]) => Object.assign(document.createElement('span'), { textContent: c })));
    el.last.replaceChildren(...[...film.last[0]].map(c => Object.assign(document.createElement('span'), { textContent: c })));
    el.credits.replaceChildren(...film.credits.flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })])); this.at(0);
  }
  put(el, key, v) { const k = (this.cache.get(el) || this.cache.set(el, {}).get(el)); if (k[key] === v) return; k[key] = v; if (key === 'text') el.textContent = v; else el.style[key] = v; }
  at(t) {
    const f = this.film, e = this.el; let line = ''; if (this.lang !== 'off') { const c = f.cards.find(c => t >= c[2] && t < c[3]); if (c) line = c[this.lang === 'en' ? 1 : 0]; else if (this.lang === 'en' && t >= f.last[2] + .6 && t < f.last[3]) line = f.last[1]; }
    this.put(e.sub, 'text', line);
    for (const row of [0, 1]) {
      const c = f.captions.find(c => c[3] === row && t >= c[1] && t < c[2]); let s = '', a = 0;
      if (c) { s = c[0]; const n = Math.max(0, Math.floor((t - c[1]) * 26)); if (s.startsWith('1972')) s = month(t, f.running.month); else if (s.includes('→')) s = day(t, f.running.wind); s = [...s].slice(0, n * 1.25 + 1).join(''); a = .82 * ease((c[2] - t) / .5); }
      this.put(e.cap[row], 'text', s); this.put(e.cap[row], 'opacity', a.toFixed(2));
    }
    f.digits.forEach(([, on], i) => this.put(e.digits.children[i], 'opacity', (t < on || t > f.digitsEnd ? 0 : (.46 + .49 * Math.exp((on - t) / .9)) * ease((f.digitsEnd - t) / 1.6)).toFixed(2)));
    const [, , a, b] = f.last; [...e.last.children].forEach((s, i) => { const you = s.textContent === '你', on = a + i * .20 + (i > 4 ? .35 : 0); this.put(s, 'opacity', (t < on || t > b + .6 ? 0 : ease((t - on) / .55) * ease((b + (you ? .55 : -.25) - t) / (you ? .9 : .8))).toFixed(2)); });
    f.credits.forEach(([, , on, z], i) => [0, 1].forEach(k => this.put(e.credits.children[i * 2 + k], 'opacity', (t < on || t > z ? 0 : ease((t - on) / .35) * ease((z - t) / 1.1) * (k ? .95 : .62)).toFixed(2))));
    const [text, on, off] = f.colophon; this.put(e.colophon, 'text', text); this.put(e.colophon, 'opacity', (t < on || t > off ? 0 : .6 * ease((t - on) / .8) * ease((off - t) / 1.1)).toFixed(2));
    const g = f.credits[0][2], z = f.credits[4][3]; this.put(e.credits, 'visibility', t > g - .1 && t < z + .1 ? 'visible' : 'hidden');
  }
}

// ---------------------------------------------------------------- the grain: silver, correlated over a cross of five, new in every frame, stronger in some shots
export class Grain {
  constructor(canvas, table) {
    this.c = canvas; this.table = table; this.g = canvas.getContext('2d', { alpha: false }); const N = 512, n = new Float32Array(N * N), tile = document.createElement('canvas'); tile.width = tile.height = N;
    for (let i = 0; i < n.length; i++) n[i] = Math.random() + Math.random() + Math.random() - 1.5;
    const x = tile.getContext('2d'), im = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = (a, b) => n[((b + N) % N) * N + (a + N) % N], v = (at(i, j) * 2 + at(i + 1, j) + at(i - 1, j) + at(i, j + 1) + at(i, j - 1)) * .3536; im.data.set([0, 1, 2].map(k => 127.5 + 255 * .0975 * v * (k === 2 ? 1.12 : 1)).concat(255), (j * N + i) * 4); }
    x.putImageData(im, 0, 0); this.fill = this.g.createPattern(tile, 'repeat'); this.off = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  at(t) {
    if (this.off) return; const f = Math.floor(t * 24); if (f === this.f) return; this.f = f; const c = this.c, W = Math.min(1920, Math.round(c.clientWidth * Math.min(devicePixelRatio || 1, 2))), H = Math.round(W * 804 / 1920); if (c.width !== W) { c.width = W; c.height = H; }
    let a = .03; for (const [s, v] of this.table) if (t >= s) a = v; const o = (a / .045 * (W < 900 ? .75 : 1)).toFixed(2); if (o !== this.o) c.style.opacity = this.o = o;
    const x = Math.random() * 512 | 0, y = Math.random() * 512 | 0; this.g.setTransform(1, 0, 0, 1, -x, -y); this.g.fillStyle = this.fill; this.g.fillRect(x, y, W, H);
  }
}
