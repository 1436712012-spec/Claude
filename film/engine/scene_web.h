// Scenes 1-2. One white light splits into eight, eight times over: 8^8 = 16,777,216 grains,
// one for every colour a screen can show. Then gravity is switched on.
#pragma once
#include "util.h"

struct WebScene {
  static constexpr int S = 28;
  Mapped<uint8_t> id[3]; std::vector<Mapped<int16_t>> d; std::vector<Mapped<uint8_t>> rho;
  View view; float tau = -1; int s0 = 0; float w[4]; float amp = 0, rw[2]; float time = 0, cosmic = 0;
  // split state: for each level k the time its split starts; ripple delay grows with distance from the centre
  float splitT[9]; int kLo = 8, kHi = 8; float fade = 1e9f; float solid = 0, gain = 1, even = 1, voids = 0.20f;
  Ramp pal{{0.00f, {0.012f, 0.020f, 0.070f}}, {0.16f, {0.030f, 0.045f, 0.210f}}, {0.32f, {0.130f, 0.070f, 0.430f}},
           {0.48f, {0.520f, 0.140f, 0.420f}}, {0.64f, {1.000f, 0.380f, 0.180f}}, {0.80f, {1.000f, 0.660f, 0.320f}}, {1.00f, {1.000f, 0.900f, 0.740f}}};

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
  // Levels in play right now, allowing for the ripple.
  void splits(float t, const float* T, float dur, float ripple) {
    kLo = 0; kHi = 0;
    for (int k = 1; k <= 8; k++) { splitT[k] = T[k - 1]; if (t > T[k - 1] + dur + ripple * 1.8f) kLo = k; if (t > T[k - 1]) kHi = k; }
    sDur = dur; sRip = ripple;
  }
  float sDur = 0.5f, sRip = 0.1f;
  static float beta(int k) { static const float b[9] = {0.017f, 0.032f, 0.052f, 0.064f, 0.062f, 0.052f, 0.042f, 0.036f, 0.f}; return b[k]; }
  // Surface brightness of one ball at each level, relative to display white.
  static float hot(int k) { static const float b[9] = {420.f, 60.f, 26.f, 17.f, 14.f, 11.f, 7.0f, 4.0f, 0.f}; return b[k]; }

  INL V3 site(int i) const { return V3(load_u8(id[0] + i), load_u8(id[1] + i), load_u8(id[2] + i)); }
  // The colour a grain was born with, in linear light.
  INL V3 birth(V3 s) const { V3 q = s * F(1.f / 255); return V3(q.x * q.x * (q.x * F(0.2f) + F(0.8f)), q.y * q.y * (q.y * F(0.2f) + F(0.8f)), q.z * q.z * (q.z * F(0.2f) + F(0.8f))); }
  INL V3 birth(int i) const { return birth(site(i)); }

  // Level k: grains huddle in 8^k small balls, each ball one light.
  INL V3 levelPos(V3 s, V3 q, int k) const {
    if (k == 8) return q;
    float n = (float)(1 << (8 - k)), sz = 2.f / (1 << k);
    V3 c((ffloor(s.x * F(1.f / n)) + F(0.5f)) * F(sz) - F(1.f), (ffloor(s.y * F(1.f / n)) + F(0.5f)) * F(sz) - F(1.f), (ffloor(s.z * F(1.f / n)) + F(0.5f)) * F(sz) - F(1.f));
    V3 o = q - c; F m = fmax(fmax(fabsf_(o.x), fabsf_(o.y)), fabsf_(o.z));
    return c + o * (m * rsqrt(fmax(dot(o, o), 1e-12f)) * F(beta(k)));
  }
  static float levelGain(int k) { return k == 8 ? 1.f : hot(k) * beta(k) * beta(k) * (float)(1 << k) / 1.68f; }

  INL V3 pos(int i, F& glow) const {
    V3 s = site(i), q = (s + V3(0.5f)) * F(2.f / 256) - V3(1.f);
    glow = F(levelGain(kLo));
    if (kLo < 8) {
      V3 p = levelPos(s, q, kLo); F r = len(q);
      for (int k = kLo + 1; k <= kHi; k++) {
        F x = sat((F(time - splitT[k]) - r * F(sRip)) * F(1.f / sDur));
        // fast launch, tiny overshoot, soft landing
        F e = F(1.f) - fexp(x * F(-5.5f)) * fcos(x * F(5.2f)); e = mix(e, F(1.f), sstep(F(0.75f), F(1.f), x));
        p = mix(p, levelPos(s, q, k), e);
        F flash = fexp(x * F(-4.0f)) * sstep(F(0.f), F(0.04f), x);
        glow = mix(glow, F(levelGain(k)), sat(x * F(2.5f))) * (F(1.f) + flash * F(1.3f));
      }
      return p;
    }
    if (amp > 0) {
      V3 e(0.f);
      for (int k = 0; k < 4; k++) {
        const int16_t* p = d[std::clamp(s0 + k - 1, 0, S - 1)] + 0; F ww = F(w[k]);
        e.x += load_i16(p + i) * ww; e.y += load_i16(p + N + i) * ww; e.z += load_i16(p + 2 * (size_t)N + i) * ww;
      }
      q = q + e * F(amp * 2 * 0.40f / 32767);
    }
    return q;
  }
  INL void eval(int i, Grain& g) const {
    I id_ = iota(i); F glow; V3 q = pos(i, glow);
    g.p = toView(view, q);
    V3 born = birth(i);
    // near lights are held back and far ones lifted, so the corridors keep their colour front to back
    F depth = fexp(-fmax(g.p.z, 0.f) * F(1.f / fade)) * mix(F(1.f), fpow(fmax(g.p.z, 0.02f) * F(0.8f), F(1.05f)), F(even));
    V3 lat = (born + V3(0.0035f)) * (F(9.0e-7f) * glow * depth);
    if (cosmic > 0) {
      F r = (load_u8(rho[s0] + i) * F(rw[0]) + load_u8(rho[std::min(s0 + 1, S - 1)] + i) * F(rw[1])) * F(14.f / 255);   // log2(1 + density)
      F tw = rnd(id_, 1);
      F spark = F(0.55f) + F(0.9f) * tw * tw + sel(rnd(id_, 2) > F(0.9993f), F(22.f), F(0.f));
      F x = sat((r - F(1.0f)) * F(0.105f));
      F bl = born.x * F(0.2126f) + born.y * F(0.7152f) + born.z * F(0.0722f);
      V3 hue = (born + V3(0.012f)) * (F(1.f) / (F(0.30f) * bl + F(0.70f) * fmax(fmax(born.x, born.y), born.z) + F(0.03f)));
      V3 c = mix(pal.at(x), hue * (F(0.10f) + F(0.75f) * x), F(0.62f));
      // Knots are thousands of times denser than the voids: compress them so filaments carry the picture.
      F lum = (F(voids) + F(1.55f) * sstep(F(1.2f), F(5.0f), r)) * fexp(-fmax(r - F(4.8f), 0.f) * F(0.47f));
      V3 web = c * (spark * lum * F(1.05e-6f * gain));
      g.c = mix(lat, web, F(cosmic));
    } else g.c = lat;
    g.occ = 0.f; g.lit = 0.f; g.sig = F(solid); g.rad = 0.0007f;
  }
};
