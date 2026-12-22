"""镜头 04：六艘方舟，每一艘都以花为名。地球晨线 (ISPC) + 方舟 (Cycles) 合成。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np
from core import *; import look, earth
from earth import ll
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache'); DUR = 8.0
import cv2
_r = np.random.default_rng(4); _n = 26000
ST = np.stack([_r.uniform(-1.1, 1.1, _n), _r.uniform(-.6, .6, _n)], -1); SF = np.minimum(.012 * _r.random(_n) ** (-1 / 1.15), 8).astype(np.float32); SC = bbody(np.clip(_r.normal(7000, 2200, _n), 3000, 18000))
def sun_px(cam, s): z = s @ cam.f; return cam.cx + cam.foc * (s @ cam.r) / z, cam.cy + cam.foc * (s @ cam.d) / z
def sun_el(t): return float(lerp(-.55, 1.35, ease(.1 + .85 * t / DUR)))       # 太阳相对几何地平线的高度角
def plate(t, aa=2):
    """低轨道看日出：地平线压在画面下三分之一，太阳在右侧刚要出来"""
    u = t / DUR; pos = ll(8 + .5 * u, 100 + 1.6 * u, 1.085); fwd = ll(24, 128, 1.0) - pos; fwd /= np.linalg.norm(fwd); up = pos / np.linalg.norm(pos)
    cam = Cam(pos, pos + fwd * 1.0 + up * -.02, up=up, fov=62, roll=lerp(.16, .13, u), shift=(0, .185))
    img = frame(); fh = cam.f - (cam.f @ up) * up; fh /= np.linalg.norm(fh); rh = np.cross(fh, up); dip = np.arccos(1 / np.linalg.norm(pos)); az, el = np.radians(24.), -dip + np.radians(sun_el(t)); s = np.cos(el) * (np.cos(az) * fh + np.sin(az) * rh) + np.sin(el) * up
    tr = earth.draw(img, cam, sun=tuple(s), sunc=(9, 8.6, 8.2), moon=ll(40, 20), moonc=(.02, .03, .05), grow=1.0, light=.05, cloud=.75, ctime=t * .02, airglow=.5, aa=aa)
    lim = cv2.dilate((tr <= 0).astype(np.uint8), np.ones((9, 9))) & cv2.dilate((tr > 0).astype(np.uint8), np.ones((9, 9))); med = cv2.medianBlur(np.ascontiguousarray(img), 5); sx, sy = sun_px(cam, s); yy, xx = np.mgrid[:H, :W]; ref = cv2.blur(cv2.erode(med.max(-1), np.ones((1, 61))), (61, 1)); bad = (lim > 0) & (img.max(-1) > 1.9 * ref + .06) & (np.hypot(xx - sx, yy - sy) > 24); bad = cv2.dilate(bad.astype(np.uint8), np.ones((3, 5))) > 0; low = cv2.erode(img, np.ones((3, 81))); img[bad] = low[bad]
    st = frame(); splat(st, np.stack([W / 2 + (ST[:, 0] - .01 * u) * W / 2, H / 2 + ST[:, 1] * W / 2], -1), SC * SF[:, None], .64); img += st * tr[..., None] ** 1.5 * .8; return img, cam
# ---------- 方舟编队（相机坐标系：X 右, Y 前, Z 上；单位 = 百米） ----------
ARKS = [((-5.5, 50., .4), 17., 0.), ((19., 82., 4.6), 15., .4), ((-19., 104., 9.6), 19., 1.1), ((50., 128., 8.6), 14., 2.0), ((8., 158., 16.5), 16., .8), ((-46., 176., 21.), 18., 2.6)]      # 位置, 航向角, 滚转
def ark_pose(i, t): (x, y, z), h, r = ARKS[i]; a = np.radians(h); k = .55 * t; return np.array([x + np.cos(a) * k, y + np.sin(a) * k, z + .02 * t]), a, r + .012 * t
def cam_pose(t): u = t / DUR; return np.array([lerp(-7.5, 4.5, ss(-.15, 1.12, u)), lerp(3., -4., u), lerp(-1.4, 1.2, u)]), np.array([lerp(-5.0, 6.5, ss(-.1, 1.1, u)), 70., lerp(1.6, 3.2, u)])
FOV = 42
def comp(t, layer):
    img, cam = plate(t); a = np.clip(layer[..., 3:], 0, 1); return img * (1 - a) + layer[..., :3]
GRADE = dict(exp=1.15, bloom=.14, halo=.05, streak=.035, streak_col=(.75, .85, 1.0), vig=.40, grain=.026)
_Q = []
def still(t, fi):
    if not _Q: import tween; _Q.append(tween.Seq(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache', 's04_fleet'), W, H))
    return look.finish(comp(t, _Q[0].at(t * 24)), fi, **GRADE)
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]:
        q = time.time(); im, c = plate(float(a)); look.save(f'{sys.argv[1]}/s04_{a}.png', look.finish(im, 0, exp=1.0, bloom=.14, halo=.05, streak=.03)); print(a, round(time.time() - q, 2), im.max(), im.mean())
