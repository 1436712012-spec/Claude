// globe.h — planet Earth from orbit: ray-traced sphere, single-scattering atmosphere,
// relief, real cloud fields (GridSat-B1 infrared), city lights, sea-surface temperature.
#pragma once
#include "film.h"
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
namespace film {
// memory-mapped 8-bit texture (shared between render processes)
struct MTex {
  int w = 0, h = 0, c = 0; const uint8_t* p = nullptr;
  static const MTex& get(const std::string& name) { static std::map<std::string, MTex> C; auto it = C.find(name); if (it != C.end()) return it->second; MTex t; t.open(name); return C[name] = t; }
  void open(const std::string& name) { std::string s = name[0] == '/' ? name : assetDir() + "/" + name; int fd = ::open(s.c_str(), O_RDONLY); if (fd < 0) { std::fprintf(stderr, "mtex missing %s\n", s.c_str()); std::exit(3); }
    struct stat st; fstat(fd, &st); const uint8_t* b = (const uint8_t*)mmap(nullptr, st.st_size, PROT_READ, MAP_SHARED, fd, 0); ::close(fd); const int32_t* q = (const int32_t*)(b + 4); w = q[0]; h = q[1]; c = q[2]; p = b + 20; }
  inline void samp(float u, float v, float* o) const { // u wraps, normalised; raw 0..255
    u = u * w - 0.5f; v = v * h - 0.5f; int x0 = int(std::floor(u)), y0 = int(std::floor(v)); float fx = u - x0, fy = v - y0; auto X = [&](int x) { x %= w; return x < 0 ? x + w : x; }; auto Y = [&](int y) { return y < 0 ? 0 : y >= h ? h - 1 : y; };
    const uint8_t *a = p + (size_t(Y(y0)) * w + X(x0)) * c, *b = p + (size_t(Y(y0)) * w + X(x0 + 1)) * c, *d = p + (size_t(Y(y0 + 1)) * w + X(x0)) * c, *e = p + (size_t(Y(y0 + 1)) * w + X(x0 + 1)) * c;
    float w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy; for (int k = 0; k < c; k++) o[k] = a[k] * w0 + b[k] * w1 + d[k] * w2 + e[k] * w3; }
};
inline V3 llToV(float lonDeg, float latDeg, float r = 1) { float a = lonDeg * PI / 180, b = latDeg * PI / 180, c = std::cos(b); return {r * c * std::cos(a), r * std::sin(b), -r * c * std::sin(a)}; }
inline void vToLL(const V3& p, float& lon, float& lat) { lat = std::asin(clampf(p.y, -1, 1)) * 180 / PI; lon = std::atan2(-p.z, p.x) * 180 / PI; }
inline V3 sunDirection(double dayOfYear, double utcHour) { double dec = -23.44 * std::cos(2 * M_PI * (dayOfYear + 10) / 365.25), B = 2 * M_PI * (dayOfYear - 81) / 364, eot = 9.87 * std::sin(2 * B) - 7.53 * std::cos(B) - 1.5 * std::sin(B); return llToV(float((12 - utcHour - eot / 60) * 15), float(dec)); }

struct Globe {
  V3 sun{1, 0, 0}; float sunI = 3.2f, night = 1.0f, moon = 0.010f, cloudAmt = 1.0f, atmo = 1.0f, landSat = 0.75f, dayGain = 1.0f, relief = 1.0f;
  const MTex *A = nullptr, *B = nullptr, *C0 = nullptr, *C1 = nullptr; float cmix = 0; // clouds: lat span +-70
  const MTex *S0 = nullptr, *S1 = nullptr; float smix = 0, sst = 0;                     // SST anomaly texture (128 = 0, 16/degC)
  float cityTintK = 2700; float cloudLatSpan = 70;
  static V3 sstColor(float a) { // anomaly degC -> emissive colour: ember for warm, abyss blue for cold
    float w = std::max(0.f, a), c = std::max(0.f, -a); V3 hot = V3(1.0f, .16f, .025f) * (0.16f * w * w) + V3(1.f, .55f, .15f) * (0.030f * w * w * w) + V3(1.f, .85f, .6f) * (.0045f * w * w * w * w); return hot + V3(.02f, .16f, .5f) * (0.10f * c * c); }
  inline float cloud(float lon, float lat) const { if (!C0) return 0; float u = (lon + 180) / 360, v = (cloudLatSpan - lat) / (2 * cloudLatSpan); float e = 1 - sstep(cloudLatSpan - 8, cloudLatSpan, std::fabs(lat)); if (e <= 0) return 0; float o[4]; C0->samp(u, v, o); float a = o[0]; if (C1 && cmix > 0) { C1->samp(u, v, o); a += (o[0] - a) * cmix; } return a / 255.f * e * cloudAmt; }
  void render(Frame& F, const Cam& cam, int y0 = 0, int y1 = -1) const {
    if (y1 < 0) y1 = F.h; const float Rt = 1.018f, HR = 0.0021f, HM = 0.0007f; const V3 bR(5.8f * 3.1f, 13.5f * 3.1f, 33.1f * 3.1f); const float bM = 34.f; float nrmK = 1.f;
    static float lin[256]; static bool init = false; if (!init) { for (int i = 0; i < 256; i++) { float v = i / 255.f; lin[i] = v <= .04045f ? v / 12.92f : std::pow((v + .055f) / 1.055f, 2.4f); } init = true; }
    auto toLin = [&](float x) { int i = int(x); float f = x - i; return i >= 255 ? 1.f : lin[i] + (lin[i + 1] - lin[i]) * f; };
    for (int y = y0; y < y1; y++) for (int x = 0; x < F.w; x++) {
        V3 d = cam.ray(x + .5f, y + .5f), o = cam.pos; float b = dot(o, d), c = dot(o, o); float disc = b * b - c + 1, dt = b * b - c + Rt * Rt; if (dt <= 0) continue; float sq = std::sqrt(dt), t0 = std::max(0.f, -b - sq), t1 = -b + sq; if (t1 <= 0) continue; V3 col; bool hit = disc > 0 && (-b - std::sqrt(disc)) > 0; float cov = 1;
        if (hit) { t1 = -b - std::sqrt(disc); }
        float perp = std::sqrt(std::max(0.f, c - b * b)); float pxw = -b / (cam.f * cam.h * .5f); if (!hit && perp < 1 + pxw && b < 0) { hit = false; }
        V3 surf;
        if (hit) {
          V3 p = o + d * t1, n = norm(p); float lon, lat; vToLL(n, lon, lat); float u = (lon + 180) / 360, v = (90 - lat) / 180; float a[4], q[4] = {128, 128, 0, 0}; A->samp(u, v, a); if (B) B->samp(u, v, q);
          float water = q[3] / 255.f; V3 alb(toLin(a[0]), toLin(a[1]), toLin(a[2])); float al = lum(alb); alb = mix(V3(al), alb, landSat) * .85f; V3 e = norm(cross(V3(0, 1, 0), n)), nn = cross(n, e);
          V3 N = norm(n + e * ((q[0] - 128) / 127.f * relief * nrmK * (1 - water * .8f)) + nn * ((q[1] - 128) / 127.f * relief * nrmK * (1 - water * .8f))); float mu = dot(n, sun), nl = std::max(0.f, dot(N, sun));
          float day = sstep(-.10f, .12f, mu); V3 sunC = vexp(V3(-.05f, -.12f, -.28f) * (1.f / std::max(.06f, mu + .06f))) * (sunI * day);
          V3 sea(.0035f, .012f, .026f); V3 base = mix(alb, sea, water); surf = base * sunC * (nl * .9f + .05f * day);
          if (water > .02f) { V3 h = norm(sun - d); float nh = std::max(0.f, dot(n, h)); float rough = .22f, a2 = rough * rough * rough * rough; float den = nh * nh * (a2 - 1) + 1; float D = a2 / (PI * den * den); float fr = .02f + .98f * std::pow(1 - std::max(0.f, -dot(n, d)), 5.f); surf += sunC * (water * D * fr * .32f * std::max(0.f, mu)); }
          float nite = 1 - sstep(-.16f, .06f, mu); surf += base * V3(.55f, .75f, 1.f) * (moon * (.35f + .65f * std::max(0.f, dot(N, norm(cam.pos)))));
          float cl = cloud(lon, lat); float cit = a[3] / 255.f; cit = cit * cit; static const V3 cT = blackbody(2650), cW = blackbody(4300); V3 city = mix(cT, cW, sstep(.35f, 1.f, cit)) * (cit * 2.6f * night * nite);
          // clouds: shell slightly above the surface, self-shadowed by sampling towards the sun
          float sh = 0; if (C0) { V3 ts = sun - n * mu; float tl = len(ts); if (tl > 1e-4f) { ts = ts / tl; float s1 = 0; for (int k = 1; k <= 3; k++) { V3 qv = norm(n + ts * (.0032f * k)); float lo, la; vToLL(qv, lo, la); s1 += std::max(0.f, cloud(lo, la) - cl * (1.f - .12f * k)); } sh = s1 * .55f; } }
          float ca = clamp01(cl * 1.25f); float cd = sstep(-.12f, .16f, mu); V3 cloudC = vexp(V3(-.03f, -.09f, -.22f) * (1.f / std::max(.05f, mu + .07f))) * (sunI * cd * (.10f + .62f * std::pow(std::max(0.f, mu + .06f), .72f)) * std::exp(-1.7f * sh) * (.55f + .45f * cl)); cloudC += V3(.55f, .72f, 1.f) * (moon * 2.6f * (.5f + .5f * cl)) + city * .10f;
          if (sst > 0 && S0) { float s[4]; S0->samp(u, v, s); float an = (s[0] - 128) / 16.f; if (S1 && smix > 0) { S1->samp(u, v, s); an += ((s[0] - 128) / 16.f - an) * smix; } float fade = water; surf += sstColor(an) * (sst * fade); ca *= mix(1.f, .55f, clamp01(sst)); }
          surf += city * (1 - ca * .75f); surf = surf * (1 - ca) + cloudC * ca; surf = surf * dayGain; }
        // atmosphere
        const int NS = 12; float ds = (t1 - t0) / NS; V3 ins, odv; float cosT = dot(d, sun); float pr = .0597f * (1 + cosT * cosT), g = .76f; float pm = .1194f * (1 - g * g) * (1 + cosT * cosT) / ((2 + g * g) * std::pow(1 + g * g - 2 * g * cosT, 1.5f)); float oR = 0, oM = 0;
        for (int i = 0; i < NS; i++) { V3 p = o + d * (t0 + ds * (i + .5f)); float r = len(p), h = std::max(0.f, r - 1); float dR = std::exp(-h / HR), dM = std::exp(-h / HM); oR += dR * ds; oM += dM * ds; float mu = dot(p, sun) / r; float hz = -std::sqrt(std::max(0.f, 1 - 1 / (r * r))); float vis = sstep(hz - .055f, hz + .03f, mu); if (vis <= 0) continue; float ch = 1.f / (std::max(mu, 0.f) + .15f * std::pow(std::max(1.f, 93.885f - std::acos(clampf(mu, -1, 1)) * 57.2958f), -1.253f)); ch = std::min(ch, 40.f);
          V3 tau = bR * (HR * dR * ch * .55f + oR) + V3(bM * 1.1f) * (HM * dM * ch * .55f + oM); V3 tr = vexp(-tau); ins += tr * (bR * (dR * pr) + V3(bM * dM * pm)) * (ds * vis); }
        V3 T = vexp(-(bR * oR + V3(bM * 1.1f * oM)) * .8f); V3 outc = (hit ? surf * mix(V3(1), T, atmo) : V3()) + ins * (sunI * 2.7f * atmo);
        if (!hit && F.at(x, y)[3] >= 0) { V3 bg = F.get(x, y); outc += bg * T; } F.set(x, y, outc); }
  }
  // is a point near the globe hidden behind it?
  static inline bool occluded(const V3& cam, const V3& p) { V3 d = p - cam; float L = len(d); d = d / L; float b = dot(cam, d), c = dot(cam, cam) - 1; float disc = b * b - c; if (disc <= 0) return false; float t = -b - std::sqrt(disc); return t > 0 && t < L - 1e-4f; }
};
// procedural star field with a faint galactic band, stable under camera rotation
inline void stars(Splatter& S, const Cam& cam, float gain, int n = 14000, uint64_t seed = 99) {
  static std::vector<std::pair<V3, V3>> P; if (P.empty()) { Rng r(seed); V3 gp = norm(V3(.3f, .8f, .52f)); for (int i = 0; i < n; i++) { V3 d = r.sphere(); if (i % 3) { d = norm(d - gp * (dot(d, gp) * (0.80f + .15f * r.f()))); } float m = std::pow(r.f() + 1e-4f, -.80f); P.push_back({d, blackbody(r.f(3200, 11000)) * std::min(m, 260.f)}); } }
  for (auto& s : P) { float sx, sy, k; if (cam.project(cam.pos + s.first * 100.f, sx, sy, k) < 0) continue; S.dot(sx, sy, 1.0f, s.second * (gain * .012f)); }
}
} // namespace film
