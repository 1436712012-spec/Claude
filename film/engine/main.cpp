// tongchen: renders the film from one timeline function. Same grains, first frame to last.
#include "film.h"
#include <string>

static void writePPM(const char* f, const uint16_t* p, int W, int H) {
  FILE* o = fopen(f, "wb"); fprintf(o, "P6\n%d %d\n255\n", W, H);
  std::vector<uint8_t> b((size_t)W * H * 3); for (size_t i = 0; i < b.size(); i++) b[i] = (uint8_t)std::min(255, (p[i] + 128) / 257);
  fwrite(b.data(), 1, b.size(), o); fclose(o);
}

int main(int argc, char** argv) {
  struct Shot { double t, lit; float zoom, cx, cy; }; std::vector<Shot> shots; std::string trace, traceOut; int first = 0;
  int W = 1080, H = 1920; double fps = 30; float zoom = 1; std::string still, prefix = "still", raw, census; double a = 0, b = 0; int solo = -1, draft = 1; std::string dump;
  for (int i = 1; i < argc; i++) {
    std::string s = argv[i]; auto nx = [&] { return std::string(argv[++i]); };
    if (s == "--size") sscanf(nx().c_str(), "%dx%d", &W, &H);
    else if (s == "--fps") fps = std::stod(nx());
    else if (s == "--still") still = nx();
    else if (s == "--prefix") prefix = nx();
    else if (s == "--frames") sscanf(nx().c_str(), "%lf:%lf", &a, &b);
    else if (s == "--raw") raw = nx();
    else if (s == "--draft") draft = std::stoi(nx());
    else if (s == "--solo") solo = std::stoi(nx());
    else if (s == "--path") {                        // print the flight plan: t, position, right, up, forward
      float u, v, st; sscanf(nx().c_str(), "%f:%f:%f", &u, &v, &st); Film q; for (float t = u; t < v + 1e-4f; t += st) { View c = q.landCam(t); printf("%.3f %f %f %f %f %f %f %f %f %f %f %f %f\n", t, c.p.x, c.p.y, c.p.z, c.r.x, c.r.y, c.r.z, c.u.x, c.u.y, c.u.z, c.f.x, c.f.y, c.f.z); }
      return 0;
    }
    else if (s == "--shots") { FILE* q = fopen(nx().c_str(), "r"); Shot h; while (fscanf(q, "%lf %lf %f %f %f", &h.t, &h.lit, &h.zoom, &h.cx, &h.cy) == 5) shots.push_back(h); fclose(q); }   // one line per frame: film time, grains alight, zoom, centre
    else if (s == "--first") first = std::stoi(nx());
    else if (s == "--trace") { trace = nx(); traceOut = nx(); }
    else if (s == "--zoom") zoom = std::stof(nx());
    else if (s == "--census") census = nx();       // with --still: for every grain, where it is on screen, what colour the picture has there, and whether it can be seen
    else if (s == "--dump") dump = nx();           // write view-space positions of scene --solo at time --still
  }
  Film film; film.aspect = (float)W / H; film.solo = solo;
  if (!dump.empty()) {
    Look L; EvalFn f = film.at(std::stof(still), L); std::vector<float> p((size_t)N * 3);
#pragma omp parallel for schedule(dynamic)
    for (int c = 0; c < N; c += CHUNK) for (int i = c; i < c + CHUNK; i += 16) { Grain g; f(i, g); store(&p[i], g.p.x); store(&p[N + (size_t)i], g.p.y); store(&p[2 * (size_t)N + i], g.p.z); }
    FILE* o = fopen(dump.c_str(), "wb"); fwrite(p.data(), 4, p.size(), o); fclose(o); return 0;
  }
  Renderer R(W, H); R.skip = draft; R.window(zoom, 0, 0); R.first = first;
  std::vector<uint16_t> out((size_t)W * H * 3 + 64);
  auto one = [&](double t, bool first) {
    Look L;
    if (first) { EvalFn f = film.at((float)(t - 1 / fps), L); R.prime(f, L); }
    EvalFn f = film.at((float)t, L); R.render(f, L); R.develop(L, out.data());
  };
  if (!still.empty()) {
    size_t p = 0;
    while (p < still.size()) {
      size_t q = still.find(',', p); if (q == std::string::npos) q = still.size();
      double t = std::stod(still.substr(p, q - p)); p = q + 1;
      for (double& x : R.tm) x = 0;
      double t0 = omp_get_wtime(); one(t, true);
      char f[512]; snprintf(f, 512, "%s_%06.2f.ppm", prefix.c_str(), t); writePPM(f, out.data(), W, H);
      if (!census.empty()) {                           // x, y (float32, in short sides from the centre), depth (float32), rgb (uint8, planar), seen (uint8)
        Look L; film.at((float)t, L); const float k = 1.f / (std::min(W, H) * zoom); std::vector<float> xy((size_t)N * 3); std::vector<uint8_t> c((size_t)N * 4);
#pragma omp parallel for schedule(static)
        for (int i = 0; i < N; i++) {
          float x = R.PX[i], y = R.PY[i], z = R.Z[i]; bool in = x >= 0 && y >= 0 && x < W && y < H; xy[i] = (x - W * 0.5f) * k; xy[(size_t)N + i] = (H * 0.5f - y) * k; xy[2 * (size_t)N + i] = z;
          size_t q = in ? (size_t)(int)y * W + (int)x : 0; bool seen = in && std::max({R.R[i], R.G[i], R.B[i]}) > 0 && (L.occ <= 0 || (z - R.depth[q]) / z < L.occBias + L.occSoft * 0.5f);
          for (int j = 0; j < 3; j++) c[(size_t)j * N + i] = in ? out[q * 3 + j] >> 8 : 0;
          c[3 * (size_t)N + i] = seen;
        }
        snprintf(f, 512, "%s_%06.2f.census", census.c_str(), t); FILE* o = fopen(f, "wb"); fwrite(xy.data(), 4, xy.size(), o); fwrite(c.data(), 1, c.size(), o); fclose(o);
      }
      fprintf(stderr, "t=%.2f  %.2fs  eval %.2f vol %.2f depth %.2f splat %.2f film %.2f\n", t, omp_get_wtime() - t0, R.tm[0], R.tm[1], R.tm[2], R.tm[3], R.tm[4]);
    }
    return 0;
  }
  if (!trace.empty()) {                               // --trace ids.i32 out.f32 with --shots: where the chosen grains are, frame by frame, in full-frame units
    std::vector<int32_t> ids; { FILE* q = fopen(trace.c_str(), "rb"); int32_t v; while (fread(&v, 4, 1, q) == 1) ids.push_back(v); fclose(q); }
    FILE* o = fopen(traceOut.c_str(), "wb"); std::vector<float> row(ids.size() * 4);
    for (auto& s : shots) { Look L; EvalFn f = film.at((float)s.t, L); float k = L.focal * std::min(W, H);
#pragma omp parallel for schedule(static, 64)
      for (size_t j = 0; j < ids.size(); j++) { Grain g; int b = ids[j] & ~15, l = ids[j] & 15; f(b, g); alignas(64) float x[16], y[16], z[16], c[16]; store(x, g.p.x); store(y, g.p.y); store(z, g.p.z); store(c, g.c.x * F(0.3f) + g.c.y * F(0.6f) + g.c.z * F(0.1f)); float iz = k / std::max(z[l], 1e-3f); row[4 * j] = x[l] * iz / W; row[4 * j + 1] = y[l] * iz / H; row[4 * j + 2] = z[l]; row[4 * j + 3] = c[l] * iz * iz; }
      fwrite(row.data(), 4, row.size(), o); }
    fclose(o); return 0;
  }
  FILE* o = raw.empty() || raw == "-" ? stdout : fopen(raw.c_str(), "wb");
  double t0 = omp_get_wtime(); int n0 = (int)a, n1 = (int)b;
  if (!shots.empty() && n1 == 0) n1 = (int)shots.size();
  for (int n = n0; n < n1; n++) {
    if (shots.empty()) one(n / fps, n == n0);
    else { const Shot& h = shots[n]; R.window(h.zoom, h.cx, h.cy); R.lit = h.lit; Look L; EvalFn f = film.at((float)h.t, L); if (n == n0) R.prime(f, L); R.render(f, L); R.develop(L, out.data()); }
    if (fwrite(out.data(), 6, (size_t)W * H, o) != (size_t)W * H) { perror("write"); return 1; }
    if ((n - n0) % 10 == 9 || n == n1 - 1) { fprintf(stderr, "frame %d/%d  %.2fs/frame\n", n + 1, n1, (omp_get_wtime() - t0) / (n - n0 + 1)); fflush(stderr); }
  }
  if (o != stdout) fclose(o);
}
