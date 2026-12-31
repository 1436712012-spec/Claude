// film.cpp — renders part of one cut into a 10-bit intermediate without grain, titles or subtitles.
// film <cuts.txt> <cut index> <first frame> <frames> <W> <out.mkv>     (frames counted inside the cut)
// film <cuts.txt> at <cut> <seconds> <W> <out.ppm>
// film <cuts.txt> look <W> <dir> <seconds between looks> <part> <parts> [,cut,cut,]
// film <cuts.txt> bench <W>                                            (three frames of every cut, seconds per frame)
// W: 1920 is the wide film (1920x804); 1080x1920 is the tall one
// cuts.txt: index shot startFrame frames cue=seconds ...   (t0: where the shot is entered, rate: how fast its own clock runs, dur: how long it believes it is)
#include "scene.h"
#include <chrono>
#include <sstream>
using namespace film;
struct Cut { int i, start, n; std::string shot; std::map<std::string, double> cue; };
static std::vector<Cut> load(const char* p) { std::vector<Cut> C; std::ifstream f(p); std::string l; while (std::getline(f, l)) { if (l.empty() || l[0] == '#') continue; std::istringstream s(l); Cut c; s >> c.i >> c.shot >> c.start >> c.n; std::string k; while (s >> k) { auto e = k.find('='); c.cue[k.substr(0, e)] = atof(k.c_str() + e + 1); } C.push_back(c); } return C; }
static void size(const char* s, int& W, int& H) { W = atoi(s); const char* x = std::strchr(s, 'x'); H = x ? atoi(x + 1) : int(W / 2.387f + .5f) & ~3; }
static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
static void frame(const Cut& c, int k, int W, int H, std::vector<float>& o) { Ctx C; C.t = k / 24.0; C.dur = c.n / 24.0; C.frame = c.start + k; C.cue = c.cue; if (c.cue.count("rate")) C.t *= C.rate = c.cue.at("rate"); if (c.cue.count("t0")) C.t += c.cue.at("t0"); if (c.cue.count("dur")) C.dur = c.cue.at("dur"); auto it = shots().find(c.shot); if (it == shots().end()) { std::fprintf(stderr, "no shot %s\n", c.shot.c_str()); std::exit(2); } Frame F(W, H); Look K; it->second(F, K, C); K.grain = 0; develop(F, K, C.frame, o); }
int main(int argc, char** v) { auto C = load(v[1]); if (std::string(v[2]) == "bench") { int W, H; size(v[3], W, H); double tot = 0; std::vector<float> o; for (auto& c : C) { if (argc > 4 && atoi(v[4]) != c.i % atoi(v[5])) continue; frame(c, 0, 96, 40, o); double a = 0; for (int j = 0; j < 3; j++) { double t0 = now(); frame(c, int(c.n * (.15 + .35 * j)), W, H, o); a += now() - t0; } a /= 3; tot += a * c.n; std::printf("%2d %-10s %4d frames %6.2f s/frame %7.0f s\n", c.i, c.shot.c_str(), c.n, a, a * c.n); std::fflush(stdout); } std::printf("total %.0f s\n", tot); return 0; }
  if (std::string(v[2]) == "at") { int W, H; size(v[5], W, H); std::vector<float> o; for (auto& c : C) if (c.i == atoi(v[3])) { double t0 = now(); frame(c, int(atof(v[4]) * 24), W, H, o); writePPM(v[6], o, W, H); std::printf("%s %.1f s\n", v[6], now() - t0); } return 0; }
  if (std::string(v[2]) == "look") { int W, H; size(v[3], W, H); int part = atoi(v[6]), parts = atoi(v[7]), k = 0; double step = atof(v[5]); std::vector<float> o; for (auto& c : C) { if (argc > 8 && std::string(v[8]).find("," + std::to_string(c.i) + ",") == std::string::npos) continue; int m = std::max(2, int(c.n / 24.0 / step + .5)); for (int j = 0; j < m; j++, k++) { if (k % parts != part) continue; int q = int((j + .5) / m * c.n); frame(c, q, W, H, o); char b[256]; std::snprintf(b, sizeof b, "%s/%03d_%s_%05.1f.ppm", v[4], k, c.shot.c_str(), q / 24.0); writePPM(b, o, W, H); } } return 0; }
  int idx = atoi(v[2]), f0 = atoi(v[3]), n = atoi(v[4]), W, H; size(v[5], W, H); std::string out = v[6], tmp = out + ".part.mkv"; const Cut* c = nullptr; for (auto& q : C) if (q.i == idx) c = &q; if (!c) return 1;
  char cmd[1024]; std::snprintf(cmd, sizeof cmd, "ffmpeg -v error -y -f rawvideo -pix_fmt rgb48le -s %dx%d -r 24 -i - -vf scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int -c:v libx264 -preset veryfast -crf 6 -pix_fmt yuv444p10le -g 24 -threads 1 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv '%s'", W, H, tmp.c_str()); FILE* p = popen(cmd, "w"); if (!p) return 3; std::vector<float> o; std::vector<uint16_t> b(size_t(W) * H * 3); double t0 = now();
  for (int k = f0; k < std::min(f0 + n, c->n); k++) { frame(*c, k, W, H, o); for (size_t i = 0; i < b.size(); i++) b[i] = uint16_t(clamp01(o[i]) * 65535.f + .5f); if (std::fwrite(b.data(), 2, b.size(), p) != b.size()) return 4; }
  if (pclose(p) != 0) return 5; std::rename(tmp.c_str(), out.c_str()); std::printf("%s %.2f s/frame\n", out.c_str(), (now() - t0) / n); return 0; }
