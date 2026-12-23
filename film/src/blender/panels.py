"""装甲板贴图：递归细分矩形，三级尺度，生成高度/明度/粗糙/舷窗四通道，可无缝平铺。"""
import numpy as np, cv2, os
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cache')
def make(name='panel', N=2048, seed=1, big=(120, 360), density=.62, win=.010):
    p = [f'{CACHE}/{name}_{k}.png' for k in ('data', 'win')]
    if all(map(os.path.exists, p)): return p
    r = np.random.default_rng(seed); h = np.full((N, N), .5, np.float32); a = np.full((N, N), .5, np.float32); g = np.full((N, N), .5, np.float32); w = np.zeros((N, N), np.float32)
    def split(x, y, sx, sy, lo, hi, out):
        lim = r.uniform(lo, hi)
        if (sx <= lim and sy <= lim) or max(sx, sy) < lo * 1.3: out.append((x, y, sx, sy)); return
        t = r.choice([.25, .33, .5, .5, .66, .75])
        if sx * r.uniform(.6, 1.6) > sy: k = max(4, int(sx * t)); split(x, y, k, sy, lo, hi, out); split(x + k, y, sx - k, sy, lo, hi, out)
        else: k = max(4, int(sy * t)); split(x, y, sx, k, lo, hi, out); split(x, y + k, sx, sy - k, lo, hi, out)
    def plate(x, y, sx, sy, dh, da, line, dk):
        s = np.s_[y:y + sy, x:x + sx]; h[s] += dh; a[s] += da; g[s] += r.uniform(-.12, .12)
        for q in (np.s_[y:y + line, x:x + sx], np.s_[y:y + sy, x:x + line]): h[q] -= dk; a[q] -= dk * .9
        q = np.s_[y + line:y + line + 1, x + line:x + sx]; a[q] += .10                                    # 板边高光磨损
    A = []; split(0, 0, N, N, *big, A)
    for x, y, sx, sy in A:
        plate(x, y, sx, sy, r.normal(0, .07), r.normal(0, .10), 3, .30); u = r.random()
        if u < density:
            B = []; split(x + 5, y + 5, max(sx - 8, 5), max(sy - 8, 5), 22, 74, B)
            for X, Y, SX, SY in B:
                if SX < 6 or SY < 6: continue
                plate(X, Y, SX, SY, r.normal(0, .055), r.normal(0, .06), 1, .20); v = r.random()
                if v < .22:
                    C = []; split(X + 2, Y + 2, max(SX - 3, 4), max(SY - 3, 4), 5, 15, C)
                    for q in C:
                        if q[2] > 2 and q[3] > 2: plate(*q, r.choice([-.1, .08, .16, .24]), r.normal(0, .08), 1, .12)
                elif v < .32 and min(SX, SY) > 14:                                                         # 百叶
                    if SX > SY: h[Y + 3:Y + SY - 3, X + 3:X + SX - 3] -= (np.arange(SX - 6) % 5 < 2) * .22; a[Y + 3:Y + SY - 3, X + 3:X + SX - 3] -= (np.arange(SX - 6) % 5 < 2) * .25
                    else: h[Y + 3:Y + SY - 3, X + 3:X + SX - 3] -= ((np.arange(SY - 6) % 5 < 2) * .22)[:, None]; a[Y + 3:Y + SY - 3, X + 3:X + SX - 3] -= ((np.arange(SY - 6) % 5 < 2) * .25)[:, None]
                elif v < .40 and SX > 20:                                                                  # 舷窗排
                    for Y2 in range(Y + 4, Y + SY - 4, r.integers(7, 12)):
                        for X2 in range(X + 4, X + SX - 5, 6):
                            if r.random() < .62: w[Y2:Y2 + 2, X2:X2 + 3] = r.uniform(.25, 1)
    for _ in range(90):                                                     # 管线
        y, x, L = r.integers(N), r.integers(N), r.integers(80, 700); k = r.integers(1, 4)
        for j in range(k):
            if r.random() < .5: h[(y + 5 * j) % N, x:x + L] += .3; h[(y + 5 * j + 1) % N, x:x + L] += .2
            else: h[x:x + L, (y + 5 * j) % N] += .3; h[x:x + L, (y + 5 * j + 1) % N] += .2
    n = lambda s: (lambda q: q / q.std())(cv2.GaussianBlur(np.pad(r.normal(0, 1, (N, N)).astype(np.float32), 200, mode='wrap'), (0, 0), s)[200:-200, 200:-200]); grime = n(38) * .5 + n(9) * .35 + n(2) * .2
    a = a + .055 * grime; g = g + .10 * grime; h = cv2.GaussianBlur(h, (0, 0), .55)
    cv2.imwrite(p[0], (np.clip(np.stack([g, a, h], -1), 0, 1) * 65535).astype(np.uint16)); cv2.imwrite(p[1], (np.clip(w, 0, 1) * 255).astype(np.uint8)); return p
if __name__ == '__main__': make(); print('ok')
