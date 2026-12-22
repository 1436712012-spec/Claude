"""镜头 13：一盏灯 → 一座村 → 一座城 → 一个大陆 → 一颗星。每一级都是一朵菊，花心是上一级的整朵花。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C, cv2
from core import *; from core import _arg; import look, unity
DUR = 10.0; RP = 6200.; F3_ = C.c_float * 3; GA = 2.399963
class CP(C.Structure): _fields_ = [(k, F3_) for k in ('pos', 'r', 'd', 'f')] + [(k, C.c_float) for k in ('foc', 'cx', 'cy', 'Rp')] + [(k, F3_) for k in ('moon', 'moonc', 'amb')] + [(k, C.c_float) for k in ('glowk', 'air', 'cloud', 't')]
LV = np.array([.055, .62, 7.6, 98., 1250.])                                       # 五级花的半径 (km)
S0, S1 = .20, 4700.
def prog(t): x = np.clip(t / 9.7, 0, 1); a = x * x * (3 - 2 * x); return .30 * x + .70 * a if x > 0 else 0.
def dist(t): k = max(prog(t) - .015, 0) / .985; return float(np.exp(np.log(S0) * (1 - k) + np.log(S1) * k))
def camera(t):
    s = dist(t); u = t / DUR; el = np.radians(lerp(40, 33, ss(.55, 1., u)) + 16 * np.sin(np.pi * np.clip(u * 1.15, 0, 1))); az = np.radians(lerp(-70, 24, ease(.08 + .92 * u))); g = np.array([np.sin(az), -np.cos(az), 0]); pos = s * (np.cos(el) * g + np.sin(el) * np.array([0, 0, 1.]))
    tg = -g * s * lerp(.02, .085, ss(.5, 1., u)); tg[2] = 0; return Cam(pos, tg, fov=50, roll=lerp(-.05, .02, u)), s, g
def petal(u, w): return w * np.sin(np.pi * np.clip(u, 0, 1) ** .80) ** .62 * (1 - .30 * u)
def flower(k, seed, n=64000):
    """一级菊城：返回 xy(单位半径), 出生时刻 0..1, 亮度, 颜色, 流动参数"""
    r = np.random.default_rng(seed); rings = [(.070, .25, 8, .36), (.11, .37, 13, .26), (.17, .51, 13, .27), (.25, .67, 21, .185), (.33, .83, 21, .20), (.42, 1.0, 34, .135)]; X, B, I, Q, V = [], [], [], [], []; done = []; tot = sum(m * (b - a) for a, b, m, w in rings); rot0 = r.uniform(0, 6.28)
    for j, (a, b, m, w) in enumerate(rings):
        for i in range(m):
            th = rot0 + j * GA + i * 2 * np.pi / m + r.normal(0, .015); L = (b - a) * r.uniform(.94, 1.05); ww = w * L * r.uniform(.92, 1.08) * (1.15 if j else 1.3); bend = r.normal(.10, .05); N = int(n * (b - a) / tot); kind = r.random(N); u = r.random(N) ** .85; sd = np.where(r.random(N) < .5, -1., 1.)
            v = np.where(kind < .24, sd * 1.0 + r.normal(0, .018, N), np.where(kind < .33, r.normal(0, .022, N), 0.)); ve = (kind >= .33) & (kind < .46); c = np.floor(r.random(N) * 9) / 9 * .85 + .04; z = r.random(N); u = np.where(ve, np.clip(c + .16 * z ** .8, 0, 1), u); v = np.where(ve, sd * z * .96, v)
            sc = kind >= .46; g1 = r.random(N) < .55; ng = 34; v = np.where(sc, np.where(g1, (np.floor(r.random(N) * 15) + .5) / 7.5 - 1 + r.normal(0, .008, N), r.uniform(-1, 1, N)), v); u = np.where(sc & ~g1, (np.floor(u * ng) + .5) / ng + r.normal(0, .002, N), u)                  # 街区网格
            pw = petal(u, ww); x = a + L * u; y = v * pw + bend * L * u ** 2; q = np.stack([x * np.cos(th) - y * np.sin(th), x * np.sin(th) + y * np.cos(th)], -1); keep = np.ones(N, bool)
            for (a2, L2, w2, th2, b2, j2) in done:
                if j2 >= j: continue
                xx = q[:, 0] * np.cos(th2) + q[:, 1] * np.sin(th2); yy = -q[:, 0] * np.sin(th2) + q[:, 1] * np.cos(th2); uu = (xx - a2) / L2; keep &= ~((uu > 0) & (uu < 1) & (np.abs(yy - b2 * L2 * uu ** 2) < petal(uu, w2) * 1.05))
            X.append(q[keep]); B.append(((a + L * u) * .80 + .16 * ((i * .618) % 1))[keep]); blk = np.sin(u * 23 + i * 3.1 + j) * np.sin(v * 5.3 + i * 1.7) > -.35; lum = np.where(kind < .24, 1.0, np.where(kind < .33, 1.25, np.where(ve, .60, .26 * (.25 + .75 * blk) * (1.25 - .7 * u)))) * r.lognormal(0, .75, N); I.append(lum[keep]); V.append(np.zeros(keep.sum())); done.append((a, L, ww, th, bend, j))
    X, B, I, V = map(np.concatenate, (X, B, I, V))
    X = X + .012 * np.stack([np.sin(X[:, 1] * 19 + seed), np.sin(X[:, 0] * 23 + seed * 2)], -1); hue = r.random(len(X)); col = np.where(hue[:, None] < .72, np.array([1.0, .50, .135]), np.where(hue[:, None] < .93, np.array([1.0, .70, .34]), np.array([.72, .84, 1.0]))); return X.astype(np.float32), (B / B.max()).astype(np.float32), (I / I.mean()).astype(np.float32), col.astype(np.float32), V.astype(np.float32), len(X)
_F = []
def flowers():
    if not _F:
        for k in range(5): _F.append(flower(k, 40 + k, 90000 + 45000 * k))
    return _F
_ts = np.linspace(0, DUR, 2001); _ds = np.array([dist(t) for t in _ts])
def born(k): return float(np.interp(np.log(LV[k] * (1.25 if k < 4 else 1.05)), np.log(_ds), _ts)) if LV[k] * 1.25 > S0 else .45
TB = [max(.55, born(0))] + [born(k) - .35 for k in range(1, 5)]
def lamps(t):
    """亮着的灯：给字幕计数器用"""
    x = np.interp(t, [0, TB[0], TB[1], TB[2], TB[3], TB[4], 9.3], [np.log10(1059), np.log10(1059), np.log10(7.8e3), np.log10(8.8e4), np.log10(3.1e6), np.log10(1.9e8), np.log10(2.64e9)]); return int(round(10 ** x))
_r = np.random.default_rng(8); SIS = []                                              # 姐妹城：同一颗星球上陆续开放的百花
for i in range(400):
    a, d, R = _r.uniform(0, 6.28), _r.uniform(1750, 5200), _r.uniform(130, 430)
    if all(np.hypot(d * np.cos(a) - q[0], d * np.sin(a) - q[1]) > (R + q[2]) * 1.5 for q in SIS): SIS.append((d * np.cos(a), d * np.sin(a), R, 7.5 + d / 5200 * 1.5 + _r.uniform(0, .4), len(SIS)))
def sphere_pt(c, xy):
    """以球面点 c(切平面坐标) 为中心的局部坐标 -> 三维"""
    d = np.hypot(*c); th = d / RP; e = np.array([c[0] / d, c[1] / d, 0]); up = np.array([0, 0, 1.]) * np.cos(th) + e * np.sin(th); t1 = e * np.cos(th) - np.array([0, 0, 1.]) * np.sin(th); t2 = np.cross(up, t1); r = np.sqrt((xy ** 2).sum(1)); w = np.sqrt(np.maximum(RP * RP - r * r, 1)); return (up * w[:, None] + t1 * xy[:, :1] + t2 * xy[:, 1:] - [0, 0, RP]).astype(np.float32)
def sisters(img, cam, t, glow):
    for (x, y, R, tb, i) in SIS:
        g = (t - tb) / 1.5
        if g <= 0: continue
        X, B, I, Cc, V, n = flowers()[i % 4]; st = 3 if R < 250 else 2; X, B, I, Cc = X[::st], B[::st], I[::st], Cc[::st]; age = (g - B) * 1.2; m = age > 0; p = sphere_pt((x, y), X[m] * R); q, z = cam.project(p); vis = ((cam.pos - p) * (p + [0, 0, RP])).sum(1) > 0; fx = (R / np.maximum(z, 1)) ** 2 * 1.3e6 * st / n * I[m] * ss(0, .1, age[m]) * (1 + 3 * np.exp(-age[m] / .13)) * vis; c = Cc[m] * fx[:, None].astype(np.float32); splat(img, q, c, .60); splat(glow, q / 4, c * .06, 1.2)
        L = np.linspace(0, 1, 260); L = L[L < g * 1.5]; pl = sphere_pt((x, y), np.zeros((1, 2)))[0] + np.array([0, 0, RP]); a = pl / RP; om = np.arccos(np.clip(a[2], -1, 1)); arc = (np.sin((1 - L) * om)[:, None] * np.array([0, 0, 1.]) + np.sin(L * om)[:, None] * a) / np.sin(om); arc = arc[(L * om * RP > 1150)]                      # 干线：细细的一串灯
        if len(arc): p = (arc * RP - [0, 0, RP]).astype(np.float32); q, z = cam.project(p); vis = ((cam.pos - p) * (p + [0, 0, RP])).sum(1) > 0; splat(img, q, np.array([[1.0, .62, .26]], np.float32) * (vis * .16)[:, None].astype(np.float32), .6)
def draw_lights(img, cam, s, t, glow):
    for k, (X, B, I, Cc, V, n) in enumerate(flowers()):
        g = (t - TB[k]) / (1.15 if k < 4 else 2.2); 
        if g <= 0: continue
        age = (g - B) * 1.2; on = ss(0, .10, age); fl = 1 + 3.2 * np.exp(-np.clip(age, 0, 9) / .13); m = on > 0; xy = X[m] * LV[k]; r2 = (xy ** 2).sum(1); p = np.stack([xy[:, 0], xy[:, 1], np.sqrt(np.maximum(RP * RP - r2, 1)) - RP], -1).astype(np.float32); q, z = cam.project(p); nrm = p + [0, 0, RP]; vis = ((cam.pos - p) * nrm).sum(1) > 0
        tw = 1 + .25 * np.sin(t * (6 + 5 * (B[m] * 97 % 1)) + B[m] * 900) * (I[m] < 1.2); fx = (LV[k] / np.maximum(z, 1e-4)) ** 2 * 9.5e5 / n * I[m] * (1 + 3.4 * float(ss(TB[k + 1] - .1, TB[k + 1] + 1.3, t)) if k < 4 else 1.) * on[m] * fl[m] * tw * vis; fx = np.minimum(fx, 60); c = Cc[m] * fx[:, None].astype(np.float32); sg = np.clip(.60 + .25 * np.log1p(fx * .3), .6, 1.6).astype(np.float32); splat(img, q, c, sg); splat(glow, q * (glow.shape[1] / img.shape[1]), c * .06, 1.2)
def render(t, aa=2, w=W, h=H):
    cam, s, g = camera(t); img = frame(); mask = np.zeros((H, W), np.float32); glow = np.zeros((H // 4, W // 4, 3), np.float32); L = frame(); draw_lights(L, cam, s, t, glow); sisters(L, cam, t, glow)
    p0, z0 = cam.project(np.array([[0, 0, 0.]])); one = float(np.clip(.25 / s, 0, 1)) ** 1.6                      # 第一盏灯
    for sg, e in ((1.6, 160.), (5., 160.), (16., 110.)): splat(L, p0, (AMBER * [1, 1.15, 1.3])[None] * e * one * (.9 + .1 * np.sin(t * 23)), sg)
    splat(glow, p0 / 4, AMBER[None] * 620. * one, 26. * (.2 / s) ** .5); gl = np.zeros_like(glow)
    for sg, a in ((3, .40), (9, .32), (28, .22)): gl += cv2.GaussianBlur(glow, (0, 0), sg) * a
    p = CP()
    for k in ('pos', 'r', 'd', 'f'): setattr(p, k, F3_(*getattr(cam, k)))
    p.foc, p.cx, p.cy, p.Rp = cam.foc, cam.cx, cam.cy, RP; m = -g * .55 + np.array([-g[1], g[0], 0]) * -.75 + [0, 0, .52]; m = m / np.linalg.norm(m); p.moon = F3_(*m); up = float(ss(1, 300, s)); p.moonc = F3_(*(np.array([.058, .080, .122]) * lerp(1.0, .72, up))); p.amb = F3_(*(np.array([.0060, .0092, .0160]) * lerp(1.0, .55, up))); p.glowk = 1.15; p.air = 1.; p.cloud = .70 * float(ss(120, 1800, s)); p.t = t
    G = np.ascontiguousarray(gl); rows('city', 'ground', img, C.byref(p), G, W // 4, H // 4, mask, aa, chunk=8)
    if mask.min() < 1:                                                            # 地平线以上：星野与带环巨行星
        S, _ = unity.sky(W, H, hor=2.0, top=(.0008, .0016, .0040), low=(.0010, .0020, .0046), stars=.8, planet=dict(cx=.80, cy=.02, R=.20, tilt=.42, ringt=.18, lit=.42), dx=-.03 * (t / DUR)); img += S * (1 - mask[..., None])
    return img + L + cv2.resize(gl, (W, H), interpolation=cv2.INTER_CUBIC) * .16
GRADE = dict(exp=1.65, bloom=.17, halo=.05, streak=.012, streak_col=(1., .7, .4), vig=.40, grain=.022, sat=1.34, con=1.24)
def still(t, fi):
    import shutter; k = .19 / 24; fl = shutter.ball_flow(camera(t)[0], camera(max(t - k, 0))[0], camera(t + k)[0], RP, W, H); return look.finish(shutter.smear(render(t), fl), fi, **GRADE)
if __name__ == '__main__':
    import time
    print('TB', np.round(TB, 2), [lamps(t) for t in range(11)])
    for a in sys.argv[2:]: q = time.time(); im = render(float(a), 1); print(a, 's=%.1f' % dist(float(a)), round(time.time() - q, 2), im.max(), im.mean(), flush=True); look.save(f'{sys.argv[1]}/s13_{a}.png', look.finish(im, 0, **GRADE))
