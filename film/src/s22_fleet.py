"""镜头 22：旗舰掠顶，舰队以菊花之形列阵；引擎由花心向外一圈圈点燃。坐标：舰队航向 +X，单位≈舰长/30。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C, cv2
from core import *; from core import _arg; import look, unity, s05_worm as WM, s13_city as CT
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache'); DUR = 11.0; FC = np.array([1020., 0., 74.]); GA = 2.399963
def formation(RR=470.):
    """菊花阵：四圈花瓣，战舰沿瓣缘与中脊列队；被内圈花瓣遮住的部分不排船（消隐），所以从后方看是一朵清楚的菊"""
    r = np.random.default_rng(22); P, T = [], []; u = np.linspace(0, 1, 600); done = []
    for j, (a, b, m, w, sp) in enumerate(((.085, .27, 8, .36, 7.), (.17, .47, 13, .27, 7.6), (.30, .72, 13, .33, 8.2), (.48, 1.0, 21, .235, 8.8))):
        for i in range(m):
            th = .3 + j * GA + i * 2 * np.pi / m; L = b - a; hw = CT.petal(u, w * L); x = a + L * u; bend = .09 * L * u ** 2
            for kd, q in enumerate((np.stack([x, bend + hw], -1), np.stack([x, bend - hw], -1), np.stack([x, bend], -1)[80:470])):
                q = q * RR; d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); s = np.arange(sp * .4, d[-1], sp * (1 if kd < 2 else 1.5)); k = np.stack([np.interp(s, d, q[:, 0]), np.interp(s, d, q[:, 1])], -1); y, z = k[:, 0] * np.cos(th) - k[:, 1] * np.sin(th), k[:, 0] * np.sin(th) + k[:, 1] * np.cos(th); ok = np.ones(len(s), bool)
                for (a2, L2, w2, th2, b2, j2) in done:
                    if j2 >= j: continue
                    xx = (y * np.cos(th2) + z * np.sin(th2)) / RR; yy = (-y * np.sin(th2) + z * np.cos(th2)) / RR; uu = (xx - a2) / L2; ok &= ~((uu > 0) & (uu < 1) & (np.abs(yy - b2 * L2 * uu ** 2) < CT.petal(uu, w2) * 1.10 + .006))
                rr = np.hypot(y, z); P.append(np.stack([-330 * (rr / RR) ** 2 + 26 * j + r.normal(0, 3, len(s)), y, z], -1)[ok]); T.append((5.95 + j * 1.0 + (i * .618 % 1) * .30 + .55 * (k[:, 0] / RR - a) / L + r.uniform(0, .04, len(s)))[ok])
            done.append((a, L, w * L, th, .09, j))
    c = np.arange(1, 34); rc = 6.2 * np.sqrt(c); P.append(np.stack([40 + 0 * c, rc * np.cos(c * GA), rc * np.sin(c * GA)], -1)); T.append(5.55 + rc / 36 * .4)                     # 花心：黄金角
    P, T = np.concatenate(P), np.concatenate(T); keep = []
    for i in range(len(P)):
        if all(np.hypot(P[i, 1] - P[k, 1], P[i, 2] - P[k, 2]) > 5.7 for k in keep[-420:]): keep.append(i)
    return P[keep] + FC, T[keep], r.uniform(-.25, .25, len(keep)).astype(np.float32)
FP, FT, FR = formation()
def hero(t): x = -8 + 9.5 * t + 1.1 * max(t - 4.2, 0) ** 1.8; k = float(ss(2, 9, t)); return np.array([x, lerp(-1.2, 0, k), lerp(7.4, x * FC[2] / FC[0] + .2, k)]), .10 * (1 - k)
HT = np.array([4.00, 4.25, 4.50, 4.75, 5.00, 5.25, 3.98])                     # 七个喷口的点火时刻（花心先亮）
def ign(t, T): a = t - T; return np.where(a < 0, 0, (1 - np.exp(-np.maximum(a, 0) / .10)) * (1 + 2.2 * np.exp(-np.maximum(a, 0) / .22))) * .62       # 点火过冲
def surge(t): return 1 + 1.6 * float(ss(9.9, 11, t))
def quake(t):
    """掠顶时的低频震动（弧度）：2.1 与 3.7 赫兹叠加，24 帧下每个来回有六到十一个采样，是隆隆感而不是卡顿"""
    e = .0032 * np.exp(-((t - 1.95) / 1.05) ** 2); w = 2 * np.pi * t; return e * (.65 * np.sin(2.1 * w + .4) + .35 * np.sin(3.7 * w)), e * (.65 * np.sin(2.6 * w + 1.) + .35 * np.sin(4.1 * w + 2.))
def _bake(t): sh = .0035 * np.exp(-((t - 1.9) / 1.2) ** 2); return sh * np.sin(t * 41), sh * np.sin(t * 53 + 1)                                     # 三维层渲染时用的旧震动，合成时抵消
def camera(t, sk=_bake):
    el = np.radians(np.interp(t, [0, 2.6, 4.2, 5.4, 7.0, 8.6, 11], [25, 24, 19.5, 12.5, 7.4, 5.0, 4.4])); el = np.radians(np.mean([np.interp(t + d, [-1, 0, 2.6, 4.2, 5.4, 7.0, 8.6, 11, 12], [25.5, 25, 23.5, 19., 12.5, 7.6, 5.0, 4.4, 4.2]) for d in np.linspace(-.8, .8, 9)])); qa, qe = sk(t); az = np.radians(lerp(3.2, 0, ss(1.5, 7, t))) + qa; el += qe
    pos = np.array([-.8 * t * 0, 0, 0.]); d = np.array([np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)]); return Cam(pos, pos + d, fov=lerp(58, 52, ss(3, 10, t)), roll=lerp(.035, 0, ss(0, 6, t)))
_B = []; P13 = None
def backdrop(t, cam):
    """天空 + 联合星弧线（复用 S05 与 S13 的世界）"""
    if not _B: _B.append(WM.env(1))
    img = frame(); p = WM.WP()
    for k in ('pos', 'r', 'd', 'f'): setattr(p, k, WM.F3_(*getattr(cam, k)))
    p.foc, p.cx, p.cy = cam.foc, cam.cx, cam.cy; p.starB, p.nebB = .55, .20; sd = np.array([.60, .76, .36]); sd /= np.linalg.norm(sd); p.sdir = WM.F3_(*sd); p.scol = WM.F3_(*DENEB); p.sunB = 150.; p.sunR = .012; rows('worm', 'envsky', img, C.byref(p), _B[0], WM.EW, WM.EH, chunk=8)
    alt, dist = 1500., 3300.; th = dist / CT.RP; up = np.array([0, -np.sin(th), np.cos(th)]); pos = up * (CT.RP + alt) - [0, 0, CT.RP]; be = np.arccos(CT.RP / (CT.RP + alt)) - np.radians(2.6); fw = np.array([0, np.cos(th), np.sin(th)]); fw, up = fw * np.cos(be) - up * np.sin(be), up * np.cos(be) + fw * np.sin(be); lf = np.cross(up, fw); R = np.stack([fw, lf, up], 1); c2 = Cam(pos, pos + R @ cam.f, up=R @ [0, 0, 1.], fov=60); c2.r, c2.d, c2.f = R @ cam.r, R @ cam.d, R @ cam.f; c2.foc, c2.cx, c2.cy = cam.foc, cam.cx, cam.cy
    L = frame(); glow = np.zeros((H // 4, W // 4, 3), np.float32); CT.draw_lights(L, c2, 4000., 30., glow); CT.sisters(L, c2, 30., glow); gl = np.ascontiguousarray(sum(cv2.GaussianBlur(glow, (0, 0), s) * a for s, a in ((3, .4), (9, .32), (28, .22)))); q = CT.CP()
    for k in ('pos', 'r', 'd', 'f'): setattr(q, k, CT.F3_(*getattr(c2, k)))
    q.foc, q.cx, q.cy, q.Rp = c2.foc, c2.cx, c2.cy, CT.RP; m = R @ sd; q.moon = CT.F3_(*m); q.moonc = CT.F3_(.10, .135, .20); q.amb = CT.F3_(.0025, .0048, .0095); q.glowk = 1.0; q.air = 1.; q.cloud = .7; q.t = t; G = frame(); mask = np.zeros((H, W), np.float32); rows('city', 'ground', G, C.byref(q), gl, W // 4, H // 4, mask, 2, chunk=8); return img * (1 - mask[..., None]) + G + L * .8
def halos(img, t, cam):
    """引擎光晕：喷口在三维里投影后叠加柔光"""
    h, ro = hero(t); E = []; 
    for i in range(7): a = i * np.pi / 3; y, z = (0, 0) if i == 6 else (1.32 * np.cos(a), 1.12 * np.sin(a)); E.append([h[0] - 12.7, h[1] + y, h[2] + z])
    q, z = cam.project(np.array(E)); k = ign(t, HT) * surge(t); r = cam.foc / np.maximum(z, 3); ok = (z > 3); 
    for sg, e in ((.55, 5.), (1.7, 5.), (5.5, 3.2)): splat(img, q[ok], (AMBER * [1, 1.12, 1.25])[None].astype(np.float32) * (k * e * r ** 2 * .02)[ok][:, None].astype(np.float32), (r * sg)[ok])
    P = FP - [12.7, 0, 0]; q, z = cam.project(P); k = ign(t, FT) * surge(t); r = cam.foc / z; m = (k > .01) & (q[:, 0] > -60) & (q[:, 0] < W + 60) & (q[:, 1] > -60) & (q[:, 1] < H + 60); c = (AMBER * [1, 1.12, 1.25])[None].astype(np.float32); splat(img, q[m], c * (k[m] * 20 * (r[m] / 2.4) ** 2)[:, None].astype(np.float32), 1.15); splat(img, q[m], c * (k[m] * 26 * (r[m] / 2.4) ** 2)[:, None].astype(np.float32), 4.5); return img
_S = {}
def _off(t, sk):
    """震动造成的画面位移（像素）"""
    c0 = camera(t, lambda _: (0., 0.)); q, _ = camera(t, sk).project((c0.pos + c0.f * 1e5)[None]); return np.array([q[0][0] - c0.cx, q[0][1] - c0.cy], np.float32)
def layer(t):
    """舰队层：抵消旧震动、换上低频震动，并用相邻帧光流补 180 度快门的运动模糊"""
    import tween
    d = os.environ.get('S22', f'{CACHE}/s22'); 
    if d not in _S: _S[d] = tween.Seq(d, W, H)
    S = _S[d]; f = t * 24; A = S.at(f)
    if t > 5.2: return A
    B = S.at(f + 1); D = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); fl = D.calc(S.gray(A), S.gray(B), None) - (_off(t + 1 / 24, _bake) - _off(t, _bake)) + (_off(t + 1 / 24, quake) - _off(t, quake)); fl *= (np.clip(A[..., 3:], 0, 1) > .02)
    m = np.hypot(fl[..., 0], fl[..., 1]) + 1e-3; g = lambda x: cv2.GaussianBlur(x, (0, 0), 7); fl = g(fl * m[..., None]) / np.maximum(g(m), 1e-2)[..., None]; fl *= np.minimum(1, 40 / np.maximum(np.hypot(fl[..., 0], fl[..., 1]), 1e-3))[..., None]
    o = _off(t, quake) - _off(t, _bake); yy, xx = np.mgrid[:H, :W].astype(np.float32); xx -= o[0]; yy -= o[1]; o = 0; S5 = np.linspace(-.25, .25, 9)
    for u in S5: o = o + cv2.remap(A, xx - np.float32(u) * fl[..., 0], yy - np.float32(u) * fl[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return np.ascontiguousarray(o / len(S5), np.float32)
GRADE = dict(exp=1.25, bloom=.16, halo=.06, streak=.035, streak_col=(1.0, .72, .42), vig=.40, grain=.024)
def render(t): cam = camera(t, quake); a = layer(t); img = backdrop(t, cam); return halos(img * (1 - np.clip(a[..., 3:], 0, 1)) + a[..., :3], t, cam)
def still(t, fi): return look.finish(render(t), fi, **GRADE)
if __name__ == '__main__':
    if sys.argv[1] == 'comp':
        for a in sys.argv[3:]: look.save(f'{sys.argv[2]}/s22c_{a}.png', still(float(a), 0))
        sys.exit()
    print('ships', len(FP), 'ignite', FT.min(), FT.max())
    for a in sys.argv[2:]: t = float(a); im = halos(backdrop(t, camera(t)), t, camera(t)); look.save(f'{sys.argv[1]}/s22bg_{a}.png', look.finish(im, 0, **GRADE)); print(a, im.max(), im.mean())
