// ───────────────────────── covers：16:10 封面，单独构图 ─────────────────────────
// 安全区：底部 16% 会被信息流的播放量与时长盖住，左右各 160px 在 4:3 裁切里会丢，关键字都避开
const facingOf = (p, q, cam) => { const l = qrot([-q[0], -q[1], -q[2], q[3]], V3.sub(cam, p)); return ((Math.atan2(l[2], l[0]) / TAU % .5) + .5) % .5; }; // 让船身四字正对镜头
function headline(g, lines, { x, y, size, line = 1.12, al = 'center', ls = 10, glow = 'rgba(255,150,50,.75)' }) { // 封面大字：暖光、描边、宋体粗字
  g.save(); g.textAlign = al; g.textBaseline = 'alphabetic'; g.font = `900 ${size}px Song`; g.letterSpacing = ls + 'px'; g.lineJoin = 'round';
  lines.forEach((t, i) => { const Y = y + i * size * line; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = size * .22; g.lineWidth = size * .10; g.strokeStyle = 'rgba(8,8,14,.88)'; g.strokeText(t, x, Y); g.shadowColor = glow; g.shadowBlur = size * .30; g.fillStyle = '#fff4e0'; g.fillText(t, x, Y); g.shadowBlur = 0; const m = g.createLinearGradient(0, Y - size * .86, 0, Y + size * .1); m.addColorStop(0, '#ffffff'); m.addColorStop(.55, '#fff1d6'); m.addColorStop(1, '#ffc56b'); g.fillStyle = m; g.fillText(t, x, Y); }); g.restore();
}
const dim = (g, x, y, R, k, a) => { const r = g.createRadialGradient(0, 0, 0, 0, 0, R); r.addColorStop(0, `rgba(4,6,14,${a})`); r.addColorStop(.55, `rgba(4,6,14,${a * .62})`); r.addColorStop(1, 'rgba(4,6,14,0)'); g.save(); g.translate(x, y); g.scale(1, k); g.fillStyle = r; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore(); }; // 字后面压一团柔和的暗
const tag = (g, t, x, y, size, c = PAPER, al = 'left', ls = 8, f = 'Song') => { g.save(); g.textAlign = al; g.textBaseline = 'alphabetic'; g.font = `900 ${size}px ${f}`; g.letterSpacing = ls + 'px'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = size * .45; g.fillStyle = c; for (let i = 0; i < 3; i++) g.fillText(t, x, y); g.restore(); };
Object.assign(LOOK, {
  coverSea: t => { // 灯海：四大阵营的灯铺到天边，正中是那座灯塔
    const S = reset(), v = base(5.6, 58.5), p = [0, 60, 0], q = UPQ(.25); for (const f of FLEET) { const w = Math.atan2(f.x, f.z + 146) / .60; f.k = (w > .5 ? 4 : w > 0 ? 1 : w > -.5 ? 3 : 2) + (f.sd > .5 ? 4 : 0); } // 四家各占画面的四分之一
     Object.assign(v, { lm: [0, 2600, 4200], cor: .10, top: 26, steps: 60, sun: V3.norm([0, .35, -1]), sunCol: [.11, .17, .25], ecl: [0, 0, 0, 0], fog: 1 / 11000, amb: .26, shadow: { p, r: 66 } }); v.cam = { p: [-14, 70, -146], t: [3, 57, 0], fov: 46 };
    const sh = hero(v, p, q, { txt: facingOf(p, q, v.cam.p), on: 1.25, open: 1, lens: 3.2, thr: .5, stream: [22, 5, 18] }); lamp(v, sh.lens, 0, 1.35, { axis: UP, s: .011, len: 4200 }); v.lamp.r = 40; engines(S, sh, 1, .5, .5); v.pt = { p: [-62, 92, -128], c: [1, .90, .78], i: 26000, k: 6500 };
    armada(v, S, f => 1.25, { r1: 620, skip: f => Math.hypot(f.x, f.z) < 190 }); v.flares = [{ p: sh.lens, i: .30 }]; v.post = { uExp: 1.6, uVig: .34 };
    v.title = (g, L) => { const m = g.createLinearGradient(0, 700, 0, 1200); dim(g, 455, 132, 520, .34, .80); dim(g, 1462, 140, 520, .30, .74); m.addColorStop(0, 'rgba(4,6,14,0)'); m.addColorStop(.45, 'rgba(4,6,14,.62)'); m.addColorStop(1, 'rgba(4,6,14,.90)'); g.fillStyle = m; g.fillRect(0, 700, 1920, 500); headline(g, ['收到请回答'], { x: 965, y: 986, size: 296, ls: 14 }); tag(g, '心灵终结 3', 176, 172, 104, '#ffb14a', 'left', 10); tag(g, '2027 年初，归来', 1752, 164, 66, PAPER, 'right', 8); }; return v;
  },
  coverSun: t => { // 黑日：遗忘已经吞掉了一切，只剩它还亮着
    const S = reset(), v = base(3.4, 18), p = [0, 60, 0], a = -.26, d = 158, rt = [Math.cos(a), 0, -Math.sin(a)], fw = [-Math.sin(a), 0, -Math.cos(a)], e = [Math.sin(a) * d, 46, Math.cos(a) * d], E = V3.add(V3.mad([e[0], 0, e[2]], fw, 10400), V3.add([0, 2350, 0], V3.mul(rt, -500))), q = UPQ(.35 + a);
    Object.assign(v, { ecl: [...E, 2900], cor: 1.15, sun: V3.norm(V3.sub(E, e)), sunCol: [1.2, 1.8, 2.5], lm: [0, 0, 1800], shadow: { p, r: 64 }, top: 14, steps: 60 }); v.cam = { p: e, t: V3.add([0, 62, 0], V3.mul(rt, 33)), fov: 46 };
    const sh = hero(v, p, q, { txt: facingOf(p, q, e), on: 1.2, lens: 14, thr: .6, stream: V3.add(V3.mul(rt, -24), [0, 5, 14]) }); lamp(v, sh.lens, a + 2.62, 1.25, { pitch: .10, both: 0 }); engines(S, sh, 1, .6, .7); v.pt = { p: V3.add(e, V3.add(V3.mul(rt, -90), [0, 50, 0])), c: [1, .88, .74], i: 27000, k: 7500 }; v.flares = [{ p: sh.lens, i: .34 }]; v.shaftP = E; v.post = { uExp: 1.6, shaft: .16 };
    v.title = g => { headline(g, ['只剩它', '还亮着'], { x: 906, y: 478, size: 270, al: 'left', ls: 12 }); tag(g, '心灵终结 3', 918, 930, 92, '#ffb14a', 'left', 12); tag(g, '一群玩家，点了二十年', 920, 1012, 54, PAPER, 'left', 6); }; return v;
  },
});
window.cover = (name, t, n) => { const f = LOOK[name]; PLATE = true; shoot(f, t, n, .5, 3); PLATE = false; letters(f(t)); const c = document.createElement('canvas'); c.width = G.W; c.height = G.H; const g = c.getContext('2d'); g.drawImage(document.getElementById('c'), 0, 0); g.globalCompositeOperation = 'screen'; g.drawImage(GLOW.canvas, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(G.ttl, 0, 0); return c.toDataURL('image/png').slice(22); };
