// Fills holes in a painting with pieces of the same painting (PatchMatch search, patch voting, coarse to fine),
// so what stands behind a lifted figure is still the painter's own brushwork.
// gcc -O3 -march=native -fopenmp -shared -fPIC fill.c -o fill.so -lm
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define P 3
typedef unsigned char u8;
static inline uint32_t rnd(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return *s; }
static inline int dist(const u8 *a, const u8 *hole, int w, int h, int tx, int ty, int sx, int sy, int best) {
  int d = 0;
  for (int j = -P; j <= P; j++) {
    int y = ty + j; if (y < 0 || y >= h) continue; const u8 *p = a + 3 * (y * w), *q = a + 3 * ((sy + j) * w);
    for (int i = -P; i <= P; i++) { int x = tx + i; if (x < 0 || x >= w) continue; const u8 *u = p + 3 * x, *v = q + 3 * (sx + i); int r = u[0] - v[0], g = u[1] - v[1], b = u[2] - v[2]; int e = r * r + g * g + b * b; d += hole[y * w + x] ? e : e * 3; }
    if (d >= best) return best;
  }
  return d;
}
// img rgb, hole 1 = to fill, ok 1 = may be copied from; nnf int pairs (in/out), init 0 random, 1 use nnf as given
int fill_level(u8 *img, const u8 *hole, const u8 *ok, int w, int h, int *nnf, int init, int em, int pm, int seed) {
  int n = w * h, m = 0, *lst = malloc(sizeof(int) * n), *src = malloc(sizeof(int) * n), ns = 0, *D = malloc(sizeof(int) * n); u8 *tgt = calloc(n, 1), *good = calloc(n, 1);
  // sources: whole patch inside the allowed area
  int *S = calloc((size_t)(w + 1) * (h + 1), sizeof(int));
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) S[(y + 1) * (w + 1) + x + 1] = (ok[y * w + x] ? 0 : 1) + S[y * (w + 1) + x + 1] + S[(y + 1) * (w + 1) + x] - S[y * (w + 1) + x];
  for (int y = P; y < h - P; y++) for (int x = P; x < w - P; x++) { int a = S[(y + P + 1) * (w + 1) + x + P + 1] - S[(y - P) * (w + 1) + x + P + 1] - S[(y + P + 1) * (w + 1) + x - P] + S[(y - P) * (w + 1) + x - P]; if (!a) { good[y * w + x] = 1; src[ns++] = y * w + x; } }
  if (!ns) { free(lst); free(src); free(D); free(tgt); free(good); free(S); return -1; }
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (hole[y * w + x]) for (int j = -P; j <= P; j++) for (int i = -P; i <= P; i++) { int X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) tgt[Y * w + X] = 1; }
  for (int i = 0; i < n; i++) if (tgt[i]) lst[m++] = i;
  uint32_t s0 = 12345 + seed;
  for (int k = 0; k < m; k++) { int i = lst[k]; if (!init || nnf[2 * i] < 0 || !good[nnf[2 * i + 1] * w + nnf[2 * i]]) { int q = src[rnd(&s0) % ns]; nnf[2 * i] = q % w; nnf[2 * i + 1] = q / w; } }
  float *acc = malloc(sizeof(float) * 4 * n);
  for (int e = 0; e < em; e++) {
#pragma omp parallel for schedule(static, 512)
    for (int k = 0; k < m; k++) { int i = lst[k]; D[i] = dist(img, hole, w, h, i % w, i / w, nnf[2 * i], nnf[2 * i + 1], 1 << 30); }
    for (int it = 0; it < pm; it++) {
      int fwd = !(it & 1);
#pragma omp parallel
      {
        uint32_t s = 777 + seed + e * 31 + it * 977;
#pragma omp for schedule(static, 2048)
        for (int kk = 0; kk < m; kk++) {
          int k = fwd ? kk : m - 1 - kk, i = lst[k], x = i % w, y = i / w, dx = fwd ? -1 : 1; s ^= (uint32_t)k * 2654435761u; if (!s) s = 1;
          int bx = nnf[2 * i], by = nnf[2 * i + 1], bd = D[i];
          if (x + dx >= 0 && x + dx < w && tgt[i + dx]) { int cx = nnf[2 * (i + dx)] - dx, cy = nnf[2 * (i + dx) + 1]; if (cx >= P && cx < w - P && good[cy * w + cx]) { int d = dist(img, hole, w, h, x, y, cx, cy, bd); if (d < bd) { bd = d; bx = cx; by = cy; } } }
          if (y + dx >= 0 && y + dx < h && tgt[i + dx * w]) { int cx = nnf[2 * (i + dx * w)], cy = nnf[2 * (i + dx * w) + 1] - dx; if (cy >= P && cy < h - P && good[cy * w + cx]) { int d = dist(img, hole, w, h, x, y, cx, cy, bd); if (d < bd) { bd = d; bx = cx; by = cy; } } }
          for (int r = w > h ? w : h; r >= 1; r >>= 1) { int cx = bx + (int)(rnd(&s) % (2 * r + 1)) - r, cy = by + (int)(rnd(&s) % (2 * r + 1)) - r; if (cx < P || cy < P || cx >= w - P || cy >= h - P || !good[cy * w + cx]) continue; int d = dist(img, hole, w, h, x, y, cx, cy, bd); if (d < bd) { bd = d; bx = cx; by = cy; } }
          nnf[2 * i] = bx; nnf[2 * i + 1] = by; D[i] = bd;
        }
      }
    }
    // vote; near the end one patch wins outright, which keeps brushstrokes crisp
    memset(acc, 0, sizeof(float) * 4 * n); double sg = 0; for (int k = 0; k < m; k++) sg += D[lst[k]]; sg = sg / (m + 1) * .7 + 60;
    if (e < em - 1) {
      for (int k = 0; k < m; k++) { int i = lst[k], x = i % w, y = i / w, sx = nnf[2 * i], sy = nnf[2 * i + 1]; float wt = expf(-(float)D[i] / (float)sg) + 1e-6f; for (int j = -P; j <= P; j++) for (int q = -P; q <= P; q++) { int X = x + q, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; int o = Y * w + X; if (!hole[o]) continue; const u8 *v = img + 3 * ((sy + j) * w + sx + q); float g = wt * (float)(P + 1 - (abs(j) > abs(q) ? abs(j) : abs(q))); float *A = acc + 4 * o; A[0] += v[0] * g; A[1] += v[1] * g; A[2] += v[2] * g; A[3] += g; } }
      for (int i = 0; i < n; i++) if (hole[i] && acc[4 * i + 3] > 0) for (int c = 0; c < 3; c++) img[3 * i + c] = (u8)(acc[4 * i + c] / acc[4 * i + 3] + .5f);
    } else { u8 *cp = malloc(3 * (size_t)n); memcpy(cp, img, 3 * (size_t)n); for (int i = 0; i < n; i++) if (hole[i]) { const u8 *v = cp + 3 * (nnf[2 * i + 1] * w + nnf[2 * i]); img[3 * i] = v[0]; img[3 * i + 1] = v[1]; img[3 * i + 2] = v[2]; } free(cp); }
  }
  free(acc); free(lst); free(src); free(D); free(tgt); free(good); free(S); return m;
}
