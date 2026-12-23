// storm.h — Hurricane Lorenzo as terrain. Height = GOES-16 infrared cloud-top temperature,
// albedo = 0.5 km visible band. Unit = 100 km. The same field is also the cream in Lorenz's coffee.
#pragma once
#include "globe.h"
namespace film {
struct Storm {
  const MTex *V, *Z; float exag = 2.0f; float spin = 0; float sunset = 0; float detail = 1; float eyeDark = 0; float coffee = 0; V3 sun = norm(V3(-.9f, .12f, .32f)); float gain = 1; uint32_t seed = 1; float detT = 0;
  Storm(int n) { char b[64]; std::snprintf(b, 64, "lor/v%04d.fimg", n); V = &MTex::get(b); std::snprintf(b, 64, "lor/h%04d.fimg", n); Z = &MTex::get(b); }
  static inline bool uv(float x, float y, float& u, float& v) { auto m = [](float q) { q = std::fabs(q); if (q > 4.96f) q = std::fabs(9.92f - q); return std::min(q, 4.96f); }; float X = std::copysign(m(x), x), Y = std::copysign(m(y), y); u = X / 10.f + .5f; v = .5f - Y / 10.f; return true; } // mirrored beyond the satellite crop
  inline float rawH(float x, float y) const { float u, v; if (!uv(x, y, u, v)) return 0; float o[4]; Z->samp(u, v, o); return o[0] / 255.f * .165f; }
  // cream stirred into coffee: passive scalar in a Lamb-Oseen-like vortex, traced back analytically
  float cream(float x, float y, float T) const { float r2 = x * x + y * y, r = std::sqrt(r2); float w = 5.2f * T / (r2 * 1.6f + .30f); float wx = fbm(V3(x * 1.6f, y * 1.6f, 3.f + .05f * T), 4) - .5f, wy = fbm(V3(x * 1.6f + 7, y * 1.6f, 9.f + .05f * T), 4) - .5f; float c = std::cos(w), s = std::sin(w); float X = c * x + s * y + wx * .55f, Y = -s * x + c * y + wy * .55f;
    float f = fbm(V3(X * 2.2f, Y * 2.2f, 5.f), 5); float d = 0; d = std::max(d, 1 - std::hypot((X - .95f) / .80f, (Y - .25f) / .42f)); d = std::max(d, .92f * (1 - std::hypot((X + .80f) / .85f, (Y + .55f) / .36f))); d = std::max(d, .75f * (1 - std::hypot((X + .1f) / .42f, (Y - 1.15f) / .5f))); float v = sstep(-.05f, .62f, d + (f - .5f) * 1.25f); return v * (1 - sstep(1.85f, 2.3f, r)); }
  inline float height(float x, float y) const { return rawH(x, y) * exag; }
  inline float refl(float x, float y) const { float u, v; if (!uv(x, y, u, v)) return .05f; float o[4]; V->samp(u, v, o); float r = o[0] / 255.f; return r * r * 1.3f; }
  float fine(float x, float y) const { return fbm(V3(x * 21.f, y * 21.f, 1.f + detT), 4) - .5f; }
  V3 shade(float x, float y, float h, const V3& d, float dist) const {
    float r = refl(x, y), rad = std::sqrt(x * x + y * y); const float e = .035f; V3 n = norm(V3(height(x - e, y) - height(x + e, y), height(x, y - e) - height(x, y + e), 2 * e)); float near = sstep(1.3f, .35f, dist) * detail;
    float f = clampf(dot(n, sun) / std::max(.18f, sun.z), .10f, 2.1f); r *= mix(1.f, f, relief); if (near > 0) { float q = .010f; float f0 = fine(x, y), gx = fine(x + q, y) - f0, gy = fine(x, y + q) - f0; r *= 1 + near * (.45f * f0 - (gx * sun.x + gy * sun.y) * 3.2f); } r = std::max(r, .010f);
    float cl = sstep(.03f, .30f, r); V3 hi = mix(V3(1.f, .985f, .965f), V3(1.10f, .80f, .56f), sunset), lo = mix(V3(.60f, .72f, .90f), V3(.50f, .56f, .80f), sunset); float q = std::pow(r, 1.5f) * .92f; V3 c = mix(V3(.006f, .019f, .040f), mix(lo, hi, sstep(.18f, .85f, r)) * q, cl);
    float re = std::hypot(x - ex, y - ey); float ao = clamp01(h / exag / .115f); float eyw = (1 - sstep(.20f, .44f, re)); c = c * mix(1.f, ao * ao * sstep(.03f, .24f, re), eyeDark * eyw); c = mix(c, V3(.07f, .11f, .17f), 1 - std::exp(-std::max(0.f, dist - 1.f) * .010f)); return c * gain; }
  V3 coffeeShade(float x, float y) const { float k = cream(x, y, creamT); V3 dark(.0075f, .0027f, .0010f), mid(.135f, .052f, .017f), cr(.56f, .35f, .185f); return k < .5f ? mix(dark, mid, k * 2) : mix(mid, cr, k * 2 - 1); }
  float relief = .55f, creamT = 1.f, ex = 0, ey = 0; // ex,ey: tracked centre of the eye
  static void eye(int n, float& X, float& Y) { X = Y = 0; float W = 0; for (int k = -8; k <= 8; k += 4) { int m = std::min(239, std::max(0, n + k)); char b[64]; std::snprintf(b, 64, "lor/h%04d.fimg", m); const MTex& T = MTex::get(b); float sx = 0, sy = 0, sw = 0; for (int j = -14; j <= 14; j++) for (int i = -14; i <= 14; i++) { float x = i * .024f, y = j * .024f; if (x * x + y * y > .115f) continue; float u, v, o[4]; uv(x, y, u, v); T.samp(u, v, o); float w = std::pow(std::max(0.f, 1 - o[0] / 200.f), 3.f); sx += x * w; sy += y * w; sw += w; } if (sw > 0) { X += sx / sw; Y += sy / sw; W += 1; } } X /= std::max(1.f, W); Y /= std::max(1.f, W); }
  void render(Frame& F, const Cam& cam, int ss = 1) const { const float zt = .166f * exag;
    for (int y = 0; y < F.h; y++) for (int x = 0; x < F.w; x++) { V3 acc; for (int s = 0; s < ss; s++) { V3 d = cam.ray(x + (ss > 1 ? .25f + .5f * (s & 1) : .5f), y + (ss > 1 ? .25f + .5f * ((s >> 1) & 1) : .5f)); V3 o = cam.pos; if (d.z > -1e-3f) { acc += V3(.012f, .02f, .035f) * gain; continue; }
          float t0 = std::max(0.f, (zt - o.z) / d.z), t1 = -o.z / d.z; int N = clampf((t1 - t0) * std::sqrt(d.x * d.x + d.y * d.y) / .03f, 6, 72); float dt = (t1 - t0) / N, t = t0; float th = t1; V3 p; for (int i = 0; i <= N; i++) { t = t0 + dt * i; p = o + d * t; if (p.z <= height(p.x, p.y)) { float a = t - dt, b = t; for (int k = 0; k < 5; k++) { float m = .5f * (a + b); V3 q = o + d * m; if (q.z <= height(q.x, q.y)) b = m; else a = m; } th = b; break; } }
          p = o + d * th; V3 c = coffee < 1 ? shade(p.x, p.y, p.z, d, th) : V3(); if (coffee > 0) c = mix(c, coffeeShade(p.x, p.y), coffee); acc += c; } F.set(x, y, acc / float(ss)); } }
};
} // namespace film
