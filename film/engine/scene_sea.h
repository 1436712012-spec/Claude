// Scene 4: moonrise over the sea, and what leaps out of it.
#pragma once
#include "ocean.h"

struct SeaScene {
  enum { SEA, MOON, BODY, FINL, FINR, SPRAY, STAR, HAZE, HALO };
  Mapped<float> a; Mapped<uint8_t> n, c, k; Ocean oc; View view;
  float time = 0, tb = 34.0f;                         // tb: the moment the snout breaks the surface
  float *sp[3], *sv[3], *st;                          // spray launch point, velocity, time
  static constexpr float LW = 2.80f, G = 0.52f, MD = 34.f, MR = 8.4f, WZ = 4.75f;
  v3 moonC = {0, 0, MD}, moonDir; v3 ent = {0, 0, WZ}; float surge = 0, ringR = 0, ringA = 0; float moonX = 0, warm = 0, calm = 1, moonL = 0.80f;
  // Travelling water. Eight nested tiles, each twice as wide as the last, scroll with the camera; a grain keeps its place in the
  // world until its tile has moved past it, then reappears ahead where its tile's weight is zero. Tile weights add up to one everywhere.
  static constexpr int LV = 8; float flow = 0, share = 1, pw = 0.80f; int nsea = 0; float tv[LV][3];
  Mapped<float> hm; float relief = 0; static constexpr int HX = 512, HZ = 1280;      // coarse height map of the mountains, for their reflections
  INL F height(F x, F z) const {
    F u = clampf((x + F(8.f)) * F(32.f), 0.f, HX - 1.01f), v = clampf(z * F(32.f), 0.f, HZ - 1.01f), fu = ffloor(u), fv = ffloor(v); I k = toi(fv) * I(HX) + toi(fu); u = u - fu; v = v - fv;
    return mix(mix(gather(hm.p, k), gather(hm.p, k + I(1)), u), mix(gather(hm.p, k + I(HX)), gather(hm.p, k + I(HX + 1)), u), v);
  }
  // whale frames along the body
  static constexpr int LS = 64; alignas(64) float lut[12][LS + 16];
  struct Fin { v3 o, d, th, le; } fin[2];

  static float clamp1(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
  struct Pose { v3 com, axis, dorsal, side; float bend, flare; };
  static Pose pose(float u) {                         // u: seconds since tb
    Pose p; float x = u - 0.15f;
    float ap = 2.60f, y = 1.76f - 0.5f * G * (x - ap) * (x - ap);
    p.com = {-0.62f + 0.235f * x, y, WZ + 0.10f * x};
    float el = lerp(1.38f, 0.42f, ss(0.6f, 6.2f, u)), az = lerp(0.10f, -0.22f, ss(0.f, 5.f, u));
    p.axis = norm(v3{std::cos(el) * std::cos(az), std::sin(el), std::cos(el) * std::sin(az)});   // towards the snout
    float roll = lerp(0.30f, 0.78f, ss(0.2f, 3.0f, u)) + 0.9f * ss(2.9f, 6.0f, u);
    v3 s0 = norm(cross(p.axis, v3{0.f, 0.05f, 1.f})), d0 = cross(s0, p.axis);
    p.dorsal = d0 * std::cos(roll) + s0 * std::sin(roll); p.side = cross(p.axis, p.dorsal) * -1.f;
    p.bend = lerp(0.10f, 0.80f, ss(0.5f, 3.4f, u)); p.flare = ss(0.5f, 2.6f, u);
    return p;
  }
  // Body frame at station s: centre, dorsal, left, and headward axis.
  static void frame(const Pose& p, float s, v3& C, v3& D, v3& B, v3& Ax) {
    float q = (0.42f - s) * LW, kp = p.bend / (0.55f * LW) * (s < 0.42f ? 0.55f : 1.0f), an = q * kp;
    float sx = std::fabs(kp) < 1e-5f ? q : std::sin(an) / kp, cx = std::fabs(kp) < 1e-5f ? 0 : (1 - std::cos(an)) / kp;
    C = p.com + p.axis * sx + p.dorsal * cx; Ax = norm(p.axis * std::cos(an) + p.dorsal * std::sin(an));
    D = norm(p.dorsal * std::cos(an) - p.axis * std::sin(an)); B = p.side;
  }

  void load_(const std::string& pre = "sea") {
    a.open(pre + "_a.f32"); n.open(pre + "_n.u8"); c.open(pre + "_c.u8"); k.open(pre + "_k.u8"); oc.init(0.155f, 2.15f, 1.9f, 4);
    if (pre != "sea") {
      hm.open("mt_h.f32"); static const float fr[LV] = {0.10f, 0.20f, 0.24f, 0.21f, 0.12f, 0.07f, 0.04f, 0.02f};
#pragma omp parallel for reduction(+ : nsea)
      for (int i = 0; i < N; i++) nsea += k.p[i] == SEA;
      for (int l = 0; l < LV; l++) { tv[l][0] = 0.8f * (1 << l); tv[l][1] = fr[l]; tv[l][2] = tv[l][0] * tv[l][0] * 0.75f / (fr[l] * nsea); }
    }
    if (pre != "sea") return;                         // later scenes keep the water, moon and stars but not the spray
    for (int q = 0; q < 3; q++) { sp[q] = bigalloc<float>(N); sv[q] = bigalloc<float>(N); } st = bigalloc<float>(N);
#pragma omp parallel for schedule(dynamic, 4096)
    for (int i = 0; i < N; i++) if (k.p[i] == SPRAY) {
      uint32_t h = i * 2654435761u; auto R = [&] { h ^= h << 13; h ^= h >> 17; h ^= h << 5; return (h >> 8) * (1.f / 16777216.f); }; for (int j = 0; j < 4; j++) R();
      auto Nr = [&] { return (R() + R() + R() + R() - 2) * 1.7f; };
      float u, y0; v3 p, v;
      if (R() < 0.40f) {                              // crown thrown up as the body breaks through
        u = 0.02f + 2.3f * std::pow(R(), 1.7f); Pose P = pose(u); float an = 6.28318f * R(), rr = (0.20f + 0.10f * u) * (0.75f + 0.5f * R());
        float cx = P.com.x - P.axis.x / std::max(0.3f, P.axis.y) * P.com.y;
        p = {cx + std::cos(an) * rr, 0.0f, P.com.z + std::sin(an) * rr * 0.9f}; float up = 0.28f + 0.95f * std::pow(R(), 2.2f), ou = 0.10f + 0.42f * R();
        v = {std::cos(an) * ou + 0.05f * Nr(), up, std::sin(an) * ou + 0.05f * Nr()};
      } else {                                        // water streaming off the skin
        u = 0.35f + 4.4f * std::pow(R(), 1.25f); Pose P = pose(u), P2 = pose(u + 0.02f); float s = 0.02f + 0.93f * R(), an = 6.28318f * R(); v3 C, D, B, Ax, C2, D2, B2, A2;
        frame(P, s, C, D, B, Ax); frame(P2, s, C2, D2, B2, A2); float r = 0.115f * LW * std::pow(std::sin(3.14159f * std::pow(std::min(1.f, s * 0.98f + 0.02f), 0.75f)), 0.8f) + 0.01f;
        v3 o = D * std::cos(an) + B * std::sin(an), o2 = D2 * std::cos(an) + B2 * std::sin(an); p = C + o * r; v = (C2 + o2 * r - p) * (1 / 0.02f) * 0.72f + o * (0.05f + 0.10f * R()) + v3{Nr(), Nr(), Nr()} * 0.045f;
        if (p.y < 0.02f) { p.y = 0.0f; v = v * 0.55f + v3{Nr() * 0.12f, 0.22f + 0.3f * R(), Nr() * 0.12f}; }
      }
      sp[0][i] = p.x; sp[1][i] = p.y; sp[2][i] = p.z; sv[0][i] = v.x; sv[1][i] = v.y; sv[2][i] = v.z; st[i] = u;
    }
  }
  void begin(float t, const View& v, float moonEl) {
    time = t; view = v; oc.update(t * 0.82f + 20);
    { float d = MD - 0.30f * std::max(0.f, v.p.z - 1.3f); moonC = v3{v.p.x * 0.75f + 0.35f + moonX, 0.4f + MD * std::tan(moonEl) + (v.p.y - 0.4f) * 0.8f * ss(1.3f, 6.f, v.p.z), v.p.z + d}; } moonDir = norm(moonC - v.p);
    float u = t - tb; Pose P = pose(u);
    { // where the skin meets the water; once the flukes are clear, the mark they left stays put
      static float uOut = -1; auto hit = [](float q, v3& e) { Pose E = pose(q); v3 C, D, B, Ax; for (float s = 0.f; s <= 1.0f; s += 0.01f) { frame(E, s, C, D, B, Ax); if (C.y <= 0.f) { e = {C.x, 0, C.z}; return true; } } return false; };
      if (uOut < 0) { v3 e; for (uOut = 0.4f; uOut < 4.f && hit(uOut, e); uOut += 0.02f) {} uOut -= 0.03f; }
      hit(clamp1(u, 0.f, uOut), ent); }
    surge = ss(-0.9f, 0.3f, u) * (1 - ss(2.2f, 4.4f, u)); ringR = std::max(0.f, u - 0.1f) * 0.62f; ringA = ss(0.f, 0.7f, u) * (1 - ss(3.5f, 7.f, u));
    for (int j = 0; j < LS + 8; j++) { v3 C, D, B, Ax; frame(P, -0.02f + 1.12f * j / LS, C, D, B, Ax);
      float* f[12] = {lut[0], lut[1], lut[2], lut[3], lut[4], lut[5], lut[6], lut[7], lut[8], lut[9], lut[10], lut[11]};
      f[0][j] = C.x; f[1][j] = C.y; f[2][j] = C.z; f[3][j] = D.x; f[4][j] = D.y; f[5][j] = D.z; f[6][j] = B.x; f[7][j] = B.y; f[8][j] = B.z; f[9][j] = Ax.x; f[10][j] = Ax.y; f[11][j] = Ax.z; }
    v3 C, D, B, Ax; frame(P, 0.285f, C, D, B, Ax);
    for (int s = 0; s < 2; s++) {
      float sg = s ? -1.f : 1.f, fl = P.flare, w = 0.16f * std::sin((t - tb) * 1.7f + s * 0.8f);
      v3 d = norm(Ax * lerp(-0.95f, -0.22f + w * 0.6f, fl) + B * (sg * lerp(0.35f, 0.92f, fl)) + D * (lerp(-0.25f, 0.18f, fl) + w));
      v3 le = Ax - d * dot(Ax, d); le = norm(le); fin[s] = {C + D * (-0.060f * LW) + B * (sg * 0.072f * LW), d, cross(le, d) * sg, le};
    }
  }
  const Mapped<uint8_t>* ids = nullptr;            // birth colours, owned by the cube scene
  INL V3 born(int i) const { V3 q(load_u8(ids[0] + i), load_u8(ids[1] + i), load_u8(ids[2] + i)); q = q * F(1.f / 255); return q * q; }
  INL F at(const float* p, F x) const { F f = clampf(x, 0.f, LS + 6.f), fl = ffloor(f); I i = toi(fl); return mix(gather(p, i), gather(p, i + I(1)), f - fl); }

  INL void eval(int i, Grain& g) const {
    I id = iota(i), ty = load_u8i(k + i); V3 A(load(a + i), load(a + N + i), load(a + 2 * (size_t)N + i));
    V3 cam = splat(view.p), mdir = splat(moonDir), W(0.f), col(0.f); F occ = 0.f, sig = 0.f, rad = 0.002f, lit = 0.f;
    V3 mcol = mix(V3(1.0f, 0.87f, 0.64f), V3(1.0f, 0.66f, 0.34f), F(warm));
    M m = ty == I(SEA);
    if (any(m)) {
      F wake = 1.f; if (flow > 0) {
        I q = load_u8i(n + i) | shl(load_u8i(n + N + i), 8) | shl(load_u8i(n + 2 * (size_t)N + i), 16); F h = unorm(q * I((int)0x8CB92BA7u)), u0 = unorm(q * I((int)0xD1B54A33u)), v0 = unorm(q * I((int)0xABC98389u)), T = 1.f, ga = 0.f; float ac = 0;
        for (int l = 0; l < LV; l++) { M in = F(ac) < h; T = sel(in, F(tv[l][0]), T); ga = sel(in, F(tv[l][2] * pw), ga); ac += tv[l][1]; }
        F zc = F(view.p.z) + T * F(0.25f), Pz = T * F(0.75f), Px = T * F(pw), z = zc + fract((v0 * Pz - zc) / Pz) * Pz, d = z - F(view.p.z), xc = F(view.p.x) + d * F(view.f.x / view.f.z);
        F x = xc + (fract((u0 * Px - xc) / Px + F(0.5f)) - F(0.5f)) * Px, lg = flog(d / T) * F(1.4427f), w = F(0.5f) - F(0.5f) * fcos(lg * F(3.14159265f)), r = rnd(id, 67) * F(0.55f), e = sstep(r, r + F(0.45f), F(flow));
        { F sp_ = fsqrt(ga); x = x + (rnd(id, 68) - F(0.5f)) * sp_; z = z + (rnd(id, 69) - F(0.5f)) * sp_; }                 // break up the lattice the serial numbers fall on
        M gone = e > F(0.5f); wake = sel(m, sq(e * F(2.f) - F(1.f)), wake);                                      // fades where it was, wakes where it is needed
        A.x = sel(m & gone, x, A.x); A.y = sel(m & gone, z, A.y); A.z = sel(m, sel(gone, ga * w, A.z) * F(share), A.z);     // only the water lanes: a packet may carry moon as well
      }
      F o[6]; oc.sample(A.x, A.y, o);
      F y = o[0] * F(calm);
      F foamAdd = 0.f, slx = 0.f, slz = 0.f;
      if (surge > 0 || ringA > 0) {
        F ex = A.x - F(ent.x), ez = A.y - F(ent.z), er = fsqrt(ex * ex + ez * ez) + F(1e-4f), nse = pnoise(V3(A.x * F(6.f), A.y * F(6.f), F(time * 1.4f)));
        F md = fexp(-sq(er * F(1.f / 0.34f))) * F(surge); y += md * (F(0.13f) + F(0.10f) * nse);
        F ph = er - F(ringR), env = fexp(-sq(ph * F(1.f / 0.55f))) * F(ringA) / (F(0.4f) + er), sn, cs; sincos(ph * F(9.5f), sn, cs);
        y += env * cs * F(0.055f); F ds2 = env * sn * F(-0.52f) - md * er * F(1.9f); slx = ds2 * ex / er; slz = ds2 * ez / er;
        foamAdd = sat(fexp(-sq(er * F(1.f / 0.62f))) * F(surge * 1.7f) * (F(0.55f) + nse) + env * F(0.8f) * sat(nse * F(2.f)));
      }
      V3 p(A.x + o[1] * F(calm), y, A.y + o[2] * F(calm));
      F r1 = rnd(id, 61) - F(0.5f), r2 = rnd(id, 62) - F(0.5f);
      V3 nn = norm(V3(-o[3] * F(calm) - slx + r1 * F(0.10f), F(1.f), -o[4] * F(calm) - slz + r2 * F(0.10f))), dv = cam - p; F ds = len(dv); V3 v = dv * (F(1.f) / ds);
      F nv = dot(nn, v), nvp = fmax(nv, 0.f); F f1 = F(1.f) - nvp, f2 = f1 * f1, fr = F(0.02f) + F(0.98f) * f2 * f2 * f1;
      V3 r = nn * (F(2.f) * nvp) - v; F ca = dot(r, mdir), up = fmax(r.y, 0.f);
      float ar = std::atan(MR / MD); F ms = sstep(F(std::cos(ar + 0.035f)), F(std::cos(ar - 0.02f)), ca);
      F glow = fexp((ca - F(1.f)) * F(9.f)), rise = F(ss(-0.32f, -0.02f, std::atan2(moonDir.y, 1.f)));
      V3 sky = V3(0.0060f, 0.0135f, 0.0290f) * (F(1.f) + F(2.6f) * fexp(up * F(-5.f))) + mcol * (glow * F(0.085f) * rise);
      if (relief > 0) {                              // follow the mirrored ray over the height map: blue and green cliffs lie down on the river
        static const float st_[7] = {0.10f, 0.30f, 0.70f, 1.4f, 2.6f, 4.8f, 9.f}; F open_ = 1.f, jt = F(0.72f) + F(0.60f) * rnd(id, 68); V3 rc(0.f); const V3 och(0.30f, 0.140f, 0.045f), mal(0.022f, 0.250f, 0.165f), azu(0.014f, 0.120f, 0.360f);
        for (float s_ : st_) { F q = F(s_) * jt, hy = up * q, in = sstep(F(-0.02f), F(0.05f) + q * F(0.03f), height(p.x + r.x * q, p.z + r.z * q) * F(relief) - hy) * open_, far_ = F(1.f) - fexp((ds + q) * F(-1.f / 20));
          V3 pg = mix(mix(och, mal, sstep(F(0.02f), F(0.38f), hy)), azu, sstep(F(0.55f), F(1.9f), hy)) * F(0.62f); rc = rc + mix(pg, V3(0.020f, 0.050f, 0.065f), far_ * F(0.6f)) * in; open_ = open_ * (F(1.f) - in); }
        sky = sky * open_ + rc; ms = ms * open_;
      }
      F gl = rnd(id, 66); gl = F(0.35f) + F(2.6f) * gl * gl * gl * gl;
      ms = ms * mix(F(1.f), F(0.10f), sstep(F(0.20f), F(0.50f), nvp) * F(std::min(1.f, flow * 1.6f)));                                // looking down, the glitter path dies away
      V3 L = (mcol * (ms * gl * F(5.2f * moonL)) * rise + sky) * fr;
      F crest = sat(y * F(9.f) + F(0.25f)), thru = sat(-dot(v, mdir) * F(0.6f) + F(0.4f)); thru = thru * thru * thru;
      L = L + V3(0.0012f, 0.0060f, 0.0085f) + V3(0.004f, 0.050f, 0.050f) * (crest * crest * thru * rise);
      F foam = sstep(F(0.30f), F(0.95f), o[5] + (pnoise(V3(p.x * F(7.f), p.z * F(7.f), F(time * 0.2f)))) * F(0.35f)) * sstep(F(9.f), F(2.f), ds) + foamAdd;
      L = L + mcol * (foam * F(0.22f) * rise);
      F far = F(1.f) - fexp(ds * F(-1.f / 42)); L = L * (F(1.f) - far * F(0.55f)) + mcol * (far * rise * F(0.050f)) * fexp(-sq(p.x / fmax(p.z, 1.f) * F(3.0f)));
      W = sel(m, p, W); col = sel(m, L * (A.z * wake * nvp / nn.y), col); occ = sel(m, F(1.f), occ); rad = sel(m, fmax(fsqrt(A.z * nvp) * F(0.70f), 0.0015f), rad);
    }
    m = ty == I(MOON);
    if (any(m)) {
      v3 f = norm(view.p - moonC), rr = norm(cross(v3{0, 1, 0}, f)), uu = cross(f, rr); float tl = 0.42f, cs = std::cos(tl), sn = std::sin(tl);
      F mx = A.x * F(cs) - A.y * F(sn), my = A.x * F(sn) + A.y * F(cs);
      V3 p = splat(moonC) + splat(rr) * (mx * F(-MR)) + splat(uu) * (my * F(MR)) + splat(f) * (A.z * F(MR));
      F al = load_u8(c + i) * F(1.4f / 255), limb = F(0.72f) + F(0.28f) * fsqrt(A.z);
      F low = sat((p.y - F(0.f)) * F(1.f / 9)); V3 tint = mix(V3(1.0f, 0.60f, 0.30f), V3(1.0f, 0.90f, 0.70f), mix(F(1.f), sstep(F(0.f), F(1.f), low), F(0.25f + 0.75f * warm)));
      W = sel(m, p, W); col = sel(m, tint * (al * al * limb * F(moonL * 1.55f * 3.14159f * MR * MR / 2.0e6f)), col); occ = sel(m, F(1.f), occ);
    }
    M body = ty == I(BODY), fl = ty == I(FINL), fr_ = ty == I(FINR); m = body | fl | fr_;
    if (any(m)) {
      V3 e(load_u8(n + i), load_u8(n + N + i), load_u8(n + 2 * (size_t)N + i)); e = (e - V3(128.f)) * F(1.f / 127);
      F x = (A.x + F(0.02f)) * F(LS / 1.12f); V3 C(at(lut[0], x), at(lut[1], x), at(lut[2], x)), D(at(lut[3], x), at(lut[4], x), at(lut[5], x)), B(at(lut[6], x), at(lut[7], x), at(lut[8], x)), X(at(lut[9], x), at(lut[10], x), at(lut[11], x));
      V3 p = C + D * (A.y * F(LW)) + B * (A.z * F(LW)), nn = D * e.y + B * e.z - X * e.x;
      for (int s = 0; s < 2; s++) { M q = s ? fr_ : fl; if (!any(q)) continue; const Fin& f = fin[s]; F cu = sq(A.x * F(3.f)) * F(0.10f * LW);
        p = sel(q, splat(f.o) + splat(f.d) * (A.x * F(LW)) + splat(f.th) * (A.y * F(LW) + cu) + splat(f.le) * (A.z * F(LW)), p); nn = sel(q, splat(f.d) * e.x + splat(f.th) * e.y + splat(f.le) * e.z, nn); }
      nn = norm(nn); V3 dv = cam - p; V3 v = norm(dv); F nv = dot(nn, v), nvp = fmax(nv, 0.f), al = load_u8(c + i) * F(1.4f / 255);
      F nm = dot(nn, mdir), rim = F(1.f) - nvp; rim = rim * rim * rim;
      V3 h = norm(v + mdir); F sp_ = fmax(dot(nn, h), 0.f); sp_ = sp_ * sp_; sp_ = sp_ * sp_; sp_ = sp_ * sp_; sp_ = sp_ * sp_; F sp2 = sp_ * sp_ * sp_;
      F key = fmax(dot(nn, splat(norm(v3{-0.55f, 0.55f, -0.62f}))), 0.f), sk = nn.y * F(0.5f) + F(0.5f);
      V3 L = V3(0.060f, 0.115f, 0.215f) * (al * (key * F(1.25f) + sk * F(0.18f) + F(0.03f)));                         // cool fill from the open sky
      L = L + mcol * (al * fmax(nm * F(0.8f) + F(0.2f), 0.f) * F(0.55f)) + mcol * (rim * sat(nm + F(0.60f)) * F(3.0f)) + mcol * (sp2 * F(1.2f));
      // the galaxy it was made of is still inside
      F tw = rnd(id, 63), pul = F(0.6f) + F(0.4f) * fsin(F(time * 2.2f) + A.x * F(9.f) + tw * F(20.f));
      F star = sel(tw > F(0.9992f), F(60.f), F(0.f)) * pul;
      V3 bc = born(i); L = L + (bc * F(0.75f) + V3(0.10f, 0.20f, 0.30f)) * star * F(0.50f);
      float area = 0.88f * LW * LW / 3.0e6f; F wet = F(1.f) - F(0.75f) * sstep(F(0.f), F(-0.5f), p.y);
      W = sel(m, p, W); col = sel(m, L * (F(area) * (nvp + F(0.02f)) * wet), col); occ = sel(m, F(1.f), occ); sig = sel(m, F(2.f), sig);
    }
    m = ty == I(SPRAY);
    if (any(m)) {
      F u = F(time - tb) - load(st + i), al = sel(u > F(0.f), F(1.f), F(0.f)); u = fmax(u, 0.f);
      F dr = (F(1.f) - fexp(u * F(-0.55f))) * F(1.f / 0.55f);
      V3 p(load(sp[0] + i) + load(sv[0] + i) * dr, load(sp[1] + i) + load(sv[1] + i) * dr - F(0.5f * G) * u * u * F(0.92f), load(sp[2] + i) + load(sv[2] + i) * dr);
      F und = sstep(F(0.0f), F(-0.03f), p.y); p.y = fmax(p.y, -0.012f);
      V3 v = norm(cam - p); F fw = fmax(-dot(v, mdir), 0.f), f2 = fw * fw, f8 = f2 * f2; f8 = f8 * f8; F hg = F(0.10f) + f8 * f8 * F(1.5f);
      F tw = rnd(id, 64), big = sel(tw > F(0.985f), F(9.f), F(0.75f));
      W = sel(m, p, W); V3 bow = mix(mix(mcol, V3(0.75f, 0.9f, 1.f), F(0.35f)), born(i) * F(1.7f), F(0.38f));
      col = sel(m, bow * (al * (F(1.f) - und * F(0.93f)) * hg * big * F(3.4e-6f)), col); rad = sel(m, F(0.0022f), rad); lit = sel(m, F(0.94f), lit);
    }
    m = ty == I(STAR);
    if (any(m)) {
      V3 p = cam + V3(A.x, A.y, A.z) * F(70.f); F b = load_u8(c + i) * F(1.f / 255), t = rnd(id, 65), tw = F(0.8f) + F(0.2f) * fsin(F(time * 3.f) + t * F(60.f));
      W = sel(m, p, W); col = sel(m, mix(V3(0.7f, 0.8f, 1.f), V3(1.f, 0.85f, 0.65f), t) * (b * tw * F(5.0e-2f)), col);
    }
    m = ty == I(HAZE);
    if (any(m)) {
      F nz = vnoise(V3(A.x * F(0.16f) + F(time * 0.02f), A.y * F(0.6f), A.z * F(0.16f)));
      V3 p(A.x + F(time * 0.05f), A.y * (F(0.10f) + F(0.42f) * nz * nz) + F(0.02f), A.z); F az = p.x / p.z - F(moonDir.x / moonDir.z);
      W = sel(m, p, W); col = sel(m, mcol * (fexp(-az * az * F(9.f)) * nz * nz * sq(p.z) * F(1.1e-7f * ss(-0.30f, 0.0f, std::atan2(moonDir.y, 1.f)))), col); rad = sel(m, F(0.05f), rad);
    }
    m = ty == I(HALO);
    if (any(m)) {
      V3 p = splat(moonC) + V3(A.x * F(MR), A.y * F(MR), F(2.f + 1.f)); F r = fsqrt(A.x * A.x + A.y * A.y);
      W = sel(m, p, W); col = sel(m, mcol * (fexp((r - F(1.f)) * F(-0.5f)) * F(1.5e-5f * moonL)), col); rad = sel(m, F(0.25f), rad);
    }
    g.p = toView(view, W); g.c = col; g.occ = occ; g.lit = lit; g.sig = sig; g.rad = rad;
  }
};
