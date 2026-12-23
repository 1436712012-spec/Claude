// 胶片后期：曝光、暗角、AgX 色调映射、分离色调、颗粒、抖动
#include "common.isph"
inline float agx_c(float x) { float a = x * x; float b = a * a; return 15.5f * b * a - 40.14f * b * x + 31.96f * b - 6.868f * a * x + .4298f * a + .1191f * x - .00232f; }

// P: 0 曝光 1 暗角 2 颗粒 3 对比 4 饱和 5..7 暗部色偏 8..10 亮部色偏 11 黑位 12 淡入淡出
export void finish(const uniform float src[], const uniform float grain[], uniform unsigned int8 dst[], uniform int W, uniform int H, uniform int y0, uniform int y1,
                   uniform int GW, uniform int GH, uniform int gx, uniform int gy, const uniform float P[], uniform int seed) {
    for (uniform int y = y0; y < y1; y++) {
        uniform float v = (y + .5f) / H * 2 - 1;
        foreach (x = 0 ... W) {
            int o = (y * W + x) * 3;
            #pragma ignore warning(perf)
            f3 c = F3(src[o], src[o + 1], src[o + 2]);
            float u = ((x + .5f) / W * 2 - 1);
            float r2 = u * u * .82f + v * v * .30f;
            float vig = 1 - P[1] * smooth(.15f, 1.25f, r2);
            c = c * (P[0] * vig);
            c = F3(max(c.x, 0.f), max(c.y, 0.f), max(c.z, 0.f));
            f3 a;                                   // AgX inset
            a.x = .842479062253094f * c.x + .0784335999999992f * c.y + .0792237451477643f * c.z;
            a.y = .0423282422610123f * c.x + .878468636469772f * c.y + .0791661274605434f * c.z;
            a.z = .0423756549057051f * c.x + .0784336f * c.y + .879142973793104f * c.z;
            const uniform float lo = -12.47393f, hi = 4.026069f, k = 1.4426950409f;
            a.x = agx_c(sat((log(max(a.x, 1e-10f)) * k - lo) / (hi - lo)));
            a.y = agx_c(sat((log(max(a.y, 1e-10f)) * k - lo) / (hi - lo)));
            a.z = agx_c(sat((log(max(a.z, 1e-10f)) * k - lo) / (hi - lo)));
            // look：对比 + 分离色调 + 饱和
            a = F3(pow(max(a.x, 0.f), P[3]), pow(max(a.y, 0.f), P[3]), pow(max(a.z, 0.f), P[3]));
            float l = .2126f * a.x + .7152f * a.y + .0722f * a.z;
            float hl = smooth(.25f, .9f, l), sh = 1 - smooth(0.f, .45f, l);
            f3 g; g.x = l + (a.x - l) * P[4]; g.y = l + (a.y - l) * P[4]; g.z = l + (a.z - l) * P[4];
            g.x += sh * P[5] * l + hl * P[8]; g.y += sh * P[6] * l + hl * P[9]; g.z += sh * P[7] * l + hl * P[10];
            f3 e;                                   // AgX outset
            e.x = 1.19687900512017f * g.x - .0980208811401368f * g.y - .0990297440797205f * g.z;
            e.y = -.0528968517574562f * g.x + 1.15190312990417f * g.y - .0989611768448433f * g.z;
            e.z = -.0529716355144438f * g.x - .0980434501171241f * g.y + 1.15107367264116f * g.z;
            e = e * (1 - P[11]) + P[11];
            // 颗粒：中间调最重，纯黑几乎没有
            int gi = ((y + gy) % GH) * GW + ((x + gx) % GW);
            #pragma ignore warning(perf)
            float n = grain[gi];
            float amp = P[2] * (.05f + 1.15f * pow(sat(l), .62f) * (1 - .62f * sat(l)));
            e = (e + n * amp) * P[12];
            float d = (hash1(x, y, seed) + hash1(x, y, seed + 7777) - 1) * (1.f / 255);   // 三角抖动，消除色带
            for (uniform int i = 0; i < 3; i++) {
                float q = clamp((e[i] + d) * 255.f + .5f, 0.f, 255.f);
                #pragma ignore warning(perf)
                dst[o + i] = (unsigned int8)(int)q;
            }
        }
    }
}
