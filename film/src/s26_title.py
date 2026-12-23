"""片名「日蚀之菊」：花心先亮起一盏灯，灯沉入黑暗，光像日冕一样绕着花瓣走；片名落在蚀影里。144.5–151 秒。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp
_P = []; DUR = 6.5
def dust(img, t, L):
    """金尘：沿花瓣方向缓慢外飘，被日冕照亮"""
    r = np.random.default_rng(26); n = 900; th, z, v, ph = r.uniform(0, 6.28, n), r.uniform(.6, 2.6, n), r.uniform(.010, .034, n), r.uniform(0, 6.28, n); rr = np.mod(r.random(n) + v * t * 1.6, 1.0) ** .6 * 1.25; a = th + .05 * t; xy = np.c_[W / 2 + np.cos(a) * rr * max(W, H) * .56 / z ** .3, H / 2 + np.sin(a) * rr * W * .40 / z ** .3]; tw = .45 + .55 * np.sin(ph + t * (1.5 + 2 * v * 30)) ** 2; e = tw * np.clip((rr - .16) / .2, 0, 1) * np.clip((1.2 - rr) / .3, 0, 1) * L; s = np.clip(1.0 / z * 1.9, .6, 3.4); splat(img, xy, (np.array([1., .62, .24]) * (e * s ** 2 * 2.6)[:, None]).astype(np.float32), s.astype(np.float32))
R0 = .425 if W > H else 400 / 1920; TH0 = -2.30                                                        # 黑月半径（画高的比例）；钻石环的方位（左上）
def _geo():
    yy, xx = np.mgrid[:H, :W].astype(np.float32); dx, dy = (xx - W / 2) / H, (yy - H / 2) / H; r = np.hypot(dx, dy); dt = np.abs((np.arctan2(dy, dx) - TH0 + np.pi) % (2 * np.pi) - np.pi); return r, dt.astype(np.float32), np.arctan2(dy, dx).astype(np.float32)
def render(t):
    if not _P: _P.extend([Plate(os.environ.get('S26', f'{PL}/title.exr'), fov=40), _geo()])
    P, (r, dt, th) = _P; f = 2 * np.pi * (np.arange(10) + .5) / 10; fade = 1 - ss(5.45, 6.25, t); ph = TH0 + .30 * max(t - 1.2, 0); front = lerp(0, np.pi + 1.05, ease((t - .75) / 1.55)); lit = np.clip((front - dt) / 1.0, 0, 1) ** 1.4 if t > .75 else np.zeros_like(dt)
    dl = lambda q: np.abs((-f - q + np.pi) % (2 * np.pi) - np.pi); w = 1.5 * np.exp(-(dl(ph) / .9) ** 2) + .8 * np.exp(-(dl(ph + np.pi) / .7) ** 2) + .14; c = P.light(**{f'r{i}': float(w[i]) for i in range(10)}); y, p, q = hand(t, 26, .25); v = cam2d(np.dstack([c, P.a]), lerp(1.07, 1.17, ease(.15 + .7 * t / DUR)), y * .4, p * .4, .006 * t); img = v[..., :3]
    lobe = .16 + 1.0 * np.exp(-(np.abs((th - ph + np.pi) % (2 * np.pi) - np.pi) / .95) ** 2) + .55 * np.exp(-(np.abs((th - ph + 2 * np.pi) % (2 * np.pi) - np.pi) / .75) ** 2); wave = 1 + 2.2 * np.exp(-((front - .35 - dt) / .30) ** 2) * (1 - ss(1.9, 2.5, t)); edge = np.clip((r - R0) * H / 1.6 + .5, 0, 1); fall = 1.25 * np.exp(-np.maximum(r - R0, 0) / .34) + .10; G = (edge * lit * lobe * wave * fall * fade).astype(np.float32); img = np.ascontiguousarray(img * G[..., None], np.float32)
    rim = np.exp(-((r - R0) * H / 1.7) ** 2) * (.35 + 2.4 * lobe) * lit * wave + np.exp(-np.abs(r - R0) * H / 16.) * .10 * lobe * lit * wave * (r > R0); img += (rim * fade)[..., None].astype(np.float32) * np.array([1., .66, .32], np.float32)
    bead = ss(.02, .09, t) * (1 + 1.5 * np.exp(-max(t - .06, 0) / .10)) * (1 - .55 * ss(1.0, 2.4, t)) * (1 - ss(6.05, 6.42, t)) * flick(t, 26, .04); bt = TH0 + .30 * max(t - 1.2, 0); bp = np.array([[W / 2 + np.cos(bt) * R0 * H, H / 2 + np.sin(bt) * R0 * H]]); splat(img, np.repeat(bp, 4, 0), (np.array([[1., .86, .64], [1., .66, .30], [1., .56, .22], [1., .50, .18]]) * np.array([[1500.], [2600.], [5200.], [9500.]]) * bead).astype(np.float32), np.array([3.2, 9., 30., 95.], np.float32) * max(W, H) / 1920); dust(img, t, float(ss(1.2, 2.4, t) * fade) * .8); return img
def still(t, fi): return look.finish(render(t), fi, exp=1.0, bloom=.17, halo=.08, streak=.05, streak_col=(1., .7, .4), grain=.022, vig=.30)
if __name__ == '__main__':
    for a in sys.argv[2:]: look.save(f'{sys.argv[1]}/s26_{a}.png', still(float(a), 0)); print(a)
