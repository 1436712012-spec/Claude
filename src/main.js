// ───────────────────────── main：逐帧渲染入口 ─────────────────────────
let G = null, PLATE = false; // PLATE：只渲无字底片，字幕另出一层，改文案不必重渲画面
const HALTON = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
async function init(W = 1920, H = 804) {
  await Promise.all([['Stencil', '40px', 'EVERLIT'], ['Hud', '600 40px', 'ABC'], ['Song', '900 40px', '万灯长明'], ['SongL', '600 40px', '有人看见吗']].map(([f, s, t]) => document.fonts.load(`${s} ${f}`, t)));
  G = new (typeof War === 'undefined' ? Gfx : War)(document.getElementById('c'), W, H, ASSETS); return G.info;
}
// 字幕画在两张透明画布上：G.tc 写字（盖上去），GLOW 发光（加上去）
let GLOW = null;
function letters(v) {
  if (!GLOW) { const c = document.createElement('canvas'); c.width = G.W; c.height = G.H; GLOW = c.getContext('2d'); }
  for (const c of [G.tc, GLOW]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, G.W, G.H); c.scale(G.W / 1920, G.W / 1920); } GLOW.globalCompositeOperation = 'lighter'; if (v.title) v.title(G.tc, GLOW);
}
// fn(t) 给出画面；n 个子帧，快门 sh（帧的比例）
function shoot(fn, t, n = 4, sh = .5, frame = 0) {
  if (fn.pre) fn.pre(t); G.begin(); let v;
  for (let i = 0; i < n; i++) {
    const k = i + 1 + (frame % 8) * n, dt = ((i + .5) / n - .5) * sh / FPS, a = HALTON(k, 5) * TAU, r = Math.sqrt(HALTON(k, 7));
    v = fn(Math.max(0, t + dt)); G.sub(v, { x: HALTON(k, 2) - .5, y: HALTON(k, 3) - .5, lx: Math.cos(a) * r, ly: Math.sin(a) * r, frame: k % 64, first: i === 0 }, 1 / n);
  }
  let ttl = false; if (v.title && !PLATE) { letters(v); ttl = true; }
  G.end(v.post || {}, ttl);
}
const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };
const shotOf = id => SHOTS.find(s => s.id === id || s.id.startsWith(id));
const fnOf = s => { const g = t => { const x = Math.max(0, t); return s.f(x, x * FPS / s.len, s.start / FPS + x); }; if (s.pre) g.pre = t => s.pre(Math.max(0, t)); return g; };
window.look = (name, t, n) => { const s = shotOf(name), F0 = s ? fnOf(s) : LOOK[name]; shoot(F0, t, 1); G.gl.finish(); G.read(); const a = performance.now(); shoot(F0, t, n, s ? s.sh : .5, 3); G.gl.finish(); G.read(); return { ms: performance.now() - a, url: document.getElementById('c').toDataURL('image/jpeg', .93) }; };
// 正式渲染：第 i 帧（镜头内），返回自上而下的 RGB 原始数据
window.frame = (id, i, n) => { const s = shotOf(id); shoot(fnOf(s), (i + .5) / FPS, n || s.n, s.sh, s.start + i); const a = G.read(), { W, H } = G, o = new Uint8Array(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0, p = (H - 1 - y) * W * 4, q = y * W * 3; x < W; x++, p += 4, q += 3) { o[q] = a[p]; o[q + 1] = a[p + 1]; o[q + 2] = a[p + 2]; } return b64(o); };
window.plate = on => { PLATE = !!on; };
// 只画字幕层，不渲画面：返回 { text, glow } 两张 PNG（空白的给 null）
const inked = c => { const d = c.getImageData(0, 0, G.W, G.H).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; };
window.caption = (id, i) => { const s = shotOf(id), v = fnOf(s)((i + .5) / FPS); letters(v); return { text: inked(G.tc) ? G.ttl.toDataURL('image/png').slice(22) : null, glow: inked(GLOW) ? GLOW.canvas.toDataURL('image/png').slice(22) : null }; };
// 审片用：底片 + 光层 + 字幕，在页面里合好
window.still = (id, i, n) => { const s = shotOf(id), P = PLATE; PLATE = true; shoot(fnOf(s), (i + .5) / FPS, n || s.n, s.sh, s.start + i); PLATE = P; letters(fnOf(s)((i + .5) / FPS)); const c = document.createElement('canvas'); c.width = G.W; c.height = G.H; const g = c.getContext('2d'); g.drawImage(document.getElementById('c'), 0, 0); g.globalCompositeOperation = 'screen'; g.drawImage(GLOW.canvas, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(G.ttl, 0, 0); return c.toDataURL('image/jpeg', .92); };
// 船身四字朝向镜头所需的相位（0–.5），定机位时查一次写死
window.facing = (id, u) => { const s = shotOf(id), v = fnOf(s)(u * s.len / FPS), d = v.draws.find(q => q.i.length === 12 && q.i[8] === 0 && /^ship/.test(q.m)); if (!d) return null; const [x, y, z, , a, b, c, w] = d.i, e = V3.sub(v.cam.p, [x, y, z]), l = qrot([-a, -b, -c, w], e); return ((Math.atan2(l[2], l[0]) / TAU % .5) + .5) % .5; };
window.sheet = () => SHOTS.map(s => [s.id, s.start, s.len, s.n]);
