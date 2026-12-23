"""联合星（Unity）的天空：带环巨行星、星野、薄云与大气染色。所有地面镜头共用，保证是同一颗星球。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, ctypes as C, cv2
from core import *; from core import _arg
class GP(C.Structure): _fields_ = [(k, C.c_float) for k in 'cx cy R tilt ringt spin lit haze'.split()] + [('sun', C.c_float * 3), ('col', C.c_float * 12)] + [(k, C.c_float) for k in 'star seed ringk hz'.split()]
COLD = (.030, .050, .095, .10, .15, .24, .30, .37, .50, .86, .84, .82)
def giant(img, cx, cy, R, tilt=.42, ringt=.24, spin=0., lit=1.0, sun=(-.66, .28, .70), col=COLD, ringk=1.25, seed=1.7):
    p = GP(); p.cx, p.cy, p.R, p.tilt, p.ringt, p.spin, p.lit, p.ringk, p.seed = cx, cy, R, tilt, ringt, spin, lit, ringk, seed; p.sun = (C.c_float * 3)(*sun); p.col = (C.c_float * 12)(*col); a = np.zeros(img.shape[:2], np.float32); rows('giant', 'giant', img, C.byref(p), a, chunk=8); return a
_r = np.random.default_rng(77); _n = 42000; SX = np.stack([_r.uniform(-.2, 1.2, _n), _r.uniform(-.2, 1.2, _n)], -1); SF = np.minimum(.010 * _r.random(_n) ** (-1 / 1.10), 9).astype(np.float32); SC = bbody(np.clip(_r.normal(8200, 2600, _n), 3200, 20000))
def sky(w=W, h=H, hor=.62, top=(.0045, .0085, .020), low=(.030, .052, .092), stars=1.0, planet=None, dx=0., cloud=.5, ct=0., glow=None):
    """hor: 地平线高度(0..1)；planet: giant 的参数字典"""
    y = np.linspace(0, 1, h)[:, None, None]; k = np.clip(y / hor, 0, 1.2) ** 2.6; bg = np.array(top) * (1 - k) + np.array(low) * k; img = np.broadcast_to(bg, (h, w, 3)).astype(np.float32).copy(); s = np.zeros((h, w, 3), np.float32); ext = np.clip(1 - (SX[:, 1] / hor) ** 5, 0, 1)
    splat(s, SX * [w, h] + [dx * .3 * w, 0], SC * (SF * stars * ext)[:, None].astype(np.float32), .62 * w / 1920); a = np.zeros((h, w), np.float32); g = np.zeros_like(img)
    if planet: q = dict(planet); q['cx'] = (q['cx'] + dx) * w; q['cy'] *= h; q['R'] *= w; a = giant(g, **q)
    img = img + s * (1 - a[..., None]) + g * (1 - .55 * np.clip(k, 0, 1)); return img, a
if __name__ == '__main__':
    import look, time
    t = time.time(); im, a = sky(planet=dict(cx=.30, cy=.30, R=.24, tilt=.40, ringt=.22), hor=.8); print(time.time() - t, im.max()); look.save('/sp/look/unity.png', look.finish(im, 0, exp=1.2, bloom=.12))
