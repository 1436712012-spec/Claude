// 光点渲染器：没有模型、没有贴图、没有显卡。每帧把几百万到几千万个光点撒进一张浮点画布，再当成胶片冲印。
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <string>
#include <vector>
#include <omp.h>
typedef float F; const F PI = 3.14159265f, TAU = 6.2831853f;
struct V { F x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, F k) { return {a.x * k, a.y * k, a.z * k}; }
static inline V operator*(F k, V a) { return a * k; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V &operator+=(V &a, V b) { a.x += b.x; a.y += b.y; a.z += b.z; return a; }
static inline F dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline F len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { F l = len(a); return l > 1e-12f ? a * (1 / l) : V{0, 0, 1}; }
static inline F mix(F a, F b, F t) { return a + (b - a) * t; }
static inline V mix(V a, V b, F t) { return a + (b - a) * t; }
static inline F clamp(F x, F a = 0, F b = 1) { return x < a ? a : x > b ? b : x; }
static inline F smooth(F a, F b, F x) { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static inline F easeOut(F x) { x = 1 - clamp(x); return 1 - x * x * x; }
static inline F easeIn(F x) { x = clamp(x); return x * x * x; }
static inline F easeIO(F x) { x = clamp(x); return x < .5f ? 4 * x * x * x : 1 - powf(-2 * x + 2, 3) / 2; }
static inline F fract(F x) { return x - floorf(x); }
static inline V rotY(V p, F a) { F c = cosf(a), s = sinf(a); return {p.x * c + p.z * s, p.y, -p.x * s + p.z * c}; }
static inline V rotX(V p, F a) { F c = cosf(a), s = sinf(a); return {p.x, p.y * c - p.z * s, p.y * s + p.z * c}; }
static inline V rotZ(V p, F a) { F c = cosf(a), s = sinf(a); return {p.x * c - p.y * s, p.x * s + p.y * c, p.z}; }

// ── 随机与噪声 ──
static inline uint32_t H(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static inline F h1(uint32_t x) { return (H(x) >> 8) * (1.f / 16777216.f); }
struct Rng { uint32_t s; Rng(uint32_t a) : s(H(a) | 1) {} inline F u() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >> 8) * (1.f / 16777216.f); } inline F s1() { return u() * 2 - 1; } inline F g() { return (u() + u() + u() + u() - 2) * 1.73f; } inline V dir() { F z = s1(), a = u() * TAU, r = sqrtf(std::max(0.f, 1 - z * z)); return {r * cosf(a), z, r * sinf(a)}; } inline V gv() { return {g(), g(), g()}; } };
struct N4 { F v; V d; };
static inline F lat(int x, int y, int z) { uint32_t h = (uint32_t)x * 0x8da6b343U ^ (uint32_t)y * 0xd8163841U ^ (uint32_t)z * 0xcb1ab31fU; h ^= h >> 13; h *= 0x5bd1e995U; h ^= h >> 15; return (h >> 8) * (2.f / 16777216.f) - 1; }
static inline N4 noised(V p) { // 数值噪声与它的梯度
  F fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z); int i = (int)fx, j = (int)fy, k = (int)fz; F x = p.x - fx, y = p.y - fy, z = p.z - fz;
  F ux = x * x * x * (x * (x * 6 - 15) + 10), uy = y * y * y * (y * (y * 6 - 15) + 10), uz = z * z * z * (z * (z * 6 - 15) + 10), dx = 30 * x * x * (x * (x - 2) + 1), dy = 30 * y * y * (y * (y - 2) + 1), dz = 30 * z * z * (z * (z - 2) + 1);
  F a = lat(i, j, k), b = lat(i + 1, j, k), c = lat(i, j + 1, k), d = lat(i + 1, j + 1, k), e = lat(i, j, k + 1), f = lat(i + 1, j, k + 1), g = lat(i, j + 1, k + 1), h = lat(i + 1, j + 1, k + 1);
  F k0 = a, k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f, k7 = -a + b + c - d + e - f - g + h;
  return {k0 + k1 * ux + k2 * uy + k3 * uz + k4 * ux * uy + k5 * uy * uz + k6 * uz * ux + k7 * ux * uy * uz, {dx * (k1 + k4 * uy + k6 * uz + k7 * uy * uz), dy * (k2 + k5 * uz + k4 * ux + k7 * uz * ux), dz * (k3 + k6 * ux + k5 * uy + k7 * ux * uy)}};
}
static inline F noise(V p) { return noised(p).v; }
static inline F fbm(V p, int o = 4) { F s = 0, a = .5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = V{p.y * 1.9f + p.x * .6f + 11.3f, p.z * 1.95f - p.x * .5f + 4.7f, p.x * 1.9f + p.y * .55f + 7.1f}; a *= .52f; } return s; }
static inline V curl(V p) { V a = noised(p).d, b = noised(V{p.y + 31.4f, p.z - 17.7f, p.x + 5.1f}).d; return cross(a, V{b.z, b.x, b.y}); } // 无散度流场：烟和丝都靠它卷
static inline V warp(V p, F fr, F amp, F t, int o = 3) { for (int i = 0; i < o; i++) { p += curl(p * fr + V{t, t * .7f, -t * .4f}) * amp; fr *= 1.9f; amp *= .5f; } return p; }
static inline V fire(F t) { t = clamp(t, 0, 1.6f); return {clamp(t * 2.6f, 0, 1) * (1 + 2.2f * t), .62f * t * t * (1 + 1.6f * t), .22f * t * t * t * t * (1 + t)}; }
static inline V hue(F h) { return {.5f + .5f * cosf(TAU * h), .5f + .5f * cosf(TAU * (h - .333f)), .5f + .5f * cosf(TAU * (h - .667f))}; }
static const V RED{1.f, .13f, .05f}, AMB{1.f, .47f, .13f}, BLU{.13f, .42f, 1.f}, PUR{.52f, .13f, 1.f}, TEA{.05f, .95f, .60f}, WHT{1, .95f, .88f}, ICE{.55f, .80f, 1.f};
static const V FAC[4] = {BLU, RED, PUR, TEA};

// ── 相机 ──
struct Cam { V p, t; F fov = 40, roll = 0, ap = 0, focus = 0; };
struct CamM { V p, r, u, f; F F_, ap, fo, cx, cy; };

// ── 画布 ──
const int NB = 16; const F ZN = .02f; // 一帧拆成 16 个快门时刻
struct Sink {
  F *b; int W, H; const CamM *C; const F *T; int bin = 0; F w = 1; Rng *r = 0; F fog = 0, floorY = -1e9f, refl = 0, rough = .03f, nf = 0;
  inline F t() const { return T[bin]; }
  inline bool proj(V p, F &x, F &y, F &z) const { const CamM &m = C[bin]; V d = p - m.p; z = dot(d, m.f); if (z < ZN) return false; F k = m.F_ / z; x = m.cx + dot(d, m.r) * k; y = m.cy - dot(d, m.u) * k; return true; }
  inline void put(F x, F y, V c) { x -= .5f; y -= .5f; if (!(x > -1 && y > -1 && x < W && y < H)) return; int i = (int)floorf(x), j = (int)floorf(y); F fx = x - i, fy = y - j; for (int k = 0; k < 4; k++) { int X = i + (k & 1), Y = j + (k >> 1); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; F q = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy); F *o = b + (size_t(Y) * W + X) * 4; o[0] += c.x * q; o[1] += c.y * q; o[2] += c.z * q; } }
  inline void flux(F x, F y, F z, V c, int k) { const CamM &m = C[bin]; if (fog > 0) c = c * expf(-z * fog); if (nf > 0) { F a = z * z / (z * z + nf * nf); c = c * (a * a); } F co = m.ap > 0 ? m.ap * m.F_ * fabsf(1 / z - 1 / m.fo) : 0; if (co < .35f) { put(x, y, c); return; } co = std::min(co, H * .35f); if (x < -co || y < -co || x > W + co || y > H + co) return; c = c * (1.f / k); for (int i = 0; i < k; i++) { F a = r->u() * TAU, q = co * sqrtf(r->u()); put(x + q * cosf(a), y + q * sinf(a), c); } }
  // 点光：亮度随距离平方衰减。I 是“发光面积 × 亮度”
  inline void star(V p, V c, F I, int k = 1) { F x, y, z; if (proj(p, x, y, z)) { F q = C[bin].F_ / (z + .15f); flux(x, y, z, c * (I * w * q * q), k); } if (refl > 0 && p.y > floorY) mirror(p, c, I, k); }
  inline void mirror(V p, V c, F I, int k) { F x, y, z, d = p.y - floorY; p.y = floorY - d; p.x += r->g() * rough * d * .35f; p.y += r->g() * rough * d * 1.6f; if (proj(p, x, y, z)) { V e = p - C[bin].p; F g = powf(1 - clamp(fabsf(e.y) / len(e)), 3), q = C[bin].F_ / (z + .15f); flux(x, y, z, c * (I * w * q * q * refl * (.12f + .88f * g)), k); } }
  // 小面元：朝向镜头的部分才亮
  inline void surf(V p, V n, V c, F area) { V e = C[bin].p - p; F l = len(e), q = dot(n, e) / (l + 1e-6f); if (q > 0) star(p, c, area * q); else if (refl > 0) { V p2 = p; p2.y = 2 * floorY - p2.y; V n2{n.x, -n.y, n.z}; V e2 = C[bin].p - p2; F q2 = dot(n2, e2) / len(e2); if (q2 > 0) mirror(p, c, area * q2, 1); } }
  // 线上的一小段：给定屏幕上的亮度，与距离无关
  inline void mark(V p, V c, F px, int k = 1) { F x, y, z; if (proj(p, x, y, z)) flux(x, y, z, c * (px * w), k); if (refl > 0 && p.y > floorY) { V q = p; F d = p.y - floorY; q.y = floorY - d + r->g() * rough * d * 1.6f; q.x += r->g() * rough * d * .35f; if (proj(q, x, y, z)) flux(x, y, z, c * (px * w * refl), k); } }
};
struct Post { F exp = 1, bloom = .16f, streak = .10f, ca = .0010f, vig = .34f, grain = .022f, flash = 0, fade = 0, wide = 1; V flashC{1, 1, 1}, streakC{.45f, .65f, 1.f}, tint{1, 1, 1}; };
struct R {
  int W, Hh; F f = 0, g = 0; F Q = 1; F shutter = .5f; std::vector<F> hdr; std::vector<std::vector<F>> tb; CamM C[NB]; F T[NB]; Post post; F fog = 0, floorY = -1e9f, refl = 0, rough = .03f; uint32_t salt = 1;
  R(int w, int h, F q) : W(w), Hh(h), Q(q) { hdr.resize(size_t(W) * Hh * 4); tb.resize(omp_get_max_threads()); for (auto &b : tb) b.resize(size_t(W) * Hh * 4); }
  void clear() { std::fill(hdr.begin(), hdr.end(), 0.f);
#pragma omp parallel for schedule(static, 1)
    for (int i = 0; i < (int)tb.size(); i++) std::fill(tb[i].begin(), tb[i].end(), 0.f);
    post = Post(); fog = 0; floorY = -1e9f; refl = 0; rough = .03f; shutter = .5f; salt = 1; }
  CamM setup(const Cam &c) const { CamM m; m.p = c.p; m.f = norm(c.t - c.p); V up = fabsf(m.f.y) > .999f ? V{0, 0, -1} : V{0, 1, 0}; m.r = norm(cross(m.f, up)); m.u = cross(m.r, m.f); if (c.roll) { F a = cosf(c.roll), b = sinf(c.roll); V r = m.r * a + m.u * b, u = m.u * a - m.r * b; m.r = r; m.u = u; } m.F_ = Hh * .5f / tanf(c.fov * PI / 360); m.ap = c.ap; m.fo = c.focus > 0 ? c.focus : len(c.t - c.p); m.cx = W * .5f; m.cy = Hh * .5f; return m; }
  template <class C_> void camera(C_ cf) { for (int i = 0; i < NB; i++) { T[i] = f + shutter * (i + .5f) / NB; C[i] = setup(cf(T[i])); } }
  Sink sink(int th) { Sink s; s.b = tb[th].data(); s.W = W; s.H = Hh; s.C = C; s.T = T; s.fog = fog; s.floorY = floorY; s.refl = refl; s.rough = rough; return s; }
  // 撒 N 个光点；fn(序号, 总数, 随机数, 画布)
  template <class Fn> void pts(double N, Fn fn) { salt = H(salt + 77); uint32_t sl = salt; long n = std::max(1.0, N * Q);
#pragma omp parallel
    { Sink s = sink(omp_get_thread_num());
#pragma omp for schedule(dynamic, 8192)
      for (long i = 0; i < n; i++) { Rng r(uint32_t(i) * 2654435761U ^ sl); s.r = &r; s.bin = H(uint32_t(i) + sl) & (NB - 1); s.w = F(N / n); fn(i, n, r, s); } } }
  // 逐个物件处理，物件内部自己决定撒多少
  template <class Fn> void each(int n, Fn fn, int ch = 16) { salt = H(salt + 77); uint32_t sl = salt;
#pragma omp parallel
    { Sink s = sink(omp_get_thread_num());
#pragma omp for schedule(dynamic, ch)
      for (int i = 0; i < n; i++) { Rng r(uint32_t(i) * 2654435761U ^ sl); s.r = &r; s.bin = 7; s.w = 1; fn(i, r, s); } } }
  // 逐像素的底层：雾、云、黑洞。ds 为降采样倍数，aa 为每像素采样数的边长
  template <class Fn> void field(int ds, Fn fn, int aa = 1) { int w = (W + ds - 1) / ds + 1, h = (Hh + ds - 1) / ds + 1; std::vector<V> o(size_t(w) * h); const CamM &m = C[NB / 2];
#pragma omp parallel for schedule(dynamic, 4)
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) { V s{0, 0, 0}; for (int a = 0; a < aa * aa; a++) { F x = (i + (ds > 1 ? 0 : 0) + (a % aa + .5f) / aa) * ds, y = (j + (a / aa + .5f) / aa) * ds; V d = norm(m.f * m.F_ + m.r * (x - m.cx) + m.u * (m.cy - y)); s += fn(m.p, d, x / W, y / Hh); } o[size_t(j) * w + i] = s * (1.f / (aa * aa)); }
#pragma omp parallel for schedule(static)
    for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) { F *p = &hdr[(size_t(y) * W + x) * 4]; if (ds == 1) { V c = o[size_t(y) * w + x]; p[0] += c.x; p[1] += c.y; p[2] += c.z; continue; } F u = clamp((x + .5f) / ds - .5f, 0, w - 1.001f), v = clamp((y + .5f) / ds - .5f, 0, h - 1.001f); int i = u, j = v; u -= i; v -= j; V c = mix(mix(o[size_t(j) * w + i], o[size_t(j) * w + i + 1], u), mix(o[size_t(j + 1) * w + i], o[size_t(j + 1) * w + i + 1], u), v); p[0] += c.x; p[1] += c.y; p[2] += c.z; } }
  void merge() {
#pragma omp parallel for schedule(static)
    for (int y = 0; y < Hh; y++) for (auto &b : tb) { F *p = &hdr[size_t(y) * W * 4]; const F *q = &b[size_t(y) * W * 4]; for (int i = 0; i < W * 4; i++) p[i] += q[i]; } }
  void dim(F k) { merge(); for (auto &b : tb) std::fill(b.begin(), b.end(), 0.f); for (auto &x : hdr) x *= k; }
  void develop(uint8_t *out);
};

// ── 冲印：辉光、横向光条、色散、暗角、胶片曲线、颗粒 ──
struct Img { int w, h; std::vector<F> d; Img(int a = 0, int b = 0) : w(a), h(b), d(size_t(a) * b * 4) {} };
static Img half(const Img &a) { Img o((a.w + 1) / 2, (a.h + 1) / 2);
#pragma omp parallel for schedule(static)
  for (int y = 0; y < o.h; y++) for (int x = 0; x < o.w; x++) { F *q = &o.d[(size_t(y) * o.w + x) * 4]; static const F k[4] = {.125f, .375f, .375f, .125f}; for (int j = 0; j < 4; j++) { int Y = std::min(std::max(2 * y + j - 1, 0), a.h - 1); for (int i = 0; i < 4; i++) { int X = std::min(std::max(2 * x + i - 1, 0), a.w - 1); const F *p = &a.d[(size_t(Y) * a.w + X) * 4]; F z = k[i] * k[j]; q[0] += p[0] * z; q[1] += p[1] * z; q[2] += p[2] * z; } } }
  return o; }
static void addUp(Img &o, const Img &a, F k) {
#pragma omp parallel for schedule(static)
  for (int y = 0; y < o.h; y++) { F v = clamp((y + .5f) * a.h / o.h - .5f, 0, a.h - 1.001f); int j = v; v -= j; int j1 = std::min(j + 1, a.h - 1); for (int x = 0; x < o.w; x++) { F u = clamp((x + .5f) * a.w / o.w - .5f, 0, a.w - 1.001f); int i = u; u -= i; int i1 = std::min(i + 1, a.w - 1); F *q = &o.d[(size_t(y) * o.w + x) * 4]; const F *A = &a.d[(size_t(j) * a.w + i) * 4], *B = &a.d[(size_t(j) * a.w + i1) * 4], *C = &a.d[(size_t(j1) * a.w + i) * 4], *D = &a.d[(size_t(j1) * a.w + i1) * 4]; for (int c = 0; c < 3; c++) q[c] += k * ((A[c] * (1 - u) + B[c] * u) * (1 - v) + (C[c] * (1 - u) + D[c] * u) * v); } } }
static inline F film(F x) { x = std::max(x, 0.f) * .62f; return clamp(x * (2.51f * x + .03f) / (x * (2.43f * x + .59f) + .14f)); }
static inline F unfilm(F y) { y = clamp(y, 0, .985f); F a = 2.51f - 2.43f * y, b = .03f - .59f * y, c = -.14f * y; return (-b + sqrtf(b * b - 4 * a * c)) / (2 * a) / .62f; } // 胶片曲线的反函数：让像素画面冲印后颜色不变
void R::develop(uint8_t *out) {
  merge(); Img a(W, Hh); a.d.swap(hdr); std::vector<Img> P; const int L = 7; P.push_back(half(a)); for (int i = 1; i < L; i++) P.push_back(half(P.back()));
  Img S = P[1]; F wq = post.wide; // 横向光条：取高光，左右各做一次指数拖尾
  std::vector<F> pk(size_t(S.w) * S.h); { int rad = std::max(3, S.h / 22); // 只认竖直方向上“尖”的亮点：整根火柱、整片天不该拖出一条带子
#pragma omp parallel for schedule(static)
    for (int x = 0; x < S.w; x++) { std::vector<F> m(S.h + 1, 0.f); for (int y = 0; y < S.h; y++) { F *p = &S.d[(size_t(y) * S.w + x) * 4]; m[y + 1] = m[y] + std::min(30.f, std::max(p[0], std::max(p[1], p[2]))); } for (int y = 0; y < S.h; y++) { int a = std::max(0, y - rad), b = std::min(S.h, y + rad + 1); F v = m[y + 1] - m[y], g = (m[b] - m[a]) / (b - a); pk[size_t(y) * S.w + x] = clamp((v - g * 1.25f) / (v + 1e-3f)); } } }
#pragma omp parallel for schedule(static)
  for (int y = 0; y < S.h; y++) { F *p = &S.d[size_t(y) * S.w * 4]; std::vector<F> l(S.w * 3), r(S.w * 3); F k = powf(.982f, 480.f / S.w); for (int x = 0; x < S.w; x++) { F m = std::max(p[x * 4], std::max(p[x * 4 + 1], p[x * 4 + 2])), q = std::max(0.f, m - 1.6f) / (m + 1e-4f); q = q * std::min(1.f, 26.f / (m + 1e-4f)) * pk[size_t(y) * S.w + x]; for (int c = 0; c < 3; c++) p[x * 4 + c] *= q; } F e[3] = {0, 0, 0}; for (int x = 0; x < S.w; x++) for (int c = 0; c < 3; c++) { e[c] = e[c] * k + p[x * 4 + c] * (1 - k); l[x * 3 + c] = e[c]; } e[0] = e[1] = e[2] = 0; for (int x = S.w - 1; x >= 0; x--) for (int c = 0; c < 3; c++) { e[c] = e[c] * k + p[x * 4 + c] * (1 - k); r[x * 3 + c] = e[c]; } for (int x = 0; x < S.w; x++) { F m = (l[x * 3] + r[x * 3] + l[x * 3 + 1] + r[x * 3 + 1] + l[x * 3 + 2] + r[x * 3 + 2]) / 3; p[x * 4] = m * post.streakC.x; p[x * 4 + 1] = m * post.streakC.y; p[x * 4 + 2] = m * post.streakC.z; } }
  static const F bw[7] = {.30f, .24f, .18f, .12f, .08f, .05f, .03f}; for (int i = L - 1; i > 0; i--) { for (auto &x : P[i].d) x *= 1; addUp(P[i - 1], P[i], wq * bw[i] / bw[i - 1]); }
  const Img &B = P[0]; F E = post.exp, cx = W * .5f, cy = Hh * .5f; uint32_t fs = H(uint32_t(g * 7 + 3)); F gs = Hh / 804.f;
  auto smp = [&](const Img &m, F x, F y, int c) { x = clamp(x - .5f, 0, m.w - 1.001f); y = clamp(y - .5f, 0, m.h - 1.001f); int i = x, j = y; x -= i; y -= j; const F *p = &m.d[(size_t(j) * m.w + i) * 4 + c]; int dx = i + 1 < m.w ? 4 : 0, dy = j + 1 < m.h ? m.w * 4 : 0; return (p[0] * (1 - x) + p[dx] * x) * (1 - y) + (p[dy] * (1 - x) + p[dy + dx] * x) * y; };
#pragma omp parallel for schedule(static)
  for (int y = 0; y < Hh; y++) { Rng r(fs ^ (y * 7919 + 1)); for (int x = 0; x < W; x++) {
    F dx = x + .5f - cx, dy = y + .5f - cy, rr = (dx * dx + dy * dy) / (cx * cx + cy * cy), q = post.ca * (0.2f + rr) * 1.6f, c[3];
    for (int k = 0; k < 3; k++) { F s = 1 + q * (k - 1), X = cx + dx * s, Y = cy + dy * s; c[k] = smp(a, X, Y, k) * (1 - post.bloom) + smp(B, X * .5f, Y * .5f, k) * .30f * post.bloom * 1.9f + smp(S, X * .25f, Y * .25f, k) * post.streak; }
    F vg = 1 - post.vig * smooth(.15f, 1.25f, rr); V o{c[0] * E * vg * post.tint.x, c[1] * E * vg * post.tint.y, c[2] * E * vg * post.tint.z}; { F fl = post.flash; o = o * (1 + .9f * fl) + post.flashC * (fl * fl * .42f * (1 - .35f * rr)); } F Y = o.x * .25f + o.y * .6f + o.z * .15f, ct = .035f + .10f * smooth(1.5f, 14, Y); o = o * (1 - ct) + V{Y, Y, Y} * ct; F gn = (r.u() + r.u() + r.u() - 1.5f) * post.grain;
    F z[3] = {film(o.x), film(o.y), film(o.z)}; for (int k = 0; k < 3; k++) { F v = powf(z[k], 1 / 2.2f) * (1 - post.fade); v += gn * (.35f + .65f * sinf(PI * clamp(v))) * std::min(1.f, .4f + gs * .6f) + (r.u() - .5f) / 255; out[(size_t(y) * W + x) * 3 + k] = (uint8_t)clamp(v * 255 + .5f, 0, 255); } } }
  a.d.swap(hdr);
}

// ── 种子：像素画面与字形 ──
struct Seeds { int n = 0, h = 0, w = 0; std::vector<uint8_t> d; std::vector<V> lin; void load(const char *p) { FILE *f = fopen(p, "rb"); if (!f) { fprintf(stderr, "缺少 %s\n", p); exit(1); } int32_t a[3]; if (fread(a, 4, 3, f) != 3) exit(1); n = a[0]; h = a[1]; w = a[2]; d.resize(size_t(n) * h * w * 3); if (fread(d.data(), 1, d.size(), f) != d.size()) exit(1); fclose(f); lin.resize(256); for (int i = 0; i < 256; i++) lin[i].x = unfilm(powf(i / 255.f, 2.2f)); } inline V at(int k, int i, int j) const { i = i < 0 ? 0 : i >= w ? w - 1 : i; j = j < 0 ? 0 : j >= h ? h - 1 : j; const uint8_t *p = &d[((size_t(k) * h + j) * w + i) * 3]; return {lin[p[0]].x, lin[p[1]].x, lin[p[2]].x}; } } PIX;
struct Glyph { int at; std::vector<V> p; }; static std::vector<Glyph> GLY;
static void loadGlyphs(const char *p) { FILE *f = fopen(p, "rb"); if (!f) return; int32_t a[2]; while (fread(a, 4, 2, f) == 2) { Glyph g; g.at = a[0]; std::vector<uint16_t> q(a[1] * 2); if (fread(q.data(), 2, q.size(), f) != q.size()) break; for (int i = 0; i < a[1]; i++) g.p.push_back({F(q[i * 2]), F(q[i * 2 + 1]), 0}); GLY.push_back(g); } fclose(f); }
struct Shot { const char *id; int start, len; void (*fn)(R &, F); };
