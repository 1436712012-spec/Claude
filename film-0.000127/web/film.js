// The projector: the picture arrives in pieces of six seconds, the words and the film grain are laid over it here.
// The film exists in two framings, both cut at the same moments, each in a fine and a light tier: h and m are wide, u and v upright. When a phone is turned, the pieces from this
// second on are fetched in the other framing and laid over those already here. Sound and time run on; the frame changes its shape with the first picture that has the new one.
// There are two films, the one of ninety seconds and the full one. They share this projector: open() puts one on, also in the middle of the other.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const pause = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- the picture
export class Stream {
  constructor(video, films) { this.video = video; this.films = films; this.tables = {}; this.asked = {}; this.run = 0; this.from = null; this.ahead = 9; this.span = 42; this.names = video.dataset.tiers.split(' '); this.both = this.names.includes('v'); this.up = false; this.shape = []; this.bells = new Set(); this.kept = new Map(); this.plain = false; for (const e of ['timeupdate', 'seeking', 'playing']) video.addEventListener(e, () => this.ring()); video.addEventListener('seeking', () => this.jump()); video.addEventListener('loadedmetadata', () => { const t = this.from; if (t === null || this.plain) return; this.from = null; if (t > .05) video.currentTime = t; }); this.patience = 3; setInterval(() => this.nudge(), 500); }
  ring() { for (const f of this.bells) f(); this.bells.clear(); }
  where(q, i) { const t = this.tiers && this.tiers[q], id = t && (i < 0 ? t.single : t.at && t.at[i]); return id ? '/_blob/' + id : this.base + (i < 0 ? (q === 'v' ? 'small_v' : 'small') : q + String(i).padStart(2, '0')) + '.mp4'; }   // a file beside the page, or one of its assets
  get time() { return this.from === null ? this.video.currentTime : this.from; }                                                                                          // from: a film has just been put on, and it does not know its length yet
  wait(ms = 400) { return new Promise(r => { const t = setTimeout(r, ms); this.bells.add(() => { clearTimeout(t); r(); }); }); }
  table(name) {                                                // the pieces of a film in every tier, with their moments and sizes; asked for once
    return this.asked[name] = this.asked[name] || Promise.all(this.names.map(n => fetch(this.films[name] + n + '.json').then(r => { if (!r.ok) throw Error(n + ' ' + r.status); return r.json(); }))).then(all => {
      for (const t of all) t.rate = t.segments.reduce((s, x) => s + x[1], 0) * 8 / t.duration; return this.tables[name] = Object.fromEntries(this.names.map((n, i) => [n, all[i]]));
    }).catch(e => { delete this.asked[name]; throw e; });
  }
  async open(name, from = 0) {                                 // this film from this second on. When its table is already here the source changes at once, inside the click: only then may a phone play it with sound
    const run = ++this.run, v = this.video, MS = self.ManagedMediaSource || self.MediaSource, gone = () => run !== this.run; if (this.job) { this.job.stop.abort(); this.job = null; }
    this.base = this.films[name]; this.tiers = this.sb = this.ms = null; this.kept.clear(); this.shape = []; this.plain = this.moving = false; this.from = from; this.pushed = 0; this.span = from < 1 ? 42 : 8; this.ring();
    try {
      const tiers = this.tables[name] || await this.table(name); if (gone()) return; this.tiers = tiers; this.cuts = tiers.m.segments; this.duration = tiers.m.duration;
      if (!MS) throw Error('no media source'); if (this.up && navigator.connection && navigator.connection.saveData) throw Error('data saver');
      this.type = c => `video/mp4; codecs="${c}, mp4a.40.2"`; const first = this.pick(this.index(from)); for (const t of Object.values(tiers)) if (!MS.isTypeSupported(this.type(t.codec))) throw Error('codec');
      const ms = this.ms = new MS(), url = URL.createObjectURL(ms), there = new Promise((ok, no) => { ms.addEventListener('sourceopen', ok, { once: true }); setTimeout(() => no(Error('source did not open')), 8000); }); v.disableRemotePlayback = true; v.src = url;
      await there; URL.revokeObjectURL(url); if (gone()) return;
      this.now = tiers[first].codec; this.sb = ms.addSourceBuffer(this.type(this.now)); ms.duration = this.duration; this.pump(run).catch(e => { if (!gone()) this.fallback(e); });
    } catch (e) { if (!gone()) this.fallback(e); }
  }
  fallback(e) {                                               // one small file for browsers without media sources, or if a piece cannot be had
    if (this.plain) return; this.plain = true; this.kept.clear(); console.info('single file:', String(e && e.message || e)); this.single();
  }
  single() {
    const v = this.video, up = this.up; if (!this.moving) this.held = [this.time, !v.paused]; const [t, going] = this.held; this.moving = true; this.from = null; v.src = this.where(up ? 'v' : 'm', -1);
    v.onloadedmetadata = () => { if (t > .1) v.currentTime = t; if (going) v.play().catch(() => {}); this.moving = false; }; v.onerror = () => { if (up && this.up) this.lose(); }; v.load();
  }
  lose() { console.info('no upright pictures here'); this.both = false; this.face(false); if (this.lost) this.lost(); }   // the upright framing cannot be had: the film goes on, wide
  face(up) {                                                  // which framing is wanted from now on; what is already here in the other one stays until its replacement has arrived
    up = this.both && !!up; if (up === this.up) return; this.up = up; if (this.plain) return this.single(); if (!this.tiers) return;
    if (this.job) this.job.stop.abort(); for (const [i, k] of this.kept) if (k[2] !== up) this.kept.delete(i); this.ring();
  }
  start(i) { return this.cuts[i][0]; }
  end(i) { const s = this.cuts; return i + 1 < s.length ? s[i + 1][0] : this.duration; }
  index(t) { const s = this.cuts; let i = 0; while (i + 1 < s.length && s[i + 1][0] <= t + .01) i++; return i; }
  has(i) { if (this.shape[i] !== this.up) return false; const b = this.sb.buffered, a = this.start(i) + .15, z = this.end(i) - .15; for (let k = 0; k < b.length; k++) if (b.start(k) <= a && b.end(k) >= z) return true; return false; }
  late(i, t) {                                                // turned near the end of a piece: the new framing would only arrive when this piece is over, so begin with the next one
    const v = this.speed; return this.both && this.shape[i] !== undefined && this.shape[i] !== this.up && !this.video.paused && v > 0 && this.tiers[this.pick(i)].segments[i][1] * 8 / v + .7 > this.end(i) - t;
  }
  next() { const t = this.time, n = this.cuts.length; let i = this.index(t); if (this.late(i, t)) i++; for (; i < n && this.start(i) < t + this.ahead; i++) if (!this.here(i)) return i; return -1; }
  here(i) { return this.kept.has(i) || this.has(i); }
  get all() { const b = this.video.buffered; return b.length > 0 && b.end(b.length - 1) > (this.duration || this.video.duration) - .3; }
  get running() { if (this.from !== null) return false; const b = this.video.buffered, t = this.video.currentTime; for (let k = 0; k < b.length; k++) if (b.start(k) <= t + .1 && b.end(k) > t + .5) return true; return false; }
  get speed() { const j = this.job, dt = j ? (performance.now() - j.t0) / 1000 : 0, now = j && j.got > 15e4 && dt > .3 ? j.got * 8 / dt : 0; return this.rate && now ? (this.rate + now) / 2 : this.rate || now; }
  pick(i) {                                                   // the finer picture, if it can be here before it is needed
    const [f, l, w] = this.up ? ['u', 'v', 800] : ['h', 'm', 1400], fine = this.tiers[f], c = navigator.connection, v = this.speed; if (!fine || this.video.clientWidth * (devicePixelRatio || 1) <= w || (c && c.saveData)) return l; if (!v) return f;
    return v > fine.rate * 1.2 && fine.segments[i][1] * 8 / v < (this.video.paused ? 30 : this.running ? (this.start(i) - this.video.currentTime) * .7 : 1.5) ? f : l;
  }
  nudge() {                                                   // the picture is here, nothing is paused, and still it stands: a decoder that lost its way, say after a turn, gets a small push
    const v = this.video, t = v.currentTime, p = this.pushed || 0; if (t !== this.seen || this.plain || !this.sb || v.paused || v.seeking || !this.running) { if (t > p + .3 || t < p - 1) this.patience = 3; this.seen = t; this.still = 0; return; }
    if (++this.still >= this.patience) { this.still = 0; this.patience *= 2; this.pushed = v.currentTime = t + .04; console.info('pushed on at', t.toFixed(2)); }
  }
  jump() { if (!this.tiers || this.plain || this.from !== null) return; const t = this.video.currentTime, i = this.index(t); this.span = t < 1 ? 42 : 8; if (this.job && this.sb && this.job.i !== i && !this.here(i)) this.job.stop.abort(); }
  get ready() {                                               // how much is here of what the film needs before it can run on without a stop, at the speed measured so far
    if (this.plain) return 1; const v = this.speed * .9; if (!this.sb || !v) return 0; const t = this.time, s = (this.up ? this.tiers.v : this.tiers.m).segments, j = this.job; let all = 0, got = 0, need = 1;
    for (let i = this.index(t); i < s.length && this.start(i) < t + Math.min(this.ahead, this.span); i++) { const own = j && j.i === i, size = own ? j.size : s[i][1]; all += size; got += this.here(i) ? size : own ? j.got : 0; need = Math.max(need, all - Math.max(0, this.start(i) - t) * v / 8); }
    return clamp(got / need);
  }
  done() { const b = this.sb; return new Promise((ok, no) => { b.addEventListener('updateend', ok, { once: true }); b.addEventListener('error', () => no(Error('append')), { once: true }); }); }
  async flush() {
    const run = this.run;
    for (const i of [...this.kept.keys()].sort((a, b) => a - b)) {
      if (run !== this.run) return; const [data, codec, up] = this.kept.get(i); if (up !== this.up) { this.kept.delete(i); continue; } if (this.now !== codec && this.sb.changeType) { this.sb.changeType(this.type(codec)); this.now = codec; }
      const t = this.video.currentTime, b = this.sb.buffered; if (b.length && b.start(0) < t - 45) { const d = this.done(); this.sb.remove(0, t - 20); await d; if (run !== this.run) return; }
      for (let k = 0; ; k++) try { const d = this.done(); this.sb.appendBuffer(data); await d; if (run !== this.run) return; break; } catch (e) { if (e.name !== 'QuotaExceededError' || k > 3 || run !== this.run) throw e; const d = this.done(); this.sb.remove(0, Math.max(.1, this.video.currentTime - 4)); await d; this.ahead = Math.max(12, this.ahead * .7); }
      const turned = this.shape[i] !== undefined && this.shape[i] !== up; this.shape[i] = up; this.kept.delete(i); if (turned && this.video.paused && i === this.index(this.video.currentTime)) this.video.currentTime = this.video.currentTime;   // a picture that stands still is drawn again
    }
    if (this.tick) this.tick();
  }
  async pump(run) {                                           // while the picture stands still, pieces are kept back until the rest can arrive in time
    let miss = 0; const show = () => this.kept.size && (this.running || this.ready >= 1) ? this.flush() : null;
    while (!this.plain && run === this.run) {
      await show(); if (run !== this.run) return; const i = this.next();
      if (i < 0) { if (this.has(this.cuts.length - 1) && this.ms.readyState === 'open' && !this.sb.updating) this.ms.endOfStream(); await this.wait(); continue; }
      const q = this.pick(i), light = { h: 'm', u: 'v' }[q], up = this.up, tier = this.tiers[q], stop = new AbortController(), t0 = performance.now(), job = this.job = { i, stop, t0, got: 0, size: tier.segments[i][1] }; let mark = [t0, 0], lately = 0;
      try {
        const r = await fetch(this.where(q, i), { signal: stop.signal }); if (!r.ok) throw Object.assign(Error('piece ' + q + i + ' ' + r.status), { gone: up });
        const reader = r.body.getReader(), parts = [];
        for (;;) {
          const { done, value } = await reader.read(); if (done) break; parts.push(value); job.got += value.length; if (this.tick) this.tick(); await show(); if (run !== this.run) return;
          const now = performance.now(), v = this.speed; if (now - mark[0] > 2500) { lately = (job.got - mark[1]) * 8000 / (now - mark[0]); mark = [now, job.got]; }
          const left = this.running ? this.start(i) - this.video.currentTime : 0, rest = job.size - job.got;
          if (light && v && rest * 8 / v > left + .5 && rest > this.tiers[light].segments[i][1] && this.pick(i) === light) { this.rate = v; stop.abort(); }
          if (!light && !left && !this.video.paused && lately && lately < tier.rate * .85) { stop.abort(); this.job = null; return this.fallback(Error('slow network')); }
        }
        if (run !== this.run) return; const data = new Uint8Array(job.got); let o = 0; for (const p of parts) { data.set(p, o); o += p.length; } const v = data.length * 8 / Math.max(.02, (performance.now() - t0) / 1000); this.rate = this.rate ? this.rate * .6 + .4 * v : v; miss = 0; if (up === this.up) this.kept.set(i, [data, tier.codec, up]);
      } catch (e) { if (run !== this.run) return; this.job = null; if (e.name === 'AbortError') continue; miss++; if (e.gone && miss > 1 && this.up) { miss = 0; this.lose(); continue; } if (miss > 4) throw e; await pause(500 * miss); continue; }
      this.job = null; if (this.tick) this.tick();
    }
  }
}

// ---------------------------------------------------------------- the words
const month = (t, [a, b]) => { const u = clamp(((t - a) / (b - a) - .03) / .89), m = 1 + 10.2 * u * u * u * (u * (6 * u - 15) + 10), i = Math.floor(m + .5); return `${1972 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}    海面温度距平  ERA5`; };
const D0 = Date.UTC(2022, 10, 8, 14), D1 = Date.UTC(2022, 11, 18, 20, 44), day = (t, [a, b]) => new Date(D0 + (D1 - D0) * clamp((t - a) / (b - a))).toISOString().slice(0, 16).replace('T', '  ');
export const fold = (s, most = 14) => {                         // upright: one line, or two as even as the punctuation allows, the shorter one on top
  let best = null; if (s.length > most) for (let i = 1; i < s.length; i++) if ('，。、'.includes(s[i - 1])) { const w = Math.max(i - 1, s.length - i); if (!best || w < best[0]) best = [w, i]; } return best ? s.slice(0, best[1] - 1) + '\n' + s.slice(best[1]) : s;
};
export class Words {
  constructor(film, el) {                                     // el: sub, cap: [two lines], digits, last, credits
    this.film = film; this.el = el; this.lang = 'zh'; this.up = false; this.cache = new Map();
    el.digits.replaceChildren(...film.digits.map(([c]) => Object.assign(document.createElement('span'), { textContent: c })));
    el.last.replaceChildren(...[...film.last[0]].map(c => Object.assign(document.createElement('span'), { textContent: c, className: '，。'.includes(c) ? 'mark' : '' })));
    el.credits.replaceChildren(...film.credits.flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })])); this.at(0);
  }
  face(up) { this.up = up; this.film.credits.forEach(([, name], i) => { this.el.credits.children[i * 2 + 1].textContent = up ? this.film.up.credits[i] : name; }); }
  put(el, key, v) { const k = (this.cache.get(el) || this.cache.set(el, {}).get(el)); if (k[key] === v) return; k[key] = v; if (key === 'text') el.textContent = v; else el.style[key] = v; }
  at(t) {
    const f = this.film, e = this.el; let line = ''; if (this.lang !== 'off') { const c = f.cards.find(c => t >= c[2] && t < c[3]); if (c) line = this.lang === 'en' ? c[1] : !this.up ? c[0] : c[4] ? '' : fold(c[0], f.most); /* c[4]: the upright picture has these words in it */ else if (this.lang === 'en' && t >= f.last[2] + .6 && t < f.last[3]) line = f.last[1]; }
    this.put(e.sub, 'text', line);
    for (const row of [0, 1]) {
      const c = f.captions.find(c => c[3] === row && t >= c[1] && t < c[2]), on = c && (this.up && c[4] || c[1]); let s = '', rest = '', a = 0;
      if (c && t >= on) {
        s = c[0]; const n = Math.max(0, Math.floor((t - on) * 26)), runs = s.startsWith('1972') ? month(t, f.running.month) : f.running.wind && s.includes('→') ? day(t, f.running.wind) : ''; if (runs) s = runs;
        if (this.up) s = s.replace(runs ? / {2,}/g : / {3,}/g, '\n'); const all = [...s]; s = all.slice(0, n * 1.25 + 1).join(''); if (this.up) rest = all.slice(n * 1.25 + 1).join(''); a = .82 * ease((c[2] - t) / .5);
      }
      this.put(e.cap[row].firstElementChild, 'text', s); this.put(e.cap[row].lastElementChild, 'text', rest); this.put(e.cap[row], 'opacity', a.toFixed(2));
    }
    const [d0, d1] = f.dark || [0, 0], lit = d1 && t >= d0 ? (t < d1 ? 0 : ease((t - d1) / .3)) : 1;                    /* a stretch where nothing is written on the picture */
    f.digits.forEach(([, on], i) => { this.put(e.digits.children[i], 'display', this.up && t < on ? 'none' : ''); this.put(e.digits.children[i], 'opacity', (t < on || t > f.digitsEnd ? 0 : (.46 + .49 * Math.exp((on - t) / .9)) * ease((f.digitsEnd - t) / (f.fade || 1.6)) * (on < d1 ? lit : 1)).toFixed(2)); });
    const [, , a, b] = f.last, [step, stop] = f.pace || [.20, .35]; [...e.last.children].forEach((s, i) => { const you = s.textContent === '你', on = a + i * step + (i > 4 ? stop : 0); this.put(s, 'opacity', (t < on || t > b + .6 ? 0 : ease((t - on) / .55) * ease((b + (you ? .55 : -.25) - t) / (you ? .9 : .8))).toFixed(2)); });
    f.credits.forEach(([, , on, z], i) => [0, 1].forEach(k => this.put(e.credits.children[i * 2 + k], 'opacity', (t < on || t > z ? 0 : ease((t - on) / .35) * ease((z - t) / 1.1) * (k ? .95 : .62)).toFixed(2))));
    const [text, on, off] = f.colophon; this.put(e.colophon, 'text', this.up ? f.up.colophon : text); this.put(e.colophon, 'opacity', (t < on || t > off ? 0 : .6 * ease((t - on) / .8) * ease((off - t) / 1.1)).toFixed(2));
    const g = f.credits.length ? f.credits[0][2] : 1e9, z = f.credits.length ? f.credits.at(-1)[3] : 0; this.put(e.credits, 'visibility', t > g - .1 && t < z + .1 ? 'visible' : 'hidden');
  }
}

// ---------------------------------------------------------------- the grain: silver, correlated over a cross of five, new in every frame, stronger in some shots
// Black and white specks whose opacity is the strength of the noise. Under soft light this equals grey noise; where a browser cannot blend over a video, it is still only grain, not a grey veil.
export class Grain {
  constructor(canvas, table) {
    this.c = canvas; this.table = table; this.g = canvas.getContext('2d'); const N = 512, n = new Float32Array(N * N), tile = document.createElement('canvas'); tile.width = tile.height = N;
    for (let i = 0; i < n.length; i++) n[i] = Math.random() + Math.random() + Math.random() - 1.5;
    const x = tile.getContext('2d'), im = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = (a, b) => n[((b + N) % N) * N + (a + N) % N], v = (at(i, j) * 2 + at(i + 1, j) + at(i - 1, j) + at(i, j + 1) + at(i, j - 1)) * .3536; im.data.set(v > 0 ? [241, 241, 255, 55.7 * v] : [14, 14, 0, -55.7 * v], (j * N + i) * 4); }
    x.putImageData(im, 0, 0); this.fill = this.g.createPattern(tile, 'repeat'); this.off = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  at(t) {
    if (this.off) return; const f = Math.floor(t * 24); if (f === this.f) return; this.f = f; const c = this.c, w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2, 1920 / Math.max(w, h, 1)), W = Math.round(w * k), H = Math.round(h * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    let a = .03; for (const [s, v] of this.table) if (t >= s) a = v; const o = (a / .045 * (W < 900 ? .75 : 1)).toFixed(2); if (o !== this.o) c.style.opacity = this.o = o;
    const x = Math.random() * 512 | 0, y = Math.random() * 512 | 0; this.g.globalCompositeOperation = 'copy'; this.g.setTransform(1, 0, 0, 1, -x, -y); this.g.fillStyle = this.fill; this.g.fillRect(x, y, W, H);
  }
}
