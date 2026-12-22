"""镜头 09：只剩这一盏。风雪里的灯笼，灯下已有一枚没人注意的芽。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp
_P = []; DUR = 7.5
def backdrop():
    """失焦的夜空：巨行星一角 + 天色"""
    w, h = int(W * 1.12), int(H * 1.12); s = unity.sky(w, h, hor=.90, top=(.0016, .0034, .0095), low=(.010, .020, .042), stars=.0)[0]; s = cv2.GaussianBlur(s, (0, 0), 11 * W / 1920); r = np.random.default_rng(9); n = 110; splat(s, np.stack([r.uniform(0, w, n), r.uniform(0, h * .7, n)], -1), (bbody(np.clip(r.normal(8000, 2500, n), 3200, 20000)) * r.lognormal(1.2, .8, n)[:, None]).astype(np.float32), 5.5 * W / 1920); return s
def flame(t):
    """电压不稳：两次几乎熄灭，又自己亮回来"""
    b = flick(t, 9, .06)
    for a, d in ((1.35, .62), (4.65, .80)): b *= 1 - d * np.exp(-((t - a) / .13) ** 2) - .35 * d * np.exp(-((t - a - .32) / .07) ** 2)
    return b
def render(t):
    if not _P: _P.extend([Plate(os.environ.get('S09', f'{PL}/s09.exr'), fov=31), backdrop()])
    P, S = _P; u = ease(np.clip(t / (DUR + .4), 0, 1)); L = flame(t); c = np.dstack([P.light(sky=1.0, lamp=L), P.a]); y, p, r = hand(t, 9, .6); z = lerp(1.02, 1.17, u); dx, dy = lerp(-.010, .012, u) + y * .8, lerp(-.004, .006, u) + p * .8; v = cam2d(c, z, dx, dy, r * .5); a = np.clip(v[..., 3:], 0, 1); bg = cam2d(S, 1.12 * lerp(1.0, 1.03, u), dx * .25, dy * .25); img = np.ascontiguousarray(bg * (1 - a) + np.maximum(v[..., :3], 0), np.float32)
    fo = P.foc() * W / P.w * z; Z = np.full((H, W), 50., np.float32); snow(img, t, Z, (np.eye(3, 4, dtype=np.float32), np.eye(3, 4, dtype=np.float32), fo), n=3800, box=(4.6, 2.4, 11.), size=.013, wind=(.85, .34, -.10), col=(.10, .135, .20), dens=.6, near=1.0, lamps=[((.42, .30, 6.7), (4.2 * L, 2.35 * L, .82 * L), 1.05)], seed=9); return img
def still(t, fi): return look.finish(render(t), fi, exp=1.0, bloom=.16, halo=.07, streak=.022, streak_col=(1., .7, .4), grain=.022)
if __name__ == '__main__':
    for a in sys.argv[2:]: look.save(f'{sys.argv[1]}/s09_{a}.png', still(float(a), 0)); print(a)
