// The timeline: which scenes are alive at time t, how the camera moves, how one becomes the next.
#pragma once
#include "scene_web.h"

struct Film {
  WebScene web; float aspect = 9.f / 16; bool webOK = false;

  EvalFn at(float t, Look& L) {
    if (!webOK) { web.load_(); webOK = true; }
    // --- 1-2: cube and gravity
    const float c = 0.0039f;
    static T3 pos{{-1.f, {c, c, 0.62f}}, {0, {c, c, 0.80f}}, {2.2f, {c, c, 1.32f}}, {4.2f, {0.9f, 0.55f, 2.9f}}, {7.0f, {2.35f, 1.75f, 3.1f}}, {9.0f, {2.6f, 1.9f, 2.9f}},
                  {12.f, {2.2f, 1.2f, 1.9f}}, {15.f, {1.15f, 0.55f, 1.15f}}, {18.f, {0.50f, 0.22f, 0.75f}}, {20.f, {0.30f, 0.12f, 0.55f}}};
    static T3 tgt{{-1.f, {c, c, -1}}, {0, {c, c, -1}}, {2.2f, {c, c, -0.6f}}, {4.2f, {0, 0, 0}}, {7.f, {0, 0, 0}}, {20.f, {0, 0, 0}}};
    static TF roll{{0, 0.f}, {2.2f, 0.12f}, {7.f, 0.0f}, {20.f, -0.25f}};
    static TF tau{{0, -1.f}, {8.6f, -1.f}, {9.4f, 0.0f}, {12.f, 8.f}, {15.f, 17.f}, {18.f, 25.f}, {20.f, 27.f}};
    View v = lookAt(pos.at(t), tgt.at(t), roll.at(t));
    float tt = t < 8.6f ? -1.f : tau.at(t);
    web.begin(t, tt, ss(9.6f, 13.f, t), v);
    L = Look(); L.focal = 1.5f; L.exposure = 1.0f; L.aperture = 9; L.focus = std::max(0.35f, len(pos.at(t) - tgt.at(t)) * lerp(0.35f, 1.f, ss(1.5f, 5.f, t)));
    L.bloom = 0.14f; L.halation = 0.03f;
    return [this](int i, Grain& g) { web.eval(i, g); };
  }
};
