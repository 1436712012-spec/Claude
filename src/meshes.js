// ───────────────────────── meshes：全部几何体由代码生成 ─────────────────────────
// 顶点格式：pos3 nrm3 mat(材质, 环境光遮蔽, 部件, 附加)
// 坐标：1 单位 = 10 米。灯塔舰以 +y 为“塔尖”，竖着飞是灯塔，放平了是长枪。
const MAT = {
  HULL: 0, IRON: 1, BRASS: 2, LENS: 3, LAMP: 4, NOZZLE: 5, WARM: 6, CLOTH: 7, RED: 8, COPPER: 9,
  ROCK: 20, MOTH: 21, BIRD: 22, SHELL: 23, GLASS: 24,
};

class Builder {
  constructor(sub = 1e9) { this.v = []; this.sub = sub; this.part = 0; this.aux = 0; this.xf = null; }
  tri(a, b, c, m) {
    if (this.xf) { a = this.xf(a); b = this.xf(b); c = this.xf(c); }
    const n = V3.norm(V3.cross(V3.sub(b, a), V3.sub(c, a)));
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], m, 1, this.part, this.aux);
  }
  // 自动细分的四边形；ref 给出“内部点”，用来保证法线朝外
  quad(a, b, c, d, m, ref) {
    if (ref) {
      const n = V3.cross(V3.sub(b, a), V3.sub(d, a)), n2 = V3.cross(V3.sub(c, b), V3.sub(d, b));
      const mid = V3.mul(V3.add(V3.add(a, b), V3.add(c, d)), .25);
      if (V3.dot(V3.add(n, n2), V3.sub(mid, ref)) < 0) { const t = b; b = d; d = t; }
    }
    const nu = Math.max(1, Math.min(40, Math.ceil(Math.max(V3.dist(a, b), V3.dist(d, c)) / this.sub)));
    const nv = Math.max(1, Math.min(40, Math.ceil(Math.max(V3.dist(a, d), V3.dist(b, c)) / this.sub)));
    const P = (u, w) => V3.lerp(V3.lerp(a, b, u), V3.lerp(d, c, u), w);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const p = P(i / nu, j / nv), q = P((i + 1) / nu, j / nv), r = P((i + 1) / nu, (j + 1) / nv), s = P(i / nu, (j + 1) / nv);
      this.tri(p, q, r, m); this.tri(p, r, s, m);
    }
  }
  // 沿截面序列放样；每个截面是一圈点
  loft(rings, mat, cap0, cap1) {
    const ctr = r => V3.mul(r.reduce((s, p) => V3.add(s, p), [0, 0, 0]), 1 / r.length);
    for (let i = 0; i + 1 < rings.length; i++) {
      const A = rings[i], B = rings[i + 1], ref = V3.lerp(ctr(A), ctr(B), .5);
      for (let k = 0; k < A.length; k++) {
        const k2 = (k + 1) % A.length;
        this.quad(A[k], A[k2], B[k2], B[k], typeof mat === 'function' ? mat(k, i) : mat, ref);
      }
    }
    const cap = (r, inner, m) => {
      const c = ctr(r);
      for (let k = 0; k < r.length; k++) {
        const a = r[k], b = r[(k + 1) % r.length], n = V3.cross(V3.sub(b, a), V3.sub(c, a));
        if (V3.dot(n, V3.sub(c, ctr(inner))) >= 0) this.tri(a, b, c, m); else this.tri(b, a, c, m);
      }
    };
    if (cap0 !== undefined) cap(rings[0], rings[1], cap0);
    if (cap1 !== undefined) cap(rings[rings.length - 1], rings[rings.length - 2], cap1);
  }
  box(cx, cy, cz, sx, sy, sz, m, taper = 1, topM) {
    const x = sx / 2, y = sy / 2, z = sz / 2, t = taper, c = [cx, cy, cz];
    const p = [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-x * t, y, -z * t], [x * t, y, -z * t], [x * t, y, z * t], [-x * t, y, z * t]].map(q => V3.add(q, c));
    const F = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    F.forEach((f, i) => this.quad(p[f[0]], p[f[1]], p[f[2]], p[f[3]], i === 1 && topM !== undefined ? topM : m, c));
  }
  // 轴向圆柱 / 圆台；axis 0=x 1=y 2=z
  cyl(c, axis, r0, r1, len, seg, m, cap0, cap1) {
    const ring = (o, r) => Array.from({ length: seg }, (_, k) => {
      const a = (k + .5) / seg * TAU, u = Math.cos(a) * r, w = Math.sin(a) * r, p = [0, 0, 0];
      p[axis] = o; p[(axis + 1) % 3] = u; p[(axis + 2) % 3] = w; return V3.add(p, c);
    });
    this.loft([ring(-len / 2, r0), ring(len / 2, r1)], m, cap0, cap1);
  }
  // 圆环段（矩形截面），绕 axis
  arc(c, axis, R, w, h, a0, a1, seg, m, mIn) {
    const rings = [];
    for (let i = 0; i <= seg; i++) {
      const a = lerp(a0, a1, i / seg), ca = Math.cos(a), sa = Math.sin(a);
      const P = (r, o) => { const p = [0, 0, 0]; p[axis] = o; p[(axis + 1) % 3] = ca * r; p[(axis + 2) % 3] = sa * r; return V3.add(p, c); };
      rings.push([P(R - w / 2, -h / 2), P(R + w / 2, -h / 2), P(R + w / 2, h / 2), P(R - w / 2, h / 2)]);
    }
    const full = a1 - a0 > TAU - 1e-3;
    this.loft(rings, mIn === undefined ? m : (k => (k === 3 ? mIn : m)), full ? undefined : m, full ? undefined : m);
  }
  octa(a, b, r, m, seg = 6, waist = .22) { // 棱镜晶体：两端尖的长棱柱
    const ax = V3.norm(V3.sub(b, a)), s = V3.norm(V3.cross(ax, Math.abs(ax[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), t = V3.cross(ax, s);
    const ring = (f, q) => Array.from({ length: seg }, (_, k) => V3.add(V3.lerp(a, b, f), V3.add(V3.mul(s, Math.cos(k / seg * TAU) * q), V3.mul(t, Math.sin(k / seg * TAU) * q))));
    this.loft([ring(0, r * .06), ring(waist, r), ring(1 - waist, r * .92), ring(1, r * .05)], m);
  }
  // 直接给法线的三角形
  triN(a, b, c, na, nb, nc, m) {
    [[a, na], [b, nb], [c, nc]].forEach(([p, n]) => { if (this.xf) { const o = this.xf([0, 0, 0]); n = V3.sub(this.xf(n), o); p = this.xf(p); } this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], m, 1, this.part, this.aux); });
  }
  // 回转体：prof = [[r, y, 材质?], …]，绕 y 轴；flat 时为棱柱（硬边），inner 时法线朝内
  lathe(prof, seg, mat, { flat = false, inner = false, c = [0, 0, 0], a0 = 0, a1 = TAU, ph = 0 } = {}) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, y0, m0] = prof[i], [r1, y1] = prof[i + 1], m = m0 === undefined ? mat : m0, L = Math.hypot(r1 - r0, y1 - y0); if (L < 1e-6) continue;
      let nr = (y1 - y0) / L, ny = -(r1 - r0) / L; if (inner) { nr = -nr; ny = -ny; }
      const nv = Math.max(1, Math.min(60, Math.ceil(L / this.sub)));
      for (let k = 0; k < seg; k++) {
        const t0 = a0 + (a1 - a0) * k / seg + ph, t1 = a0 + (a1 - a0) * (k + 1) / seg + ph, tm = (t0 + t1) / 2;
        const N = a => { const q = flat ? tm : a; return [Math.cos(q) * nr, ny, Math.sin(q) * nr]; }, P = (a, w) => { const r = lerp(r0, r1, w); return [c[0] + Math.cos(a) * r, c[1] + lerp(y0, y1, w), c[2] + Math.sin(a) * r]; };
        for (let j = 0; j < nv; j++) { const w0 = j / nv, w1 = (j + 1) / nv, A = P(t0, w0), B = P(t1, w0), C = P(t1, w1), D = P(t0, w1), n0 = N(t0), n1 = N(t1); this.triN(A, B, C, n0, n1, n1, m); this.triN(A, C, D, n0, n1, n0, m); }
      }
    }
  }
  // 带斜刃的板状翼面：outline 在 (u, y) 平面，厚度沿 z；中脊厚、边缘薄
  blade(outline, inset, th, m, mEdge) {
    const n = outline.length, c = outline.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
    const Q = outline.map(p => { const d = [c[0] - p[0], c[1] - p[1]], l = Math.hypot(...d) || 1, k = Math.min(inset / l, .6); return [p[0] + d[0] * k, p[1] + d[1] * k]; });
    for (const s of [-1, 1]) {
      const z = s * th / 2, ref = [c[0], c[1], 0];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = [...outline[i], 0], b = [...outline[j], 0], d = [...Q[i], z], e = [...Q[j], z];
        const out = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z * 6]; // 斜刃的法线朝外且朝侧面
        const nn = V3.cross(V3.sub(b, a), V3.sub(d, a)); if (V3.dot(nn, V3.sub(out, ref)) >= 0) this.quad(a, b, e, d, mEdge); else this.quad(b, a, d, e, mEdge);
        const f = [c[0], c[1], z], nf = V3.cross(V3.sub(e, d), V3.sub(f, d)); if (nf[2] * s >= 0) this.tri(d, e, f, m); else this.tri(e, d, f, m);
      }
    }
  }
  done() { return new Float32Array(this.v); }
}

// 逐顶点环境光遮蔽：把模型体素化，再从每个顶点向半球投射光线
function bakeAO(arr, cell, rays = 26, reach = 9) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  const S = 10, N = arr.length / S;
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], arr[i * S + k]); hi[k] = Math.max(hi[k], arr[i * S + k]); }
  lo = lo.map(x => x - cell * 1.5);
  const d = hi.map((x, k) => Math.ceil((x - lo[k]) / cell) + 2), g = new Uint8Array(d[0] * d[1] * d[2]);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= d[0] || y >= d[1] || z >= d[2]) ? 0 : g[x + d[0] * (y + d[1] * z)];
  for (let t = 0; t < N; t += 3) {
    const P = [0, 1, 2].map(k => [arr[(t + k) * S], arr[(t + k) * S + 1], arr[(t + k) * S + 2]]);
    const n = Math.max(1, Math.ceil(Math.max(V3.dist(P[0], P[1]), V3.dist(P[1], P[2]), V3.dist(P[2], P[0])) / (cell * .7)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, w = j / n, q = [0, 1, 2].map(k => Math.floor((P[0][k] * (1 - u - w) + P[1][k] * u + P[2][k] * w - lo[k]) / cell));
      g[q[0] + d[0] * (q[1] + d[1] * q[2])] = 1;
    }
  }
  const dirs = [], R = rng(7);
  for (let i = 0; i < rays; i++) { const z = 1 - (i + .5) / rays * .98, r = Math.sqrt(1 - z * z), a = i * 2.39996 + R() * .4; dirs.push([Math.cos(a) * r, Math.sin(a) * r, z]); }
  const cache = new Map();
  for (let i = 0; i < N; i++) {
    const o = i * S, p = [arr[o], arr[o + 1], arr[o + 2]], n = [arr[o + 3], arr[o + 4], arr[o + 5]];
    const key = p.map(x => Math.round(x * 12)).join() + '|' + n.map(x => Math.round(x * 6)).join();
    let ao = cache.get(key);
    if (ao === undefined) {
      const s = V3.norm(V3.cross(n, Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), t = V3.cross(n, s);
      let open = 0, tot = 0;
      for (const q of dirs) {
        const dir = [0, 1, 2].map(k => s[k] * q[0] + t[k] * q[1] + n[k] * q[2]);
        let hit = 0;
        for (let k = 2; k < reach; k++) {
          const st = k * cell * .95, x = Math.floor((p[0] + n[0] * cell * .9 + dir[0] * st - lo[0]) / cell), y = Math.floor((p[1] + n[1] * cell * .9 + dir[1] * st - lo[1]) / cell), z = Math.floor((p[2] + n[2] * cell * .9 + dir[2] * st - lo[2]) / cell);
          if (at(x, y, z)) { hit = 1 - k / reach * .7; break; }
        }
        open += (1 - hit) * q[2]; tot += q[2];
      }
      cache.set(key, ao = open / tot);
    }
    arr[o + 7] = ao;
  }
  return arr;
}


// ───── 灯塔舰：上半是灯塔，下半是船锚 ─────
// 全高 900 米级。part 1 = 旋转透镜，10–15 = 塔冠花瓣，20–23 = 锚爪，30/31 = 长旗
// lod 0 = 主角机位，1 = 近处僚舰，2 = 远景舰队
const LAMP_Y = 30.8;
function buildLightship(lod) {
  const hi = lod === 0, M = MAT, B = new Builder(hi ? 1.5 : 1e9), seg = [48, 20, 10][lod];
  const R = y => 2.75 + 1.95 * Math.pow(clamp((25 - y) / 31), 1.7);
  const at = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const strut = (a, b, w, m) => { const d = V3.norm(V3.sub(b, a)), s = V3.norm(V3.cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), t = V3.cross(d, s), P = (p, i, j) => V3.add(p, V3.add(V3.mul(s, i * w), V3.mul(t, j * w))), ref = V3.lerp(a, b, .5), sb = B.sub; B.sub = 1e9; for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) B.quad(P(a, i, j), P(a, k, l), P(b, k, l), P(b, i, j), m, ref); B.sub = sb; };
  // 局部坐标：u 径向、y 高、t 切向
  const radial = (a, f) => { const o = B.xf; B.xf = p => { const c = Math.cos(a), s = Math.sin(a); return [c * p[0] - s * p[2], p[1], s * p[0] + c * p[2]]; }; f(); B.xf = o; };
  const rbox = (a, r, y, du, dy, dt, m, tp = 1) => { const sb = B.sub; B.sub = 1e9; radial(a, () => B.box(r, y, 0, du, dy, dt, m, tp)); B.sub = sb; };
  const down = (p, n, m, o) => { const q = p.slice().reverse().map((e, i, A) => [e[0], e[1], i + 1 < A.length ? (A[i + 1][2] === undefined ? m : A[i + 1][2]) : m]); B.lathe(q, n, m, o); };

  // 塔身：每 4.8 单位一道日标色带，带间有加强箍
  const shaft = []; for (let y = -6; y <= 24.01; y += hi ? 1 : lod === 1 ? 5 : 15) shaft.push([R(y), y]);
  B.lathe(shaft, seg, M.HULL);
  if (lod < 2) for (let y = 0; y < 24; y += 4.8) B.lathe([[R(y), y - .24], [R(y) + .2, y - .16], [R(y) + .2, y + .16], [R(y), y + .24]], seg, M.IRON);
  if (hi) for (let k = 0; k < 8; k++) { const a = (k + .5) / 8 * TAU; for (let y = -5.6; y < 23.6; y += 1.2) { const r0 = R(y), r1 = R(y + 1.2); radial(a, () => { B.quad([r0 + .2, y, -.13], [r0 + .2, y, .13], [r1 + .2, y + 1.2, .13], [r1 + .2, y + 1.2, -.13], M.HULL, [0, y, 0]); for (const s of [-.13, .13]) B.quad([r0 - .05, y, s], [r0 + .2, y, s], [r1 + .2, y + 1.2, s], [r1 - .05, y + 1.2, s], M.HULL, [r0, y, 0]); }); } }
  // 盘旋而上的外梯
  if (lod < 2) { const n = hi ? 150 : 44, T0 = -5.4, T1 = 23.0, turns = 1.62; for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n, a = u * turns * TAU + .4, b = v * turns * TAU + .4, y0 = lerp(T0, T1, u), y1 = lerp(T0, T1, v), r0 = R(y0), r1 = R(y1), sb = B.sub; B.sub = 1e9; const w = .62, ref = at((a + b) / 2, r0 + w * .5, y0 - .1); B.quad(at(a, r0, y0), at(a, r0 + w, y0), at(b, r1 + w, y1), at(b, r1, y1), M.IRON, V3.add(ref, [0, -1, 0])); B.quad(at(a, r0, y0 - .2), at(a, r0 + w, y0 - .2), at(b, r1 + w, y1 - .2), at(b, r1, y1 - .2), M.IRON, V3.add(ref, [0, 1, 0])); B.quad(at(a, r0 + w, y0 - .2), at(b, r1 + w, y1 - .2), at(b, r1 + w, y1 + .18), at(a, r0 + w, y0 + .18), M.IRON, [0, y0, 0]); B.sub = sb; if (hi && i % 10 === 4) rbox(a, r0 + w, y0 + .36, .1, .24, .1, M.WARM); } }
  // 炮环
  const gun = (a, r, y, s) => { rbox(a, r, y + .22 * s, .95 * s, .5 * s, .95 * s, M.IRON, .72); if (hi) for (const t of [-.2, .2]) radial(a, () => { strut([r + .3 * s, y + .3 * s, t * s], [r + 1.75 * s, y + .62 * s, t * s], .07 * s, M.BRASS); }); };
  for (const [y, n] of [[14.4, 8], [4.8, 8]]) { if (lod === 2) continue; const r = R(y); B.lathe([[r, y - .8], [r + .8, y - .15], [r + 1.1, y], [r + 1.1, y + .2], [r + .95, y + .22], [r, y + .22]], seg, M.IRON); for (let k = 0; k < n; k++) gun((k + .5) / n * TAU, r + .55, y + .22, .62); }

  // 八角棱堡：星形要塞是整艘船的“灯塔基座”
  const NP = 8, star = (ro, ri, y) => Array.from({ length: NP * 2 }, (_, k) => at(k / (NP * 2) * TAU, k % 2 ? ri : ro, y));
  const layers = lod === 2 ? [[4.6, 4.6, -5.4], [12.8, 8.2, -7.6], [12.8, 8.2, -10.2], [6.6, 6.0, -14.6]] : [[4.6, 4.5, -5.0], [6.4, 5.8, -5.5, M.HULL], [6.9, 6.2, -6.4, M.HULL], [12.5, 8.1, -7.5, M.HULL], [13.1, 8.5, -7.9, M.HULL], [13.1, 8.5, -9.0, M.HULL], [12.3, 8.0, -9.25, M.IRON], [12.3, 8.0, -9.75, M.WARM], [13.0, 8.4, -10.0, M.IRON], [12.6, 8.2, -10.9, M.RED], [9.4, 7.2, -12.8, M.HULL], [7.0, 6.4, -14.8, M.IRON]];
  { const sb = B.sub; if (hi) B.sub = 2.2; const rg = layers.map(l => star(l[0], l[1], l[2])); for (let i = 0; i + 1 < rg.length; i++) B.loft([rg[i], rg[i + 1]], layers[i + 1][3] === undefined ? M.HULL : layers[i + 1][3]); B.sub = sb; }
  if (lod < 2) for (let k = 0; k < NP * 2; k++) { // 胸墙与垛口
    const f = q => at(q / (NP * 2) * TAU, q % 2 ? 8.35 : 12.95, -7.75), a = f(k), b = f(k + 1), n = hi ? 7 : 3; for (let i = 0; i < n; i++) { const p = V3.lerp(a, b, (i + .12) / n), q = V3.lerp(a, b, (i + .72) / n), h = [0, .62, 0], c = V3.mul(V3.norm([-(p[0] + q[0]), 0, -(p[2] + q[2])]), .34), sb = B.sub, ref = V3.add(V3.lerp(p, q, .5), V3.add(V3.mul(h, .5), V3.mul(c, .5))); B.sub = 1e9; const P0 = [p, q, V3.add(q, h), V3.add(p, h)], P1 = P0.map(v => V3.add(v, c)); B.quad(...P0, M.HULL, ref); B.quad(...P1, M.HULL, ref); B.quad(P0[3], P0[2], P1[2], P1[3], M.HULL, ref); B.quad(P0[0], P0[3], P1[3], P1[0], M.HULL, ref); B.quad(P0[1], P0[2], P1[2], P1[1], M.HULL, ref); B.sub = sb; } }
  if (lod < 2) for (let k = 0; k < NP; k++) { gun(k / NP * TAU, 11.0, -7.25, hi ? 1.05 : 1.2); if (hi) { gun((k + .5) / NP * TAU, 7.2, -6.6, .8); const a = k / NP * TAU; rbox(a, 8.4, -6.55, 1.5, .9, 1.1, M.HULL, .8); rbox(a, 8.4, -5.95, .9, .5, .7, M.IRON, .8); } }
  if (hi) { const Q = rng(41); for (let k = 0; k < 70; k++) { const a = Q() * TAU, r = 5.2 + Q() * 2.6, y = lerp(-5.4, -6.9, (r - 5.2) / 2.6); rbox(a, r, y, .3 + Q() * .6, .3 + Q() * .8, .3 + Q() * .7, Q() < .6 ? M.HULL : M.IRON, .85); } }

  // 飞扶壁：从棱堡尖角收向龙骨
  if (lod < 2) for (let k = 0; k < NP; k++) radial(k / NP * TAU, () => { const c = [[11.6, -11.3], [9.4, -14.2], [7.7, -17.6], [6.4, -21.6], [5.5, -26]], w = [.55, .5, .46, .42, .34]; for (let i = 0; i + 1 < c.length; i++) { const [a, b] = [c[i], c[i + 1]], h = 1.15 - i * .12, sb = B.sub; B.sub = 1e9; const q = [[a[0], a[1]], [b[0], b[1]], [b[0] - h * .8, b[1] + h * .5], [a[0] - h * .8, a[1] + h * .1]], ref = [(a[0] + b[0]) / 2 - h * .4, (a[1] + b[1]) / 2, 0]; for (const s of [-1, 1]) B.quad([...q[0], s * w[i]], [...q[1], s * w[i + 1]], [...q[2], s * w[i + 1]], [...q[3], s * w[i]], M.IRON, ref); B.quad([...q[0], -w[i]], [...q[0], w[i]], [...q[1], w[i + 1]], [...q[1], -w[i + 1]], M.IRON, ref); B.quad([...q[3], -w[i]], [...q[3], w[i]], [...q[2], w[i + 1]], [...q[2], -w[i + 1]], M.IRON, ref); B.sub = sb; } if (hi) for (const u of [.25, .55, .8]) { const y = lerp(-13.5, -25, u), r = lerp(9.3, 5.6, Math.pow(u, .75)); strut([r - .6, y, 0], [5.2, y + 1.5, 0], .13, M.BRASS); } });

  // 龙骨
  const kr = y => lerp(5.9, 3.5, smooth(-14.5, -31, y)), keel = []; for (let y = -14.6; y > -31.1; y -= lod === 2 ? 8 : 2.35) keel.push([kr(y), y]); keel.push([3.45, -31.6]);
  down(keel, lod === 2 ? 8 : hi ? 24 : 12, M.IRON, { flat: true });
  if (hi) { for (let k = 0; k < 16; k++) { const a = (k + .5) / 16 * TAU; for (let i = 0; i + 1 < keel.length; i++) strut(at(a, keel[i][0] + .06, keel[i][1]), at(a, keel[i + 1][0] + .06, keel[i + 1][1]), .13, k % 4 ? M.IRON : M.COPPER); } for (const y of [-17.5, -20.5, -23.5, -26.2]) { const r = kr(y); B.lathe([[r + .05, y - .3], [r + .42, y - .2], [r + .42, y + .2], [r + .05, y + .3]], 32, y === -23.5 ? M.BRASS : M.HULL); } const Q = rng(77); for (let k = 0; k < 110; k++) { const y = -15.5 - Q() * 14, r = kr(y); rbox(Q() * TAU, r + .08, y, .25 + Q() * .45, .3 + Q() * 1.3, .25 + Q() * .6, Q() < .7 ? M.IRON : M.HULL, .85); } }
  // 主引擎与六台副引擎
  const bell = (x, z, y, s, n) => { const p = [[1.0, 0], [.72, -.8], [1.02, -2.2], [1.34, -4.2]].map((q, i) => [q[0] * s, q[1] * s, i === 3 ? M.BRASS : M.IRON]); const o = { c: [x, y, z] }; down(p, n, M.IRON, o); if (lod < 2) { B.lathe([[1.25 * s, -4.15 * s], [.9 * s, -2.2 * s], [.52 * s, -.9 * s]], n, M.NOZZLE, { ...o, inner: true }); B.lathe([[1.25 * s, -4.2 * s], [1.44 * s, -4.2 * s], [1.44 * s, -3.95 * s], [1.3 * s, -3.9 * s]], n, M.BRASS, o); } const c = [x, y - 1.1 * s, z], N = lod === 2 ? 6 : n; for (let k = 0; k < N; k++) B.tri(c, V3.add(c, at(k / N * TAU, .9 * s, -1.2 * s)), V3.add(c, at((k + 1) / N * TAU, .9 * s, -1.2 * s)), M.NOZZLE); };
  bell(0, 0, -31, 2.0, hi ? 32 : lod === 1 ? 14 : 8); if (lod < 2) for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * TAU; bell(Math.cos(a) * 3.9, Math.sin(a) * 3.9, -29.6, .78, hi ? 18 : 8); }

  // 四支锚爪：立着是锚，起锚后向后翻折成枪尾
  const CL = [[3.4, -27.4, 2.2, .95], [7.6, -28.0, 2.05, .9], [12.2, -26.4, 1.8, .8], [16.4, -23.0, 1.5, .68], [19.6, -18.2, 1.15, .54], [21.6, -12.6, .75, .38], [22.6, -6.6, .05, .05]];
  for (let k = 0; k < 4; k++) {
    B.part = 20 + k; radial((k + .5) / 4 * TAU, () => {
      const sb = B.sub; if (!hi) B.sub = 1e9; const pts = lod === 2 ? [CL[0], CL[2], CL[4], CL[6]] : CL;
      const rg = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], P = (h, z) => [p[0] + n[0] * h, p[1] + n[1] * h, z]; return [P(p[2], 0), P(p[2] * .42, p[3]), P(-p[2] * .42, p[3]), P(-p[2], 0), P(-p[2] * .42, -p[3]), P(p[2] * .42, -p[3])]; });
      for (let i = 0; i + 1 < rg.length; i++) B.loft([rg[i], rg[i + 1]], i >= rg.length - 2 ? M.RED : M.IRON);
      // 锚掌：菱形铲刃
      const T = [23.0, -5.4], C = [21.0, -14.6], Bt = [17.6, -21.0], hw = 3.7, ed = .5, L = [C[0], C[1], hw], Rr = [C[0], C[1], -hw], tp = [...T, 0], bt = [...Bt, 0], ou = [C[0] + ed, C[1] - .2, 0], inn = [C[0] - ed, C[1] + .2, 0], ctr = [C[0], C[1], 0];
      for (const mid of [ou, inn]) for (const [a, b] of [[tp, L], [L, bt], [bt, Rr], [Rr, tp]]) { const n = V3.cross(V3.sub(b, a), V3.sub(mid, a)), o = V3.sub(mid, ctr); if (V3.dot(n, o) >= 0) B.tri(a, b, mid, M.RED); else B.tri(b, a, mid, M.RED); }
      if (lod < 2) for (const [a, b] of [[tp, L], [L, bt], [bt, Rr], [Rr, tp]]) strut(a, b, .13, M.HULL);
      if (hi) { for (let i = 1; i < 5; i++) { const p = CL[i], q = CL[i + 1]; for (const s of [-1, 1]) strut([p[0], p[1], s * (p[3] + .06)], [q[0], q[1], s * (q[3] + .05)], .12, M.BRASS); } B.cyl([4.0, -27.5, 0], 2, 1.5, 1.5, 2.9, 20, M.BRASS, M.IRON, M.IRON); }
      B.sub = sb;
    });
  }
  B.part = 0;

  // 瞭望廊
  B.lathe(lod === 2 ? [[2.75, 23.2], [5.6, 25.4], [5.6, 26.05], [2.6, 26.05]] : [[2.75, 22.6], [3.2, 23.8], [4.9, 25.0], [5.75, 25.25], [5.9, 25.45], [5.9, 25.8], [5.7, 26.05], [2.6, 26.05]], seg, M.IRON);
  if (hi) { for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; strut(at(a, 3.0, 22.7), at(a, 5.5, 25.2), .1, M.BRASS); rbox(a, 5.78, 26.2, .15, .34, .8, M.IRON); } for (const h of [26.13, 26.18]) B.lathe([[5.53, h - .004], [5.545, h - .004], [5.545, h + .004], [5.53, h + .004]], 96, M.BRASS); for (let k = 0; k < 192; k++) { const a = k / 192 * TAU; strut(at(a, 5.537, 26.05), at(a, 5.537, 26.18), .004, M.BRASS); } }
  // 灯室：基座、菱格窗棂、上檐
  B.lathe([[2.95, 26.05], [2.95, 27.1], [3.3, 27.25], [3.3, 27.6], [2.4, 27.6]], seg, M.IRON);
  if (lod < 2) { const n = hi ? 12 : 8, w = hi ? .055 : .08, y0 = 27.6, y1 = 34.1, r = 3.18; for (let k = 0; k < n; k++) { const a = k / n * TAU, d = TAU / n; strut(at(a, r, y0), at(a, r, y1), w * 1.5, M.IRON); if (hi) for (let j = 0; j < 3; j++) { const ya = lerp(y0, y1, j / 3), yb = lerp(y0, y1, (j + 1) / 3); strut(at(a, r, ya), at(a + d, r, yb), w * .7, M.BRASS); strut(at(a + d, r, ya), at(a, r, yb), w * .7, M.BRASS); } } }
  B.lathe([[2.6, 34.0], [3.55, 34.05], [3.75, 34.25], [3.75, 34.6], [3.4, 34.75]], seg, M.IRON);
  // 主灯：六面菲涅尔透镜，每面一枚牛眼、十余道棱环
  B.part = 1;
  if (hi) {
    const RD = 2.32, HW = TAU / 12 - .035, HH = 2.75, sb = B.sub; B.sub = 1e9;
    for (let k = 0; k < 6; k++) {
      const a0 = k / 6 * TAU, P = (u, v, h) => at(a0 + u / RD, RD + h, LAMP_Y + v), lim = HW * RD, inside = (u, v) => Math.abs(u) <= lim && Math.abs(v) <= HH;
      const N = 40, clampUV = (r, t) => { const u = Math.cos(t) * r, v = Math.sin(t) * r; return [clamp(u, -lim, lim), clamp(v, -HH, HH)]; };
      B.aux = k;
      for (let i = 0; i < 13; i++) { // 棱环：内缘高、外缘低的锯齿断面
        const r0 = i ? .42 + (i - 1) * .222 : 0, r1 = .42 + i * .222, h0 = i ? .17 : .20, h1 = i ? .03 : .06;
        if (i === 0) { const hh = s => h1 + (h0 - h1) * Math.sqrt(Math.max(0, 1 - s * s / (r1 * r1))); for (let j = 0; j < N; j++) for (let q = 0; q < 4; q++) { const s0 = q / 4 * r1, s1 = (q + 1) / 4 * r1, t0 = j / N * TAU, t1 = (j + 1) / N * TAU; B.quad(P(...clampUV(s0, t0), hh(s0)), P(...clampUV(s0, t1), hh(s0)), P(...clampUV(s1, t1), hh(s1)), P(...clampUV(s1, t0), hh(s1)), M.LENS, [0, LAMP_Y, 0]); } continue; }
        for (let j = 0; j < N; j++) { const t0 = j / N * TAU, t1 = (j + 1) / N * TAU, m = (t0 + t1) / 2; if (!inside(Math.cos(m) * r0, Math.sin(m) * r0)) continue; const a = clampUV(r0, t0), b = clampUV(r0, t1), c = clampUV(r1, t1), d = clampUV(r1, t0); B.quad(P(...a, h0), P(...b, h0), P(...c, h1), P(...d, h1), M.LENS, [0, LAMP_Y, 0]); B.quad(P(...a, 0), P(...b, 0), P(...b, h0), P(...a, h0), M.LENS, [0, LAMP_Y, 0]); }
      }
      B.aux = 0; const e = a0 + TAU / 12; strut(at(e, RD + .1, LAMP_Y - HH - .1), at(e, RD + .1, LAMP_Y + HH + .1), .075, M.BRASS);
    }
    for (const y of [LAMP_Y - HH - .12, LAMP_Y + HH + .12]) B.lathe([[RD - .15, y - .12], [RD + .26, y - .12], [RD + .26, y + .12], [RD - .15, y + .12]], 48, M.BRASS);
    B.sub = sb;
  } else B.lathe([[2.0, LAMP_Y - 3.0], [2.35, LAMP_Y - 2.4], [2.35, LAMP_Y + 2.4], [2.0, LAMP_Y + 3.0]], lod === 1 ? 12 : 8, M.LENS);
  B.part = 0;
  if (hi) { const s = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI; s.push([Math.cos(a) * .62, LAMP_Y + Math.sin(a) * .9]); } B.lathe(s, 20, M.LAMP); B.lathe([[.3, 27.6], [.22, 29.6]], 12, M.BRASS); }

  // 塔冠：六片花瓣合拢是尖顶，张开是枪口
  const dome = [[3.45, 34.7], [3.30, 35.6], [2.82, 37.2], [2.05, 39.6], [1.22, 42.6], [.58, 46.0], [.06, 51]];
  if (lod === 2) B.lathe([dome[0], dome[3], dome[6]], 6, M.IRON, { flat: true });
  else for (let k = 0; k < 6; k++) {
    B.part = 10 + k; const a = k / 6 * TAU, h = TAU / 12 * .975;
    B.lathe(dome.map(p => [p[0], p[1], p[1] > 42 ? M.RED : M.IRON]), hi ? 6 : 2, M.IRON, { a0: a - h, a1: a + h });
    B.lathe(dome.map(p => [Math.max(.02, p[0] - .2), p[1]]), hi ? 6 : 2, M.BRASS, { a0: a - h, a1: a + h, inner: true });
    for (let i = 0; i + 1 < dome.length; i++) { const p = dome[i], q = dome[i + 1]; for (const s of [-h, h]) B.quad(at(a + s, p[0], p[1]), at(a + s, Math.max(.02, p[0] - .2), p[1]), at(a + s, Math.max(.02, q[0] - .2), q[1]), at(a + s, q[0], q[1]), M.BRASS, at(a, p[0], p[1])); if (hi) strut(at(a, p[0] + .02, p[1]), at(a, q[0] + .02, q[1]), .09, M.BRASS); }
  }
  B.part = 0;
  // 横桁与长旗
  if (lod < 2) for (const s of [0, 1]) {
    const a = s * Math.PI + TAU / 8, p0 = at(a, 5.2, 25.3), p1 = at(a, 12.5, 27.2); strut(p0, p1, hi ? .12 : .16, M.IRON); if (hi) { strut(at(a, 5.4, 22.4), at(a, 9.8, 26.4), .06, M.BRASS); strut(p1, V3.add(p1, [0, 1.6, 0]), .07, M.BRASS); }
    // 旗面由顶点着色器展开：aP=挂点，aN=(侧, 0, 0)，aux=沿旗长 0..1
    const n = hi ? 40 : 16; for (let i = 0; i < n; i++) { const u = i / n, v = (i + 1) / n, V = (side, w) => B.v.push(p1[0], p1[1] + .8, p1[2], side, 0, 0, M.CLOTH, 1, 30 + s, w); V(-1, u); V(1, u); V(1, v); V(-1, u); V(1, v); V(-1, v); }
  }
  const out = B.done();
  if (lod === 2) return out;
  const cloth = []; for (let i = 0; i < out.length; i += 10) if (out[i + 6] === M.CLOTH) cloth.push(i);
  bakeAO(out, hi ? .42 : .9, hi ? 26 : 14, 9); for (const i of cloth) out[i + 7] = 1;
  return out;
}

// ───── 夜蛾：part 50/51 = 左右翅，由顶点着色器扇动 ─────
// 2000 单位外的僚舰：只剩剪影与日标
function buildLightshipFar() {
  const M = MAT, B = new Builder(1e9), n = 6; let q = [[.06, 51, M.RED], [1.22, 42.6, M.IRON], [3.45, 34.7, M.IRON], [2.4, 33.6, M.LENS], [2.4, 28, M.IRON], [5.8, 26, M.IRON], [2.8, 23, M.HULL], [3.1, 14, M.HULL], [3.7, 4, M.HULL], [4.7, -5.4, M.HULL], [12.6, -7.7, M.WARM], [12.4, -10.2, M.IRON], [6.4, -14.8, M.IRON], [3.5, -31, M.IRON], [2.6, -39.4]];
  for (let i = 0; i + 1 < q.length; i++) B.lathe([[q[i + 1][0], q[i + 1][1]], [q[i][0], q[i][1]]], q[i][2] === M.HULL ? 8 : n, q[i][2]);
  for (let k = 0; k < 4; k++) { B.part = 20 + k; const a = (k + .5) / 4 * TAU, P = (r, y, t) => [Math.cos(a) * r - Math.sin(a) * t, y, Math.sin(a) * r + Math.cos(a) * t], ref = P(0, -14, 0); B.quad(P(3.4, -29.4, 0), P(12, -27, 0), P(12.4, -24.6, 0), P(3.4, -25.4, 0), M.IRON, P(6, -27, 5)); B.quad(P(12, -27, 0), P(18.6, -19.6, 0), P(17.4, -18.6, 0), P(12, -24.6, 0), M.IRON, P(14, -22, 5)); B.quad(P(23, -5.4, 0), P(21, -14.6, 3.7), P(17.6, -21, 0), P(21, -14.6, -3.7), M.RED, ref); B.quad(P(23, -5.4, 0), P(21, -14.6, 3.7), P(17.6, -21, 0), P(21, -14.6, -3.7), M.RED, P(40, -14, 0)); }
  return B.done();
}
// 夜蛾：近处用带弧线翼缘与尾突的精细翅，远处用几片三角；aux = 从翅根(0)到翼缘(1)
const WING_R = [[-90, .24], [-80, .62], [-73, 1.02], [-68, 1.24], [-62, 1.02], [-54, .90], [-42, .87], [-28, .84], [-14, .74], [-5, .60], [3, .70], [12, .94], [22, 1.14], [31, 1.33], [36, 1.38], [42, 1.20], [50, .86], [60, .50], [72, .28]];
function buildMoth(hi = true) {
  const B = new Builder(), W = MAT.MOTH;
  const rad = d => { for (let i = 0; i + 1 < WING_R.length; i++) { const [a, r] = WING_R[i], [b, q] = WING_R[i + 1]; if (d <= b) { const u = (d - a) / (b - a), v = u * u * (3 - 2 * u); return lerp(r, q, v) * (1 + .018 * Math.sin(d * .9)); } } return .28; };
  for (const s of [1, -1]) {
    const part = s > 0 ? 50 : 51, NA = hi ? 36 : 9, NR = hi ? 4 : 1, V = (d, u) => { const a = d * Math.PI / 180, r = rad(d) * u, x = Math.cos(a) * r + .05, z = -Math.sin(a) * r + .02; return [x * s, .055 * Math.sin(Math.min(1, x) * 2.4) * (1 - .4 * u), z, 0, 1, 0, W, 1, part, u]; };
    for (let k = 0; k < NA; k++) { const d0 = lerp(-90, 72, k / NA), d1 = lerp(-90, 72, (k + 1) / NA); for (let i = 0; i < NR; i++) { const u0 = i / NR, u1 = (i + 1) / NR, a = V(d0, u0), b = V(d1, u0), c = V(d1, u1), d = V(d0, u1); if (i) B.v.push(...a, ...b, ...c); B.v.push(...a, ...c, ...d); } }
  }
  B.part = 0; B.aux = 0; const m = hi ? 7 : 4; B.octa([0, .03, -.40], [0, .02, -.10], .10, W, m, .5); B.octa([0, .02, -.16], [0, -.01, .52], .088, W, m, .3); B.octa([0, .03, -.52], [0, .03, -.36], .062, W, m, .5);
  if (hi) for (const s of [-1, 1]) { const A = [0, 1, 2, 3, 4, 5].map(k => [s * (.03 + k * .062 + k * k * .006), .05 + .02 * Math.sin(k), -.48 - k * .075 + k * k * .006]); for (let k = 0; k < 5; k++) { const a = A[k], b = A[k + 1], w = .030 * (1 - k / 6); B.v.push(a[0], a[1], a[2] - w, 0, 1, 0, W, 1, 0, .5, a[0], a[1], a[2] + w, 0, 1, 0, W, 1, 0, .5, b[0], b[1], b[2], 0, 1, 0, W, 1, 0, .5); } }
  return B.done();
}
// 海鸟：黎明之后，光里飞的不再是夜蛾
function buildBird() {
  const B = new Builder(), W = MAT.BIRD;
  for (const s of [1, -1]) { B.part = s > 0 ? 50 : 51; const P = (x, z) => [x * s, 0, z]; B.tri(P(.03, -.12), P(.55, -.20), P(.5, .02), W); B.tri(P(.03, -.12), P(.5, .02), P(.03, .12), W); B.tri(P(.55, -.20), P(1.25, .05), P(.5, .02), W); }
  B.part = 0; B.octa([0, 0, -.4], [0, .02, .42], .075, W, 5, .35); return B.done();
}
// 蚀的外壳碎片 / 透镜碎片
function buildShell() { const B = new Builder(), Q = rng(9), n = 8, a = [], b = [], c = []; for (let k = 0; k < n; k++) { const t = (k + (Q() - .5) * .6) / n * TAU, r = .55 + Q() * .6, X = Math.cos(t) * r, Z = Math.sin(t) * r; a.push([X, .16 + Q() * .10, Z]); b.push([X * 1.06, -.02 + Q() * .06, Z * 1.06]); c.push([X * .80, -.20 - Q() * .16, Z * .80]); } B.loft([c, b, a], MAT.SHELL, MAT.SHELL, MAT.SHELL); return B.done(); }
function buildGlass() { const B = new Builder(), P = [[-.9, -.10], [-.25, .52], [.55, .34], [.95, -.22], [.10, -.46]]; B.loft([P.map(([x, z]) => [x * .92, -.05, z * .92]), P.map(([x, z]) => [x, .05, z])], MAT.GLASS, MAT.GLASS, MAT.GLASS); return B.done(); }

// ───── 云海里的孤峰：坠落的灯塔最后立在这里 ─────
function buildRock() {
  const B = new Builder(), v3 = (() => { const h = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }; return (x, y, z) => { const i = [Math.floor(x), Math.floor(y), Math.floor(z)], f = [x - i[0], y - i[1], z - i[2]].map(t => t * t * (3 - 2 * t)); let r = 0; for (let k = 0; k < 8; k++) { const a = k & 1, b = k >> 1 & 1, c = k >> 2; r += h(i[0] + a, i[1] + b, i[2] + c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]); } return r; }; })();
  const NA = 150, NR = 80, P = [];
  for (let i = 0; i <= NR; i++) { const u = i / NR, r = 2 + 330 * u * u * 1.0 + 26 * u, row = []; for (let k = 0; k < NA; k++) { const a = k / NA * TAU, x = Math.cos(a), z = Math.sin(a); let rg = 0, am = 1, fr = 2.1; for (let o = 0; o < 5; o++) { rg += am * (1 - Math.abs(v3(x * fr + 7, r * .012 * fr + o * 9, z * fr + 3) * 2 - 1)); am *= .52; fr *= 2.07; } rg /= 2.0; const sh = 1 + .34 * Math.sin(a * 3 + 1.2) * u + .22 * Math.sin(a * 5 + .4) * u, rr = r * sh * (1 + (rg - .55) * .55 * smooth(0, .12, u)); const y = 12 - Math.pow(r, .86) * 1.95 * (1 + .10 * Math.sin(a * 2 + 2)) + (rg - .5) * 46 * smooth(.02, .30, u); row.push([x * rr, y, z * rr]); } P.push(row); }
  const N = P.map((row, i) => row.map((p, k) => { const a = P[Math.max(0, i - 1)][k], b = P[Math.min(NR, i + 1)][k], c = row[(k + NA - 1) % NA], d = row[(k + 1) % NA]; let n = V3.norm(V3.cross(V3.sub(d, c), V3.sub(b, a))); return n[1] < 0 ? V3.mul(n, -1) : n; }));
  for (let i = 0; i < NR; i++) for (let k = 0; k < NA; k++) { const q = (k + 1) % NA; B.triN(P[i][k], P[i][q], P[i + 1][q], N[i][k], N[i][q], N[i + 1][q], MAT.ROCK); B.triN(P[i][k], P[i + 1][q], P[i + 1][k], N[i][k], N[i + 1][q], N[i + 1][k], MAT.ROCK); }
  return B.done();
}
