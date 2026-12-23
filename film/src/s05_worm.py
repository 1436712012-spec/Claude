"""镜头 05：虫洞。六盏灯火依次没入，每一次都在时空上激起一圈涟漪。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C, cv2
from core import *; from core import _arg; import look, exr
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache'); DUR = 7.0
F3_ = C.c_float * 3
class WP(C.Structure): _fields_ = [(k, F3_) for k in ('pos', 'r', 'd', 'f')] + [(k, C.c_float) for k in ('foc', 'cx', 'cy')] + [('ctr', F3_)] + [(k, C.c_float) for k in 'lc a M starA starB sunB sunR nebA nebB edge t'.split()] + [('sdir', F3_), ('scol', F3_), ('nr', C.c_int), ('rip', (C.c_float * 4) * 8)]
EW, EH, NTAB = 5120, 2560, 8192
def env(m):
    p = f'{CACHE}/build/neb{m}.npy'
    if not os.path.exists(p): q = np.zeros((EH, EW, 3), np.float32); rows('worm', 'nebula', q, m, chunk=16); np.save(p, q.astype(np.float16))
    return np.load(p).astype(np.float32)
_E = {}
def lap(l, M=.22, a=.03): x = max(2 * (l - a) / (np.pi * M), 0); return 1 + M * (x * np.arctan(x) - .5 * np.log(1 + x * x))
# ---------- 六艘方舟：进入时刻（秒）与编队位置 ----------
TIN = np.array([2.25, 2.90, 3.45, 3.95, 5.25, 4.40]); ENT = np.array([[-.22, .12], [.20, -.18], [-.05, -.30], [.26, .16], [.0, -.02], [-.30, -.06]]); FAR = np.array([[-1.5, -.42], [-2.1, .10], [-1.1, -.85], [-1.9, -.50], [-.62, -.30], [-1.2, .12]])       # 入洞时刻 / 入洞点 / 20 个单位外的横向偏移
def dist(t): return 1.05 + 19.5 * (1 - ease(.12 + .88 * t / 6.75)) ** 1.5 - 1.0 * ss(5.7, 7.0, t)
def camera(t):
    D = dist(t); u = t / DUR; return Cam((0, -D, .10 * np.sin(u * 3)), (-.20 * (1 - ss(.8, 5.0, t)) * D, 0, .035 * D * (1 - ss(.8, 5.0, t))), fov=lerp(46, 58, ss(4.5, 7.0, t)), roll=lerp(-.10, .16, ease(u))), D
def ship(i, t):
    """方舟在本侧平直坐标里的位置；越近越快"""
    s = TIN[i] - t; q = max(s, 0); d = q * 1.05 + 1.9 * q ** 1.35; k = d / 20; x, z = ENT[i] * np.clip(1 - k * 3, 0, 1) + FAR[i] * k ** .85; return np.array([x, -d - .22, z]), s
def render(t, aa=2, w=W, h=H):
    if not _E: _E[0] = env(0); _E[1] = env(1)
    cam, D = camera(t); img = np.zeros((h, w, 3), np.float32); mask = np.zeros((h, w), np.float32); p = WP(); sc = w / W
    for k in ('pos', 'r', 'd', 'f'): setattr(p, k, F3_(*getattr(cam, k)))
    p.foc, p.cx, p.cy = cam.foc * sc, cam.cx * sc, cam.cy * sc; p.ctr = F3_(0, 0, 0); p.lc = D; p.a = .03; p.M = .22; p.starA, p.starB = .85, 1.0; p.nebA, p.nebB = .075, .62 * (1 + .9 * ss(5.4, 7., t)); p.sunB = 420.; p.sunR = .016; p.edge = .55; sd = np.array([.26, -.92, .20]); sd = sd / np.linalg.norm(sd); p.sdir = F3_(*sd); p.scol = F3_(*(DENEB * [1, 1, 1.05])); n = 0
    for i in range(6):
        q = t - TIN[i]
        if 0 < q < 1.6 and n < 8:
            P0, _ = ship(i, TIN[i]); xy, z = cam.project(np.array([P0])); r0 = cam.foc / max(D, .5); p.rip[n] = (C.c_float * 4)(xy[0, 0] * sc, xy[0, 1] * sc, (8 + r0 * 1.15 * q ** .8) * sc, r0 * .095 * np.exp(-2.3 * q) * sc); n += 1
    p.nr = n; T = np.zeros(3 * NTAB, np.float32); lib('worm').wtab(_arg(T), NTAB, C.c_float(D), C.c_float(.03), C.c_float(.22)); rows('worm', 'worm', img, C.byref(p), _E[0], _E[1], EW, EH, aa, mask, T, NTAB, chunk=8); return img, mask, cam, D
def ships(img, t, cam, D, spr=None):
    """spr: 方舟尾视精灵 (h,w,4) 预乘；没有时只画灯火"""
    order = sorted(range(6), key=lambda i: -ship(i, t)[0][1]); sc = img.shape[1] / W
    for i in order:
        spr_ = spr[i % 3] if spr is not None else None
        P0, s = ship(i, t); z = P0[1] + D
        if s < -.10 or z < .30: continue
        xy, _ = cam.project(np.array([P0])); x, y = xy[0] * sc; k = float(np.clip((s + .10) / .16, 0, 1)); L = .21 * cam.foc * sc / z
        if spr_ is not None and L > 3:
            f = L / (spr_.shape[1] * .62); M = np.float32([[f, 0, x - spr_.shape[1] / 2 * f], [0, f, y - spr_.shape[0] / 2 * f]]); q = spr_ if f > .5 else cv2.resize(spr_, None, fx=2 * f, fy=2 * f, interpolation=cv2.INTER_AREA)
            if f <= .5: M = np.float32([[.5, 0, x - q.shape[1] / 4], [0, .5, y - q.shape[0] / 4]])
            o = cv2.warpAffine(q, M, (img.shape[1], img.shape[0]), flags=cv2.INTER_LINEAR); img *= 1 - np.clip(o[..., 3:], 0, 1) * k; img += o[..., :3] * k
        boost = 1 + 7. * np.exp(-(s / .09) ** 2); fl = min(150. / (z * z), 46.) * boost; w0 = 0 if spr_ is not None and L > 26 else 1
        if w0: splat(img, np.array([[x, y]]), (AMBER * [1, 1.2, 1.5])[None] * fl * 2.2 * k * sc * sc, max(1.0, .0085 * cam.foc / z) * sc)
        splat(img, np.array([[x, y]]), AMBER[None] * fl * 5.5 * k * sc * sc, max(4., .055 * cam.foc / z) * sc)
    for i in range(6):
        q = t - TIN[i]
        if 0 <= q < 1.4:                                                       # 已在彼侧：灯火缩小、向洞心飘去
            P0, _ = ship(i, TIN[i]); xy, _ = cam.project(np.array([P0])); c0, _ = cam.project(np.array([[0., 0, 0]])); r = cam.foc / max(D, .6); m = xy + (c0 - xy) * (1 - np.exp(-1.6 * q)) * .8; splat(img, m * sc, (AMBER * [1, 1.2, 1.5])[None] * 26 * np.exp(-2.8 * q) * sc * sc, 1.1 * sc)
        if 0 <= q < .45:
            P0, _ = ship(i, TIN[i]); xy, _ = cam.project(np.array([P0])); r = cam.foc / max(D, .8); e = np.exp(-q * 13) * sc * sc; c = (DENEB * .55 + AMBER * .45)[None].astype(np.float32)
            for sg, en in ((.018, 90.), (.055, 60.), (.16, 40.)): splat(img, xy * sc, c * en * (r / 500) ** 1.2 * e * 10, max(1.5, r * sg * (1 + 4 * q)) * sc)
    return img
GRADE = dict(exp=1.25, bloom=.16, halo=.05, streak=.04, streak_col=(.6, .8, 1.0), vig=.40, grain=.028)
SPR = []
def sprites():
    if not SPR: SPR.extend(exr.rgba(f'{CACHE}/sprites/ark_rear{i}.exr') for i in range(3))
    return SPR
def frame_at(t, spr=None, aa=2, w=W, h=H): img, m, cam, D = render(t, aa, w, h); return ships(img, t, cam, D, spr)
def still(t, fi):
    """快门内 6 次曝光；近船在画面里跑得快，船单独再按屏幕速度加密"""
    import shutter
    def spot(x):
        cam, D = camera(x); o = []
        for i in range(6):
            P0, s_ = ship(i, x); z = P0[1] + D
            if s_ > -.1 and z > .3: q, _ = cam.project(np.array([P0])); (-300 < q[0][0] < W + 300 and -300 < q[0][1] < H + 300) and o.append((i, q[0]))
        return dict(o)
    a, b = spot(t - .225 / 24), spot(t + .225 / 24); v = max([float(np.hypot(*(a[i] - b[i]))) for i in a if i in b] + [0]); m = int(np.clip(np.ceil(v / 6 / 2.2), 1, 8)); acc = 0
    for i in range(6):
        x = t + ((i + .5) / 6 - .5) * .45 / 24; img, _, cam, D = render(x, 1)
        for j in range(m): y = x + ((j + .5) / m - .5) * .45 / 24 / 6; acc = acc + ships(img.copy(), y, *camera(y), sprites()) / np.float32(6 * m)
    return look.finish(np.ascontiguousarray(acc, np.float32), fi, **GRADE)
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]: q = time.time(); im = frame_at(float(a), sprites(), 1, 960, 402); print(a, round(time.time() - q, 2), im.max(), im.mean()); look.save(f'{sys.argv[1]}/s05_{a}.png', look.finish(im, 0, **GRADE))
