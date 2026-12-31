// s_origin.h — the play button the viewer has just pressed -> a point -> a galaxy -> an eye.
// One set of particles does it all: every star ends its life as one fleck of colour in the iris.
#pragma once
#include "globe.h"
#include "iris.h"
#include "scene.h"
namespace film {
struct Origin {
  struct P { V3 icon, gal, col, irisCol; float ir, ith, size, delay, om, bright; V3 burst; uint8_t kind; };
  std::vector<P> p; static constexpr float SPIN = .13f;
  Origin(int N = 800000) { Rng r(20221218); const Img& T = asset("iris.fimg"); p.resize(N);
    for (int i = 0; i < N; i++) { P& q = p[i]; float u = r.f();
      // play icon: ring + triangle
      if (i % 5 < 2) { float a = r.f() * TAU; q.icon = V3(std::cos(a), std::sin(a), 0) * (.50f + .0042f * r.n()); } else { float a = r.f(), b = r.f(); if (a + b > 1) { a = 1 - a; b = 1 - b; } V3 A(-.135f, .215f, 0), B(-.135f, -.215f, 0), C(.245f, 0, 0); q.icon = A + (B - A) * a + (C - A) * b; if (r.f() < .45f) { float s = r.f() * 3; V3 E[4] = {A, B, C, A}; int k = int(s); q.icon = mix(E[k], E[k + 1], s - k); } q.icon += V3(r.n(), r.n(), 0) * .0028f; }
      // spiral galaxy: exponential disc, two grand-design arms with spurs, bulge, star-forming knots
      float R, th, z; V3 c; float br = 1, sz = 0; q.kind = 0;
      if (u < .13f) { V3 s = r.sphere(); float rr = .17f * std::pow(r.f(), .75f) * (1 + .5f * std::fabs(r.n()) * .5f); q.gal = V3(s.x * rr * 1.25f, s.y * rr, s.z * rr * .62f); R = std::hypot(q.gal.x, q.gal.y); c = blackbody(r.f(3300, 5200)); br = .55f; }
      else { do R = -.34f * std::log(1 - r.f() * .985f); while (R > 1.55f || R < .03f); int arm = int(r.f() * 2); bool inArm = r.f() < .78f; float pitch = 3.15f; float base = arm * PI + pitch * std::log(R / .10f + .25f); float w = inArm ? (.13f + .10f * R) * (r.f() < .30f ? 2.4f : .62f) : 9; float off = r.n() * w; if (inArm && r.f() < .23f) off += .55f * (.5f + r.f()) ; th = inArm ? base + off : r.f() * TAU; th += .22f * (fbm(V3(R * 7, th, 3), 3) - .5f); z = r.n() * (.012f + .012f * R); q.gal = V3(R * std::cos(th), R * std::sin(th), z);
        bool young = inArm && std::fabs(off) < w * .8f; c = young ? blackbody(r.f(7500, 14000)) : blackbody(r.f(3600, 6500)); br = young ? .9f : .45f; float cl = fbm(V3(q.gal.x * 9, q.gal.y * 9, 7), 4); br *= .16f + 3.4f * std::pow(sstep(.38f, .72f, cl), 1.7f); float lane = inArm ? sstep(-.10f, .06f, off + .20f) : 1.f; br *= mix(.12f, 1.f, lane); // dust lane on the inner edge
        if (young && r.f() < .05f) { c = V3(1.6f, .42f, .62f); br *= 2.4f; q.kind = 1; } if (r.f() < .0025f) { br *= 14; q.kind = 2; } }
      q.col = c * br; q.size = q.kind == 2 ? 1.25f : 1.f; q.bright = std::pow(r.f(), 3.f) * 2.2f + .35f;
      q.om = .55f / (.18f + std::hypot(q.gal.x, q.gal.y));
      // iris destination
      float v = r.f(); q.ir = v; q.ith = ((std::atan2(q.gal.y, q.gal.x) + q.om * SPIN * 9.f) / TAU) + r.n() * .012f; float o[4]; T.samp(fract(q.ith) * T.w, clampf(v, .002f, .998f) * T.h, o, true); q.irisCol = V3(o[0], o[1], o[2]);
      q.delay = r.f(); V3 s = r.sphere(); q.burst = s * (std::pow(r.f(), .5f)); }
  }
};
// cues: bang, eye (morph begins), dive (push into the pupil), end
SHOT(origin) { const bool V = tall(F); static Origin O(V ? 1500000 : 800000); const double t = C.t; const float tb = C.c("bang", 2.3), te = C.c("eye", 8.0), td = C.c("dive", 13.0), tz = C.c("end", 17.0); float hh = F.h * .5f; Splatter S(F.w, F.h);
  float ap = sstep(.25f, 1.3f, t), col = easeIn(linstep(tb - .85f, tb, t), 3.2f), born = t > tb ? 1.f : 0.f; float grow = born ? 1 - std::exp(-(t - tb) * 1.05f) : 0; grow = born ? mix(grow, 1.f, sstep(3.f, 5.5f, t - tb)) : 0;
  float m0 = te, md = 3.2f; float tilt = mix(1.12f, 0.f, smoother(tb + 1.5f, te + 1.6f, t)); float yaw = mix(-.45f, 0.f, smoother(tb + 1.f, te + 1.6f, t)); float dist = mix(2.55f, 2.2f, sstep(tb, te, t)); Cam cam = makeCam(F, 2.2f); cam.look(V3(0, 0, dist), V3()); float GS = V ? .84f : 1.32f; const float ik = V ? .88f : 1.f, dens = V ? .22f : 1.f, lean = V ? 1.02f * (1 - smoother(tb + 1.8f, te + 1.4f, t)) : 0.f; /* upright: the galaxy leans along the long diagonal of the frame */
  float shade = sstep(te + 2.3f, te + 4.2f, t); IrisP I; I.R = V ? 1.0f : 1.16f; float squeeze = sstep(te + 3.6f, te + 5.0f, t); I.pupil = .47f - .15f * easeOut(squeeze, 2.4f) + .012f * std::sin(t * 2.2f) * std::exp(-std::max(0., t - te - 5.) * .35f); I.window = .8f * sstep(te + 2.6f, te + 4.4f, t); I.key = norm(V3(-.62f, .55f, .56f)); I.keyI = 2.1f;
  float dv = t > td ? float(t - td) / (tz - td) : 0; I.R *= std::exp(2.25f * smoother(0.f, 1.f, dv) + .035f * float(std::max(0., t - te - 2.3)));
  if (shade > 0) { renderIris(F, I, F.w > 1300 ? 2 : 2); F.scale(shade); }
  if (shade < 1) { float px2 = hh * hh; for (size_t i = 0; i < O.p.size(); i++) { const Origin::P& q = O.p[i]; V3 P, c; float r0 = V ? 1.25f : .9f;
      if (!born) { float a = col * (2.6f + 7.f * std::max(0.f, .5f - std::hypot(q.icon.x, q.icon.y))); V3 ic = rotz(q.icon, a) * ((1 - col) * ik); float br = ap * (.75f + .25f * std::sin(t * 9 + q.delay * 40)); float dly = linstep(q.delay * .7f, q.delay * .7f + .35f, ap); P = ic + q.burst * (.55f * (1 - easeOut(dly, 4))); c = mix(V3(.85f, .93f, 1.f), q.col * .8f, .35f) * (br * dly * (1 + 5 * col)); float sx = F.w * .5f + P.x * hh, sy = hh - P.y * hh; S.dot(sx, sy, r0, c * (px2 * 1.65e-6f * (V ? .42f : 1.f))); continue; }
      float an = q.om * Origin::SPIN * float(t - tb); float gz = grow * grow; float wind = (1 - grow) * 2.4f * q.om; V3 g = rotz(q.gal, an - wind) * (GS * grow) + q.burst * (.9f * grow * (1 - grow) * (1.3f - grow)); V3 gw = rotx(rotz(g, yaw), -tilt); if (lean != 0) gw = rotz(gw, lean); float sx, sy, k; if (cam.project(gw, sx, sy, k) < 0) continue; V3 gc = q.col * q.bright * (1.f + 7.f * std::exp(-(t - tb) * 2.6f)); float fg = 1;
      float mt = smoother(m0 + q.delay * 1.2f, m0 + q.delay * 1.2f + md - 1.0f, t); if (mt > 0) { float r = (I.pupil + q.ir * (1 - I.pupil)) * I.R, th = q.ith * TAU; float gx = (sx - F.w * .5f) / hh, gy = (hh - sy) / hh, gr = std::hypot(gx, gy), ga = std::atan2(gy, gx); float d = th - ga; d -= TAU * std::round(d / TAU); float rr = mix(gr, r, mt), aa = ga + d * mt; sx = F.w * .5f + rr * std::cos(aa) * hh; sy = hh - rr * std::sin(aa) * hh; float li = .55f + .75f * std::max(0.f, -(std::cos(th) * I.key.x + std::sin(th) * I.key.y)); gc = mix(gc, q.irisCol * (li * 9.f * (.35f + r)), mt); }
      S.dot(sx, sy, r0 * q.size, gc * (px2 * 1.45e-6f * fg * dens * (1 - shade))); if ((i & 31) == 0 && mt < 1) S.glow(sx, sy, (.018f + .05f * q.delay) * hh, q.col * (px2 * 1.05e-5f * dens * (1 - mt) * (1 - shade) * grow)); }
    if (born) { float fl = std::exp(-(t - tb) * 3.4f); S.glow(F.w * .5f, hh, hh * (.05f + .5f * grow), V3(1.f, .92f, .82f) * (px2 * .9f * fl)); S.glow(F.w * .5f, hh, hh * .02f, V3(1.f, .95f, .9f) * (px2 * .16f * fl)); stars(S, cam, .35f * (hh / 430) * sstep(tb, tb + 2, t) * (1 - sstep(te, te + 1.4f, t))); }
    else if (col > 0) S.glow(F.w * .5f, hh, hh * .012f, V3(.9f, .95f, 1.f) * (px2 * .02f * std::pow(col, 6.f))); }
  if (born) { float fl = std::exp(-(t - tb) * 2.6f); if (fl > .01f) for (int y = 0; y < F.h; y++) for (int x = 0; x < F.w; x++) { float X = (x - F.w * .5f) / hh, Y = (y - hh) / hh; if (V) std::swap(X, Y); float a = std::exp(-std::fabs(X) * 1.1f) * (std::exp(-Y * Y / (2 * .0022f * .0022f)) * 3.f + std::exp(-Y * Y / (2 * .014f * .014f)) * .35f); if (a > 1e-4f) F.add(x, y, V3(.50f, .72f, 1.f) * (a * fl)); } }
  S.resolve(F); K.exposure = mix(1.15f, .80f, shade); K.streak = 0; K.vignette = mix(.2f, .42f, shade); K.fade = (1 - sstep(tz - .55f, tz - .05f, t)); K.grain = .026f; }
} // namespace film
