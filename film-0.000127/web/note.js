// The note after the last one. The film stops on ti, the note that most wants to go on; what follows is played by whoever is watching.
// The digit and the hesitation are written behind 0.000127, and Lorenz's equations are run twice, without and with them, here in the page.
import { clamp, ease } from './film.js';

export const NAMES = ['休止', 'do', 're', 'mi', 'fa', 'sol', 'la', 'ti'];
const SPLIT = [5.2, 3.0, 3.4, 3.4, 3.0, 4.0, 5.0, 4.5];        // seconds: where each answer of the orchestra turns, the two histories part
const LAST = {
  zh: ['不出声，也是一个决定。', '它回家了。走过的路，都还算数。', '还差一步。好在，你正走着。', '同一个和弦，因为你，亮了一点。', '不必急着落地。悬着，也很好听。', '你把开头又弹了一遍。这一次，你听得懂了。', '开头那句话，断在这个音上。你替它说完了。', '你让它继续悬着。未来，本来就没有写完。'],
  en: ['Silence is a decision, too.', 'It is home. Every step it took still counts.', 'One step short. Luckily, you are walking.', 'The same chord, a little brighter, because of you.', 'No need to land yet. It sounds good up there.', 'You played the beginning again. This time you understand it.', 'The first phrase broke off on this note. You finished it.', 'You left it open. The future was never finished anyway.'] };
const TALK = {
  zh: { hint: '按下任意一个。也可以按 0。', first: (n, s) => n ? `你想了 ${s} 秒，弹了 ${NAMES[n]}。` : `你想了 ${s} 秒，没有出声。`, more: (n, s) => n ? `隔了 ${s} 秒，又一个 ${NAMES[n]}。` : `隔了 ${s} 秒，一个休止。`, same: k => `前 ${k} 圈，有没有你，都一样。`, part: k => `第 ${k} 圈，世界走了另一条路。`, again: '再按一个，就是下一位。没有撤销。', gold: '没有你', teal: '有你' },
  en: { hint: 'Press any of them. 0 is allowed.', first: (n, s) => n ? `You took ${s} seconds, and played ${NAMES[n]}.` : `You took ${s} seconds, and made no sound.`, more: (n, s) => n ? `${s} seconds later, another ${NAMES[n]}.` : `${s} seconds later, a rest.`, same: k => `For ${k} turns, with or without you, it is the same.`, part: k => `On turn ${k}, the world takes another way.`, again: 'Press another, and it is the next digit. There is no undo.', gold: 'without you', teal: 'with you' } };

// ---------------------------------------------------------------- two histories (Lorenz 1963; the same start and the same step as in the film)
const H = .004, Y0 = .95204194839337308, Z0 = 9.5194996851893254, B = 8 / 3;
export function histories(x0, d0, before = 11, after = 60) {
  // The difference is followed as a quantity of its own, so it may be far smaller than the last digit of the numbers it is added to.
  let x = x0, y = Y0, z = Z0, u = d0, v = 0, w = 0, turns = 0, z1 = 0, z2 = 0, split = -1, step = 0; const P = [];
  const f = (x, y, z) => [10 * (y - x), x * (28 - z) - y, x * y - B * z], g = (x, y, z, u, v, w) => [10 * (v - u), u * (28 - z) - x * w - u * w - v, x * v + y * u + u * v - B * w];
  for (; step < 4e5; step++) {
    P.push(x, y, z, x + u, y + v, z + w); if (split < 0) { if (z1 > z2 && z1 > z) turns++; z2 = z1; z1 = z; if (Math.hypot(u, w) > 3) split = step; } else if (step > split + after / H) break;
    const h = H / 2, a = f(x, y, z), A = g(x, y, z, u, v, w), x2 = x + h * a[0], y2 = y + h * a[1], z3 = z + h * a[2], b = f(x2, y2, z3), C = g(x2, y2, z3, u + h * A[0], v + h * A[1], w + h * A[2]);
    const x4 = x + h * b[0], y4 = y + h * b[1], z4 = z + h * b[2], c = f(x4, y4, z4), D = g(x4, y4, z4, u + h * C[0], v + h * C[1], w + h * C[2]), x5 = x + H * c[0], y5 = y + H * c[1], z5 = z + H * c[2], d = f(x5, y5, z5), E = g(x5, y5, z5, u + H * D[0], v + H * D[1], w + H * D[2]), k = H / 6;
    x += k * (a[0] + 2 * b[0] + 2 * c[0] + d[0]); y += k * (a[1] + 2 * b[1] + 2 * c[1] + d[1]); z += k * (a[2] + 2 * b[2] + 2 * c[2] + d[2]); u += k * (A[0] + 2 * C[0] + 2 * D[0] + E[0]); v += k * (A[1] + 2 * C[1] + 2 * D[1] + E[1]); w += k * (A[2] + 2 * C[2] + 2 * D[2] + E[2]);
  }
  const from = Math.max(0, split - Math.round(before / H)); return { path: new Float32Array(P.slice(from * 6)), split: split - from, turns, H };
}

// ---------------------------------------------------------------- drawing them: a butterfly of two threads
const GOLD = [255, 176, 82], TEAL = [82, 236, 214], BOTH = [236, 232, 224], css = (c, a) => `rgba(${c},${a})`;
export function draw(g, S, now, box, look) {                  // box: centre x, y and scale; look: yaw, fold, width of a line
  const { path, split } = S, n = Math.min(path.length / 6 - 1, Math.floor(now / H)); if (n < 2) return null; const { yaw = 0, fold = 0, lw = 1, step = 2, keep = 1 } = look, cy = Math.cos(yaw), sy = Math.sin(yaw), cf = Math.cos(fold), sf = Math.sin(fold);
  const at = (i, k) => { const o = i * 6 + k * 3, X = path[o] * 1.72, a = Math.abs(X), s = X < 0 ? -1 : 1, x = s * a * cf, y = path[o + 2] - 25 + .1 * a * sf, z = -path[o + 1] * .55 * cf + a * sf, p = 90 / (90 - (z * cy - x * sy)); return [box.x + (x * cy + z * sy) * p * box.s, box.y - y * p * box.s]; };
  const run = (a, b, k, c, alpha, w) => { if (b <= a || alpha < .004) return; g.strokeStyle = css(c, Math.min(1, alpha)); g.lineWidth = w; g.beginPath(); let q = at(a, k); g.moveTo(q[0], q[1]); for (let i = a + step; i < b; i += step) { q = at(i, k); g.lineTo(q[0], q[1]); } q = at(b, k); g.lineTo(q[0], q[1]); g.stroke(); };
  g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; const M = Math.min(n, split), R = Math.round(4 / H), far = Math.max(0, n - R), bins = 14;
  run(0, Math.min(M, far), 0, BOTH, .20 * keep, lw); for (const k of [0, 1]) run(split, far, k, k ? TEAL : GOLD, .34 * keep, lw);
  if (look.head !== 0) for (let b = 0; b < bins; b++) { const i0 = Math.max(0, Math.round(far + (n - far) * b / bins)), i1 = Math.round(far + (n - far) * (b + 1) / bins), age = (n - (i0 + i1) / 2) * H, br = (.22 + 1.1 * Math.exp(-age * 1.5) * (look.head ?? 1)) * keep; for (const [k, c, a, z] of i1 <= split ? [[0, BOTH, i0, i1]] : i0 >= split ? [[0, GOLD, i0, i1], [1, TEAL, i0, i1]] : [[0, BOTH, i0, split], [0, GOLD, split, i1], [1, TEAL, split, i1]]) { run(a, z, k, c, br, lw * 1.25); run(a, z, k, c, br * .16, lw * 6); } }
  else { run(far, Math.min(M, n), 0, BOTH, .20 * keep, lw); for (const k of [0, 1]) run(Math.max(split, far), n, k, k ? TEAL : GOLD, .34 * keep, lw); }
  g.globalCompositeOperation = 'source-over'; return { n, heads: [at(n, 0), at(n, 1)], parted: n > split };
}

// ---------------------------------------------------------------- the evening after the film
export class Note {
  constructor(el, sky, lang) { this.el = el; this.sky = sky; this.lang = lang; this.digits = ''; this.count = 0; this.state = 'closed'; this.g = el.wing.getContext('2d'); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; el.keys.forEach((b, n) => b.addEventListener('click', () => this.press(n))); }
  say(text, cls = '') { const p = this.el.line; if (this.said === text) return; this.said = text; p.classList.remove('on'); clearTimeout(this.sayT); this.sayT = setTimeout(() => { p.textContent = text; p.className = cls; if (text) { void p.offsetWidth; p.classList.add('on'); } }, p.textContent ? 260 : 0); }
  get talk() { return TALK[this.lang() === 'en' ? 'en' : 'zh']; }
  wake() { if (navigator.audioSession) navigator.audioSession.type = 'playback'; /* a phone switched to silent still plays the film; so should the keys */ this.ac = this.ac || new (self.AudioContext || self.webkitAudioContext)({ latencyHint: 'interactive' }); if (this.ac.state !== 'running') this.ac.resume().catch(() => {}); if (!this.out) { this.out = this.ac.createGain(); this.out.connect(this.ac.destination); } }
  load() { return this.loading = this.loading || (this.wake(), Promise.all([...[0, 1, 2, 3, 4, 5, 6, 7].map(n => 'a' + n), 'wait'].map(k => fetch(`snd/${k}.mp3`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => this.ac.decodeAudioData(b, ok, no))).then(b => [k, b]))).then(l => { this.snd = Object.fromEntries(l); }).catch(e => { console.info('sound:', String(e)); this.snd = {}; })); }
  sound(k, level = 1, fade = 0) { const b = this.snd && this.snd[k]; if (!b) return null; const s = this.ac.createBufferSource(), g = this.ac.createGain(), t = this.ac.currentTime; s.buffer = b; g.gain.setValueAtTime(fade ? 0 : level, t); if (fade) g.gain.linearRampToValueAtTime(level, t + fade); s.connect(g).connect(this.out); s.start(); return { s, g, end: d => { const t = this.ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.stop(t + d + .05); } }; }
  hum() { if (this.state !== 'open') return; this.air = this.sound('wait', .9); this.airT = setTimeout(() => this.hum(), 22800); }
  hush(d = .5) { clearTimeout(this.airT); if (this.air) this.air.end(d); this.air = null; }
  async open() {
    if (this.state !== 'closed') return; this.state = 'opening'; this.el.root.hidden = false; this.el.num.textContent = '0.000127'; this.el.mine.textContent = ''; this.digits = ''; this.count = 0; this.S = null; this.said = null; this.el.line.textContent = ''; this.el.root.classList.remove('done'); this.el.root.classList.add('in'); this.sky.show(1, .4); await this.load(); if (this.state !== 'opening') return;
    this.state = 'open'; this.hum(); this.t0 = performance.now(); this.el.root.classList.add('ready'); this.say(this.talk.hint, 'hint'); this.loop();
  }
  close() { this.state = 'closed'; this.hush(.4); if (this.voice) this.voice.end(.5); this.voice = null; this.timers(); this.el.root.classList.remove('in', 'ready', 'done'); this.el.root.hidden = true; }
  timers() { for (const t of this.T || []) clearTimeout(t); this.T = []; }
  later(s, f) { this.T.push(setTimeout(f, s * 1000)); }
  press(n) {
    if (this.state !== 'open' && this.state !== 'played') return; this.wake(); const now = performance.now(), ms = Math.max(1, Math.round(now - this.t0)); this.t0 = now; this.timers(); if (this.state === 'open') this.hush(.35); if (this.voice) this.voice.end(.45); this.voice = this.sound('a' + n); this.state = 'played';
    const place = 7 + this.digits.length, delta = Number(`${n}.${ms}`) * 10 ** -place, group = String(n) + ms, S = this.S = histories(Number('0.506127' + this.digits), delta); this.digits += group; this.count++; S.T = SPLIT[n]; S.at = now; S.n = n; S.ms = ms; S.lead = S.split * H; this.closing = LAST[this.lang() === 'en' ? 'en' : 'zh'][n];
    const k = this.el.keys[n]; k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit'); this.type(group); this.spark(k, ms); this.el.root.classList.add('done'); this.el.root.classList.remove('rest');
    const sec = (ms / 1000).toFixed(ms < 1e5 ? 3 : 0), t = this.talk; this.later(.5, () => this.say(this.count > 1 ? t.more(n, sec) : t.first(n, sec))); this.later(Math.max(1.7, S.T - 1.5), () => this.say(t.same(S.turns))); this.later(S.T + .05, () => this.say(t.part(S.turns + 1))); this.later(S.T + 3.7, () => this.say(''));
    this.later(Math.max(8.6, S.T + 4.2), () => this.say(this.closing, 'last')); this.later(11.4, () => this.el.root.classList.add('rest')); this.later(16, () => { this.el.again.textContent = t.again; }); if (this.onpress) this.onpress('0.000127' + this.digits); this.loop();
  }
  type(group) { const box = this.el.mine, n = document.createElement('b'); n.textContent = group[0]; box.append(n); [...group.slice(1)].forEach((c, i) => this.later(.28 + i * .07, () => { box.append(c); this.fit(); })); this.fit(); }
  fit() { const p = this.el.num.parentElement; p.scrollLeft = p.scrollWidth; p.classList.toggle('long', p.scrollWidth > p.clientWidth + 2); }
  spark(key, ms) { const r = key.getBoundingClientRect(), o = this.el.wing.getBoundingClientRect(), a = (ms * .61803) % 1, b = (ms * .7548777) % 1, w = o.width, h = o.height; this.sp = { x0: r.left + r.width / 2 - o.left, y0: r.top + r.height / 2 - o.top, x1: w * (.08 + .84 * a), y1: h * (.06 + .30 * b), at: performance.now(), lit: false }; }
  loop() { if (!this.on) { this.on = true; requestAnimationFrame(() => this.frame()); } }
  view(w, h) { const top = this.el.line.getBoundingClientRect().top - this.el.wing.getBoundingClientRect().top, H0 = Math.max(120, top - 8), s = Math.min(H0 / 59, w * .95 / 72); return { x: w / 2, y: H0 * .55, s }; }
  frame() {
    this.on = false; if (this.state === 'closed') { this.g.clearRect(0, 0, 1e5, 1e5); return; }
    const c = this.el.wing, r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight, g = this.g; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); const now = performance.now(), S = this.S;
    if (S) {
      const t = (now - S.at) / 1000, all = S.path.length / 6 * H, d = t - S.T, v0 = 1.35 * S.lead / S.T, s = this.still ? all : d < 0 ? S.lead * Math.pow(t / S.T, 1.35) : S.lead + v0 * d + 1.1 * d * d, over = Math.max(0, (s - all) / 8), yaw = this.still ? .06 : .62 * (1 - ease(t / 9)) + .05 + .05 * Math.sin(now / 2600), b = over > .4 ? ((now - S.at) / 1000) % 9 : 0, fold = b && b < 1.5 && !this.still ? .62 * Math.sin(clamp(b / .72) * Math.PI) * (b < .72 ? 1 : 0) + .30 * Math.sin(clamp((b - .72) / .78) * Math.PI) : 0;
      const box = this.view(w, h), q = draw(g, S, Math.min(s, all - H), box, { yaw, fold, lw: Math.max(.8, box.s * .10), step: w < 700 ? 3 : 2, head: over > 0 ? Math.max(0, 1 - over) || 0 : 1 });
      if (q && q.parted && d < 5) { const a = ease(d / .5) * ease((4.6 - d) / 1.2); g.font = '15px "Film Serif", serif'; g.textBaseline = 'middle'; q.heads.forEach(([x, y], k) => { const text = k ? this.talk.teal : this.talk.gold, tw = g.measureText(text).width, tx = clamp(x + 14, 8, w - tw - 8); g.fillStyle = css([0, 0, 0], .55 * a); g.fillRect(tx - 5, y - 12, tw + 10, 24); g.fillStyle = css(k ? TEAL : GOLD, a); g.fillText(text, tx, y); }); }
    }
    const p = this.sp; if (p) { const u = (now - p.at) / 1500, q = clamp(u), e = 1 - (1 - q) ** 3, at = e => [p.x0 + (p.x1 - p.x0) * e + Math.sin(e * 5) * 22 * (1 - e), p.y0 + (p.y1 - p.y0) * e ** 1.4]; if (u < 1.05) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 18; i++) { const [x, y] = at(Math.max(0, e - i * .012)); g.fillStyle = css(TEAL, .7 * (1 - i / 18) ** 2); g.beginPath(); g.arc(x, y, 2.4 * (1 - i / 26), 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; } if (u >= .98 && !p.lit) { p.lit = true; this.sky.add(this.sky.toSky(p.x1, p.y1), 1.1); } if (u > 1.1) this.sp = null; }
    if (S || this.sp) this.loop();
  }
  async picture() {                                           // the viewer's own butterfly, as something to keep
    const S = this.S, W = 1200, Hh = 1500, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'); g.fillStyle = '#040507'; g.fillRect(0, 0, W, Hh); this.sky.snapshot(g, W, Hh); await Promise.all(['400 40px "Film Serif"', '400 40px "Film Type"'].map(f => document.fonts.load(f, '0你').catch(() => {})));
    const v = g.createRadialGradient(W / 2, 640, 200, W / 2, 640, 900); v.addColorStop(0, 'rgba(0,0,0,.42)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, W, Hh); draw(g, S, S.path.length / 6 * H, { x: W / 2, y: 640, s: 15.6 }, { yaw: .05, lw: 1.7, step: 1, head: 0, keep: 1.15 });
    g.textAlign = 'center'; const full = '0.000127' + this.digits, mine = this.digits; let px = 58; g.font = `${px}px "Film Type", monospace`; while (g.measureText(full).width > W - 160 && px > 18) { px -= 2; g.font = `${px}px "Film Type", monospace`; } const tw = g.measureText(full).width; g.textAlign = 'left'; g.fillStyle = '#f1ebdf'; g.fillText('0.000127', W / 2 - tw / 2, 1170); g.fillStyle = css(TEAL, 1); g.fillText(mine, W / 2 - tw / 2 + g.measureText('0.000127').width, 1170);
    g.textAlign = 'center'; g.fillStyle = '#f1ebdf'; g.font = '38px "Film Serif", serif'; g.fillText(this.closing, W / 2, 1262, W - 120); const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; g.fillStyle = 'rgba(241,235,223,.62)'; g.font = '24px "Film Serif", serif'; g.fillText(`${this.talk.same(S.turns)}${this.lang() === 'en' ? ' ' : ''}${this.talk.part(S.turns + 1)}`, W / 2, 1330, W - 120); g.fillText(day, W / 2, 1380);
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }
}
