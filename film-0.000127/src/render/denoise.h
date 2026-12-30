// denoise.h — a shot that is traced with few rays per pixel is rendered as two independent halves. Where the halves disagree there is noise,
// where they agree there is detail: non-local means, each half filtered with the weights found in the other (after Rousselle, Knaus, Zwicker 2012).
#pragma once
#include "film.h"
namespace film {
inline void denoise(Frame& A, Frame& B, int R = 6, int P = 2, float k = .55f) {   // A and B hold the mean of their own samples; the result is left in A
  const int W = A.w, H = A.h; const size_t N = size_t(W) * H; using Plane = std::vector<float>; std::vector<Plane> g[2]; Plane var(N), tmp(N);
  for (int h = 0; h < 2; h++) { const Frame& F = h ? B : A; g[h].assign(3, Plane(N)); for (size_t i = 0; i < N; i++) for (int c = 0; c < 3; c++) { float v = std::max(0.f, F.d[i * 4 + c]); g[h][c][i] = std::sqrt(v / (v + .8f)); } }   // roughly what the eye will see of it
  auto box = [&](Plane& a, int r) { const float n = 1.f / (2 * r + 1); for (int y = 0; y < H; y++) { float* p = &a[size_t(y) * W]; float* q = &tmp[size_t(y) * W]; float s = 0; for (int x = -r; x <= r; x++) s += p[std::min(W - 1, std::max(0, x))]; for (int x = 0; x < W; x++) { q[x] = s * n; s += p[std::min(W - 1, x + r + 1)] - p[std::max(0, x - r)]; } }
    Plane col(W, 0.f); auto row = [&](int y) { return &tmp[size_t(std::min(H - 1, std::max(0, y))) * W]; }; for (int y = -r; y <= r; y++) { const float* q = row(y); for (int x = 0; x < W; x++) col[x] += q[x]; } for (int y = 0; y < H; y++) { float* p = &a[size_t(y) * W]; const float *u = row(y + r + 1), *v = row(y - r); for (int x = 0; x < W; x++) { p[x] = col[x] * n; col[x] += u[x] - v[x]; } } };
  for (size_t i = 0; i < N; i++) { float s = 0; for (int c = 0; c < 3; c++) { float d = g[0][c][i] - g[1][c][i]; s += d * d; } var[i] = s / 6; } box(var, 3); for (float& v : var) v = std::max(v, 0.f);
  std::vector<float> out[2]; Plane sum[2]; for (int h = 0; h < 2; h++) { out[h].assign(N * 3, 0.f); sum[h].assign(N, 0.f); } Plane D(N);
  for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) { if (dx * dx + dy * dy > R * R + 1) continue;
    for (int h = 0; h < 2; h++) { const float *a = g[h][0].data(), *b = g[h][1].data(), *c = g[h][2].data(); 
      for (int y = 0; y < H; y++) { const int yq = std::min(H - 1, std::max(0, y + dy)); for (int x = 0; x < W; x++) { const size_t p = size_t(y) * W + x, q = size_t(yq) * W + std::min(W - 1, std::max(0, x + dx)); const float u = a[p] - a[q], v = b[p] - b[q], w = c[p] - c[q], vp = var[p], vq = var[q]; D[p] = ((u * u + v * v + w * w) * (1.f / 3) - (vp + std::min(vp, vq))) / (2e-6f + k * k * (vp + vq)); } }
      box(D, P); const std::vector<float>& src = h ? A.d : B.d; float *o = out[1 - h].data(), *S = sum[1 - h].data();
      for (int y = 0; y < H; y++) { const int yq = std::min(H - 1, std::max(0, y + dy)); for (int x = 0; x < W; x++) { const size_t p = size_t(y) * W + x, q = size_t(yq) * W + std::min(W - 1, std::max(0, x + dx)); const float e = std::max(0.f, D[p]), t = 1 + e * (.25f + e * .03125f), w = 1.f / (t * t * t * t); o[p * 3] += w * src[q * 4]; o[p * 3 + 1] += w * src[q * 4 + 1]; o[p * 3 + 2] += w * src[q * 4 + 2]; S[p] += w; } } } }
  for (size_t i = 0; i < N; i++) for (int c = 0; c < 3; c++) A.d[i * 4 + c] = .5f * (out[0][i * 3 + c] / sum[0][i] + out[1][i * 3 + c] / sum[1][i]);
}
} // namespace film
