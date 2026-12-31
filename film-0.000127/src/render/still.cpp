// still <shot> <W or WxH> <out.ppm> <t> [dur] [cue=value ...] : one developed frame, for look development
#include "scene.h"
#include <cstring>
using namespace film; int main(int c, char** v) { int W = atoi(v[2]); const char* x = std::strchr(v[2], 'x'); int H = x ? atoi(x + 1) : int(W / 2.387f + .5f) & ~1; Ctx C; C.t = atof(v[4]); C.dur = c > 5 ? atof(v[5]) : 10; C.frame = int(C.t * 24); for (int i = 6; i < c; i++) { std::string s = v[i]; auto e = s.find('='); C.cue[s.substr(0, e)] = atof(s.c_str() + e + 1); } auto it = shots().find(v[1]); if (it == shots().end()) { for (auto& s : shots()) std::printf("%s\n", s.first.c_str()); return 1; } Frame F(W, H); Look K; it->second(F, K, C); std::vector<float> o; develop(F, K, C.frame, o); writePPM(v[3], o, W, H); }
