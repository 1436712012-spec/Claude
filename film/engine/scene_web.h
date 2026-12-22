// Scene 1-2: the RGB cube, one grain per displayable colour, then gravity.
#pragma once
#include "util.h"

struct WebScene {
  static constexpr int S = 28;
  Mapped<uint8_t> id[3]; std::vector<Mapped<int16_t>> d; std::vector<Mapped<uint8_t>> rho;
  View view; float tau = -1; int s0 = 0; float w[4]; float amp = 1, rw[2]; float time = 0; float cosmic = 0, pulse = 0;
  Ramp pal{{0.00f, {0.010f, 0.016f, 0.060f}}, {0.16f, {0.030f, 0.035f, 0.190f}}, {0.32f, {0.150f, 0.050f, 0.420f}},
           {0.48f, {0.550f, 0.110f, 0.400f}}, {0.64f, {1.000f, 0.330f, 0.150f}}, {0.80f, {1.000f, 0.640f, 0.280f}}, {1.00f, {1.000f, 0.900f, 0.700f}}};

  void load_() {
    id[0].open("id_r.u8"); id[1].open("id_g.u8"); id[2].open("id_b.u8");
    d.resize(S); rho.resize(S); char b[32];
    for (int i = 0; i < S; i++) { snprintf(b, 32, "web_d%02d.i16", i); d[i].open(b); snprintf(b, 32, "web_r%02d.u8", i); rho[i].open(b); }
  }
  // tau: -1 = perfect lattice, 0 = first snapshot, S-1 = present day
  void begin(float t, float tau_, float cosmic_, const View& v) {
    time = t; view = v; tau = tau_; cosmic = cosmic_;
    float x = std::max(0.f, std::min(tau, S - 1.001f)); s0 = (int)x; float f = x - s0, f2 = f * f, f3 = f2 * f;
    amp = tau < 0 ? satf(1 + tau) : 1; if (tau < 0) { f = f2 = f3 = 0; }
    w[0] = 0.5f * (-f3 + 2 * f2 - f); w[1] = 0.5f * (3 * f3 - 5 * f2 + 2); w[2] = 0.5f * (-3 * f3 + 4 * f2 + f); w[3] = 0.5f * (f3 - f2);
    rw[0] = 1 - f; rw[1] = f;
  }
  INL V3 site(int i) const { return V3(load_u8(id[0] + i), load_u8(id[1] + i), load_u8(id[2] + i)); }
  // The colour a grain was born with.
  INL V3 birth(int i) const { V3 q = site(i) * F(1.f / 255); return V3(q.x * q.x * (q.x * F(0.2f) + F(0.8f)), q.y * q.y * (q.y * F(0.2f) + F(0.8f)), q.z * q.z * (q.z * F(0.2f) + F(0.8f))); }
  INL V3 pos(int i) const {
    V3 q = (site(i) + V3(0.5f)) * F(2.f / 256) - V3(1.f), e(0.f);
    if (amp > 0) {
      for (int k = 0; k < 4; k++) {
        const int16_t* p = d[std::clamp(s0 + k - 1, 0, S - 1)] + 0; F ww = F(w[k]);
        e.x += load_i16(p + i) * ww; e.y += load_i16(p + N + i) * ww; e.z += load_i16(p + 2 * (size_t)N + i) * ww;
      }
      q = q + e * F(amp * 2 * 0.40f / 32767);
    }
    return q;
  }
  INL void eval(int i, Grain& g) const {
    I id_ = iota(i); V3 q = pos(i);
    g.p = toView(view, q);
    V3 born = birth(i);
    F r = (load_u8(rho[s0] + i) * F(rw[0]) + load_u8(rho[std::min(s0 + 1, S - 1)] + i) * F(rw[1])) * F(1.f / 255);
    F tw = rnd(id_, 1);
    F spark = F(0.55f) + F(0.9f) * tw * tw + sel(rnd(id_, 2) > F(0.9985f), F(26.f), F(0.f));
    V3 lat = (born + V3(0.004f)) * F(9.0e-7f);
    F x = sat((r - F(0.10f)) * F(1.35f));
    V3 c = pal.at(x);
    // grains keep a trace of their birth colour, so the web still remembers the cube
    F bl = born.x * F(0.2126f) + born.y * F(0.7152f) + born.z * F(0.0722f) + F(0.05f);
    c = mix(c, c * (born * (F(1.f) / bl)), F(0.30f));
    V3 web = c * (spark * F(7.5e-7f) * (F(0.35f) + F(1.9f) * x));
    g.c = mix(lat, web, F(cosmic));
    g.occ = 0.f; g.lit = 0.f; g.sig = 0.f; g.rad = 0.0009f;
  }
};
