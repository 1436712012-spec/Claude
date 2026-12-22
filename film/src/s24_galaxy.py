"""镜头 24：我花开后。银河地图上百色帝国如百花盛开；金色秋菊自天津四绽放，花瓣所至，百花逐一熄灭。
画面替观众说出没说完的那半句诗。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C
from scipy.spatial import Delaunay
from core import *; from core import _arg; import look, cv2
from s24_path import HOME, DUR, camera, reach, size, EMP, ED, KILL, gal, sample                # 天津四在银河里的位置：远离银心
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache')
r = np.random.default_rng(24)
# --- 1. 银河本体 ---
N = 2_300_000; XY = sample(N, r); D, A, U = gal(XY); R = np.hypot(*XY.T); Z = r.normal(0, 1, N) * (.012 + .055 * np.exp(-(R / .13) ** 2)) * (1 + .4 * r.standard_normal(N))
P3 = np.column_stack([XY, Z]).astype(np.float32); core_ = np.exp(-(R / .20) ** 2)
T = lerp(r.normal(5200, 900, N), r.normal(4100, 500, N), core_); hot = r.random(N) < .55 * A * (1 - core_); T = np.where(hot, r.normal(12500, 3500, N), T)
GC = bbody(np.clip(T, 2800, 24000)) * (np.exp(-U * 1.25) * np.minimum(.32 * r.random(N) ** (-1 / 1.35), 22))[:, None]
hii = (r.random(N) < .010 * A) & (R > .15); GC[hii] = np.array([1.0, .20, .34]) * r.uniform(.6, 3.2, hii.sum())[:, None]; GC = (GC * .034).astype(np.float32)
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
# --- 3. 百花的光尘（花本身由 blender/s24_flower.py 渲染，这里只加焚灭时飞散的火星） ---
EP_, EC, EI, EV = [], [], [], []
for i, o in enumerate(EMP):
    n = 2600; th = r.uniform(0, 2 * np.pi, n); s = r.random(n) ** .5; q, rad = o['q'], o['rad']; EP_.append(np.column_stack([q[0] + np.cos(th) * rad * s, q[1] + np.sin(th) * rad * s, r.uniform(0, .5, n) * rad]))
    EC.append(o['col'] * (r.random(n) ** 3 * 2.2)[:, None]); EI.append(np.full(n, i)); EV.append(np.stack([np.cos(th), np.sin(th)], -1) * r.uniform(.1, 1, n)[:, None])
EP_, EC, EI, EV = np.concatenate(EP_).astype(np.float32), np.concatenate(EC).astype(np.float32), np.concatenate(EI), np.concatenate(EV).astype(np.float32)
from scipy.spatial import cKDTree
_dd, _ii = cKDTree(np.array([o['q'] for o in EMP])).query(XY, workers=4); _k = np.exp(-(_dd / (np.array([o['rad'] for o in EMP])[_ii] * 1.5)) ** 4)          # 疆域：染色而非描边
TI, TK = _ii, _k.astype(np.float32); TC = np.array([o['col'] for o in EMP], np.float32)[_ii]
def put(img, cam, p, col, sg):
    xy, z = cam.project(p); splat(img, xy, col * (np.clip(1.9 / np.maximum(z, .05), 0, 6) ** 1.3)[:, None], np.clip(sg * 1.75 / np.maximum(z, .05), .55, 9)); return xy, z
def petals(t):
    """读取三维花瓣层（blender/s24_flower.py 渲染），缺帧时取最近帧用于预览"""
    import OpenEXR, glob
    f = int(round(t * 24)); d = os.environ.get('FLOWER', f'{CACHE}/s24_flower'); p = f'{d}/{f:04d}.exr'
    if not os.path.exists(p): c = sorted(glob.glob(d + '/*.exr')); p = min(c, key=lambda q: abs(int(os.path.basename(q)[:4]) - f)) if c else None
    if p is None: return None
    with OpenEXR.File(p, separate_channels=True) as q: ch = q.parts[0].channels; k = [x for x in ch if 'Combined' in x]; a = np.stack([ch[next(x for x in k if x.endswith(e))].pixels for e in ('.R', '.G', '.B', '.A')], -1).astype(np.float32)
    return a if a.shape[1] == W else cv2.resize(a, (W, H), interpolation=cv2.INTER_CUBIC)
_eq = np.array([[*o['q'], .004] for o in EMP], np.float32); _er = np.array([o['rad'] for o in EMP]); _ed = np.hypot(_eq[:, 0], _eq[:, 1]); BORN = .03 + .80 * (_ed / _ed.max()) ** .85 + np.random.default_rng(6).uniform(0, .10, len(EMP))
def waking(F, t, cam):
    """百花齐放：由银心向外一圈圈绽开。每朵花从自己的花心旋开、略微过冲再收住；金色花苞不参与"""
    if t > BORN.max() + .75: return F
    c0 = camera(max(t, 5 / 24)); (sa, za), (sb, _) = c0.project(_eq), cam.project(_eq); R = c0.foc * _er / np.maximum(za, .05) * 1.18; o = np.zeros_like(F)
    def one(src, dst, r, g, a, gain):
        h = int(np.ceil(r * max(g, .2) * 1.12)) + 2; x0, y0, x1, y1 = max(int(dst[0]) - h, 0), max(int(dst[1]) - h, 0), min(int(dst[0]) + h + 1, W), min(int(dst[1]) + h + 1, H)
        if x0 >= x1 or y0 >= y1: return
        x, y = np.meshgrid(np.arange(x0, x1) - dst[0], np.arange(y0, y1) - dst[1]); u, v = (x * np.cos(a) - y * np.sin(a)) / g, (x * np.sin(a) + y * np.cos(a)) / g; k = np.clip((r * 1.06 - np.hypot(u, v)) / (r * .10), 0, 1)[..., None]
        q = cv2.remap(F, (u + src[0]).astype(np.float32), (v + src[1]).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT) * k.astype(np.float32); al = np.clip(q[..., 3:], 0, 1); q[..., :3] *= gain; o[y0:y1, x0:x1] = o[y0:y1, x0:x1] * (1 - al) + q
    for i in np.argsort(-za):
        n = (t - BORN[i]) / .62
        if n <= 0: continue
        e = 1 - np.exp(-5.2 * n) * np.cos(4.6 * n) if n < 1.2 else 1.; one(sa[i], sb[i], R[i], max(float(e), .02), 1.1 * float(np.exp(-4.5 * n)), 1 + 1.6 * float(np.exp(-n * .62 / .13)))
    hq = np.array([[HOME[0], HOME[1], .004]], np.float32); (ha, hz), (hb, _) = c0.project(hq), cam.project(hq); one(ha[0], hb[0], max(c0.foc * size(max(t, 5 / 24)) / hz[0] * 1.5, 3), 1., 0., 1.); return o
def render(t):
    cam = camera(t); img = frame(); Rf = reach(t); gold = np.array([1.0, .56, .155], np.float32); F = petals(t); F = None if F is None else waking(F, t, cam)
    rows('galaxy', 'gal_plane', img, cam.pack(), TEX, TW, TW, .15, float(HOME[0]), float(HOME[1]), float(Rf))
    dh = np.hypot(P3[:, 0] - HOME[0], P3[:, 1] - HOME[1]); q = (ss(.03, -.10, dh - Rf) * .80).astype(np.float32)[:, None]; lum = GC.sum(1, keepdims=True) * .42; dk = t - KILL[TI]; tk = (TK * (1 - ss(0, .30, dk)) * ss(-.4, .9, t + .5)).astype(np.float32)[:, None]
    put(img, cam, P3, (GC * (1 - q) + lum * gold * q * 1.15) * (1 - .30 * q) * (1 - .55 * tk) + TC * tk * (.0030 + lum * 1.0), .60)
    dl = np.hypot(LANE[:, 0] - HOME[0], LANE[:, 1] - HOME[1]); g = ss(.02, -.05, dl - Rf)[:, None]; pulse = np.exp(-((dl - Rf) / .03) ** 2)[:, None]
    put(img, cam, LANE, ((1 - g) * np.array([.30, .46, .72]) * .030 + g * gold * .055 + pulse * gold * .5).astype(np.float32), .55)
    dn = np.hypot(NODE[:, 0] - HOME[0], NODE[:, 1] - HOME[1]); g = ss(.02, -.05, dn - Rf)[:, None]; put(img, cam, NODE, ((1 - g) * np.array([.70, .84, 1.0]) * .55 + g * gold * 1.5).astype(np.float32), .85)
    dt = t - KILL[EI]; live = 1 - ss(.0, .34, dt); fl = np.exp(-((dt - .05) / .085) ** 2); br = .86 + .14 * np.sin(t * 2.1 + EI * 1.7); em = np.exp(-np.maximum(dt - .2, 0) / .34) * (dt > .02)
    pos = EP_.copy(); k = np.maximum(dt, 0); k = (.085 * (1 - np.exp(-k * 2.6)))[:, None]; pos[:, :2] += EV * k; pos[:, 2] += k[:, 0] * .35
    on = ss(-.4, .9, t + .5 - (EI % 17) * .02); img2 = frame()
    put(img2, cam, pos, (EC * (live * br * on)[:, None] * .030 + fl[:, None] * np.array([1.0, .80, .50]) * .22 + (em * (1 - live))[:, None] * np.array([1.0, .22, .04]) * .10).astype(np.float32), .60)
    if F is not None:                                                        # 花瓣遮住银河；前沿以内的星染成金色，浮在瓣面上
        a = np.clip(F[..., 3:], 0, 1); inn = q[:, 0] > .05; S = frame(); lift = P3[inn].copy(); lift[:, 2] += .10 * size(t); tw = .75 + .5 * np.sin(t * 9 + np.arange(inn.sum()) * 1.7).astype(np.float32)
        put(S, cam, lift, (np.minimum(lum[inn], .16) ** 1.35 * 2.6 * q[inn] * tw[:, None] * np.array([1.0, .76, .40])).astype(np.float32), .60)
        img = img * (1 - .94 * a) + F[..., :3] * 1.05 + S * a * 1.9 + img2 * (1 - .62 * a)
    else: img = img + img2
    h = np.array([[HOME[0], HOME[1], .004 + .30 * size(t)]], np.float32); xy, z = cam.project(h); b = (1.0 + 7 * ss(.1, .8, t) + 16 * np.exp(-((t - .55) / .16) ** 2)) * (1 - .72 * ss(1.4, 3.6, t))
    for sg, a in ((1.1, 7), (4, 10), (14, 14), (48, 26)): splat(img, xy, np.array([[1.0, .66, .30]]) * a * b, sg)
    return img
GRADE = dict(exp=1.45, bloom=.16, halo=.05, streak=.03, streak_col=(1.0, .72, .40), vig=.40, grain=.020, sat=1.18)
def still(t, fi): return look.finish(render(t), fi, **GRADE)
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]:
        t = float(a); q = time.time(); im = render(t); look.save(f'{sys.argv[1]}/s24_{t:05.2f}.png', look.finish(im, int(t * 24), **GRADE)); print(a, round(time.time() - q, 2), 's max', round(float(im.max()), 2), 'mean', round(float(im.mean()), 4), 'emp', len(EMP), 'lanes', len(e), flush=True)
