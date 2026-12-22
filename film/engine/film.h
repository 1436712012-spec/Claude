// The timeline: which scenes are alive at time t, how the camera moves, how one becomes the next.
#pragma once
#include "scene_galaxy.h"
#include "scene_mount.h"
#include "scene_tree.h"
#include "scene_sea.h"
#include "scene_web.h"
#include "scene_eye.h"

// Blend state for one 16-grain packet travelling from scene A to scene B.
struct Morph {
  float t = 0, a = 0, b = 1, own = 0.35f, spread = 0.3f;   // window, per-grain share of it, birth-colour glow
  INL F prog(F delay) const {                               // delay in [0,1]
    F x = sat((F((t - a) / (b - a)) - delay * F(spread)) * F(1.f / (1 - spread)));
    return x * x * x * (x * (x * F(6.f) - F(15.f)) + F(10.f));
  }
};

struct Film {
  WebScene web; GalaxyScene gal; SeaScene sea; MountScene mnt; TreeScene tree; EyeScene eye; float aspect = 9.f / 16; bool on[8] = {false};
  int solo = -1;                                            // look-dev: force a single scene
  template <class S> void need(int k, S& s) { if (!on[k]) { s.load_(); on[k] = true; } }

  // ---- 1-2: one light, eight splits, gravity -------------------------------------------------
  Look setWeb(float t) {
    need(0, web);
    static const float split[8] = {1.0f, 1.6f, 2.2f, 2.8f, 3.4f, 4.0f, 4.6f, 5.2f};
    static T3 pos{{0.f, {0.10f, 0.10f, 3.6f}}, {1.6f, {0.55f, 0.30f, 2.9f}}, {2.8f, {0.72f, 0.36f, 1.35f}}, {3.7f, {0.66f, 0.30f, 0.66f}}, {4.4f, {0.98f, 0.60f, 1.15f}}, {5.2f, {2.05f, 1.42f, 2.75f}},
                  {6.4f, {2.80f, 1.95f, 3.35f}}, {8.6f, {3.00f, 1.95f, 3.20f}}, {10.6f, {2.35f, 1.25f, 2.42f}}, {12.4f, {1.22f, 0.36f, 1.16f}}, {14.0f, {0.84f, -0.12f, 0.70f}}, {15.6f, {0.66f, -0.02f, 0.40f}}, {17.f, {0.50f, 0.12f, 0.32f}}, {20.f, {0.34f, 0.17f, 0.22f}}};
    static T3 tgt{{0.f, {0, 0, 0}}, {2.2f, {0, 0, 0}}, {3.7f, {-0.35f, -0.12f, -0.6f}}, {4.9f, {0, 0, 0}}, {9.f, {0, 0, 0}}, {11.f, {0, -0.03f, 0}}, {12.6f, {-0.12f, -0.22f, -0.10f}}, {14.4f, {0.02f, 0.02f, 0.0f}}, {16.f, {0.08f, 0.06f, 0.025f}}, {20.f, {0.08f, 0.06f, 0.025f}}};
    static TF roll{{0, 0.f}, {2.2f, 0.10f}, {3.7f, 0.24f}, {5.4f, 0.0f}, {20.f, -0.25f}};
    static TF tau{{8.6f, -1.f}, {9.4f, 0.0f}, {12.f, 6.6f}, {15.f, 11.5f}, {18.f, 15.0f}, {20.f, 16.5f}};
    static TF fc{{0, 3.6f}, {1.6f, 2.6f}, {2.8f, 0.95f}, {3.7f, 0.55f}, {4.4f, 1.2f}, {5.2f, 2.7f}, {8.6f, 3.6f}, {10.6f, 2.8f}, {12.4f, 1.3f}, {14.f, 0.95f}, {15.6f, 0.72f}, {17.f, 0.53f}, {20.f, 0.34f}};
    web.splits(t, split, 0.55f, 0.07f);
    web.begin(t, t < 8.6f ? -1.f : std::min(22.f, tau.at(t)), ss(9.4f, 12.5f, t), lookAt(pos.at(t), tgt.at(t), roll.at(t)));
    web.fade = lerp(1.35f, 60.f, sss(4.6f, 5.9f, t)); web.solid = 1.f - ss(8.6f, 10.5f, t); web.even = 1.f - ss(4.6f, 5.8f, t);
    web.gain = lerp(1.f, 0.40f, ss(11.2f, 15.f, t)); web.voids = lerp(0.20f, 0.075f, ss(11.5f, 14.5f, t));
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
  void openIds() { if (!web.id[0].p) { web.id[0].open("id_r.u8"); web.id[1].open("id_g.u8"); web.id[2].open("id_b.u8"); } }
  // Sea, mountains and tree share one world and one camera move, so the water never breaks.
  // Flight plan: skim the water behind the cranes, bank round the islets, climb between the cliffs, clear the pass, and there is the pillar.
  // Close on the seed while it wakes; then back away as fast as the branches come.
  View landCam(float t) const {
    static T3 pos{{27.f, {0, 0.24f, -0.35f}}, {31.f, {0, 0.36f, 0.0f}}, {34.5f, {0.02f, 0.40f, 0.45f}}, {38.f, {0.10f, 0.42f, 0.95f}}, {41.f, {0.09f, 0.52f, 1.35f}}, {43.f, {0.02f, 0.50f, 2.05f}},
                  {44.3f, {-0.18f, 0.35f, 3.10f}}, {45.6f, {-0.40f, 0.29f, 4.60f}}, {46.8f, {-0.12f, 0.44f, 6.10f}}, {48.f, {0.30f, 0.88f, 7.50f}}, {49.2f, {0.06f, 1.52f, 8.90f}}, {50.4f, {-0.50f, 2.12f, 10.15f}}, {51.7f, {-0.70f, 2.50f, 11.25f}}, {53.1f, {-0.44f, 2.48f, 12.05f}},
                  {54.4f, {-0.16f, 2.40f, 12.62f}}, {55.5f, {-0.05f, 2.36f, 12.70f}}, {57.f, {-0.02f, 2.33f, 12.30f}}, {58.7f, {0.0f, 2.28f, 11.78f}}, {60.4f, {0.04f, 2.24f, 11.92f}}, {62.5f, {0.08f, 2.22f, 12.22f}}, {64.f, {0.10f, 2.22f, 12.42f}}};
    static TF pit{{27.f, 0.06f}, {31.f, 0.115f}, {34.f, 0.150f}, {36.5f, 0.200f}, {40.f, 0.19f}, {43.f, 0.150f}, {44.3f, 0.150f}, {45.6f, 0.165f}, {46.8f, 0.150f}, {48.f, 0.085f}, {49.2f, 0.010f}, {50.4f, -0.050f}, {51.7f, -0.075f}, {53.1f, -0.085f}, {54.4f, -0.070f}, {55.5f, 0.000f}, {57.f, 0.095f}, {58.7f, 0.150f}, {60.4f, 0.170f}, {62.5f, 0.192f}, {64.f, 0.200f}};
    static TF yaw{{27.f, 0.012f}, {42.f, 0.012f}, {43.f, 0.0f}, {44.3f, -0.050f}, {45.6f, 0.030f}, {46.8f, 0.140f}, {48.f, 0.060f}, {49.2f, -0.110f}, {50.4f, -0.130f}, {51.7f, 0.040f}, {53.1f, 0.260f}, {54.4f, 0.245f}, {55.5f, 0.205f}, {57.f, 0.155f}, {58.7f, 0.116f}, {60.4f, 0.106f}, {62.5f, 0.103f}, {64.f, 0.103f}};
    static TF rol{{42.f, 0.f}, {43.5f, 0.015f}, {44.6f, 0.030f}, {45.6f, -0.050f}, {46.8f, -0.115f}, {48.f, -0.020f}, {49.2f, 0.105f}, {50.4f, 0.095f}, {51.7f, -0.040f}, {53.1f, -0.080f}, {54.4f, -0.025f}, {55.8f, 0.f}, {57.f, 0.f}};
    v3 P = pos.at(t); float p = pit.at(t), h = 0.0022f * ss(43.f, 45.f, t) * (1 - ss(52.f, 55.f, t)), y = yaw.at(t) + h * std::sin(t * 7.1f) + h * 0.7f * std::sin(t * 12.7f + 1); p += h * std::sin(t * 8.9f + 2);   // a breath of hand-held
    return lookAt(P, P + v3{std::tan(y), std::tan(p), 1}, t < 42 ? 0.f : t > 57 ? 0.f : rol.at(t));
  }
  float zpass[80];                                          // when does the lens pass depth z? (index: z * 5)
  Film() { for (int j = 0; j < 80; j++) { float t = 40; while (t < 56 && landCam(t).p.z < j * 0.2f) t += 0.02f; zpass[j] = t; } }
  static float moonEl(float t) {
    static TF el{{27.5f, -0.24f}, {29.f, -0.17f}, {32.f, 0.045f}, {34.5f, 0.180f}, {37.f, 0.235f}, {42.f, 0.255f}, {48.f, 0.262f}, {54.f, 0.262f}, {59.f, 0.238f}, {64.f, 0.236f}}; return el.at(t);
  }
  static float moonX(float t) { return 3.45f * ss(51.f, 58.5f, t); }      // drifts until it stands behind the crown
  Look setSea(float t) {
    need(2, sea); openIds(); sea.ids = web.id; View v = landCam(t);
    sea.warm = 1 - ss(29.5f, 34.f, t); sea.pw = aspect < 1 ? 0.80f : 1.32f; sea.calm = ss(28.f, 31.5f, t); sea.begin(t, v, moonEl(t));
    Look L; L.focal = 1.42f; L.focus = lerp(3.2f, 4.9f, ss(31.f, 34.f, t)); L.aperture = 2.2f;
    L.light = dirToView(v, sea.moonDir); L.shadow = 9.0f * ss(33.6f, 34.4f, t) * (1 - ss(35.9f, 36.7f, t)); L.shC = toView(v, v3{-0.1f, 1.2f, SeaScene::WZ}); L.shR = 2.6f;
    L.occ = 1.0f; L.occBias = 0.010f; L.occSoft = 0.02f; L.occFill = 2; L.exposure = 1.15f; L.bloom = 0.17f; L.halation = 0.025f; L.streak = 0.03f; L.sat = 1.10f; L.zf = 60; L.contrast = 1.05f;
    return L;
  }
  // ---- 5: blue-green mountains -----------------------------------------------------------------
  Look setMount(float t) {
    need(3, mnt); openIds(); mnt.w.ids = web.id; View v = landCam(t);
    mnt.w.pw = aspect < 1 ? 0.80f : 1.32f; mnt.flock = ss(42.9f, 45.2f, t); mnt.w.moonX = moonX(t); mnt.begin(t, v, moonEl(t));
    Look L; L.focal = 1.42f; L.focus = lerp(5.5f, 3.6f, ss(43.f, 45.5f, t)); L.focus = lerp(L.focus, 4.5f, ss(47.f, 50.f, t)); L.aperture = 2.2f;
    L.occ = 1.0f; L.occBias = 0.012f; L.occSoft = 0.02f; L.soft = 0.06f; L.occFill = 2; L.exposure = 1.15f; L.bloom = 0.17f; L.halation = 0.025f; L.streak = 0.02f; L.sat = 1.12f; L.zf = 60; L.contrast = 1.05f;
    return L;
  }

  // ---- 6: the tree -----------------------------------------------------------------------------
  Look setTree(float t) {
    need(4, tree); openIds(); tree.m.w.ids = web.id; View v = landCam(t);
    tree.m.flock = 0; tree.m.w.pw = aspect < 1 ? 0.80f : 1.32f; tree.m.w.moonX = moonX(t); tree.begin(t, v, moonEl(t));
    Look L; L.focal = 1.42f; L.focus = lerp(4.5f, len(tree.root - v.p), ss(51.f, 54.f, t)); L.aperture = lerp(2.2f, 3.4f, ss(53.f, 57.f, t));
    L.occ = 1.0f; L.occBias = 0.006f; L.occSoft = 0.012f; L.occFill = 2; L.exposure = 1.15f; L.bloom = 0.17f; L.halation = 0.025f; L.streak = 0.02f; L.sat = 1.12f; L.zf = 60; L.contrast = 1.05f;
    return L;
  }

  // ---- 7: the eye -----------------------------------------------------------------------------
  Look setEye(float t) {
    need(5, eye); openIds(); eye.ids = web.id;
    static TF dist{{61.f, 4.7f}, {65.5f, 4.35f}, {68.f, 3.75f}, {70.5f, 2.75f}, {72.8f, 1.72f}, {75.f, 1.58f}, {79.f, 1.50f}}, cy{{61.f, 0.40f}, {65.5f, 0.26f}, {68.f, 0.06f}, {70.5f, 0.0f}, {79.f, 0.f}};
    static TF pup{{61.f, 0.60f}, {66.3f, 0.60f}, {67.4f, 0.33f}, {68.6f, 0.36f}, {70.5f, 0.42f}, {72.8f, 0.50f}, {75.f, 0.52f}, {79.f, 0.53f}};
    float o = ss(66.0f, 66.85f, t) * (1 + 0.05f * std::sin((t - 66.0f) * 5.f) * std::exp(-(t - 66.0f) * 1.5f)); o *= 1 - 0.97f * ss(68.75f, 68.87f, t) * (1 - ss(68.90f, 69.12f, t));
    eye.open = o; eye.pupil = pup.at(t); eye.pure = ss(69.4f, 72.0f, t); eye.gx = 0.05f * (1 - ss(66.9f, 67.2f, t)) + 0.006f * std::sin(t * 2.3f); eye.gy = 0.10f * (1 - ss(66.5f, 67.1f, t)) + 0.005f * std::sin(t * 1.9f);
    eye.key = lerp(0.55f, 1.0f, ss(65.9f, 67.0f, t)); eye.glint = ss(0.25f, 0.6f, o); eye.cosmos = ss(69.5f, 71.f, t); eye.title = ss(71.9f, 74.0f, t);
    float D = dist.at(t), y = cy.at(t); View v = lookAt({0.10f * std::sin((t - 66) * 0.35f), 0.f, -D}, {0, 0, 0}, -0.02f); v.p.y -= y * D * 0.24f; eye.begin(t, v);
    Look L; L.focal = 1.42f; L.focus = D + 0.12f; L.aperture = 9; L.occ = 1.0f; L.occBias = 0.006f; L.occSoft = 0.010f; L.occFill = 2; L.exposure = 1.0f; L.bloom = 0.14f; L.halation = 0.03f; L.streak = 0.05f; L.sat = 1.08f; L.zf = 20; L.contrast = 1.08f; L.vignette = 0.45f;
    return L;
  }

  EvalFn scene(int k) {
    if (k == 0) return [this](int i, Grain& g) { web.eval(i, g); };
    if (k == 1) return [this](int i, Grain& g) { gal.eval(i, g); };
    if (k == 2) return [this](int i, Grain& g) { sea.eval(i, g); };
    if (k == 3) return [this](int i, Grain& g) { mnt.eval(i, g); };
    if (k == 4) return [this](int i, Grain& g) { tree.eval(i, g); };
    return [this](int i, Grain& g) { eye.eval(i, g); };
  }
  Look setScene(int k, float t) { return k == 0 ? setWeb(t) : k == 1 ? setGal(t) : k == 2 ? setSea(t) : k == 3 ? setMount(t) : k == 4 ? setTree(t) : setEye(t); }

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
    if (t < 27.0f) { L = setGal(t); return scene(1); }
    if (t < 31.6f) {                                        // the disc becomes water, the core sinks and rises as the moon
      Look A = setGal(t), B = setSea(t); L = mixLook(A, B, sss(27.4f, 30.6f, t)); L.occ = ss(29.2f, 30.6f, t);
      mo.t = t; mo.a = 27.0f; mo.b = 31.6f; mo.spread = 0.42f;
      return [this](int i, Grain& g) {
        Grain a, b; gal.eval(i, a); sea.eval(i, b); I id = iota(i);
        F e = mo.prog(sat(flog(fmax(b.p.z, 0.5f)) * F(0.22f) + F(0.12f)) * F(0.62f) + rnd(id, 52) * F(0.38f));
        F m = e * (F(1.f) - e) * F(4.f); b.p.y += m * (rnd(id, 53) - F(0.35f)) * F(0.05f) * b.p.z;
        fly(i, a, b, e, F(0.55f), g);
      };
    }
    if (t < 36.7f) { L = setSea(t); return scene(2); }
    if (t < 44.6f) {                                        // the whale comes apart from the flukes up, and where it falls the sea stands up as mountains
      Look A = setSea(t), B = setMount(t); mnt.front = (t - 38.4f) * 7.0f; mnt.begin(t, landCam(t), moonEl(t)); L = mixLook(A, B, sss(38.f, 43.f, t)); L.shadow = 0;
      mo.t = t; mo.a = 36.7f; mo.b = 44.2f; mo.spread = 0.52f;
      return [this](int i, Grain& g) {
        Grain a, b; mnt.eval(i, b); I ka = load_u8i(sea.k + i), kb = load_u8i(mnt.w.k + i), id = iota(i); M same = ka == kb;
        if ((uint16_t)same.m == 0xFFFF) { sea.eval(i, a); F e = sel(ka == I(0), F(1.f), F(sss(39.f, 43.5f, mo.t))); g = b; g.c = mix(a.c, b.c, e); return; }      // water moves house in the dark, so its light must come from the new place alone
        sea.eval(i, a); M whale = (I(1) < ka) & (ka < I(5)), water = ka == I(0); F r = rnd(id, 54);
        F d = sel(whale, (F(1.f) - load(sea.a + i)) * F(0.24f) + r * F(0.10f), sel(water, F(0.18f) + sat((b.p.z - F(2.f)) * F(0.030f)) * F(0.45f) + r * F(0.30f), F(0.10f) + r * F(0.5f)));
        F e = mo.prog(sat(d)), m = e * (F(1.f) - e) * F(4.f); fly(i, a, b, e, F(0.62f), g);
        F q = r * F(6.28f), sn, cs; sincos(q + e * F(3.f), sn, cs); g.p.y += m * sel(whale, F(0.55f) + F(0.5f) * r, F(0.10f)); g.p.x += m * cs * sel(whale, F(0.35f), F(0.08f)) ; g.p.z += m * sn * F(0.12f);
        F es = sel(ka == I(0), F(1.f), F(sss(39.f, 43.5f, mo.t))); g.p = sel(same, b.p, g.p); g.c = sel(same, mix(a.c, b.c, es), g.c); g.occ = sel(same, b.occ, g.occ); g.lit = sel(same, F(0.f), g.lit); g.sig = sel(same, F(0.f), g.sig); g.rad = sel(same, b.rad, g.rad);
      };
    }
    if (t < 50.2f) { L = setMount(t); mnt.front = 99; return scene(3); }
    if (t < 59.0f) {                                        // everything the camera has flown past turns round, overtakes it and becomes the seed
      Look A = setMount(t), B = setTree(t); mnt.front = 99; L = mixLook(A, B, sss(51.f, 55.f, t)); mo.t = t; tree.m.w.share = lerp((float)tree.m.w.nsea / mnt.w.nsea, 1.f, sss(50.2f, 54.4f, t));
      return [this](int i, Grain& g) {
        Grain b; I ka = load_u8i(mnt.w.k + i), kb = load_u8i(tree.m.w.k + i), id = iota(i); M same = ka == kb;
        tree.eval(i, b); if ((uint16_t)same.m == 0xFFFF) { g = b; return; }
        Grain a; mnt.eval(i, a); M wtr = ka == I(0); F zw = load(mnt.w.a + 2 * (size_t)N + i) + F(0.15f), go = gather(zpass, toi(clampf(zw * F(5.f), 0.f, 79.f)));
        go = sel(wtr | (ka == I(13)), F(50.2f) + rnd(id, 61) * F(1.2f), go); go = fmin(fmax(go, 50.2f), 52.0f) + rnd(id, 55) * F(1.5f);
        F x = sat((F(mo.t) - go) * F(1 / 2.7f)), e = x * x * (F(3.f) - F(2.f) * x), m = e * (F(1.f) - e) * F(4.f); fly(i, a, b, e, F(0.75f), g);
        F r = rnd(id, 56), sd = sel(rnd(id, 57) < F(0.5f), F(-1.f), F(1.f)); g.p.x += m * sd * (F(0.35f) + F(0.55f) * r); g.p.y -= m * (F(0.25f) + F(0.45f) * rnd(id, 58));
        g.c = g.c * mix(F(1.f), sstep(F(0.25f), F(1.3f), g.p.z), sstep(F(0.f), F(0.05f), e)) * mix(F(1.f), F(0.35f), m);
        g.p = sel(same, b.p, g.p); g.c = sel(same, b.c, g.c); g.occ = sel(same, b.occ, g.occ); g.rad = sel(same, b.rad, g.rad);
      };
    }
    tree.m.w.share = 1; if (t < 61.4f) { L = setTree(t); return scene(4); }
    if (t < 65.9f) {                                        // petals and night draw together over the moon, like a lid
      Look A = setTree(t), B = setEye(t); L = mixLook(A, B, sss(62.2f, 65.2f, t)); mo.t = t; mo.a = 61.4f; mo.b = 65.9f; mo.spread = 0.52f;
      return [this](int i, Grain& g) {
        Grain a, b; tree.eval(i, a); eye.eval(i, b); I ka = load_u8i(tree.m.w.k + i), kb = load_u8i(eye.k + i), id = iota(i);
        F y = b.p.y / b.p.z, r = rnd(id, 59), yl = F(-0.16f), up = y - yl, d = F(1.f) - sat(fabsf_(up) * F(1.15f)); d = d * F(0.62f) + r * F(0.38f);
        M moon = (ka == I(1)) | (ka == I(8)), hid = (kb == I(0)) | (kb == I(1)) | (kb == I(7)) | (kb == I(8)); d = sel(hid, fmax(d, F(0.75f)), d); d = sel(moon, F(1.f), d);
        a.c = a.c * sel(ka == I(0), F(lerp(1.f, 0.06f, ss(61.4f, 62.9f, mo.t))), F(1.f));                     // as the petals veil the moon, the water loses its light
        F e = mo.prog(sat(d)), m = e * (F(1.f) - e) * F(4.f); fly(i, a, b, e, F(0.55f), g);
        F sn, cs; sincos(r * F(6.28f) + e * F(4.f), sn, cs); g.p.x += m * (cs * F(0.10f) - F(0.16f)) * g.p.z; g.p.y += m * sn * F(0.07f) * g.p.z; g.c = g.c * sstep(F(0.2f), F(0.9f), g.p.z);
        M lit = (ka == I(TreeScene::FLOWER)) | (ka == I(TreeScene::PETAL)) | (ka == I(TreeScene::MOTE));              // the petals carry the light across; stone goes as dark dust
        g.c = g.c * sel(moon, F(lerp(1.f, 0.22f, ss(62.8f, 64.7f, mo.t))), mix(F(1.f), sel(lit, F(0.80f), F(0.20f)), m)); g.occ = sel(ka == I(1), F(1.f), g.occ);   // and the moon stays behind the lid that closes over it
      };
    }
    if (t < 75.4f) { L = setEye(t); return scene(5); }
    {                                                       // every grain goes home to the first light: the last frame is the first
      float u = t - END; Look A = setEye(t), B = setWeb(u); L = mixLook(A, B, sss(76.4f, 78.3f, t)); mo.t = t; mo.a = 75.4f; mo.b = 78.4f; mo.spread = 0.40f;
      if (t >= 78.4f) { L = B; return scene(0); }
      return [this](int i, Grain& g) {
        Grain a, b; eye.eval(i, a); web.eval(i, b); I id = iota(i), ka = load_u8i(eye.k + i); F r = fsqrt(a.p.x * a.p.x + a.p.y * a.p.y) / fmax(a.p.z, 0.2f), q = rnd(id, 60);
        // infall: a slow drift that gathers speed and spin, the rim first, the two characters last
        F d = (F(1.f) - sat(r * F(1.05f))) * F(0.62f) + q * F(0.22f); d = sel(ka == I(8), F(0.78f) + q * F(0.22f), d);
        F x0 = sat((F((mo.t - mo.a) / (mo.b - mo.a)) - d * F(mo.spread)) * F(1.f / (1 - mo.spread))), e = x0 * x0 * (F(0.35f) + F(0.65f) * x0); fly(i, a, b, e, F(0.8f), g);
        F w = e * (F(1.f) + e * F(2.2f)) * (F(1.5f) + F(0.9f) * q), sn, cs; sincos(w, sn, cs); F x = g.p.x * cs - g.p.y * sn, y = g.p.x * sn + g.p.y * cs; g.p.x = x; g.p.y = y;
      };
    }
  }
  static constexpr float END = 79.f;
  // In flight every grain shows the colour it was born with.
  INL void fly(int i, const Grain& a, const Grain& b, F e, F glow, Grain& g) const {
    F m = F(4.f) * e * (F(1.f) - e);
    g.p = mix(a.p, b.p, e);
    F l = (a.c.x + a.c.y + a.c.z + b.c.x + b.c.y + b.c.z) * F(0.166f);
    g.c = mix(a.c, b.c, e) * (F(1.f) - m * glow * F(0.6f)) + web.birth(i) * (l * m * glow * F(2.2f));
    g.occ = sel(e < F(0.004f), a.occ, b.occ * sstep(F(0.965f), F(0.995f), e));      // dust in flight hides nothing; it turns solid on arrival
    g.lit = mix(a.lit, b.lit, e); g.sig = mix(a.sig, b.sig, e); g.rad = mix(a.rad, b.rad, e);
  }
};
