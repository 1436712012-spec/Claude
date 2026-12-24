// Scene 3: a grand-design spiral.
#pragma once
#include "util.h"

struct GalaxyScene {
  Mapped<float> p; Mapped<uint8_t> c, s; View view; float ang = 0, fall = 0, gain = 1, time = 0, dim = 1;
  void load_() { p.open("gal_p.f32"); c.open("gal_c.u8"); s.open("gal_s.u8"); }
  // fall: 1 = matter still raining in from far out, 0 = settled disc
  void begin(float t, float ang_, float fall_, const View& v) { time = t; ang = ang_; fall = fall_; view = v; }
  INL void eval(int i, Grain& g) const {
    V3 q(load(p + i), load(p + N + i), load(p + 2 * (size_t)N + i)); I id = iota(i);
    F r = fsqrt(q.x * q.x + q.z * q.z);
    // inner material leads, the rim trails: differential rotation without winding the arms up
    F a = F(ang) - F(2.6f * fall) / (r + F(0.42f));
    F sn, cs; sincos(a, sn, cs);
    F k = F(1.f) + F(fall) * (F(0.55f) + F(0.5f) * rnd(id, 41));
    V3 w((q.x * cs - q.z * sn) * k, q.y + F(fall) * (rnd(id, 42) - F(0.5f)) * F(1.1f) * (F(0.35f) + r), (q.x * sn + q.z * cs) * k);
    g.p = toView(view, w);
    F u = rnd(id, 1), tw = rnd(id, 2);
    F star = F(0.5f) + F(1.1f) * u * u + sel(tw > F(0.9990f), F(45.f), F(0.f)) + sel(tw > F(0.99990f), F(420.f), F(0.f));
    V3 col(load_u8(c + i), load_u8(c + N + i), load_u8(c + 2 * (size_t)N + i));
    g.c = col * (star * F(2.f / 255 * 5.2e-7f * gain));
    g.sig = load_u8(s + i) * F(4.f / 255) * F(1.f - fall) + F(0.02f);
    g.occ = 0.f; g.lit = 0.f; g.rad = 0.0007f;
  }
};
