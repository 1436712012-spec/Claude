// 联合星天空里的巨行星：条带湍流、涡旋、临边昏暗、光环与互相投影（二维正交近似，适合长焦天空）
#include "common.isph"
struct GP { uniform float cx, cy, R, tilt, ringt, spin, lit, haze; uniform float sun[3]; uniform float col[12]; uniform float star, seed, ringk, hz; };
inline float ringd(float r) { // 环的径向密度：多尺度缝隙
    float d = smooth(1.28f, 1.36f, r) * smooth(2.42f, 2.36f, r); float n = gnoise(F3(r * 9.f, 3.1f, .5f)) * .5f + gnoise(F3(r * 31.f, 7.7f, .5f)) * .35f + gnoise(F3(r * 97.f, 1.3f, .5f)) * .28f + gnoise(F3(r * 260.f, 4.4f, .5f)) * .16f;
    d *= sat(.62f + n * .85f); d *= 1 - .92f * exp(-((r - 1.93f) / .028f) * ((r - 1.93f) / .028f)); d *= 1 - .6f * exp(-((r - 2.21f) / .010f) * ((r - 2.21f) / .010f)); d *= mixf(.42f, 1.f, smooth(1.40f, 1.62f, r)); return d;
}
export void giant(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform GP * uniform P, uniform float alpha[]) {
    uniform float ct = cos(P->tilt), st = sin(P->tilt), cr = cos(P->ringt), sr = sin(P->ringt); f3 S = norm(F3(P->sun[0], P->sun[1], P->sun[2]));   // 视空间：x右 y上 z朝向观众
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        float X = (x + .5f - P->cx) / P->R; float Y = -(y + .5f - P->cy) / P->R; f3 c = F3(0, 0, 0); float a = 0; uniform float aa = max(1.2f / P->R, .0035f);
        // 以自转轴为 y' 的坐标：绕 z 旋 tilt，再绕 x 俯仰 ringt
        float u = X * ct + Y * st; float v = -X * st + Y * ct; float r2 = u * u + v * v; float cov = smooth(1.f + aa, 1.f - aa, sqrt(r2));
        f3 s1 = F3(S.x * ct + S.y * st, -S.x * st + S.y * ct, S.z); f3 sp = F3(s1.x, s1.y * cr - s1.z * sr, s1.y * sr + s1.z * cr);                     // 行星坐标系里的恒星方向 (y'=自转轴)
        if (cov > 0) {
            float z = sqrt(max(1 - r2, 0.f)); f3 n = F3(u, v * cr - z * sr, v * sr + z * cr); float lat = n.y; float lon = atan2(n.x, n.z) + P->spin;
            f3 q = F3(cos(lon) * sqrt(max(0.f, 1 - lat * lat)), lat, sin(lon) * sqrt(max(0.f, 1 - lat * lat)));
            float jet = sin(lat * 21.f) * .5f + gnoise(F3(lat * 9.f, P->seed, 0)) * .8f; f3 w = F3(q.x * 3.2f, lat * 15.f, q.z * 3.2f); float t1 = fbm(w + F3(jet, 0, P->seed), 6, .56f); float t2 = fbm(F3(q.x * 9.f + t1 * 2.2f, lat * 44.f + t1 * 3.6f, q.z * 9.f), 6, .58f);
            float shear = 1 - smooth(.55f, .95f, abs(lat)); float b = lat * 6.2f + (t1 * .62f + t2 * .24f) * (.35f + .65f * shear) + P->seed; float f = gnoise(F3(b * .9f, 11.f, 0)) * .5f + .5f; float f2 = gnoise(F3(b * 3.1f, 5.f, 2.f)) * .5f + .5f; float f3_ = gnoise(F3(b * 9.3f, 2.f, 7.f)) * .5f + .5f; f = sat((f * .56f + f2 * .30f + f3_ * .20f - .16f) * 1.42f);
            float vx = u - .30f; float dl = (lon - P->spin) - .42f; float dv = (lat + .33f) * 2.5f; float vr = sqrt(dl * dl + dv * dv) / .23f; if (vr < 1.6f) { float an = atan2(dv, dl) + 5.f / (vr + .35f); float sw = .5f + .5f * sin(an * 2 + vr * 9.f + t2 * 2.f); f = mixf(f, sat(.30f + .55f * sw), smooth(1.5f, .55f, vr)); }
            f3 c0 = F3(P->col[0], P->col[1], P->col[2]); f3 c1 = F3(P->col[3], P->col[4], P->col[5]); f3 c2 = F3(P->col[6], P->col[7], P->col[8]); f3 c3 = F3(P->col[9], P->col[10], P->col[11]);
            f3 alb = f < .34f ? mix3(c0, c1, f / .34f) : (f < .68f ? mix3(c1, c2, (f - .34f) / .34f) : mix3(c2, c3, sat((f - .68f) / .32f))); alb = alb * (.88f + .24f * (t2 + .5f));
            float mu = dot(n, sp); float d = smooth(-.10f, .30f, mu) * sat(mu * .85f + .15f); d *= mixf(.10f, 1.f, pow(z, .62f));                                            // 临边昏暗
            float ty = -n.y / (abs(sp.y) > 1e-3f ? sp.y : 1e-3f); float sh = 0; if (ty > 0) { f3 h = n + sp * ty; sh = ringd(sqrt(h.x * h.x + h.z * h.z)); } d *= 1 - .80f * sh;
            float rim = pow(1 - z, 3.2f) * smooth(-.35f, .5f, mu); c = (alb * d + F3(.42f, .60f, 1.0f) * (rim * .20f) + alb * .0035f) * cov; a = cov;
        }
        if (cov < 1) {                                                                                                               // 大气层：圆面之外仍有一圈渐隐的蓝光
            float r = sqrt(r2); float hz = max(r - 1, 0.f); f3 n = F3(u / r, v / r * cr, v / r * sr); float mu = dot(n, sp); float g = (exp(-hz / .009f) * .75f + exp(-hz / .038f) * .25f) * smooth(-.35f, .5f, mu); c = c + F3(.36f, .56f, 1.0f) * (g * .20f * (1 - cov)); a = a + (1 - a) * g * .5f * (1 - cov);
        }
        { // 光环：视线与 y'=0 平面求交
            float zz = v * cr / (abs(sr) > 1e-3f ? sr : 1e-3f); f3 h = F3(u, 0, v * sr + zz * cr); float rr = sqrt(h.x * h.x + h.z * h.z); float zs = sqrt(max(1 - r2, 0.f)); bool front = r2 > 1.f || zz > zs;
            if (front && rr < 2.5f) {
                float d = ringd(rr); float pr = dot(h, sp); f3 pp = h - sp * pr; float shd = pr < 0 ? smooth(.965f, 1.03f, len(pp)) : 1.f; float ph = .55f + .45f * abs(sp.y) * 3.f; float gr = .8f + .4f * (gnoise(F3(h.x * 90.f, h.z * 90.f, 1.f)) * .5f + .5f);
                f3 rc = mix3(F3(.62f, .66f, .78f), F3(.90f, .82f, .72f), smooth(1.5f, 2.2f, rr)); float ra = sat(d * P->ringk); c = c * (1 - ra) + rc * (ra * (shd * ph * .62f + .004f) * gr); a = a + (1 - a) * ra;
            }
        }
        int o = (y * W + x) * 3; c = c * P->lit;
        #pragma ignore warning(perf)
        { out[o] = out[o] * (1 - a) + fin(c.x); out[o + 1] = out[o + 1] * (1 - a) + fin(c.y); out[o + 2] = out[o + 2] * (1 - a) + fin(c.z); }
        alpha[y * W + x] = a;
    }
}
