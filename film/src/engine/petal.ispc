// 秋菊花瓣内核：由内到外逐层合成的真实瓣面（圆头、卷曲、瓣脉、透光瓣缘、层间遮蔽）
#include "common.isph"
struct FP { uniform float cam[15]; uniform float ox, oy, scale, rot; uniform float bright, edge, opac, glowf, px, seed, tcol, sheen; uniform int nr; uniform float n[12], L[12], w[12], curl[12], z[12], grow[12]; };
export void petals(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform FP * uniform P, uniform float cover[]) {
    f3 ro = F3(P->cam[0], P->cam[1], P->cam[2]);
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        float px = (x + .5f - P->cam[13]) / P->cam[12]; float py = (y + .5f - P->cam[14]) / P->cam[12];
        f3 rd = norm(F3(P->cam[9], P->cam[10], P->cam[11]) + F3(P->cam[3], P->cam[4], P->cam[5]) * px + F3(P->cam[6], P->cam[7], P->cam[8]) * py);
        f3 acc = F3(0, 0, 0); float tr = 1; float occ = 0;
        for (uniform int k = 0; k < P->nr; k++) {
            uniform float g = P->grow[k]; if (g <= 0.002f) continue;
            float t = (P->z[k] - ro.z) / rd.z; if (t <= 0) continue;
            float qx = (ro.x + rd.x * t - P->ox) / P->scale; float qy = (ro.y + rd.y * t - P->oy) / P->scale; float r = sqrt(qx * qx + qy * qy) + 1e-6f; float th = atan2(qy, qx) - P->rot;
            if (r > P->L[k] * 1.22f) continue; float aa = t / P->cam[12] / P->scale * P->px;                         // 一个像素在花面上的尺寸
            uniform float sp = 2 * PI / P->n[k]; float lt = 1; f3 lc = F3(0, 0, 0);
            float s0 = r / P->L[k]; float base = (th - P->curl[k] * s0 * s0 - k * 2.39996f) / sp; float ib = floor(base + .5f);
            for (uniform int j = 0; j < 5; j++) {                                                                    // 同层相邻五瓣，固定叠压次序
                uniform int jj = j == 0 ? 0 : (j == 1 ? 1 : (j == 2 ? -1 : (j == 3 ? 2 : -2))); float id = ib + jj; id = id - floor(id / P->n[k]) * P->n[k]; int ii = (int)(id + .5f);
                float h1 = hash1(ii, k, 11 + (int)P->seed); float h2 = hash1(ii, k, 23 + (int)P->seed); float h3 = hash1(ii, k, 37 + (int)P->seed); float h4 = hash1(ii, k, 51);
                float L = P->L[k] * (.80f + .36f * h1); float s = r / L; if (s >= 1) continue; float gg = g * (.90f + .20f * h2); if (s > gg) continue;
                float cu = P->curl[k] * (.55f + .95f * h3); float d = th - k * 2.39996f - (id + (h2 - .5f) * .62f) * sp - cu * s * s * (.55f + .45f * s); d = d - floor(d / (2 * PI) + .5f) * 2 * PI;
                float sl = min(s, 1.f); float wd = P->w[k] * L * sqrt(sl) * (.30f + .70f * smooth(.0f, .62f, sl)) * sqrt(max(1 - pow(sl, 7.f), 0.f)) * (.82f + .36f * h4) * mixf(smooth(-.02f, .16f, gg - s), 1.f, smooth(1.00f, 1.10f, gg)); if (wd < aa * .02f) continue;
                float c = clamp(d * r / max(wd, 1e-6f), -1.6f, 1.6f); float ac = abs(c); float cov = sat((wd - abs(d) * r) / aa + .5f) * sat(wd / aa * 1.5f); if (cov <= 0) continue;
                float ed = exp(-(1 - ac) * wd / (aa * 1.1f + .0035f * L)); float ed2 = exp(-(1 - ac) * wd / (.020f * L));
                float vein = .5f + .5f * cos(c * (9.f + 4.f * h1) + 2.f * gnoise(F3(s * 7.f, c * 1.5f, ii * 3.1f + k))); float fib = gnoise(F3(c * 13.f, s * 9.f, ii * 7.7f + k * 3.f)) * .5f + .5f;
                float roll = 1 - .62f * c * c + .30f * c * (h2 > .5f ? 1.f : -1.f);                                   // 瓣面微凹，侧向受光
                float root = smooth(.0f, .42f, s); float lum = (.04f + .96f * root * root) * roll * roll * (.45f + .55f * vein) * (.70f + .60f * fib) * (.55f + .90f * h4);
                f3 deep = F3(.55f, .085f, .004f); f3 gold = F3(1.0f, .40f, .045f); f3 pale = F3(1.0f, .70f, .27f); f3 col = mix3(mix3(deep, gold, smooth(.05f, .55f, s)), pale, smooth(.62f, 1.0f, s) * .75f);
                f3 e = col * (lum * .46f) + mix3(gold, pale, .65f) * (P->edge * (ed * 1.9f + ed2 * .30f) * (.18f + .82f * root) * (.45f + .55f * smooth(.2f, 1.f, s))) + pale * (P->sheen * pow(sat(roll * .8f), 9.f) * root * .5f);
                float fr = exp(-(gg - s) / .035f) * (gg < 1.0f ? 1.f : max(0.f, 1 - (gg - 1) * 12)); e = e + F3(1.0f, .80f, .50f) * (fr * P->glowf);
                float a = cov * P->opac; lc = lc + e * (a * lt); lt *= 1 - a;
            }
            float ao = 1 - .86f * occ; acc = acc + lc * (tr * ao); tr *= lt; occ = max(occ * .55f, 1 - lt);
        }
        int o = (y * W + x) * 3;
        #pragma ignore warning(perf)
        f3 bg = F3(out[o], out[o + 1], out[o + 2]); f3 c = acc * P->bright + bg * (tr - 1); 
        #pragma ignore warning(perf)
        out[o] = fin(max(0.f, bg.x + c.x));
        #pragma ignore warning(perf)
        out[o + 1] = fin(max(0.f, bg.y + c.y));
        #pragma ignore warning(perf)
        out[o + 2] = fin(max(0.f, bg.z + c.z));
        cover[y * W + x] = 1 - tr;
    }
}
