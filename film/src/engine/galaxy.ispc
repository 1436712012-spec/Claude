// 银河地图：旋臂密度场、尘埃、"百花"帝国疆域、金色秋菊的花瓣前沿
#include "common.isph"
struct GP { uniform float pos[3], r[3], d[3], f[3], foc, cx, cy; uniform float t, bright, dust, bloomt, flash; uniform float home[2]; uniform int ne; };
// 旋臂密度：4 臂对数螺旋 + 棒 + 盘；(x,y) 银盘坐标，盘半径=1
inline float arms(float x, float y, varying float &core, varying float &armv) {
    float r = sqrt(x * x + y * y) + 1e-4f; float th = atan2(y, x);
    f3 p = F3(x * 3.1f, y * 3.1f, 1.3f); float w1 = fbm(p, 5, .55f); float w2 = fbm(p + 13.7f, 5, .55f);
    float ph = th - 2.55f * log(r + .045f) + .52f * w1; float a = .5f + .5f * cos(4 * ph + .8f * w2); float a2 = .5f + .5f * cos(2 * ph + .4f);
    armv = pow(a, 2.1f) * (.55f + .75f * pow(a2, 1.2f)); float disk = exp(-r * 2.35f) * smooth(1.10f, .70f, r);
    float bx = x * .82f + y * .57f; float by = -x * .57f + y * .82f; core = exp(-(r * r) / (.085f * .085f)) + .75f * exp(-(bx * bx) / (.17f * .17f) - (by * by) / (.052f * .052f));
    return disk * (.20f + 2.3f * armv * smooth(.05f, .22f, r));
}
export void gal_eval(const uniform float xy[], uniform float dens[], uniform float arm[], uniform float dustv[], uniform int n) {
    foreach (i = 0 ... n) {
        #pragma ignore warning(perf)
        float x = xy[2 * i]; 
        #pragma ignore warning(perf)
        float y = xy[2 * i + 1]; float c; float a; float d = arms(x, y, c, a); dens[i] = fin(d + c * .9f); arm[i] = fin(a);
        float r = sqrt(x * x + y * y); float th = atan2(y, x); f3 p = F3(x * 5.f, y * 5.f, 4.f); float w = fbm(p, 5, .56f);
        float ph = th - 2.55f * log(r + .045f) + .36f * w + .34f; float da = pow(.5f + .5f * cos(4 * ph), 5.f); float f1 = ridged(F3(x * 9 + w * 1.5f, y * 9 + w * 1.5f, 8.f), 6, .6f);
        dustv[i] = fin(max(0.f, exp(-r * 1.7f) * smooth(.04f, .16f, r) * (1.9f * da * (.35f + f1) + 1.1f * smooth(.55f, 1.0f, f1))));
    }
}

// 银盘的弥散辉光：视线与 7 层薄盘求交，采样预计算的发光贴图；花瓣前沿以内转金
export void gal_plane(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform float C_[], const uniform float tex[], uniform int tw, uniform int th, uniform float bright, uniform float hx, uniform float hy, uniform float Rf) {
    f3 ro = F3(C_[0], C_[1], C_[2]);
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        float px = (x + .5f - C_[13]) / C_[12]; float py = (y + .5f - C_[14]) / C_[12];
        f3 rd = norm(F3(C_[9], C_[10], C_[11]) + F3(C_[3], C_[4], C_[5]) * px + F3(C_[6], C_[7], C_[8]) * py); f3 c = F3(0, 0, 0);
        for (uniform int k = -3; k <= 3; k++) {
            float t = (k * .011f - ro.z) / rd.z; if (t > 0) {
                float qx = ro.x + rd.x * t; float qy = ro.y + rd.y * t; float u = qx / 2.4f + .5f; float v = qy / 2.4f + .5f;
                if (u > 0 && u < 1 && v > 0 && v < 1) {
                    f3 g = tex3(tex, tw, th, u, v); float d = sqrt((qx - hx) * (qx - hx) + (qy - hy) * (qy - hy)); float q = smooth(.05f, -.14f, d - Rf); float l = dot(g, F3(.4f, .4f, .2f));
                    c = c + mix3(g, F3(1.0f, .50f, .13f) * (l * 1.15f), q * .86f) * exp(-(float)(k * k) * .22f);
                }
            }
        }
        put3(out, (y * W + x) * 3, c * (bright * .30f));
    }
}
