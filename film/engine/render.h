// Grain renderer: every frame projects all 16,777,216 grains through a thin lens into an HDR buffer.
//
//   evaluate -> light volume (self-shadowing) -> view volume (absorption) -> depth prepass (occlusion)
//            -> splat (depth of field, shutter blur) -> film (bloom, halation, tone curve)
#pragma once
#include "simd.h"
#include <omp.h>
#include <sys/mman.h>
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <vector>

constexpr int N = 1 << 24;
constexpr int CHUNK = 1 << 14;

template <class T> T* bigalloc(size_t n) {
  size_t bytes = (n * sizeof(T) + (2u << 20) - 1) & ~(size_t)((2u << 20) - 1);
  void* p = mmap(nullptr, bytes, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
  if (p == MAP_FAILED) { perror("mmap"); exit(1); }
  madvise(p, bytes, MADV_HUGEPAGE);
  return (T*)p;
}

// What a scene returns for 16 grains, in view space: x right, y up, z away from the lens.
struct Grain {
  V3 p;       // position
  V3 c;       // radiance times the grain's cross-section
  F occ;      // 1 = part of an opaque surface, 0 = free dust
  F lit;      // share of c that comes from the key light and can be shadowed
  F sig;      // how strongly the grain absorbs light passing through it
  F rad;      // physical radius in scene units, matters only very close to the lens
};

struct Look {
  float focal = 1.5f;                      // focal length in units of the short side of the frame
  float focus = 4, aperture = 0;           // blur radius in 1/1080 frame units for |z - focus| / z = 1
  float shutter = 0.5f;
  v3 light = {0.3f, 0.8f, -0.5f};          // direction towards the key light, view space
  float shadow = 0;                        // optical depth scale of the light volume
  v3 shC = {0, 0, 4}; float shR = 2;       // centre and radius of the light volume
  float absorb = 0, zn = 0.3f, zf = 20;    // view absorption and its depth range
  float occ = 0, occBias = 0.01f, occSoft = 0.02f, soft = 0; int occFill = 1;   // soft: extra depth tolerance for grains that ask for it (thin feathers must not hide themselves)
  float exposure = 1, bloom = 0.10f, halation = 0.04f, streak = 0.0f, vignette = 0.35f;
  float sat = 1.0f, contrast = 1.0f, toe = 0.0f;
  v3 lift = {0, 0, 0}, gain = {1, 1, 1};
  float veil = 0;                          // fades the frame to black
};

inline Look mixLook(const Look& a, const Look& b, float t) {
  Look r = a;
#define L1(f) r.f = lerp(a.f, b.f, t)
  L1(focal); L1(aperture); L1(shutter); L1(shadow); L1(shR); L1(absorb); L1(zn); L1(zf); L1(occ); L1(occBias); L1(occSoft); L1(soft);
  L1(bloom); L1(halation); L1(streak); L1(vignette); L1(sat); L1(contrast); L1(toe); L1(lift); L1(gain); L1(shC); L1(veil);
#undef L1
  r.focus = std::exp(lerp(std::log(a.focus), std::log(b.focus), t));
  r.exposure = std::exp(lerp(std::log(a.exposure), std::log(b.exposure), t));
  r.light = norm(lerp(a.light, b.light, t));
  r.occFill = t < 0.5f ? a.occFill : b.occFill;
  return r;
}

typedef std::function<void(int, Grain&)> EvalFn;

struct Renderer {
  int W, H, T;
  float S;                                 // pixels per 1/1080 of the short side
  float *X, *Y, *Z, *R, *G, *B, *PX, *PY;  // PX, PY: last frame's screen positions
  uint32_t* Q; uint16_t* RD;
  std::vector<float*> img, zb;             // per-thread HDR and depth
  float *plane[3], *depth, *tmp;
  static constexpr int LU = 256, LW = 128; // light volume
  int CX, CY; static constexpr int CZ = 96;// view volume
  std::vector<float*> lv, cv;
  bool havePrev = false; int skip = 1;      // skip > 1: draft quality, one packet in `skip` stands for its neighbours
  double tm[6] = {0};

  Renderer(int w, int h) : W(w), H(h) {
    kernels(); T = omp_get_max_threads();
    S = std::min(W, H) / 1080.f;
    for (float** p : {&X, &Y, &Z, &R, &G, &B, &PX, &PY}) *p = bigalloc<float>(N);
    Q = bigalloc<uint32_t>(N); RD = bigalloc<uint16_t>(N);
    size_t px = (size_t)W * H;
    for (int t = 0; t < T; t++) { img.push_back(bigalloc<float>(px * 4)); zb.push_back(bigalloc<float>(px)); }
    for (auto& p : plane) p = bigalloc<float>(px + 64);
    depth = bigalloc<float>(px + 64); tmp = bigalloc<float>(px + 64);
    CX = (int)std::ceil(W / (6 * S)); CY = (int)std::ceil(H / (6 * S));
    for (int t = 0; t < T; t++) { lv.push_back(bigalloc<float>((size_t)LU * LU * LW)); cv.push_back(bigalloc<float>((size_t)CX * CY * CZ)); }
  }

  // Positions only, to seed the shutter blur of the first frame in a run.
  void prime(const EvalFn& f, const Look& L) {
    float foc = L.focal * std::min(W, H) * zoom;
#pragma omp parallel for schedule(dynamic)
    for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
      Grain g; f(i, g);
      F iz = F(foc) / fmax(g.p.z, 1e-3f);
      M bad = g.p.z < F(0.02f);
      store(PX + i, sel(bad, F(1e9f), F(OX) + g.p.x * iz)); store(PY + i, sel(bad, F(1e9f), F(OY) - g.p.y * iz));
    }
    havePrev = true;
  }

  static INL uint32_t pack(float a, float b, float c) { return (uint32_t)(a * 255) | (uint32_t)(b * 255) << 8 | (uint32_t)(c * 63.75f) << 16; }

  // --- shot list: a window into the frame, and how many of the grains are alight ---
  float OX = 0, OY = 0, zoom = 1; double lit = N; int first = 0;                      // first: the serial number that lights up before all others
  void window(float z, float cx, float cy) { zoom = z; OX = W * 0.5f - cx * W * z; OY = H * 0.5f + cy * H * z; }      // (cx, cy): the point of the full frame, from its centre in frame widths and heights, that moves to the middle
  // A shuffle of the serial numbers 0 .. 2^24-1: every step is a bijection, so "rank < n" lights exactly n grains.
  static INL I rank(I id) { const I m((int)0xFFFFFF); I x = (id * I((int)0x5F3759D) + I(0x3C6EF3)) & m; x = x ^ shr(x, 11); x = (x * I((int)0x2545F49)) & m; x = x ^ shr(x, 13); x = (x * I((int)0x9E3779B)) & m; return x ^ shr(x, 12); }

  void render(const EvalFn& f, const Look& L) {
    double t0 = omp_get_wtime();
    const float foc = L.focal * std::min(W, H) * zoom;
    // 1. evaluate every grain
#pragma omp parallel for schedule(dynamic)
    for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
      Grain g; f(i, g);
      store(X + i, g.p.x); store(Y + i, g.p.y); store(Z + i, g.p.z);
      store(R + i, g.c.x); store(G + i, g.c.y); store(B + i, g.c.z);
      I q = toi(sat(g.occ) * F(255.f)) | shl(toi(sat(g.lit) * F(255.f)), 8) | shl(toi(clampf(g.sig, 0.f, 4.f) * F(63.75f)), 16);
      storei((int32_t*)Q + i, q); store_f16(RD + i, g.rad);
    }
    double t1 = omp_get_wtime(); tm[0] += t1 - t0;

    // 2. light volume: optical depth from each cell towards the key light
    v3 lw = norm(L.light), lu = norm(cross(std::fabs(lw.y) < 0.9f ? v3{0, 1, 0} : v3{1, 0, 0}, lw)), lvv = cross(lw, lu);
    const float ls = LU * 0.5f / L.shR, lws = LW * 0.5f / L.shR;
    const bool doShadow = L.shadow > 0, doAbsorb = L.absorb > 0, doOcc = L.occ > 0;
    if (doShadow) {
      const size_t cells = (size_t)LU * LU * LW;
#pragma omp parallel
      {
        float* g = lv[omp_get_thread_num()]; memset(g, 0, cells * 4);
#pragma omp for schedule(dynamic)
        for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
          I q = loadi((int32_t*)Q + i); I s = shr(q, 16) & I(255);
          __mmask16 on = _mm512_cmpgt_epi32_mask(s.v, _mm512_setzero_si512());
          if (!on) continue;
          V3 p(load(X + i) - F(L.shC.x), load(Y + i) - F(L.shC.y), load(Z + i) - F(L.shC.z));
          I id = iota(i);
          F a = dot(p, splat(lu)) * F(ls) + F(LU * 0.5f) + rnd(id, 21) - F(0.5f);
          F b = dot(p, splat(lvv)) * F(ls) + F(LU * 0.5f) + rnd(id, 22) - F(0.5f);
          F w = dot(p, splat(lw)) * F(lws) + F(LW * 0.5f) + rnd(id, 23) - F(0.5f);
          M in = (a >= F(0.f)) & (a < F(LU)) & (b >= F(0.f)) & (b < F(LU)) & (w >= F(0.f)) & (w < F(LW));
          on &= in.m; if (!on) continue;
          I k = (toi(b) * I(LU) + toi(a)) * I(LW) + toi(w);
          alignas(64) int32_t kk[16]; alignas(64) float ww[16];
          storei(kk, k); store(ww, tof(s));
          for (uint32_t m = on; m; m &= m - 1) { int j = __builtin_ctz(m); g[kk[j]] += ww[j]; }
        }
      }
      const float k = L.shadow * skip * (float)LU * LU / N / 63.75f;
#pragma omp parallel for schedule(static)
      for (int col = 0; col < LU * LU; col++) {
        float* o = lv[0] + (size_t)col * LW; float acc = 0;
        for (int w = LW - 1; w >= 0; w--) {
          float d = 0; for (int t = 0; t < T; t++) d += lv[t][(size_t)col * LW + w];
          acc += d * 0.5f; o[w] = std::exp(-k * acc); acc += d * 0.5f;
        }
      }
    }

    // 3. view volume: absorption between the lens and each cell
    const float lzn = std::log(L.zn), lzk = CZ / (std::log(L.zf) - lzn);
    const float cpx = 1.f / (6 * S);
    if (doAbsorb) {
      const size_t cells = (size_t)CX * CY * CZ;
#pragma omp parallel
      {
        float* g = cv[omp_get_thread_num()]; memset(g, 0, cells * 4);
#pragma omp for schedule(dynamic)
        for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
          I q = loadi((int32_t*)Q + i); I s = shr(q, 16) & I(255);
          __mmask16 on = _mm512_cmpgt_epi32_mask(s.v, _mm512_setzero_si512());
          F z = load(Z + i); on &= (z > F(L.zn)).m; if (!on) continue;
          I id = iota(i);
          F iz = F(foc) / z;
          F a = (F(OX) + load(X + i) * iz) * F(cpx) + rnd(id, 24) - F(0.5f);
          F b = (F(OY) - load(Y + i) * iz) * F(cpx) + rnd(id, 25) - F(0.5f);
          F w = (flog(z) - F(lzn)) * F(lzk) + rnd(id, 26) - F(0.5f);
          M in = (a >= F(0.f)) & (a < F(CX)) & (b >= F(0.f)) & (b < F(CY)) & (w >= F(0.f)) & (w < F(CZ));
          on &= in.m; if (!on) continue;
          I k = (toi(b) * I(CX) + toi(a)) * I(CZ) + toi(w);
          alignas(64) int32_t kk[16]; alignas(64) float ww[16];
          storei(kk, k); store(ww, tof(s) * sq(F(L.focus) / z));
          for (uint32_t m = on; m; m &= m - 1) { int j = __builtin_ctz(m); g[kk[j]] += ww[j]; }
        }
      }
      const float k = L.absorb * skip * (float)CX * CY / N / 63.75f;
#pragma omp parallel for schedule(static)
      for (int col = 0; col < CX * CY; col++) {
        float* o = cv[0] + (size_t)col * CZ; float acc = 0;
        for (int w = 0; w < CZ; w++) {
          float d = 0; for (int t = 0; t < T; t++) d += cv[t][(size_t)col * CZ + w];
          acc += d * 0.5f; o[w] = std::exp(-k * acc); acc += d * 0.5f;
        }
      }
    }
    double t2 = omp_get_wtime(); tm[1] += t2 - t1;

    // 4. depth of the nearest opaque surface
    if (doOcc) {
      const size_t px = (size_t)W * H; fine = false;
#pragma omp parallel
      {
        float* zz = zb[omp_get_thread_num()];
        for (size_t i = 0; i < px; i += 16) _mm512_storeu_ps(zz + i, _mm512_set1_ps(1e9f));
#pragma omp for schedule(dynamic)
        for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
          I q = loadi((int32_t*)Q + i) & I(255);
          __mmask16 on = _mm512_cmpgt_epi32_mask(q.v, _mm512_set1_epi32(127)); { __mmask16 hair = on & _mm512_cmplt_epi32_mask(q.v, _mm512_set1_epi32(FINE)); if (hair) { on ^= hair;
#pragma omp atomic write
            fine = true; } }
          F z = load(Z + i); on &= (z > F(0.05f)).m; if (!on) continue;
          F iz = F(foc) / z;
          F a = F(OX) + load(X + i) * iz, b = F(OY) - load(Y + i) * iz;
          on &= ((a >= F(0.f)) & (a < F(W)) & (b >= F(0.f)) & (b < F(H))).m; if (!on) continue;
          I k = toi(b) * I(W) + toi(a);
          alignas(64) int32_t kk[16]; alignas(64) float ww[16];
          storei(kk, k); store(ww, z);
          alignas(64) float hh[16]; store(hh, load_f16(RD + i) * iz);
          for (uint32_t m = on; m; m &= m - 1) {
            int j = __builtin_ctz(m), h = hh[j] < 1.f ? 0 : std::min(9, (int)(hh[j] * 0.8f));      // a coarse grain hides as much as the patch it stands for
            if (!h) { if (ww[j] < zz[kk[j]]) zz[kk[j]] = ww[j]; continue; }
            int x = kk[j] % W, y = kk[j] / W; for (int yy = std::max(0, y - h); yy <= std::min(H - 1, y + h); yy++) for (int xx = std::max(0, x - h); xx <= std::min(W - 1, x + h); xx++) { float& q = zz[(size_t)yy * W + xx]; if (ww[j] < q) q = ww[j]; }
          }
        }
#pragma omp for schedule(static)
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
          float m = zb[0][(size_t)y * W + x];
          for (int t = 1; t < T; t++) m = std::min(m, zb[t][(size_t)y * W + x]);
          depth[(size_t)y * W + x] = m;
        }
      }
      // Morphological closing seals pinholes without fattening silhouettes.
      int r = std::max(1, (int)std::lround(L.occFill * S));
      if (L.occFill > 0) { morph(depth, r, true); morph(depth, r, false); }
      if (fine) fineDepth(skip, foc);
    }
    double t3 = omp_get_wtime(); tm[2] += t3 - t2;

    // 5. splat
    const float ap = L.aperture * S * zoom, lod = 11.f * S * S;
    const bool few = lit < N; const float dot_ = few ? std::min(9.f * S, 0.35f * std::sqrt((float)W * H / (float)std::max(1., lit))) : 0.f, gain = few ? std::min((float)(N / std::max(1., lit)), 6.f * 3.14159f * dot_ * dot_ * N / ((float)W * H)) : 1.f;
#pragma omp parallel
    {
      float* im = img[omp_get_thread_num()]; memset(im, 0, (size_t)W * H * 16);
#pragma omp for schedule(dynamic)
      for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
        F z = load(Z + i); M ok = z > F(0.02f);
        F iz = F(foc) / fmax(z, 1e-3f);
        F sx = F(OX) + load(X + i) * iz, sy = F(OY) - load(Y + i) * iz;
        F px = load(PX + i), py = load(PY + i);
        store(PX + i, sel(ok, sx, F(1e9f))); store(PY + i, sel(ok, sy, F(1e9f)));
        ok = ok & (sx > F(-W * 0.25f)) & (sx < F(W * 1.25f)) & (sy > F(-H * 0.25f)) & (sy < F(H * 1.25f));
        if (!any(ok)) continue;
        I id = iota(i);
        // circle of confusion plus the grain's own size
        F coc = fabsf_(z - F(L.focus)) / fmax(z, 0.05f) * F(ap);
        F own = sq(load_f16(RD + i) * iz) + F(dot_ * dot_), r = fmin(fsqrt(coc * coc + own), F(90.f * S));
        F keep = fmin(F(1.f), (F(lod) + own * F(4.f)) / fmax(r * r, 1e-6f));      // thin out bokeh, never the patches that make a surface
        ok = ok & (rnd(id, 31) < keep);
        if (!any(ok)) continue;
        V3 col(load(R + i), load(G + i), load(B + i));
        F e = sq(iz) / keep;
        if (few) { F rk = tof(rank(id) ^ rank(I(first))); ok = ok & (rk < F((float)lit)); if (!any(ok)) continue; e = e * F(gain) * sat((F((float)lit) - rk) * F(1.f / std::max(1.f, 0.10f * (float)lit)) + F(lit < 12 ? 1.f : 0.f)); }
        I q = loadi((int32_t*)Q + i);
        F lit = tof(shr(q, 8) & I(255)) * F(1.f / 255);
        if (doShadow) {
          V3 p(load(X + i) - F(L.shC.x), load(Y + i) - F(L.shC.y), load(Z + i) - F(L.shC.z));
          F a = dot(p, splat(lu)) * F(ls) + F(LU * 0.5f) + rnd(id, 27) - F(0.5f);
          F b = dot(p, splat(lvv)) * F(ls) + F(LU * 0.5f) + rnd(id, 28) - F(0.5f);
          F w = dot(p, splat(lw)) * F(lws) + F(LW * 0.5f) + rnd(id, 29) - F(0.5f);
          M in = (a >= F(0.f)) & (a < F(LU)) & (b >= F(0.f)) & (b < F(LU)) & (w >= F(0.f)) & (w < F(LW));
          I k = (imin(imax(toi(b), 0), LU - 1) * I(LU) + imin(imax(toi(a), 0), LU - 1)) * I(LW) + imin(imax(toi(w), 0), LW - 1);
          F tr = sel(in, gather(lv[0], k), F(1.f));
          e = e * mix(F(1.f), tr, lit);
        }
        if (doAbsorb) {
          F a = clampf(sx * F(cpx) - F(0.5f), 0.f, CX - 1.001f), b = clampf(sy * F(cpx) - F(0.5f), 0.f, CY - 1.001f);
          F w = clampf((flog(z) - F(lzn)) * F(lzk) - F(0.5f), 0.f, CZ - 1.001f);
          F a0 = ffloor(a), b0 = ffloor(b), w0 = ffloor(w), fa = a - a0, fb = b - b0, fw = w - w0;
          I k = (toi(b0) * I(CX) + toi(a0)) * I(CZ) + toi(w0); const float* C = cv[0];
          auto L2 = [&](I q2) { return mix(gather(C, q2), gather(C, q2 + I(1)), fw); };
          e = e * mix(mix(L2(k), L2(k + I(CZ)), fa), mix(L2(k + I(CX * CZ)), L2(k + I(CX * CZ + CZ)), fa), fb);
        }
        if (doOcc) {
          I k = toi(clampf(sy, 0.f, H - 1.f)) * I(W) + toi(clampf(sx, 0.f, W - 1.f));
          F dz = (z - gather(depth, k)) / z;
          F bias = F(L.occBias) + lit * F(L.soft); e = e * (F(1.f) - F(L.occ) * sstep(bias, bias + F(L.occSoft), dz));
        }
        // shutter: slide each grain back along its screen path by a fixed random share of the exposure
        F mvx = sel(px > F(1e8f), F(0.f), px - sx), mvy = sel(px > F(1e8f), F(0.f), py - sy);
        F ml = fsqrt(mvx * mvx + mvy * mvy);
        F lim = fmin(F(1.f), F(260.f * S) / fmax(ml, 1e-3f));
        mvx = mvx * lim * F(L.shutter); mvy = mvy * lim * F(L.shutter); ml = ml * lim * F(L.shutter);
        F u = rnd(id, 32); const uint32_t sf = (own > coc * coc * F(0.5f)).m;
        alignas(64) float ax[16], ay[16], ar[16], cr[16], cg[16], cb[16], mx[16], my[16], uu[16], al[16];
        store(ax, sx); store(ay, sy); store(ar, r); store(mx, mvx); store(my, mvy); store(uu, u); store(al, ml);
        store(cr, col.x * e); store(cg, col.y * e); store(cb, col.z * e);
        for (uint32_t m = ok.m; m; m &= m - 1) {
          int j = __builtin_ctz(m);
          __m128 cc = _mm_setr_ps(cr[j], cg[j], cb[j], 0);
          int n = al[j] < 1.5f * S ? 1 : std::min({24, 1 + (int)(al[j] / (0.5f * S + 0.8f * ar[j])), 3 + (int)(std::max({cr[j], cg[j], cb[j]}) * 30.f / (ar[j] * ar[j] + 0.6f))});      // a dim grain in a crowd needs few steps, a lone spark must draw a line
          if (n > 1) cc = _mm_mul_ps(cc, _mm_set1_ps(1.f / n));
          for (int s = 0; s < n; s++) { float q2 = n == 1 ? 0.5f : (s + uu[j]) / n; put(im, ax[j] + mx[j] * q2, ay[j] + my[j] * q2, ar[j], cc, sf >> j & 1); }
        }
      }
    }
    havePrev = true;
    // merge threads into planes
#pragma omp parallel for schedule(static)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      size_t k = (size_t)y * W + x; __m128 s = _mm_load_ps(img[0] + k * 4);
      for (int t = 1; t < T; t++) s = _mm_add_ps(s, _mm_load_ps(img[t] + k * 4));
      alignas(16) float v[4]; _mm_store_ps(v, s);
      plane[0][k] = v[0]; plane[1][k] = v[1]; plane[2][k] = v[2];
    }
    double t4 = omp_get_wtime(); tm[3] += t4 - t3;
  }

  // Hairs are thinner than the closing kernel, which would weld neighbours into blocks. They ask for less than full opacity (occ between .5 and .88) and are laid over the sealed depth instead.
  static constexpr int FINE = 225; bool fine = false;
  void fineDepth(int skip, float foc) {
    const size_t px = (size_t)W * H;
#pragma omp parallel
    {
      float* zz = zb[omp_get_thread_num()];
      for (size_t i = 0; i < px; i += 16) _mm512_storeu_ps(zz + i, _mm512_set1_ps(1e9f));
#pragma omp for schedule(dynamic)
      for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16 * skip) {
        I q = loadi((int32_t*)Q + i) & I(255); __mmask16 on = _mm512_cmpgt_epi32_mask(q.v, _mm512_set1_epi32(127)) & _mm512_cmplt_epi32_mask(q.v, _mm512_set1_epi32(FINE)); if (!on) continue;
        F z = load(Z + i); on &= (z > F(0.05f)).m; if (!on) continue;
        F iz = F(foc) / z, a = F(OX) + load(X + i) * iz, b = F(OY) - load(Y + i) * iz; on &= ((a >= F(1.f)) & (a < F(W - 1.f)) & (b >= F(1.f)) & (b < F(H - 1.f))).m; if (!on) continue;
        alignas(64) float aa[16], bb[16], ww[16], hh[16]; store(aa, a); store(bb, b); store(ww, z); store(hh, load_f16(RD + i) * iz);
        for (uint32_t m = on; m; m &= m - 1) {
          int j = __builtin_ctz(m); float h = std::min(hh[j], 1.f); int x0 = (int)(aa[j] - h), x1 = (int)(aa[j] + h), y0 = (int)(bb[j] - h), y1 = (int)(bb[j] + h);
          for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { float& t = zz[(size_t)y * W + x]; if (ww[j] < t) t = ww[j]; }
        }
      }
#pragma omp for schedule(static)
      for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { size_t k = (size_t)y * W + x; float m = depth[k]; for (int t = 0; t < T; t++) m = std::min(m, zb[t][k]); depth[k] = m; }
    }
  }

  // One grain: a bilinear point when sharp, a soft-edged disc when blurred or close.
  // Small discs come from a table of round kernels, one for every eighth of a pixel and normalised each time: equal grains give equal light wherever they land, and a lone star is round.
  static constexpr int KR = 13, KS = 8; float* kern = nullptr;
  void kernels() {
    kern = (float*)aligned_alloc(64, sizeof(float) * 64 * KR * KS * KS);
    for (int q = 0; q < KR * KS * KS; q++) {
      float r = 0.8f + (q / (KS * KS)) * (1.8f / (KR - 1)), R = std::min(4.f, (r * 1.22f + 0.45f) * 1.095f), fy = (q / KS % KS + 0.5f) / KS, fx = (q % KS + 0.5f) / KS, s = 0; float* w = kern + q * 64;
      for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) { float dx = i - 3 - fx, dy = j - 3 - fy; s += w[j * 8 + i] = std::max(0.f, 1 - (dx * dx + dy * dy) / (R * R)); }
      for (int i = 0; i < 64; i++) w[i] /= s;
    }
  }
  INL void add(float* im, int x, int y, __m128 c, float w) { if (x < 0 || y < 0 || x >= W || y >= H) return; float* p = im + ((size_t)y * W + x) * 4; _mm_store_ps(p, _mm_add_ps(_mm_load_ps(p), _mm_mul_ps(c, _mm_set1_ps(w)))); }
  INL void put(float* im, float x, float y, float r, __m128 c, bool surf) {
    if (r < 0.8f) {
      x -= 0.5f; y -= 0.5f;
      int ix = (int)std::floor(x), iy = (int)std::floor(y); float fx = x - ix, fy = y - iy;
      if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) { add(im, ix, iy, c, (1 - fx) * (1 - fy)); add(im, ix + 1, iy, c, fx * (1 - fy)); add(im, ix, iy + 1, c, (1 - fx) * fy); add(im, ix + 1, iy + 1, c, fx * fy); return; }
      float* p = im + ((size_t)iy * W + ix) * 4; float* q = p + (size_t)W * 4;
      _mm_store_ps(p, _mm_add_ps(_mm_load_ps(p), _mm_mul_ps(c, _mm_set1_ps((1 - fx) * (1 - fy)))));
      _mm_store_ps(p + 4, _mm_add_ps(_mm_load_ps(p + 4), _mm_mul_ps(c, _mm_set1_ps(fx * (1 - fy)))));
      _mm_store_ps(q, _mm_add_ps(_mm_load_ps(q), _mm_mul_ps(c, _mm_set1_ps((1 - fx) * fy))));
      _mm_store_ps(q + 4, _mm_add_ps(_mm_load_ps(q + 4), _mm_mul_ps(c, _mm_set1_ps(fx * fy))));
      return;
    }
    if (r < 2.6f) {
      int k = std::min(KR - 1, (int)((r - 0.8f) * ((KR - 1) / 1.8f) + 0.5f)); x -= 0.5f; y -= 0.5f; int ix = (int)std::floor(x), iy = (int)std::floor(y);
      const float* w = kern + (size_t)((k * KS + std::min(KS - 1, (int)((y - iy) * KS))) * KS + std::min(KS - 1, (int)((x - ix) * KS))) * 64; const int lo = k < 3 ? 2 : 0, hi = 8 - lo; ix -= 3; iy -= 3;
      if (ix + lo < 0 || iy + lo < 0 || ix + hi > W || iy + hi > H) { for (int j = lo; j < hi; j++) for (int i = lo; i < hi; i++) add(im, ix + i, iy + j, c, w[j * 8 + i]); return; }
      const __m512i ex = _mm512_setr_epi32(0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3); const __m512 C = _mm512_broadcast_f32x4(c);
      for (int j = lo; j < hi; j++) for (int i = lo; i < hi; i += 4) { float* p = im + ((size_t)(iy + j) * W + ix + i) * 4; _mm512_storeu_ps(p, _mm512_fmadd_ps(C, _mm512_permutexvar_ps(ex, _mm512_castps128_ps512(_mm_loadu_ps(w + j * 8 + i))), _mm512_loadu_ps(p))); }
      return;
    }
    // larger ones are drawn four pixels at a time: patches of a surface fall off smoothly so that they melt together, bokeh keeps the flat disc and bright rim of a real lens
    const float R = surf ? (r * 1.22f + 0.45f) * 1.095f : r + 0.5f, rim = !surf && r > 4 ? 0.35f : 0.f, norm = surf ? 2.f / (3.14159f * R * R) : 1.f / (3.14159f * (r * r + 1.f / 12) * (1 + rim * 0.5f));
    const int y0 = std::max(0, (int)std::ceil(y - R - 0.5f)), y1 = std::min(H - 1, (int)std::floor(y + R - 0.5f));
    const __m512 K = _mm512_broadcast_f32x4(_mm_mul_ps(c, _mm_set1_ps(norm))), one = _mm512_set1_ps(1.f), off = _mm512_setr_ps(0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3), four = _mm512_set1_ps(4.f), RO = _mm512_set1_ps(R), q = _mm512_set1_ps(surf ? -1.f / (R * R) : rim / (r * r));
    for (int yy = y0; yy <= y1; yy++) {
      const float dy = yy + 0.5f - y, h2 = R * R - dy * dy; if (h2 <= 0) continue;
      const float hx = std::sqrt(h2); const int xa = std::max(0, (int)std::ceil(x - hx - 0.5f)), xb = std::min(W - 1, (int)std::floor(x + hx - 0.5f));
      float* p = im + ((size_t)yy * W + xa) * 4; __m512 dx = _mm512_add_ps(_mm512_set1_ps(xa + 0.5f - x), off); const __m512 dy2 = _mm512_set1_ps(dy * dy + 1e-6f);
      for (int n = xb - xa + 1; n > 0; n -= 4, p += 16, dx = _mm512_add_ps(dx, four)) {
        const __mmask16 m = n >= 4 ? 0xFFFF : (__mmask16)((1u << (n * 4)) - 1); const __m512 d2 = _mm512_fmadd_ps(dx, dx, dy2); __m512 w = _mm512_fmadd_ps(d2, q, one);
        if (!surf) w = _mm512_mul_ps(w, _mm512_min_ps(one, _mm512_fnmadd_ps(d2, _mm512_rsqrt14_ps(d2), RO)));
        _mm512_mask_storeu_ps(p, m, _mm512_fmadd_ps(K, _mm512_max_ps(w, _mm512_setzero_ps()), _mm512_maskz_loadu_ps(m, p)));
      }
    }
  }

  void morph(float* a, int r, bool mn) {
#pragma omp parallel for schedule(static)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      const float* s = a + (size_t)y * W; float m = s[x];
      for (int k = std::max(0, x - r); k <= std::min(W - 1, x + r); k++) m = mn ? std::min(m, s[k]) : std::max(m, s[k]);
      tmp[(size_t)y * W + x] = m;
    }
#pragma omp parallel for schedule(static)
    for (int y = 0; y < H; y++) {
      int a0 = std::max(0, y - r), a1 = std::min(H - 1, y + r); float* o = a + (size_t)y * W;
      memcpy(o, tmp + (size_t)a0 * W, W * 4);
      for (int k = a0 + 1; k <= a1; k++) { const float* s = tmp + (size_t)k * W;
        for (int x = 0; x < W; x++) o[x] = mn ? std::min(o[x], s[x]) : std::max(o[x], s[x]); }
    }
  }

  // ---- film -----------------------------------------------------------------------------------
  static void half(const float* a, int w, int h, float* o, int ow, int oh) {
#pragma omp parallel for schedule(static)
    for (int y = 0; y < oh; y++) for (int x = 0; x < ow; x++) {
      // 4x4 tent: smooth enough that bloom never shimmers on sub-pixel sparkles
      float s = 0; static const float k[4] = {0.125f, 0.375f, 0.375f, 0.125f};
      for (int j = 0; j < 4; j++) { int yy = std::clamp(2 * y - 1 + j, 0, h - 1);
        const float* p = a + (size_t)yy * w; float q = 0;
        for (int i = 0; i < 4; i++) q += k[i] * p[std::clamp(2 * x - 1 + i, 0, w - 1)];
        s += k[j] * q; }
      o[(size_t)y * ow + x] = s;
    }
  }
  static void upAdd(const float* a, int w, int h, float* o, int ow, int oh, float ga, float go) {
#pragma omp parallel for schedule(static)
    for (int y = 0; y < oh; y++) {
      float fy = (y + 0.5f) * h / oh - 0.5f; int iy = (int)std::floor(fy); fy -= iy;
      const float* p = a + (size_t)std::clamp(iy, 0, h - 1) * w; const float* q = a + (size_t)std::clamp(iy + 1, 0, h - 1) * w;
      for (int x = 0; x < ow; x++) {
        float fx = (x + 0.5f) * w / ow - 0.5f; int ix = (int)std::floor(fx); fx -= ix;
        int a0 = std::clamp(ix, 0, w - 1), a1 = std::clamp(ix + 1, 0, w - 1);
        float v = (1 - fy) * ((1 - fx) * p[a0] + fx * p[a1]) + fy * ((1 - fx) * q[a0] + fx * q[a1]);
        o[(size_t)y * ow + x] = o[(size_t)y * ow + x] * go + v * ga;
      }
    }
  }

  std::vector<std::vector<float>> pyr[3];

  // Develops the HDR planes into 16-bit display RGB.
  void develop(const Look& L, uint16_t* out) {
    double t0 = omp_get_wtime();
    const int LV = 8;
    std::vector<int> pw(LV + 1), ph(LV + 1); pw[0] = W; ph[0] = H;
    for (int l = 1; l <= LV; l++) { pw[l] = std::max(1, (pw[l - 1] + 1) / 2); ph[l] = std::max(1, (ph[l - 1] + 1) / 2); }
    static const float wt[LV + 1] = {0, 0.26f, 0.20f, 0.16f, 0.13f, 0.10f, 0.08f, 0.05f, 0.02f};
    std::vector<float> wide[3], str[3];
    for (int c = 0; c < 3; c++) {
      auto& P = pyr[c]; P.resize(LV + 1);
      // Exposure first, then a soft knee so single hot grains cannot flood the glare.
      size_t px = (size_t)W * H; float ex = L.exposure * skip;
#pragma omp parallel for simd schedule(static)
      for (size_t i = 0; i < px; i++) plane[c][i] *= ex;
      for (int l = 1; l <= LV; l++) { P[l].resize((size_t)pw[l] * ph[l]); half(l == 1 ? plane[c] : P[l - 1].data(), pw[l - 1], ph[l - 1], P[l].data(), pw[l], ph[l]); }
      if (L.streak > 0) {  // anamorphic streak: two-sided exponential along x at quarter size
        int w = pw[2], h = ph[2]; str[c].assign((size_t)w * h, 0); float k = std::exp(-1.f / (0.075f * w));
#pragma omp parallel for schedule(static)
        for (int y = 0; y < h; y++) { const float* s = P[2].data() + (size_t)y * w; float* o = str[c].data() + (size_t)y * w; float a = 0;
          for (int x = 0; x < w; x++) { a = a * k + std::max(0.f, s[x] - 1.2f); o[x] += a; } a = 0;
          for (int x = w - 1; x >= 0; x--) { a = a * k + std::max(0.f, s[x] - 1.2f); o[x] += a; }
          for (int x = 0; x < w; x++) o[x] *= (1 - k) * 0.5f; }
      }
      wide[c] = P[5];
      for (float& v : P[LV]) v *= wt[LV];
      for (int l = LV - 1; l >= 1; l--) upAdd(P[l + 1].data(), pw[l + 1], ph[l + 1], P[l].data(), pw[l], ph[l], 1.f, wt[l]);
      upAdd(P[1].data(), pw[1], ph[1], plane[c], W, H, L.bloom, 1.f - L.bloom);
      if (L.streak > 0) { static const float tint[3] = {0.45f, 0.75f, 1.3f}; upAdd(str[c].data(), pw[2], ph[2], plane[c], W, H, L.streak * tint[c], 1.f); }
      static const float hal[3] = {1.0f, 0.28f, 0.08f};   // light scattering back through the film base is red
      upAdd(wide[c].data(), pw[5], ph[5], plane[c], W, H, L.halation * hal[c], 1.f);
    }
    const float ax = 1.f / W, ay = 1.f / H, asp = (float)W / H, nrm = 1.f / (asp * asp + 1) * 4;
#pragma omp parallel for schedule(static)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x += 16) {
      size_t k = (size_t)y * W + x; int n = std::min(16, W - x);
      F r = load(plane[0] + k), g = load(plane[1] + k), b = load(plane[2] + k);
      F dx = (tof(iota(x)) + F(0.5f)) * F(ax) - F(0.5f), dy = F((y + 0.5f) * ay - 0.5f);
      F vig = F(1.f) - F(L.vignette) * sstep(F(0.1f), F(1.05f), (dx * dx * F(asp * asp) + dy * dy) * F(nrm));
      vig = vig * F(1.f - L.veil);
      r = r * vig * F(L.gain.x) + F(L.lift.x); g = g * vig * F(L.gain.y) + F(L.lift.y); b = b * vig * F(L.gain.z) + F(L.lift.z);
      F l = r * F(0.2126f) + g * F(0.7152f) + b * F(0.0722f);
      r = fmax(mix(l, r, F(L.sat)), 0.f); g = fmax(mix(l, g, F(L.sat)), 0.f); b = fmax(mix(l, b, F(L.sat)), 0.f);
      // Highlights bleed into the neighbouring dye layers, so bright saturated light rolls off to white.
      F r1 = r * F(0.877f) + g * F(0.075f) + b * F(0.048f), g1 = r * F(0.052f) + g * F(0.892f) + b * F(0.056f), b1 = r * F(0.040f) + g * F(0.082f) + b * F(0.878f);
      auto curve = [&](F v) {
        // log-domain sigmoid: long shoulder, gentle toe, middle grey 0.18 -> about 0.42 display
        F e = flog(v * F(1.f / 0.18f) + F(1e-6f)) * F(1.4426950f);
        F s = e * F(0.62f * L.contrast) - F(0.32f);
        F o = F(1.f) / (F(1.f) + fexp(-s));
        return sat((o - F(0.0025f)) * F(1.0f / 0.9975f));
      };
      F R1 = curve(r1), G1 = curve(g1), B1 = curve(b1);
      // Undo part of the crosstalk in display space to keep shadows and mid-tones rich.
      F m = (R1 + G1 + B1) * F(1.f / 3);
      F k2 = F(1.16f);
      R1 = sat(m + (R1 - m) * k2); G1 = sat(m + (G1 - m) * k2); B1 = sat(m + (B1 - m) * k2);
      alignas(64) float a[3][16]; store(a[0], R1 * F(65535.f)); store(a[1], G1 * F(65535.f)); store(a[2], B1 * F(65535.f));
      for (int j = 0; j < n; j++) for (int c = 0; c < 3; c++) out[(k + j) * 3 + c] = (uint16_t)a[c][j];
    }
    tm[4] += omp_get_wtime() - t0;
  }
};
