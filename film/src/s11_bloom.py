"""镜头 11：霜里长出第一朵菊。0–6.4 秒推近花苞，6.4–12 秒绽放；花一开，灯就可以灭了。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp
import tween, s09_lamp as N
_Q = []; DUR = 12.0
def bloom(t): return float(ss(6.4, 11.9, t))
def render(t):
    if not _Q: _Q.extend([tween.Seq(os.environ.get('S11', f'{CACHE}/s11'), W, H), N.backdrop()])
    v = _Q[0].at(t * 24); a = np.clip(v[..., 3:], 0, 1); b = bloom(t); bg = cam2d(_Q[1], 1.12, .02 - .05 * b, -.10 * b) * (1 + .8 * b); img = np.ascontiguousarray(bg * (1 - a) + np.maximum(v[..., :3], 0), np.float32); Z = np.full((H, W), 50., np.float32); fo = .5 * W / np.tan(np.radians(30 + 7 * b) / 2); I = np.eye(3, 4, dtype=np.float32); snow(img, t, Z, (I, I, fo), n=3600, box=(2.6, 1.35, 5.2), size=.0062, wind=(lerp(.34, .05, b), lerp(.16, -.10, b), -.03), col=np.array([.10, .135, .20]) * (1 - b) + np.array([.62, .36, .12]) * b, dens=lerp(.55, .8, b), near=.55, seed=11)      # 花开以后，雪花成了向上飘的金屑
    return img
def still(t, fi): return look.finish(render(t), fi, exp=1.0, bloom=lerp(.15, .19, bloom(t)), halo=.06, streak=.018, streak_col=(1., .7, .4), grain=.022)
if __name__ == '__main__':
    for a in sys.argv[2:]: look.save(f'{sys.argv[1]}/s11_{a}.png', still(float(a), 0)); print(a)
