"""镜头 24：我花开后。银河地图上百色帝国如百花盛开；金色秋菊自天津四绽放，花瓣所至，百花逐一熄灭。
画面替观众说出没说完的那半句诗。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C
from scipy.spatial import Delaunay
from core import *; from core import _arg; import look, flower
HOME = np.array([-.30, -.235])                                   # 天津四在银河里的位置：远离银心
def gal(xy):
    xy = np.ascontiguousarray(xy, np.float32); n = len(xy); d, a, u = (np.empty(n, np.float32) for _ in range(3)); lib('galaxy').gal_eval(_arg(xy), _arg(d), _arg(a), _arg(u), n); return d, a, u
def sample(n, r, p=1.0):
    out = []; got = 0
    while got < n:
        xy = r.uniform(-1.12, 1.12, (2_000_000, 2)).astype(np.float32); d, _, _ = gal(xy); xy = xy[r.random(len(xy)) < np.clip(d ** p / 1.1, 0, 1)]; out.append(xy); got += len(xy)
    return np.concatenate(out)[:n]
r = np.random.default_rng(24)
# --- 1. 银河本体 ---
N = 2_300_000; XY = sample(N, r); D, A, U = gal(XY); R = np.hypot(*XY.T); Z = r.normal(0, 1, N) * (.012 + .055 * np.exp(-(R / .13) ** 2)) * (1 + .4 * r.standard_normal(N))
P3 = np.column_stack([XY, Z]).astype(np.float32); core_ = np.exp(-(R / .20) ** 2)
T = lerp(r.normal(5200, 900, N), r.normal(4100, 500, N), core_); hot = r.random(N) < .55 * A * (1 - core_); T = np.where(hot, r.normal(12500, 3500, N), T)
GC = bbody(np.clip(T, 2800, 24000)) * (np.exp(-U * 1.25) * np.minimum(.32 * r.random(N) ** (-1 / 1.35), 22))[:, None]
hii = (r.random(N) < .010 * A) & (R > .15); GC[hii] = np.array([1.0, .20, .34]) * r.uniform(.6, 3.2, hii.sum())[:, None]; GC = (GC * .0115).astype(np.float32)
TW = 1536; _g = (np.stack(np.meshgrid(np.arange(TW), np.arange(TW)), -1).reshape(-1, 2) + .5) / TW * 2.4 - 1.2; _d, _a, _u = gal(_g); _r = np.hypot(*_g.T); _c = np.exp(-(_r / .16) ** 2)
_w = lerp(np.array([[.40, .60, 1.0]]), np.array([[1.0, .66, .34]]), np.clip(np.exp(-(_r / .34) ** 2) * 1.2 + .12, 0, 1)[:, None])
TEX = (_w * (_d ** 1.35 * .62 + _c * 2.4 + np.exp(-(_r / .045) ** 2) * 9)[:, None] * np.exp(-_u[:, None] * np.array([[1.5, 2.1, 2.9]]))).astype(np.float32).reshape(TW, TW, 3); TEX = np.ascontiguousarray(TEX)
# --- 2. 超空间航道 ---
node = []
for q in sample(60000, r, .75):
    if .07 < np.hypot(*q) < 1.0 and all(np.hypot(*(q - o)) > .034 for o in node): node.append(q)
    if len(node) >= 760: break
node = np.array(node); tri = Delaunay(node); e = np.unique(np.sort(np.concatenate([tri.simplices[:, [0, 1]], tri.simplices[:, [1, 2]], tri.simplices[:, [0, 2]]]), 1), axis=0)
L = np.hypot(*(node[e[:, 0]] - node[e[:, 1]]).T); e = e[(L < .095) & (r.random(len(e)) < .60)]; k = 46; s = np.linspace(0, 1, k)[None, :, None]
LANE = (node[e[:, 0]][:, None] * (1 - s) + node[e[:, 1]][:, None] * s).reshape(-1, 2); LANE = np.column_stack([LANE, np.zeros(len(LANE))]).astype(np.float32); NODE = np.column_stack([node, np.zeros(len(node))]).astype(np.float32)
# --- 3. 百花：每个异星帝国一种花 ---
HUES = np.array([[1, .16, .52], [.16, .78, 1], [.55, .26, 1], [.18, 1, .55], [1, .22, .24], [.35, .50, 1], [.95, .38, 1], [.25, 1, .92], [.72, 1, .30], [.90, .75, 1]])
emp = []
for q in sample(40000, r, .55):
    if .13 < np.hypot(*q) < .97 and np.hypot(*(q - HOME)) > .15 and all(np.hypot(*(q - o[0])) > .080 for o in emp): emp.append((q, r.uniform(.034, .062), r.choice([5, 6, 8, 9, 13]), HUES[r.integers(len(HUES))] * r.uniform(.85, 1.15), r.uniform(0, 6.28)))
    if len(emp) >= 92: break
EP_, EC, EI, EV = [], [], [], []
for i, (q, rad, m, col, ph) in enumerate(emp):
    n = 7600; pet = r.integers(m, size=n); s = r.random(n) ** .62; c = np.where(r.random(n) < .42, np.sign(r.random(n) - .5) * (1 - .10 * r.random(n)), r.uniform(-1, 1, n)); w = .72 * np.pi / m * np.sin(np.pi * s ** .72) ** .8
    th = ph + pet * 2 * np.pi / m + c * w + .30 * s; rr = rad * (.08 + .92 * s); EP_.append(np.column_stack([q[0] + np.cos(th) * rr, q[1] + np.sin(th) * rr, .010 * np.sin(np.pi * s) + r.normal(0, .0015, n)]))
    b = (.35 + 1.6 * (np.abs(c) > .88) + 2.6 * np.exp(-(s / .16) ** 2)) * r.uniform(.5, 1.5, n); EC.append(col * b[:, None]); EI.append(np.full(n, i)); EV.append(np.stack([np.cos(th), np.sin(th)], -1) * r.uniform(.2, 1, n)[:, None])
EP_, EC, EI, EV = np.concatenate(EP_).astype(np.float32), np.concatenate(EC).astype(np.float32), np.concatenate(EI), np.concatenate(EV).astype(np.float32); ED = np.array([np.hypot(*(q - HOME)) for q, *_ in emp])
from scipy.spatial import cKDTree
_dd, _ii = cKDTree(np.array([q for q, *_ in emp])).query(XY, workers=4); _k = np.exp(-(_dd / (np.array([o[1] for o in emp])[_ii] * 1.25)) ** 4)          # 疆域：染色而非描边
TI, TK = _ii, _k.astype(np.float32); TC = np.array([o[3] for o in emp], np.float32)[_ii]
# --- 4. 金色秋菊 ---
PET = flower.petals(seed=5, rings=((13, .26, .62), (21, .50, .92), (34, .86, 1.10), (55, 1.34, 1.16), (34, 1.78, 1.10)), curl=.60); NP = len(PET); KV = np.array([-1, 1, -1, 1, -.5, 0, .5]); mv, mf = 1900, 5200; m = mv * len(KV) + mf
s_ = np.concatenate([(np.arange(mv) + r.random((NP, len(KV), mv))) / mv, ], 2).reshape(NP, -1); s = np.concatenate([s_, r.random((NP, mf)) ** .8], 1)
c = np.concatenate([np.repeat(KV[None, :, None], mv, 2).repeat(NP, 0).reshape(NP, -1) + r.normal(0, .010, (NP, mv * len(KV))), r.uniform(-1, 1, (NP, mf))], 1)
wt_ = np.concatenate([np.repeat(np.array([1.5, 1.5, 1.5, 1.5, .42, .85, .42])[None, :, None], mv, 2).repeat(NP, 0).reshape(NP, -1), np.full((NP, mf), .50)], 1)
ctr = flower.curve(PET, s); th = PET[:, None, 0] + PET[:, None, 2] * s ** 1.7 * 1.5; wd = PET[:, None, 4] * PET[:, None, 1] ** .8 * .060 * np.sin(np.pi * np.clip(s, 0, 1) ** .60) ** .70
FP = ctr + np.stack([-np.sin(th), np.cos(th)], -1) * (c * wd)[..., None]; lay = PET[:, None, 3]
FZ = (.34 - .062 * lay) * PET[:, None, 1] * np.sin(np.pi * np.minimum(s * .92, 1)) ** 1.15 * (1 + .22 * (1 - c * c)) + r.normal(0, .0009, s.shape)
FP = np.concatenate([FP + HOME, FZ[..., None]], -1).reshape(-1, 3).astype(np.float32); FS = s.reshape(-1).astype(np.float32); FL_ = np.repeat(lay, m, 1).reshape(-1).astype(np.float32); FE = (wt_ * r.uniform(.5, 1.5, s.shape)).reshape(-1).astype(np.float32)
FLEN = np.repeat(PET[:, 1:2], m, 1).reshape(-1)
DUR = 9.0
def front(t, layer):                                             # 每层花瓣的生长进度
    return 1.12 * ease((t - .55 - .22 * layer) / (3.2 + .62 * layer))
def reach(t):                                                    # 花瓣前沿半径（决定百花何时熄灭）
    return max(1.78 * front(t, 4.3), 1.34 * front(t, 3.3), .86 * front(t, 2.3), .50 * front(t, 1.3))
_tt = np.linspace(0, DUR, 900); _rr = np.maximum.accumulate([reach(x) for x in _tt]); KILL = np.interp(ED * .96, _rr, _tt)
def camera(t):
    e = ease(t / DUR); a = lerp(-1.95, -1.30, e); el = lerp(.50, 1.18, e); d = lerp(2.05, 1.42, e); tgt = lerp([.02, .02, 0], [HOME[0] + .20, HOME[1] + .14, .03], e)
    return Cam(tgt + d * np.array([np.cos(a) * np.cos(el), np.sin(a) * np.cos(el), np.sin(el)]), tgt, fov=50, roll=lerp(-.10, .05, e))
def put(img, cam, p, col, sg):
    xy, z = cam.project(p); splat(img, xy, col * (np.clip(1.9 / np.maximum(z, .05), 0, 6) ** 1.3)[:, None], np.clip(sg * 1.75 / np.maximum(z, .05), .55, 9)); return xy, z
def render(t):
    cam = camera(t); img = frame(); Rf = reach(t); gold = np.array([1.0, .56, .155], np.float32); rows('galaxy', 'gal_plane', img, cam.pack(), TEX, TW, TW, .26, float(HOME[0]), float(HOME[1]), float(Rf))
    dh = np.hypot(P3[:, 0] - HOME[0], P3[:, 1] - HOME[1]); q = (ss(.03, -.10, dh - Rf) * .80).astype(np.float32)[:, None]; lum = GC.sum(1, keepdims=True) * .42; dk = t - KILL[TI]; tk = (TK * (1 - ss(0, .30, dk)) * ss(-.4, .9, t + .5)).astype(np.float32)[:, None]
    put(img, cam, P3, (GC * (1 - q) + lum * gold * q * 1.15) * (1 - .30 * q) * (1 - .55 * tk) + TC * tk * (.0052 + lum * 1.1), .64)
    dl = np.hypot(LANE[:, 0] - HOME[0], LANE[:, 1] - HOME[1]); g = ss(.02, -.05, dl - Rf)[:, None]; pulse = np.exp(-((dl - Rf) / .03) ** 2)[:, None]
    put(img, cam, LANE, ((1 - g) * np.array([.30, .46, .72]) * .030 + g * gold * .055 + pulse * gold * .5).astype(np.float32), .55)
    dn = np.hypot(NODE[:, 0] - HOME[0], NODE[:, 1] - HOME[1]); g = ss(.02, -.05, dn - Rf)[:, None]; put(img, cam, NODE, ((1 - g) * np.array([.70, .84, 1.0]) * .55 + g * gold * 1.5).astype(np.float32), .85)
    dt = t - KILL[EI]; live = 1 - ss(.0, .34, dt); fl = np.exp(-((dt - .05) / .085) ** 2); br = .86 + .14 * np.sin(t * 2.1 + EI * 1.7); em = np.exp(-np.maximum(dt - .2, 0) / .34) * (dt > .02)
    pos = EP_.copy(); k = np.maximum(dt, 0); k = (.085 * (1 - np.exp(-k * 2.6)))[:, None]; pos[:, :2] += EV * k; pos[:, 2] += k[:, 0] * .35
    on = ss(-.4, .9, t + .5 - (EI % 17) * .02)
    put(img, cam, pos, (EC * (live * br * on)[:, None] * .036 + fl[:, None] * np.array([1.0, .86, .62]) * .26 + (em * (1 - live))[:, None] * np.array([1.0, .17, .03]) * .040).astype(np.float32), .60)
    f = front(t, FL_); vis = FS < f; tip = np.exp(-np.maximum(f - FS, 0) / .035); fade = .55 + .45 * np.exp(-FS * 1.1)
    col = np.stack([np.ones_like(FS), .50 + .22 * FS + .30 * tip, .11 + .16 * FS + .55 * tip], -1); br = FE * vis * (fade + 3.6 * tip * (f < 1.06)) * .0215 * (FLEN / 1.0) ** .8
    put(img, cam, FP[vis], (col * br[:, None])[vis].astype(np.float32), .60)
    h = np.array([[HOME[0], HOME[1], .004]], np.float32); xy, z = cam.project(h); b = 1.0 + 7 * ss(.1, .8, t) + 16 * np.exp(-((t - .55) / .16) ** 2)
    for sg, a in ((1.1, 7), (4, 10), (14, 14), (48, 26)): splat(img, xy, np.array([[1.0, .66, .30]]) * a * b, sg)
    return img
GRADE = dict(exp=1.45, bloom=.16, halo=.05, streak=.03, streak_col=(1.0, .72, .40), vig=.40, grain=.020, sat=1.18)
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]:
        t = float(a); q = time.time(); im = render(t); look.save(f'{sys.argv[1]}/s24_{t:05.2f}.png', look.finish(im, int(t * 24), **GRADE)); print(a, round(time.time() - q, 2), 's max', round(float(im.max()), 2), 'mean', round(float(im.mean()), 4), 'emp', len(emp), 'lanes', len(e), flush=True)
