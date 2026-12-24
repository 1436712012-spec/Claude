// Files, cameras and keyframe tracks.
#pragma once
#include "render.h"
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <string>

inline std::string bakeDir() { const char* e = getenv("TONGCHEN_BAKE"); return e ? e : "build/bake"; }

template <class T> struct Mapped {
  const T* p = nullptr; size_t n = 0;
  bool open(const std::string& name, bool need = true) {
    std::string f = bakeDir() + "/" + name; int fd = ::open(f.c_str(), O_RDONLY);
    if (fd < 0) { if (need) { fprintf(stderr, "missing %s\n", f.c_str()); exit(1); } return false; }
    struct stat s; fstat(fd, &s); n = s.st_size / sizeof(T);
    p = (const T*)mmap(nullptr, s.st_size, PROT_READ, MAP_SHARED, fd, 0); ::close(fd);
    madvise((void*)p, s.st_size, MADV_WILLNEED);
    return true;
  }
  const T* operator+(size_t i) const { return p + i; }
};

struct View { v3 r, u, f, p; };
inline View lookAt(v3 pos, v3 tgt, float roll = 0) {
  View v; v.p = pos; v.f = norm(tgt - pos);
  v3 up = std::fabs(v.f.y) > 0.999f ? v3{0, 0, 1} : v3{0, 1, 0};
  v3 r = norm(cross(up, v.f)), u = cross(v.f, r); float c = std::cos(roll), s = std::sin(roll);
  v.r = r * c + u * s; v.u = u * c - r * s; return v;
}
INL V3 toView(const View& v, V3 p) {
  V3 d = p - splat(v.p); return V3(dot(d, splat(v.r)), dot(d, splat(v.u)), dot(d, splat(v.f)));
}
INL V3 dirToView(const View& v, V3 d) { return V3(dot(d, splat(v.r)), dot(d, splat(v.u)), dot(d, splat(v.f))); }
inline v3 toView(const View& v, v3 p) { v3 d = p - v.p; return {dot(d, v.r), dot(d, v.u), dot(d, v.f)}; }
inline v3 dirToView(const View& v, v3 d) { return {dot(d, v.r), dot(d, v.u), dot(d, v.f)}; }

// Cubic Hermite through keyframes with finite-difference tangents; eases to rest only where asked.
template <class T> struct Track {
  std::vector<float> t; std::vector<T> v; bool restA = false, restB = false;
  Track() {}
  Track(std::initializer_list<std::pair<float, T>> l, bool a = false, bool b = false) : restA(a), restB(b) { for (auto& k : l) { t.push_back(k.first); v.push_back(k.second); } }
  T slope(int i) const { return (v[i + 1] - v[i]) * (1.f / (t[i + 1] - t[i])); }
  T tan(int i) const {
    int n = (int)t.size();
    if (i == 0) return restA ? slope(0) * 0.f : slope(0);
    if (i == n - 1) return restB ? slope(n - 2) * 0.f : slope(n - 2);
    float h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i];
    return (slope(i - 1) * h1 + slope(i) * h0) * (1.f / (h0 + h1));
  }
  T at(float x) const {
    int n = (int)t.size(); if (n == 1) return v[0];
    if (x <= t[0]) return v[0] + tan(0) * (x - t[0]);
    if (x >= t[n - 1]) return v[n - 1] + tan(n - 1) * (x - t[n - 1]);
    int i = 0; while (x > t[i + 1]) i++;
    float h = t[i + 1] - t[i], s = (x - t[i]) / h, s2 = s * s, s3 = s2 * s;
    return v[i] * (2 * s3 - 3 * s2 + 1) + tan(i) * (h * (s3 - 2 * s2 + s)) + v[i + 1] * (-2 * s3 + 3 * s2) + tan(i + 1) * (h * (s3 - s2));
  }
};
typedef Track<float> TF; typedef Track<v3> T3;

// 256-entry linear-light palettes, sampled per grain.
struct Ramp {
  alignas(64) float r[272], g[272], b[272];
  Ramp(std::initializer_list<std::pair<float, v3>> l) {
    std::vector<std::pair<float, v3>> k(l);
    for (int i = 0; i < 272; i++) {
      float x = std::min(1.f, i / 255.f); size_t j = 0; while (j + 2 < k.size() && x > k[j + 1].first) j++;
      float f = satf((x - k[j].first) / (k[j + 1].first - k[j].first)); f = f * f * (3 - 2 * f);
      v3 c = lerp(k[j].second, k[j + 1].second, f); r[i] = c.x; g[i] = c.y; b[i] = c.z;
    }
  }
  INL V3 at(F x) const {
    x = sat(x) * F(254.999f); F fl = ffloor(x); I i = toi(fl); F f = x - fl; I j = i + I(1);
    return V3(mix(gather(r, i), gather(r, j), f), mix(gather(g, i), gather(g, j), f), mix(gather(b, i), gather(b, j), f));
  }
};
