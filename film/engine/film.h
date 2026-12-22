// The timeline: which scenes are alive at time t, how the camera moves, how one becomes the next.
#pragma once
#include "scene_galaxy.h"
#include "scene_sea.h"
#include "scene_web.h"

// Blend state for one 16-grain packet travelling from scene A to scene B.
struct Morph {
  float t = 0, a = 0, b = 1, own = 0.35f, spread = 0.3f;   // window, per-grain share of it, birth-colour glow
  INL F prog(F delay) const {                               // delay in [0,1]
    F x = sat((F((t - a) / (b - a)) - delay * F(spread)) * F(1.f / (1 - spread)));
    return x * x * x * (x * (x * F(6.f) - F(15.f)) + F(10.f));
  }
};

struct Film {
  WebScene web; GalaxyScene gal; SeaScene sea; float aspect = 9.f / 16; bool on[8] = {false};
  int solo = -1;                                            // look-dev: force a single scene
  template <class S> void need(int k, S& s) { if (!on[k]) { s.load_(); on[k] = true; } }

  // ---- 1-2: one light, eight splits, gravity -------------------------------------------------
  Look setWeb(float t) {
    need(0, web);
    static const float split[8] = {1.0f, 1.6f, 2.2f, 2.8f, 3.4f, 4.0f, 4.6f, 5.2f};
    static T3 pos{{0.f, {0.10f, 0.10f, 3.6f}}, {1.6f, {0.55f, 0.30f, 2.9f}}, {2.8f, {0.72f, 0.36f, 1.35f}}, {3.7f, {0.66f, 0.30f, 0.66f}}, {4.4f, {0.98f, 0.60f, 1.15f}}, {5.2f, {2.05f, 1.42f, 2.75f}},
                  {6.4f, {2.80f, 1.95f, 3.35f}}, {8.6f, {3.00f, 1.95f, 3.20f}}, {11.f, {2.35f, 1.35f, 2.45f}}, {13.5f, {1.62f, 0.82f, 1.74f}}, {17.f, {1.30f, 0.58f, 1.36f}}, {20.f, {1.20f, 0.62f, 1.28f}}};
    static T3 tgt{{0.f, {0, 0, 0}}, {2.2f, {0, 0, 0}}, {3.7f, {-0.35f, -0.12f, -0.6f}}, {4.9f, {0, 0, 0}}, {9.f, {0, 0, 0}}, {20.f, {0, 0, 0}}};
    static TF roll{{0, 0.f}, {2.2f, 0.10f}, {3.7f, 0.24f}, {5.4f, 0.0f}, {20.f, -0.25f}};
    static TF tau{{8.6f, -1.f}, {9.4f, 0.0f}, {12.f, 6.6f}, {15.f, 11.5f}, {18.f, 15.0f}, {20.f, 16.5f}};
    static TF fc{{0, 3.6f}, {1.6f, 2.6f}, {2.8f, 0.95f}, {3.7f, 0.55f}, {4.4f, 1.2f}, {5.2f, 2.7f}, {8.6f, 3.6f}, {11.f, 2.9f}, {13.5f, 1.9f}, {17.f, 1.45f}, {20.f, 1.4f}};
    web.splits(t, split, 0.55f, 0.07f);
    web.begin(t, t < 8.6f ? -1.f : std::min(22.f, tau.at(t)), ss(9.4f, 12.5f, t), lookAt(pos.at(t), tgt.at(t), roll.at(t)));
    web.fade = lerp(1.35f, 60.f, sss(4.6f, 5.9f, t)); web.solid = 1.f - ss(8.6f, 10.5f, t); web.even = 1.f - ss(4.6f, 5.8f, t);
    web.gain = lerp(1.f, 0.62f, ss(12.5f, 17.f, t));
    Look L; L.focal = 1.5f; L.aperture = 10; L.focus = std::max(0.3f, fc.at(t));
    L.absorb = 3.2f * ss(4.2f, 5.2f, t) * (1 - ss(8.6f, 10.8f, t)); L.zn = 0.25f; L.zf = 9;
    L.exposure = 1.0f + 0.35f * ss(4.6f, 5.6f, t) * (1 - ss(8.6f, 10.8f, t));
    L.bloom = 0.16f; L.halation = 0.03f; L.streak = 0.28f * (1 - ss(1.6f, 3.4f, t)); L.sat = 1.28f;
    return L;
  }
  // ---- 3: spiral -----------------------------------------------------------------------------
  Look setGal(float t) {
    need(1, gal);
    static T3 pos{{17.f, {0.6f, 2.6f, 2.9f}}, {20.f, {0.4f, 2.35f, 2.75f}}, {23.f, {0.05f, 1.55f, 2.75f}}, {26.f, {-0.15f, 0.62f, 2.35f}}, {29.f, {-0.1f, 0.20f, 1.95f}}};
    static T3 tgt{{17.f, {0, 0, 0}}, {23.f, {0, 0, 0}}, {26.f, {0, 0.02f, 0}}, {29.f, {0, 0.14f, 0}}};
    static TF roll{{17.f, 0.30f}, {23.f, 0.20f}, {26.5f, 0.05f}, {29.f, 0.f}};
    v3 P = pos.at(t); gal.begin(t, 0.10f * (t - 17), 1 - sss(17.f, 23.0f, t), lookAt(P, tgt.at(t), roll.at(t)));
    Look L; L.focal = 1.42f; L.aperture = 12; L.focus = std::max(0.5f, len(P) * lerp(0.95f, 0.80f, ss(24.f, 28.f, t)));
    L.absorb = 26; L.zn = 0.25f; L.zf = 14; L.exposure = 1.0f; L.bloom = 0.16f; L.halation = 0.035f; L.streak = 0.05f; L.sat = 1.12f;
    return L;
  }

  // ---- 4: moonrise, sea, whale ----------------------------------------------------------------
  Look setSea(float t) {
    need(2, sea); if (!sea.ids) { if (!web.id[0].p) { web.id[0].open("id_r.u8"); web.id[1].open("id_g.u8"); web.id[2].open("id_b.u8"); } sea.ids = web.id; }
    static T3 pos{{27.f, {0, 0.24f, -0.35f}}, {31.f, {0, 0.36f, 0.0f}}, {34.5f, {0.02f, 0.40f, 0.45f}}, {38.f, {0.10f, 0.42f, 0.95f}}, {42.f, {0.16f, 0.60f, 1.30f}}};
    static TF pit{{27.f, 0.06f}, {31.f, 0.115f}, {34.f, 0.150f}, {36.5f, 0.200f}, {42.f, 0.19f}}, el{{27.5f, -0.24f}, {29.f, -0.17f}, {32.f, 0.045f}, {34.5f, 0.180f}, {37.f, 0.235f}, {42.f, 0.255f}};
    v3 P = pos.at(t); float p = pit.at(t); View v = lookAt(P, P + v3{0.012f, std::tan(p), 1}, 0);
    sea.warm = 1 - ss(29.5f, 34.f, t); sea.calm = ss(28.f, 31.5f, t); sea.begin(t, v, el.at(t));
    Look L; L.focal = 1.42f; L.focus = lerp(3.2f, 4.9f, ss(31.f, 34.f, t)); L.aperture = 2.2f;
    L.light = dirToView(v, sea.moonDir); L.shadow = 9.0f * ss(33.6f, 34.4f, t); L.shC = toView(v, v3{-0.1f, 1.2f, SeaScene::WZ}); L.shR = 2.6f;
    L.occ = 0.965f; L.occBias = 0.010f; L.occSoft = 0.02f; L.occFill = 2; L.exposure = 1.15f; L.bloom = 0.17f; L.halation = 0.04f; L.streak = 0.03f; L.sat = 1.10f; L.zf = 60; L.contrast = 1.05f;
    return L;
  }

  EvalFn scene(int k) {
    if (k == 0) return [this](int i, Grain& g) { web.eval(i, g); };
    if (k == 1) return [this](int i, Grain& g) { gal.eval(i, g); };
    return [this](int i, Grain& g) { sea.eval(i, g); };
  }
  Look setScene(int k, float t) { return k == 0 ? setWeb(t) : k == 1 ? setGal(t) : setSea(t); }

  Morph mo;
  EvalFn at(float t, Look& L) {
    if (solo >= 0) { L = setScene(solo, t); return scene(solo); }
    if (t < 17.0f) { L = setWeb(t); return scene(0); }
    if (t < 22.0f) {
      Look A = setWeb(t), B = setGal(t); L = mixLook(A, B, sss(17.f, 22.f, t));
      need(0, web); mo.t = t; mo.a = 17.0f; mo.b = 22.0f; mo.spread = 0.45f;
      return [this](int i, Grain& g) {
        Grain a, b; web.eval(i, a); gal.eval(i, b); I id = iota(i);
        F r = len(V3(b.p.x, b.p.y, b.p.z - F(3.4f)));
        F e = mo.prog(sat(r * F(0.42f)) * F(0.6f) + rnd(id, 51) * F(0.4f));
        fly(i, a, b, e, F(0.55f), g);
      };
    }
    L = setGal(t); return scene(1);
  }
  // In flight every grain shows the colour it was born with.
  INL void fly(int i, const Grain& a, const Grain& b, F e, F glow, Grain& g) const {
    F m = F(4.f) * e * (F(1.f) - e);
    g.p = mix(a.p, b.p, e);
    F l = (a.c.x + a.c.y + a.c.z + b.c.x + b.c.y + b.c.z) * F(0.166f);
    g.c = mix(a.c, b.c, e) * (F(1.f) - m * glow * F(0.6f)) + web.birth(i) * (l * m * glow * F(2.2f));
    g.occ = mix(a.occ, b.occ, sstep(F(0.6f), F(1.f), e)) * sel((e > F(0.02f)) & (e < F(0.6f)), F(0.f), F(1.f));
    g.lit = mix(a.lit, b.lit, e); g.sig = mix(a.sig, b.sig, e); g.rad = mix(a.rad, b.rad, e);
  }
};
