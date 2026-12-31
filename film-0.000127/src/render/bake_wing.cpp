// bakes Papilio nireus wing attributes (outline distance, band mask, vein distance) into textures
#include "butterfly.h"
using namespace film;
int main() { Butterfly B(0.02f); const int N = 1400; const float X0 = -.03f, X1 = 1.05f; 
  static const float VF[9] = {.98f, .80f, .64f, .47f, .29f, .09f, -.14f, -.36f, -.62f}, VH[8] = {.52f, .12f, -.28f, -.62f, -.93f, -1.24f, -1.58f, -1.95f};
  auto bandF = Butterfly::spline({{.875f, .60f, 0}, {.76f, .475f, 0}, {.64f, .335f, 0}, {.535f, .19f, 0}, {.455f, .06f, 0}, {.42f, -.04f, 0}}, 16, false);
  auto bandH = Butterfly::spline({{.475f, .07f, 0}, {.43f, -.05f, 0}, {.365f, -.19f, 0}, {.28f, -.33f, 0}, {.175f, -.45f, 0}, {.09f, -.52f, 0}}, 16, false);
  for (int w = 0; w < 2; w++) { float Y0 = w == 0 ? -.06f : -.82f, Y1 = w == 0 ? .76f : .10f; int W = N, H = int(N * (Y1 - Y0) / (X1 - X0)); std::vector<float> d(size_t(W) * H * 4); const auto& O = B.outl[w];
    #pragma omp parallel for schedule(dynamic,8)
    for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) { float x = mix(X0, X1, (i + .5f) / W), y = mix(Y0, Y1, (j + .5f) / H); float e = Butterfly::dist(O, x, y); if (!Butterfly::inside(O, x, y)) e = -e;
        float vx = x - (w == 0 ? .30f : .22f), vy = y - (w == 0 ? .17f : -.06f), rad = std::hypot(vx, vy), an = std::atan2(vy, vx); float vv = 1; int nv = w == 0 ? 9 : 8; const float* VV = w == 0 ? VF : VH;
        for (int k = 0; k < nv; k++) { float q = std::fabs(an - VV[k] - .03f * std::sin(rad * 9 + k)) * rad; vv = std::min(vv, q); } if (rad < .02f) vv = .02f;
        // discal cell: two curved veins from the base to the fan origin
        { float t = clamp01((x - .02f) / (w == 0 ? .28f : .20f)); float c1 = w == 0 ? mix(.06f, .245f, t) : mix(.02f, .0f, t), c2 = w == 0 ? mix(.03f, .10f, t) : mix(-.0f, -.14f, t); if (x < (w == 0 ? .30f : .22f) && x > .01f) vv = std::min(vv, std::min(std::fabs(y - c1), std::fabs(y - c2)) * .92f); }
        float al, dd = Butterfly::dist(w == 0 ? bandF : bandH, x, y, &al, false); float wd = w == 0 ? mix(.016f, .066f, sstep(0.f, .95f, al)) : mix(.074f, .060f, al) * (1 - .45f * sstep(.8f, 1.f, al));
        if (w == 0) { float cell = std::fabs(std::fmod(al * 7.4f, 1.f) - .5f) * 2; wd *= mix(.72f + .45f * (1 - cell), 1.f, sstep(.55f, .95f, al)); }
        wd += (vnoise(x * 60, y * 60, 3.f + w) - .5f) * .009f; float bd = 1 - sstep(wd * .70f, wd * 1.12f, dd); float vg = sstep(w == 0 ? .0030f : .0020f, w == 0 ? .0085f : .0060f, vv); bd *= mix(vg, 1.f, w == 0 ? sstep(.86f, 1.f, al) * .4f : .25f);
        if (e > .030f && e < .078f && rad > .28f) { float q = 1; for (int k = 0; k + 1 < nv; k++) { float m = .5f * (VV[k] + VV[k + 1]); float dx = std::fabs(an - m) * rad / (w ? .036f : .017f), dy = (e - (w ? .054f : .048f)) / (w ? .013f : .011f); if (w == 1 && k < 1) continue; q = std::min(q, dx * dx + dy * dy); } bd = std::max(bd, (1 - sstep(.45f, 1.f, q)) * (w ? .85f : .55f)); }
        float* o = &d[(size_t(j) * W + i) * 4]; o[0] = e; o[1] = clamp01(bd); o[2] = vv; o[3] = an; }
    char nme[256]; std::snprintf(nme, 256, "%s/wing%d.fimg", assetDir().c_str(), w); FILE* f = std::fopen(nme, "wb"); int32_t q[4] = {W, H, 4, 0}; std::fwrite("FIMG", 1, 4, f); std::fwrite(q, 4, 4, f); std::fwrite(d.data(), 4, d.size(), f); std::fclose(f); std::printf("%s %dx%d\n", nme, W, H); } }
