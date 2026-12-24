// Scene 7: the eye. Macro lens, one iris radius = 1 unit, z points away from the viewer.
#pragma once
#include "util.h"

struct EyeScene {
  enum { IRIS, SCLERA, UPPER, LOWER, LASHU, LASHL, WET, CATCH, COSMOS, DRIFT };
  Mapped<float> a, s; Mapped<uint8_t> c, k; const Mapped<uint8_t>* ids = nullptr; View view;
  float time = 0, open = 0, pupil = 0.4f, pure = 0, gx = 0, gy = 0, key = 1, glint = 1, cosmos = 1, title = 0;
  static constexpr float R = 2.05f, TILT = 0.070f; static constexpr int NU = 250, NL = 84;
  struct LashSet { float rx[272], ry[272], rz[272], dx[272], dy[272], dz[272], cx[272], cy[272], cz[272], len[272], th[272]; } up, lo;
  float cg, sg, cp, sp;

  void load_() { a.open("eye_a.f32"); s.open("eye_s.f32"); c.open("eye_c.u8"); k.open("eye_k.u8"); }

  // ---- lids ------------------------------------------------------------------------------------
  static INL F arch(F q, float p, float e) { return fpow(fmax(F(1.f) - fpow(fabsf_(q) + F(1e-4f), F(p)), 1e-5f), F(e)); }
  static INL F sx(F x, float shift) { F q = x * F(1 / 2.55f); return q + F(shift) * fmax(F(1.f) - q * q, 0.f); }
  static INL F yUp(F x) { return x * F(TILT) + F(0.84f) * arch(sx(x, 0.07f), 2.0f, 0.62f); }
  static INL F yLo(F x) { return x * F(TILT) - F(0.95f) * arch(sx(x, -0.10f), 2.5f, 0.86f); }
  INL F margin(F x) const { return mix(yLo(x) + F(0.012f), yUp(x), F(open)); }
  INL F crease(F x) const { F q = x * F(1 / 2.55f); return mix(x * F(TILT) + F(0.16f) + F(0.98f) * arch(sx(x, 0.05f), 2.0f, 0.62f), yUp(x) + F(0.10f) + F(0.27f) * fexp(-q * q * F(1.6f)), F(open)); }
  // Resting depth of the skin: the eyeball pushes out, brow bone and cheek rise, everything else falls away.
  static INL F skinZ(F x, F y) {
    F br = y - F(3.1f) - x * F(0.10f), ck = y + F(2.9f);
    return F(1.05f) - F(1.33f) * fexp(-(x * x * F(1 / (2 * 1.95f * 1.95f)) + sq(y - F(0.05f)) * F(1 / (2 * 1.40f * 1.40f)))) - F(0.45f) * fexp(-br * br * F(1 / 0.72f)) - F(0.22f) * fexp(-ck * ck * F(1 / 0.81f));
  }
  INL V3 upperP(F x, F w) const {
    F m = margin(x), cr = crease(x), y0 = mix(m, cr, w), q = fmax(w - F(1.f), 0.f), y1 = cr + q * (F(3.5f) - cr), y = sel(w < F(1.f), y0, y1);
    F z = skinZ(x, y) + F(0.075f) * fexp(w * F(-16.f)); z = z - sel(w < F(1.f), F(0.f), F(0.105f) * F(open) * fexp(q * F(-7.f)) * (F(1.f) - fexp(q * F(-60.f)))) + F(0.055f) * F(open) * fexp(-sq((w - F(1.f)) * F(9.f)));
    return V3(x, y, z);
  }
  INL V3 lowerP(F x, F w) const {
    F m = yLo(x), y = m - w * (F(3.4f) + m), d = m - y; F z = skinZ(x, y) + F(0.060f) * fexp(d * F(-22.f)) - F(0.060f) * fexp(-sq((d - F(0.24f)) * F(5.5f))) + F(0.030f) * fexp(-sq((d - F(0.52f)) * F(8.f)));
    return V3(x, y, z);
  }
  // The eyeball turns behind the lids.
  INL V3 turn(V3 p) const { p.z = p.z - F(R); F x = p.x * F(cg) + p.z * F(sg), z = p.z * F(cg) - p.x * F(sg); F y = p.y * F(cp) - z * F(sp); z = z * F(cp) + p.y * F(sp); return V3(x, y, z + F(R)); }

  static float h1(int i, int q) { float x = std::sin(i * 12.9898f + q * 78.233f) * 43758.5453f; return x - std::floor(x); }
  void begin(float t, const View& v) {
    time = t; view = v; cg = std::cos(gx); sg = std::sin(gx); cp = std::cos(gy); sp = std::sin(gy);
    auto one = [&](F f) { alignas(64) float q[16]; store(q, f); return q[0]; };
    float tr = 0.012f * std::sin(t * 1.3f);
    for (int i = 0; i < NU; i++) {                       // lashes lean together in small clumps, so tips cross and gather
      float u = (i + h1(i, 1) * 1.6f) / NU, x = lerp(-2.22f, 2.46f, u), row = h1(i, 2); int cl = (int)(u * 46); float cx_ = lerp(-2.22f, 2.46f, (cl + 0.5f) / 46), pull = (cx_ - x) * 1.9f, f = (x - 0.05f) / 2.3f, j = h1(i, 3) - 0.5f, j2 = h1(cl, 7) - 0.5f; V3 r = upperP(F(x), F(0.008f + 0.034f * row));
      v3 dc = norm(v3{f * 0.62f + 0.12f * j + 0.10f * j2 + pull * 0.5f, -0.74f, -0.60f}), dn = norm(v3{f * 0.42f + 0.10f * j + pull * 0.4f, -0.06f + 0.10f * row, -1.0f}), d = norm(lerp(dc, dn, open));
      v3 cc = {f * 0.45f + 0.16f * j2 + pull * 0.6f, 0.34f + 0.10f * j, -0.14f}, cn = {f * 1.10f + 0.22f * j2 + 0.16f * j + pull, 0.86f + 0.14f * h1(cl, 8) + tr, 0.30f}, cu = lerp(cc, cn, open);
      up.rx[i] = one(r.x); up.ry[i] = one(r.y); up.rz[i] = one(r.z) - 0.012f; up.dx[i] = d.x; up.dy[i] = d.y; up.dz[i] = d.z; up.cx[i] = cu.x; up.cy[i] = cu.y; up.cz[i] = cu.z;
      up.len[i] = (0.46f + 0.44f * ss(-2.0f, 1.7f, x) - 0.16f * ss(1.9f, 2.5f, x)) * (0.58f + 0.50f * h1(i, 5)) * (0.86f + 0.22f * h1(cl, 9)); up.th[i] = 0.0086f * (0.75f + 0.5f * h1(i, 6));
    }
    for (int i = 0; i < NL; i++) {
      float u = (i + h1(i, 11) * 1.6f) / NL, x = lerp(-1.75f, 2.35f, u), f = (x - 0.1f) / 2.2f; int cl = (int)(u * 22); float pull = (lerp(-1.75f, 2.35f, (cl + 0.5f) / 22) - x) * 1.6f, j = h1(i, 13) - 0.5f; V3 r = lowerP(F(x), F(0.010f + 0.010f * h1(i, 12))); v3 d = norm(v3{f * 0.50f + 0.20f * j + pull, -0.42f, -0.78f});
      lo.rx[i] = one(r.x); lo.ry[i] = one(r.y); lo.rz[i] = one(r.z) - 0.010f; lo.dx[i] = d.x; lo.dy[i] = d.y; lo.dz[i] = d.z; lo.cx[i] = f * 0.62f + 0.3f * j; lo.cy[i] = -0.42f; lo.cz[i] = 0.30f;
      lo.len[i] = (0.20f + 0.15f * ss(-1.5f, 1.6f, x)) * (0.5f + 0.8f * h1(i, 14)); lo.th[i] = 0.0052f;
    }
  }
  INL V3 birth(int i) const { V3 q(load_u8(ids[0] + i), load_u8(ids[1] + i), load_u8(ids[2] + i)); q = q * F(1.f / 255); return q * q; }

  INL void skin(I id, V3 A, F S, bool upper, V3& P, V3& L, F& ar) const {
    F x = A.x, w = A.y; P = upper ? upperP(x, w) : lowerP(x, w);
    V3 px = (upper ? upperP(x + F(0.012f), w) : lowerP(x + F(0.012f), w)) - P, pw = (upper ? upperP(x, w + F(0.004f)) : lowerP(x, w + F(0.004f))) - P;
    V3 cr = cross(px, pw); F l = len(cr); ar = l * F(1 / (0.012f * 0.004f)) * S; V3 n = cr * (F(1.f) / fmax(l, 1e-9f)); n = sel(n.z > F(0.f), -n, n);
    // pores and the fine lattice of skin lines, fixed to the skin so they fold with it
    V3 q(x * F(1.f), w * (upper ? F(1.25f) : F(3.0f)), F(upper ? 3.f : 7.f)); F p1 = pnoise(V3(q.x * F(34.f), q.y * F(30.f), q.z)), p2 = pnoise(V3(q.x * F(34.f) + F(9.f), q.y * F(30.f), q.z + F(4.f))), pr = vnoise(V3(q.x * F(52.f), q.y * F(48.f), q.z)), ln_ = pnoise(V3(q.x * F(7.f), q.y * F(46.f), q.z + F(8.f)));
    n = norm(n + V3(p1 * F(0.085f), p2 * F(0.085f) + ln_ * F(0.022f), F(0.f)));
    V3 vd = norm(splat(view.p) - P), kl = splat(norm(v3{-0.52f, 0.60f, -0.74f})), rl = splat(norm(v3{0.85f, 0.18f, -0.20f})); F nl = dot(n, kl), wr = sat((nl + F(0.22f)) * F(1 / 1.22f)), nv = fmax(dot(n, vd), 0.f);
    F bl = fbm(V3(q.x * F(1.7f), q.y * F(1.9f), q.z), 3); V3 alb = V3(0.86f, 0.69f, 0.63f) * (F(1.f) + bl * F(0.16f)) * (F(1.f) - pr * pr * F(0.08f));
    F d = upper ? fmax(P.y - margin(x), 0.f) : fmax(yLo(x) - P.y, 0.f), out = sstep(F(-0.8f), F(2.5f), x);
    // stage make-up: rouge washed outward from the lashes, deepest in the fold and at the outer corner
    F sh = upper ? fexp(-sq(d * (F(0.62f) - F(0.26f) * out))) * (F(0.66f) + F(0.34f) * out) + fexp(-sq((w - F(1.f)) * F(6.f))) * F(0.26f) : fexp(-sq(d * (F(1.20f) - F(0.62f) * out))) * (F(0.30f) + F(0.62f) * out); sh = sat(sh * (F(1.f) + bl * F(0.5f)));
    F dp = upper ? fexp(d * F(-3.4f)) * F(0.75f) : fexp(d * F(-7.f)) * F(0.5f);
    alb = mix(alb, V3(0.80f, 0.115f, 0.190f), sh * F(0.90f)); alb = mix(alb, V3(0.30f, 0.018f, 0.055f), dp * (F(0.55f) + F(0.45f) * out));
    F ln2 = upper ? F(0.030f) + F(0.050f) * sstep(F(-1.5f), F(2.2f), x) : F(0.012f) + F(0.022f) * sstep(F(0.f), F(2.3f), x); F ink = sstep(ln2 * F(1.25f), ln2 * F(0.8f), d);
    if (upper) { F wy = x * F(TILT) + F(0.42f) * fpow(fmax(x - F(2.05f), 1e-4f), 1.25f), wt = F(0.075f) * sstep(F(3.15f), F(2.3f), x) * sstep(F(1.9f), F(2.3f), x); ink = fmax(ink, sstep(wt, wt * F(0.6f), fabsf_(P.y - wy - F(0.02f)))); }
    alb = mix(alb, V3(0.006f, 0.004f, 0.005f), ink);
    F ao = upper ? F(1.f) - F(0.80f * open + 0.20f) * fexp(-sq((w - F(1.f)) * F(26.f))) - F(0.30f) * fexp(d * F(-22.f)) : F(1.f) - F(0.40f) * fexp(d * F(-24.f)) - F(0.12f) * fexp(-sq((d - F(0.52f)) * F(9.f)));
    V3 hv = norm(kl + vd); F nh = fmax(dot(n, hv), 0.f), sp1 = nh * nh; sp1 = sp1 * sp1; sp1 = sp1 * sp1; sp1 = sp1 * sp1; F sp2 = sp1 * sp1;
    F rr = fmax(dot(n, rl), 0.f), term = fexp(-sq(nl * F(4.5f)));
    L = alb * (V3(1.0f, 0.86f, 0.70f) * (wr * wr * F(1.15f)) + V3(0.17f, 0.18f, 0.27f) * F(0.55f) + V3(0.30f, 0.42f, 0.75f) * (rr * rr * F(0.34f))) + V3(0.20f, 0.035f, 0.018f) * (term * F(0.10f)) + V3(1.f, 0.90f, 0.82f) * (sp2 * F(0.13f) + sp1 * F(0.045f)) * (F(0.5f) + pr) * (F(1.f) - ink * F(0.6f));
    L = L * fmax(ao, 0.05f);
    // the gold leaf of the mountains, worn as eyeshadow
    F tw = rnd(id, 91), fl = fsin(tw * F(900.f) + P.x * F(31.f) + F(time * 1.3f)); fl = fmax(fl, 0.f); fl = fl * fl; fl = fl * fl; F gd = sel(rnd(id, 92) > F(0.955f), F(1.f), F(0.f)) * sat(dp * F(1.3f) + sh * F(0.35f)) * (F(1.f) - ink) * (fl * F(7.5f) + F(0.25f));
    L = L + V3(1.0f, 0.70f, 0.36f) * (gd * (F(0.25f) + wr));
    F rad2 = P.x * P.x * F(0.92f) + sq(P.y - F(0.1f)) * F(0.62f); L = L * fexp(-rad2 * rad2 * F(1 / 30.f));
    ar = ar * nv;
  }
  INL void lash(const LashSet& q, int n, I id, V3 A, F S, V3& P, V3& L, F& ar, F& rd) const {
    I j = imin(toi(A.x + F(0.01f)), n - 1); F t = A.y; V3 r(gather(q.rx, j), gather(q.ry, j), gather(q.rz, j)), d(gather(q.dx, j), gather(q.dy, j), gather(q.dz, j)), cu(gather(q.cx, j), gather(q.cy, j), gather(q.cz, j)); F l = gather(q.len, j), th = gather(q.th, j) * (F(1.f) - fpow(t, F(1.7f)) * F(0.90f));
    V3 T = norm(d + cu * (t * F(1.3f))); V3 e1 = norm(cross(T, V3(0.f, 0.f, 1.f) + V3(F(0.1f)))), e2 = cross(T, e1); F sn, cs; sincos(A.z, sn, cs); V3 n_ = e1 * cs + e2 * sn; P = r + (d * t + cu * (t * t * F(0.65f))) * l + n_ * th;
    V3 vd = norm(splat(view.p) - P), kl = splat(norm(v3{-0.52f, 0.60f, -0.74f})), h = norm(vd + kl); F th_ = dot(T, h), sp = fsqrt(F(1.f) - th_ * th_); sp = sp * sp; sp = sp * sp; sp = sp * sp; sp = sp * sp; sp = sp * sp; F nv = fmax(dot(n_, vd), 0.f);
    L = V3(0.0060f, 0.0035f, 0.0040f) + V3(0.36f, 0.27f, 0.22f) * (sp * fmax(dot(n_, kl), 0.f) * F(0.42f)) + V3(0.10f, 0.16f, 0.30f) * (sp * F(0.05f)); ar = F(6.28318f) * th * l * S * nv; rd = fsqrt(F(6.28318f) * th * l * S) * F(0.62f);
  }

  INL void eval(int i, Grain& g) const {
    I id = iota(i), ty = load_u8i(k + i); V3 A(load(a + i), load(a + N + i), load(a + 2 * (size_t)N + i)), W(0.f), col(0.f), cc(load_u8(c + i), load_u8(c + N + i), load_u8(c + 2 * (size_t)N + i)); cc = cc * F(1.f / 255); cc = cc * cc;
    F S = load(s + i), occ = 0.f, rad = 0.0008f; V3 cam = splat(view.p); const float lx = -0.36f, ly = 0.42f;
    M q = ty == I(IRIS);
    if (any(q)) {
      F v = A.x, an = A.y * F(6.2831853f), sn, cs; sincos(an, sn, cs); F p = F(pupil), ro = p + (F(1.f) - p) * v;
      V3 o(ro * cs, ro * sn, F(0.30f) - F(0.070f) * (F(1.f) - v) - A.z * F(0.034f)); V3 P = turn(o);
      F lid = margin(P.x) - P.y, shd = F(0.24f) + F(0.76f) * sstep(F(-0.02f), F(0.62f), lid);                         // the lid and its lashes shade the top
      F ca = (cs * F(-lx) + sn * F(-ly)) * ro * F(1.6f); F lt = F(0.42f) + F(0.85f) * sstep(F(-0.75f), F(0.95f), ca);                // light focused by the cornea lands on the far side
      F glow = F(0.85f) + F(0.30f) * pnoise(V3(cs * F(2.2f), sn * F(2.2f), F(time * 0.35f)));
      V3 b = birth(i); F bl = fmax(fmax(b.x, b.y), b.z), cl = cc.x * F(0.35f) + cc.y * F(0.5f) + cc.z * F(0.35f);
      V3 L = mix(cc * F(2.0f), b * (F(1.f) / fmax(bl, 0.08f)) * (cl * F(3.1f)) * (F(1.f) + F(0.6f) * rnd(id, 93)), F(pure));
      W = sel(q, P, W); col = sel(q, L * (lt * shd * glow * F(1.25f * key) * S * ro * (F(1.f) - p) * F(6.2831853f)), col); occ = sel(q, F(1.f), occ);
    }
    q = ty == I(SCLERA);
    if (any(q)) {
      F lo_ = A.x * F(1.50f), la = A.y * F(1.5f), sn, cs, sb, cb; sincos(lo_, sn, cs); sincos(la, sb, cb); V3 n(sn * cb, sb, -cs * cb), P0 = n * F(R) + V3(F(0.f), F(0.f), F(R));
      // the white runs on past the globe into the corners, where the lids hold it: wider and flatter there, unchanged around the iris
      F s2 = sn * sn, wx_ = F(1.f) + F(0.48f) * s2, fz = F(1.f) - F(0.42f) * s2 * s2, dx = cs * (F(1.f) + F(1.44f) * s2), dz = sn * fz - (F(1.f) - cs) * F(1.68f) * s2 * sn * cs, tl = fsqrt(dx * dx + dz * dz) + F(1e-4f); P0.x = P0.x * wx_; P0.z = P0.z * fz; n = norm(V3(dz / tl * cb, sb, -dx / tl * cb));
      F rr = fsqrt(P0.x * P0.x + P0.y * P0.y); V3 P = turn(P0);
      V3 nn = turn(P0 + n) - P; M in = rr < F(0.985f);
      F lid = margin(P.x) - P.y, low = P.y - yLo(P.x), shd = (F(0.16f) + F(0.84f) * sstep(F(-0.02f), F(0.55f), lid)) * (F(0.50f) + F(0.50f) * sstep(F(-0.02f), F(0.28f), low));
      F vx = lo_ * F(5.0f) + pnoise(V3(lo_ * F(3.f), la * F(5.f), F(1.f))) * F(1.2f), vn = F(1.f) - fabsf_(pnoise(V3(vx, la * F(13.f) + pnoise(V3(lo_ * F(9.f), la * F(9.f), F(5.f))) * F(1.1f), F(3.f)))) * F(2.0f); vn = sat(vn); vn = vn * vn; vn = vn * vn; vn = vn * vn; vn = vn * vn;
      F co = sstep(F(1.10f), F(2.45f), fabsf_(P0.x)); V3 alb = mix(V3(0.86f, 0.85f, 0.86f), V3(0.78f, 0.50f, 0.46f), co * F(0.55f)); alb = mix(alb, V3(0.55f, 0.10f, 0.08f), vn * (F(0.14f) + F(0.50f) * co)); alb = alb * (F(0.40f) + F(0.60f) * sstep(F(0.985f), F(1.16f), rr));
      V3 kl = splat(norm(v3{-0.52f, 0.60f, -0.74f})), vd = norm(cam - P), h = norm(kl + vd); F nl = fmax(dot(nn, kl) * F(0.8f) + F(0.2f), 0.f), nh = fmax(dot(nn, h), 0.f); nh = nh * nh; nh = nh * nh; nh = nh * nh; nh = nh * nh; nh = nh * nh; nh = nh * nh;
      V3 L = alb * (V3(1.0f, 0.90f, 0.78f) * (nl * F(0.50f)) + V3(0.10f, 0.14f, 0.21f) * F(0.45f)) * shd + V3(1.f, 0.95f, 0.88f) * (nh * F(0.5f) * shd);
      F nv = fmax(dot(nn, vd), 0.f); W = sel(q, P, W); col = sel(q, sel(in, V3(0.f), L * (S * F(R * R * 1.5f * 1.5f) * cb * tl * nv * F(key))), col); occ = sel(q, sel(in, F(0.f), F(1.f)), occ); rad = sel(q, fmax(fsqrt(S * F(R * R * 1.5f * 1.5f) * cb * tl * nv) * F(1.90f), 0.0008f), rad);
    }
    for (int up_ = 0; up_ < 2; up_++) { q = ty == I(up_ ? UPPER : LOWER); if (!any(q)) continue; V3 P, L; F ar; skin(id, A, S, up_, P, L, ar); W = sel(q, P, W); col = sel(q, L * (ar * F(key)), col); occ = sel(q, F(1.f), occ); rad = sel(q, fmin(fmax(fsqrt(ar) * F(1.70f), 0.0008f), 0.012f), rad); }
    q = ty == I(LASHU); if (any(q)) { V3 P, L; F ar, rd; lash(up, NU, id, A, S, P, L, ar, rd); W = sel(q, P, W); col = sel(q, L * (ar * F(key)), col); occ = sel(q, F(0.75f), occ); rad = sel(q, rd, rad); }
    q = ty == I(LASHL); if (any(q)) { V3 P, L; F ar, rd; lash(lo, NL, id, A, S, P, L, ar, rd); W = sel(q, P, W); col = sel(q, L * (ar * F(key)), col); occ = sel(q, F(0.75f), occ); rad = sel(q, rd, rad); }
    q = ty == I(WET);
    if (any(q)) {                                       // lower lid margin, the tear line on it, and the pink corner
      F x = A.x, w = A.y, cor = sstep(F(-2.12f), F(-2.42f), x); V3 e = lowerP(x, F(0.f)); F zb = F(R) - fsqrt(fmax(F(R * R) - x * x - e.y * e.y, 0.02f)) - F(0.012f); zb = fmin(zb, e.z + F(0.30f));
      F end = sstep(F(2.52f), F(2.05f), x); V3 P(x, e.y + F(0.032f) * w * end + cor * F(0.055f) * fsin(w * F(3.1f)), mix(e.z, zb, w * end)); F tear = fexp(-sq((w - F(0.74f)) * F(9.f))) * (F(0.35f) + F(0.9f) * vnoise(V3(x * F(7.f), F(2.f), F(time * 0.2f)))), lk = sstep(F(2.3f), F(-1.6f), x);
      V3 L = mix(V3(0.40f, 0.155f, 0.130f), V3(0.46f, 0.13f, 0.12f), cor) * F(0.55f) + V3(1.f, 0.93f, 0.85f) * (tear * (F(0.25f) + F(0.95f) * lk) * F(1.5f));
      W = sel(q, P, W); col = sel(q, L * (S * F(0.055f) * F(key)), col); occ = sel(q, F(1.f), occ); rad = sel(q, F(0.0021f), rad);
    }
    q = ty == I(CATCH);
    if (any(q)) {                                       // the first light, reflected
      F x = F(lx) + A.x * F(0.066f), y = F(ly) + A.y * F(0.066f), z = F(1.12f) - fsqrt(F(1.32f * 1.32f) - x * x - y * y); F r = A.x * A.x + A.y * A.y;
      W = sel(q, V3(x + F(gx * 0.30f), y - F(gy * 0.30f), z), W); col = sel(q, V3(1.0f, 0.95f, 0.86f) * (S * F(0.066f * 0.066f) * sq(F(1.f) - F(0.80f) * r) * F(60.f * glint)), col);
    }
    q = ty == I(COSMOS);
    if (any(q)) {
      F an = A.y + F(time * 0.22f), sn, cs; sincos(an, sn, cs); V3 l(A.x * cs, A.z, A.x * sn); float tl = 0.95f, st = std::sin(tl), ct = std::cos(tl);
      V3 P(l.x * F(0.96f) + l.y * F(0.28f), l.y * F(ct) + l.z * F(st), l.z * F(ct) - l.y * F(st) + F(1.75f)); F tw = rnd(id, 94), f = sat(A.x * F(1.8f)); V3 gc = mix(V3(1.f, 0.74f, 0.42f), V3(0.42f, 0.60f, 1.0f), f) * ((F(0.35f) + sel(tw > F(0.985f), F(16.f), F(0.6f))) * F(0.24f * cosmos));
      F tx = ffloor(S * F(1.f / 4096)), ty_ = S - tx * F(4096.f); V3 Q((tx * F(1.f / 4095) - F(0.5f)) * F(0.86f), (ty_ * F(1.f / 4095) - F(0.5f)) * F(0.86f), F(0.28f));
      F e = sat((F(title) - rnd(id, 96) * F(0.45f)) * F(1 / 0.55f)); e = e * e * (F(3.f) - F(2.f) * e); F sw = (F(1.f) - e) * e * F(4.f); V3 M_ = mix(P, Q, e) + V3(fsin(tw * F(40.f) + e * F(5.f)), fcos(tw * F(57.f) + e * F(4.f)), F(0.f)) * (sw * F(0.07f));
      F shine = F(0.62f) + F(0.50f) * vnoise(V3(Q.x * F(9.f) + F(time * 0.5f), Q.y * F(9.f), F(time * 0.3f))); W = sel(q, M_, W); col = sel(q, mix(gc, V3(1.f, 0.88f, 0.66f) * (shine * F(0.21f * 0.74f)), e) * F(1.f / 380000), col);
    }
    q = ty == I(DRIFT);
    if (any(q)) {
      F t = F(time), z = F(-0.35f) - A.z * F(1.5f); V3 P(A.x * F(0.7f) + fsin(t * F(0.31f) + A.z * F(40.f)) * F(0.10f) - t * F(0.012f), fract(A.y * F(0.1667f) + F(0.5f) + t * F(0.010f)) * F(4.f) - F(2.f), z); F tw = rnd(id, 95), big = sel(tw > F(0.9985f), F(1.f), F(0.004f));
      W = sel(q, P, W); col = sel(q, mix(V3(1.f, 0.72f, 0.42f), birth(i), F(0.5f)) * (big * F(2.4e-5f * key)), col);
    }
    g.p = toView(view, W); g.c = col; g.occ = occ; g.lit = 0.f; g.sig = 0.f; g.rad = rad;
  }
};
