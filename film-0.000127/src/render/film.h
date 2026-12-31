// film.h — the "camera" of 0.000127
// HDR scene-linear framebuffer, multi-resolution bokeh splatting, noise, camera,
// and the photochemical back end (glare, halation, tone curve, grain).
// Every frame of the film is a pure function of its frame number.
#pragma once
#include <algorithm>
#include <unistd.h>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace film {
constexpr float PI = 3.14159265358979f, TAU = 6.28318530717959f;
inline float clamp01(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
inline float mix(float a, float b, float t) { return a + (b - a) * t; }
template <class A, class B> inline auto hyp(A x, B y) { return std::sqrt(x * x + y * y); }   // std::hypot guards against overflow with a slow call; nothing here is that large
inline float sstep(float a, float b, float x) { float t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline float smoother(float a, float b, float x) { float t = clamp01((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); }
inline float linstep(float a, float b, float x) { return clamp01((x - a) / (b - a)); }
inline float fract(float x) { return x - std::floor(x); }
inline float easeOut(float t, float p = 3) { t = clamp01(t); return 1 - std::pow(1 - t, p); }
inline float easeIn(float t, float p = 3) { t = clamp01(t); return std::pow(t, p); }
inline float gauss(float x, float s) { return std::exp(-0.5f * x * x / (s * s)); }

struct V3 {
  float x = 0, y = 0, z = 0;
  V3() = default;
  V3(float a, float b, float c) : x(a), y(b), z(c) {}
  explicit V3(float a) : x(a), y(a), z(a) {}
  V3 operator+(const V3& o) const { return {x + o.x, y + o.y, z + o.z}; }
  V3 operator-(const V3& o) const { return {x - o.x, y - o.y, z - o.z}; }
  V3 operator*(const V3& o) const { return {x * o.x, y * o.y, z * o.z}; }
  V3 operator*(float s) const { return {x * s, y * s, z * s}; }
  V3 operator/(float s) const { return *this * (1.f / s); }
  V3 operator-() const { return {-x, -y, -z}; }
  V3& operator+=(const V3& o) { x += o.x; y += o.y; z += o.z; return *this; }
  V3& operator*=(float s) { x *= s; y *= s; z *= s; return *this; }
  V3& operator*=(const V3& o) { x *= o.x; y *= o.y; z *= o.z; return *this; }
};
inline V3 operator*(float s, const V3& v) { return v * s; }
inline float dot(const V3& a, const V3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(const V3& a, const V3& b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float len(const V3& a) { return std::sqrt(dot(a, a)); }
inline V3 norm(const V3& a) { float l = len(a); return l > 1e-20f ? a / l : V3(0, 0, 1); }
inline V3 mix(const V3& a, const V3& b, float t) { return a + (b - a) * t; }
inline float lum(const V3& c) { return 0.2126f * c.x + 0.7152f * c.y + 0.0722f * c.z; }
inline V3 vmax(const V3& a, float b) { return {std::max(a.x, b), std::max(a.y, b), std::max(a.z, b)}; }
inline V3 vexp(const V3& a) { return {std::exp(a.x), std::exp(a.y), std::exp(a.z)}; }
inline V3 vpow(const V3& a, float p) { return {std::pow(std::max(a.x, 0.f), p), std::pow(std::max(a.y, 0.f), p), std::pow(std::max(a.z, 0.f), p)}; }
inline V3 rotx(const V3& v, float a) { float c = std::cos(a), s = std::sin(a); return {v.x, c * v.y - s * v.z, s * v.y + c * v.z}; }
inline V3 roty(const V3& v, float a) { float c = std::cos(a), s = std::sin(a); return {c * v.x + s * v.z, v.y, -s * v.x + c * v.z}; }
inline V3 rotz(const V3& v, float a) { float c = std::cos(a), s = std::sin(a); return {c * v.x - s * v.y, s * v.x + c * v.y, v.z}; }
inline V3 rotAxis(const V3& v, const V3& k, float a) { float c = std::cos(a), s = std::sin(a); return v * c + cross(k, v) * s + k * (dot(k, v) * (1 - c)); }
inline V3 srgb(uint32_t hex) { // display hex -> linear
  auto f = [](int c) { float v = c / 255.f; return v <= 0.04045f ? v / 12.92f : std::pow((v + 0.055f) / 1.055f, 2.4f); };
  return {f((hex >> 16) & 255), f((hex >> 8) & 255), f(hex & 255)};
}
inline V3 blackbody(float T) { // approximate chromaticity, normalised to luminance 1
  T = clampf(T, 1000, 15000) / 100; float r, g, b;
  r = T <= 66 ? 255 : 329.698727446f * std::pow(T - 60, -0.1332047592f);
  g = T <= 66 ? 99.4708025861f * std::log(T) - 161.1195681661f : 288.1221695283f * std::pow(T - 60, -0.0755148492f);
  b = T >= 66 ? 255 : T <= 19 ? 0 : 138.5177312231f * std::log(T - 10) - 305.0447927307f;
  V3 c{std::pow(clampf(r, 0, 255) / 255.f, 2.2f), std::pow(clampf(g, 0, 255) / 255.f, 2.2f), std::pow(clampf(b, 0, 255) / 255.f, 2.2f)};
  return c / std::max(lum(c), 1e-4f);
}

// ---------------------------------------------------------------- randomness
inline uint32_t hash32(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
inline float h1(uint32_t n) { return (hash32(n) >> 8) * 5.9604645e-8f; }
inline float h2(uint32_t a, uint32_t b) { return h1(a * 0x9E3779B1u ^ hash32(b + 0x5bd1e995u)); }
struct Rng {
  uint64_t s;
  explicit Rng(uint64_t seed = 1) { s = seed * 0x9E3779B97F4A7C15ull + 0xD1B54A32D192ED03ull; if (!s) s = 1; for (int i = 0; i < 4; i++) next(); }
  uint64_t next() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return s; }
  float f() { return (next() >> 40) * 5.9604645e-8f; }
  float f(float a, float b) { return a + (b - a) * f(); }
  float n() { float a = f() + 1e-7f, b = f(); return std::sqrt(-2.f * std::log(a)) * std::cos(TAU * b); }
  V3 sphere() { float z = f(-1, 1), a = f() * TAU, r = std::sqrt(1 - z * z); return {r * std::cos(a), r * std::sin(a), z}; }
};
inline float vhash(int x, int y, int z) { return h1(uint32_t(x) * 73856093u ^ uint32_t(y) * 19349663u ^ uint32_t(z) * 83492791u); }
inline float vnoise(float x, float y, float z) { // value noise 0..1, quintic
  int xi = int(std::floor(x)), yi = int(std::floor(y)), zi = int(std::floor(z));
  float fx = x - xi, fy = y - yi, fz = z - zi;
  auto q = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  float u = q(fx), v = q(fy), w = q(fz);
  auto L = [&](int dz) {
    float a = mix(vhash(xi, yi, zi + dz), vhash(xi + 1, yi, zi + dz), u), b = mix(vhash(xi, yi + 1, zi + dz), vhash(xi + 1, yi + 1, zi + dz), u);
    return mix(a, b, v); };
  return mix(L(0), L(1), w);
}
inline float vnoise(const V3& p) { return vnoise(p.x, p.y, p.z); }
inline float fbm(V3 p, int oct, float lac = 2.03f, float gain = 0.5f) {
  float a = 0.5f, s = 0, n = 0;
  for (int i = 0; i < oct; i++) { s += a * vnoise(p); n += a; p = V3(p.x * lac + 17.3f, p.y * lac - 9.1f, p.z * lac + 4.7f); a *= gain; }
  return s / n;
}
inline float snoise1(float x, uint32_t seed = 0) { // smooth 1d noise -1..1
  int i = int(std::floor(x)); float f = x - i, u = f * f * (3 - 2 * f);
  return mix(h2(uint32_t(i), seed), h2(uint32_t(i + 1), seed), u) * 2 - 1;
}
// slow, organic camera drift: sum of incommensurate smooth noises
inline V3 handheld(double t, float amp, uint32_t seed = 7) {
  float T = float(t);
  auto c = [&](uint32_t k) { return (snoise1(T * 0.35f, seed + k) + 0.45f * snoise1(T * 0.9f, seed + k + 11) + 0.16f * snoise1(T * 2.3f, seed + k + 23)) * amp; };
  return {c(1), c(2), c(3)};
}

// ---------------------------------------------------------------- images
struct Img { // float, C channels interleaved
  int w = 0, h = 0, c = 0; std::vector<float> d;
  Img() = default;
  Img(int W, int H, int C) : w(W), h(H), c(C), d(size_t(W) * H * C, 0.f) {}
  bool ok() const { return w > 0; }
  float* at(int x, int y) { return &d[(size_t(y) * w + x) * c]; }
  const float* at(int x, int y) const { return &d[(size_t(y) * w + x) * c]; }
  // bilinear; wrapx for longitude-like axes. u,v in pixels (centre = +0.5)
  void samp(float u, float v, float* o, bool wrapx = false) const {
    u -= 0.5f; v -= 0.5f; int x0 = int(std::floor(u)), y0 = int(std::floor(v)); float fx = u - x0, fy = v - y0;
    auto X = [&](int x) { if (wrapx) { x %= w; return x < 0 ? x + w : x; } return x < 0 ? 0 : x >= w ? w - 1 : x; };
    auto Y = [&](int y) { return y < 0 ? 0 : y >= h ? h - 1 : y; };
    const float *a = at(X(x0), Y(y0)), *b = at(X(x0 + 1), Y(y0)), *e = at(X(x0), Y(y0 + 1)), *f = at(X(x0 + 1), Y(y0 + 1));
    float w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
    for (int k = 0; k < c; k++) o[k] = a[k] * w0 + b[k] * w1 + e[k] * w2 + f[k] * w3;
  }
  V3 rgb(float u, float v, bool wrapx = false) const { float o[8]; samp(u, v, o, wrapx); return c >= 3 ? V3(o[0], o[1], o[2]) : V3(o[0]); }
  float s1(float u, float v, bool wrapx = false) const { float o[8]; samp(u, v, o, wrapx); return o[0]; }
  float s1n(float u, float v, bool wrapx = false) const { return s1(u * w, v * h, wrapx); } // normalised coords
  V3 rgbn(float u, float v, bool wrapx = false) const { return rgb(u * w, v * h, wrapx); }
};
// asset container: "FIMG" int32 w,h,c,type(0=f32,1=u8,2=u16,3=f16) raw
inline float half2f(uint16_t h) {
  uint32_t s = (h & 0x8000u) << 16, e = (h >> 10) & 31, m = h & 1023, o;
  if (e == 0) { if (!m) o = s; else { e = 113; while (!(m & 1024)) { m <<= 1; e--; } o = s | (e << 23) | ((m & 1023) << 13); } }
  else if (e == 31) o = s | 0x7f800000u | (m << 13); else o = s | ((e + 112) << 23) | (m << 13);
  float f; std::memcpy(&f, &o, 4); return f;
}
inline std::string& assetDir() { static std::string s = std::getenv("FILM_ASSETS") ? std::getenv("FILM_ASSETS") : "/tmp/claude-0/s/515785261087/scratchpad/assets"; return s; }
inline Img loadImg(const std::string& name) {
  std::string p = name[0] == '/' ? name : assetDir() + "/" + name; FILE* f = std::fopen(p.c_str(), "rb");
  if (!f) { std::fprintf(stderr, "asset missing: %s\n", p.c_str()); std::exit(3); }
  char m[4]; int32_t q[4]; if (std::fread(m, 1, 4, f) != 4 || std::memcmp(m, "FIMG", 4) || std::fread(q, 4, 4, f) != 4) { std::fprintf(stderr, "bad asset %s\n", p.c_str()); std::exit(3); }
  Img im(q[0], q[1], q[2]); size_t n = im.d.size(), g = 0;
  if (q[3] == 0) g = std::fread(im.d.data(), 4, n, f);
  else if (q[3] == 1) { std::vector<uint8_t> b(n); g = std::fread(b.data(), 1, n, f); for (size_t i = 0; i < n; i++) im.d[i] = b[i] / 255.f; }
  else { std::vector<uint16_t> b(n); g = std::fread(b.data(), 2, n, f); for (size_t i = 0; i < n; i++) im.d[i] = q[3] == 2 ? b[i] / 65535.f : half2f(b[i]); }
  std::fclose(f); if (g != n) { std::fprintf(stderr, "short asset %s\n", p.c_str()); std::exit(3); }
  return im;
}
inline const Img& asset(const std::string& name) { // cached
  static std::map<std::string, std::unique_ptr<Img>> C; auto& e = C[name]; if (!e) e.reset(new Img(loadImg(name))); return *e;
}
template <class T> inline std::vector<T> loadRaw(const std::string& name) {
  std::string p = name[0] == '/' ? name : assetDir() + "/" + name; std::ifstream f(p, std::ios::binary | std::ios::ate);
  if (!f) { std::fprintf(stderr, "raw missing: %s\n", p.c_str()); std::exit(3); }
  size_t n = f.tellg(); f.seekg(0); std::vector<T> v(n / sizeof(T)); f.read((char*)v.data(), n); return v;
}

// ---------------------------------------------------------------- frame + splatting
struct Frame { // scene-linear RGB, 4 floats per pixel
  int w, h; std::vector<float> d;
  Frame(int W = 0, int H = 0) : w(W), h(H), d(size_t(W) * H * 4, 0.f) {}
  float* at(int x, int y) { return &d[(size_t(y) * w + x) * 4]; }
  const float* at(int x, int y) const { return &d[(size_t(y) * w + x) * 4]; }
  void clear() { std::fill(d.begin(), d.end(), 0.f); }
  void add(int x, int y, const V3& c) { float* p = at(x, y); p[0] += c.x; p[1] += c.y; p[2] += c.z; }
  void set(int x, int y, const V3& c) { float* p = at(x, y); p[0] = c.x; p[1] = c.y; p[2] = c.z; }
  V3 get(int x, int y) const { const float* p = at(x, y); return {p[0], p[1], p[2]}; }
  void scale(float s) { for (auto& v : d) v *= s; }
  void addFrame(const Frame& o, float s = 1) { for (size_t i = 0; i < d.size(); i++) d[i] += o.d[i] * s; }
  V3 samp(float u, float v) const { // bilinear pixels, clamped to black outside
    u -= 0.5f; v -= 0.5f; int x0 = int(std::floor(u)), y0 = int(std::floor(v)); if (x0 < -1 || y0 < -1 || x0 >= w || y0 >= h) return {};
    float fx = u - x0, fy = v - y0; V3 o; auto g = [&](int x, int y) { return (x < 0 || y < 0 || x >= w || y >= h) ? V3() : get(x, y); };
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  }
};

// Energy-conserving point splats. Large circles of confusion are drawn into coarser
// pyramid levels, so cost per particle is bounded whatever the blur.
struct Splatter {
  static constexpr int LV = 7; float rmax = 9.f; // rmax: largest radius drawn on one level; few and large discs deserve finer ones
  int W, H; std::vector<Frame> L; std::vector<char> used; float rim = 0.0f; // rim: soap-bubble edge
  Splatter(int w, int h) : W(w), H(h), used(LV, 0) { for (int i = 0; i < LV; i++) L.emplace_back((w >> i) + 2, (h >> i) + 2); }
  void clear() { for (int i = 0; i < LV; i++) if (used[i]) { L[i].clear(); used[i] = 0; } }
  // c = total flux (radiance * px^2 at full res); r = radius in full-res px
  inline void glow(float x, float y, float r, const V3& c) { dot(x, y, r, c, true); } // smooth (non-disc) kernel at any size
  inline void dot(float x, float y, float r, const V3& c, bool smooth = false) {
    if (!(r < 4000)) return; if (r < 0.85f) r = 0.85f;
    if (x < -r || y < -r || x > W + r || y > H + r) return;
    int k = 0; float R = r; while (R > rmax && k < LV - 1) { R *= 0.5f; k++; }
    float s = 1.f / float(1 << k); float X = x * s - 0.5f, Y = y * s - 0.5f; Frame& f = L[k]; used[k] = 1;
    int x0 = std::max(0, int(std::ceil(X - R))), x1 = std::min(f.w - 1, int(std::floor(X + R))), y0 = std::max(0, int(std::ceil(Y - R))), y1 = std::min(f.h - 1, int(std::floor(Y + R)));
    float iR2 = 1.f / (R * R); bool disc = r > 3.0f && !smooth; float soft = disc ? clampf((r - 3.f) / 4.f, 0, 1) : 0;
    // normalisation: (1-q)^2 integrates to pi/3 r^2 ; disc-ish kernel approx pi r^2 * .86
    float n = 1.f / (r * r * mix(PI / 3.f, PI * 0.87f, soft)); V3 e = c * n;
    for (int yy = y0; yy <= y1; yy++) {
      float dy = yy - Y, dy2 = dy * dy; float* p = f.at(x0, yy);
      for (int xx = x0; xx <= x1; xx++, p += 4) {
        float dx = xx - X, q = (dx * dx + dy2) * iR2; if (q >= 1) continue; float g = 1 - q; float a = g * g;
        if (soft > 0) { float e2 = g * 3.2f; float b = e2 > 1 ? 1.f : e2 * e2 * (3 - 2 * e2); b *= 1.f + rim * (q * q * q * 2.6f - 0.35f); a += (b - a) * soft; }
        p[0] += e.x * a; p[1] += e.y * a; p[2] += e.z * a;
      }
    }
  }
  inline void line(float x0, float y0, float x1, float y1, float r, const V3& c, int maxn = 48) { // motion streak
    float d = hyp(x1 - x0, y1 - y0), st = std::max(r, 0.85f) * 0.8f; int n = std::min(maxn, 1 + int(d / st)); if (n <= 1) { dot((x0 + x1) * .5f, (y0 + y1) * .5f, r, c); return; }
    V3 e = c / float(n); float rr = std::max(r, d / n * 0.7f); for (int i = 0; i < n; i++) { float t = (i + 0.5f) / n; dot(mix(x0, x1, t), mix(y0, y1, t), rr, e); }
  }
  void resolve(Frame& out, float gain = 1) { // collapse pyramid into out
    int top = 0; for (int i = 0; i < LV; i++) if (used[i]) top = i;
    for (int k = top; k > 0; k--) { // upsample k -> k-1 (quadratic B-spline-ish, 2x bilinear with half-pixel phase)
      Frame &a = L[k], &b = L[k - 1]; used[k - 1] = 1;
      for (int y = 0; y < b.h; y++) { float v = (y + 0.5f) * 0.5f - 0.5f; int y0 = std::max(0, int(std::floor(v))), y1 = std::min(a.h - 1, y0 + 1); float fy = clamp01(v - y0);
        float* o = b.at(0, y); const float *r0 = a.at(0, y0), *r1 = a.at(0, y1);
        for (int x = 0; x < b.w; x++, o += 4) { float u = (x + 0.5f) * 0.5f - 0.5f; int x0 = std::max(0, int(std::floor(u))), x1 = std::min(a.w - 1, x0 + 1); float fx = clamp01(u - x0);
          for (int c = 0; c < 3; c++) o[c] += (r0[x0 * 4 + c] * (1 - fx) + r0[x1 * 4 + c] * fx) * (1 - fy) + (r1[x0 * 4 + c] * (1 - fx) + r1[x1 * 4 + c] * fx) * fy; } } }
    for (int y = 0; y < std::min(out.h, L[0].h); y++) { float* o = out.at(0, y); const float* a = L[0].at(0, y); int n = std::min(out.w, L[0].w) * 4; for (int i = 0; i < n; i++) o[i] += a[i] * gain; }
  }
};

// ---------------------------------------------------------------- camera
// second framing: magnify by z around (x, y), in half-heights with y up; lets one shot be re-framed natively inside another
struct Reframe { float z = 1, x = 0, y = 0; }; inline Reframe& RF() { static Reframe r; return r; }
struct Cam {
  V3 pos, X, Y, Z; float f = 1.6f; // f: focal length in units of half frame height
  float focus = 5, aperture = 0;   // aperture: CoC scale in half-heights (thin lens)
  int w = 0, h = 0;
  void look(const V3& p, const V3& tgt, float roll = 0, V3 up = {0, 1, 0}) {
    pos = p; Z = norm(tgt - p); X = norm(cross(Z, up)); Y = cross(X, Z);
    if (roll != 0) { V3 x = X, y = Y; float c = std::cos(roll), s = std::sin(roll); X = x * c + y * s; Y = y * c - x * s; }
  }
  // returns depth (<=0: behind); sx,sy in px, k = px per world unit at that depth
  inline float project(const V3& p, float& sx, float& sy, float& k) const {
    V3 d = p - pos; float z = dot(d, Z); if (z < 1e-4f) return -1; const Reframe& R = RF(); k = f * h * 0.5f / z * R.z; sx = w * 0.5f + dot(d, X) * k - R.x * h * 0.5f * R.z; sy = h * 0.5f - dot(d, Y) * k + R.y * h * 0.5f * R.z; return z; }
  inline float coc(float z) const { return aperture * f * h * 0.5f * RF().z * std::fabs(z - focus) / (z * focus); } // radius px
  inline V3 ray(float px, float py) const { const Reframe& R = RF(); return norm(Z * f + X * ((px - w * 0.5f) / (h * 0.5f) / R.z + R.x) + Y * ((h * 0.5f - py) / (h * 0.5f) / R.z + R.y)); }
};

// ---------------------------------------------------------------- film back end
struct Look {
  float exposure = 1.0f;         // linear gain
  V3 balance{1, 1, 1};           // printer lights
  float bloom = 0.055f, bloomSpread = 1.0f, halation = 0.030f, streak = 0.0f;
  V3 streakTint{0.45f, 0.65f, 1.0f};
  float vignette = 0.32f, contrast = 1.16f, saturation = 1.10f, black = 0.0f, lift = 0.0f;
  V3 shadowTint{0.96f, 1.0f, 1.06f}, highTint{1.03f, 1.0f, 0.96f};
  float grain = 0.030f, ca = 0.0004f; // lateral chromatic aberration (fraction of half-width)
  float fade = 1;                // display-referred fade to black
};
inline Look mixLook(const Look& a, const Look& b, float t) {
  Look o; const float *p = (const float*)&a, *q = (const float*)&b; float* r = (float*)&o; for (size_t i = 0; i < sizeof(Look) / 4; i++) r[i] = mix(p[i], q[i], t); return o; }

inline void downsample(const Frame& a, Frame& b) { // 2x, tent-ish 4x4 filter
  static const float k[4] = {0.125f, 0.375f, 0.375f, 0.125f}; std::vector<float> tmp(size_t(b.w) * a.h * 4);
  for (int y = 0; y < a.h; y++) { const float* s = a.at(0, y); float* o = &tmp[size_t(y) * b.w * 4];
    for (int x = 0; x < b.w; x++) for (int c = 0; c < 3; c++) { float v = 0; for (int i = 0; i < 4; i++) { int xx = std::min(a.w - 1, std::max(0, x * 2 - 1 + i)); v += k[i] * s[xx * 4 + c]; } o[x * 4 + c] = v; } }
  for (int y = 0; y < b.h; y++) { float* o = b.at(0, y); for (int i = 0; i < b.w * 4; i++) o[i] = 0; for (int j = 0; j < 4; j++) { int yy = std::min(a.h - 1, std::max(0, y * 2 - 1 + j)); const float* s = &tmp[size_t(yy) * b.w * 4]; float w = k[j]; for (int i = 0; i < b.w * 4; i++) o[i] += s[i] * w; } }
}
inline void upsampleAdd(const Frame& a, Frame& b, float wa, float wb) { // b = b*wb + up(a)*wa
  for (int y = 0; y < b.h; y++) { float v = (y + 0.5f) * a.h / b.h - 0.5f; int y0 = std::max(0, int(std::floor(v))), y1 = std::min(a.h - 1, y0 + 1); float fy = clamp01(v - y0); float* o = b.at(0, y); const float *r0 = a.at(0, y0), *r1 = a.at(0, y1);
    for (int x = 0; x < b.w; x++, o += 4) { float u = (x + 0.5f) * a.w / b.w - 0.5f; int x0 = std::max(0, int(std::floor(u))), x1 = std::min(a.w - 1, x0 + 1); float fx = clamp01(u - x0);
      for (int c = 0; c < 3; c++) o[c] = o[c] * wb + wa * ((r0[x0 * 4 + c] * (1 - fx) + r0[x1 * 4 + c] * fx) * (1 - fy) + (r1[x0 * 4 + c] * (1 - fx) + r1[x1 * 4 + c] * fx) * fy); } }
}
inline float agxCurve(float x) { float x2 = x * x, x4 = x2 * x2; return 15.5f * x4 * x2 - 40.14f * x4 * x + 31.96f * x4 - 6.868f * x2 * x + 0.4298f * x2 + 0.1191f * x - 0.00232f; }

// scene-linear Frame -> display-referred 0..1 RGB (gamma 2.2-ish), before subtitles
inline void develop(Frame& f, const Look& K, uint32_t frameNo, std::vector<float>& out) {
  int W = f.w, H = f.h; size_t N = size_t(W) * H;
  for (size_t i = 0; i < N; i++) { float* p = &f.d[i * 4]; for (int c = 0; c < 3; c++) { float v = p[c]; p[c] = (v == v && v > 0) ? std::min(v, 4000.f) : 0.f; } }
  // --- glare pyramid
  std::vector<Frame> P; { int w = W, h = H; const Frame* src = &f; for (int i = 0; i < 8 && w > 8 && h > 8; i++) { w = (w + 1) / 2; h = (h + 1) / 2; P.emplace_back(w, h); } for (size_t i = 0; i < P.size(); i++) { downsample(i ? P[i - 1] : *src, P[i]); } }
  Frame hal(P[2].w, P[2].h); // halation: red-orange scatter of bright cores through the base
  for (size_t i = 0; i < hal.d.size() / 4; i++) { const float* p = &P[2].d[i * 4]; float l = 0.3f * p[0] + 0.6f * p[1] + 0.1f * p[2]; float b = l > 0.7f ? l - 0.7f : 0; b = b / (1 + 0.10f * b); hal.d[i * 4] = b; hal.d[i * 4 + 1] = b * 0.26f; hal.d[i * 4 + 2] = b * 0.04f; }
  { Frame a((hal.w + 1) / 2, (hal.h + 1) / 2), b((a.w + 1) / 2, (a.h + 1) / 2); downsample(hal, a); downsample(a, b); upsampleAdd(b, a, 0.6f, 0.4f); upsampleAdd(a, hal, 0.8f, 0.2f); }
  Frame strk; if (K.streak > 0) { strk = P[1]; int w = strk.w, h = strk.h; // anamorphic flare: only small, isolated highlights (high-pass) are smeared sideways
    if (P.size() > 5) { Frame lo(w, h); upsampleAdd(P[4], lo, 1, 0); for (size_t i = 0; i < strk.d.size(); i++) strk.d[i] = std::max(0.f, strk.d[i] - 1.6f * lo.d[i]); }
    for (int y = 0; y < h; y++) { float* r = strk.at(0, y); for (int x = 0; x < w; x++) { float l = std::max(r[x * 4], std::max(r[x * 4 + 1], r[x * 4 + 2])); float k = l > 3.f ? (l - 3.f) / l : 0; for (int c = 0; c < 3; c++) r[x * 4 + c] *= k; }
      std::vector<float> fw(r, r + w * 4); float a = 0.985f; float s[3] = {0, 0, 0}; for (int x = 0; x < w; x++) for (int c = 0; c < 3; c++) { s[c] = s[c] * a + fw[x * 4 + c] * (1 - a); r[x * 4 + c] = s[c]; }
      s[0] = s[1] = s[2] = 0; for (int x = w - 1; x >= 0; x--) for (int c = 0; c < 3; c++) { s[c] = s[c] * a + fw[x * 4 + c] * (1 - a); r[x * 4 + c] += s[c]; } } }
  for (int i = int(P.size()) - 2; i >= 0; i--) upsampleAdd(P[i + 1], P[i], 0.62f * K.bloomSpread / (0.38f + 0.62f * K.bloomSpread), 0.38f / (0.38f + 0.62f * K.bloomSpread));
  // --- per-pixel development
  out.resize(N * 3); float ax = float(W) / H; Frame blo(W, H); upsampleAdd(P[0], blo, 1, 0); Frame ha(W, H); upsampleAdd(hal, ha, 1, 0); Frame st; if (K.streak > 0) { st = Frame(W, H); upsampleAdd(strk, st, 1, 0); }
  const float mnE = -12.47393f, mxE = 4.026069f;
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      float nx = (x + 0.5f) / W * 2 - 1, ny = (y + 0.5f) / H * 2 - 1; size_t i = size_t(y) * W + x; const float* p = &f.d[i * 4]; float c[3] = {p[0], p[1], p[2]};
      if (K.ca > 0) { float r2 = nx * nx + ny * ny * 0.3f, s = K.ca * r2; float ux = x + 0.5f, uy = y + 0.5f, cx = W * 0.5f, cy = H * 0.5f; V3 a = f.samp(cx + (ux - cx) * (1 + s), cy + (uy - cy) * (1 + s)), b = f.samp(cx + (ux - cx) * (1 - s), cy + (uy - cy) * (1 - s)); c[0] = a.x; c[2] = b.z; }
      const float *b = &blo.d[i * 4], *hh = &ha.d[i * 4];
      for (int k = 0; k < 3; k++) c[k] = c[k] * (1 - K.bloom) + b[k] * K.bloom + hh[k] * K.halation;
      if (K.streak > 0) { const float* s = &st.d[i * 4]; float l = (s[0] + s[1] + s[2]) * 0.333f * K.streak; c[0] += l * K.streakTint.x; c[1] += l * K.streakTint.y; c[2] += l * K.streakTint.z; }
      float r2 = (nx * nx * ax * ax + ny * ny) / (ax * ax + 1), vg = 1.f / (1 + K.vignette * 2.2f * r2 * r2 + K.vignette * 0.9f * r2); float ex = K.exposure * vg;
      float R = c[0] * ex * K.balance.x + 1e-7f, G = c[1] * ex * K.balance.y + 1e-7f, B = c[2] * ex * K.balance.z + 1e-7f;
      float v[3] = {0.842479062f * R + 0.0784336f * G + 0.0792237451f * B, 0.0423282422f * R + 0.878468636f * G + 0.0791661275f * B, 0.0423756549f * R + 0.0784336f * G + 0.879142974f * B};
      for (int k = 0; k < 3; k++) { float e = (std::log2(v[k]) - mnE) / (mxE - mnE); v[k] = agxCurve(clamp01(e)); }
      float l = 0.2126f * v[0] + 0.7152f * v[1] + 0.0722f * v[2]; float sh = 1 - sstep(0.0f, 0.55f, l), hi = sstep(0.35f, 0.95f, l);
      float t[3] = {mix(1, K.shadowTint.x, sh) * mix(1, K.highTint.x, hi), mix(1, K.shadowTint.y, sh) * mix(1, K.highTint.y, hi), mix(1, K.shadowTint.z, sh) * mix(1, K.highTint.z, hi)};
      for (int k = 0; k < 3; k++) { v[k] = std::max(v[k], 0.f) * t[k]; v[k] = std::pow(v[k], K.contrast); }
      l = 0.2126f * v[0] + 0.7152f * v[1] + 0.0722f * v[2]; for (int k = 0; k < 3; k++) v[k] = l + (v[k] - l) * K.saturation;
      float r = 1.19687900512f * v[0] - 0.0980208811f * v[1] - 0.0990297441f * v[2], g = -0.0528968518f * v[0] + 1.15190313f * v[1] - 0.0989611768f * v[2], bb = -0.0529716355f * v[0] - 0.0980434501f * v[1] + 1.15107367264f * v[2];
      float* o = &out[i * 3]; float bl = K.black; o[0] = clamp01(((r > 0 ? r : 0) - bl) / (1 - bl) + K.lift) * K.fade; o[1] = clamp01(((g > 0 ? g : 0) - bl) / (1 - bl) + K.lift) * K.fade; o[2] = clamp01(((bb > 0 ? bb : 0) - bl) / (1 - bl) + K.lift) * K.fade;
    }
  // --- grain: spatially correlated, strongest in the mid-tones
  if (K.grain > 0) { std::vector<float> n(size_t(W + 2) * (H + 2)); Rng rg(0xC0FFEE ^ (uint64_t(frameNo) << 20)); for (auto& v : n) v = rg.f() + rg.f() + rg.f() - 1.5f;
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { const float* q = &n[size_t(y + 1) * (W + 2) + x + 1]; float g = (q[0] * 2 + q[1] + q[-1] + q[W + 2] + q[-(W + 2)]) * (0.5f / 1.414f);
        float* o = &out[(size_t(y) * W + x) * 3]; float l = 0.3f * o[0] + 0.6f * o[1] + 0.1f * o[2]; float a = K.grain * (0.16f + 1.9f * std::sqrt(std::max(l, 0.f)) * (1 - 0.72f * l)); for (int c = 0; c < 3; c++) o[c] = clamp01(o[c] + g * a * (c == 2 ? 1.12f : 1.f)); } }
}
inline void writePPM(const std::string& path, const std::vector<float>& o, int W, int H) {
  std::vector<uint8_t> b(size_t(W) * H * 3); for (size_t i = 0; i < b.size(); i++) b[i] = uint8_t(clamp01(o[i]) * 255.f + 0.5f); FILE* f = std::fopen(path.c_str(), "wb"); std::fprintf(f, "P6\n%d %d\n255\n", W, H); std::fwrite(b.data(), 1, b.size(), f); std::fclose(f); }
} // namespace film
