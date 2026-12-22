// 宇宙尺度内核：银河背景、气体巨行星天空、虫洞
#include "common.isph"

struct MW { float dens; float ext; float warm; float hii; };
// 天空平面坐标 (u,v)，半宽=1。band: 银道在画面中的倾角与偏移
inline MW mw_field(float u, float v, uniform float ang, uniform float off, uniform float seed) {
    uniform float c = cos(ang); uniform float s = sin(ang);
    float a = u * c + v * s; float b = -u * s + v * c - off;
    f3 p = F3(a * 1.35f + seed, b * 1.35f, seed * .37f);
    float w1 = fbm(p * 1.1f + 7.3f, 6, .54f); float w2 = fbm(p * 1.1f + 19.1f, 6, .54f);
    float bb = b + .075f * w1; float aa = a + .10f * w2;
    f3 q = F3(aa * 1.8f + seed, bb * 2.6f, 2.1f);
    float cl = fbm(q * 1.3f, 8, .57f); float cl2 = fbm(q * 5.2f + 11.f, 7, .62f);
    float prof = 1.15f * exp(-(bb * bb) / (.105f * .105f)) + .40f * exp(-(bb * bb) / (.235f * .235f)) + .020f;
    MW r; r.dens = prof * max(.05f, .78f + 1.25f * cl + .75f * cl2) * (.60f + .60f * sat(.5f + .75f * a));
    // 尘埃：大裂隙 + 三级纤维（越细越弯），纤维被大尺度湍流扭过，才有"墨迹"感
    float w3 = fbm(F3(aa * 4.1f + 2.f * w1, bb * 6.0f + 2.f * w2, 31.f), 6, .58f);
    f3 d = F3(aa * 1.15f + .60f * w2 + seed * 2, bb * 3.0f + .7f * w1, 5.7f);
    float r1 = ridged(d * 1.05f + .22f * w3, 8, .60f);
    float r2 = ridged(F3(d.x * 3.1f + 1.1f * w3, d.y * 2.3f + 1.1f * w1, 9.2f), 8, .62f);
    float r3 = ridged(F3(d.x * 8.3f + 1.7f * w3, d.y * 5.9f + 1.5f * w2, 14.f), 7, .62f);
    float rq = (bb + .010f + .055f * cl + .030f * w3) / .046f; float rift = exp(-rq * rq);
    float env = exp(-(bb * bb) / (.17f * .17f));
    r.ext = env * (2.6f * smooth(.46f, .98f, r1) + 2.1f * smooth(.50f, 1.02f, r2) + 1.5f * smooth(.52f, 1.05f, r3)) + rift * max(0.f, 1.9f + 3.4f * w3 + 1.6f * cl);
    r.ext = max(r.ext, 0.f);
    r.warm = sat(.62f + 1.1f * cl - 2.2f * abs(bb));
    float h = fbm(F3(aa * 4.3f, bb * 4.3f, 21.f + seed), 7, .56f); r.hii = env * smooth(.22f, .55f, h + .12f * w3) * sat(1.3f * prof);
    return r;
}
inline f3 mw_color(MW m) {
    f3 warm = U3(1.0f, .72f, .44f); f3 cool = U3(.52f, .74f, 1.0f);
    f3 c = mix3(cool, warm, m.warm) * m.dens;
    f3 t = F3(exp(-m.ext * .85f), exp(-m.ext * 1.22f), exp(-m.ext * 1.75f));     // 蓝光先被吃掉，尘埃边缘自然发红
    return c * t + U3(1.0f, .16f, .24f) * (m.hii * .75f * exp(-m.ext * .5f)) + U3(.022f, .015f, .012f) * (m.dens * (1 - t.y));
}
// P: 0 缩放 1,2 中心 3 倾角 4 偏移 5 种子 6 亮度 7 旋转
export void milkyway(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform float P[]) {
    uniform float cr = cos(P[7]); uniform float sr = sin(P[7]);
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        float px = (x + .5f - W * .5f) / (W * .5f) / P[0]; float py = (y + .5f - H * .5f) / (W * .5f) / P[0];
        float u = px * cr - py * sr + P[1]; float v = px * sr + py * cr + P[2];
        f3 c = mw_color(mw_field(u, v, P[3], P[4], P[5])) * P[6]; int o = (y * W + x) * 3;
        put3(out, o, c);
    }
}
// 对一批点求"能看见多少颗星"（密度 × 消光），用来按真实结构撒星
export void mw_eval(const uniform float uv[], uniform float vis[], uniform int n, uniform float ang, uniform float off, uniform float seed) {
    foreach (i = 0 ... n) {
        #pragma ignore warning(perf)
        MW m = mw_field(uv[2 * i], uv[2 * i + 1], ang, off, seed); vis[i] = m.dens * exp(-1.15f * m.ext);
    }
}
