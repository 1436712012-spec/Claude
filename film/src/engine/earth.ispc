#include "atmos.isph"
struct EP { // 与 python 端 ctypes 结构一一对应
    uniform float pos[3], r[3], d[3], f[3], foc, cx, cy; uniform float sun[3], sunc[3], moon[3], moonc[3];
    uniform float grow, light, cloud, ctime, airglow, fire, jx, jy; uniform int seed;
};
inline float clouds(f3 n, uniform float t, uniform float amt, const uniform float * uniform ct, uniform int cw, uniform int ch, float u, float v) {
    f3 w = F3(fbm(n * 3.1f + t * .21f, 4, .5f), fbm(n * 3.1f + 9.2f + t * .17f, 4, .5f), fbm(n * 3.1f + 17.f, 4, .5f));
    float base = tex1(ct, cw, ch, fractf(u + w.x * .010f + 1), v + w.y * .010f);
    f3 q = n + w * .085f; float d1 = fbm(q * 13.f + t * .3f, 7, .60f); float d2 = ridged(q * 34.f + w * 2.f, 6, .60f);
    float d3 = fbm(q * 5.2f + 3.f + t * .2f, 5, .55f); float c = base * .95f + d1 * .62f + d3 * .85f + (d2 - .5f) * .30f; return smooth(1.10f - amt, 1.72f - amt, c + .42f);
}
export void earth(uniform float out[], uniform int W, uniform int H, uniform int y0, uniform int y1, const uniform EP * uniform P, uniform float trans[],
                  const uniform float lut[], const uniform float land[], uniform int lw, uniform int lh, const uniform float night[], const uniform float birth[], const uniform float glow[], uniform int nw, uniform int nh,
                  const uniform float gland[], uniform int gw, uniform int gh, const uniform float gnight[], uniform int gnw, uniform int gnh, const uniform float ctex[], uniform int cw, uniform int ch) {
    uniform Atm A; A.Rt = 1.0165f; A.Hr = .001256f; A.Hm = .000190f; A.br[0] = 36.9f; A.br[1] = 86.0f; A.br[2] = 210.f; A.bm = 28.f; A.bo[0] = 4.14f; A.bo[1] = 11.98f; A.bo[2] = .54f; A.g = .78f;
    f3 ro = U3(P->pos[0], P->pos[1], P->pos[2]); f3 S = U3(P->sun[0], P->sun[1], P->sun[2]); f3 Sc = U3(P->sunc[0], P->sunc[1], P->sunc[2]); f3 M = U3(P->moon[0], P->moon[1], P->moon[2]); f3 Mc = U3(P->moonc[0], P->moonc[1], P->moonc[2]);
    for (uniform int y = y0; y < y1; y++) foreach (x = 0 ... W) {
        float px = (x + .5f + P->jx - P->cx) / P->foc; float py = (y + .5f + P->jy - P->cy) / P->foc;
        f3 rd = norm(U3(P->f[0], P->f[1], P->f[2]) + U3(P->r[0], P->r[1], P->r[2]) * px + U3(P->d[0], P->d[1], P->d[2]) * py);
        float a; float b; float ta; float tb; float jit = .5f; f3 c = U3(0, 0, 0); f3 T = U3(1, 1, 1);
        bool ha = hit_sphere(ro, rd, A.Rt, ta, tb); bool hp = hit_sphere(ro, rd, 1.f, a, b); hp = hp && a > 0;
        float bi = dot(ro, rd); float b2 = dot(ro, ro) - bi * bi; float tr = 1;
        if (hp) {
            f3 p = ro + rd * a; f3 n = norm(p); float lat = asin(clamp(n.z, -1.f, 1.f)) * (180 / PI); float lon = atan2(n.y, n.x) * (180 / PI);
            float u = (lon - 60.f) / 100.f; float v = (60.f - lat) / 72.f; float inw = smooth(0.f, .02f, u) * smooth(0.f, .02f, 1 - u) * smooth(0.f, .02f, v) * smooth(0.f, .02f, 1 - v);
            float gu = fractf(lon / 360.f + .5f); float gv = .5f - lat / 180.f;
            f3 al = tex3(gland, gw, gh, gu, gv); if (inw > 0) al = mix3(al, tex3(land, lw, lh, u, v), inw * .42f);
            float wat = smooth(.06f, .22f, al.z - al.x); al = al * al; float lum = dot(al, U3(.3f, .5f, .2f)); al = mix3(al, U3(lum, lum, lum), .25f) * U3(.62f, .56f, .46f);
            f3 oc = U3(.006f, .014f, .030f); f3 alb = mix3(al * .75f, oc, wat);
            f3 V_ = rd * -1.f; f3 hs = norm(S + V_); f3 hm = norm(M + V_);
            f3 ts = sun_T(lut, A, 1.0002f, dot(n, S)); f3 tm = sun_T(lut, A, 1.0002f, dot(n, M));
            float ns = max(dot(n, S), 0.f); float nm = max(dot(n, M), 0.f);
            f3 g = alb * (ts * Sc * ns + tm * Mc * nm) * .318f; float sp = pow(max(dot(n, hs), 0.f), 180.f) * 6.f; float sm = pow(max(dot(n, hm), 0.f), 34.f) * 2.6f;
            g = g + (ts * Sc * sp + tm * Mc * sm) * (wat * .045f);
            // 灯火：实测夜光 × 生长阈值
            float gnv = (75.f - lat) / 140.f; float nl = tex1(gnight, gnw, gnh, gu, gnv); float gl = nl * .4f; float bt = .55f;
            if (inw > 0) { nl = mixf(nl, tex1(night, nw, nh, u, v), inw); gl = mixf(gl, tex1(glow, nw / 4, nh / 4, u, v), inw); bt = mixf(bt, tex1(birth, nw / 2, nh / 2, u, v), inw); }
            float gr = P->grow; float on = smooth(bt - .01f, bt + .09f, gr); float warm = sat((gr - bt) * 1.8f);
            float tint = gnoise(n * 900.f) * .5f + .5f; f3 lc = mix3(U3(1.0f, .40f, .10f), mix3(U3(1.f, .60f, .26f), U3(1.f, .80f, .58f), tint), warm);
            float grain = .72f + .56f * (gnoise(n * 2600.f) * .5f + .5f);
            f3 li = lc * (nl * on * P->light * grain * smooth(.10f, -.16f, dot(n, S)));
            f3 gi = lc * (gl * smooth(bt - .05f, bt + .2f, gr) * P->light * smooth(.10f, -.16f, dot(n, S)));
            float cl = clouds(n, P->ctime, P->cloud, ctex, cw, ch, gu, gv); float cl2 = P->cloud > .02f ? clouds(norm(n + (M - n * dot(n, M)) * .004f + (S - n * dot(n, S)) * .004f), P->ctime, P->cloud, ctex, cw, ch, gu, gv) : 0.f;
            float shade = clamp(1.f - 1.35f * (cl2 - cl) - .30f * cl2, .22f, 1.6f);
            f3 cc = (ts * Sc * (ns * .9f + .02f) + tm * Mc * (nm * .85f + .04f)) * (.255f * shade) + gi * .16f;
            g = g * (1 - .55f * cl2) + li; g = mix3(g, cc, cl * .93f) + li * (cl * .10f);
            Scat q = scatter(lut, A, ro, rd, max(ta, 0.f), a, P->sun, P->sunc, P->moon, P->moonc, 16, jit); c = g * q.T + q.L; tr = 0;
            c = c + U3(.42f, .72f, .30f) * (P->airglow * .16f * shell(b2, true, .0145f, .0007f));
        } else if (ha) {
            Scat q = scatter(lut, A, ro, rd, max(ta, 0.f), tb, P->sun, P->sunc, P->moon, P->moonc, 28, jit); c = q.L; tr = q.T.y;
        }
        if (!hp) { // 气辉：绿线(95km) + 上层红晕(250km)
            c = c + U3(.46f, .74f, .30f) * (P->airglow * .34f * shell(b2, false, .0145f, .0007f)) + U3(.80f, .22f, .16f) * (P->airglow * .010f * shell(b2, false, .034f, .012f));
            // 日面
            float cs = dot(rd, S); if (Sc.x > .01f) c = c + Sc * T * (tr * 900.f * smooth(.999985f, .999992f, cs));
        }
        int o = (y * W + x) * 3;
        put3(out, o, c);
        trans[y * W + x] = tr;
    }
}
