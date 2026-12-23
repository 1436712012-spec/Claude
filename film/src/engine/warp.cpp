// 深度重投影：一张带深度的静帧 -> 相机移动后的新视角。先前向投深度，再反向取色；露出的背景沿极线方向从背景一侧补。
#include <cmath>
#include <vector>
#include <algorithm>
#include <cstring>
extern "C" {
// 前向投深度（单线程片段：按源行分带，每带写自己的缓冲，最后取 min）
void zsplat(const float* z, int w, int h, int y0, int y1, const float* M, float f, float cx, float cy, float fo, float ox, float oy, int W, int H, float* zb) {
    for (int y = y0; y < y1; y++) for (int x = 0; x < w; x++) {
        float d = z[(long)y * w + x]; float X = (x + .5f - cx) / f * d, Y = (y + .5f - cy) / f * d;
        float a = M[0]*X + M[1]*Y + M[2]*d + M[3], b = M[4]*X + M[5]*Y + M[6]*d + M[7], c = M[8]*X + M[9]*Y + M[10]*d + M[11]; if (c < 1e-3f) continue;
        float u = a / c * fo + ox - .5f, v = b / c * fo + oy - .5f; float s = std::max(fo / f * d / c, .5f) * .5f + .30f;
        int u0 = std::max((int)std::ceil(u - s), 0), u1 = std::min((int)std::floor(u + s), W - 1), v0 = std::max((int)std::ceil(v - s), 0), v1 = std::min((int)std::floor(v + s), H - 1);
        for (int j = v0; j <= v1; j++) for (int i = u0; i <= u1; i++) { float& q = zb[(long)j * W + i]; if (c < q) q = c; }
    }
}
// 空洞用周围最远的深度（背景）填
void zfill(float* zb, int W, int H) {
    std::vector<float> t(zb, zb + (long)W * H);
    for (int it = 0; it < 24; it++) {
        bool any = false;
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { long o = (long)y * W + x; if (zb[o] < 1e8f) continue; float m = 0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int a = x + i, b = y + j; if (a < 0 || b < 0 || a >= W || b >= H) continue; float q = zb[(long)b * W + a]; if (q < 1e8f) m = std::max(m, q); }
            if (m > 0) { t[o] = m; any = true; } }
        std::memcpy(zb, t.data(), sizeof(float) * (long)W * H); if (!any) break;
    }
}
static inline void cubic(float t, float* w) { float t2 = t*t, t3 = t2*t; w[0] = -.5f*t3 + t2 - .5f*t; w[1] = 1.5f*t3 - 2.5f*t2 + 1; w[2] = -1.5f*t3 + 2*t2 + .5f*t; w[3] = .5f*t3 - .5f*t2; }
// img: h*w*4；Mi: 新相机 -> 旧相机
void resample(const float* img, const float* bgd, const float* z, int w, int h, const float* zb, int W, int H, int y0, int y1, const float* Mi, float f, float cx, float cy, float fo, float ox, float oy, float* out, float* ok1) {
    for (int y = y0; y < y1; y++) for (int x = 0; x < W; x++) {
        float c = zb[(long)y * W + x]; if (c > 1e8f) c = 6e4f; float X = (x + .5f - ox) / fo * c, Y = (y + .5f - oy) / fo * c;
        float a = Mi[0]*X + Mi[1]*Y + Mi[2]*c + Mi[3], b = Mi[4]*X + Mi[5]*Y + Mi[6]*c + Mi[7], d = Mi[8]*X + Mi[9]*Y + Mi[10]*c + Mi[11]; float u = a / d * f + cx - .5f, v = b / d * f + cy - .5f;
        // 遮挡检查：若源位置被近物挡住，沿"无视差位置 -> 当前位置"的反方向走到背景为止
        const float* src = img; float vd = (u > .5f && v > .5f && u < w - 1.5f && v < h - 1.5f) ? 1.f : 0.f; int iu = std::min(std::max((int)std::lround(u), 0), w - 1), iv = std::min(std::max((int)std::lround(v), 0), h - 1);
        if (z[(long)iv * w + iu] < d * .90f) {
            float ui = (Mi[0]*X + Mi[1]*Y + Mi[2]*c) / (Mi[8]*X + Mi[9]*Y + Mi[10]*c) * f + cx - .5f, vi = (Mi[4]*X + Mi[5]*Y + Mi[6]*c) / (Mi[8]*X + Mi[9]*Y + Mi[10]*c) * f + cy - .5f; float eu = u - ui, ev = v - vi, l = std::sqrt(eu*eu + ev*ev); if (l < 1e-4f) { eu = 1; ev = 0; l = 1; } eu /= l; ev /= l; bool ok = false;
            for (int k = 1; k < 90 && !ok; k++) for (int sg = -1; sg <= 1; sg += 2) { int p = (int)std::lround(u + sg * k * eu), q = (int)std::lround(v + sg * k * ev); if (p < 1 || q < 1 || p >= w - 1 || q >= h - 1) continue; if (z[(long)q * w + p] >= d * .90f) { float m = 2.f * k + 1.5f; int p2 = (int)std::lround(u + sg * m * eu), q2 = (int)std::lround(v + sg * m * ev); if (p2 < 1 || q2 < 1 || p2 >= w - 1 || q2 >= h - 1 || z[(long)q2 * w + p2] < d * .90f) m = k + 1.5f; u += sg * m * eu; v += sg * m * ev; ok = true; break; } }
            src = bgd; vd = 0.f;
        }
        u = std::min(std::max(u, 1.f), w - 2.001f); v = std::min(std::max(v, 1.f), h - 2.001f); int i = (int)u, j = (int)v; i = std::min(std::max(i, 1), w - 3); j = std::min(std::max(j, 1), h - 3); float wx[4], wy[4]; cubic(u - i, wx); cubic(v - j, wy); float r[4] = {0, 0, 0, 0}, mn[4], mx[4];
        for (int k = 0; k < 4; k++) { mn[k] = 1e30f; mx[k] = -1e30f; }
        for (int n = 0; n < 4; n++) for (int m = 0; m < 4; m++) { const float* p = src + ((long)(j + n - 1) * w + i + m - 1) * 4; float q = wy[n] * wx[m]; for (int k = 0; k < 4; k++) { r[k] += q * p[k]; if ((n == 1 || n == 2) && (m == 1 || m == 2)) { mn[k] = std::min(mn[k], p[k]); mx[k] = std::max(mx[k], p[k]); } } }
        if (ok1) ok1[(long)y * W + x] = vd;
        float* o = out + ((long)y * W + x) * 4; for (int k = 0; k < 4; k++) o[k] = std::min(std::max(r[k], mn[k] * .92f), mx[k] * 1.08f + 1e-6f);
    }
}
}
