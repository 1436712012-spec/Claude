// sky_tex.cpp - the Milky Way of the last shot as a flat map in galactic coordinates, for the page:  sky_tex <out.ppm> <W> <lat range in rad>
#include "scene.h"
#include <cstdio>
#include <cstdlib>
using namespace film;
int main(int c, char** v) {
  if (c < 4) return 1; int W = atoi(v[2]); float L = float(atof(v[3])); int H = int(W * 2 * L / TAU + .5f); std::vector<V3> A(size_t(W) * H);
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) { float l = ((i + .5f) / W - .5f) * TAU, b = L - (j + .5f) / H * 2 * L; V3 g(std::cos(b) * std::cos(l), std::cos(b) * std::sin(l), std::sin(b)); float n = fbm(g * 3.1f + V3(3, 1, 7), 5), m = fbm(g * 8.5f, 5), o = b - .10f * (fbm(g * 1.7f + V3(9), 3) - .5f); float q = std::exp(-o * o / (2 * .105f * .105f)) * (.15f + 1.9f * n * n) + .20f * std::exp(-o * o / (2 * .30f * .30f)); float du = std::exp(-std::pow((o - .02f) / .055f, 2.f)) * sstep(.44f, .62f, m); q *= 1 - .72f * du; A[size_t(j) * W + i] = mix(V3(.50f, .62f, 1.f), V3(1.f, .84f, .66f), clamp01(n * 1.3f - .1f)) * q; }
  float top = 0; for (auto& p : A) top = std::max(top, std::max(p.x, std::max(p.y, p.z))); std::printf("%d x %d  top %.4f\n", W, H, top);
  FILE* f = std::fopen(v[1], "wb"); std::fprintf(f, "P6\n%d %d\n255\n", W, H); for (auto& p : A) for (float q : {p.x, p.y, p.z}) std::fputc(int(255 * std::pow(clamp01(q / 1.8f), 1 / 2.2f) + .5f), f); std::fclose(f); }
