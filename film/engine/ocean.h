// Spectral ocean: three FFT cascades of deep-water waves, updated every frame. 1 unit = 10 m.
#pragma once
#include "util.h"
#include <complex>
#include <random>

struct Ocean {
  static constexpr int M = 256, NC = 3; typedef std::complex<float> cf;
  float size[NC] = {13.0f, 3.3f, 0.83f};
  std::vector<cf> h0[NC]; std::vector<float> om[NC];
  std::vector<float> f[NC][6];                       // height, dx, dz, slope x, slope z, foam
  std::vector<cf> tw; std::vector<int> rev;

  void init(float Hs, float wind, float dir, int seed) {
    std::mt19937 rng(seed); std::normal_distribution<float> g(0, 1);
    tw.resize(M / 2); rev.resize(M); int lg = 8;
    for (int i = 0; i < M / 2; i++) tw[i] = std::polar(1.f, 2 * 3.14159265f * i / M);
    for (int i = 0; i < M; i++) { int r = 0; for (int b = 0; b < lg; b++) r |= ((i >> b) & 1) << (lg - 1 - b); rev[i] = r; }
    double var = 0; float Lw = wind * wind / 0.981f, kc[NC + 1] = {0, 2 * 3.14159f / size[1] * 5, 2 * 3.14159f / size[2] * 5, 1e9f};
    for (int c = 0; c < NC; c++) {
      h0[c].assign(M * M, 0); om[c].assign(M * M, 0); for (auto& v : f[c]) v.assign(M * M + 32, 0);
      float dk = 2 * 3.14159265f / size[c];
      for (int y = 0; y < M; y++) for (int x = 0; x < M; x++) {
        float kx = (x < M / 2 ? x : x - M) * dk, kz = (y < M / 2 ? y : y - M) * dk, k = std::sqrt(kx * kx + kz * kz);
        cf n(g(rng), g(rng)); om[c][y * M + x] = std::sqrt(0.981f * k);
        if (k < 1e-5f || k < kc[c] || k >= kc[c + 1] || std::abs(x - M / 2) < 2 || std::abs(y - M / 2) < 2) continue;
        float cosw = (kx * std::cos(dir) + kz * std::sin(dir)) / k;
        float sp = std::exp(-1 / (k * Lw * k * Lw)) / (k * k * k * k) * (0.12f + std::pow(std::max(0.f, cosw), 3.f) + 0.25f * cosw * cosw) * std::exp(-k * k * 1.2e-5f);
        h0[c][y * M + x] = n * std::sqrt(sp * dk * dk * 0.5f); var += 2 * sp * dk * dk;
      }
    }
    float s = Hs / 4 / std::sqrt((float)var); for (auto& v : h0) for (cf& z : v) z *= s;
    // Ripples decide how moonlight breaks up: set the short cascades by the steepness we want to see.
    for (int c = 0; c < NC; c++) { double sl = 0; float dk = 2 * 3.14159265f / size[c];
      for (int y = 0; y < M; y++) for (int x = 0; x < M; x++) { float kx = (x < M / 2 ? x : x - M) * dk, kz = (y < M / 2 ? y : y - M) * dk; sl += 2 * std::norm(h0[c][y * M + x]) * (kx * kx + kz * kz); }
      float want[NC] = {0.105f, 0.115f, 0.120f}, q = want[c] / std::max(1e-6f, std::sqrt((float)sl)); if (c > 0) for (cf& z : h0[c]) z *= q; }
  }
  void fft(cf* a, int stride) const {
    cf b[M]; for (int i = 0; i < M; i++) b[rev[i]] = a[i * stride];
    for (int l = 2; l <= M; l <<= 1) for (int i = 0; i < M; i += l) for (int j = 0; j < l / 2; j++) {
      cf u = b[i + j], v = b[i + j + l / 2] * tw[j * (M / l)]; b[i + j] = u + v; b[i + j + l / 2] = u - v; }
    for (int i = 0; i < M; i++) a[i * stride] = b[i];
  }
  void update(float t, float chop = 0.95f) {
#pragma omp parallel for collapse(2) schedule(dynamic)
    for (int c = 0; c < NC; c++) for (int q = 0; q < 5; q++) {
      std::vector<cf> a(M * M); float dk = 2 * 3.14159265f / size[c];
      for (int y = 0; y < M; y++) for (int x = 0; x < M; x++) {
        int i = y * M + x, j = ((M - y) % M) * M + (M - x) % M; float w = om[c][i] * t; cf e(std::cos(w), std::sin(w));
        cf h = h0[c][i] * e + std::conj(h0[c][j] * e);
        float kx = (x < M / 2 ? x : x - M) * dk, kz = (y < M / 2 ? y : y - M) * dk, k = std::max(1e-6f, std::sqrt(kx * kx + kz * kz));
        a[i] = q == 0 ? h : q == 1 ? h * cf(0, -kx / k) : q == 2 ? h * cf(0, -kz / k) : q == 3 ? h * cf(0, kx) : h * cf(0, kz);
      }
      for (int y = 0; y < M; y++) fft(&a[y * M], 1);
      for (int x = 0; x < M; x++) fft(&a[x], M);
      for (int i = 0; i < M * M; i++) f[c][q][i] = a[i].real() * (q == 1 || q == 2 ? chop : 1.f);
    }
    for (int c = 0; c < NC; c++) { float id = M / size[c] * 0.5f;
#pragma omp parallel for schedule(static)
      for (int y = 0; y < M; y++) for (int x = 0; x < M; x++) {
        int xp = (x + 1) % M, xm = (x + M - 1) % M, yp = (y + 1) % M, ym = (y + M - 1) % M; auto& X = f[c][1]; auto& Z = f[c][2];
        float xx = (X[y * M + xp] - X[y * M + xm]) * id, zz = (Z[yp * M + x] - Z[ym * M + x]) * id, xz = (X[yp * M + x] - X[ym * M + x]) * id;
        f[c][5][y * M + x] = 1 - ((1 + xx) * (1 + zz) - xz * xz);
      } }
  }
  INL void tap(int c, F x, F z, F* o, int q0, int q1) const {
    F u = x * F(M / size[c]), v = z * F(M / size[c]), u0 = ffloor(u), v0 = ffloor(v), fu = u - u0, fv = v - v0;
    I m = M - 1, a = toi(u0) & m, b = toi(v0) & m, a1 = (a + I(1)) & m, b1 = (b + I(1)) & m; b = shl(b, 8); b1 = shl(b1, 8);
    for (int q = q0; q < q1; q++) { const float* p = f[c][q].data();
      o[q] += mix(mix(gather(p, b + a), gather(p, b + a1), fu), mix(gather(p, b1 + a), gather(p, b1 + a1), fu), fv); }
  }
  // o: height, dx, dz, slope x, slope z, foam
  INL void sample(F x, F z, F* o, int cascades = NC) const { for (int q = 0; q < 6; q++) o[q] = F(0.f); for (int c = 0; c < cascades; c++) tap(c, x, z, o, 0, 6); }
};
