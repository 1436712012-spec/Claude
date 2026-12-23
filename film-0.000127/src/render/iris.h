// iris.h — macro photography of an eye: fibre relief, limbal darkening, corneal caustic and reflection
#pragma once
#include "film.h"
namespace film {
struct IrisP { float cx = 0, cy = 0, R = 1.2f; // centre and iris radius in half-heights
  float pupil = .36f; V3 key = norm(V3(-.62f, .55f, .56f)); V3 keyC{1.0f, .93f, .84f}; float keyI = 2.6f; V3 fill{.30f, .42f, .62f}; float fillI = .22f; float dof = .012f; float alpha = 1;
  std::function<V3(float, float)> screen; float screenI = 1; V3 scrPos{-.30f, .34f, 0}; float scrW = .40f, scrH = .168f; // corneal reflection of a glowing rectangle, in iris radii
  float sclera = 1; float window = 0; };
inline V3 irisShade(const Img& T, const IrisP& P, float X, float Y, float px) { // X,Y in iris radii, px: pixel size in iris radii
  float r = std::sqrt(X * X + Y * Y), th = std::atan2(Y, X) / TAU; th -= std::floor(th); V3 out; float wob = 1 + .006f * snoise1(th * 12, 3) + .004f * snoise1(th * 31, 4); float rp = P.pupil * wob; V3 L = P.key;
  float lid = mix(1.f, sstep(1.55f, -.2f, Y - .12f * X), .55f);
  if (r < 1.06f) { float u = (r - rp) / (1 - rp); if (u > -.03f) { float uu = clampf(u, 0.0005f, .9995f); float o[4]; T.samp(th * T.w, uu * T.h, o, true); V3 a(o[0], o[1], o[2]); float e = std::max(1.2f, px / (1 - rp) * T.h * .9f), et = std::max(1.2f, px / (TAU * std::max(r, .1f)) * T.w * .9f); float q[4]; T.samp(th * T.w + et, uu * T.h, q, true); float dt = (q[3] - o[3]) / (et / T.w * TAU * std::max(r, .1f)); T.samp(th * T.w, uu * T.h + e, q, true); float du = (q[3] - o[3]) / (e / T.h * (1 - rp));
      float c = X / std::max(r, 1e-4f), s = Y / std::max(r, 1e-4f); const float rel = .020f; V3 n = norm(V3(-(du * c - dt * s) * rel, -(du * s + dt * c) * rel, 1.f)); // bowl of the iris + fibre relief
      float nl = std::max(0.f, dot(n, L)); float caust = std::max(0.f, -(X * L.x + Y * L.y) / std::max(.2f, std::hypot(L.x, L.y))); float cau = 1 + 2.1f * std::pow(caust, 2.2f) * sstep(1.02f, .75f, r); V3 h = norm(L + V3(0, 0, 1)); float sp = std::pow(std::max(0.f, dot(n, h)), 34.f) * .09f;
      out = a * (P.keyC * (P.keyI * nl * cau) + P.fill * (P.fillI * (0.35f + .65f * n.z))) + P.keyC * (sp * P.keyI * (lum(a) * 1.6f)); out = out * sstep(-.012f, .012f, u); } }
  if (r > .955f) { float k = sstep(.93f, 1.10f, r + .008f * snoise1(th * 17, 8)); float ve = 0; { float w1 = fbm(V3(X * 2.2f, Y * 2.2f, 2.f), 4) * 3.2f; float a1 = std::fabs(fract(th * 11 + w1 * .45f) - .5f) * 2, b1 = std::fabs(fract(th * 23 - w1 * .7f + .3f) - .5f) * 2; ve = (1 - sstep(.0f, .055f, a1)) * .55f + (1 - sstep(.0f, .05f, b1)) * .35f; ve *= sstep(1.08f, 1.35f, r); } V3 sc = mix(V3(.46f, .395f, .365f), V3(.36f, .11f, .08f), ve * .50f); V3 n = norm(V3(X * .36f, Y * .36f, 1)); float nl = std::max(0.f, dot(n, L)) * .75f + .10f; V3 s = sc * (P.keyC * (P.keyI * nl * .42f) + P.fill * (P.fillI * .8f)) * P.sclera; s = s * mix(.30f, 1.f, sstep(.98f, 1.30f, r)) * mix(1.f, .42f, sstep(1.25f, 2.1f, r)); out = out * (1 - k) + s * k; }
  out = out * lid;
  // cornea: spherical mirror of whatever light source the eye is looking at
  if (r < 1.03f) { float fres = .030f + .5f * std::pow(clamp01(r), 7.f) * .12f; float sx = (X - P.scrPos.x) / P.scrW, sy = (Y - P.scrPos.y) / P.scrH; float bend = 1 + .17f * (X * X + Y * Y); sx = sx * bend + .10f * (Y - P.scrPos.y); sy = sy * bend - .16f * (X - P.scrPos.x) * (X - P.scrPos.x); if (P.screen) { float ex = 1 - sstep(.93f, 1.07f, std::fabs(sx)), ey = 1 - sstep(.90f, 1.10f, std::fabs(sy)); if (ex * ey > 0) out += P.screen(sx * .5f + .5f, .5f - sy * .5f) * (ex * ey * P.screenI); }
    if (P.window > 0) { float wx = (X - .10f) / .62f, wy = (Y - .50f) / .30f; float b = 1 + .22f * (X * X + Y * Y); wx *= b; wy = wy * b - .28f * X * X; float w = (1 - sstep(.75f, 1.02f, std::fabs(wx))) * (1 - sstep(.70f, 1.05f, std::fabs(wy))); w *= .55f + .45f * fbm(V3(X * 3, Y * 7, 5), 3); out += V3(.62f, .80f, 1.f) * (P.window * w * fres * 4); } }
  return out;
}
inline void renderIris(Frame& F, const IrisP& P, int ss = 1) { const Img& T = asset("iris.fimg"); float hh = F.h * .5f; float px = 1.f / (hh * P.R);
  for (int y = 0; y < F.h; y++) for (int x = 0; x < F.w; x++) { V3 c; for (int j = 0; j < ss; j++) for (int i = 0; i < ss; i++) { float X = ((x + (i + .5f) / ss - F.w * .5f) / hh - P.cx) / P.R, Y = ((F.h * .5f - y - (j + .5f) / ss) / hh - P.cy) / P.R; c += irisShade(T, P, X, Y, px / ss); } c = c / float(ss * ss); if (P.alpha >= 1) F.set(x, y, c); else F.set(x, y, F.get(x, y) * (1 - P.alpha) + c * P.alpha); } }
} // namespace film
