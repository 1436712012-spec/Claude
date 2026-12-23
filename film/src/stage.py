"""合成台：灯光分组底版 + 视差推轨 + 联合星天空 + 雾 + 贴地风雪 + 三维飘雪。S06–S12 共用。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plates import *
import unity, look
WARM = dict(exp=1.7, bloom=.16, halo=.06, streak=.02, streak_col=(1., .7, .4), grain=.02)
_nt = np.random.default_rng(5).random((256, 256)).astype(np.float32) * 2 - 1
def vnoise(u, v): return cv2.remap(_nt, np.mod(u, 255).astype(np.float32), np.mod(v, 255).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
def fbm(u, v, n=3): return sum(vnoise(u * 2 ** i + 17 * i, v * 2 ** i + 31 * i) * .5 ** i for i in range(n))
def flick(t, seed=0, a=.05):
    """灯焰般的细微起伏"""
    r = np.random.default_rng(seed); f, p = np.array([1.3, 3.1, 7.7, 13.1]) * r.uniform(.8, 1.2, 4), r.uniform(0, 6.28, 4); return 1 + a * float(np.sum(np.sin(2 * np.pi * f * t + p) * [.6, .5, .35, .25]))
def off(t, t0, dur=.14, tail=.55, seed=0):
    """灯灭：先抖两下，再断，钨丝余温缓缓褪去"""
    if t < t0 - .30: return 1.
    if t < t0: return 1 - .55 * (np.sin((t - t0) * 61 + seed) > .25)
    return float(.20 * np.exp(-(t - t0) / tail) + .8 * np.exp(-(t - t0) / (dur * .35)))
class Stage:
    def __init__(s, plate, fov, sky, fogd=180, fogc=(.012, .023, .046), clean=None, skyfov=None):
        s.p = Plate(plate, fov=fov); s.sk, s.fd, s.fc, s._s = sky, fogd, np.asarray(fogc, np.float32), None; s.c = Plate(clean, fov=fov) if clean else None
        if s.c is not None: m = (s.p.z < s.c.z * .985) & (s.p.a > .3); m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); n, lb, st, _ = cv2.connectedComponentsWithStats(m); k = [i for i in range(1, n) if st[i, 4] > 60]; s.m = cv2.GaussianBlur(np.isin(lb, k).astype(np.float32), (0, 0), .8) if k else np.zeros_like(s.p.a)
    def sky(s, fo, rot, zoom):
        """天空在无穷远处：只随相机转动平移，不随位移"""
        k = 1.12; w, h = int(W * k), int(H * k)
        if s._s is None: s._s = unity.sky(w, h, **s.sk)[0]
        z = zoom / s.z0; y, p, r = rot; c, n = np.cos(r) * z, np.sin(r) * z; dx, dy = -np.tan(y) * fo, np.tan(p) * fo; M = np.array([[c, n, W / 2 + dx - c * w / 2 - n * h / 2], [-n, c, H / 2 + dy + n * w / 2 - c * h / 2]], np.float32); return cv2.warpAffine(s._s, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    z0 = 1.06
    def shoot(s, light, T=(0, 0, 0), rot=(0, 0, 0), zoom=1.06, t=0., mul=None, snow_=None, drift=None, bob=(0, 0), fogk=1.):
        """light: 组亮度字典；mul(plate)->组总和的额外画面；snow_: snow() 参数；drift: dict(amp, wind, scale, zmax, floor)"""
        P = s.c or s.p; cam = P.cam(T, rot, zoom); c = P.light(**light); c = c + mul(P) if mul else c; v, z = P.view(c, cam); a = np.clip(v[..., 3:], 0, 1); f = np.exp(-np.clip(z, 0, 1e4) / s.fd * fogk)[..., None]
        if drift:                                                             # 贴地风雪：用深度还原地面坐标，让噪声条纹随风在雪面上流动
            fo = cam[2]; yy, xx = np.mgrid[:H, :W].astype(np.float32); X, Y = (xx - W / 2) / fo * z + T[0], (yy - H / 2) / fo * z; q = drift; sc = q['scale']; n = fbm((X - q['wind'] * t) * sc, z * sc * 2.6 + Y * sc * .7 + .25 * t, 3); n2 = fbm((X - q['wind'] * .6 * t) * sc * .22 + 9, z * sc * .5 + 3, 2); g = np.clip(n * .8 + n2 * .7 + .05, 0, 1.4) * np.clip(1 - z / q['zmax'], 0, 1) * np.clip((yy / H - q['floor']) / .14, 0, 1); f = f * (1 - np.clip(q['amp'] * g, 0, .85))[..., None]
            fc = s.fc * q.get('lift', 1.6)
        else: fc = s.fc
        img = s.sky(cam[2], rot, zoom) * (1 - a) + v[..., :3] * f + fc * (1 - f) * a
        if s.c is not None and s.m.max() > 0:                                 # 前景人物：独立图层，按自身深度走视差
            k = s.p.light(**light); k = k + mul(s.p) if mul else k; L = np.dstack([k * s.m[..., None], s.m * s.p.a]); zp = float(np.median(s.p.z[s.m > .6])); g = zp / max(zp - T[2], .05); q = W / s.p.w * zoom * g; fo = cam[2]; sx, sy = -T[0] / max(zp - T[2], .05) * fo - rot[0] * fo + bob[0], -T[1] / max(zp - T[2], .05) * fo + rot[1] * fo + bob[1]; c_, s_ = np.cos(rot[2]) * q, np.sin(rot[2]) * q; L = cv2.warpAffine(L, np.array([[c_, s_, W / 2 - c_ * s.p.w / 2 - s_ * s.p.h / 2 + sx], [-s_, c_, H / 2 + s_ * s.p.w / 2 - c_ * s.p.h / 2 + sy]], np.float32), (W, H), flags=cv2.INTER_CUBIC); la = np.clip(L[..., 3:], 0, 1); img = img * (1 - la) + np.maximum(L[..., :3], 0); z = np.where(la[..., 0] > .5, zp - T[2], z).astype(np.float32)
        img = np.ascontiguousarray(img, np.float32)
        if snow_: snow(img, t, z, cam, **snow_)
        return img, z, cam
