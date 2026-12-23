"""镜头 10 / 12：花瓣碑林。10：跟着孩子走进没有一盏灯的山坡；12：孩子站定，机位后退升起，灯潮从他脚边漫到天边。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp, Cam
DUR = (5.5, 5.0); F0 = .10; V = .62; KID1 = (.10, 12.7); _K = {}; SKY = dict(hor=.72, top=(.0020, .0042, .011), low=(.012, .023, .046), stars=.5, planet=dict(cx=.20, cy=.10, R=.20, tilt=.40, ringt=.20, lit=.50))
def walk(t): return 2 * np.pi * 1.55 * t
def path(part, t):
    """世界坐标机位（1 单位 = 1 米，+Y 上山）"""
    if part == 0: p = np.array([-.55 + .06 * np.sin(t * .9), V * t, 1.72 + .008 * np.sin(walk(t))]); d = np.array([2.15, 40., 3.38 + .03 * np.sin(walk(t) + 1)]); return Cam(p, p + d, fov=43)
    u = float(ease(np.clip(t / (DUR[1] + .3), 0, 1))); p = np.array([lerp(-.55, -.85, u), lerp(V * 5.5, 1.1, u), lerp(1.72, 3.35, u)]); d = np.array([2.15, 40., lerp(3.38, .55, u)]); return Cam(p, p + d, fov=lerp(43, 50, u))
def keys(part):
    if part not in _K: _K[part] = Keys(os.environ.get('S10', f'{CACHE}/s10') + str(part), lambda t: path(part, t))
    return _K[part]
_FT = np.array([0., .10, .30, .92, 1.0, 1.32, 1.92, 2.42, 2.50, 2.86, 2.98, 3.32, 3.92, 4.02, 4.45, 5.0]); _FL = np.log([1.2, 3.8, 7.6, 9.4, 9.8, 17.5, 21., 23.5, 24.5, 42., 45., 67., 74., 77., 140., 190.])
def front(t):
    """点火前沿（米）：90 秒落点炸开第一圈，之后每个和弦（+1、+2.5、+3、+4 秒）往外推一浪"""
    from scipy.interpolate import PchipInterpolator as Q
    if 'fr' not in _K: _K['fr'] = Q(_FT, _FL)
    return float(np.exp(_K['fr'](min(t, 5.)))) if t >= 0 else 0.
def rad(x, y): return np.hypot((x - KID1[0]) * .85, (y - KID1[1] + .4) * np.where(y < KID1[1], 1.15, 1))
_D = None
def lamps(t, part=1):
    global _D
    if part == 0: return 1
    if _D is None: L = np.load(keys(1).d + '/lamps.npy'); _D = np.sort(rad(L[:, 0], L[:, 1]))
    return 1 + int(np.searchsorted(_D, front(t)))
def skyimg(cam):
    """天空随相机方向平移（以 part 0 的朝向为基准）"""
    c0 = path(0, 0); f = cam.foc; ax, ay = np.arctan2(cam.f[0], cam.f[1]) - np.arctan2(c0.f[0], c0.f[1]), np.arcsin(cam.f[2]) - np.arcsin(c0.f[2]); w, h = int(W * 1.25), int(H * 1.6)
    if 'sky' not in _K: q = dict(SKY); k = 1 / 1.25; q['planet'] = dict(q['planet'], cx=.5 + (q['planet']['cx'] - .5) * k, cy=.5 + (q['planet']['cy'] - .5) / 1.6, R=q['planet']['R'] * k); q['hor'] = .5 + (q['hor'] - .5) / 1.6; _K['sky'] = unity.sky(w, h, **q)[0]
    z = f / c0.foc; return cv2.warpAffine(_K['sky'], np.array([[z, 0, W / 2 - z * w / 2 - np.tan(ax) * f], [0, z, H / 2 - z * h / 2 + np.tan(ay) * f]], np.float32), (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
def render(t, part):
    fr = front(t) if part else 0.
    def mix(g):
        c = g['base'] * flick(t, 3, .03)
        if fr > 0:
            if 'ge' not in g: P = g['P']; x, y = P[..., 0], P[..., 1]; g['ge'] = rad(x, y) * (1 + vnoise(x / 1.5 + 40, y / 1.5) * .17 + vnoise(x / 7 + 4, y / 9 + 60) * .12)
            d = np.log(fr / np.maximum(g['ge'], .3)); c = c + g['lamps'] * (np.clip(d / .13 + .5, 0, 1) ** 2 * (1 + 1.5 * np.exp(-np.clip(d, 0, 9) / .16)))[..., None] * flick(t, 5, .02)
        return c
    v, z, cam = keys(part).at(t, mix); a = np.clip(v[..., 3:], 0, 1); f = np.exp(-np.clip(z, 0, 1e4) / 190)[..., None]; img = skyimg(cam) * (1 - a) + v[..., :3] * f + np.array([.010, .019, .038], np.float32) * (1 - f) * a
    if part == 0:                                                             # 孩子：独立图层，与镜头同行，步伐起伏
        if 'kid' not in _K: q = np.load(keys(0).d + '/kid.npz'); _K['kid'] = np.dstack([q['base'].astype(np.float32), np.clip(q['a'].astype(np.float32), 0, 1)])
        K = _K['kid']; k = W / K.shape[1]; r = .006 * np.sin(walk(t) / 2); cx, cy = .555 * W, H * 1.1; c, s = np.cos(r), np.sin(r); L = cv2.warpAffine(K, np.array([[k * c, -k * s, cx - c * cx + s * cy + 2.4 * np.sin(walk(t) / 2)], [k * s, k * c, cy - s * cx - c * cy + 4. * np.sin(walk(t) + .6) + 3]], np.float32), (W, H), flags=cv2.INTER_CUBIC if k >= 1 else cv2.INTER_AREA); la = np.clip(L[..., 3:], 0, 1); img = img * (1 - la) + np.maximum(L[..., :3], 0); z = np.where(la[..., 0] > .5, 8., z)
    img = np.ascontiguousarray(img, np.float32); w = min(fr / 45, 1); snow(img, t + 10 * part, np.ascontiguousarray(z), cam, box=(10, 6, 22), size=.010, wind=(.9, -.3, .55) if part else (1.5, -.9, .7), col=np.array([.20, .26, .36]) + np.array([.50, .27, .09]) * w, dens=.62, n=17000); return img
def still(t, fi, part=0): return look.finish(render(t, part), fi, **{**WARM, 'exp': 1.75 if part == 0 else lerp(1.70, 1.42, ss(.1, 3.6, t))})
if __name__ == '__main__':
    for a in sys.argv[2:]: p, t = a.split('@'); look.save(f'{sys.argv[1]}/s10_{p}_{t}.png', still(float(t), 0, int(p))); print(a, lamps(float(t), int(p)))
