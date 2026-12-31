// s_iris.h — 00:15 Moscow time, 26 Sep 1983: the whole crisis happens on the surface of one eye.
#pragma once
#include "iris.h"
#include "scene.h"
namespace film {
// cues: word (ЗАПУСК lights), m0..m4 (five launches), no (he decides), dark, end
SHOT(petrov) { static const Img& Z = asset("zapusk.fimg"); double t = C.t; float tw = C.c("word", 1.0), tn = C.c("no", 13.0), td = C.c("dark", 14.5); float u = float(t / C.dur); IrisP I; const bool V = tall(F); I.R = V ? .93f + .15f * smoother(0.f, 1.f, u) : 1.02f + .30f * smoother(0.f, 1.f, u); I.cx = .02f; I.cy = -.04f; V3 sac = handheld(t * 1.0, .010f, 41); float sc = 0; for (int k = 0; k < 6; k++) { float ts = 1.7f + k * 2.37f; sc += .012f * ((k & 1) ? 1 : -1) * (sstep(ts, ts + .04f, t) - sstep(ts + 1.1f, ts + 1.15f, t)); } I.cx += sac.x + sc; I.cy += sac.y;
  float on = t < tw ? 0.f : 1.f; float bl = .82f + .18f * (std::sin(float(t - tw) * TAU * 1.15f) > -.2f ? 1.f : 0.f); float red = on * bl * (1 - sstep(td - .12f, td, t)); int nm = 0; for (int k = 0; k < 5; k++) if (t >= C.c("m" + std::to_string(k), 5.0 + k * .7)) nm++; float dil = smoother(tw, tw + 2.5f, t); I.pupil = mix(.54f, .40f, dil) + .010f * std::sin(t * 1.9) + .005f * std::sin(t * 7.3) + .05f * sstep(tn - .3f, tn + 1.2f, t);
  I.key = norm(V3(-.30f, .34f, .70f)); I.keyC = V3(1.f, .085f, .030f); I.keyI = .16f + 1.75f * red; I.fill = V3(.16f, .30f, .42f); I.fillI = .16f; I.sclera = .85f; I.scrPos = V3(-.02f, .30f, 0); I.scrW = V ? .50f : .80f; I.scrH = V ? .245f : .30f; I.screenI = 1;
  I.screen = [&](float x, float y) { V3 c; float g = .0f; float v = clampf(y, 0, 1), h = clampf(x, 0, 1); // status panel: word above, five lamps below
    if (v < .66f) { float a = Z.s1(h * Z.w, v / .66f * Z.h); c += V3(1.f, .10f, .035f) * (a * 5.2f * red); c += V3(1.f, .06f, .02f) * (.05f * red * (1 - sstep(.40f, .66f, v))); float sl = .86f + .14f * std::cos(v * 420.f); c = c * sl; }
    else { float q = (h - .14f) / .72f * 5; int k = int(std::floor(q)); float fx = q - k - .5f, fy = (v - .82f) / .16f; float r = std::hypot(fx * 2.1f, fy); if (k >= 0 && k < 5) { float lamp = 1 - sstep(.42f, .58f, r); float on2 = k < nm ? 1.f : 0.f; c += V3(1.f, .55f, .22f) * (lamp * on2 * 7.f * (red > 0 ? 1.f : 0.f)) + V3(.3f, .05f, .03f) * (lamp * (1 - on2) * .25f * red); } } (void)g; return c; };
  renderIris(F, I, 2);
  // eyelid: one slow blink before the decision
  float tb = C.c("blink", 9.6), b = 0; { float d = float(t - tb); if (d > 0 && d < .42f) b = std::sin(PI * std::pow(d / .42f, .8f)); } if (b > 0) for (int y = 0; y < F.h; y++) for (int x = 0; x < F.w; x++) { float X = (x - F.w * .5f) / (F.h * .5f), Y = (F.h * .5f - y) / (F.h * .5f); float up = mix(1.75f, -.55f, b) - .16f * X * X, lo = mix(-1.6f, -.62f, b) + .06f * X * X; float m = std::max(sstep(up - .10f, up + .02f, Y), sstep(lo + .10f, lo - .02f, Y)); if (m > 0) { float lash = .7f + .3f * std::sin(X * 70 + std::sin(X * 13) * 3); V3 sk = V3(.16f, .055f, .040f) * ((.06f + .8f * red) * (.5f + .5f * sstep(up + .5f, up, Y)) * lash) * .35f; F.set(x, y, F.get(x, y) * (1 - m) + sk * m); } }
  K.exposure = 1.18f; K.bloom = .10f; K.halation = .07f; K.vignette = .6f; K.saturation = 1.05f; K.fade = sstep(0.f, .8f, t) * (1 - sstep(td + .2f, td + 1.0f, t)); K.grain = .038f; }
} // namespace film
