// 联合星夜面：从百米到四千公里连续缩放的雪原。坐标以"第一盏灯"为原点（km），行星球心在 (0,0,-Rp)
#include "common.isph"
struct CityP { float pos[3], r[3], d[3], f[3]; float foc, cx, cy, Rp; float moon[3], moonc[3], amb[3]; float glowk, air, cloud, t; };
// 高度噪声的梯度：只取与像素足迹相称的频段，因此任何尺度都清晰且不闪烁
inline void relief(float x, float y, float fp, uniform float kmax, varying float &gx, varying float &gy, varying float &h) {
    gx = 0; gy = 0; h = 0; float w = 1; float lx = 0, ly = 0; float mt = smooth(-.10f, .26f, fbm(F3(x / 640 + 5.f, y / 640, 1.5f), 4, .55f)) * smooth(9.f, 90.f, sqrt(x * x + y * y)) ;      // 山区遮罩：城市所在处是平原
    for (uniform int i = 0; i < 26; i++) {
        uniform float L = 2600.f / (1 << min(i, 20)) / (i > 20 ? (float)(1 << (i - 20)) : 1.f);
        float a = smooth(2.0f, 5.f, L / fp) * (i < 3 ? 1.f : smooth(900.f, 240.f, L / fp)); if (all(a <= 0.f)) continue;
        uniform float s = 1.f / L; f3 p = F3(x * s + 13.7f * i + lx, y * s - 7.3f * i + ly, 3.1f * i); uniform float e = .02f; float n = gnoise(p), nx = gnoise(p + F3(e, 0, 0)), ny = gnoise(p + F3(0, e, 0)); 
        float am = i < 4 ? .10f : ((.085f + .30f * mt) * (.35f + 1.3f * w)); if (i >= 2 && i < 12 && (i & 1)) { n = .5f - abs(n) * 1.4f; nx = .5f - abs(nx) * 1.4f; ny = .5f - abs(ny) * 1.4f; }
        gx += a * am * (nx - n) / e; gy += a * am * (ny - n) / e; if (i < 5) { h += (i < 3 ? 1.f : .5f) * n; } w = sat(.55f + .9f * h + .5f * n); lx += .15f * n; ly += .12f * nx;
    }
}
export void ground(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform CityP * uniform P, const uniform float G[], uniform int gw, uniform int gh, uniform float mask[], uniform int aa) {
    uniform f3 R = {P->r[0], P->r[1], P->r[2]}, D = {P->d[0], P->d[1], P->d[2]}, F = {P->f[0], P->f[1], P->f[2]}, C = {P->pos[0], P->pos[1], P->pos[2]}, M = {P->moon[0], P->moon[1], P->moon[2]}, MC = {P->moonc[0], P->moonc[1], P->moonc[2]}, AM = {P->amb[0], P->amb[1], P->amb[2]}; uniform float Rp = P->Rp; uniform float w1 = 1.f / (aa * aa); uniform float alt = C.z + (C.x * C.x + C.y * C.y) / (2 * Rp);
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        f3 acc = U3(0, 0, 0); float cov = 0;
        for (uniform int sy = 0; sy < aa; sy++) for (uniform int sx = 0; sx < aa; sx++) {
            float X = x + (sx + .5f) / aa, Y = y + (sy + .5f) / aa; f3 v = norm(R * ((X - P->cx) / P->foc) + D * ((Y - P->cy) / P->foc) + F); float b = dot(v, C) + Rp * v.z; float c = dot(C, C) + 2 * Rp * C.z; float disc = b * b - c; f3 col = U3(0, 0, 0);
            float hm = b > 0 ? sqrt(c + Rp * Rp) - Rp : sqrt(max(c + Rp * Rp - b * b, 0.f)) - Rp;                                            // 视线离地最近高度
            if (b < 0 && disc > 0) {
                float tt = c / (-b + sqrt(disc)); f3 p = C + v * tt; f3 up = norm(F3(p.x, p.y, p.z + Rp)); float ci = max(-dot(v, up), .02f); float fp = tt / P->foc / sqrt(ci) * .8f; float gx, gy, h; relief(p.x, p.y, fp, 0, gx, gy, h);
                float ice = smooth(.02f, -.10f, h + .25f * gnoise(F3(p.x / 90, p.y / 90, 4.f))) * smooth(3.f, 60.f, tt); float br = 1 - .82f * ice; gx *= br; gy *= br; f3 n = norm(up + F3(-gx, -gy, 0)); float sl = sqrt(gx * gx + gy * gy);
                float rock = smooth(.62f, 1.05f, sl) * (1 - ice); f3 al = mix3(mix3(U3(.84f, .88f, .93f), U3(.20f, .28f, .38f), ice), U3(.060f, .065f, .075f), rock * .85f);
                float cr = ridged(F3(p.x / 38 + gx * .1f, p.y / 38, 2.f), 6, .6f); al = al * (1 + ice * 1.2f * smooth(.80f, 1.0f, cr));
                float nl = max(dot(n, M), 0.f); f3 L = MC * nl + AM * (.5f + .5f * dot(n, up)); 
                f3 g = tex3(G, gw, gh, X / W, Y / H); L = L + g * (P->glowk * (.55f + .45f * dot(n, up)) * (.7f + .6f * nl)); col = al * L;
                if (P->cloud > 0) { f3 q = F3(p.x / 520 + P->t * .004f, p.y / 520, 7.f); float w = fbm(q * .7f, 5, .55f); float wz = fbm(q * .7f + 9.f, 5, .55f); float cl = fbm(F3(q.x * 1.1f + 2.6f * w, q.y * 1.9f + 2.6f * wz, 3.f), 10, .60f); float a = P->cloud * smooth(-.02f, .40f, cl) * (.35f + .65f * smooth(250.f, 1100.f, sqrt(p.x * p.x + p.y * p.y))); col = col * (1 - a) + (MC * (1.5f * max(dot(up, M), 0.f) + .28f) + AM * 1.6f + g * (P->glowk * .9f)) * (a * .95f); }
                float am = min(1 / ci, 18.f) * sat(alt / 9.f); float ex = exp(-P->air * am * .35f); col = col * ex + (AM * 1.2f + MC * .22f + U3(.004f, .010f, .022f)) * (1 - ex); float d2 = 1 - exp(-tt / (6.f + 90 * alt)); col = col + U3(.004f, .008f, .017f) * (d2 * (1 - sat(alt / 9.f))); cov += w1;
            } 
            // 大气边缘：下缘亮蓝、上缘一线绿色气辉
            float hk = max(hm, 0.f); float lim = (b < 0 && disc > 0) ? exp(-(disc / Rp / 14.f)) : exp(-hk / 13.f); float up2 = sat(alt / 30.f); col = col + (U3(.045f, .125f, .30f) * lim * .50f + U3(.09f, .20f, .15f) * (.035f * exp(-pow((hk - 92) / 13.f, 2.f) * .5f) * ((b < 0 && disc > 0) ? 0.f : 1.f)) + U3(.02f, .05f, .12f) * (.30f * exp(-hk / 42.f)) * ((b < 0 && disc > 0) ? 0.f : 1.f)) * (P->air * up2);
            acc = acc + col * w1;
        }
        int o = (y * W + x) * 3; put3(out, o, acc);
        #pragma ignore warning(perf)
        mask[y * W + x] = cov;
    }
}
