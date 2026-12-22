// Scene 5: the same water, now with mountains standing in it. Mineral blue, malachite green, gold line.
#pragma once
#include "scene_sea.h"

struct MountScene {
  enum { MOUNT = 9, GOLD, MIST, PINE, CRANE };
  SeaScene w; Mapped<float> s; View view; float time = 0;
  float front = 99, ink = 1, flock = 0;               // front: how far the uplift has spread from the place where the whale went down
  static constexpr int NC = 14; v3 cp[NC], cf[NC], cu[NC], cr[NC]; float ph[NC], cs[NC];

  void load_(const std::string& pre = "mt") { w.load_(pre); s.open(pre + "_s.f32"); }
  void begin(float t, const View& v, float moonEl) {
    time = t; view = v; w.begin(t, v, moonEl); w.warm = 0; w.calm = 1; w.surge = 0;
    static T3 path{{44.f, {-3.6f, 2.0f, 5.6f}}, {47.f, {-1.9f, 2.55f, 8.4f}}, {50.f, {-0.3f, 3.6f, 11.8f}}, {53.f, {1.6f, 5.0f, 15.5f}}, {56.f, {3.6f, 6.6f, 19.f}}};
    for (int i = 0; i < NC; i++) {
      // a loose skein: the leader, two uneven arms, each bird drifting on its own slow breath
      float arm = i == 0 ? 0 : (i % 2 ? -1.f : 1.f), rk = (float)((i + 1) / 2), j = std::sin(i * 12.9898f) * 43758.5f; j -= std::floor(j);
      float lag = rk * 0.16f + 0.08f * j; v3 p = path.at(t - lag), q = path.at(t - lag + 0.05f); v3 f = norm(q - p), r = norm(cross(v3{0, 1, 0}, f));
      cp[i] = p + r * (arm * rk * 0.30f + 0.12f * (j - 0.5f)) + v3{0, 0.10f * std::sin(t * 0.7f + i * 1.7f) + 0.16f * (j - 0.5f), 0};
      float bank = 0.10f * std::sin(t * 0.6f + i); cf[i] = f; cr[i] = norm(r + v3{0, bank, 0}); cu[i] = cross(f, cr[i]); ph[i] = 6.28318f * (t * (1.02f + 0.10f * j) + j * 1.3f + rk * 0.13f); cs[i] = 0.235f * (0.92f + 0.16f * j);
    }
  }
  INL V3 rgb(int i) const { V3 q(load_u8(w.c + i), load_u8(w.c + N + i), load_u8(w.c + 2 * (size_t)N + i)); q = q * F(1.f / 255); return q * q; }
  INL V3 pick(const v3* a, I k) const { return V3(gather(&a[0].x, k * I(3)), gather(&a[0].y, k * I(3)), gather(&a[0].z, k * I(3))); }

  INL void eval(int i, Grain& g) const {
    I id = iota(i), ty = load_u8i(w.k + i); M land = I(8) < ty;
    if (any(~land)) w.eval(i, g); else { g.p = V3(0.f); g.c = V3(0.f); g.occ = g.lit = g.sig = 0.f; g.rad = 0.002f; }
    if (!any(land)) return;
    V3 A(load(w.a + i), load(w.a + N + i), load(w.a + 2 * (size_t)N + i)), c = rgb(i), W(0.f), col(0.f); F S = load(s + i), occ = 0.f, rad = 0.0016f;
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
      M gd = ty == I(GOLD); F near_ = sstep(F(1.2f), F(5.0f), ds); F tw = rnd(id, 71), gn = fsin(F(time * 1.6f) + tw * F(40.f) + A.x * F(3.f)); gn = fmax(gn, 0.f); gn = gn * gn; gn = gn * gn;
      V3 G = c * ((F(0.55f) + gn * F(2.6f) + sat(nm) * F(1.2f)) * F(ink) * (F(0.30f) + F(0.70f) * near_)); L = sel(gd, G, L); L = L * sel(ty == I(PINE), near_, F(1.f));
      L = mix(L, air, fog * sel(gd, F(0.65f), F(1.f)));
      F ar = sel(ty == I(PINE), F(0.8f), sel(gd, fmax(nvp, 0.25f), nvp + F(0.02f)));
      W = sel(m, p, W); col = sel(m, L * (S * ar), col); occ = sel(ty == I(MOUNT), F(1.f), occ);
    }
    m = ty == I(MIST);
    if (any(m)) {
      F q = A.z, d1 = vnoise(V3(A.x * F(0.55f) + F(time * 0.045f), q * F(0.55f) - F(time * 0.02f), F(time * 0.03f))), d2 = vnoise(V3(A.x * F(1.9f) + F(time * 0.09f), q * F(1.9f), F(time * 0.07f + 9.f)));
      F d = sat((d1 * F(0.70f) + d2 * F(0.30f) - F(0.40f)) * F(3.2f)); V3 p(A.x + F(time - 48.f) * F(0.035f), F(0.03f) + A.y * A.y * (F(0.16f) + F(0.55f) * d), q);
      F dz = p.z - cam.z, az = p.x / fmax(dz, 0.5f) - F(w.moonDir.x / w.moonDir.z), gl = F(0.22f) + fexp(-az * az * F(4.f));
      W = sel(m, p, W); col = sel(m, mix(V3(0.55f, 0.72f, 0.80f), mcol, sat(gl)) * (d * d * gl * S * F(5.5e-7f) * up * sstep(F(0.6f), F(2.4f), dz)), col); rad = sel(m, F(0.007f), rad);
    }
    m = ty == I(CRANE);
    if (any(m) && flock > 0) {
      I q = toi(A.z + F(0.01f)), k = shr(q, 2), pt = q & I(3); k = imin(k, NC - 1); F phs = gather(ph, k), sc = gather(cs, k), au = fabsf_(A.x), sg = sel(A.x < F(0.f), F(-1.f), F(1.f));
      F s1 = fsin(phs), s2 = fsin(phs - F(0.95f)), a1 = s1 * F(0.42f) + F(0.10f), a2 = a1 * F(0.6f) + s2 * F(0.62f) - F(0.10f), sa, ca, sb, cb; sincos(a1, sa, ca); sincos(a2, sb, cb);
      F u1 = fmin(au, 0.45f), u2 = fmax(au - F(0.45f), 0.f), ch = F(0.31f) * (F(1.f) - F(0.42f) * au * au) , sweep = u1 * F(0.16f) - u2 * F(0.34f);
      V3 wing(sg * (u1 * ca + u2 * cb), u1 * sa + u2 * sb + (F(0.25f) - sq(A.y - F(0.4f))) * F(0.10f), F(0.10f) + sweep - A.y * ch);
      F sn, cn; sincos(A.y * F(6.28318f), sn, cn);
      F br = F(0.085f) * fsqrt(fmax(F(1.f) - A.x * A.x, 0.f)); V3 body(cn * br, sn * br - F(0.01f), A.x * F(0.30f));
      F nx = A.x * F(0.5f) + F(0.5f), nr = mix(F(0.034f), F(0.017f), nx) * sel(nx > F(0.86f), F(0.45f), F(1.f)); V3 neck(cn * nr, sn * nr + F(0.04f) * fsin(nx * F(3.0f)) - F(0.005f), F(0.24f) + nx * F(0.56f));
      V3 leg(sel(A.y < F(0.5f), F(-0.022f), F(0.022f)) + (A.y - F(0.5f)) * F(0.006f), F(-0.035f) - nx * F(0.02f), F(-0.24f) - nx * F(0.58f));
      V3 l = sel(pt == I(0), wing, sel(pt == I(1), body, sel(pt == I(2), neck, leg))) * sc;
      V3 p = pick(cp, k) + pick(cr, k) * l.x + pick(cu, k) * l.y + pick(cf, k) * l.z;
      F lit = F(0.55f) + F(0.65f) * sat(s1 * F(0.5f) + F(0.5f)); V3 L = c * (V3(0.50f, 0.62f, 0.78f) * F(0.55f) + mcol * lit);
      W = sel(m, p, W); col = sel(m, L * (S * sc * sc * F(0.80f * flock)), col); occ = sel(m, F(flock), occ); rad = sel(m, F(0.0008f), rad);
    }
    V3 vp = toView(view, W); g.p = sel(land, vp, g.p); g.c = sel(land, col, g.c); g.occ = sel(land, occ, g.occ); g.lit = sel(land, F(0.f), g.lit); g.sig = sel(land, F(0.f), g.sig); g.rad = sel(land, rad, g.rad);
  }
};
