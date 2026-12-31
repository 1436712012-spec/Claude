// s_butterfly.h — in the dark of the hurricane's eye two blue arcs light up; one wingbeat;
// the scales it sheds roll up into a vortex ring: a zero.
#pragma once
#include "bfly_scene.h"
#include "scene.h"
namespace film {
struct Dust { // fluid mechanics in miniature: scales advected by a thin-core vortex ring born at the wingtips,
  // with the radial inflow of a stretched (Burgers) vortex so that the dust winds up on the core
  static constexpr int N = 80000, FPS = 12, FR = 12 * 12; static constexpr float EL = .80f; // ring is taller than wide, like a printed zero
  std::vector<int16_t> pos; std::vector<float> size, rnd;
  static float phi(float t) { float d = smoother(0.f, 1.10f, t), up = smoother(1.35f, 3.6f, t); return mix(mix(1.24f, -.44f, d), .30f, up) + .03f * std::sin(t * 1.4f) * sstep(2.5f, 5.f, t); }
  Dust() { Rng r(77); size.resize(N); rnd.resize(N); std::vector<V3> uv(N); std::vector<int> side(N); std::vector<float> rel(N), az(N); Butterfly B(.01f);
    for (int i = 0; i < N; i++) { int w = r.f() < .62f ? 0 : 1; const auto& O = B.outl[w]; V3 q; do { q = O[int(r.f() * O.size())]; } while (q.x < .22f); q = mix(V3(.2f, .1f, 0), q, .55f + .45f * std::pow(r.f(), .8f)); uv[i] = V3(q.x, q.y, w); side[i] = r.f() < .5f ? -1 : 1; rel[i] = r.f(.18f, 1.15f); size[i] = .35f + 1.3f * std::pow(r.f(), 4.f); rnd[i] = r.f(); az[i] = r.n() * .38f; }
    std::string fn = assetDir() + "/dust2.bin"; size_t cnt = size_t(N) * FR * 3; { std::ifstream f(fn, std::ios::binary); if (f) { pos.resize(cnt); f.read((char*)pos.data(), cnt * 2); if (size_t(f.gcount()) == cnt * 2) return; } }
    pos.assign(cnt, 0); std::vector<V3> C(FR); std::vector<float> Rr(FR), Gm(FR); for (int f = 0; f < FR; f++) { float t = f / float(FPS); Gm[f] = 1.55f * smoother(.25f, 1.15f, t) * std::exp(-std::max(0.f, t - 2.f) * .045f); Rr[f] = .84f + .035f * t; float U = Gm[f] / (4 * PI * Rr[f]) * 3.2f; C[f] = f ? C[f - 1] + V3(0, 0, -U / FPS * .42f) : V3(0, .0f, -.06f); }
    #pragma omp parallel for schedule(static, 512)
    for (int i = 0; i < N; i++) { V3 p; Rng q(1000 + i); for (int f = 0; f < FR; f++) { float t = f / float(FPS), dt = 1.f / FPS; V3 out = p; if (t < rel[i]) out = Butterfly::pose(uv[i].x, uv[i].y, int(uv[i].z), side[i], [&](float lag) { return phi(t - lag * .55f); }); int16_t* o = &pos[(size_t(f) * N + i) * 3]; auto E = [](float v) { return int16_t(clampf(v * 4096.f, -32767, 32767)); }; o[0] = E(out.x); o[1] = E(out.y); o[2] = E(out.z);
        float t0 = t; if (t < rel[i]) { if (t + dt < rel[i]) continue; p = Butterfly::pose(uv[i].x, uv[i].y, int(uv[i].z), side[i], [&](float lag) { return phi(rel[i] - lag * .55f); }) + V3(q.n(), q.n(), q.n()) * .008f; t0 = rel[i]; }
        const V3 c = C[f]; const float R = Rr[f], G = Gm[f] / (4 * PI), core = .10f + .010f * t; auto vel = [&](V3 x) { V3 d = x - c; d.x /= EL; float rho = std::max(1e-3f, hyp(d.x, d.y)); V3 er(d.x / rho, d.y / rho, 0), et(-er.y, er.x, 0); V3 v; const int M = 10; for (int k = 0; k < M; k++) { float a = (k + .5f) / M * PI, ca = std::cos(a), sa = std::sin(a); V3 r1(rho - R * ca, -R * sa, d.z), r2(rho - R * ca, R * sa, d.z); float d2 = dot(r1, r1) + core * core, id = 1.f / (d2 * std::sqrt(d2)); v += (cross(V3(-R * sa, R * ca, 0), r1) + cross(V3(R * sa, R * ca, 0), r2)) * (id * G * PI / M); }
          float form = sstep(.9f, 2.6f, t); float inr = -1.05f * form, dr = rho - R, dz = d.z; float dd = hyp(dr, dz); float soft = dd / (dd + .05f); float vr = v.x + inr * dr * soft, vz = v.z + inr * dz * soft; V3 o = er * vr + et * (az[i] * form * std::exp(-std::max(0.f, t - 5.f) * .3f)) + V3(0, 0, vz); o.x *= EL; return o; };
        float h = t + dt - t0; int sub = 3; for (int k = 0; k < sub; k++) { V3 v = vel(p); v = vel(p + v * (h / sub * .5f)); V3 nz(vnoise(p * 3.f + V3(0, 0, t)) - .5f, vnoise(p * 3.f + V3(9, 0, t)) - .5f, vnoise(p * 3.f + V3(0, 9, t)) - .5f); p += (v + nz * .07f) * (h / sub); } } }
    std::string tmp = fn + "." + std::to_string(::getpid()); std::ofstream f(tmp, std::ios::binary); f.write((char*)pos.data(), cnt * 2); f.close(); std::rename(tmp.c_str(), fn.c_str()); }
  V3 at(int i, float t) const { float ff = clampf(t * FPS, 0, FR - 1.001f); int f = int(ff); float u = ff - f; const int16_t *a = &pos[(size_t(f) * N + i) * 3], *b = &pos[(size_t(f + 1) * N + i) * 3]; return V3(mix(float(a[0]), float(b[0]), u), mix(float(a[1]), float(b[1]), u), mix(float(a[2]), float(b[2]), u)) * (1.f / 4096); }
};
// camera (above the resting insect, round to its side, back above the wake), resting pose and light of this shot; the title needs them once more
inline Cam bflyCam(const Frame& F, double t, float tr, float tb) {
  float o1 = smoother(tr - 1.4f, tb - .2f, t), o2 = smoother(tb + .35f, tb + 3.6f, t); float az = mix(mix(.0f, .74f, o1), .06f, o2), el = mix(mix(1.44f, .50f, o1), 1.40f, o2), dist = mix(mix(1.95f, 2.45f, o1), 3.25f, o2) - .22f * sstep(0, tr, t) * (1 - o1); if (tall(F)) dist = mix(mix(4.45f, 3.85f, o1), 4.60f, o2) - .35f * sstep(0, tr, t) * (1 - o1); V3 tgt = mix(V3(0, -.02f, .0f), V3(0, -.02f, .22f), o1); tgt = mix(tgt, V3(0, .0f, -.45f), o2);
  V3 d(std::sin(az) * std::cos(el), -std::cos(az) * std::cos(el), std::sin(el)); d += handheld(t, .010f); Cam cam = makeCam(F, 2.35f); cam.look(tgt + d * dist, tgt, 0, V3(0, 1, .5f)); cam.focus = dist; cam.aperture = .028f; return cam; }
inline float bflyRest(float t, float tr, float tb) { return mix(.16f + .05f * std::sin(t * 1.3f), 1.24f, smoother(tr, tb - .35f, t)); }
inline std::vector<BflyLight> bflyLight(float lit) { return {{norm(V3(-.45f, .85f, .55f)), V3(.75f, .90f, 1.f) * (4.0f * lit)}, {norm(V3(.85f, .25f, .10f)), V3(.45f, .70f, 1.f) * (2.8f * lit)}, {norm(V3(.1f, -.6f, .8f)), V3(1.f, .93f, .85f) * (.42f * lit)}}; }
// cues: wake (arcs glow), name (light finds the body), rise (wings lift), beat (the wingbeat), go (dust streams away)
SHOT(butterfly) { static Bfly B; static Dust D; double t = C.t; float tw = C.c("wake", .3), tn = C.c("name", 3.0), tr = C.c("rise", 5.0), tb = C.c("beat", 8.6), tg = C.c("go", 13.6); float s = float(t - tb), hh = F.h * .5f;
  auto ph = [&](float tt) { float q = tt - tb; return q < 0 ? bflyRest(tt, tr, tb) : Dust::phi(q); };
  const Cam cam = bflyCam(F, t, tr, tb);
  float arc = smoother(tw, tw + 2.0f, t), lit = smoother(tn - .4f, tn + 1.6f, t); BflyParams P; P.ns = 24; P.L = bflyLight(lit); P.glow = .42f * arc * mix(1.f, .42f, lit); float leave = s > 0 ? smoother(2.2f, 5.2f, s) : 0; V3 lift(-.15f * leave, 1.6f * leave * leave, .25f * leave + 1.9f * leave * leave); P.xf = [=](const V3& p) { return p + lift; };
  float tau = float(t); P.phi = [&](float lag) { return ph(tau - lag * .55f); }; P.shutter = [&](float q) { tau = float(t) + q * .5f / 24 * float(C.rate); }; if (leave < .995f) B.render(F, cam, P); else B.zmin.assign(size_t(F.w) * F.h, 0.f);
  Splatter S(F.w, F.h); if (s > 0) { float go = t > tg ? easeIn(linstep(tg, tg + 2.6f, t), 2.0f) : 0; float wound = sstep(2.0f, 5.0f, s);
    for (int i = 0; i < Dust::N; i++) { V3 p = D.at(i, s); float rs = D.rnd[i]; if (go > 0) p += V3(5.5f * go * (1 + .6f * rs), 1.3f * go * (.4f + rs) + std::sin(p.x * 3 + float(t)) * .25f * go, .8f * go + std::cos(p.y * 3 + rs * 6) * .3f * go); float sx, sy, k; float z = cam.project(p, sx, sy, k); if (z < .05f) continue; int X = int(sx), Y = int(sy); if (X >= 0 && Y >= 0 && X < F.w && Y < F.h && B.zmin[size_t(Y) * F.w + X] > 1.f / z + .02f) continue;
      float sh = sstep(0.f, .35f, s - (.18f + rs * .5f)); float tw_ = .35f + 1.8f * std::pow(.5f + .5f * std::sin(float(t) * (2 + 7 * rs) + rs * 90), 6.f); V3 c = mix(V3(.10f, .78f, 1.f), V3(.12f, .32f, 1.f), rs) * (tw_ * D.size[i] * sh * mix(1.f, 1.35f, wound)); S.dot(sx, sy, std::max(.85f, cam.coc(z) * .8f), c * (hh * hh * 1.25e-5f)); } }
  { static std::vector<V3> M; if (M.empty()) { Rng r(3); for (int i = 0; i < 700; i++) M.push_back(V3(r.f(-4, 4), r.f(-3, 5), r.f(-3, 3))); } for (size_t i = 0; i < M.size(); i++) { V3 p = M[i] + handheld(t * .5 + i, .12f, uint32_t(i)); float sx, sy, k; float z = cam.project(p, sx, sy, k); if (z < .2f) continue; S.dot(sx, sy, std::max(.9f, cam.coc(z)), V3(.35f, .55f, .8f) * (hh * hh * 5.0e-6f * lit * (.4f + h1(uint32_t(i))))); } }
  S.resolve(F); K.exposure = 1.35f; K.vignette = .3f; K.saturation = 1.18f; }
} // namespace film
