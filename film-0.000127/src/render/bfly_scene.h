// bfly_scene.h — opaque, lens-accurate Papilio nireus: shingled scales, structural colour, rim light
#pragma once
#include "butterfly.h"
#include "raster.h"
namespace film {
struct BflyLight { V3 d; V3 c; }; // direction towards light, colour*intensity
struct BflyParams {
  std::function<float(float)> phi = [](float) { return .2f; }; // stroke angle with aeroelastic lag
  std::vector<BflyLight> L; float glow = .10f; float band = 1; float black = 1; int ns = 20; float bodyGain = 1; int grid = 150;
  std::function<V3(const V3&)> xf = [](const V3& p) { return p; }; std::function<V3(const V3&)> xn = [](const V3& n) { return n; }; // rigid motion of the whole insect
  std::function<void(float)> shutter; // called with shutter time -.5...5 before each sample
};
struct Bfly {
  Butterfly B{.55f}; const Img *T[2]; static constexpr float X0 = -.03f, X1 = 1.05f; static constexpr float Y0[2] = {-.06f, -.82f}, Y1[2] = {.76f, .10f};
  std::vector<float> zmin; // nearest 1/depth of the pinhole view, for particle occlusion
  Bfly() { T[0] = &asset("wing0.fimg"); T[1] = &asset("wing1.fimg"); }
  inline void tex(int w, float x, float y, float* o) const { T[w]->samp((x - X0) / (X1 - X0) * T[w]->w, (y - Y0[w]) / (Y1[w] - Y0[w]) * T[w]->h, o); }
  // one shading sample on a wing. fp = pixel footprint in wing units
  V3 shadeWing(int w, float x, float y, const V3& Nd, const V3& Tu, const V3& V, float fp, const BflyParams& P) const {
    float o[8]; tex(w, x, y, o); float edge = o[0], vein = o[2]; bool dorsal = dot(Nd, V) > 0; V3 N = dorsal ? Nd : -Nd; V3 Tv = cross(Nd, Tu);
    // membrane pleats: each cell between two veins bulges slightly
    float e = .004f, q[8]; tex(w, x + e, y, q); float vx = (std::min(q[2], .05f) - std::min(vein, .05f)) / e; tex(w, x, y + e, q); float vy = (std::min(q[2], .05f) - std::min(vein, .05f)) / e; float fo = w == 0 ? hyp(x - .30f, y - .17f) : hyp(x - .22f, y + .06f); float pl = .26f * (1 - sstep(.0f, .05f, vein)) * sstep(.02f, .22f, fo); N = norm(N - (Tu * vx + Tv * vy) * (dorsal ? pl : -pl));
    // shingles
    const V3 ax = w == 0 ? V3(.885f, .465f, 0) : V3(.707f, -.707f, 0); const float SR = .00246f, SC = .00182f; float a = (x * ax.x + y * ax.y) / SR, b = (-x * ax.y + y * ax.x) / SC; b += .35f * snoise1(a * .013f, 5 + w); int row = int(std::floor(a)); float fa = a - row; auto col = [&](int r, float& fb) { float bb = b + .5f * (r & 1) + .30f * h2(uint32_t(r), 91 + w); int c = int(std::floor(bb)); fb = bb - c; return c; };
    float fb; int c = col(row, fb); float tb = 2 * fb - 1; float tip = 1 - (.10f + .34f * tb * tb + .05f * std::fabs(std::sin(fb * 9.4f))); float under = 0; float along = fa; if (fa > tip) { float s0 = clamp01((fa - tip) / .22f); row += 1; c = col(row, fb); tb = 2 * fb - 1; along = fa - 1; under = 1 - s0; }
    uint32_t hs = hash32(uint32_t(row) * 73856093u ^ uint32_t(c) * 19349663u ^ (w * 7919u)); float r1 = (hs & 1023) / 1023.f, r2 = ((hs >> 10) & 1023) / 1023.f, r3 = ((hs >> 20) & 1023) / 1023.f; float det = sstep(3.2f, .8f, fp / SC * 1.f); // 1: scales resolved
    float cx = (row + .5f) * SR, cy = (c + .5f - .5f * (row & 1) - .30f * h2(uint32_t(row), 91 + w) - .35f * snoise1(a * .013f, 5 + w)) * SC; float sx = cx * ax.x - cy * ax.y, sy = cx * ax.y + cy * ax.x; tex(w, sx, sy, q); float bd = q[1]; float on = det > 0 ? mix(bd, (bd > r1 * .55f + .22f) ? 1.f : 0.f, det) : bd;
    float amp = mix(.35f, 1.f, det); V3 A = Tu * ax.x + Tv * ax.y, C = Tu * -ax.y + Tv * ax.x; float curl = det * (.42f * tb); V3 n = norm(N + (dorsal ? 1.f : -1.f) * (A * (.13f + amp * .16f * (r1 - .5f) + det * .18f * along) + C * (amp * .20f * (r2 - .5f) + curl)));
    float ridge = 1; { float rp = SC / 11.f; float k = sstep(.55f, .22f, fp / rp); if (k > 0) ridge = 1 + k * .34f * std::cos(TAU * fb * 11.f); }
    float occl = mix(1.f, .30f, under * det) * mix(1.f, .55f + .45f * (1 - tb * tb), det); V3 out; float nv = clamp01(dot(n, V));
    V3 blue = mix(srgb(0x10d6c4), srgb(0x1650ff), sstep(.92f, .28f, nv + .10f * (r3 - .5f))); V3 pig = blue * (.20f + .10f * r2); // deep under-colour
    for (auto& l : P.L) { float nl = dot(n, l.d); float tr = std::max(0.f, -dot(N, l.d)); V3 h = norm(l.d + V); float nh = std::max(0.f, dot(n, h)); float f = std::max(0.f, nl);
      if (dorsal) { V3 bl = pig * f + blue * (1.35f * std::pow(nh, 9.f) + 2.4f * std::pow(nh, 46.f)) * sstep(-.05f, .25f, nl); V3 bk = V3(.0026f, .0023f, .0030f) * f + V3(.70f, .85f, 1.f) * ((.0050f * std::pow(nh, 9.f) + .075f * std::pow(nh, 70.f) * r3 * r3) * sstep(-.05f, .2f, nl)); out += l.c * (mix(bk * P.black, bl * P.band, on) * ridge * occl); }
      else { V3 br = V3(.013f, .0085f, .0062f) * f + V3(1.f, .85f, .7f) * (.012f * std::pow(nh, 14.f)); float pale = sstep(.020f, .028f, edge) * (1 - sstep(.050f, .062f, edge)); br += V3(.075f, .066f, .050f) * (pale * f * .8f); out += l.c * br * occl; }
      out += l.c * (mix(V3(.006f, .004f, .003f), blue * .20f, on) * (std::pow(tr, 1.3f) * (dorsal ? .8f : 1.f))); }
    if (dorsal) out += blue * (P.glow * on * P.band * (.55f + .45f * nv)); // fluorescence held by the photonic slab
    float vn = 1 - sstep(.0010f, .0026f, vein); out = out * (1 - .55f * vn); if (edge < .0045f) { float fr = 0; for (auto& l : P.L) fr += lum(l.c) * std::max(0.f, dot(N, l.d)); out += V3(.75f, .82f, .9f) * (fr * .030f * (r2 > .35f)); }
    float fz = std::pow(1 - std::fabs(dot(Nd, V)), 5.f); for (auto& l : P.L) out += l.c * (fz * .030f * (.4f + r3)); return out; }
  void render(Frame& F, const Cam& cam, const BflyParams& P, float weight = 1) {
    GBuf G(F.w, F.h); zmin.assign(size_t(F.w) * F.h, 0.f); std::vector<float> cov(size_t(F.w) * F.h, 0.f); Frame A(F.w, F.h); float iw = 1.f / P.ns; Splatter S(F.w, F.h);
    for (int s = 0; s < P.ns; s++) { float lx, ly, jx, jy; lens(s, P.ns, lx, ly); r2seq(s, jx, jy); if (P.shutter) P.shutter((s * .61803399f - std::floor(s * .61803399f)) - .5f); Cam c = lensCam(cam, lx, ly, (jx - .5f) / RF().z, (jy - .5f) / RF().z); G.clear();
      for (int side = -1; side <= 1; side += 2) for (int w = 1; w >= 0; w--) { patch(G, c, P.grid, P.grid, X0 + .02f, X1 - .02f, Y0[w], Y1[w], uint32_t(1 + w + (side > 0 ? 2 : 0)), [&](float u, float v) { return P.xf(Butterfly::pose(std::max(u, 0.f), v, w, side, P.phi)); }, [&](float u0, float v0, float u1, float v1) { float o[8]; tex(w, .5f * (u0 + u1), .5f * (v0 + v1), o); return o[0] > -.75f * (std::fabs(u1 - u0) + std::fabs(v1 - v0)); }); }
      auto E = [&](V3 ce, V3 r, uint32_t id) { patch(G, c, 28, 20, 0, TAU, .02f, PI - .02f, id, [&](float u, float v) { return P.xf(ce + V3(r.x * std::sin(v) * std::cos(u), r.y * std::cos(v), r.z * std::sin(v) * std::sin(u))); }, [](float, float, float, float) { return true; }); };
      E({0, .06f, .012f}, {.038f, .092f, .040f}, 9); E({0, .185f, .010f}, {.026f, .030f, .026f}, 9); E({0, -.17f, .004f}, {.025f, .185f, .027f}, 10);
      float ph = P.phi(0); size_t N = size_t(F.w) * F.h; const V3 yb = P.xn(V3(0, 1, 0));
      for (size_t i = 0; i < N; i++) { if (G.z[i] <= 0) continue; const GPix& g = G.g[i]; V3 V = norm(c.pos - g.p); float fp = 1.f / (G.z[i] * cam.f * cam.h * .5f * RF().z); V3 col; if (g.id >= 1 && g.id <= 4) { int w = (g.id - 1) & 1, side = g.id > 2 ? 1 : -1; float o[8]; tex(w, g.u, g.v, o); if (o[0] < 0) { // outside the outline: cut away (reveals nothing: tiny silhouettes only)
              continue; } V3 Nd = norm(g.n) * float(side); V3 Tu = norm(cross(yb, Nd)) * float(side); V3 want = P.xn(V3(side * std::cos(ph), 0, std::sin(ph))); if (dot(Tu, want) < 0) Tu = -Tu; col = shadeWing(w, g.u, g.v, Nd, Tu, V, fp, P); }
          else { V3 n = norm(g.n); if (dot(n, V) < 0) n = -n; float seg = g.id == 10 ? .55f + .45f * sstep(-.6f, .5f, std::sin(g.v * 26.f)) : 1; for (auto& l : P.L) col += l.c * (V3(.010f, .0085f, .0085f) * std::max(0.f, dot(n, l.d)) + V3(1, 1, 1) * (.020f * std::pow(1 - std::fabs(dot(n, V)), 3.f) * std::max(0.f, dot(n, l.d) + .3f))) * (seg * P.bodyGain); }
          float* a = &A.d[i * 4]; a[0] += col.x * iw; a[1] += col.y * iw; a[2] += col.z * iw; cov[i] += iw; zmin[i] = std::max(zmin[i], G.z[i]); }
      // fur and antennae: rim-lit strands, depth-tested against this sample
      if ((s & 1) == 0) for (size_t i = 0; i < B.hair.size(); i++) { V3 p0 = B.hair[i], nn = B.hairN[i]; bool ant = i >= B.hair.size() - 5200; float L = ant ? 0 : .012f + .016f * B.hairR[i]; V3 p1 = p0 + norm(nn + V3(0, -.7f, 0)) * L; p0 = P.xf(p0); p1 = P.xf(p1); float x0, y0, x1, y1, k; if (c.project(p0, x0, y0, k) < 0) continue; float z1 = c.project(p1, x1, y1, k); if (z1 < 0) continue; int X = int(x1), Y = int(y1); if (X < 0 || Y < 0 || X >= F.w || Y >= F.h) continue; if (G.z[size_t(Y) * F.w + X] > 1.f / z1 + .012f / (z1 * z1)) continue;
          V3 V = norm(c.pos - p1), T = ant ? V3() : norm(p1 - p0); V3 col; for (auto& l : P.L) { if (ant) { V3 n = P.xn(nn); col += l.c * (.006f * std::max(0.f, dot(n, l.d)) + .10f * std::pow(1 - std::fabs(dot(n, V)), 2.f) * std::max(0.f, dot(n, l.d))); } else { float tl = dot(T, l.d), tv = dot(T, V); float sp = std::max(0.f, std::sqrt(std::max(0.f, 1 - tl * tl)) * std::sqrt(std::max(0.f, 1 - tv * tv)) - tl * tv); float back = .35f + .65f * std::max(0.f, -dot(l.d, V)); col += l.c * ((.006f + .16f * std::pow(sp, 22.f)) * back * std::max(0.f, .25f + dot(P.xn(nn), l.d))); } }
          float wd = .0011f * k; V3 fl = col * V3(.80f, .86f, 1.f) * (2 * iw * P.bodyGain * std::max(1.f, hyp(x1 - x0, y1 - y0)) * wd); S.line(x0, y0, x1, y1, std::max(.85f, wd), fl, 24); } }
    for (size_t i = 0; i < cov.size(); i++) { float* o = &F.d[i * 4]; const float* a = &A.d[i * 4]; for (int k = 0; k < 3; k++) o[k] = o[k] * (1 - cov[i] * weight) + a[k] * weight; } S.resolve(F, weight); }
};
constexpr float Bfly::Y0[2]; constexpr float Bfly::Y1[2];
} // namespace film
