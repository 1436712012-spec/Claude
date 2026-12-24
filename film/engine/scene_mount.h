// Scene 5: the same water, now with mountains standing in it. Mineral blue, malachite green, gold line.
#pragma once
#include "scene_sea.h"

struct MountScene {
  enum { MOUNT = 9, GOLD, MIST, PINE, CRANE };
  SeaScene w; Mapped<float> s; View view; float time = 0;
  float front = 99, ink = 1, flock = 0;               // front: how far the uplift has spread from the place where the whale went down
  static constexpr int NC = 14; v3 cp[NC], cf[NC], cu[NC], cr[NC]; float ph[NC], cs[NC], birdL = 1;

  void load_(const std::string& pre = "mt") { w.load_(pre); s.open(pre + "_s.f32"); }
  void begin(float t, const View& v, float moonEl) {
    time = t; view = v; w.begin(t, v, moonEl); w.warm = 0; w.flow = ss(38.8f, 43.4f, t); w.calm = 1 - 0.45f * w.flow; w.relief = ss(40.5f, 43.8f, t);
    // the skein leads the lens up the river, swings left behind the needle rock, then crosses the full moon side-on
    static T3 path{{42.6f, {-0.14f, 0.93f, 6.64f}}, {43.4f, {-0.44f, 0.95f, 7.00f}}, {44.4f, {-1.01f, 1.07f, 8.01f}}, {45.4f, {-0.60f, 1.40f, 9.35f}}, {46.4f, {0.66f, 1.70f, 10.58f}}, {47.2f, {1.02f, 2.12f, 11.63f}}, {48.0f, {0.20f, 2.91f, 12.96f}}, {48.8f, {-1.74f, 3.73f, 14.16f}}, {49.5f, {-3.11f, 4.11f, 15.10f}}, {50.2f, {-3.16f, 4.17f, 16.02f}}, {50.9f, {-1.86f, 4.20f, 17.16f}}, {51.6f, {0.21f, 4.21f, 17.90f}}, {52.3f, {2.58f, 4.32f, 18.20f}}, {53.2f, {5.78f, 4.88f, 18.11f}}, {54.4f, {10.86f, 7.87f, 19.03f}}};
    birdL = lerp(1.85f, 0.95f, ss(47.6f, 50.2f, t));                                                       // white against the rock, grey silk against the moon
    for (int i = 0; i < NC; i++) {
      // a loose skein: the leader, two uneven arms, each bird drifting on its own slow breath
      float arm = i == 0 ? 0 : (i % 2 ? -1.f : 1.f), rk = (float)((i + 1) / 2), j = std::sin(i * 12.9898f) * 43758.5f; j -= std::floor(j);
      float lag = rk * 0.25f + 0.12f * j; v3 p = path.at(t - lag), q = path.at(t - lag + 0.05f), q2 = path.at(t - lag + 0.45f); v3 f = norm(q - p), r = norm(cross(v3{0, 1, 0}, f));
      cp[i] = p + r * (arm * rk * 0.27f + 0.12f * (j - 0.5f)) + v3{0, 0.09f * std::sin(t * 0.7f + i * 1.7f) + 0.26f * (j - 0.5f) + 0.05f * rk * arm, 0};
      float turn = dot(norm(q2 - q), r), bank = 0.10f * std::sin(t * 0.6f + i) - SeaScene::clamp1(turn * 1.1f, -0.75f, 0.75f); cf[i] = f; cr[i] = norm(r + v3{0, bank, 0}); cu[i] = cross(f, cr[i]); ph[i] = 6.28318f * (t * (0.88f + 0.10f * j) + j * 1.3f + rk * 0.13f); cs[i] = 0.265f * (0.92f + 0.16f * j);
    }
  }
  INL V3 rgb(int i) const { V3 q(load_u8(w.c + i), load_u8(w.c + N + i), load_u8(w.c + 2 * (size_t)N + i)); q = q * F(1.f / 255); return q * q; }
  INL V3 pick(const v3* a, I k) const { return V3(gather(&a[0].x, k * I(3)), gather(&a[0].y, k * I(3)), gather(&a[0].z, k * I(3))); }

  INL void eval(int i, Grain& g) const {
    I id = iota(i), ty = load_u8i(w.k + i); M land = I(8) < ty;
    if (any(~land)) w.eval(i, g); else { g.p = V3(0.f); g.c = V3(0.f); g.occ = g.lit = g.sig = 0.f; g.rad = 0.002f; }
    if (!any(land)) return;
    V3 A(load(w.a + i), load(w.a + N + i), load(w.a + 2 * (size_t)N + i)), c = rgb(i), W(0.f), col(0.f); F S = load(s + i), occ = 0.f, rad = 0.0016f, soft_ = 0.f;
    V3 cam = splat(view.p), mdir = splat(w.moonDir), mcol(1.0f, 0.86f, 0.62f), e(load_u8(w.n + i), load_u8(w.n + N + i), load_u8(w.n + 2 * (size_t)N + i));
    e = norm(e - V3(128.f));
    F up = 1.f; if (front < 90) { F q = sat((F(front) - fsqrt(sq(A.x + F(0.4f)) + sq(A.z - F(SeaScene::WZ)))) * F(1.f / 5.5f)); up = F(1.f) - fexp(q * F(-5.f)) * fcos(q * F(4.6f)); }   // a slight overshoot, then rest
    M m = (ty == I(MOUNT)) | (ty == I(GOLD)) | (ty == I(PINE));
    if (any(m)) {
      V3 p(A.x, A.y * up, A.z), dv = cam - p; F ds = len(dv); V3 v = dv * (F(1.f) / fmax(ds, 1e-3f)); F nv = dot(e, v), nvp = fmax(nv, 0.f);
      F key = fmax(dot(e, splat(norm(v3{-0.62f, 0.52f, -0.58f}))) * F(0.85f) + F(0.15f), 0.f), sk = e.y * F(0.5f) + F(0.5f), nm = dot(e, mdir), rim = F(1.f) - nvp; rim = rim * rim * rim;
      V3 L = c * (key * F(1.05f) + sk * F(0.22f)) + c * mcol * (fmax(nm, 0.f) * F(1.5f)) + mcol * (rim * sat(nm + F(0.35f)) * F(0.16f));
      // feet dissolve into mist, distance turns to pale silk
      F far = F(1.f) - fexp(fmax(ds - F(3.5f), 0.f) * F(-1.f / 20)), foot = fexp(fmax(A.y, 0.f) * F(-1.f) * (F(3.0f) - F(1.9f) * far));
      F az = p.x / fmax(p.z - cam.z, 0.5f) - F(w.moonDir.x / w.moonDir.z), gl = fexp(-az * az * F(5.f));
      V3 air = mix(V3(0.012f, 0.038f, 0.055f), V3(0.20f, 0.20f, 0.155f), gl * F(0.70f));
      F fog = sat(far * F(0.50f) + foot * (F(0.30f) + F(0.65f) * far));
      M gd = ty == I(GOLD); F near_ = sstep(F(0.6f), F(2.6f), ds); F tw = rnd(id, 71), gn = fsin(F(time * 1.6f) + tw * F(40.f) + A.x * F(3.f)); gn = fmax(gn, 0.f); gn = gn * gn; gn = gn * gn;
      V3 G = c * ((F(0.55f) + gn * F(2.6f) + sat(nm) * F(1.2f)) * F(ink) * (F(0.30f) + F(0.70f) * near_)); L = sel(gd, G, L); L = L * sel(ty == I(PINE), near_ * F(0.42f), F(1.f));
      L = mix(L, air, fog * sel(gd, F(0.65f), F(1.f)));
      F ar = sel(ty == I(PINE), F(0.8f), sel(gd, fmax(nvp, 0.25f), nvp + F(0.02f)));
      W = sel(m, p, W); col = sel(m, L * (S * ar), col); occ = sel(ty == I(MOUNT), F(1.f), occ); rad = sel(ty == I(MOUNT), fmax(fsqrt(S * nvp) * F(0.70f), 0.0016f), rad);
    }
    m = ty == I(MIST);
    if (any(m)) {
      F q = A.z, d1 = vnoise(V3(A.x * F(0.55f) + F(time * 0.045f), q * F(0.55f) - F(time * 0.02f), F(time * 0.03f))), d2 = vnoise(V3(A.x * F(1.9f) + F(time * 0.09f), q * F(1.9f), F(time * 0.07f + 9.f)));
      F d = sat((d1 * F(0.70f) + d2 * F(0.30f) - F(0.40f)) * F(3.2f)); V3 p(A.x + F(time - 48.f) * F(0.035f), F(0.03f) + A.y * A.y * (F(0.16f) + F(0.55f) * d), q);
      F dz = p.z - cam.z, az = p.x / fmax(dz, 0.5f) - F(w.moonDir.x / w.moonDir.z), gl = F(0.22f) + fexp(-az * az * F(4.f));
      W = sel(m, p, W); col = sel(m, mix(V3(0.55f, 0.72f, 0.80f), mcol, sat(gl)) * (d * d * gl * S * F(5.5e-7f) * up * sstep(F(3.6f), F(9.0f), dz) * F(1.25f)), col); rad = sel(m, F(0.026f), rad);          // only distance makes mist: close to the lens it would be loose snow
    }
    m = ty == I(CRANE);
    if (any(m) && flock > 0) {
      I q = toi(A.z + F(0.01f)), k = shr(q, 2), pt = q & I(3); k = imin(k, NC - 1); F phs = gather(ph, k), sc = gather(cs, k), au = fabsf_(A.x), sg = sel(A.x < F(0.f), F(-1.f), F(1.f));
      F s1 = fsin(phs), s2 = fsin(phs - F(0.95f)), a1 = s1 * F(0.42f) + F(0.10f), a2 = a1 * F(0.6f) + s2 * F(0.62f) - F(0.10f), sa, ca, sb, cb; sincos(a1, sa, ca); sincos(a2, sb, cb);
      // one smooth curve from shoulder to fingertip; the blade twists against the stroke, so its face can be seen from behind
      F u2 = (au - F(0.42f)) * F(1.f / 0.075f); u2 = (sel(u2 > F(12.f), u2, flog(F(1.f) + fexp(fmin(u2, 12.f))))) * F(0.075f); F u1 = au - u2, ah = au * au * au, ch = F(0.39f) * fsqrt(fmax(F(1.f) - ah * ah * F(0.97f), 0.f)) * (F(1.f) - F(0.22f) * au), sweep = u1 * F(0.16f) - u2 * F(0.40f);      // broad to the wrist, drawn to a point
      F cph = fcos(phs - F(0.35f)), tws = F(0.26f) + cph * (F(0.14f) + F(0.46f) * au), st_, ct_; sincos(tws, st_, ct_); F cy = A.y * ch, fin_ = sat((au - F(0.70f)) * F(3.3f)) * (fract(A.y * F(5.f)) - F(0.5f));
      V3 wing(sg * (u1 * ca + u2 * cb), u1 * sa + u2 * sb + (F(0.25f) - sq(A.y - F(0.4f))) * F(0.12f) * (F(1.f) - au * F(0.6f)) - cy * st_ + fin_ * F(0.035f), F(0.10f) + sweep - cy * ct_);
      F bend_ = sat((au - F(0.25f)) * F(2.5f)), nsa = mix(sa, sb, bend_), nca = mix(ca, cb, bend_); V3 nwing(F(0.f) - sg * nsa, nca * ct_, nca * st_);
      F sn, cn; sincos(A.y * F(6.28318f), sn, cn);
      F tp = F(1.f) - A.x * A.x, br = F(0.070f) * fsqrt(fmax(tp, 0.f)) * (F(1.f) - F(0.25f) * A.x); V3 body(cn * br, sn * br * F(0.88f) - F(0.01f), A.x * F(0.33f));
      F nx = A.x * F(0.5f) + F(0.5f), nr = mix(F(0.034f), F(0.017f), nx) * sel(nx > F(0.86f), F(0.45f), F(1.f)); V3 neck(cn * nr, sn * nr + F(0.04f) * fsin(nx * F(3.0f)) - F(0.005f), F(0.24f) + nx * F(0.56f));
      V3 leg(sel(A.y < F(0.5f), F(-0.022f), F(0.022f)) + (A.y - F(0.5f)) * F(0.006f), F(-0.035f) - nx * F(0.02f), F(-0.24f) - nx * F(0.58f));
      V3 nl = sel(pt == I(0), nwing, V3(cn, sn, A.x * F(0.35f)));
      V3 l = sel(pt == I(0), wing, sel(pt == I(1), body, sel(pt == I(2), neck, leg))) * sc;
      V3 p = pick(cp, k) + pick(cr, k) * l.x + pick(cu, k) * l.y + pick(cf, k) * l.z;
      // the birds condense out of spray: each grain falls into its feather at its own moment
      F r0 = rnd(id, 72) * F(0.55f), fm = sstep(r0, r0 + F(0.45f), F(flock)), un = F(1.f) - fm, ja = rnd(id, 73) * F(6.28318f), js, jc, jl = rnd(id, 74); sincos(ja + un * F(2.5f), js, jc);
      p = p + V3(jc * (F(0.10f) + F(0.55f) * jl), F(-0.32f) * un - F(0.10f) * jl, js * (F(0.10f) + F(0.70f) * jl)) * un; p.y = fmax(p.y, 0.03f);
      // lit by the open sky in front, by the moon through the feathers from behind
      V3 nn = norm(pick(cr, k) * nl.x + pick(cu, k) * nl.y + pick(cf, k) * nl.z), vv = norm(cam - p); F nv = dot(nn, vv); M w_ = pt == I(0); nn = nn * sel(w_ & (nv < F(0.f)), F(-1.f), F(1.f)); nv = fabsf_(nv);
      F kd = fmax(dot(nn, splat(norm(v3{-0.62f, 0.52f, -0.58f}))) * F(0.75f) + F(0.25f), 0.f), thru = fmax(F(0.f) - dot(nn, mdir), 0.f), rm = F(1.f) - nv; rm = rm * rm * rm;
      V3 L = c * V3(0.50f, 0.58f, 0.70f) * ((kd * F(0.80f) + F(0.16f)) * F(birdL)) + c * mcol * sel(w_, thru * (F(0.25f) + F(0.55f) * au) + F(0.10f), F(0.05f)) + mcol * (rm * sat(dot(nn, mdir) + F(0.55f)) * F(0.55f)) * (c + V3(0.06f));
      F ar_ = sel(w_, F(0.62f), sel(pt == I(1), F(0.16f), sel(pt == I(2), F(0.075f), F(0.035f)))) * (nv * F(0.92f) + F(0.08f));             // what each part's grains cover, seen from here
      W = sel(m, p, W); col = sel(m, L * (S * sc * sc * ar_ * F(2.6f) * mix(F(1.5f), F(1.f), fm)), col); occ = sel(m, sstep(F(0.9f), F(1.f), fm), occ); rad = sel(m, F(0.0022f), rad); soft_ = sel(m, F(1.f), soft_);
    }
    V3 vp = toView(view, W); g.p = sel(land, vp, g.p); g.c = sel(land, col, g.c); g.occ = sel(land, occ, g.occ); g.lit = sel(land, soft_, g.lit); g.sig = sel(land, F(0.f), g.sig); g.rad = sel(land, rad, g.rad);
  }
};
