// 《最长的一夜》渲染核心：单线程软件渲染，线性 HDR，全部像素由此产生。
//
// 世界坐标：x 向右、y 向上、z 朝向观众；线画在 z≈0 的平面里，地面是 y=0。
// 地面可以整体弯成球：F(p) = y + κ/2·|p|² = 0，κ=0 时是平地，κ=2π/S 时首尾相接。
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>

using std::vector;
static const float PI = 3.14159265358979f;

#define FIELDS(X) \
  X(t) X(nsub) X(S) \
  X(c0x) X(c0y) X(c0z) X(c0f) X(c0px) X(c0py) \
  X(c1x) X(c1y) X(c1z) X(c1f) X(c1px) X(c1py) \
  X(k0) X(k1) X(rot0) X(rot1) X(tip0) X(tip1) \
  X(hy) X(skyh) \
  X(e1) X(e2) X(s0r) X(s0g) X(s0b) X(s1r) X(s1g) X(s1b) X(s2r) X(s2g) X(s2b) X(s3r) X(s3g) X(s3b) \
  X(gx) X(gy) X(gw) X(gh) X(gr) X(gg) X(gb) \
  X(cloud) X(cloudt) X(clr) X(clg) X(clb) \
  X(ambr) X(ambg) X(ambb) X(icer) X(iceg) X(iceb) \
  X(refl) X(rough) X(shore) X(ground) \
  X(width) X(halo) X(linegain) X(ink) X(tipgain) X(tipsize) X(lightgain) \
  X(flakes) X(fall) X(wind) X(windx) X(flakegain) X(snowt) X(aper) \
  X(ign) X(sunr) X(sung) X(sunb) X(corona) \
  X(bloom) X(expo) X(vig) X(grain) X(seed) X(mist)

struct FP {
#define X(n) float n;
  FIELDS(X)
#undef X
};

static inline float clampf(float x, float a, float b) { return x < a ? a : (x > b ? b : x); }
static inline float smooth(float a, float b, float x) {
  x = clampf((x - a) / (b - a), 0.f, 1.f);
  return x * x * (3 - 2 * x);
}
static inline float mix(float a, float b, float t) { return a + (b - a) * t; }
static inline uint32_t hash32(uint32_t x) {
  x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16;
  return x;
}
static inline float hf(uint32_t x) { return (hash32(x) >> 8) * (1.0f / 16777216.0f); }

// ------------------------------------------------------------------ 可平铺噪声贴图（带 mip）
struct Tex {
  int n = 0;
  vector<vector<float>> m;
  void mips() {
    int k = n;
    while (k > 1) {
      const vector<float>& a = m.back();
      vector<float> b((k / 2) * (k / 2));
      for (int y = 0; y < k / 2; y++)
        for (int x = 0; x < k / 2; x++)
          b[y * (k / 2) + x] = 0.25f * (a[2 * y * k + 2 * x] + a[2 * y * k + 2 * x + 1] + a[(2 * y + 1) * k + 2 * x] + a[(2 * y + 1) * k + 2 * x + 1]);
      m.push_back(std::move(b));
      k /= 2;
    }
  }
  inline float bil(int l, float u, float v) const {
    int k = n >> l;
    float x = u * k - 0.5f, y = v * k - 0.5f;
    int xi = (int)std::floor(x), yi = (int)std::floor(y);
    float fx = x - xi, fy = y - yi;
    int ms = k - 1;
    const float* a = m[l].data();
    int x0 = xi & ms, x1 = (xi + 1) & ms, y0 = (yi & ms) * k, y1 = ((yi + 1) & ms) * k;
    return (a[y0 + x0] * (1 - fx) + a[y0 + x1] * fx) * (1 - fy) + (a[y1 + x0] * (1 - fx) + a[y1 + x1] * fx) * fy;
  }
  inline float at(float u, float v, float lod) const {
    int L = (int)m.size() - 1;
    lod = clampf(lod, 0.f, (float)L);
    int l = (int)lod;
    float f = lod - l;
    float a = bil(l, u, v);
    if (f < 0.02f || l >= L) return a;
    return a + (bil(l + 1, u, v) - a) * f;
  }
};

static void make_fbm(Tex& T, int n, int base, int oct, float gain, uint32_t seed) {
  T.n = n;
  T.m.assign(1, vector<float>(n * n, 0.f));
  vector<float>& a = T.m[0];
  float amp = 1, tot = 0;
  for (int o = 0; o < oct; o++) {
    int p = base << o;
    if (p > n / 2) break;
    vector<float> g(p * p * 2);
    for (int i = 0; i < p * p; i++) {
      float an = 2 * PI * hf(seed + 7919u * o + i * 3u);
      g[2 * i] = std::cos(an);
      g[2 * i + 1] = std::sin(an);
    }
    for (int y = 0; y < n; y++)
      for (int x = 0; x < n; x++) {
        float fx = (x + 0.5f) * p / n, fy = (y + 0.5f) * p / n;
        int xi = (int)fx, yi = (int)fy;
        fx -= xi; fy -= yi;
        auto G = [&](int ix, int iy, float dx, float dy) {
          int k = ((iy % p) * p + (ix % p)) * 2;
          return g[k] * dx + g[k + 1] * dy;
        };
        float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
        float a0 = mix(G(xi, yi, fx, fy), G(xi + 1, yi, fx - 1, fy), u);
        float a1 = mix(G(xi, yi + 1, fx, fy - 1), G(xi + 1, yi + 1, fx - 1, fy - 1), u);
        a[y * n + x] += amp * mix(a0, a1, v);
      }
    tot += amp * amp;
    amp *= gain;
  }
  // 归一到均值 0.5、标准差约 0.17
  double s = 0, s2 = 0;
  for (float v : a) { s += v; s2 += (double)v * v; }
  s /= a.size();
  float sd = std::sqrt(s2 / a.size() - s * s);
  for (float& v : a) v = 0.5f + 0.17f * (v - (float)s) / sd;
  T.mips();
}

struct Ctx {
  int W, H;
  vector<float> img;       // 线性 HDR，RGB 交错
  vector<float> acc, scr;  // 线的运动模糊累积 / 单个子帧
  Tex cover, relief, gx, gz, cloudT;
  // 线
  vector<float> px, py, pz, pi, pt, pw;
  float step = 0.004f;
  vector<float> bx, by;     // 弯曲后的坐标（快门中点）
  // 光源簇
  vector<float> lx, ly, lz, lp;
  // 反射用的线平面贴图
  int rw = 0, rh = 0;
  float rx0 = 0, ry0 = 0, rs = 0;
  vector<vector<float>> rm;
  // 倒影层（天空与城市灯的镜像，半分辨率）
  vector<float> mir;
  int mw, mh;
  FP p;
  vector<float> bl[9];
};

static void bend(const FP& p, float kappa, float rot, float s, float h, float& x, float& y) {
  float ds = s - p.S, ph = kappa * ds;
  float sc, g;
  if (std::fabs(ph) < 1e-2f) {
    sc = 1 - ph * ph / 6;
    g = 0.5f - ph * ph / 24;
  } else {
    sc = std::sin(ph) / ph;
    g = (1 - std::cos(ph)) / (ph * ph);
  }
  x = ds * sc + h * std::sin(ph);
  y = -kappa * ds * ds * g + h * std::cos(ph);
  if (rot != 0 && kappa > 1e-4f) {
    float cy = -1 / kappa, c = std::cos(rot), si = std::sin(rot);
    float X = x, Y = y - cy;
    x = c * X - si * Y;
    y = si * X + c * Y + cy;
  }
  x += p.S;
}

struct Hit { float t, x, y, z, nx, ny, nz, u, v, cosi; };

// 与（可能弯成球的）地面求交；o 以弯曲中心 S 为原点
static inline bool hit_ground(const FP& p, float kappa, float rot, float ox, float oy, float oz, float dx, float dy, float dz, Hit& h) {
  float dd = dx * dx + dy * dy + dz * dz;
  float a = 0.5f * kappa * dd;
  float b = dy + kappa * (ox * dx + oy * dy + oz * dz);
  float c = oy + 0.5f * kappa * (ox * ox + oy * oy + oz * oz);
  float disc = b * b - 4 * a * c;
  if (b >= 0 || disc <= 0) return false;
  float t = 2 * c / (-b + std::sqrt(disc));
  if (t <= 0 || t > 4000) return false;
  h.t = t;
  h.x = ox + t * dx; h.y = oy + t * dy; h.z = oz + t * dz;
  h.nx = kappa * h.x; h.ny = 1 + kappa * h.y; h.nz = kappa * h.z;
  float il = 1 / std::sqrt(h.nx * h.nx + h.ny * h.ny + h.nz * h.nz);
  h.nx *= il; h.ny *= il; h.nz *= il;
  if (kappa > 1e-4f) {
    float ph = std::atan2(h.nx, h.ny) + rot;
    h.u = p.S + ph / kappa;
    h.v = std::asin(clampf(h.nz, -1.f, 1.f)) / kappa;
  } else {
    h.u = p.S + h.x;
    h.v = h.z;
  }
  h.cosi = -(dx * h.nx + dy * h.ny + dz * h.nz) / std::sqrt(dd);
  return true;
}

extern "C" {

const char* fp_names() {
  return
#define X(n) #n ","
      FIELDS(X)
#undef X
      ;
}

Ctx* rc_new(int W, int H) {
  Ctx* c = new Ctx();
  c->W = W; c->H = H;
  c->img.assign((size_t)W * H * 3, 0.f);
  c->acc.assign((size_t)W * H * 3, 0.f);
  c->scr.assign((size_t)W * H * 3, 0.f);
  c->mw = W / 2; c->mh = H / 2;
  c->mir.assign((size_t)c->mw * c->mh * 3, 0.f);
  make_fbm(c->cover, 1024, 5, 7, 0.55f, 11);
  make_fbm(c->relief, 1024, 8, 7, 0.52f, 97);
  make_fbm(c->cloudT, 1024, 4, 8, 0.56f, 331);
  int n = c->relief.n;
  c->gx.n = c->gz.n = n;
  c->gx.m.assign(1, vector<float>(n * n));
  c->gz.m.assign(1, vector<float>(n * n));
  const vector<float>& a = c->relief.m[0];
  for (int y = 0; y < n; y++)
    for (int x = 0; x < n; x++) {
      c->gx.m[0][y * n + x] = (a[y * n + ((x + 1) & (n - 1))] - a[y * n + ((x - 1) & (n - 1))]) * 0.5f * n;
      c->gz.m[0][y * n + x] = (a[((y + 1) & (n - 1)) * n + x] - a[((y - 1) & (n - 1)) * n + x]) * 0.5f * n;
    }
  c->gx.mips(); c->gz.mips();
  return c;
}
void rc_free(Ctx* c) { delete c; }

// ------------------------------------------------------------------ 帧开始：装入参数与线，准备光源簇和反射贴图
void rc_begin(Ctx* c, const FP* p, const float* pts, int n, float step, const float* lights, int nl) {
  c->p = *p;
  c->step = step;
  auto& P = c->p;
  c->px.resize(n); c->py.resize(n); c->pz.resize(n); c->pi.resize(n); c->pt.resize(n); c->pw.resize(n);
  c->bx.resize(n); c->by.resize(n);
  float km = 0.5f * (P.k0 + P.k1), rm = 0.5f * (P.rot0 + P.rot1);
  for (int i = 0; i < n; i++) {
    c->px[i] = pts[6 * i]; c->py[i] = pts[6 * i + 1]; c->pz[i] = pts[6 * i + 2];
    c->pi[i] = pts[6 * i + 3]; c->pt[i] = pts[6 * i + 4]; c->pw[i] = pts[6 * i + 5];
    bend(P, km, rm, c->px[i], c->py[i], c->bx[i], c->by[i]);
  }
  // 光源簇
  c->lx.clear(); c->ly.clear(); c->lz.clear(); c->lp.clear();
  int tip = std::min(n, (int)(0.5f * (P.tip0 + P.tip1) / step));
  float cx = 0.5f * (P.c0x + P.c1x), k = P.c0f / P.c0z;
  float reach = 0.5f * c->W / k + 2.0f;
  const int G = 24;
  for (int i = 0; i < tip; i += G) {
    float sx = 0, sy = 0, sz = 0, sp = 0;
    for (int j = i; j < std::min(i + G, tip); j++) {
      float w = c->pi[j];
      sx += c->bx[j] * w; sy += c->by[j] * w; sz += c->pz[j] * w; sp += w;
    }
    if (sp < 1e-4f) continue;
    sx /= sp; sy /= sp; sz /= sp;
    if (km < 1e-4f && std::fabs(sx - cx) > reach) continue;
    c->lx.push_back(sx); c->ly.push_back(sy); c->lz.push_back(sz); c->lp.push_back(sp * step * P.lightgain);
  }
  for (int i = 0; i < nl; i++) {
    float x, y;
    bend(P, km, rm, lights[4 * i], lights[4 * i + 1], x, y);
    c->lx.push_back(x); c->ly.push_back(y); c->lz.push_back(lights[4 * i + 2]); c->lp.push_back(lights[4 * i + 3] * P.lightgain);
  }
  // 线平面贴图（用于冰面倒影）
  c->rs = std::min(230.f, k * 0.55f);
  float halfw = 0.5f * c->W / k * 1.25f + 0.2f;
  c->rx0 = cx - halfw; c->ry0 = km > 1e-4f ? -1.6f : -0.1f;
  c->rw = ((int)(2 * halfw * c->rs) + 7) & ~7;
  c->rh = ((int)((km > 1e-4f ? 4.4f : 2.9f) * c->rs) + 7) & ~7;
  c->rm.clear();
  c->rm.emplace_back((size_t)c->rw * c->rh * 3, 0.f);
  if (P.refl > 0) {
    vector<float>& R = c->rm[0];
    int st = std::max(1, (int)(0.7f / (c->rs * step)));
    auto splat = [&](float x, float y, float r, float g, float b, float sig) {
      float u = (x - c->rx0) * c->rs, v = (y - c->ry0) * c->rs;
      int R0 = (int)std::ceil(2.5f * sig);
      int ui = (int)std::floor(u), vi = (int)std::floor(v);
      if (ui < R0 || vi < R0 || ui >= c->rw - R0 - 1 || vi >= c->rh - R0 - 1) return;
      float nrm = 1.f / (2 * PI * sig * sig);
      for (int yy = vi - R0; yy <= vi + R0; yy++)
        for (int xx = ui - R0; xx <= ui + R0; xx++) {
          float dx = xx + 0.5f - u, dy = yy + 0.5f - v;
          float w = nrm * std::exp(-(dx * dx + dy * dy) / (2 * sig * sig));
          float* q = &R[(yy * c->rw + xx) * 3];
          q[0] += r * w; q[1] += g * w; q[2] += b * w;
        }
    };
    float len = st * step * c->rs * P.width * 2.2f / k * c->rs;  // 线的面积能量换算到贴图
    for (int i = 0; i < tip; i += st) {
      float I = c->pi[i] * P.linegain * len, T = c->pt[i];
      if (I <= 0 || std::fabs(c->bx[i] - cx) > halfw) continue;
      splat(c->bx[i], c->by[i], I * 1.0f, I * mix(0.44f, 0.82f, T), I * mix(0.11f, 0.52f, T), 0.8f);
    }
    for (int i = 0; i < nl; i++) {
      float x, y;
      bend(P, km, rm, lights[4 * i], lights[4 * i + 1], x, y);
      float I = lights[4 * i + 3] * 60.f;
      splat(x, y, I, I * 0.72f, I * 0.42f, 2.2f);
    }
    int w = c->rw, h = c->rh;
    while (w > 8 && h > 8 && c->rm.size() < 7) {
      const vector<float>& a = c->rm.back();
      vector<float> b((size_t)(w / 2) * (h / 2) * 3);
      for (int y = 0; y < h / 2; y++)
        for (int x = 0; x < w / 2; x++)
          for (int q = 0; q < 3; q++)
            b[(y * (w / 2) + x) * 3 + q] = 0.25f * (a[(2 * y * w + 2 * x) * 3 + q] + a[(2 * y * w + 2 * x + 1) * 3 + q] + a[((2 * y + 1) * w + 2 * x) * 3 + q] + a[((2 * y + 1) * w + 2 * x + 1) * 3 + q]);
      c->rm.push_back(std::move(b));
      w /= 2; h /= 2;
    }
  }
  std::fill(c->mir.begin(), c->mir.end(), 0.f);
}

// ------------------------------------------------------------------ 天空
static inline void sky_color(const Ctx* c, float x, float y, float* o) {
  const FP& p = c->p;
  float e = (p.hy - y) / p.skyh;  // 0 地平线，1 画面顶
  float ae = e < 0 ? -0.55f * e : e;
  float r, g, b;
  if (ae < p.e1) {
    float t = smooth(0, 1, ae / p.e1);
    r = mix(p.s0r, p.s1r, t); g = mix(p.s0g, p.s1g, t); b = mix(p.s0b, p.s1b, t);
  } else if (ae < p.e2) {
    float t = smooth(0, 1, (ae - p.e1) / (p.e2 - p.e1));
    r = mix(p.s1r, p.s2r, t); g = mix(p.s1g, p.s2g, t); b = mix(p.s1b, p.s2b, t);
  } else {
    float t = smooth(0, 1, (ae - p.e2) / (1.15f - p.e2));
    r = mix(p.s2r, p.s3r, t); g = mix(p.s2g, p.s3g, t); b = mix(p.s2b, p.s3b, t);
  }
  float dx = (x - p.gx) / p.gw, dy = (y - p.gy) / p.gh;
  float gl = std::exp(-0.5f * (dx * dx) - std::fabs(dy));
  float cl = 0;
  if (p.cloud > 0) {
    float q = 1.f / (std::fabs(e) * 1.25f + 0.13f);
    float u = (x - 0.5f * c->W) / c->W * 0.23f * q * (float)c->W / 1080.f + p.cloudt * 0.021f, v = q * 0.115f + p.cloudt * 0.004f;
    float lod = std::max(0.f, std::log2(q * 0.6f + 0.2f));
    float n = c->cloudT.at(u - std::floor(u), v - std::floor(v), lod);
    float n2 = c->cloudT.at(u * 2.7f + 0.37f - std::floor(u * 2.7f + 0.37f), v * 2.7f - std::floor(v * 2.7f), lod + 1.3f);
    cl = smooth(0.46f, 0.86f, n * 0.72f + n2 * 0.28f) * p.cloud * smooth(0.0f, 0.10f, std::fabs(e)) * (1 - 0.45f * smooth(0.55f, 1.1f, e));
  }
  float lit = 0.35f + 1.6f * gl;
  r = r * (1 - 0.55f * cl) + p.gr * gl + cl * p.clr * lit;
  g = g * (1 - 0.55f * cl) + p.gg * gl + cl * p.clg * lit;
  b = b * (1 - 0.55f * cl) + p.gb * gl + cl * p.clb * lit;
  o[0] = r; o[1] = g; o[2] = b;
}

void rc_sky(Ctx* c) {
  // 天空很平滑：四分之一分辨率求值，双线性放大
  const int Q = 4;
  int w = c->W / Q + 2, h = c->H / Q + 2;
  vector<float> s((size_t)w * h * 3);
  for (int y = 0; y < h; y++)
    for (int x = 0; x < w; x++) sky_color(c, x * (float)Q, y * (float)Q, &s[(y * w + x) * 3]);
#pragma GCC ivdep
  for (int y = 0; y < c->H; y++) {
    int yi = y / Q;
    float fy = (y % Q) / (float)Q;
    const float *a = &s[yi * w * 3], *b = &s[(yi + 1) * w * 3];
    float* o = &c->img[(size_t)y * c->W * 3];
    for (int x = 0; x < c->W; x++) {
      int xi = x / Q;
      float fx = (x % Q) / (float)Q;
      for (int q = 0; q < 3; q++) {
        float u = a[xi * 3 + q] * (1 - fx) + a[xi * 3 + 3 + q] * fx;
        float v = b[xi * 3 + q] * (1 - fx) + b[xi * 3 + 3 + q] * fx;
        o[x * 3 + q] = u * (1 - fy) + v * fy;
      }
    }
  }
}

// ------------------------------------------------------------------ 通用：能量守恒的高斯短线（星点、雪花）
static void streak(Ctx*, vector<float>& buf, int W, int H, float x0, float y0, float x1, float y1, float sig, float r, float g, float b) {
  float dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
  float R = 3.0f * sig + 0.5f;
  int ax = std::max(0, (int)std::floor(std::min(x0, x1) - R)), bx = std::min(W - 1, (int)std::ceil(std::max(x0, x1) + R));
  int ay = std::max(0, (int)std::floor(std::min(y0, y1) - R)), by = std::min(H - 1, (int)std::ceil(std::max(y0, y1) + R));
  if (ax > bx || ay > by) return;
  float L = std::sqrt(L2);
  float nrm = 1.f / (2 * PI * sig * sig + L * sig * 2.5066f);
  float is2 = 0.5f / (sig * sig);
  for (int y = ay; y <= by; y++) {
    float* o = &buf[((size_t)y * W + ax) * 3];
    for (int x = ax; x <= bx; x++, o += 3) {
      float qx = x + 0.5f - x0, qy = y + 0.5f - y0;
      float t = L2 > 1e-6f ? clampf((qx * dx + qy * dy) / L2, 0.f, 1.f) : 0.f;
      float ex = qx - t * dx, ey = qy - t * dy;
      float w = nrm * std::exp(-(ex * ex + ey * ey) * is2);
      o[0] += r * w; o[1] += g * w; o[2] += b * w;
    }
  }
}

static void flake(vector<float>& buf, int W, int H, float x0, float y0, float x1, float y1, float sig, float r, float g, float b) {
  float dx = x1 - x0, dy = y1 - y0, L = std::sqrt(dx * dx + dy * dy);
  if (L < 1.5f * sig) { streak(nullptr, buf, W, H, x0, y0, x1, y1, sig, r, g, b); return; }
  float sl = 0.5f * L + sig, s2 = std::max(0.55f, sig / (1 + 0.030f * L));
  float ux = dx / L, uy = dy / L, mx = 0.5f * (x0 + x1), my = 0.5f * (y0 + y1);
  float ex = std::fabs(ux) * sl * 2.2f + 3 * s2 + 1, ey = std::fabs(uy) * sl * 2.2f + 3 * s2 + 1;
  int ax = std::max(0, (int)(mx - ex)), bx = std::min(W - 1, (int)(mx + ex)), ay = std::max(0, (int)(my - ey)), by = std::min(H - 1, (int)(my + ey));
  if (ax > bx || ay > by) return;
  float nrm = 1.f / (2 * PI * sl * s2);
  for (int y = ay; y <= by; y++) {
    float* o = &buf[((size_t)y * W + ax) * 3];
    for (int x = ax; x <= bx; x++, o += 3) {
      float qx = x + 0.5f - mx, qy = y + 0.5f - my;
      float a = (qx * ux + qy * uy) / sl, p = (qx * uy - qy * ux) / s2;
      float e = 0.5f * (a * a + p * p);
      if (e > 7) continue;
      float w = nrm * std::exp(-e);
      o[0] += r * w; o[1] += g * w; o[2] += b * w;
    }
  }
}

// 星星：每颗 8 个数 x0,y0,x1,y1,sigma,r,g,b
void rc_stars(Ctx* c, const float* s, int n) {
  for (int i = 0; i < n; i++, s += 8) streak(c, c->img, c->W, c->H, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]);
}

// 失焦的光斑：x,y,半径,r,g,b；mirror=1 时同时画进倒影层（竖向拉长）
void rc_bokeh(Ctx* c, const float* s, int n, float horizon, float stretch) {
  for (int i = 0; i < n; i++, s += 6) {
    float X = s[0], Y = s[1], R = s[2];
    int x0 = std::max(0, (int)(X - R - 1)), x1 = std::min(c->W - 1, (int)(X + R + 1));
    int y0 = std::max(0, (int)(Y - R - 1)), y1 = std::min(c->H - 1, (int)(Y + R + 1));
    for (int y = y0; y <= y1; y++)
      for (int x = x0; x <= x1; x++) {
        float d = std::sqrt((x + .5f - X) * (x + .5f - X) + (y + .5f - Y) * (y + .5f - Y)) / R;
        if (d >= 1.05f) continue;
        float w = smooth(1.05f, 0.80f, d) * (0.72f + 0.42f * d * d);
        float* o = &c->img[((size_t)y * c->W + x) * 3];
        o[0] += s[3] * w; o[1] += s[4] * w; o[2] += s[5] * w;
      }
    if (stretch > 0) {
      float MX = X * 0.5f, MY = (2 * horizon - Y) * 0.5f, rx = R * 0.5f * 1.05f, ry = R * 0.5f * stretch;
      int a0 = std::max(0, (int)(MX - rx * 2.2f)), a1 = std::min(c->mw - 1, (int)(MX + rx * 2.2f));
      int b0 = std::max(0, (int)(MY - ry * 2.2f)), b1 = std::min(c->mh - 1, (int)(MY + ry * 2.2f));
      float nn = 0.75f / stretch * 1.6f;
      for (int y = b0; y <= b1; y++)
        for (int x = a0; x <= a1; x++) {
          float dx = (x + .5f - MX) / rx, dy = (y + .5f - MY) / ry;
          float w = nn * std::exp(-1.1f * (dx * dx * dx * dx + dy * dy));
          float* o = &c->mir[((size_t)y * c->mw + x) * 3];
          o[0] += s[3] * w; o[1] += s[4] * w; o[2] += s[5] * w;
        }
    }
  }
}

// 失焦的楼：x0,x1,顶,底,模糊,不透明度。先取并集，再统一压暗，重叠处不会变深
void rc_boxes(Ctx* c, const float* s, int n, float r, float g, float b) {
  int W2 = c->W / 2, H2 = c->H / 2;
  vector<float> m((size_t)W2 * H2, 0.f);
  int ya = H2, yb = 0;
  for (int i = 0; i < n; i++, s += 6) {
    float bl = s[4] * 0.5f, X0 = s[0] * 0.5f, X1 = s[1] * 0.5f, Y0 = s[2] * 0.5f;
    int x0 = std::max(0, (int)(X0 - 2 * bl)), x1 = std::min(W2 - 1, (int)(X1 + 2 * bl));
    int y0 = std::max(0, (int)(Y0 - 2 * bl)), y1 = std::min(H2 - 1, (int)(s[3] * 0.5f));
    ya = std::min(ya, y0); yb = std::max(yb, y1);
    for (int y = y0; y <= y1; y++) {
      float wy = s[5] * smooth(Y0 - bl, Y0 + bl, y + 0.5f);
      for (int x = x0; x <= x1; x++) {
        float w = wy * smooth(X0 - bl, X0 + bl, x + 0.5f) * (1 - smooth(X1 - bl, X1 + bl, x + 0.5f));
        float& o = m[(size_t)y * W2 + x];
        o = std::max(o, w);
      }
    }
  }
  for (int y = ya * 2; y < std::min(c->H, yb * 2 + 2); y++)
    for (int x = 0; x < W2 * 2; x++) {
      float w = m[(size_t)std::min(H2 - 1, y / 2) * W2 + x / 2];
      if (w <= 0) continue;
      float* o = &c->img[((size_t)y * c->W + x) * 3];
      o[0] = mix(o[0], r, w); o[1] = mix(o[1], g, w); o[2] = mix(o[2], b, w);
    }
}

// ------------------------------------------------------------------ 地面：雪岸与水
static inline void plane_sample(const Ctx* c, float x, float y, float lod, float* o) {
  int L = (int)c->rm.size() - 1;
  lod = clampf(lod, 0, (float)L);
  int l0 = (int)lod;
  float fl = lod - l0;
  o[0] = o[1] = o[2] = 0;
  for (int k = 0; k < 2; k++) {
    int l = std::min(l0 + k, L);
    float wk = k ? fl : 1 - fl;
    if (wk <= 0) continue;
    int w = c->rw >> l, h = c->rh >> l;
    float s = c->rs / (1 << l);
    float u = (x - c->rx0) * s - 0.5f, v = (y - c->ry0) * s - 0.5f;
    int ui = (int)std::floor(u), vi = (int)std::floor(v);
    if (ui < 0 || vi < 0 || ui >= w - 1 || vi >= h - 1) continue;
    float fu = u - ui, fv = v - vi;
    const float* a = &c->rm[l][((size_t)vi * w + ui) * 3];
    const float* b = a + w * 3;
    for (int q = 0; q < 3; q++)
      o[q] += wk * ((a[q] * (1 - fu) + a[3 + q] * fu) * (1 - fv) + (b[q] * (1 - fu) + b[3 + q] * fu) * fv);
  }
}

void rc_ground(Ctx* c) {
  const FP& p = c->p;
  if (p.ground <= 0) return;
  float cx = 0.5f * (p.c0x + p.c1x) - p.S, cy = 0.5f * (p.c0y + p.c1y), cz = 0.5f * (p.c0z + p.c1z), f = 0.5f * (p.c0f + p.c1f);
  float ppx = 0.5f * (p.c0px + p.c1px), ppy = 0.5f * (p.c0py + p.c1py);
  float kap = 0.5f * (p.k0 + p.k1), rot = 0.5f * (p.rot0 + p.rot1);
  float mb = std::fabs(p.c1x - p.c0x);
  bool flat = kap < 0.02f;
  float baseY = ppy + f * cy / cz;
  // 自适应行距的光照网格
  vector<float> gy;
  int ytop = 0;
  if (kap < 1e-4f) ytop = std::max(0, (int)std::floor(ppy));
  for (float y = ytop; y < c->H + 12;) {
    gy.push_back(y);
    y += flat ? clampf(std::fabs(y - baseY) / 5.f, 1.5f, 10.f) : 7.f;
  }
  const float GX = flat ? 10.f : 8.f;
  int gw = (int)(c->W / GX) + 3, gh = (int)gy.size();
  vector<float> E((size_t)gw * gh * 3, 0.f);
  int nl = (int)c->lx.size();
  vector<float> lx(nl);
  for (int i = 0; i < nl; i++) lx[i] = c->lx[i] - p.S;
  const float *LX = lx.data(), *LY = c->ly.data(), *LZ = c->lz.data(), *LP = c->lp.data();
  for (int j = 0; j < gh; j++)
    for (int i = 0; i < gw; i++) {
      float dx = (i * GX - ppx) / f, dy = -(gy[j] - ppy) / f, dz = -1;
      Hit h;
      if (kap < 1e-4f && dy > -1e-4f) dy = -1e-4f;
      if (!hit_ground(p, kap, rot, cx, cy, cz, dx, dy, dz, h)) {
        if (kap < 1e-4f) continue;
        // 擦边未命中：取球面上最近的点，避免边缘出现黑边
        float R = 1 / kap, Cy = -R, oy = cy - Cy;
        float dd = dx * dx + dy * dy + dz * dz, t = -(cx * dx + oy * dy + cz * dz) / dd;
        float qx = cx + t * dx, qy = oy + t * dy, qz = cz + t * dz, l = std::sqrt(qx * qx + qy * qy + qz * qz);
        h.x = qx / l * R; h.y = qy / l * R + Cy; h.z = qz / l * R;
      }
      float ex = 0, ey = 0, ez = 0;
#pragma GCC ivdep
      for (int q = 0; q < nl; q++) {
        float ax = LX[q] - h.x, ay = LY[q] - h.y, az = LZ[q] - h.z;
        float r2 = ax * ax + ay * ay + az * az + 0.004f;
        float w = LP[q] / (r2 * std::sqrt(r2));
        ex += ax * w; ey += ay * w; ez += az * w;
      }
      float* o = &E[((size_t)j * gw + i) * 3];
      o[0] = ex; o[1] = ey; o[2] = ez;
    }
  int gj = 0;
  float planet = smooth(0.025f, 0.13f, kap);
  for (int y = ytop; y < c->H; y++) {
    while (gj + 2 < gh && gy[gj + 1] <= y) gj++;
    float fy = clampf((y - gy[gj]) / (gy[gj + 1] - gy[gj]), 0, 1);
    float dy = -(y + 0.5f - ppy) / f;
    float* o = &c->img[(size_t)y * c->W * 3];
    for (int x = 0; x < c->W; x++, o += 3) {
      float dx = (x + 0.5f - ppx) / f;
      Hit h;
      if (!hit_ground(p, kap, rot, cx, cy, cz, dx, dy, -1.f, h)) continue;
      float dl = std::sqrt(dx * dx + dy * dy + 1);
      float dist = h.t * dl;
      float fxp = dist / f, fzp = fxp / std::max(0.03f, h.cosi);
      float foot = std::sqrt((fxp + mb) * fzp);
      // 贴图坐标：岸边沿用平地展开；转到球的正面以后改用方位等距投影，中心不会收成一点
      float U = h.u, Vv = h.v, au = 0, av = 0;
      if (kap > 1e-4f) {
        float th = std::acos(clampf(h.nz, -1.f, 1.f)) / kap;
        float l = std::sqrt(h.nx * h.nx + h.ny * h.ny) + 1e-6f;
        float ca = std::cos(rot), sa = std::sin(rot);
        float ex = (h.nx * ca + h.ny * sa) / l, ey = (-h.nx * sa + h.ny * ca) / l;
        au = th * ex; av = th * ey;
      }
      const float T1 = 1 / 9.0f, T2 = 1 / 2.3f;
      float lodc = std::log2(std::max(1e-6f, foot * T1 * 1024));
      float cov = c->cover.at(U * T1 - std::floor(U * T1), Vv * T1 - std::floor(Vv * T1), lodc);
      float face = kap > 1e-4f ? smooth(0.30f, 0.62f, h.nz) : 0.f;
      if (face > 0) {
        float cv2 = c->cover.at(au * T1 * 1.25f - std::floor(au * T1 * 1.25f), av * T1 * 1.25f - std::floor(av * T1 * 1.25f), lodc);
        cov = mix(cov, cv2, face);
      }
      // 线脚下是一道雪岸，往前全是水
      float bank = smooth(1.05f, 0.22f, h.v + 1.1f * (cov - 0.5f));
      float snow = bank * p.shore;
      if (planet > 0) snow = mix(snow, std::max(smooth(0.34f, 0.12f, std::fabs(h.v)), 0.42f * smooth(0.50f, 0.74f, cov)), planet);
      // 起伏：雪面是静止的，水面是两层相对流动的波
      float lodr = std::log2(std::max(1e-6f, foot * T2 * 1024));
      float ru = U * T2, rv = Vv * T2;
      float ggx = 0, ggz = 0, wgx = 0, wgz = 0;
      if (snow > 0.01f) {
        ggx = c->gx.at(ru - std::floor(ru), rv - std::floor(rv), lodr);
        ggz = c->gz.at(ru - std::floor(ru), rv - std::floor(rv), lodr);
      }
      if (snow < 0.99f) {
        float a1 = ru + 0.020f * p.t, b1 = rv - 0.034f * p.t, a2 = ru * 1.31f - 0.026f * p.t + 0.37f, b2 = rv * 1.31f + 0.029f * p.t + 0.11f;
        a1 -= std::floor(a1); b1 -= std::floor(b1); a2 -= std::floor(a2); b2 -= std::floor(b2);
        wgx = 0.72f * (c->gx.at(a1, b1, lodr) + c->gx.at(a2, b2, lodr + 0.4f));
        wgz = 0.72f * (c->gz.at(a1, b1, lodr) + c->gz.at(a2, b2, lodr + 0.4f));
      }
      float gx = x / GX;
      int gi = (int)gx;
      float fx = gx - gi;
      const float* e0 = &E[((size_t)gj * gw + gi) * 3];
      const float* e1 = e0 + gw * 3;
      float ev[3];
      for (int q = 0; q < 3; q++) ev[q] = (e0[q] * (1 - fx) + e0[q + 3] * fx) * (1 - fy) + (e1[q] * (1 - fx) + e1[q + 3] * fx) * fy;
      float amp = 0.030f;
      float nx = h.nx - ggx * amp, ny = h.ny, nz = h.nz - ggz * amp;
      float nl2 = 1 / std::sqrt(nx * nx + ny * ny + nz * nz);
      nx *= nl2; ny *= nl2; nz *= nl2;
      float em = std::sqrt(ev[0] * ev[0] + ev[1] * ev[1] + ev[2] * ev[2]) + 1e-6f;
      float nd = (nx * ev[0] + ny * ev[1] + nz * ev[2]);
      float wrap = 0.18f;  // 雪的次表面散射：背光处也透一点
      float irr = std::max(0.f, (nd + wrap * em) / (1 + wrap));
      float r = 0, g = 0, b = 0;
      float ao = 0.72f + 0.28f * ny;
      float sr = 0.90f * (p.ambr * ao + irr * 1.00f), sg = 0.90f * (p.ambg * ao + irr * 0.50f), sb = 0.92f * (p.ambb * ao + irr * 0.19f);
      if (snow > 0.05f && planet < 0.5f) {  // 雪晶闪光
        float cs = std::max(0.0028f, 1.25f * foot);
        float lv = std::pow(2.f, std::floor(std::log2(cs)));
        int iu = (int)std::floor(h.u / lv), iv = (int)std::floor(h.v / lv);
        uint32_t hs = hash32((uint32_t)iu * 73856093u ^ (uint32_t)iv * 19349663u);
        float ph = (hs & 0xffff) / 65536.f, q = (hs >> 16) / 65536.f;
        if (q > 0.972f) {
          float sp = smooth(0.90f, 1.0f, std::sin(6.2832f * ph + 9.f * dx + 7.f * (cx + p.S) + 0.35f * p.t));
          float gl = sp * (irr * 5.f + 1.2f * (p.ambr + p.ambg + p.ambb)) * clampf(0.0040f / lv, 0.f, 1.f);
          sr += gl; sg += gl * 0.76f; sb += gl * 0.52f;
        }
      }
      r += snow * sr; g += snow * sg; b += snow * sb;
      if (snow < 0.99f) {
        float fr = 0.03f + 0.97f * std::pow(1 - clampf(h.cosi, 0.f, 1.f), 5.f);
        float ir = p.icer + irr * 0.020f, ig = p.iceg + irr * 0.010f, ib = p.iceb + irr * 0.004f;
        float rr = 0, rg = 0, rb = 0;
        if (p.refl > 0 && h.nz < 0.5f) {
          float wob = 0.0045f;
          float oxp = -wgx * wob * f * 0.10f, oyp = -wgz * wob * f * 0.35f;
          float sx = (x + oxp) * 0.5f, sy = (y + oyp) * 0.5f;
          int xi = (int)clampf(sx, 0, c->mw - 1.f), yi = (int)clampf(sy, 0, c->mh - 1.f);
          const float* m = &c->mir[((size_t)yi * c->mw + xi) * 3];
          float sk[3];
          sky_color(c, x, 2 * p.hy - (y + oyp), sk);
          float skf = 1 - 0.85f * smooth(0.f, 0.02f, kap);
          rr = m[0] + sk[0] * skf; rg = m[1] + sk[1] * skf; rb = m[2] + sk[2] * skf;
          // 线的倒影：反射光线与 z=0 平面求交，越高的部分越散
          float inx = -wgx * wob, inz = -wgz * wob * 0.6f;
          float vx = dx / dl, vy = dy / dl, vz = -1 / dl;
          float mx = h.nx + inx, my = h.ny, mz = h.nz + inz;
          float vn = vx * mx + vy * my + vz * mz;
          float ox = vx - 2 * vn * mx, oy = vy - 2 * vn * my, oz = vz - 2 * vn * mz;
          if (oz < -0.05f && h.z > 0) {
            float tt = -h.z / oz;
            float hx = h.x + p.S + tt * ox, hyy = h.y + tt * oy;
            float br = std::max(0.004f, p.rough * tt);
            float lod = std::log2(std::max(1.f, br * c->rs));
            float s0[3], acc[3] = {0, 0, 0};
            static const float w5[5] = {0.10f, 0.24f, 0.32f, 0.24f, 0.10f};
            for (int q = 0; q < 5; q++) {
              plane_sample(c, hx, hyy + (q - 2) * br * 2.4f, lod, s0);
              acc[0] += w5[q] * s0[0]; acc[1] += w5[q] * s0[1]; acc[2] += w5[q] * s0[2];
            }
            rr += acc[0]; rg += acc[1]; rb += acc[2];
          }
        }
        float wat = 1 - snow, fk = fr * p.refl;
        r += wat * (ir + fk * rr); g += wat * (ig + fk * rg); b += wat * (ib + fk * rb);
      }
      if (planet > 0) {
        // 星球的夜面：大气边缘一圈微光，正面是万家灯火
        float rim = std::pow(1 - clampf(h.cosi, 0.f, 1.f), 3.5f) * planet;
        r += rim * p.ambr * 1.5f; g += rim * p.ambg * 1.7f; b += rim * p.ambb * 1.9f;
        float cc = c->cover.at(au * 0.171f + 0.31f - std::floor(au * 0.171f + 0.31f), av * 0.171f + 0.17f - std::floor(av * 0.171f + 0.17f), lodc);
        float dn = smooth(0.40f, 0.78f, cc);
        float lt = 0, haze = 0;
        for (int lay = 0; lay < 2; lay++) {
          float cell = lay ? 0.052f : 0.115f, rad = std::max(lay ? 0.0075f : 0.0115f, 0.62f * fxp);
          float A = au / cell, B = av / cell;
          int ia = (int)std::floor(A), ib2 = (int)std::floor(B);
          float en = (lay ? 0.0052f : 0.0115f) / rad;
          for (int dj = -1; dj <= 1; dj++)
            for (int di = -1; di <= 1; di++) {
              uint32_t hh = hash32((uint32_t)(ia + di) * 73856093u ^ (uint32_t)(ib2 + dj) * 19349663u ^ (uint32_t)(lay * 83492791u));
              float r1 = (hh & 1023) / 1023.f, r2 = ((hh >> 10) & 1023) / 1023.f, r3 = ((hh >> 20) & 1023) / 1023.f;
              if (r3 > dn * (lay ? 0.80f : 0.55f)) continue;
              float qx = (ia + di + 0.12f + 0.76f * r1) * cell - au, qy = (ib2 + dj + 0.12f + 0.76f * r2) * cell - av;
              float d2 = qx * qx + qy * qy;
              float am = (0.45f + 2.4f * r3 * r3) * (0.86f + 0.14f * std::sin(p.t * 2.7f + r1 * 40.f));
              lt += am * en * en * std::exp(-d2 / (2 * rad * rad));
              haze += am * 0.030f * std::exp(-d2 / (2 * 0.075f * 0.075f));
            }
        }
        float limb = smooth(0.02f, 0.30f, h.cosi);
        float q = planet * limb * (1 + 5.f * p.ign);
        float le = (lt * 0.62f + haze * 1.1f) * q;
        r += le * 1.0f; g += le * 0.56f; b += le * 0.22f;
        // 点燃：灯一盏盏漫开，连成太阳
        if (p.ign > 0) {
          float rad = std::sqrt(std::max(0.f, 1 - h.cosi * h.cosi));
          float fld = 0.50f * rad * rad + 0.42f * clampf(haze * 5.5f + lt * 0.30f, 0.f, 1.f) + 0.16f * cc;
          float w = smooth(1.05f - 1.25f * p.ign, 1.33f - 1.25f * p.ign, fld);
          float ci = clampf(h.cosi, 0.f, 1.f);
          float lim = 0.70f + 0.30f * std::pow(ci, 0.60f);
          float tex = 1 + 0.12f * (cov - 0.5f) + 0.10f * (cc - 0.5f);
          float edge = 1 + 2.2f * w * (1 - w);
          r = mix(r, p.sunr * lim * tex * edge, w);
          g = mix(g, p.sung * std::pow(lim, 2.5f) * tex * edge, w);
          b = mix(b, p.sunb * lim * lim * lim * lim * lim * tex, w);
        }
      }
      // 远处融进天色
      float far = 0;
      if (kap < 0.02f) far = smooth(14.f, 90.f, dist - cz) * 0.80f;
      float cvr = p.ground;
      if (far > 0) {
        float sk[3];
        sky_color(c, x, p.hy - 1, sk);
        r = mix(r, sk[0], far); g = mix(g, sk[1], far); b = mix(b, sk[2], far);
      }
      o[0] = mix(o[0], r, cvr); o[1] = mix(o[1], g, cvr); o[2] = mix(o[2], b, cvr);
    }
  }
}

// ------------------------------------------------------------------ 线
void rc_line(Ctx* c) {
  const FP& p = c->p;
  int W = c->W, H = c->H, ns = std::max(1, (int)p.nsub), N = (int)c->px.size();
  int ax = W, ay = H, bx = -1, by = -1;
  std::fill(c->acc.begin(), c->acc.end(), 0.f);
  vector<float> sx(N), sy(N);
  for (int k = 0; k < ns; k++) {
    float u = (k + 0.5f) / ns;
    float cx = mix(p.c0x, p.c1x, u), cy = mix(p.c0y, p.c1y, u), cz = mix(p.c0z, p.c1z, u), f = mix(p.c0f, p.c1f, u);
    float ppx = mix(p.c0px, p.c1px, u), ppy = mix(p.c0py, p.c1py, u);
    float kap = mix(p.k0, p.k1, u), rot = mix(p.rot0, p.rot1, u), tip = mix(p.tip0, p.tip1, u);
    int M = std::min(N, (int)(tip / c->step) + 1);
    int x0 = W, y0 = H, x1 = -1, y1 = -1;
    float S = p.width;
    float is2 = 0.5f / (S * S);
    float R = 7.0f * S;
    float lastx = 0, lasty = 0;
    bool have = false;
    int lasti = 0;
    for (int i = 0; i < M; i++) {
      float X, Y;
      bend(p, kap, rot, c->px[i], c->py[i], X, Y);
      float d = cz - c->pz[i];
      float q = f / d;
      float xx = ppx + (X - cx) * q, yy = ppy - (Y - cy) * q;
      if (have && i != M - 1) {
        float ddx = xx - lastx, ddy = yy - lasty;
        if (ddx * ddx + ddy * ddy < 1.7f) continue;
      }
      if (have && c->pi[i] > 1e-4f) {
        float qx0 = std::min(lastx, xx) - R, qx1 = std::max(lastx, xx) + R, qy0 = std::min(lasty, yy) - R, qy1 = std::max(lasty, yy) + R;
        if (qx1 > 0 && qy1 > 0 && qx0 < W - 1 && qy0 < H - 1) {
          int ix0 = std::max(0, (int)qx0), ix1 = std::min(W - 1, (int)qx1 + 1), iy0 = std::max(0, (int)qy0), iy1 = std::min(H - 1, (int)qy1 + 1);
          float vx = xx - lastx, vy = yy - lasty, il = 1 / std::max(1e-6f, vx * vx + vy * vy);
          float I = c->pi[i] * p.linegain, T = c->pt[i], wd = c->pw[i];
          float cr = I, cg = I * mix(0.42f, 0.84f, T), cb = I * mix(0.095f, 0.56f, T);
          float is = is2 / (wd * wd);
          for (int y = iy0; y <= iy1; y++) {
            float* o = &c->scr[((size_t)y * W + ix0) * 3];
            for (int x = ix0; x <= ix1; x++, o += 3) {
              float ex = x + 0.5f - lastx, ey = y + 0.5f - lasty;
              float t = clampf((ex * vx + ey * vy) * il, 0.f, 1.f);
              ex -= t * vx; ey -= t * vy;
              float d2 = (ex * ex + ey * ey) * is;
              if (d2 > 24.f) continue;
              // 芯是平顶的、边缘干净；外面贴着一层更红的热晕
              float w = std::exp(-d2 * d2 * 0.55f - d2 * 0.35f), hl = p.halo * std::exp(-1.05f * std::sqrt(d2)) * (1 - d2 * (1 / 24.f));
              float v = cr * (w + hl);
              if (v > o[0]) { o[0] = v; o[1] = cg * (w + hl * 0.72f); o[2] = cb * (w + hl * 0.45f); }
            }
          }
          x0 = std::min(x0, ix0); x1 = std::max(x1, ix1); y0 = std::min(y0, iy0); y1 = std::max(y1, iy1);
        }
      }
      lastx = xx; lasty = yy; have = true; lasti = i;
    }
    // 笔尖：最亮的一点
    if (have && p.tipgain > 0) {
      float s = p.tipsize;
      streak(c, c->scr, W, H, lastx, lasty, lastx, lasty, s, p.tipgain * s * s * 6.2832f, p.tipgain * 0.86f * s * s * 6.2832f, p.tipgain * 0.62f * s * s * 6.2832f);
      int r = (int)(3 * s + 2);
      x0 = std::min(x0, std::max(0, (int)lastx - r)); x1 = std::max(x1, std::min(W - 1, (int)lastx + r));
      y0 = std::min(y0, std::max(0, (int)lasty - r)); y1 = std::max(y1, std::min(H - 1, (int)lasty + r));
    }
    (void)lasti;
    float iw = 1.f / ns;
    for (int y = y0; y <= y1; y++) {
      float* s = &c->scr[((size_t)y * W + x0) * 3];
      float* a = &c->acc[((size_t)y * W + x0) * 3];
      int n = (x1 - x0 + 1) * 3;
#pragma GCC ivdep
      for (int q = 0; q < n; q++) { a[q] += s[q] * iw; }
      std::memset(s, 0, n * sizeof(float));
    }
    ax = std::min(ax, x0); bx = std::max(bx, x1); ay = std::min(ay, y0); by = std::max(by, y1);
  }
  // 夜里是光（叠加），天亮后是墨（吸收）
  for (int y = ay; y <= by; y++) {
    float* a = &c->acc[((size_t)y * W + ax) * 3];
    float* o = &c->img[((size_t)y * W + ax) * 3];
    for (int x = ax; x <= bx; x++, a += 3, o += 3) {
      if (a[0] <= 0) continue;
      float li = 1 - p.ink;
      float cov = p.ink * clampf(a[0] / std::max(1e-3f, p.linegain) * 1.25f - 0.12f, 0.f, 1.f);
      o[0] = mix(o[0], 0.085f, cov) + a[0] * li;
      o[1] = mix(o[1], 0.030f, cov) + a[1] * li;
      o[2] = mix(o[2], 0.028f, cov) + a[2] * li;
    }
  }
}

// ------------------------------------------------------------------ 雪
void rc_snow(Ctx* c) {
  const FP& p = c->p;
  int N = (int)p.flakes;
  int nl = (int)c->lx.size();
  float zfar = -7.f, znear = 0.5f * (p.c0z + p.c1z) - 0.55f, zr = znear - zfar;
  float hv = 0.5f * c->W / (p.c0f / p.c0z);
  float Bx = 2 * (hv * 2.6f + 0.6f), By = 5.2f;
  float kap = 0.5f * (p.k0 + p.k1);
  float cxm = 0.5f * (p.c0x + p.c1x);
  for (int i = 0; i < N; i++) {
    uint32_t s = 1000003u * (i + 1);
    float rz = hf(s + 1), rx = hf(s + 2), ry = hf(s + 3), rs = hf(s + 4), r5 = hf(s + 5), r6 = hf(s + 6);
    float z = zfar + zr * rz;
    float sp = p.fall * (0.65f + 0.7f * rs);
    float pos[2][2];
    for (int k = 0; k < 2; k++) {
      float tt = p.snowt + k * 0.8f / 60.f;
      float y = ry * By - sp * tt;
      y -= std::floor(y / By) * By;
      float x = rx * Bx + (p.windx + p.wind * (tt - p.snowt)) * (0.8f + 0.5f * r5) + 0.06f * std::sin(tt * (0.9f + r5) + 6.28f * r6) + 0.03f * std::sin(tt * (2.1f + r6) + 6.28f * r5);
      float cxx = k ? p.c1x : p.c0x;
      float ref = cxm - Bx * 0.5f;
      x = ref + (x - ref) - std::floor((x - ref) / Bx) * Bx;
      pos[k][0] = x; pos[k][1] = y - 0.05f;
      (void)cxx;
    }
    if (std::fabs(pos[1][0] - pos[0][0]) > 1 || std::fabs(pos[1][1] - pos[0][1]) > 1) continue;
    float d0 = p.c0z - z, d1 = p.c1z - z;
    float q0 = p.c0f / d0, q1 = p.c1f / d1;
    float x0 = p.c0px + (pos[0][0] - p.c0x) * q0, y0 = p.c0py - (pos[0][1] - p.c0y) * q0;
    float x1 = p.c1px + (pos[1][0] - p.c1x) * q1, y1 = p.c1py - (pos[1][1] - p.c1y) * q1;
    if (std::max(x0, x1) < -80 || std::min(x0, x1) > c->W + 80 || std::max(y0, y1) < -80 || std::min(y0, y1) > c->H + 80) continue;
    float size = (0.0026f + 0.0040f * rs * rs) * q0;
    float coc = p.aper * std::fabs(d0 - p.c0z) / d0 * c->W / 1080.f;
    if (p.c0f / p.c0z < 380) coc *= p.c0f / p.c0z / 380.f;
    float sig = std::sqrt(size * size + 0.30f * coc * coc + 0.25f);
    // 被线照亮
    float X = pos[0][0], Y = pos[0][1], e = 0;
    const float *LX = c->lx.data(), *LY = c->ly.data(), *LZ = c->lz.data(), *LP = c->lp.data();
#pragma GCC ivdep
    for (int q = 0; q < nl; q++) {
      float ax = LX[q] - X, ay = LY[q] - Y, az = LZ[q] - z;
      e += LP[q] / (ax * ax + ay * ay + az * az + 0.02f);
    }
    float en = size * size * 6.2832f * p.flakegain * (0.35f + 1.1f * r6 * r6);
    float fade = (1 - smooth(0.0f, 0.10f, kap)) * smooth(0.0f, 0.25f, pos[0][1] + 0.05f);
    if (coc > 6) en *= mix(1.f, 0.55f, smooth(6, 30, coc));
    en *= fade;
    if (en <= 0) continue;
    flake(c->img, c->W, c->H, x0, y0, x1, y1, sig, en * (e * 1.0f + p.ambr * 1.7f), en * (e * 0.60f + p.ambg * 1.7f), en * (e * 0.30f + p.ambb * 1.7f));
  }
}

// ------------------------------------------------------------------ 字：每个字像灯丝一样从笔画里亮起来
void rc_glyph(Ctx* c, const float* a, const float* tm, int w, int h, float X, float Y, float prog, float op, float r, float g, float b, float hot) {
  int x0 = (int)std::floor(X), y0 = (int)std::floor(Y);
  const float edge = 0.22f;
  float P = prog * (1 + edge);
  for (int y = 0; y < h; y++) {
    int yy = y + y0;
    if (yy < 0 || yy >= c->H) continue;
    for (int x = 0; x < w; x++) {
      int xx = x + x0;
      if (xx < 0 || xx >= c->W) continue;
      float al = a[y * w + x];
      if (al <= 0.003f) continue;
      float q = (P - tm[y * w + x]) / edge;
      if (q <= 0) continue;
      float k = al * clampf(q, 0, 1) * op;
      float ht = hot * al * op * std::exp(-0.9f * std::max(0.f, q - 0.5f)) * clampf(q * 2, 0, 1);
      float* o = &c->img[((size_t)yy * c->W + xx) * 3];
      o[0] = mix(o[0], r, k) + ht * 1.00f;
      o[1] = mix(o[1], g, k) + ht * 0.62f;
      o[2] = mix(o[2], b, k) + ht * 0.27f;
    }
  }
}

// 直接叠加一张 RGB 图（线性），mul 为背景乘数图（可空）
void rc_layer(Ctx* c, const float* rgb, const float* mul, int w, int h, int X, int Y, float op) {
  for (int y = 0; y < h; y++) {
    int yy = y + Y;
    if (yy < 0 || yy >= c->H) continue;
    for (int x = 0; x < w; x++) {
      int xx = x + X;
      if (xx < 0 || xx >= c->W) continue;
      float* o = &c->img[((size_t)yy * c->W + xx) * 3];
      float m = mul ? 1 - op * (1 - mul[y * w + x]) : 1;
      for (int q = 0; q < 3; q++) o[q] = o[q] * m + op * rgb[(y * w + x) * 3 + q];
    }
  }
}

// 压暗文字背后的画面，保证可读
void rc_shade(Ctx* c, float X, float Y, float rx, float ry, float k) {
  int y0 = std::max(0, (int)(Y - 2 * ry)), y1 = std::min(c->H - 1, (int)(Y + 2 * ry));
  int x0 = std::max(0, (int)(X - 2 * rx)), x1 = std::min(c->W - 1, (int)(X + 2 * rx));
  for (int y = y0; y <= y1; y++)
    for (int x = x0; x <= x1; x++) {
      float dx = (x - X) / rx, dy = (y - Y) / ry;
      float m = 1 - k * std::exp(-1.2f * (dx * dx * dx * dx + dy * dy * dy * dy));
      float* o = &c->img[((size_t)y * c->W + x) * 3];
      o[0] *= m; o[1] *= m; o[2] *= m;
    }
}

// 晨雾里的远山：山脊清楚，往下化进雾里（水墨的画法）
void rc_hills(Ctx* c, float op, const float* k, float ybase, float hgt, float shift) {
  const int L = 5;
  vector<float> ridge(c->W);
  for (int i = 0; i < L; i++) {
    float d = i / (float)(L - 1);  // 0 最远
    float fr = mix(0.30f, 0.16f, d) * c->W / 1080.f, am = hgt * mix(0.55f, 0.75f, d);
    for (int x = 0; x < c->W; x++) {
      float u = (x / (float)c->W - 0.5f) * fr + 0.173f * i + shift * mix(0.02f, 0.10f, d);
      float n = c->cover.at(u - std::floor(u), 0.137f + 0.191f * i, 1.0f);
      float n2 = c->relief.at(u * 1.7f - std::floor(u * 1.7f), 0.411f + 0.13f * i, 1.5f);
      ridge[x] = ybase + hgt * 0.42f * i - am * (1.55f * (n - 0.32f) + 0.20f * (n2 - 0.5f));
    }
    float cr = mix(k[0], k[3], d), cg = mix(k[1], k[4], d), cb = mix(k[2], k[5], d);
    float a0 = op * mix(0.42f, 0.92f, d), fall = hgt * mix(0.55f, 1.15f, d);
    int y0 = std::max(0, (int)*std::min_element(ridge.begin(), ridge.end()) - 1);
    for (int y = y0; y < c->H; y++) {
      float* o = &c->img[(size_t)y * c->W * 3];
      for (int x = 0; x < c->W; x++, o += 3) {
        float t = y + 0.5f - ridge[x];
        if (t <= -0.5f) continue;
        float a = a0 * clampf(t + 0.5f, 0, 1) * std::exp(-std::max(0.f, t) / fall);
        float m = op * 0.55f * smooth(0.f, fall * 2.2f, t) * (1 - d * 0.5f);
        o[0] = mix(mix(o[0], cr, a), k[6], m * 0.35f);
        o[1] = mix(mix(o[1], cg, a), k[7], m * 0.35f);
        o[2] = mix(mix(o[2], cb, a), k[8], m * 0.35f);
      }
    }
  }
}

// 圆盘外的晕
void rc_corona(Ctx* c, float X, float Y, float R, float wid, float r, float g, float b, float inside) {
  for (int y = 0; y < c->H; y++) {
    float* o = &c->img[(size_t)y * c->W * 3];
    for (int x = 0; x < c->W; x++, o += 3) {
      float d = std::sqrt((x - X) * (x - X) + (y - Y) * (y - Y)) - R;
      float w = d < 0 ? inside : 0.62f * std::exp(-d / wid) + 0.38f * std::exp(-d / (wid * 0.22f));
      if (w < 1e-4f) continue;
      o[0] += r * w; o[1] += g * w; o[2] += b * w;
    }
  }
}

float* rc_img(Ctx* c) { return c->img.data(); }

// ------------------------------------------------------------------ 收尾：辉光、曝光、胶片曲线、颗粒
static void down(const vector<float>& a, int w, int h, vector<float>& b, int& W2, int& H2) {
  W2 = (w + 1) / 2; H2 = (h + 1) / 2;
  b.assign((size_t)W2 * H2 * 3, 0.f);
  static const float k[4] = {0.125f, 0.375f, 0.375f, 0.125f};
  vector<float> t((size_t)W2 * h * 3);
  for (int y = 0; y < h; y++)
    for (int x = 0; x < W2; x++)
      for (int q = 0; q < 3; q++) {
        float s = 0;
        for (int i = 0; i < 4; i++) s += k[i] * a[((size_t)y * w + std::min(w - 1, std::max(0, 2 * x - 1 + i))) * 3 + q];
        t[((size_t)y * W2 + x) * 3 + q] = s;
      }
  for (int y = 0; y < H2; y++) {
    float* o = &b[(size_t)y * W2 * 3];
    for (int i = 0; i < 4; i++) {
      const float* s = &t[(size_t)std::min(h - 1, std::max(0, 2 * y - 1 + i)) * W2 * 3];
      float kk = k[i];
#pragma GCC ivdep
      for (int x = 0; x < W2 * 3; x++) o[x] += kk * s[x];
    }
  }
}
static void up_add(const vector<float>& a, int w, int h, vector<float>& b, int W2, int H2, float ka, float kb) {
  for (int y = 0; y < H2; y++) {
    float v = (y + 0.5f) * 0.5f - 0.5f;
    int yi = (int)std::floor(v);
    float fy = v - yi;
    const float* a0 = &a[(size_t)std::min(h - 1, std::max(0, yi)) * w * 3];
    const float* a1 = &a[(size_t)std::min(h - 1, std::max(0, yi + 1)) * w * 3];
    float* o = &b[(size_t)y * W2 * 3];
    for (int x = 0; x < W2; x++) {
      float u = (x + 0.5f) * 0.5f - 0.5f;
      int xi = (int)std::floor(u);
      float fx = u - xi;
      int p0 = std::min(w - 1, std::max(0, xi)) * 3, p1 = std::min(w - 1, std::max(0, xi + 1)) * 3;
      for (int q = 0; q < 3; q++) {
        float s = (a0[p0 + q] * (1 - fx) + a0[p1 + q] * fx) * (1 - fy) + (a1[p0 + q] * (1 - fx) + a1[p1 + q] * fx) * fy;
        o[x * 3 + q] = o[x * 3 + q] * kb + s * ka;
      }
    }
  }
}

void rc_finish(Ctx* c, uint8_t* out) {
  const FP& p = c->p;
  int W = c->W, H = c->H;
  if (p.bloom > 0) {
    int ws[9], hs[9];
    // 高光压一下再进辉光，避免单个像素炸开
    int L = 7;
    const vector<float>* src = &c->img;
    int w = W, h = H;
    for (int l = 0; l < L; l++) {
      down(*src, w, h, c->bl[l], ws[l], hs[l]);
      src = &c->bl[l]; w = ws[l]; h = hs[l];
    }
    static const float wt[7] = {0.30f, 0.24f, 0.19f, 0.15f, 0.12f, 0.10f, 0.09f};
    for (int l = L - 1; l > 0; l--) up_add(c->bl[l], ws[l], hs[l], c->bl[l - 1], ws[l - 1], hs[l - 1], l == L - 1 ? wt[l] : 1.f, wt[l - 1]);
    up_add(c->bl[0], ws[0], hs[0], c->img, W, H, p.bloom, 1.f);
  }
  float cxp = W * 0.5f, cyp = H * 0.5f, ir2 = 1.f / (cxp * cxp + cyp * cyp);
  uint32_t seed = (uint32_t)p.seed * 2654435761u + 12345u;
  for (int y = 0; y < H; y++) {
    const float* s = &c->img[(size_t)y * W * 3];
    uint8_t* o = out + (size_t)y * W * 3;
    uint32_t st = hash32(seed + y * 7919u) | 1u;
    for (int x = 0; x < W; x++, s += 3, o += 3) {
      float r2 = ((x - cxp) * (x - cxp) + (y - cyp) * (y - cyp)) * ir2;
      float ex = p.expo * (1 - p.vig * r2 * r2);
      float col[3] = {std::max(0.f, s[0] * ex), std::max(0.f, s[1] * ex), std::max(0.f, s[2] * ex)};
      // 强光往白里走
      float mx = std::max(col[0], std::max(col[1], col[2]));
      float ds = smooth(2.2f, 14.f, mx) * 0.50f;
      float lum = 0.2627f * col[0] + 0.678f * col[1] + 0.0593f * col[2];
      st ^= st << 13; st ^= st >> 17; st ^= st << 5;
      float n1 = (st >> 8) * (1.f / 16777216.f);
      st ^= st << 13; st ^= st >> 17; st ^= st << 5;
      float n2 = (st >> 8) * (1.f / 16777216.f);
      float gn = (n1 + n2 - 1.f);
      for (int q = 0; q < 3; q++) {
        float v = mix(col[q], std::max(lum, mx * 0.80f), ds);
        v = (v * (2.51f * v + 0.03f)) / (v * (2.43f * v + 0.59f) + 0.14f);
        v = clampf(v, 0.f, 1.f);
        v = v <= 0.0031308f ? 12.92f * v : 1.055f * std::pow(v, 1 / 2.4f) - 0.055f;
        float ga = p.grain * (0.55f + 0.9f * v * (1 - v) * 2);
        v = v * 255.f + gn * ga;
        o[q] = (uint8_t)clampf(v + 0.5f, 0.f, 255.f);
      }
    }
  }
}
}
