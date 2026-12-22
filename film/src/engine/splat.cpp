// 粒子投射：全片的"光点"都走这里。按行分带多线程，无锁。
#include <cmath>
#include <cstdint>
#include <algorithm>
extern "C" {
// xy: 像素坐标; rgb: 线性能量; s: 高斯 sigma(像素)
void splat2d(float* img, int W, int H, int y0, int y1, const float* xy, const float* rgb, const float* s, long n) {
    for (long i = 0; i < n; i++) {
        float x = xy[2*i], y = xy[2*i+1], sg = s[i];
        if (!(rgb[3*i] + rgb[3*i+1] + rgb[3*i+2] > 1e-7f)) continue;
        int R = std::min(1000, (int)std::ceil(sg * (sg > 8 ? 4.2f : 3.0f) + .5f));
        if (y + R < y0 || y - R >= y1 || x + R < 0 || x - R >= W || !(sg > 0)) continue;
        int ix = (int)std::floor(x), iy = (int)std::floor(y);
        float inv = .5f / (sg * sg), nrm = 1.f / (6.2831853f * sg * sg);
        float wx[2002]; float sx = 0;
        for (int k = -R; k <= R; k++) { float d = ix + k + .5f - x; wx[k+R] = std::exp(-d*d*inv); sx += wx[k+R]; }
        float sy = 0, wy[2002];
        for (int k = -R; k <= R; k++) { float d = iy + k + .5f - y; wy[k+R] = std::exp(-d*d*inv); sy += wy[k+R]; }
        (void)nrm; float k0 = 1.f / (sx * sy);
        for (int j = -R; j <= R; j++) {
            int py = iy + j; if (py < y0 || py >= y1) continue;
            float wj = wy[j+R] * k0; float* row = img + (long)py * W * 3;
            for (int k = -R; k <= R; k++) {
                int px = ix + k; if (px < 0 || px >= W) continue;
                float w = wj * wx[k+R]; row[3*px] += w*rgb[3*i]; row[3*px+1] += w*rgb[3*i+1]; row[3*px+2] += w*rgb[3*i+2];
            }
        }
    }
}
// 三维点 -> 像素。M: 3x4 相机矩阵(行优先, 右/下/前), f: 焦距(像素)。输出 xy 与深度
void project(const float* p, long a, long b, const float* M, float f, float cx, float cy, float* xy, float* z) {
    for (long i = a; i < b; i++) {
        float x = p[3*i], y = p[3*i+1], w = p[3*i+2];
        float X = M[0]*x + M[1]*y + M[2]*w + M[3], Y = M[4]*x + M[5]*y + M[6]*w + M[7], Z = M[8]*x + M[9]*y + M[10]*w + M[11];
        z[i] = Z; float iz = Z > 1e-6f ? f / Z : 0.f; xy[2*i] = Z > 1e-6f ? cx + X*iz : -1e6f; xy[2*i+1] = Z > 1e-6f ? cy + Y*iz : -1e6f;
    }
}
// 拖尾线段（引擎、跃迁、火花）：沿线均匀散布能量
void streaks(float* img, int W, int H, int y0, int y1, const float* a, const float* b, const float* rgb, const float* s, long n) {
    for (long i = 0; i < n; i++) {
        float x0 = a[2*i], yy0 = a[2*i+1], x1 = b[2*i], yy1 = b[2*i+1], sg = std::max(s[i], .35f);
        if (std::max(yy0, yy1) + 3*sg < y0 || std::min(yy0, yy1) - 3*sg >= y1) continue;
        if (std::max(x0, x1) < -50 || std::min(x0, x1) > W + 50) continue;
        float L = std::hypot(x1 - x0, yy1 - yy0); int m = std::min(6000, (int)(L / (sg * .8f)) + 1); float k = 1.f / m;
        for (int j = 0; j < m; j++) {
            float t = (j + .5f) * k, xy[2] = {x0 + (x1 - x0)*t, yy0 + (yy1 - yy0)*t}; float w = k * (0.25f + 1.5f*t*t); float c[3] = {rgb[3*i]*w, rgb[3*i+1]*w, rgb[3*i+2]*w};
            splat2d(img, W, H, y0, y1, xy, c, &sg, 1);
        }
    }
}
}
