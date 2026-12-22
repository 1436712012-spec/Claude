"""镜头 07 / 08：秋菊号坠落地。07：灯火通明的残骸，风雪扑面；08：第一个冬天，六波舷窗依次熄灭，孩子提灯也熄了，只剩船首一盏。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp
_S = {}; KEEP = 1                                                             # 最后剩下的那一盏
OFF = [1.75, 2.55, 3.20, 3.72, 4.14, 4.46]; LAN = 5.35; N0 = 250000           # 六波舷窗与提灯的熄灭时刻（局部秒）
def cl(p): return p if os.path.exists(p) else None
def stage(v):
    if v not in _S:
        d = os.environ.get('S07', PL); base = dict(top=(.0022, .0045, .012), low=(.014, .026, .052), stars=.45)
        _S[v] = Stage(f'{d}/s07_wide.exr', 44, dict(hor=.78, planet=dict(cx=.245, cy=.20, R=.215, tilt=.40, ringt=.20, lit=.62), **base), 170, clean=cl(f'{d}/s07_wideb.exr')) if v == 'wide' else Stage(f'{d}/s07_close.exr', 41, dict(hor=.86, planet=dict(cx=.036, cy=-.021, R=.2327, tilt=.40, ringt=.20, lit=.62), **base), 170, clean=cl(f'{d}/s07_closeb.exr'))
    return _S[v]
def wave(i, t): return off(t, OFF[i], .16, .50, i * 1.7) * flick(t, 20 + i, .05)
def lamps(t):
    """亮着的灯：随六波熄灭跌落"""
    if t < OFF[0]: return N0
    if t >= LAN: return KEEP
    st = [250000, 91000, 27400, 6300, 940, 61, 2]; k = sum(t >= o for o in OFF); a = st[k - 1]; b = st[k]; u = min((t - OFF[k - 1]) / .42, 1); return int(round(np.exp(lerp(np.log(a), np.log(b), 1 - (1 - u) ** 3))))
def render(t, view):
    S = stage(view)
    if view == 'wide':
        u = t / 8; L = dict(sky=.62, star=1.25, lan=1.0 * flick(t, 2, .07), tip=.25); dip = 1 - .55 * (np.sin(t * 47) > .1) * (abs(t - 5.35) < .12) - .35 * (abs(t - 6.1) < .05); L.update({f'w{i}': 2.2 * flick(t, 20 + i, .04) * (dip if i in (1, 2, 4) else 1) for i in range(6)}); T = (lerp(-.26, -.12, ease(.06 + .88 * u)), 0, lerp(0., .15, ease(.06 + .88 * u))); rot = tuple(np.array(hand(t, 7, .8)) + [0, -.0075, 0])
        img, z, cam = S.shoot(L, T, rot, 1.06, t, snow_=dict(box=(2.6, 1.5, 6.5), size=.0021, wind=(2.2, .55, -.45), col=(.22, .28, .38), dens=.62, n=21000, near=.12, lamps=[((-.02, .06, 3.0), (3.0, 1.7, .62), .16)]), drift=dict(amp=.60, wind=1.9, scale=.55, zmax=60, floor=.60))
    else:
        u = t / 7; w = [wave(i, t) for i in range(6)]; dark = 1 - np.mean([min(x, 1) for x in w]); lan = off(t, LAN, .20, .62, 3.) * flick(t, 2, .06); L = dict(sky=.62 * (1 + .25 * dark), star=1.25 * (1 + .12 * dark), lan=1.0 * lan, tip=lerp(.25, .95, ss(4.2, 6.2, t)) * flick(t, 3, .03)); L.update({f'w{i}': 2.2 * w[i] for i in range(6)}); T = (lerp(-.012, .020, u), 0, lerp(0., .07, ease(u))); rot = tuple(np.array(hand(t, 8, .8)))
        img, z, cam = S.shoot(L, T, rot, lerp(1.02, 1.05, ease(u)), t, snow_=dict(box=(1.6, .9, 5.0), size=.0016, wind=(.95, .34, -.16), col=(.20, .26, .36), dens=lerp(.62, .34, ss(3.5, 6.6, t)), n=15000, near=.10), drift=dict(amp=.45, wind=1.1, scale=.6, zmax=60, floor=.62))
    return img
def still(t, fi, view='wide'): return look.finish(render(t, view), fi, **{**WARM, 'exp': 1.7 if view == 'wide' else lerp(1.7, 2.15, ss(3.2, 6.4, t))})
if __name__ == '__main__':
    for a in sys.argv[2:]: v, t = a.split('@'); look.save(f'{sys.argv[1]}/s07_{v}_{t}.png', still(float(t), 0, v)); print(a, lamps(float(t)) if v != 'wide' else '')
