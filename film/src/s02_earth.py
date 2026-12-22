"""镜头 02/03：公元 200 年的地球之夜。没有一盏灯，只有乌巢的火；然后两千年的灯火蔓延。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np
from core import *; import look, earth
from earth import ll
FIRE = ll(35.3, 114.2, 1.0006)
def camera(t):
    """t 0..1：贴近乌巢缓慢漂移；1..2：灯火蔓延时向后拉开，露出整条晨昏线"""
    a = np.clip(t, 0, 1); b = ease(np.clip(t - 1, 0, 1)); d = .045 * (a - .5)
    pos = ll(lerp(19.5, 4.0, b) + d * 20, lerp(122.5, 118.0, b) - d * 40, lerp(1.150, 1.62, b) - .010 * a); tgt = ll(lerp(36.6, 30.0, b), lerp(112.6, 110.0, b), 1.0)
    return Cam(pos, tgt, up=ll(66, 108), fov=lerp(48, 50, b), shift=(0, .035 * (1 - b)))
_r = np.random.default_rng(11); _n = 60000
ST = np.stack([_r.uniform(-1.6, 1.6, _n), _r.uniform(-1.2, 1.2, _n)], -1); SF = np.minimum(.02 * _r.random(_n) ** (-1 / 1.15), 14).astype(np.float32); SC = bbody(np.clip(_r.normal(7000, 2200, _n), 3000, 18000))
def sky(img, tr, dx=0, dy=0, k=1.0):
    s = frame(); splat(s, np.stack([W / 2 + (ST[:, 0] + dx) * W / 2, H / 2 + (ST[:, 1] + dy) * W / 2], -1), SC * (SF * k)[:, None], .64); img += s * tr[..., None] ** 1.5
def fire(img, cam, s, k):
    xy, z = cam.project(np.array([FIRE], np.float32)); fl = .80 + .13 * np.sin(s * 23.1) + .09 * np.sin(s * 41.7 + 1) + .07 * np.sin(s * 9.3)
    for sg, a in ((.85, 34.), (2.2, 16.), (6.5, 14.), (17., 13.)): splat(img, xy, np.array([[1.0, .40, .085]]) * a * k * fl, sg)
def render(s, t, grow=0., firek=1., cloudspeed=1., aa=2):
    """s 秒(决定闪烁与云), t 镜头进度"""
    cam = camera(t); img = frame(); mk = .10
    tr = earth.draw(img, cam, sun=ll(-12, -78), sunc=(4, 4, 4), moon=ll(14, 158), moonc=(.62 * mk, .82 * mk, 1.18 * mk), grow=grow, light=.042, cloud=.80, ctime=s * .02 * cloudspeed, airglow=.85, aa=aa)
    sky(img, tr, dx=.02 * t, dy=.0, k=.55)
    if firek > 0: fire(img, cam, s, firek)
    return img
GRADE = dict(exp=3.6, bloom=.12, halo=.05, streak=.02, streak_col=(1.0, .62, .3), vig=.46, grain=.030)
def still(t, fi):
    """0-10.5 秒：乌巢一点火；10.5-16 秒：两千年灯火蔓延"""
    import shutter
    def at(t): u = np.clip((t - 10.5) / 5.5, 0, 1); return render(t + 13, t / 10.5 if t < 10.5 else 1 + u, grow=float(.02 * (u > 0) + .98 * (u ** 1.15)), firek=float(ss(.3, 1.5, t) * (1 - ss(.10, .45, u))))
    return look.finish(shutter.accum(at, t, 3) if 11.3 < t < 15.2 else at(t), fi, **GRADE)
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]:
        s, t, g, f = map(float, a.split(',')); q = time.time(); im = render(s, t, g, f); look.save(f'{sys.argv[1]}/s02_{a.replace(",", "_")}.png', look.finish(im, int(s * 24), **GRADE)); print(a, round(time.time() - q, 2), 's', im.max(), im.mean(), np.isnan(im).sum())
