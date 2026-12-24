// Multithreaded helpers called from the Python bake scripts through ctypes.
#include <omp.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <numeric>
#include <vector>
#include <random>

extern "C" {

// Cloud-in-cell mass deposit on a periodic n^3 mesh. Positions are in mesh units.
void cic_deposit(const float* x, const float* y, const float* z, int64_t N, int n, float* rho) {
  int T = omp_get_max_threads();
  int64_t n3 = (int64_t)n * n * n;
  std::vector<float*> buf(T);
#pragma omp parallel num_threads(T)
  {
    int id = omp_get_thread_num();
    float* r = id == 0 ? rho : (float*)calloc(n3, 4);
    if (id == 0) memset(rho, 0, n3 * 4);
    buf[id] = r;
#pragma omp for schedule(static)
    for (int64_t i = 0; i < N; i++) {
      float X = x[i], Y = y[i], Z = z[i];
      int ix = (int)floorf(X), iy = (int)floorf(Y), iz = (int)floorf(Z);
      float fx = X - ix, fy = Y - iy, fz = Z - iz;
      ix = ((ix % n) + n) % n; iy = ((iy % n) + n) % n; iz = ((iz % n) + n) % n;
      int jx = ix + 1 == n ? 0 : ix + 1, jy = iy + 1 == n ? 0 : iy + 1, jz = iz + 1 == n ? 0 : iz + 1;
      auto at = [&](int a, int b, int c) -> float& { return r[((int64_t)a * n + b) * n + c]; };
      at(ix, iy, iz) += (1 - fx) * (1 - fy) * (1 - fz); at(ix, iy, jz) += (1 - fx) * (1 - fy) * fz;
      at(ix, jy, iz) += (1 - fx) * fy * (1 - fz);       at(ix, jy, jz) += (1 - fx) * fy * fz;
      at(jx, iy, iz) += fx * (1 - fy) * (1 - fz);       at(jx, iy, jz) += fx * (1 - fy) * fz;
      at(jx, jy, iz) += fx * fy * (1 - fz);             at(jx, jy, jz) += fx * fy * fz;
    }
  }
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < n3; i++) for (int t = 1; t < T; t++) rho[i] += buf[t][i];
  for (int t = 1; t < T; t++) free(buf[t]);
}

static inline float cic_at(const float* g, int n, float X, float Y, float Z) {
  int ix = (int)floorf(X), iy = (int)floorf(Y), iz = (int)floorf(Z);
  float fx = X - ix, fy = Y - iy, fz = Z - iz;
  ix = ((ix % n) + n) % n; iy = ((iy % n) + n) % n; iz = ((iz % n) + n) % n;
  int jx = ix + 1 == n ? 0 : ix + 1, jy = iy + 1 == n ? 0 : iy + 1, jz = iz + 1 == n ? 0 : iz + 1;
  auto at = [&](int a, int b, int c) { return g[((int64_t)a * n + b) * n + c]; };
  return (1 - fx) * ((1 - fy) * ((1 - fz) * at(ix, iy, iz) + fz * at(ix, iy, jz)) + fy * ((1 - fz) * at(ix, jy, iz) + fz * at(ix, jy, jz)))
       + fx * ((1 - fy) * ((1 - fz) * at(jx, iy, iz) + fz * at(jx, iy, jz)) + fy * ((1 - fz) * at(jx, jy, iz) + fz * at(jx, jy, jz)));
}

void cic_gather(const float* g, int n, const float* x, const float* y, const float* z, int64_t N, float* out) {
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < N; i++) out[i] = cic_at(g, n, x[i], y[i], z[i]);
}

// Leapfrog kick: p -= f * grad(phi), with a central-difference gradient sampled by CIC.
void kick(const float* phi, int n, const float* x, const float* y, const float* z, float* px, float* py, float* pz, int64_t N, float f) {
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < N; i++) {
    float X = x[i], Y = y[i], Z = z[i];
    px[i] -= f * 0.5f * (cic_at(phi, n, X + 1, Y, Z) - cic_at(phi, n, X - 1, Y, Z));
    py[i] -= f * 0.5f * (cic_at(phi, n, X, Y + 1, Z) - cic_at(phi, n, X, Y - 1, Z));
    pz[i] -= f * 0.5f * (cic_at(phi, n, X, Y, Z + 1) - cic_at(phi, n, X, Y, Z - 1));
  }
}

void drift(float* x, const float* p, int64_t N, float f) {
#pragma omp parallel for simd schedule(static)
  for (int64_t i = 0; i < N; i++) x[i] += f * p[i];
}

// Sliced optimal transport: move A (in place) until its distribution matches B.
// Each step matches the 1-D histograms of both clouds along three random orthogonal axes.
void sliced_ot(float* ax, float* ay, float* az, const float* bx, const float* by, const float* bz, int64_t N, int iters, int seed) {
  const int B = 1 << 15;
  std::mt19937 rng(seed);
  std::normal_distribution<float> g(0, 1);
  std::vector<double> ca(B + 1), cb(B + 1);
  std::vector<float> d[3];
  for (auto& v : d) v.resize(N);
  int T = omp_get_max_threads();
  for (int it = 0; it < iters; it++) {
    float a[3], b[3], c[3];
    for (int k = 0; k < 3; k++) { a[k] = g(rng); b[k] = g(rng); }
    float l = sqrtf(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]); for (float& v : a) v /= l;
    float p = a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; for (int k = 0; k < 3; k++) b[k] -= p * a[k];
    l = sqrtf(b[0]*b[0] + b[1]*b[1] + b[2]*b[2]); for (float& v : b) v /= l;
    c[0] = a[1]*b[2] - a[2]*b[1]; c[1] = a[2]*b[0] - a[0]*b[2]; c[2] = a[0]*b[1] - a[1]*b[0];
    float* D[3] = {a, b, c};
    for (int k = 0; k < 3; k++) {
      float ux = D[k][0], uy = D[k][1], uz = D[k][2];
      float la = 1e30f, ha = -1e30f, lb = 1e30f, hb = -1e30f;
#pragma omp parallel for reduction(min:la,lb) reduction(max:ha,hb) schedule(static)
      for (int64_t i = 0; i < N; i++) {
        float s = ax[i]*ux + ay[i]*uy + az[i]*uz, t = bx[i]*ux + by[i]*uy + bz[i]*uz;
        la = std::min(la, s); ha = std::max(ha, s); lb = std::min(lb, t); hb = std::max(hb, t);
      }
      std::vector<std::vector<int64_t>> ha_(T, std::vector<int64_t>(B)), hb_(T, std::vector<int64_t>(B));
      float sa = B / std::max(ha - la, 1e-9f) * 0.99999f, sb = B / std::max(hb - lb, 1e-9f) * 0.99999f;
#pragma omp parallel num_threads(T)
      {
        auto& h1 = ha_[omp_get_thread_num()]; auto& h2 = hb_[omp_get_thread_num()];
#pragma omp for schedule(static)
        for (int64_t i = 0; i < N; i++) {
          h1[std::clamp((int)((ax[i]*ux + ay[i]*uy + az[i]*uz - la) * sa), 0, B - 1)]++;
          h2[std::clamp((int)((bx[i]*ux + by[i]*uy + bz[i]*uz - lb) * sb), 0, B - 1)]++;
        }
      }
      ca[0] = cb[0] = 0;
      for (int j = 0; j < B; j++) {
        int64_t s = 0, t = 0; for (int q = 0; q < T; q++) { s += ha_[q][j]; t += hb_[q][j]; }
        ca[j + 1] = ca[j] + (double)s / N; cb[j + 1] = cb[j] + (double)t / N;
      }
      // Compose cdf_a with the inverse cdf_b, tabulated on A's bins.
      std::vector<float> map(B + 1);
      int j = 0;
      for (int i = 0; i <= B; i++) {
        double q = ca[i];
        while (j < B - 1 && cb[j + 1] < q) j++;
        double w = cb[j + 1] - cb[j];
        double f = w > 0 ? std::clamp((q - cb[j]) / w, 0.0, 1.0) : 0.0;
        map[i] = (float)(lb + (j + f) / sb);
      }
      float* out = d[k].data();
#pragma omp parallel for schedule(static)
      for (int64_t i = 0; i < N; i++) {
        float s = ax[i]*ux + ay[i]*uy + az[i]*uz, f = (s - la) * sa;
        int q = std::clamp((int)f, 0, B - 1);
        out[i] = map[q] + (map[q + 1] - map[q]) * std::clamp(f - q, 0.f, 1.f) - s;
      }
    }
#pragma omp parallel for schedule(static)
    for (int64_t i = 0; i < N; i++) {
      float u = d[0][i], v = d[1][i], w = d[2][i];
      ax[i] += u*a[0] + v*b[0] + w*c[0]; ay[i] += u*a[1] + v*b[1] + w*c[1]; az[i] += u*a[2] + v*b[2] + w*c[2];
    }
  }
}

// Bijection between two nearly identical clouds: split both by the same median planes down to single points.
struct P { float c[3]; int32_t id; };
static void split(P* a, P* b, int64_t n, int32_t* match, int depth) {
  if (n <= 1) { if (n) match[a->id] = b->id; return; }
  float lo[3] = {1e30f, 1e30f, 1e30f}, hi[3] = {-1e30f, -1e30f, -1e30f};
  int64_t step = std::max<int64_t>(1, n / 4096);
  for (int64_t i = 0; i < n; i += step) for (int k = 0; k < 3; k++) { lo[k] = std::min(lo[k], b[i].c[k]); hi[k] = std::max(hi[k], b[i].c[k]); }
  int ax = 0; for (int k = 1; k < 3; k++) if (hi[k] - lo[k] > hi[ax] - lo[ax]) ax = k;
  int64_t m = n / 2;
  auto less = [ax](const P& p, const P& q) { return p.c[ax] < q.c[ax]; };
  std::nth_element(a, a + m, a + n, less);
  std::nth_element(b, b + m, b + n, less);
  if (depth < 6) {
#pragma omp task
    split(a, b, m, match, depth + 1);
#pragma omp task
    split(a + m, b + m, n - m, match, depth + 1);
#pragma omp taskwait
  } else { split(a, b, m, match, depth + 1); split(a + m, b + m, n - m, match, depth + 1); }
}
// match[i] = index in B assigned to grain i of A
void kd_match(const float* ax, const float* ay, const float* az, const float* bx, const float* by, const float* bz, int64_t N, int32_t* match) {
  std::vector<P> a(N), b(N);
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < N; i++) { a[i] = {{ax[i], ay[i], az[i]}, (int32_t)i}; b[i] = {{bx[i], by[i], bz[i]}, (int32_t)i}; }
#pragma omp parallel
#pragma omp single
  split(a.data(), b.data(), N, match, 0);
}

void permute4(const uint32_t* in, const int32_t* idx, int64_t N, uint32_t* out) {
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < N; i++) out[i] = in[idx[i]];
}
void permute1(const uint8_t* in, const int32_t* idx, int64_t N, uint8_t* out) {
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < N; i++) out[i] = in[idx[i]];
}
void permute2(const uint16_t* in, const int32_t* idx, int64_t N, uint16_t* out) {
#pragma omp parallel for schedule(static)
  for (int64_t i = 0; i < N; i++) out[i] = in[idx[i]];
}

// 2-D gradient noise over an array. px > 0 makes the x axis periodic.
void perlin2(const float* x, const float* y, int64_t N, int seed, int px, float* out) {
  const float A = 2 * 3.14159265358979f / 4294967296.f;
#pragma omp parallel for schedule(static)
  for (int64_t c = 0; c < N; c += 4096) {
    int64_t e = std::min(N, c + 4096);
#pragma omp simd
    for (int64_t i = c; i < e; i++) {
      float x0 = floorf(x[i]), y0 = floorf(y[i]), fx = x[i] - x0, fy = y[i] - y0;
      float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), s = 0;
      int32_t X = (int32_t)x0, Y = (int32_t)y0;
      for (int k = 0; k < 4; k++) {
        int dx = k & 1, dy = k >> 1; int32_t xi = X + dx, yi = Y + dy;
        if (px > 0) { xi = xi % px; xi += xi < 0 ? px : 0; }
        uint32_t h = (uint32_t)xi * 374761393u + (uint32_t)yi * 668265263u + (uint32_t)seed * 1274126177u;
        h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16;
        float a = (float)h * A;
        s += (cosf(a) * (fx - dx) + sinf(a) * (fy - dy)) * (dx ? u : 1 - u) * (dy ? v : 1 - v);
      }
      out[i] = s * 1.5f;
    }
  }
}

}  // extern "C"
