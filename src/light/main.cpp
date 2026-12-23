// 用法：light still <宽> <质量> <全局帧号,…> <输出.ppm 前缀>      审片
//       light seg <宽> <高> <质量> <目录> [分段长=20] [起 止]     成片：逐段写 ffmpeg，已完成的段落跳过
#include "shots.h"
#include <sys/stat.h>
#include <unistd.h>
#include <chrono>
#include "list.h"
static void frame(R &r, int n, uint8_t *o) { for (int i = NSHOT - 1; i >= 0; i--) if (n >= SHOTS[i].start) { r.clear(); r.f = n - SHOTS[i].start; r.g = n; r.salt = 1; SHOTS[i].fn(r, r.f); r.develop(o); return; } }
static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
int main(int c, char **v) {
  if (c < 6) return 1; std::string root = getenv("LIGHT") ? getenv("LIGHT") : "out/light"; PIX.load((root + "/pix.bin").c_str()); loadGlyphs((root + "/glyph.bin").c_str()); buildTank(); buildEdges(); std::string m = v[1];
  if (m == "still") { int W = atoi(v[2]), Hh = (W * 804 / 1920) & ~1; R r(W, Hh, atof(v[3])); std::vector<uint8_t> o(size_t(W) * Hh * 3); for (char *s = strtok(v[4], ","); s; s = strtok(0, ",")) { double t = now(); int n = atoi(s); frame(r, n, o.data()); char p[512]; snprintf(p, 512, "%s%05d.ppm", v[5], n); FILE *f = fopen(p, "wb"); fprintf(f, "P6\n%d %d\n255\n", W, Hh); fwrite(o.data(), 1, o.size(), f); fclose(f); printf("%d:%.1fs ", n, now() - t); fflush(stdout); } puts(""); return 0; }
  int W = atoi(v[2]), Hh = atoi(v[3]), C = c > 6 ? atoi(v[6]) : 20, A = c > 7 ? atoi(v[7]) : 0, B = c > 8 ? atoi(v[8]) : TOTAL; std::string dir = std::string(v[5]) + "/seg"; mkdir(v[5], 0755); mkdir(dir.c_str(), 0755); R r(W, Hh, atof(v[4])); std::vector<uint8_t> o(size_t(W) * Hh * 3); double t0 = now(); int made = 0;
  for (int a = A; a < B; a += C) { char p[600], t[600], cmd[2000]; snprintf(p, 600, "%s/%05d.mkv", dir.c_str(), a); snprintf(t, 600, "%s/%05d.%d.tmp", dir.c_str(), a, getpid()); char lk[620]; snprintf(lk, 620, "%s/%05d.lock", dir.c_str(), a); if (!access(p, F_OK)) continue; FILE *l = fopen(lk, "wx"); if (!l) continue; fclose(l);
    snprintf(cmd, 2000, "ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s %dx%d -r 24 -i - -vf scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv444p -c:v libx264 -preset veryfast -threads 2 -crf 8 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -f matroska '%s'", W, Hh, t); FILE *f = popen(cmd, "w"); if (!f) return 2; int e = std::min(a + C, B); double q = now(); bool ok = true; for (int n = a; n < e; n++) { frame(r, n, o.data()); ok &= fwrite(o.data(), 1, o.size(), f) == o.size(); made++; } ok &= pclose(f) == 0; if (ok) rename(t, p); remove(lk); printf("%s %05d %.2fs/帧  已渲 %d  用时 %.0fs\n", ok ? "完成" : "失败", a, (now() - q) / (e - a), made, now() - t0); fflush(stdout); if (!ok) return 3; }
  return 0;
}
