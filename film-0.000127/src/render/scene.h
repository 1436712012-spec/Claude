// scene.h — what every shot receives. A shot is a pure function (shot time) -> (linear frame, film look).
#pragma once
#include "film.h"
namespace film {
struct Ctx { double t = 0, dur = 1, rate = 1; int frame = 0; /* rate: seconds of the shot per second of film; whatever smears a moving thing over the shutter has to use it */ std::map<std::string, double> cue; // cue points in shot time (seconds), exported from the narration timeline
  double c(const std::string& k, double def) const { auto it = cue.find(k); return it == cue.end() ? def : it->second; } };
using ShotFn = std::function<void(Frame&, Look&, const Ctx&)>;
inline std::map<std::string, ShotFn>& shots() { static std::map<std::string, ShotFn> S; return S; }
struct Reg { Reg(const char* n, ShotFn f) { shots()[n] = f; } };
#define SHOT(name) static void name##_(Frame& F, Look& K, const Ctx& C); static Reg name##_r(#name, name##_); static void name##_(Frame& F, Look& K, const Ctx& C)
// the upright film (1080x1920) tells the same story by the same clock, in its own framing: half its width is .5625 half-heights
inline bool tall(const Frame& F) { return F.h > F.w; }
inline Cam makeCam(const Frame& F, float f = 1.6f) { Cam c; c.w = F.w; c.h = F.h; c.f = f; return c; }
} // namespace film
