"""镜头 24 的机位与花期（银河层与花瓣层共用，保证两套渲染逐像素对齐）"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np
from core import Cam, ease, lerp, ss
HOME = np.array([-.30, -.235]); DUR = 8.0; SCALE = 1.20
def camera(t):
    e = ease(t / DUR * .97 + .02); e2 = ease((t - .8) / (DUR - .6)); a = lerp(-1.95, -1.42, e); el = lerp(.46, 1.44, e2); d = lerp(1.95, 2.52, ease((t - .3) / (DUR - 1.2))) - .16 * ss(5.5, DUR, t); tgt = lerp([.02, .02, 0], [HOME[0], HOME[1], .10], ease((t - .2) / (DUR - 1.4)))
    return Cam(tgt + d * np.array([np.cos(a) * np.cos(el), np.sin(a) * np.cos(el), np.sin(el)]), tgt, fov=50, roll=lerp(-.10, .10, e))
def size(t): return SCALE * np.clip(ss(.5, 7.2, t) ** 1.35 * .965 + .035 * ss(.2, .8, t), 0, 1)       # 花的尺度：从一颗星长到覆盖银河
def bloom(t): return float(.05 + .95 * ss(.9, 6.8, t) ** .80)                                       # 开放度
def reach(t): return float(size(t) * (.34 + .78 * bloom(t)))                                          # 花瓣前沿半径，决定百花何时熄灭
# ---------- 百花：每个异星帝国一种花 ----------
import ctypes as C
from core import lib, _arg
def gal(xy):
    xy = np.ascontiguousarray(xy, np.float32); n = len(xy); d, a, u = (np.empty(n, np.float32) for _ in range(3)); lib('galaxy').gal_eval(_arg(xy), _arg(d), _arg(a), _arg(u), n); return d, a, u
def sample(n, r, p=1.0):
    out = []; got = 0
    while got < n:
        xy = r.uniform(-1.12, 1.12, (2_000_000, 2)).astype(np.float32); d, _, _ = gal(xy); xy = xy[r.random(len(xy)) < np.clip(d ** p / 1.1, 0, 1)]; out.append(xy); got += len(xy)
    return np.concatenate(out)[:n]
HUES = np.array([[1, .10, .42], [.06, .62, 1], [.42, .16, 1], [.05, .85, .42], [1, .10, .10], [.16, .30, 1], [.85, .20, 1], [.10, .90, .82], [.92, .92, 1.0], [.75, .55, 1]])
def empires(n=96):
    r = np.random.default_rng(240); emp = []
    for q in sample(60000, r, .55):
        if .12 < np.hypot(*q) < .98 and np.hypot(*(q - HOME)) > .15 and all(np.hypot(*(q - o['q'])) > .078 for o in emp): emp.append(dict(q=q, rad=r.uniform(.034, .064), kind=int(r.integers(6)), col=HUES[r.integers(len(HUES))] * r.uniform(.8, 1.1), ph=r.uniform(0, 6.28), tilt=r.normal(0, .22, 2)))
        if len(emp) >= n: break
    return emp
EMP = empires(); ED = np.array([np.hypot(*(o['q'] - HOME)) for o in EMP])
_tt = np.linspace(0, DUR, 900); _rr = np.maximum.accumulate([reach(x) for x in _tt]); KILL = np.interp(ED * .97, _rr, _tt)
