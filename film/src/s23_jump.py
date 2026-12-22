"""镜头 23：跃迁。舰队由花心向外一圈圈射入消失点 → 闪光与涟漪 → 黄金角光隧道 → 坍缩成银河里那一颗金色的星（接 S24）。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
import s22_fleet as F
from s22_fleet import *
from core import ss, ease, lerp, AMBER, DENEB, streaks, splat
DUR = 3.0; T0 = 11.0; STAR = np.array([685., 570.]) * W / 1920; _C = {}
CAM = camera(T0); X_ = np.array([1., 0, 0]); VP = np.array([CAM.cx + CAM.foc * (CAM.r @ X_) / (CAM.f @ X_), CAM.cy + CAM.foc * (CAM.d @ X_) / (CAM.f @ X_)])
_r = np.random.default_rng(23); RHO = np.hypot(FP[:, 1] - FC[1], FP[:, 2] - FC[2]); DL = .10 + .34 * (RHO / 470) ** .8 + _r.uniform(0, .04, len(FP)); HD = .56; WARM_ = (AMBER * [1, 1.12, 1.25]).astype(np.float32)
def run(tau): tau = np.maximum(tau, 0); return 18 * tau + 24 * (np.exp(8.6 * np.minimum(tau, 1.05)) - 1)
def ships(img, t):
    P = np.concatenate([FP, [hero(T0)[0]]]) - [12.7, 0, 0]; D = np.r_[DL, HD]; big = np.r_[np.ones(len(FP)), 9.]; tau = t - D
    p1 = P + run(tau)[:, None] * X_; p0 = P + run(tau - .11)[:, None] * X_; a, z0 = CAM.project(p0); b, z1 = CAM.project(p1); s, _ = CAM.project(P); surge_ = 1 + 3.2 * np.exp(-((tau) / .05) ** 2); e = 330 * big * surge_ * np.exp(-np.maximum(tau - .45, 0) / .10); r = CAM.foc / z1; m = tau < 1.0
    streaks(img, a[m], b[m], (WARM_[None] * (e * (np.clip(r, .25, 3) / 2.4) ** 1.1)[:, None])[m].astype(np.float32), np.clip(1.2 * r / 2.4 * np.sqrt(big), .55, 7)[m].astype(np.float32))
    g = .55 * np.clip(tau / .06, 0, 1) * np.exp(-np.maximum(tau - .16, 0) / .20); m = (tau > 0) & (g > .004); streaks(img, s[m], b[m], (WARM_[None] * [1.0, .82, .62] * (230 * g * np.sqrt(big))[:, None])[m].astype(np.float32), .62)       # 残留的光迹：一朵由直线织成的菊
_n = 5600; _k = np.arange(1, _n + 1); _a = _k * GA; _rad = 1.1 + 9.5 * (_k / _n) ** .5 * _r.uniform(.96, 1.04, _n); _z = _r.random(_n) * 420; _c = np.where((_r.random(_n) < .74)[:, None], AMBER * [1, 1.1, 1.2], DENEB * .9).astype(np.float32) * _r.lognormal(-.25, .7, _n)[:, None].astype(np.float32)
_tt = np.linspace(0, DUR, 721); _v = 1050 * ss(.80, 1.35, _tt) ** 1.5 * (1 - ss(2.15, 2.72, _tt)) ** 1.3; _s = np.cumsum(_v) * (_tt[1] - _tt[0])
def tunnel(img, t):
    on = ss(.80, 1.02, t) * (1 - ss(2.62, 2.86, t)); 
    if on <= 0: return
    v, s = np.interp(t, _tt, _v), np.interp(t, _tt, _s); z = np.mod(_z - s, 420) + .45; L = v * .040 + .02; c = lerp(VP, STAR, ease(ss(2.05, 2.75, t))); q = (1 - .94 * ss(2.25, 2.80, t)); tw = _a + .55 * (t - .8) ** 1.4; f = CAM.foc * .62; z2 = z + L; A = np.stack([c[0] + np.cos(tw) * _rad * f / z2 * q, c[1] + np.sin(tw) * _rad * f / z2 * q], -1); B = np.stack([c[0] + np.cos(tw + .010) * _rad * f / z * q, c[1] + np.sin(tw + .010) * _rad * f / z * q], -1)
    B = A + (B - A) * np.minimum(1, 2400 / np.maximum(np.hypot(*(B - A).T), 1))[:, None]; fade = np.clip((420 - z) / 130, 0, 1) * np.clip(z / 3, .10, 1); m = (np.abs(A[:, 0] - W / 2) < W * 1.2) & (np.abs(A[:, 1] - H / 2) < H * 1.5); streaks(img, A[m], B[m], (_c * (on * fade * 95)[:, None])[m].astype(np.float32), np.clip(26 / z[m], .5, 4.2).astype(np.float32))
def zoomblur(img, amt, n=9):
    if amt < .002: return img
    out = 0
    for i in range(n): k = 1 + amt * i / (n - 1); out = out + cv2.warpAffine(img, np.array([[k, 0, VP[0] * (1 - k)], [0, k, VP[1] * (1 - k)]], np.float32), (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out / n
def render(t):
    if 'bg' not in _C: _C['bg'] = np.ascontiguousarray(backdrop(T0, CAM), np.float32); _C['hull'] = layer(T0); y, x = np.mgrid[:H, :W].astype(np.float32); _C['xy'] = (x, y); _C['r'] = np.hypot(x - VP[0], y - VP[1])
    r = _C['r']; h = _C['hull']; dly = .10 + .34 * (r / (470 / FC[0] * CAM.foc)) ** .8; gone = np.clip((t - dly) / .05, 0, 1); gone = np.where(r < 60 * W / 1920, np.clip((t - HD) / .05, 0, 1), gone)[..., None]; h = h * (1 - gone); img = _C['bg'] * (1 - np.clip(h[..., 3:], 0, 1)) + h[..., :3]; img = np.ascontiguousarray(img, np.float32)
    if t < .75: st = frame(); halos(st, T0, CAM); img += st * (1 - gone)
    ring = t - .70
    if ring > 0:                                                              # 空间涟漪：引力波似的折射环
        R, th, am = 1500 * (1 - np.exp(-ring / .30)), 46 + 240 * ring, 46 * np.exp(-ring / .26); w = am * np.sin(np.clip((r - R) / th, -1, 1) * np.pi) * np.exp(-((r - R) / th) ** 2); x, y = _C['xy']; img = cv2.remap(img, (x + (x - VP[0]) / np.maximum(r, 1) * w).astype(np.float32), (y + (y - VP[1]) / np.maximum(r, 1) * w).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); img = np.ascontiguousarray(img * (1 + .9 * np.exp(-((r - R) / th) ** 2) * np.exp(-ring / .22))[..., None], np.float32)
    k = float(ss(.82, 1.35, t)); img = np.ascontiguousarray(zoomblur(img, .9 * k) * (1 - ss(.92, 1.42, t)), np.float32)
    ships(img, t)
    fl = np.exp(-max(t - .74, 0) / .13) * ss(.60, .74, t); c = lerp(VP, STAR, ease(ss(2.05, 2.75, t)))
    for sg, e in ((3, 900), (16, 9000), (75, 60000), (330, 260000)): splat(img, VP[None], (np.array([[1.0, .80, .55]]) * e * fl).astype(np.float32), sg * W / 1920)
    tunnel(img, t); core_ = ss(.9, 1.6, t) * (1 - ss(2.3, 2.85, t))
    for sg, e in ((5, 260), (38, 3600), (170, 22000)): splat(img, c[None], (np.array([[1.0, .70, .36]]) * e * core_ * (1 + .1 * np.sin(t * 60))).astype(np.float32), sg * W / 1920)
    star = ss(2.45, 2.8, t); splat(img, STAR[None], (np.array([[1.0, .72, .34]]) * 60 * star).astype(np.float32), 1.7); splat(img, STAR[None], (np.array([[1.0, .70, .32]]) * 220 * star * (1 - .8 * ss(2.8, 3.0, t))).astype(np.float32), 9.)
    g = float(ss(2.55, 3.0, t))
    if g > 0:
        import s24_galaxy as G
        if 'gal' not in _C: _C['gal'] = np.ascontiguousarray(G.render(0.), np.float32) * (1.45 / GRADE['exp'])
        img += _C['gal'] * g
    return img
def still(t, fi): return look.finish(render(t), fi, **{**GRADE, 'bloom': .18, 'streak': lerp(.035, .06, ss(0, .7, t)) * (1 - .6 * ss(1.0, 2.6, t)), 'sat': 1.2})
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]: q = time.time(); im = still(float(a), 0); look.save(f'{sys.argv[1]}/s23_{a}.png', im); print(a, round(time.time() - q, 2))
