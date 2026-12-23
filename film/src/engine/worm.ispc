// 虫洞：对每个像素积分 Ellis 型虫洞的零测地线（James & Thorne 2015 的三参数形状：喉半径 1，喉长 2a，透镜宽 M）
#include "common.isph"
struct Worm { float pos[3], r[3], d[3], f[3]; float foc, cx, cy; float ctr[3]; float lc, a, M; float starA, starB, sunB, sunR, nebA, nebB, edge, t; float sdir[3], scol[3]; int nr; float rip[8][4]; };   // rip: 屏幕 x,y(像素), 半径(像素), 强度
inline void shape(float l, uniform float a, uniform float M, varying float &r, varying float &dr) {
    float al = abs(l) - a; float x = max(2 * al / (PI * M), 0.f); r = 1 + M * (x * atan(x) - .5f * log(1 + x * x)); dr = (2 / PI) * atan(x) * (l < 0 ? -1.f : 1.f);
}
// 返回出射方向与"径向外"的夹角 Θ；side = +1 本侧, -1 彼侧
inline float trace(float cpsi, float spsi, uniform float lc, uniform float a, uniform float M, varying float &side) {
    float rc, drc; shape(lc, a, M, rc, drc); float b = rc * spsi; float l = lc, p = -cpsi, phi = 0; 
    for (uniform int i = 0; i < 420; i++) {
        if (abs(l) > 60.f + abs(lc) && p * l > 0) break;
        float h = .035f * (.35f + max(abs(l) - a, 0.f)) * 1.0f; h = min(h, 6.f);
        float r, dr; shape(l, a, M, r, dr); float k1p = b * b * dr / (r * r * r), k1f = b / (r * r), k1l = p;
        float l2 = l + .5f * h * k1l, p2 = p + .5f * h * k1p; shape(l2, a, M, r, dr); float k2p = b * b * dr / (r * r * r), k2f = b / (r * r), k2l = p2;
        float l3 = l + .5f * h * k2l, p3 = p + .5f * h * k2p; shape(l3, a, M, r, dr); float k3p = b * b * dr / (r * r * r), k3f = b / (r * r), k3l = p3;
        float l4 = l + h * k3l, p4 = p + h * k3p; shape(l4, a, M, r, dr); float k4p = b * b * dr / (r * r * r), k4f = b / (r * r), k4l = p4;
        l += h / 6 * (k1l + 2 * k2l + 2 * k3l + k4l); p += h / 6 * (k1p + 2 * k2p + 2 * k3p + k4p); phi += h / 6 * (k1f + 2 * k2f + 2 * k3f + k4f);
    }
    float r, dr; shape(l, a, M, r, dr); side = l > 0 ? 1.f : -1.f; return phi + atan2(b / r, abs(p));
}
// 一维偏折表：三段，各 n 项。0: b<1（穿过） 1: b>1（掠过） 2: 背向虫洞。前两段对 |b-1| 取对数，临界角附近自动加密
#define LG 13.8155f
export void wtab(uniform float T[], uniform int n, uniform float lc, uniform float a, uniform float M) {
    float rc0, dr0; shape(lc, a, M, rc0, dr0); float rc = rc0; float top = LG + log(max(rc - 1, 1e-5f));
    foreach (i = 0 ... n) {
        float u = i / (n - 1.f), sd; float b = 1 - exp(-u * LG); float s = min(b / rc, 1.f); T[i] = trace(sqrt(max(1 - s * s, 0.f)), s, lc, a, M, sd);
        b = 1 + exp(-LG + u * top); s = min(b / rc, 1.f); T[n + i] = trace(sqrt(max(1 - s * s, 0.f)), s, lc, a, M, sd);
        float g = PI * .5f * (1 + u); T[2 * n + i] = trace(cos(g), sin(g), lc, a, M, sd);
    }
}
inline float look(const uniform float T[], uniform int n, float c, float s, float rc, varying float &side) {
    float b = rc * s; float x; int o; 
    if (c < 0) { x = (atan2(s, c) - PI * .5f) / (PI * .5f); o = 2 * n; side = 1; }
    else if (b < 1) { x = -log(1 - b + 1e-6f) / LG; o = 0; side = -1; }
    else { x = (log(b - 1 + 1e-6f) + LG) / (LG + log(max(rc - 1, 1e-5f))); o = n; side = 1; }
    x = clamp(x, 0.f, 1.f) * (n - 1); int i = clamp((int)x, 0, n - 2); float f = x - i; int i0 = max(i - 1, 0) + o, i1 = i + o, i2 = i + 1 + o, i3 = min(i + 2, n - 1) + o;
    #pragma ignore warning(perf)
    float p0 = T[i0], p1 = T[i1], p2 = T[i2], p3 = T[i3];
    return p1 + .5f * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
}
// 星：单位球面上的哈希网格；e1/e2 为屏幕两个主轴在天球上的方向，k1/k2 为"天球弧度 -> 像素"
inline f3 stars(f3 d, f3 e1, f3 e2, float k1, float k2, uniform float N, uniform float seed, uniform float dens, float mu, uniform float blue) {
    float foot = 2.f * N * max(rcp(k1), rcp(k2)); mu = mu * exp(-3.f * max(foot - .55f, 0.f)); if (all(foot > 2.2f)) return U3(0, 0, 0);
    f3 p = d * N; int X = (int)floor(p.x), Y = (int)floor(p.y), Z = (int)floor(p.z); f3 s = U3(0, 0, 0); uniform int sd = (uniform int)seed;
    for (uniform int k = -1; k <= 1; k++) for (uniform int j = -1; j <= 1; j++) for (uniform int i = -1; i <= 1; i++) {
        int cx = X + i, cy = Y + j, cz = Z + k; unsigned int h = hashi(cx + sd * 131, cy - sd * 57, cz + sd * 17); if ((h & 255u) * (1.f / 256) > dens) continue;
        f3 q = F3(cx + ((h >> 8) & 255u) * (1.f / 256), cy + ((h >> 16) & 255u) * (1.f / 256), cz + ((h >> 24) & 255u) * (1.f / 256)); float L = len(q); if (abs(L - N) > .5f) continue;
        q = q * rcp(L); f3 o = q - d; float a = dot(o, e1) * k1, b = dot(o, e2) * k2; float g = exp(-.5f * (a * a + b * b) / (.62f * .62f)); if (g < 1e-4f) continue;
        unsigned int h2 = h * 2654435761u; float u = ((h2 >> 8) & 0xffffu) * (1.f / 65536) + 1e-4f; float fl = min(.020f * pow(u, -.92f), 22.f); float c = (h2 & 255u) * (1.f / 255) + blue;
        f3 col = c < .5f ? mix3(U3(1.0f, .58f, .30f), U3(1, .92f, .84f), c * 2) : mix3(U3(1, .94f, .88f), U3(.58f, .74f, 1.0f), sat(c * 2 - 1)); s = s + col * (fl * g * mu * .41f);
    }
    return s;
}
export void worm(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform Worm * uniform P, const uniform float A[], const uniform float B[], uniform int ew, uniform int eh, uniform int aa, uniform float mask[], const uniform float T[], uniform int nt) {
    uniform f3 R = {P->r[0], P->r[1], P->r[2]}, D = {P->d[0], P->d[1], P->d[2]}, F = {P->f[0], P->f[1], P->f[2]}; uniform f3 er = {P->pos[0] - P->ctr[0], P->pos[1] - P->ctr[1], P->pos[2] - P->ctr[2]}; { uniform float il = 1.f / sqrt(er.x * er.x + er.y * er.y + er.z * er.z); er.x *= il; er.y *= il; er.z *= il; }
    uniform f3 SD = {P->sdir[0], P->sdir[1], P->sdir[2]}, SC = {P->scol[0], P->scol[1], P->scol[2]}; uniform float w1 = 1.f / (aa * aa);
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        f3 acc = U3(0, 0, 0); float thr = 0;
        for (uniform int sy = 0; sy < aa; sy++) for (uniform int sx = 0; sx < aa; sx++) {
            float X = x + (sx + .5f) / aa, Y = y + (sy + .5f) / aa;
            for (uniform int i = 0; i < P->nr; i++) {                                  // 涟漪：方舟入洞时时空的水波
                float ax = X - P->rip[i][0], ay = Y - P->rip[i][1]; float q = sqrt(ax * ax + ay * ay) + 1e-3f; float e = (q - P->rip[i][2]) / (18.f + .22f * P->rip[i][2]); float s = sin(e * 7.f) * exp(-e * e * 2.2f) * P->rip[i][3]; X += ax / q * s; Y += ay / q * s;
            }
            f3 v = norm(R * ((X - P->cx) / P->foc) + D * ((Y - P->cy) / P->foc) + F); float c = -dot(v, er); f3 tv = v + er * c; float s = len(tv); f3 et = tv * rcp(max(s, 1e-6f)); 
            float side, sd2; uniform float dl = 4.e-4f; float cd = cos(dl), sdv = sin(dl); float rcam, dcam; shape(P->lc, P->a, P->M, rcam, dcam); float th = look(T, nt, c, s, rcam, side); float th2 = look(T, nt, c * cd - s * sdv, s * cd + c * sdv, rcam, sd2); float dT = abs(th2 - th) / dl; dT = side != sd2 ? 30.f : clamp(dT, .02f, 60.f);
            float ct = cos(th), st = sin(th); f3 d = er * ct + et * st; f3 e1 = et * ct - er * st; f3 e2 = cross(er, et); float ts = max(abs(st) / max(s, 1e-5f), .02f); float mu = min(1.f / (dT * ts), 14.f); float big = max(dT, ts); 
            f3 col; float k1 = P->foc / dT, k2 = P->foc / ts;
            if (side > 0) { f3 e = env3(A, ew, eh, d); e = e * (.25f + 1.4f * max(e.x, max(e.y, e.z))); col = e * P->nebA + (stars(d, e1, e2, k1, k2, 26.f, 3, .60f, mu, 0) + stars(d, e1, e2, k1, k2, 74.f, 5, .75f, mu, 0) * .50f + stars(d, e1, e2, k1, k2, 190.f, 9, .85f, mu, 0) * .22f) * P->starA; }
            else {
                f3 e = env3(B, ew, eh, d); e = e * pow(1.55f * max(e.x, max(e.y, e.z)) + .03f, .95f); col = e * P->nebB + (stars(d, e1, e2, k1, k2, 30.f, 13, .75f, mu, .18f) + stars(d, e1, e2, k1, k2, 84.f, 15, .9f, mu, .12f) * .6f + stars(d, e1, e2, k1, k2, 205.f, 19, .95f, mu, .05f) * .32f) * P->starB; thr += w1;
                float ca = dot(d, SD); float an = acos(clamp(ca, -1.f, 1.f)); float q = an / P->sunR; col = col + SC * (P->sunB * (smooth(1.04f, .96f, q) + .022f * exp(-q * .42f) + .0013f * exp(-q * .085f) + .00004f * exp(-q * .022f)));
            }
            float bi = abs(rcam * s - 1.f) + (c > 0 ? 0.f : 9.f); float rim = exp(-bi * 115.f) + .10f * exp(-bi * 13.f); col = col + U3(.30f, .55f, 1.0f) * (P->edge * rim); acc = acc + col * w1;
        }
        int o = (y * W + x) * 3; put3(out, o, acc);
        #pragma ignore warning(perf)
        mask[y * W + x] = thr;
    }
}
// 等经纬星云图：mode 0 = 太阳系一侧（稀疏冷清） 1 = 天鹅座一侧（尘带、红色氢云、蓝白星云）
export void nebula(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, uniform int mode) {
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        uniform float la = PI * (y + .5f) / H; float lo = 2 * PI * ((x + .5f) / W - .5f); f3 p = F3(sin(la) * cos(lo), sin(la) * sin(lo), cos(la)); uniform float s = mode ? 11.f : 3.f;
        float w1 = fbm(p * 1.6f + s, 6, .55f), w2 = fbm(p * 1.6f + s + 9.f, 6, .55f); float w3 = fbm(p * 4.6f + F3(w1, w2, w1) * 1.6f + s, 7, .58f); f3 q = p + F3(w1, w2, w3) * .34f;
        float lat = p.z * (mode ? .80f : 1.f) + (mode ? .30f : .10f) * p.x + (mode ? -.22f : .30f) * p.y + .14f * w1; float cl = fbm(q * 4.2f + s, 9, .60f), r1 = ridged(q * 2.6f + .5f * w3 + s, 9, .60f), r2 = ridged(q * 7.5f + 1.3f * w3 + s * 2, 8, .62f);
        float bw = mode ? .34f : .16f; float band = exp(-lat * lat / (bw * bw)); float dens = band * max(.04f, .62f + 1.3f * cl); float ext = band * (3.0f * smooth(.45f, 1.0f, r1) + 1.8f * smooth(.5f, 1.05f, r2) + 1.6f * exp(-lat * lat / (.05f * .05f)) * sat(.6f + 2.f * w3)); f3 T = F3(exp(-ext * .8f), exp(-ext * 1.15f), exp(-ext * 1.6f));
        f3 c = mix3(U3(.46f, .66f, 1.0f), U3(1.0f, .74f, .48f), sat(.55f + 1.3f * cl - (mode ? .30f : 0.f))) * dens * T;
        if (mode) { float h = fbm(q * 2.3f + 31.f, 8, .56f), g = fbm(q * 3.1f + 47.f, 8, .58f); c = c + U3(1.0f, .13f, .20f) * (smooth(.08f, .50f, h + .18f * w3) * (.35f + band) * .55f * T.x) + U3(.10f, .48f, .62f) * (smooth(.16f, .55f, g + .15f * w3) * (.25f + band) * .42f) + U3(.22f, .40f, .95f) * (.10f * sat(.5f + w1 * 1.5f)); }
        int o = (y * W + x) * 3; put3(out, o, c);
    }
}
// 彼侧天空（天津四一侧）的普通透视视图：星云 + 恒星 + 天津四；供舰队、跃迁镜头使用
export void envsky(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform Worm * uniform P, const uniform float B[], uniform int ew, uniform int eh) {
    uniform f3 R = {P->r[0], P->r[1], P->r[2]}, D = {P->d[0], P->d[1], P->d[2]}, F = {P->f[0], P->f[1], P->f[2]}, SD = {P->sdir[0], P->sdir[1], P->sdir[2]}, SC = {P->scol[0], P->scol[1], P->scol[2]};
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        f3 d = norm(R * ((x + .5f - P->cx) / P->foc) + D * ((y + .5f - P->cy) / P->foc) + F); f3 e = env3(B, ew, eh, d); e = e * pow(1.55f * max(e.x, max(e.y, e.z)) + .03f, .95f); f3 r = norm(R - d * dot(R, d)); f3 q = cross(d, r);
        f3 col = e * P->nebB + (stars(d, r, q, P->foc, P->foc, 30.f, 13, .75f, 1, .18f) + stars(d, r, q, P->foc, P->foc, 84.f, 15, .9f, 1, .12f) * .6f + stars(d, r, q, P->foc, P->foc, 205.f, 19, .95f, 1, .05f) * .32f) * P->starB;
        float a = acos(clamp(dot(d, SD), -1.f, 1.f)) / P->sunR; col = col + SC * (P->sunB * (smooth(1.04f, .96f, a) + .022f * exp(-a * .42f) + .0013f * exp(-a * .085f) + .00004f * exp(-a * .022f))); int o = (y * W + x) * 3; put3(out, o, col);
    }
}
