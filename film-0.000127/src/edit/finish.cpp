// finish.cpp - last pass over the picture: titles, film grain, dither.
// The outermost ring of pixels is taken from the next one: there the renderer's lens fringe samples beyond the frame and loses its red.
// ffmpeg (yuv444p10le) | finish <layers.bin> <first frame> <W> <H> <grain x> <8|10> | ffmpeg (yuv420p / yuv420p10le)
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
struct Layer { float t0, t1, fi, fo, r, g, b, a, settle, tau, shadow, pad; int32_t x, y, w, h; std::vector<uint8_t> al, sh; };
struct Rng { uint64_t s; explicit Rng(uint64_t q) : s(q * 0x9E3779B97F4A7C15ull + 0x1234567) {} uint64_t next() { uint64_t z = (s += 0x9E3779B97F4A7C15ull); z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull; z = (z ^ (z >> 27)) * 0x94D049BB133111EBull; return z ^ (z >> 31); } };
static inline float ss(float x) { x = std::min(1.f, std::max(0.f, x)); return x * x * (3 - 2 * x); }
static inline float c01(float x) { return std::min(1.f, std::max(0.f, x)); }
int main(int c, char** v) {
  if (c < 7) return 1; FILE* f = std::fopen(v[1], "rb"); if (!f) return 2; int32_t h[2]; if (std::fread(h, 4, 2, f) != 2) return 2; std::vector<float> G(h[1]); if (std::fread(G.data(), 4, G.size(), f) != G.size()) return 2; std::vector<Layer> L(h[0]);
  for (auto& l : L) { if (std::fread(&l, 4, 16, f) != 16) return 2; l.al.resize(size_t(l.w) * l.h); l.sh.resize(l.al.size()); if (std::fread(l.al.data(), 1, l.al.size(), f) != l.al.size() || std::fread(l.sh.data(), 1, l.sh.size(), f) != l.sh.size()) return 2; } std::fclose(f);
  int fr = atoi(v[2]), W = atoi(v[3]), H = atoi(v[4]), bits = atoi(v[6]); float gs = float(atof(v[5])); size_t N = size_t(W) * H; std::vector<uint16_t> in(N * 3); std::vector<float> R(N), Gg(N), B(N), n(size_t(W + 2) * (H + 2)), U(N), V(N); std::vector<uint8_t> o8(N * 3 / 2); std::vector<uint16_t> o10(N * 3 / 2);
  for (;; fr++) {
    if (std::fread(in.data(), 2, in.size(), stdin) != in.size()) break; const uint16_t *y = in.data(), *u = y + N, *w = u + N; float t = fr / 24.f;
    for (size_t i = 0; i < N; i++) { float Y = (y[i] - 64.f) / 876.f, Cb = (u[i] - 512.f) / 896.f, Cr = (w[i] - 512.f) / 896.f; R[i] = c01(Y + 1.5748f * Cr); Gg[i] = c01(Y - .187324f * Cb - .468124f * Cr); B[i] = c01(Y + 1.8556f * Cb); }
    for (auto* q : {&R, &Gg, &B}) { float* z = q->data(); for (int j = 0; j < H; j++) { z[size_t(j) * W] = z[size_t(j) * W + 1]; z[size_t(j) * W + W - 1] = z[size_t(j) * W + W - 2]; } std::copy(z + W, z + 2 * W, z); std::copy(z + size_t(H - 2) * W, z + size_t(H - 1) * W, z + size_t(H - 1) * W); }
    for (auto& l : L) { if (t < l.t0 || t >= l.t1) continue; float a = l.a * (l.settle + (1 - l.settle) * std::exp(-(t - l.t0) / l.tau)) * (l.fi > 0 ? ss((t - l.t0 + .02f) / l.fi) : 1) * (l.fo > 0 ? ss((l.t1 - t) / l.fo) : 1); if (a <= .002f) continue;
      for (int j = 0; j < l.h; j++) { int yy = l.y + j; if (yy < 0 || yy >= H) continue; for (int i = 0; i < l.w; i++) { int xx = l.x + i; if (xx < 0 || xx >= W) continue; size_t k = size_t(j) * l.w + i; if (!l.al[k] && !l.sh[k]) continue; size_t p = size_t(yy) * W + xx; float s = 1 - l.shadow * a * l.sh[k] / 255.f, q = a * l.al[k] / 255.f; R[p] = R[p] * s * (1 - q) + l.r * q; Gg[p] = Gg[p] * s * (1 - q) + l.g * q; B[p] = B[p] * s * (1 - q) + l.b * q; } } }
    float gr = gs * (fr < int(G.size()) ? G[fr] : .03f); // silver grain: correlated over a cross of five, strongest in the mid-tones
    if (gr > 0) { Rng q(0xC0FFEEull ^ (uint64_t(fr) << 20)); for (auto& z : n) { uint64_t a = q.next(); z = (float(a & 0x1FFFFF) + float((a >> 21) & 0x1FFFFF) + float(a >> 43)) * (1.f / 2097152.f) - 1.5f; }
      for (int j = 0; j < H; j++) { const float* m = &n[size_t(j + 1) * (W + 2) + 1]; for (int i = 0; i < W; i++) { float g = (m[i] * 2 + m[i + 1] + m[i - 1] + m[i + W + 2] + m[i - W - 2]) * (.5f / 1.414f); size_t p = size_t(j) * W + i; float l = .3f * R[p] + .6f * Gg[p] + .1f * B[p], a = gr * (.16f + 1.9f * std::sqrt(l) * (1 - .72f * l)) * g; R[p] = c01(R[p] + a); Gg[p] = c01(Gg[p] + a); B[p] = c01(B[p] + a * 1.12f); } } }
    float full = bits == 10 ? 876.f : 219.f, cf = bits == 10 ? 896.f : 224.f, y0 = bits == 10 ? 64.f : 16.f, c0 = bits == 10 ? 512.f : 128.f, top = bits == 10 ? 940.f : 235.f; Rng d(77ull ^ (uint64_t(fr) << 24)); uint64_t bag = 0; int left = 0; auto tri = [&] { if (!left) { bag = d.next(); left = 4; } float a = float(bag & 255) - float((bag >> 8) & 255); bag >>= 16; left--; return a * (1.f / 256.f); };
    for (size_t i = 0; i < N; i++) { float Y = .2126f * R[i] + .7152f * Gg[i] + .0722f * B[i]; U[i] = (B[i] - Y) / 1.8556f; V[i] = (R[i] - Y) / 1.5748f; float q = std::min(top, std::max(y0, Y * full + y0 + tri() + .5f)); if (bits == 10) o10[i] = uint16_t(q); else o8[i] = uint8_t(q); }
    for (int j = 0; j < H / 2; j++) for (int i = 0; i < W / 2; i++) { size_t p = size_t(2 * j) * W + 2 * i, e = i ? 1 : 0; auto av = [&](const std::vector<float>& X) { return (X[p - e] + 2 * X[p] + X[p + 1] + X[p + W - e] + 2 * X[p + W] + X[p + W + 1]) * .125f; }; float a = av(U) * cf + c0 + tri() * .5f + .5f, b = av(V) * cf + c0 + tri() * .5f + .5f; size_t k = N + size_t(j) * (W / 2) + i, m = k + N / 4; if (bits == 10) { o10[k] = uint16_t(a); o10[m] = uint16_t(b); } else { o8[k] = uint8_t(a); o8[m] = uint8_t(b); } }
    if (bits == 10 ? std::fwrite(o10.data(), 2, o10.size(), stdout) != o10.size() : std::fwrite(o8.data(), 1, o8.size(), stdout) != o8.size()) return 3;
  } return 0; }
