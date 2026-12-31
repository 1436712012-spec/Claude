// raster.h — accumulation-buffer rasteriser. Every sample is a full G-buffer drawn through a
// different point of the lens and a different instant of the shutter, so depth of field,
// motion blur and antialiasing all come from the same loop, as in a real camera.
#pragma once
#include "film.h"
namespace film {
struct GPix { V3 p, n; float u, v; uint32_t id; };
struct GBuf {
  int w, h; std::vector<float> z; std::vector<GPix> g; // z holds 1/depth (bigger = nearer)
  GBuf(int W = 0, int H = 0) : w(W), h(H), z(size_t(W) * H, 0.f), g(size_t(W) * H) {}
  void clear() { std::fill(z.begin(), z.end(), 0.f); }
};
struct Vtx { V3 p, n; float u, v; float sx = 0, sy = 0, iz = 0; };
inline bool toScreen(const Cam& c, Vtx& a) { float k, d = c.project(a.p, a.sx, a.sy, k); if (d <= 1e-4f) { a.iz = 0; return false; } a.iz = 1.f / d; return true; }
inline void tri(GBuf& G, const Vtx& a, const Vtx& b, const Vtx& c, uint32_t id) {
  if (a.iz <= 0 || b.iz <= 0 || c.iz <= 0) return;
  float x0 = std::min(a.sx, std::min(b.sx, c.sx)), x1 = std::max(a.sx, std::max(b.sx, c.sx)), y0 = std::min(a.sy, std::min(b.sy, c.sy)), y1 = std::max(a.sy, std::max(b.sy, c.sy));
  if (x1 < 0 || y1 < 0 || x0 >= G.w || y0 >= G.h) return; int X0 = std::max(0, int(std::ceil(x0 - .5f))), X1 = std::min(G.w - 1, int(std::floor(x1 - .5f))), Y0 = std::max(0, int(std::ceil(y0 - .5f))), Y1 = std::min(G.h - 1, int(std::floor(y1 - .5f)));
  float ar = (b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx); if (std::fabs(ar) < 1e-9f) return; float ia = 1.f / ar;
  for (int y = Y0; y <= Y1; y++) { float py = y + .5f; for (int x = X0; x <= X1; x++) { float px = x + .5f;
      float wb = ((px - a.sx) * (c.sy - a.sy) - (py - a.sy) * (c.sx - a.sx)) * ia, wc = ((b.sx - a.sx) * (py - a.sy) - (b.sy - a.sy) * (px - a.sx)) * ia, wa = 1 - wb - wc; if (wa < 0 || wb < 0 || wc < 0) continue;
      float iz = wa * a.iz + wb * b.iz + wc * c.iz; size_t i = size_t(y) * G.w + x; if (iz <= G.z[i]) continue; G.z[i] = iz; float q = 1.f / iz; float A = wa * a.iz * q, B = wb * b.iz * q, C = wc * c.iz * q; GPix& g = G.g[i]; g.p = a.p * A + b.p * B + c.p * C; g.n = a.n * A + b.n * B + c.n * C; g.u = a.u * A + b.u * B + c.u * C; g.v = a.v * A + b.v * B + c.v * C; g.id = id; } }
}
// parametric patch: S(u,v) -> position; u,v in [u0,u1]x[v0,v1]; keep(u,v) discards whole quads
template <class S, class K> inline void patch(GBuf& G, const Cam& cam, int nu, int nv, float u0, float u1, float v0, float v1, uint32_t id, S surf, K keep) {
  std::vector<Vtx> V(size_t(nu + 1) * (nv + 1)); for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) { Vtx& a = V[size_t(j) * (nu + 1) + i]; a.u = mix(u0, u1, float(i) / nu); a.v = mix(v0, v1, float(j) / nv); a.p = surf(a.u, a.v); }
  for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) { auto P = [&](int x, int y) { return V[size_t(std::min(nv, std::max(0, y))) * (nu + 1) + std::min(nu, std::max(0, x))].p; }; Vtx& a = V[size_t(j) * (nu + 1) + i]; a.n = norm(cross(P(i + 1, j) - P(i - 1, j), P(i, j + 1) - P(i, j - 1))); toScreen(cam, a); }
  for (int j = 0; j < nv; j++) for (int i = 0; i < nu; i++) { const Vtx &a = V[size_t(j) * (nu + 1) + i], &b = V[size_t(j) * (nu + 1) + i + 1], &c = V[size_t(j + 1) * (nu + 1) + i], &d = V[size_t(j + 1) * (nu + 1) + i + 1]; if (!keep(a.u, a.v, d.u, d.v)) continue; tri(G, a, b, c, id); tri(G, b, d, c, id); }
}
struct Mesh { std::vector<V3> p, n; std::vector<float> uv; std::vector<uint32_t> f; };
template <class X> inline void mesh(GBuf& G, const Cam& cam, const Mesh& M, uint32_t id, X xf) { // xf(V3&p,V3&n)
  std::vector<Vtx> V(M.p.size()); for (size_t i = 0; i < V.size(); i++) { V[i].p = M.p[i]; V[i].n = M.n[i]; if (!M.uv.empty()) { V[i].u = M.uv[i * 2]; V[i].v = M.uv[i * 2 + 1]; } else V[i].u = V[i].v = 0; xf(V[i].p, V[i].n); toScreen(cam, V[i]); }
  for (size_t i = 0; i + 2 < M.f.size(); i += 3) tri(G, V[M.f[i]], V[M.f[i + 1]], V[M.f[i + 2]], id);
}
// low-discrepancy lens/pixel/time samples
inline void r2seq(int i, float& a, float& b) { a = fract(0.5f + 0.7548776662f * (i + 1)); b = fract(0.5f + 0.5698402910f * (i + 1)); }
inline void lens(int i, int n, float& x, float& y) { float r = std::sqrt((i + .5f) / n), a = i * 2.39996323f; x = r * std::cos(a); y = r * std::sin(a); }
// camera seen through lens point (lx,ly), focused at cam.focus; jx,jy = subpixel offset
inline Cam lensCam(const Cam& c, float lx, float ly, float jx, float jy) {
  Cam o = c; V3 off = c.X * (lx * c.aperture) + c.Y * (ly * c.aperture); o.pos = c.pos + off; // shear projection so that the focal plane stays fixed
  o.Z = c.Z - (c.X * (lx * c.aperture) + c.Y * (ly * c.aperture)) / c.focus; // direction to focus point along optical axis (unnormalised: keeps z metric)
  // project() uses dot(d,Z) for depth and X,Y for the image plane -> emulate shear by skewing X and Y
  o.Z = c.Z; o.X = c.X + c.Z * (lx * c.aperture / c.focus) + c.Z * (jx / (c.f * c.h * .5f)); o.Y = c.Y + c.Z * (ly * c.aperture / c.focus) + c.Z * (jy / (c.f * c.h * .5f)); return o; }
} // namespace film
