// Scene 6: a seed of light on the pillar grows into a flowering tree. Nothing is hidden: what has not grown yet
// is packed in the growing tips, which is why they burn.
#pragma once
#include "scene_mount.h"

struct TreeScene {
  enum { BRANCH = 14, FLOWER, PETAL, MOTE };
  MountScene m; View view; float time = 0; int nodes = 0, blooms = 0;
  float g0 = 53.6f, g1 = 58.6f, gust = 61.6f; v3 root;                 // growth window, and when the wind arrives
  std::vector<float> nd, fl;                                            // node: x y z radius arc parent; flower: node axis size wait tint seed
  std::vector<float> nx, ny, nz, nr, ax, ay, az, bx, by, bz, on;       // displayed nodes, radius, two side axes, grown?
  std::vector<float> fx, fy, fz, fax, fay, faz, fux, fuy, fuz, fs, fo, fb;
  static constexpr int KP = 7000; std::vector<float> px, py, pz, pu[3], pv[3], ps, pg;

  static std::vector<float> slurp(const char* f) { Mapped<float> q; q.open(f); return std::vector<float>(q.p, q.p + q.n); }
  void load_() {
    m.load_("tr"); nd = slurp("tr_nodes.f32"); fl = slurp("tr_flowers.f32"); nodes = (int)nd.size() / 6; blooms = (int)fl.size() / 8; root = {nd[0], nd[1], nd[2]};
    for (auto* v : {&nx, &ny, &nz, &nr, &ax, &ay, &az, &bx, &by, &bz, &on}) v->assign(nodes + 16, 0);
    for (auto* v : {&fx, &fy, &fz, &fax, &fay, &faz, &fux, &fuy, &fuz, &fs, &fo, &fb}) v->assign(blooms + 16, 0);
    for (auto* v : {&px, &py, &pz, &pu[0], &pu[1], &pu[2], &pv[0], &pv[1], &pv[2], &ps, &pg}) v->assign(KP + 16, 0);
  }
  static float h1(int i, int k) { float x = std::sin(i * 12.9898f + k * 78.233f) * 43758.5453f; return x - std::floor(x); }
  static void basis(v3 n, v3& a, v3& b) { a = norm(cross(std::fabs(n.y) < 0.9f ? v3{0, 1, 0} : v3{1, 0, 0}, n)); b = cross(n, a); }
  float grown(float t) const { float x = satf((t - g0) / (g1 - g0)); return 1.03f * (x * x * (3 - 2 * x) * 0.55f + x * 0.45f); }

  void begin(float t, const View& v, float moonEl) {
    time = t; view = v; m.begin(t, v, moonEl); const float G = grown(t), w = 0.5f + 0.5f * ss(gust - 1.f, gust + 1.f, t);
    auto P = [&](int j) { return v3{nd[j * 6], nd[j * 6 + 1], nd[j * 6 + 2]}; };
    for (int j = 0; j < nodes; j++) {
      int p = (int)nd[j * 6 + 5]; float b = nd[j * 6 + 4], r = nd[j * 6 + 3]; v3 q;
      if (j == 0 || b <= G) {
        q = P(j); float h = std::max(0.f, q.y - root.y), a = b * b;      // the wind bends thin wood more than thick
        q.x += a * w * (0.012f * std::sin(t * 1.1f + q.y * 3) + 0.004f * std::sin(t * 2.9f + q.x * 9)); q.z += a * w * 0.008f * std::sin(t * 1.4f + q.x * 4); q.y += a * w * 0.005f * std::sin(t * 1.9f + q.x * 5) - 0 * h;
        on[j] = 1; nr[j] = r * (1 - std::exp(-(G - b) * 7.f)) + 0.0006f;
      } else {
        float bp = nd[p * 6 + 4]; v3 a{nx[p], ny[p], nz[p]};
        q = bp > G ? a : a + (P(j) - P(p)) * ((G - bp) / std::max(1e-5f, b - bp)); on[j] = 0; nr[j] = 0.0006f;
      }
      nx[j] = q.x; ny[j] = q.y; nz[j] = q.z;
      v3 d = j == 0 ? v3{0, 1, 0} : P(j) - P(p), a, c; basis(norm(d), a, c); ax[j] = a.x; ay[j] = a.y; az[j] = a.z; bx[j] = c.x; by[j] = c.y; bz[j] = c.z;
    }
    auto openAt = [&](int f) { int j = (int)fl[f * 8]; float b = nd[j * 6 + 4], lo = g0, hi = g1; for (int k = 0; k < 14; k++) { float mid = (lo + hi) / 2; (grown(mid) < b ? lo : hi) = mid; }
      return hi + 0.35f + 1.9f * fl[f * 8 + 5] + 0.5f * std::sin(nd[j * 6] * 5.f); };
    static std::vector<float> op; if (op.empty()) { op.resize(blooms); for (int f = 0; f < blooms; f++) op[f] = openAt(f); }
    for (int f = 0; f < blooms; f++) {
      const float* q = &fl[f * 8]; int j = (int)q[0]; v3 d{q[1], q[2], q[3]}; float o = ss(op[f], op[f] + 1.25f, t), wb = 0.10f * w * std::sin(t * 2.2f + f);
      d = norm(d + v3{wb, 0, wb * 0.5f}); v3 a, b; basis(d, a, b); float r = q[7] * 6.28318f; v3 u = a * std::cos(r) + b * std::sin(r);
      fx[f] = nx[j] + d.x * nr[j]; fy[f] = ny[j] + d.y * nr[j]; fz[f] = nz[j] + d.z * nr[j]; fax[f] = d.x; fay[f] = d.y; faz[f] = d.z; fux[f] = u.x; fuy[f] = u.y; fuz[f] = u.z;
      fo[f] = o * (1 + 0.05f * std::sin(t * 2 + f * 1.7f)); fs[f] = q[4] * (0.34f + 0.66f * ss(op[f] - 0.5f, op[f] + 1.1f, t)); fb[f] = on[j];
    }
    for (int k = 0; k < KP; k++) {                                       // loose petals: each leaves its flower at its own moment
      int f = (int)(h1(k, 1) * blooms) % blooms; float a = h1(k, 2), tb = std::max(op[f] + 1.3f, lerp(58.8f, 66.5f, a * a * 0.3f + a * 0.7f)); float u = t - tb;
      v3 c{fx[f], fy[f], fz[f]}; float o0 = fo[f]; pg[k] = u > 0 ? 1.f : o0; ps[k] = 0.0125f * (0.8f + 0.5f * h1(k, 3)); float go = std::max(0.f, u);
      float gs = std::max(0.f, t - std::max(gust, tb)), wx = -0.16f * go - 0.10f * gs * gs, wz = -0.13f * go * h1(k, 4) - 0.17f * gs * gs * (0.4f + h1(k, 5)), wy = -0.085f * (go - 0.6f * (1 - std::exp(-go / 0.6f))) + 0.055f * gs * gs * (h1(k, 6) - 0.25f);
      float ph = h1(k, 7) * 6.28f, fr = 2.1f + 1.4f * h1(k, 8); float am = 0.035f * (1 - std::exp(-go * 1.5f));
      c = c + v3{wx * (0.6f + 0.8f * h1(k, 9)) + am * std::sin(fr * go + ph), wy, wz + am * std::cos(fr * 0.8f * go + ph)}; px[k] = c.x; py[k] = c.y; pz[k] = c.z;
      float t1 = ph + go * fr, t2 = ph * 2.1f + go * (1.3f + 1.6f * h1(k, 10)); v3 n = norm(v3{std::sin(t1) * std::cos(t2), std::cos(t1) + 0.2f, std::sin(t1) * std::sin(t2) - 0.3f}), A, B; basis(n, A, B);
      pu[0][k] = A.x; pu[1][k] = A.y; pu[2][k] = A.z; pv[0][k] = B.x; pv[1][k] = B.y; pv[2][k] = B.z;
    }
  }
  static INL V3 G3(const std::vector<float>& a, const std::vector<float>& b, const std::vector<float>& c, I k) { return V3(gather(a.data(), k), gather(b.data(), k), gather(c.data(), k)); }

  INL void eval(int i, Grain& g) const {
    const SeaScene& w = m.w; I id = iota(i), ty = load_u8i(w.k + i); M tr = I(13) < ty;
    if (any(~tr)) m.eval(i, g); else { g.p = V3(0.f); g.c = V3(0.f); g.occ = g.lit = g.sig = 0.f; g.rad = 0.002f; }
    if (!any(tr)) return;
    V3 A(load(w.a + i), load(w.a + N + i), load(w.a + 2 * (size_t)N + i)), c = m.rgb(i), W(0.f), col(0.f); F S = load(m.s + i), occ = 0.f, rad = 0.0005f;
    F q0 = load_u8(w.n + i), q1 = load_u8(w.n + N + i), q2 = load_u8(w.n + 2 * (size_t)N + i);
    V3 cam = splat(view.p), mdir = splat(w.moonDir), mcol(1.0f, 0.86f, 0.62f), key = splat(norm(v3{-0.62f, 0.52f, -0.58f}));
    // jitter ball for grains still waiting in a tip
    F jz = rnd(id, 81) * F(2.f) - F(1.f), ja = rnd(id, 82) * F(6.28318f), jr = fsqrt(F(1.f) - jz * jz), js, jc; sincos(ja, js, jc); V3 J(jr * jc, jz, jr * js); F jl = rnd(id, 83); jl = jl * jl;
    float G = grown(time), seedR = lerp(0.034f, 0.0032f, ss(0.0f, 0.30f, G)); V3 spark = V3(1.0f, 0.70f, 0.34f) * F(3.4e-8f);
    M q = ty == I(BRANCH);
    if (any(q)) {
      I k = toi(A.x + F(0.01f)); k = imin(imax(k, 0), m_()); I p = toi(gatherS(k)); p = imax(p, 0);
      V3 a = G3(nx, ny, nz, p), b = G3(nx, ny, nz, k); F r = mix(gather(nr.data(), p), gather(nr.data(), k), A.y), o = gather(on.data(), k), sn, cs; sincos(A.z, sn, cs);
      V3 n = G3(ax, ay, az, k) * cs + G3(bx, by, bz, k) * sn, P = mix(a, b, A.y) + n * (r * (F(1.f) + (q0 - F(128.f)) * F(0.22f / 100)));
      V3 v = norm(cam - P); F nv = dot(n, v), nvp = fmax(nv, 0.f), rim = F(1.f) - nvp; rim = rim * rim; rim = rim * rim;
      V3 L = c * (fmax(dot(n, key) * F(0.8f) + F(0.2f), 0.f) * F(1.1f) + F(0.10f)) + mcol * (rim * sat(dot(n, mdir) + F(0.5f)) * F(0.55f));
      M un = o < F(0.5f); W = sel(q, sel(un, b + J * (jl * F(seedR)), P), W); col = sel(q, sel(un, spark, L * (S * nvp)), col); occ = sel(q, sel(un, F(0.f), F(1.f)), occ);
    }
    q = ty == I(FLOWER);
    if (any(q)) {
      I k = toi(A.x + F(0.01f)); k = imin(imax(k, 0), blooms - 1); V3 C = G3(fx, fy, fz, k), X = G3(fax, fay, faz, k), U = G3(fux, fuy, fuz, k), Vv = cross(X, U); F s = gather(fs.data(), k), o = gather(fo.data(), k), b = gather(fb.data(), k);
      F u = A.y, v = A.z, az_ = q0 * F(6.28318f / 255), sn, cs; I part = toi(q1); M pe = part == I(0), st = part == I(1);
      F jt = (q2 - F(128.f)) * F(1.f / 128); az_ = sel(st, q2 * F(6.28318f / 255), az_ + jt * F(0.05f)); sincos(az_, sn, cs); V3 R = U * cs + Vv * sn, Tn = Vv * cs - U * sn;
      F th = sel(pe, mix(F(0.10f) + F(0.35f) * u, F(1.02f) + F(0.42f) * u, o), sel(st, mix(F(0.05f), F(0.62f) + F(0.25f) * jt, o), F(2.4f))), ts, tc; sincos(th, ts, tc);
      F wd = F(0.60f) * fpow(fmax(u, 1e-3f), 0.62f) * fsqrt(fmax(F(1.05f) - u * u * F(0.86f), 0.f)) * mix(F(0.55f), F(1.f), o); F ln = sel(pe, u, sel(st, u * F(0.52f), u * F(0.20f)));
      V3 D = X * tc + R * ts, P = C + (D * ln + Tn * sel(pe, v * wd, v * F(0.02f)) + X * sel(pe, v * v * F(0.14f) * u, F(0.f))) * s;
      V3 n = X * ts - R * tc + Tn * (v * F(-0.35f)); n = norm(sel(pe, n, D)); V3 vv = norm(cam - P); F nv = fabsf_(dot(n, vv)), nm = dot(n, mdir), nk = dot(n, key), sd = sel(dot(n, vv) < F(0.f), F(-1.f), F(1.f));
      F front = fmax(nk * sd * F(0.7f) + F(0.3f), 0.f), back = fabsf_(nm) * F(0.55f) + F(0.45f), dep = F(1.f) - F(0.50f) * sat((P.z - F(root.z) + F(0.10f)) * F(3.2f));
      V3 L = c * (front * F(0.75f) + F(0.10f)) + c * mcol * (back * F(1.05f)); L = L * dep * (F(0.38f) + F(0.28f) * rndk(k)); L = mix(V3(dot(L, V3(0.2126f, 0.7152f, 0.0722f))), L, F(1.22f)); L = V3(fmax(L.x, 0.f), fmax(L.y, 0.f), fmax(L.z, 0.f)); L = sel(st, V3(1.0f, 0.60f, 0.16f) * (F(0.35f) + F(1.5f) * sstep(F(0.86f), F(0.94f), u)), L);
      F area = s * s * F(5 * 0.62f); M un = b < F(0.5f);
      W = sel(q, sel(un, C + J * (jl * F(seedR)), P), W); col = sel(q, sel(un, spark, L * (S * area * (nv * F(0.85f) + F(0.15f)))), col); occ = sel(q, sel(un | st, F(0.f), F(1.f)), occ); rad = sel(q, sel(un, F(0.0005f), fmax(fsqrt(S * area) * F(0.90f), 0.0005f)), rad);
    }
    q = ty == I(PETAL);
    if (any(q)) {
      I k = toi(A.x + F(0.01f)); k = imin(imax(k, 0), KP - 1); V3 C = G3(px, py, pz, k), U = G3(pu[0], pu[1], pu[2], k), Vv = G3(pv[0], pv[1], pv[2], k), n = cross(U, Vv); F s = gather(ps.data(), k) * F(1.5f), gg = gather(pg.data(), k), u = A.y, v = A.z;
      F wd = F(0.60f) * fpow(fmax(u, 1e-3f), 0.62f) * fsqrt(fmax(F(1.05f) - u * u * F(0.86f), 0.f)); V3 P = C + (U * (u - F(0.5f)) + Vv * (v * wd) + n * (v * v * F(0.16f) + sq(u - F(0.5f)) * F(0.25f))) * (s * (F(0.25f) + F(0.75f) * sat(gg)));
      V3 vv = norm(cam - P); F nv = fabsf_(dot(n, vv)); V3 L = c * F(0.30f) + c * mcol * (fabsf_(dot(n, mdir)) * F(0.85f) + F(0.18f)); M un = gg < F(0.02f);
      W = sel(q, sel(un, C + J * (jl * F(seedR)), P), W); col = sel(q, sel(un, spark, L * (S * s * s * F(0.62f) * (nv * F(0.85f) + F(0.15f)))), col); occ = sel(q, sel(gg > F(0.98f), F(0.8f), F(0.f)), occ);
    }
    q = ty == I(MOTE);
    if (any(q)) {
      F ap = F(ss(0.5f, 0.95f, G)), t = F(time); V3 P(F(root.x) + (A.x - F(0.5f)) * F(2.6f) + fsin(t * F(0.5f) + A.y * F(30.f)) * F(0.05f), F(root.y) + fract(A.y + t * F(0.016f)) * F(1.7f) - F(0.25f), F(root.z) + (A.z - F(0.55f)) * F(2.4f));
      F tw = fsin(t * (F(1.2f) + A.x * F(2.f)) + A.z * F(50.f)) * F(0.5f) + F(0.5f); F big = sel(rnd(id, 84) > F(0.985f), F(1.f), F(0.012f));
      W = sel(q, mix(splat(root) + J * (jl * F(seedR)), P, ap), W); col = sel(q, c * (big * tw * tw * F(1.6e-5f) * ap) + spark * (F(1.f) - ap), col);
    }
    V3 vp = toView(view, W); g.p = sel(tr, vp, g.p); g.c = sel(tr, col, g.c); g.occ = sel(tr, occ, g.occ); g.lit = sel(tr, F(0.f), g.lit); g.sig = sel(tr, F(0.f), g.sig); g.rad = sel(tr, rad, g.rad);
  }
  static INL F rndk(I k) { return rnd(k, 90); }
  INL I m_() const { return I(nodes - 1); }
  INL F gatherS(I k) const { return gather(nd.data() + 5, k * I(6)); }
};
