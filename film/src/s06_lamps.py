"""镜头 06：六艘船的应答灯。01–04 依次熄灭，06 挣扎了一下也灭了，只剩 05。只做二维推移（浅景深画面里深度不可靠）。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp
OFF = {1: .95, 2: 1.55, 3: 2.15, 4: 2.75, 6: 4.55}; _P = []
def lamp(i, t):
    if i == 5: return flick(t, 5, .035) * (1 - .10 * np.exp(-((t - 4.62) / .10) ** 2)) * lerp(1, 1.25, ss(4.7, 5.8, t))
    b = off(t, OFF[i], .13, .42, i * 2.1) * flick(t, i, .04)
    if i == 6 and 3.5 < t < OFF[6]: r = np.random.default_rng(int(t * 24) // 2); b *= lerp(1, .28, ss(3.5, 4.4, t)) * (1 - .75 * (r.random() < .38))            # 最后一声没等到的应答
    return b
def lamps(t): return 6 - sum(t >= o for o in OFF.values())
def render(t):
    if not _P: _P.append(Plate(os.environ.get('S06', f'{PL}/s06.exr'), fov=47))
    P = _P[0]; k = {f'k{i}': lamp(i, t) for i in range(1, 7)}; dark = 1 - np.mean([min(k[f'k{i}'], 1) for i in (1, 2, 3, 4, 6)]); c = P.light(amb=1 + .30 * dark, **k); u = ease(np.clip(t / 6.2, 0, 1)); y, p, r = hand(t, 6, .55)
    return cam2d(c, lerp(1.03, 1.20, u), dx=lerp(.0, FX, u) + y * .8, dy=lerp(.004, FY, u) + p * .8, rot=r * .6)
FX, FY = .018, .012
def still(t, fi): return look.finish(render(t), fi, exp=lerp(1.2, 1.38, ss(2.6, 5.4, t)), bloom=.17, halo=.065, streak=.025, streak_col=(1., .7, .4), grain=.022)
if __name__ == '__main__':
    for a in sys.argv[2:]: look.save(f'{sys.argv[1]}/s06_{a}.png', still(float(a), 0)); print(a, lamps(float(a)))
