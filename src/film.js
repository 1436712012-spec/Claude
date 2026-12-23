// ───────────────────────── film：镜头语言与场面调度 ─────────────────────────
// 每个镜头都是时间的纯函数：给定 t 就能得到完整画面，子帧累积才能产生真实运动模糊
const FPS = 24, BAR = 80; // 72BPM 四四拍：一小节 80 帧；144BPM 一拍正好 10 帧
const I4 = [0, 0, 0, 1], UP = [0, 1, 0];
const inst = (p, q = I4, s = 1, st = [0, 1, 0, 0]) => [p[0], p[1], p[2], s, ...q, ...st];
const n1 = (x, s = 0) => { const i = Math.floor(x), f = x - i, h = k => { const v = Math.sin((k + s * 57.3) * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; }, u = f * f * (3 - 2 * f); return lerp(h(i), h(i + 1), u); };
const shake = (t, a, f = 11) => [n1(t * f, 1) * a, n1(t * f, 2) * a, n1(t * f, 3) * a];
const env = (t, a, b, fi, fo) => smooth(a, a + fi, t) * (1 - smooth(b - fo, b, t));
const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]; // yaw=0 朝 -z

// ── 世界 ── 蚀悬在 -z 方向的云海尽头；“暖光 = 人，冷光 = 黑暗”
const ECL = [0, 2300, -11500, 3300];
const NIGHT = () => { const d = V3.norm([ECL[0], ECL[1] * .9, ECL[2]]); return { sun: d, sunCol: [.62, .95, 1.30], dawn: 0, cor: 1, ecl: ECL, stars: 1 }; };
const AMBER = [1, .56, .19];
// 五种灯色：0 本舰琥珀，1 盟军蓝，2 苏联红，3 厄普西隆紫，4 焚风青（与着色器里的 facL 对应）。k 是舰的编号，1–8 循环四家
const FACL = [[1, .60, .23], [.17, .47, 1.10], [1.12, .155, .06], [.60, .19, 1.14], [.08, .86, .60]], facC = k => FACL[k < 1 ? 0 : (k - 1) % 4 + 1], pale = (c, a) => V3.lerp(c, [1, 1, 1], a);
// 海面分成四片：从黑日望过来，苏联｜厄普西隆｜盟军｜焚风，交界处互相掺一点
const zoneOf = (u, r = .5) => { const w = u + (r - .5) * .16; return w < -.5 ? 2 : w < 0 ? 3 : w < .5 ? 1 : 4; };

// 主灯：两束相背的光 + 空气里的光晕 + 云面上的光斑
function lamp(v, p, yaw, k = 1, o = {}) {
  const { pitch = -.035, len = 2600, w = 2.3, s = .020, both = .55, axis, halo = 1 } = o; v.beams = v.beams || []; const d = axis || dirOf(yaw, pitch), c = V3.mul([1, .52, .16], 5.5 * k);
  if (k > .002) { v.beams.push({ p, d, w, s, c, len }); if (both > 0 && !axis) v.beams.push({ p, d: dirOf(yaw + Math.PI, pitch), w, s, c: V3.mul(c, both), len }); }
  v.lamp = { p, c: V3.mul([1, .58, .21], 2.4 * k), r: 95 };
  const S = G.streaks, L = G.splats; if (halo) { S.add(p, p, 15, 15, V3.mul([1, .58, .20], .55 * k * halo), 0); S.add(p, p, 70, 70, V3.mul([1, .52, .17], .060 * k * halo), 0); }
  L.glow(p[0], p[2], 190, V3.mul([1, .54, .17], .30 * k)); L.beam(p[0], p[2], d[0], d[2], 2400, 14, 62, V3.mul([1, .58, .20], .85 * k * (axis ? 0 : 1))); if (both > 0 && !axis) L.beam(p[0], p[2], -d[0], -d[2], 2400, 14, 62, V3.mul([1, .58, .20], .85 * k * both));
}
// 灯塔舰实例；返回灯的位置与变换函数
function ship(p, q, s, kind, o = {}) { const P = l => V3.add(p, V3.mul(qrot(q, l), s)); return { P, lens: P([0, LAMP_Y, 0]), i: inst(p, q, s, [kind, o.on === undefined ? 1 : o.on, o.seed || 0, o.hurt || 0]) }; }
// 尾焰：暖色，人间的火
function engines(S, sh, s, thr, len = 1, lite = 0) {
  if (thr <= 0) return; const P = sh.P, n = [[0, 0, 1, -39.2]]; if (!lite) for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * TAU; n.push([Math.cos(a) * 3.9, Math.sin(a) * 3.9, .38, -32.8]); }
  for (const [x, z, r, y] of n) { const R = 3.3 * r * s, L = 60 * r * len; S.add(P([x, y, z]), P([x, y - L, z]), R, R * .34, [2.4 * thr, .80 * thr, .18 * thr], 1, 0, x); S.add(P([x, y, z]), P([x, y - L * .5, z]), R * .56, R * .12, [6.5 * thr, 3.4 * thr, 1.2 * thr], 1, 0, z); if (r === 1) S.add(P([x, y, z]), P([x, y - .4, z]), R * 3.4, R * 3.4, [.30 * thr, .105 * thr, .026 * thr], 0); }
}
// 爆炸列表 → 当前活跃的火球 + 火花
function explode(S, list, t, out = []) {
  for (const e of list) {
    const a = (t - e.t) / (e.l || 1.6); if (a <= 0 || a >= 1) continue; const p = e.v ? V3.mad(e.p, e.v, t - e.t) : e.p; if (e.r > 1) out.push({ p, r: e.r, a, s: e.s, k: e.k || 0 });
    const n = e.n === undefined ? 34 : e.n, R = rng(e.s * 977 + 13), age = t - e.t, dr = (1 - Math.exp(-2.4 * age)) / 2.4, col = e.k === 1 ? [1.6, 2.6, 3.8] : [6.5, 2.7, .75], h = Math.pow(1 - a, 1.6);
    for (let i = 0; i < n; i++) { const z = R() * 2 - 1, w = R() * TAU, rr = Math.sqrt(1 - z * z), sp = e.r * (1.6 + R() * 5.2), d = [rr * Math.cos(w), z, rr * Math.sin(w)], q = V3.add(V3.mad(p, d, sp * dr), [0, -7 * age * age, 0]), tl = sp * Math.exp(-2.4 * age) * .055 + e.r * .02; S.add(q, V3.mad(q, d, -tl), e.r * .018, e.r * .006, V3.mul(col, h * (.6 + R())), 0); }
    if (a < .35) { const g = 1 - a / .35; S.add(p, p, e.r * 3.4, e.r * 3.4, V3.mul(col, g * g * .42), 0); G.splats.glow(p[0], p[2], e.r * 5, V3.mul(col, g * g * .5)); }
  }
  return out;
}
const flashOf = (list, t) => { let best = null, bi = 0; for (const e of list) { const a = t - e.t; if (a < 0 || a > 1.2) continue; const i = Math.exp(-a * 4.2) * e.r; if (i > bi) { bi = i; best = e; } } return best ? { p: best.p, i: bi * .11, c: best.k === 1 ? [.6, 1.3, 2.0] : [2.6, 1.25, .45] } : {}; };
const reset = () => { G.splats.reset(); return G.streaks.reset(); };


// ───────────────── 字幕与名牌 ─────────────────
const PAPER = '#f4efe4';
function sub(g, txt, a, o = {}) { // 旁白
  if (a <= 0) return; const { x = 960, y = 668, size = 46, ls = 14, bold = 0, c = PAPER, blur = 20, al = 'center', sh = 'rgba(0,0,0,.9)' } = o; g.save(); g.globalAlpha = clamp(a); g.textAlign = al; g.textBaseline = 'middle'; g.font = `${bold ? 900 : 600} ${size}px ${bold ? 'Song' : 'SongL'}`; g.letterSpacing = ls + 'px'; g.shadowColor = sh; g.shadowBlur = blur; g.fillStyle = c; const X = x + (al === 'center' ? ls / 2 : 0); g.fillText(txt, X, y); g.shadowBlur = 4; g.fillText(txt, X, y); g.restore();
}
// 世界坐标 → 字幕坐标
const project = (v, p) => { const c = v.cam, M = M4.look(c.p, c.t, c.up || UP), q = M4.point(M4.mul(M4.persp(c.fov * Math.PI / 180, 1920 / 804, 1, 60000), M), p); return [(q[0] * .5 + .5) * 1920, (.5 - q[1] * .5) * 804, q[3]]; };
// 主角 / 敌人的大名牌：细线先划开，中文字距收拢，参数逐行亮起
function card(g, t, d, o) {
  const { x, y, cn, en, spec = [], c = PAPER, acc = '#ffb14a', size = 116, align = 1 } = o;
  const a = smooth(0, .30, t) * (1 - smooth(d - .22, d, t)); if (a <= 0) return; const k = easeOut(clamp(t / .7)); g.save(); g.globalAlpha = a; g.textBaseline = 'alphabetic'; g.textAlign = align > 0 ? 'left' : 'right'; g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 22;
  g.fillStyle = c; g.font = `900 ${size}px Song`; g.letterSpacing = lerp(46, 10, k) + 'px'; g.fillText(cn, x, y);
  const L = (o.line || 560) * easeOut(clamp(t / .5)); g.shadowBlur = 0; g.fillStyle = acc; g.fillRect(align > 0 ? x + 4 : x - L, y + 26, L, 3); g.shadowBlur = 14; g.font = '34px Stencil'; g.letterSpacing = lerp(26, 13, k) + 'px'; g.fillText(en, x + 4 * align, y + 72);
  g.letterSpacing = '4px'; spec.forEach((e, i) => { const b = smooth(.35 + i * .14, .6 + i * .14, t); g.globalAlpha = a * b * .92; g.fillStyle = c; g.font = `600 ${o.ss || 25}px SongL`; g.fillText(e, x + 4 * align + (1 - b) * 18 * align, y + 97 + (o.ss || 25) + i * (o.ss || 25) * 1.54); }); g.restore();
}
// 刻在黑日里的名字：字越大，周围越黑
function seal(g, t, d, { x, y, cn, en, spec = [], size = 210, acc = '#9fd2ff', ss = 25 }) {
  const a = smooth(0, .10, t) * (1 - smooth(d - .25, d, t)); if (a <= 0) return; const k = easeOut(clamp(t / .9)); g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = PAPER; g.shadowColor = 'rgba(120,190,255,.55)'; g.shadowBlur = 40; g.font = `900 ${size * lerp(1.16, 1, k)}px Song`; g.fillText(cn, x, y); g.shadowBlur = 0; g.fillStyle = acc; g.font = '34px Stencil'; const ls = lerp(34, 16, k); g.letterSpacing = ls + 'px'; g.fillText(en, x + ls / 2, y + 74); g.fillRect(x - 170 * k, y + 30, 340 * k, 2);
  g.font = `600 ${ss}px SongL`; g.letterSpacing = '6px'; g.fillStyle = PAPER; spec.forEach((e, i) => { g.globalAlpha = a * smooth(.45 + i * .34, .75 + i * .34, t) * .94; g.fillText(e, x + 3, y + 98 + ss + i * ss * 1.55); }); g.restore();
}
// 特写镜头的小注：引线 + 两行字
function note(g, t, d, { x, y, cn, en, dx = 90, dy = -46 }) {
  const a = smooth(0, .12, t) * (1 - smooth(d - .12, d, t)); if (a <= 0) return; const k = easeOut(clamp(t / .28)); g.save(); g.globalAlpha = a; g.strokeStyle = g.fillStyle = '#ffb14a'; g.lineWidth = 2; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 12; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); const s = Math.sign(dx), ex = x + dx * k, ey = y + dy * k; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.lineTo(ex + s * 250 * k, ey); g.stroke();
  g.textAlign = s > 0 ? 'left' : 'right'; g.textBaseline = 'alphabetic'; g.fillStyle = PAPER; g.font = '900 38px Song'; g.letterSpacing = '5px'; g.fillText(cn, ex + s * 14, ey - 16); g.font = '600 23px Hud'; g.letterSpacing = '5px'; g.fillStyle = '#ffcf8a'; g.fillText(en, ex + s * 14, ey + 34); g.restore();
}

// 特写镜头的卖点：模板字大数字滚到位，后面跟单位，下面一行小注
function stat(g, t, d, { x, y, from = 0, to, unit, note = '', pre = '', size = 176, acc = '#ffb14a' }) {
  const a = smooth(0, .10, t) * (1 - smooth(d - .12, d, t)); if (a <= 0) return; const k = easeOut(clamp(t / .42)), n = String(Math.round(lerp(from, to, k))); g.save(); g.globalAlpha = a; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 24; g.fillStyle = PAPER;
  if (pre) { g.font = '600 34px SongL'; g.letterSpacing = '12px'; g.fillText(pre, x + 6, y - size * .86); }
  g.font = `${size}px Stencil`; g.letterSpacing = '2px'; const w = g.measureText(n).width; g.fillText(n, x, y); g.font = `900 ${Math.round(size * .37)}px Song`; g.letterSpacing = '8px'; g.fillText(unit, x + w + 18, y - 4);
  g.shadowBlur = 0; g.fillStyle = acc; g.fillRect(x + 4, y + 26, 470 * easeOut(clamp(t / .34)), 3); g.globalAlpha = a * smooth(.22, .40, t); g.shadowBlur = 14; g.fillStyle = PAPER; g.font = '600 30px SongL'; g.letterSpacing = '6px'; g.fillText(note, x + 4, y + 76); g.restore();
}
// 四家应答：灯在哪里亮，字就标在哪里
const FACN = ['', '盟军', '苏联', '厄普西隆', '焚风'], css = (k, a = .30) => { const c = pale(FACL[k], a), m = Math.max(...c); return `rgb(${c.map(e => Math.round(255 * Math.pow(e / m, 1 / 2.2))).join(',')})`; };
function reply(g, a, k, x, y) {
  if (a <= 0) return; g.save(); g.globalAlpha = clamp(a); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 18; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.font = '900 48px Song'; g.letterSpacing = '6px'; g.fillStyle = css(k, .42); for (let i = 0; i < 2; i++) g.fillText(FACN[k] + '，收到。', x + 14, y); g.fillStyle = css(k, .10); g.shadowBlur = 8; g.fillRect(x - 60, y + 20, 120, 4); g.restore();
}
// 弹幕化灯：满屏的“收到”飞过去，飞着飞着就成了一盏灯，落向海面
const DM = (() => { const R = rng(2006), W = ['收到', '收到！', '收到', '在', '我在', '还在', '收到，指挥官', '看见了', '一直都在', '来了', '红警人报到', '收到收到', '还没走', '归队', '算我一个', '这就来'], o = [], free = Array(15).fill(-9); for (let i = 0, t = 0; i < 190; i++) { t += .050 - .034 * Math.min(1, i / 45); const txt = W[Math.floor(R() * W.length)], v = 900 + R() * 520 + txt.length * 22; let r = Math.floor(R() * 15), n = 0; while (free[r] > t && n++ < 15) r = (r + 1) % 15; if (free[r] > t) continue; free[r] = t + (txt.length * 40 + 90) / v; o.push({ t, txt, v, r, k: R() < .46 ? 0 : 1 + Math.floor(R() * 4), die: .35 + R() * 1.75, sx: R() * 40, fall: 60 + R() * 300 }); } return o; })();
function danmaku(g, L, t, out) { // g 写字，L 是相加的光层
  for (const e of DM) { const a = t - e.t; if (a < 0) continue; const x = 1930 + e.sx - e.v * a, y = 46 + e.r * 40, w = e.txt.length * 34, k = smooth(e.die, e.die + .28, a), al = (1 - k) * out; if (x < -w || a > e.die + 1.9) continue;
    if (al > .01) { g.save(); g.globalAlpha = al; g.font = 'bold 34px "WenQuanYi Zen Hei"'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(e.txt, x, y); g.fillStyle = e.k ? css(e.k, .45) : '#fff'; g.fillText(e.txt, x, y); g.restore(); }
    const b = a - e.die; if (b > 0) { const c = e.k ? FACL[e.k] : FACL[0], xx = 1930 + e.sx - e.v * (e.die + (1 - Math.exp(-3 * b)) / 3) + w / 2, yy = y + e.fall * (1 - Math.exp(-1.2 * b)), i = smooth(0, .16, b) * (1 - smooth(1.1, 1.9, b)) * out, q = pale(c, .35), m = Math.max(...q), col = h => `rgba(${q.map(z => Math.round(255 * Math.min(1, z / m))).join(',')},${h})`, r = 92 + 120 * Math.exp(-b * 9); const gr = L.createRadialGradient(xx, yy, 0, xx, yy, r); gr.addColorStop(0, col(.95 * i)); gr.addColorStop(.09, col(.55 * i)); gr.addColorStop(.32, col(.13 * i)); gr.addColorStop(1, col(0)); L.fillStyle = gr; L.fillRect(xx - r, yy - r, 2 * r, 2 * r); } }
}

// ───────────────── 群体：夜蛾、舰队 ─────────────────
class Flock { constructor(n) { this.d = new Float32Array(n * 12); this.n = 0; this.cap = n; } reset() { this.n = 0; return this; } add(p, q, s, a, b, c, e = 0) { if (this.n >= this.cap) return; const o = this.n++ * 12, d = this.d; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = s; d[o + 4] = q[0]; d[o + 5] = q[1]; d[o + 6] = q[2]; d[o + 7] = q[3]; d[o + 8] = a; d[o + 9] = b; d[o + 10] = c; d[o + 11] = e; } get i() { return this.d.subarray(0, this.n * 12); } }
const MOTHS = new Flock(9000), DEBRIS = new Flock(1400), F1 = new Flock(80), F2 = new Flock(1200), F3 = new Flock(1200);
const face = (d, roll = 0) => { const l = Math.hypot(...d) || 1; return quat(Math.atan2(-d[0], -d[2]), Math.asin(clamp(d[1] / l, -1, 1)), roll); };
// 迎面涌来的蛾潮（在盒子里循环）
function tide(t, n, { seed = 1, c = [0, 60, -400], b = [320, 70, 520], v = 210, dir = [0, 0, 1], s = [1.6, 3.6], f = MOTHS }) {
  const R = rng(seed); for (let i = 0; i < n; i++) { const a = R(), e = R(), z = R(), sp = v * (.75 + R() * .6), ph = R() * TAU, sc = lerp(s[0], s[1], R() * R()), u = ((z + t * sp / (2 * b[2])) % 1 + 1) % 1, w = 1.5 + R() * 2.5, p = [c[0] + (a * 2 - 1) * b[0] + Math.sin(t * w + ph) * 9, c[1] + (Math.pow(e, 1.4) * 2 - 1) * b[1] + Math.cos(t * w * 1.3 + ph) * 7, c[2] + (u * 2 - 1) * b[2] * dir[2]]; f.add(p, face([Math.cos(t * w + ph) * .25 + dir[0], -Math.sin(t * w * 1.3 + ph) * .2, dir[2]], Math.sin(t * w + ph) * .6), sc, 0, 0, R(), v > 400 ? 1 : 0); }
}
// 围着灯打转的蛾球
function globeSwarm(t, n, o, { seed = 3, r0 = 24, r1 = 92, s = [1.3, 2.9], grow = 1, burn = null, f = MOTHS } = {}) {
  const R = rng(seed); for (let i = 0; i < n; i++) { const ax = V3.norm([R() - .5, (R() - .5) * 2.2, R() - .5]), e0 = V3.norm(V3.cross(ax, Math.abs(ax[1]) > .9 ? [1, 0, 0] : UP)), e1 = V3.cross(ax, e0), k = R(), r = lerp(r0, r1, k * k) * grow, w = (R() < .5 ? -1 : 1) * (1.1 + R() * 1.4) * Math.pow(46 / r, .6), a = R() * TAU + t * w, h = (R() - .5) * r * 1.2, wob = Math.sin(t * (2 + R() * 3) + i) * 3, sd = R(), sc = lerp(s[0], s[1], R() * R()), rr = Math.sqrt(Math.max(4, r * r - h * h)) + wob, c = Math.cos(a), q = Math.sin(a), p = [0, 1, 2].map(j => o[j] + (e0[j] * c + e1[j] * q) * rr + ax[j] * h), d = [0, 1, 2].map(j => (e1[j] * c - e0[j] * q) * Math.sign(w)); const b = burn ? burn(p, i, sd) : 0; if (b >= 1) continue; f.add(p, face(d, Math.sin(i + t * 3) * .8), sc, 0, b, sd); }
}
// 舰队阵位：hero 在原点附近，僚舰铺满它身后的云海
const FLEET = (() => { const R = rng(1887), a = [], cell = new Map(), key = (x, z) => Math.floor(x / 220) + ',' + Math.floor(z / 220); let g = 0; while (a.length < 900 && g++ < 60000) { const z = 160 + Math.pow(R(), 1.12) * 7400, x = (R() * 2 - 1) * (300 + z * 1.12); if (Math.hypot(x, z) < 190) continue; const cx = Math.floor(x / 220), cz = Math.floor(z / 220); let ok = true; for (let i = -1; i <= 1 && ok; i++) for (let j = -1; j <= 1; j++) for (const b of cell.get((cx + i) + ',' + (cz + j)) || []) if (Math.hypot(b.x - x, b.z - z) < 78 + z * .018) { ok = false; break; } if (!ok) continue; const f = { x, z, y: 30 + R() * 34, s: .82 + R() * .34, k: 1 + Math.floor(R() * 7), sd: R(), yaw: R() * TAU, on: R(), ph: R() * TAU }; a.push(f); const k = key(x, z); cell.has(k) ? cell.get(k).push(f) : cell.set(k, [f]); } for (const f of a) f.k = zoneOf(f.x / (300 + f.z * 1.12), R()) + (f.sd < .5 ? 4 : 0); return a.sort((p, q) => p.z - q.z); })();
const UPQ = yaw => quat(yaw, 0, 0), tip = (yaw, a) => qmul(qaxis([1, 0, 0], -a * Math.PI / 2), quat(yaw, 0, 0)); // a=1 时塔尖指向 -z
// 一根光柱 / 一支光枪
function shaftOf(S, L, p, d, k, { h = 1500, w0 = 2.2, w1 = 15, near = 1, glow = 26, c = FACL[0] } = {}) { if (k <= .002) return; S.add(p, V3.mad(p, d, h), w0, w1, V3.mul(c, 2.1 * k), 2); if (near) S.add(p, V3.mad(p, d, h * .35), w0 * .45, w0 * 1.1, V3.mul(pale(c, .28), 2.4 * k), 2); S.add(p, p, glow, glow, V3.mul(c, .36 * k), 0); S.add(p, p, 5, 5, V3.mul(pale(c, .5), 5 * k), 0); L.glow(p[0], p[2], 95, V3.mul(c, .34 * k)); }
const morse = (t, code, u = .125) => { let c = 0; for (const e of code) { const d = e === '-' ? 3 * u : u; if (t >= c && t < c + d) return 1; c += d + u; } return 0; };
// 放倒：a=0 直立，a=1 塔尖指向 dir
const lay = (yaw, dir, a) => { const d = V3.norm(dir), ax = V3.norm(V3.cross(UP, d)), an = Math.acos(clamp(d[1], -1, 1)); return qmul(qaxis(ax, an * a), UPQ(yaw)); };
// 掠过镜头的云气：世界里静止的碎云，被高速的镜头拉成线。vel = 镜头速度
function wisps(S, cam, vel, n, { k = .1, c = [.5, .4, .3], R = 170, seed = 1, len = .035 } = {}) {
  const Q = rng(seed), sp = V3.len(vel), d = V3.mul(vel, 1 / sp); for (let i = 0; i < n; i++) { const b = [Q() * 2 * R, Q() * 2 * R, Q() * 2 * R], w = Q(), p = b.map((e, j) => cam[j] + ((e - cam[j]) % (2 * R) + 2 * R) % (2 * R) - R), o = V3.sub(p, cam), r = V3.len(V3.sub(o, V3.mul(d, V3.dot(o, d)))), f = smooth(R, R * .55, V3.len(o)) * smooth(7, 26, r) * k * (.35 + w); if (f < .004) continue; const L = sp * len * (.6 + w); S.add(V3.mad(p, d, -L * .5), V3.mad(p, d, L * .5), .35 + w * .8, .35 + w * .8, V3.mul(c, f), 0); }
}
// 一片片点亮 / 倾倒 / 冲锋的舰队。onAt(f) 返回亮度
const fleetIn = (D, r1 = 0) => D < r1 ? F1 : D < 1500 ? F2 : F3;
const fleetDraw = (v, pose, stream, thr) => { for (const [m, F] of [['ship1', F1], ['ship2', F2], ['ship3', F3]]) if (F.n) v.draws.push({ m, i: F.i, pose, stream, thr }); };
function armada(v, S, onAt, o = {}) {
  F1.reset(); F2.reset(); F3.reset(); const L = G.splats; for (const f of FLEET) { if (o.skip && o.skip(f)) continue; const k = onAt(f), P = [f.x, f.y + (o.dy ? o.dy(f) : 0), f.z], a = o.tip ? o.tip(f) : 0, q = a > 0 ? lay(f.yaw, V3.sub(o.aim, P), a) : UPQ(f.yaw), l = V3.add(P, V3.mul(qrot(q, [0, LAMP_Y, 0]), f.s)), d = qrot(q, UP), D = V3.dist(P, v.cam.p), near = D < (o.r1 || 0); fleetIn(D, o.r1).add(P, q, f.s, f.k, k, f.sd); if (k > .002) { shaftOf(S, L, l, d, k * (o.k || 1), { h: o.h || 1700, w1: o.w1 || 17, near: D < 1500 ? 1 : 0, glow: near ? 20 : 26, c: facC(f.k) }); if (o.thr) { const b = V3.add(P, V3.mul(qrot(q, [0, -39, 0]), f.s)), bk = V3.mul(d, -1); S.add(b, V3.mad(b, bk, 60 * f.s), 3.2, 1, V3.mul([2.6, .9, .2], o.thr), 1); S.add(b, V3.mad(b, bk, 26 * f.s), 1.8, .4, V3.mul([7, 3.6, 1.2], o.thr), 1); } } }
  if (o.lead) { const P = [0, 92, 2250], f = { sd: .1 }, a = o.tip(f), q = lay(.3, V3.sub(o.aim, P), a), l = V3.add(P, qrot(q, [0, LAMP_Y, 0])), d = qrot(q, UP); F2.add(P, q, 1.25, 0, 1.4, 0); shaftOf(S, L, l, d, 5.5, { h: 5200, w0: 4.5, w1: 34, glow: 46 }); } // 主角：队伍最前面那道琥珀色
  fleetDraw(v, [o.open === undefined ? 1 : o.open, o.fold || 0, 0, 0], o.stream || [16, 3, 24], o.thr || 0);
}
const nearest = (x, z) => FLEET.reduce((a, f) => Math.hypot(f.x - x, f.z - z) < Math.hypot(a.x - x, a.z - z) ? f : a), ANS = [[75, 464, 1], [-406, 498, 2], [-216, 765, 3], [458, 678, 4]].map(([x, z, k]) => { const f = nearest(x, z); f.k = k; return f; });
// 冲锋编队
function lances(v, S, list, t, thr, len = 900) {
  F1.reset(); for (const f of list) { const d = V3.norm(f.d || [0, 0, -1]), q = qmul(qaxis(d, f.roll || 0), lay(f.yaw || 0, d, 1)), P = f.p(t), l = V3.add(P, V3.mul(d, LAMP_Y)), s = f.s || 1; F1.add(P, q, s, f.k, 1.1, f.sd || .3); const c = facC(f.k); S.add(l, V3.mad(l, d, len), 1.7, 6.5, V3.mul(c, 4.6), 2); S.add(l, V3.mad(l, d, 260), 1.0, 1.5, V3.mul(pale(c, .3), 9), 2); S.add(l, l, 13, 13, c, 0); engines(S, { P: e => V3.add(P, V3.mul(qrot(q, e), s)) }, s, thr, 1.3, 1); G.splats.glow(P[0], P[2] - 40, 80, V3.mul(c, .9), 0); G.splats.beam(l[0], l[2], 0, -1, 900, 12, 30, V3.mul(c, 1.2)); }
  v.draws.push({ m: 'ship1', i: F1.i, pose: [1, 1, 0, 0], stream: [0, 0, 60], thr });
}
