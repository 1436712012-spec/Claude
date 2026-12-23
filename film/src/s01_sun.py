"""镜头 01：太阳。全黑里只有一粒光；视野拉开，它被两百万颗星淹没。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C
from core import *; import look
ANG, OFF, SEED = -.30, -.02, 4.0
def stars(n=2_600_000, seed=3):
    r = np.random.default_rng(seed); out = []; got = 0
    while got < n:
        k = 3_000_000; uv = np.stack([r.uniform(-1.35, 1.35, k), r.uniform(-.75, .75, k)], -1).astype(np.float32); vis = np.empty(k, np.float32)
        lib('space').mw_eval(uv.ctypes.data_as(C.c_void_p), vis.ctypes.data_as(C.c_void_p), k, C.c_float(ANG), C.c_float(OFF), C.c_float(SEED))
        uv = uv[r.random(k) < np.clip(vis / 1.5, 0, 1) + .010]; out.append(uv); got += len(uv)
    uv = np.concatenate(out)[:n]; f = .0062 * r.random(n) ** (-1 / 1.22); f = np.minimum(f, 34)
    T = np.where(r.random(n) < .62, r.normal(5200, 1100, n), r.normal(9500, 2600, n)); return uv, f.astype(np.float32), bbody(np.clip(T, 2900, 22000))
UV, FL, COL = stars()
KEEP = np.hypot(UV[:, 0], UV[:, 1] / 1) > .012; UV, FL, COL = UV[KEEP], FL[KEEP], COL[KEEP]     # 太阳周围留一点空
def render(t):
    """t: 秒。0-5 孤星；5-10 群星涌现；之后缓慢漂移"""
    z = 1.55 - .55 * ease((t - 1.0) / 11.5); rot = .035 * (t - 6) / 6; img = frame()
    adapt = ss(4.6, 10.2, t)                                    # 眼睛适应黑暗：先亮星，后暗星，最后银河
    if adapt > 0:
        rows('space', 'milkyway', img, P(z, 0, 0, ANG, OFF, SEED, .40 * ss(.35, 1, adapt) ** 1.6, rot))
        c, s = np.cos(rot), np.sin(rot); x = UV[:, 0] * c + UV[:, 1] * s; y = -UV[:, 0] * s + UV[:, 1] * c
        th = 10 ** (1.5 * (1 - adapt) - 1.7) * 1.6 * (1 - ss(8.2, 12.6, t)); g = 1 / (1 + (th / FL) ** 2.2)          # 阈值一路降到零，最暗的星最后浮出来
        splat(img, np.stack([W / 2 + x * z * W / 2, H / 2 + y * z * W / 2], -1), COL * (FL * g * min(1, adapt * 3))[:, None] * 1.25, .62 + .10 * np.log1p(FL))
    b = ss(.6, 2.4, t) * (3.4 - 2.55 * adapt)                    # 太阳本身亮度几乎不变，只是周围太亮了
    splat(img, np.array([[W / 2, H / 2]]), np.array([[1.0, .90, .74]]) * b * 3.2, .85); return img
GRADE = dict(exp=1.0, bloom=.13, halo=.05, grain=.026, vig=.5, streak=.012)
def still(t, fi): return look.finish(render(t), fi, **GRADE)
if __name__ == '__main__':
    import time
    for t in map(float, sys.argv[2:]):
        a = time.time(); im = render(t); look.save(f'{sys.argv[1]}/s01_{t:05.2f}.png', look.finish(im, int(t * 24), **GRADE)); print(t, round(time.time() - a, 2), 's', im.max(), im.mean())
