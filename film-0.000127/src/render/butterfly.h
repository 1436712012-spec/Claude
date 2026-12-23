// butterfly.h — Papilio nireus, built scale by scale.
// Real wings are tiled by ~10^5-10^6 pigment/photonic scales; so is this one. The blue-green
// band belongs to structural scales (which in nature sit on an LED-like photonic slab).
#pragma once
#include "film.h"
namespace film {
struct Scale { float u, v; uint8_t wing; uint8_t kind; uint16_t rnd; float band; float edge; float vein; }; // u,v in wing plane (right side), wing 0 fore 1 hind
struct Butterfly {
  std::vector<Scale> sc; std::vector<V3> hair; std::vector<V3> hairN; std::vector<float> hairR; std::vector<V3> outl[2];
  static V3 cat(const V3& a, const V3& b, const V3& c, const V3& d, float t) { float t2 = t * t, t3 = t2 * t; return (b * 2.f + (c - a) * t + (a * 2.f - b * 5.f + c * 4.f - d) * t2 + (b * 3.f - a - c * 3.f + d) * t3) * 0.5f; }
  static std::vector<V3> spline(const std::vector<V3>& p, int n, bool closed) {
    std::vector<V3> o; int N = int(p.size()); int seg = closed ? N : N - 1;
    for (int i = 0; i < seg; i++) for (int k = 0; k < n; k++) { auto g = [&](int j) { return closed ? p[(j + N) % N] : p[std::min(N - 1, std::max(0, j))]; }; o.push_back(cat(g(i - 1), g(i), g(i + 1), g(i + 2), float(k) / n)); }
    return o; }
  static bool inside(const std::vector<V3>& o, float x, float y) { bool in = false; for (size_t i = 0, j = o.size() - 1; i < o.size(); j = i++) if ((o[i].y > y) != (o[j].y > y) && x < (o[j].x - o[i].x) * (y - o[i].y) / (o[j].y - o[i].y) + o[i].x) in = !in; return in; }
  static float dist(const std::vector<V3>& o, float x, float y, float* along = nullptr, bool closed = true) { float m = 1e9; size_t n = o.size();
    for (size_t i = 0; i + (closed ? 0 : 1) < n; i++) { const V3 &a = o[i], &b = o[(i + 1) % n]; float dx = b.x - a.x, dy = b.y - a.y, t = clamp01(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy + 1e-12f)); float ex = x - a.x - dx * t, ey = y - a.y - dy * t, d = ex * ex + ey * ey; if (d < m) { m = d; if (along) *along = (i + t) / float(n - (closed ? 0 : 1)); } } return std::sqrt(m); }
  explicit Butterfly(float density = 1.f, uint64_t seed = 5) {
    std::vector<V3> F = {{.02f, .055f, 0}, {.16f, .205f, 0}, {.36f, .375f, 0}, {.60f, .54f, 0}, {.82f, .665f, 0}, {.955f, .715f, 0}, {1.005f, .675f, 0}, {.985f, .56f, 0}, {.935f, .40f, 0}, {.895f, .24f, 0}, {.862f, .10f, 0}, {.815f, .012f, 0}, {.62f, -.028f, 0}, {.36f, -.035f, 0}, {.12f, -.012f, 0}};
    std::vector<V3> H = {{.02f, .02f, 0}, {.18f, .06f, 0}, {.40f, .055f, 0}, {.60f, -.005f, 0}, {.72f, -.11f, 0}, {.765f, -.26f, 0}, {.735f, -.42f, 0}, {.65f, -.575f, 0}, {.53f, -.70f, 0}, {.395f, -.775f, 0}, {.27f, -.755f, 0}, {.185f, -.60f, 0}, {.115f, -.38f, 0}, {.055f, -.16f, 0}};
    outl[0] = spline(F, 14, true); outl[1] = spline(H, 14, true);
    // hindwing scallops on the outer margin
    for (size_t i = 0; i < outl[1].size(); i++) { float s = float(i) / outl[1].size() * 14.f; float w = sstep(3.8f, 4.6f, s) * (1 - sstep(10.2f, 11.0f, s)); if (w > 0) { V3 c{.36f, -.32f, 0}; V3 d = norm(outl[1][i] - c); float ph = (s - 4.0f) * 1.12f; outl[1][i] += d * (w * 0.022f * (std::fabs(std::cos(PI * ph)) * 2 - 1.15f)); } }
    auto bandF = spline({{.875f, .60f, 0}, {.76f, .475f, 0}, {.64f, .335f, 0}, {.535f, .19f, 0}, {.455f, .06f, 0}, {.42f, -.04f, 0}}, 16, false);
    auto bandH = spline({{.475f, .07f, 0}, {.43f, -.05f, 0}, {.365f, -.19f, 0}, {.28f, -.33f, 0}, {.175f, -.45f, 0}, {.09f, -.52f, 0}}, 16, false);
    Rng r(seed);
    for (int w = 0; w < 2; w++) {
      const auto& O = outl[w]; float x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (auto& p : O) { x0 = std::min(x0, p.x); x1 = std::max(x1, p.x); y0 = std::min(y0, p.y); y1 = std::max(y1, p.y); }
      float st = 0.00182f / std::sqrt(density); int row = 0; V3 ax = norm(w == 0 ? V3(.80f, .42f, 0) : V3(.62f, -.62f, 0)), ay{-ax.y, ax.x, 0}; // rows run across the base->margin axis
      for (float a = -1.6f; a < 1.6f; a += st * 1.35f, row++) for (float b = -1.4f + (row & 1) * st * 0.5f; b < 1.4f; b += st) {
          float x = ax.x * a + ay.x * b + r.n() * st * 0.13f, y = ax.y * a + ay.y * b + r.n() * st * 0.13f; if (x < x0 || x > x1 || y < y0 || y > y1 || !inside(O, x, y)) continue;
          Scale s; s.u = x; s.v = y; s.wing = w; s.rnd = uint16_t(r.next() >> 20); s.edge = dist(O, x, y);
          // veins: fan from the discal cell to the margin
          float vx = x - (w == 0 ? .30f : .22f), vy = y - (w == 0 ? .17f : -.06f), rad = std::hypot(vx, vy), an = std::atan2(vy, vx); float vv = 1;
          static const float VF[9] = {.98f, .80f, .64f, .47f, .29f, .09f, -.14f, -.36f, -.62f}, VH[8] = {.52f, .12f, -.28f, -.62f, -.93f, -1.24f, -1.58f, -1.95f}; int nv = w == 0 ? 9 : 8; const float* VV = w == 0 ? VF : VH;
          for (int k = 0; k < nv; k++) { float d = std::fabs(an - VV[k] - 0.03f * std::sin(rad * 9 + k)) * rad; vv = std::min(vv, d); } if (rad < 0.02f) vv = 0.02f; s.vein = vv;
          float al, d = dist(w == 0 ? bandF : bandH, x, y, &al, false); float wd = w == 0 ? mix(.016f, .066f, sstep(0.f, .95f, al)) : mix(.074f, .060f, al) * (1 - .45f * sstep(.8f, 1.f, al));
          if (w == 0) { float cell = std::fabs(std::fmod(al * 7.4f, 1.f) - .5f) * 2; wd *= mix(0.72f + .45f * (1 - cell), 1.f, sstep(.55f, .95f, al)); }
          wd += (vnoise(x * 60, y * 60, 3.f + w) - .5f) * .009f; float bd = 1 - sstep(wd * .80f, wd, d); float vg = sstep(w == 0 ? .0030f : .0020f, w == 0 ? .0085f : .0060f, vv); bd *= mix(vg, 1.f, w == 0 ? sstep(.86f, 1.f, al) * .4f : .25f);
          // submarginal spots
          if (s.edge > .030f && s.edge < .078f && rad > .28f) { float q = 1; for (int k = 0; k + 1 < nv; k++) { float m = .5f * (VV[k] + VV[k + 1]); float dx = std::fabs(an - m) * rad / (w ? .036f : .017f), dy = (s.edge - (w ? .054f : .048f)) / (w ? .013f : .011f); if (w == 1 && (k < 1)) continue; q = std::min(q, dx * dx + dy * dy); } bd = std::max(bd, (1 - sstep(.45f, 1.f, q)) * (w ? .85f : .55f)); }
          s.band = bd; s.kind = bd > r.f() * .55f + .22f ? 1 : 0; sc.push_back(s); } }
    // body: overlapping ellipsoids covered in setae
    struct E { V3 c, r; int n; }; std::vector<E> B = {{{0, .06f, .012f}, {.044f, .098f, .046f}, 26000}, {{0, .185f, .010f}, {.030f, .034f, .030f}, 7000}, {{0, -.17f, .004f}, {.030f, .19f, .032f}, 24000}};
    for (auto& e : B) for (int i = 0; i < int(e.n * density); i++) { V3 n = r.sphere(); hair.push_back(e.c + V3(n.x * e.r.x, n.y * e.r.y, n.z * e.r.z)); hairN.push_back(norm(V3(n.x / e.r.x, n.y / e.r.y, n.z / e.r.z) + V3(r.n(), r.n() - .6f, r.n()) * (e.c.y > 0 ? 7.f : 3.f))); hairR.push_back(r.f()); }
    for (int s = -1; s <= 1; s += 2) for (int i = 0; i < 2600; i++) { float t = i / 2600.f; V3 p{s * (.012f + .20f * t), .205f + .34f * std::pow(t, .85f), .015f + .05f * t}; float cl = t > .92f ? .0065f : .0016f; V3 n = r.sphere(); hair.push_back(p + n * cl); hairN.push_back(n); hairR.push_back(r.f()); }
  }
  // wing-plane point -> body space. phi: stroke angle (0 flat, + up), with aeroelastic lag/camber
  static V3 pose(float x, float y, int wing, int side, const std::function<float(float)>& phi) {
    float span = x, lag = 0.055f * span + (wing ? .035f : 0.f) + .05f * std::max(0.f, (wing ? -.1f : .3f) - y) * span; float a = phi(lag); float a1 = phi(0.f); float bend = (a - a1) * .5f * span; a += bend;
    float camber = .045f * std::sin(clamp01(span) * PI) * (1.f - .5f * wing) + .020f * std::sin(y * 7.f + 1.f) * span; float c = std::cos(a), s = std::sin(a);
    return {side * (span * c - camber * s), y + (wing ? 0.f : .02f * a), span * s + camber * c + (wing ? -.006f : .004f)}; }
};
} // namespace film
