"""镜头 25：尾声。两千年后的地球夜空。先是一颗，再是漫天，跃迁闪光开成金菊；落点按黄金角旋开，整片天空仍是一朵花。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'engine'))
import numpy as np, cv2, earth, look
from core import *
from core import ss, ease, lerp
from s02_earth import ll, sky
DUR = 14.0; T1 = 9.9; N = 190; GA = 2.399963; _C = {}; CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache')
_r = np.random.default_rng(25); _i = np.arange(N); C0 = np.array([.455, .270]); RAD = .052 * np.sqrt(_i) ** 1.06; PX = C0[0] + RAD * np.cos(_i * GA + .6) * 1.18 + _r.normal(0, .008, N) * (_i > 0); PY = C0[1] + RAD * np.sin(_i * GA + .6) * 1.18 * 1.55 + _r.normal(0, .012, N) * (_i > 0)
SZ = np.r_[.108, .050 * _r.lognormal(-.18, .46, N - 1) * np.clip(1.20 - .004 * _i[1:], .6, 1.2)]; BT = T1 + 3.55 * np.log1p(_i) / np.log1p(N); BT[1:4] += [.10, .02, -.03]; VW = _r.choice(3, N, p=(.45, .35, .20)); VW[0] = 0; RO = _r.uniform(0, 6.28, N); RT = np.where(VW == 0, RO, np.arctan2(PY - C0[1], PX - C0[0]) * .0 + _r.normal(0, .5, N))
def camera(t):
    u = float(ease(np.clip(t / (DUR + 1), 0, 1))); pos = ll(8 + .6 * u, 118 + 2.2 * u, 1.215 + .02 * u); fwd = ll(40, 108, 1.) - pos; up = pos / np.linalg.norm(pos); fh = fwd - (fwd @ up) * up; fh /= np.linalg.norm(fh); a = -np.arccos(1 / np.linalg.norm(pos)) + np.radians(lerp(2.2, 4.6, u)); return Cam(pos, pos + np.cos(a) * fh + np.sin(a) * up, up=up, fov=52, roll=lerp(.045, .015, u))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blender')); import mum
NOP = 30; NP, SG = 132, 10
def _lines():
    """金菊的光迹：三维花瓣中轴线，按开放度预算 30 级"""
    L = []
    for v in range(3):
        m = mum.Mum(n=NP, seg=SG, cross=3, seed=31 + v, width=.05, wild=.20, swirl=.34, length=(.20, 1.10), droop=.78, tip=.95); q = []
        for i in range(NOP): m.verts(float(.03 + .97 * i / (NOP - 1))); q.append(m.ctr.copy())
        L.append((np.array(q, np.float32), m.u.copy(), m.rnd.copy()))
    return L
LN = _lines(); _t = _r.uniform(0, .95, N) ** 1.2; _t[0] = .12; _ax = _r.uniform(0, 6.28, N); LIFE = np.r_[4.6, _r.uniform(1.3, 2.4, N - 1)]
def glowlevel(t): d = np.maximum(t - BT, 0); return float(np.sum(np.where(t > BT, (1 - np.exp(-d / .20)) * (.35 + 1.3 * np.exp(-d / (LIFE * .8))) * (SZ / .06) ** 2, 0)))
def flowers(img, t):
    A, B, K, S_ = [], [], [], []; sp, sc, ss_ = [], [], []
    for i in range(N):
        a = t - BT[i]
        if a <= 0: continue
        cx, cy, s = PX[i] * W + 6 * (t - T1) * (PX[i] - .5), PY[i] * H - 10 * ss(9, 14, t), SZ[i] * W * (1 + .045 * a); L, u, rn = LN[i % 3]; op = 1 - np.exp(-a / (.42 if i else .62)); k = op * (NOP - 1); j = min(int(k), NOP - 2); q = (L[j] * (1 - (k - j)) + L[j + 1] * (k - j)) * (.35 + .65 * op); q = q - [0, 0, .25 * op]
        c, n = np.cos(_t[i]), np.sin(_t[i]); ca, sa = np.cos(_ax[i]), np.sin(_ax[i]); r = q @ np.array([[ca, -sa * c, sa * n], [sa, ca * c, -ca * n], [0, n, c]], np.float32); xy = r[..., :2] * s * .92 + [cx, cy]; g = (np.arange(SG) + .5) / SG; decay = np.exp(-a / LIFE[i]); hot = np.exp(-a / .22); tw = 1 + .5 * np.sin(a * (14 + 9 * rn) + rn * 40) * np.clip(a / .8, 0, 1)
        e = ((.16 + 1.7 * g ** 2.6)[None] * (.55 + .45 * u)[:, None] * tw[:, None]) * (1.15 * decay + 2.6 * hot + .055) * (.55 + .45 * np.clip((r[:, 1:, 2] + r[:, :-1, 2]) * .5 + .5, 0, 1)); ln = np.hypot(*(xy[:, 1:] - xy[:, :-1]).reshape(-1, 2).T); col = np.array([1.0, .56, .15]) * (1 - .75 * hot) + np.array([1.0, .86, .62]) * .75 * hot; A.append(xy[:, :-1].reshape(-1, 2)); B.append(xy[:, 1:].reshape(-1, 2)); K.append(col[None] * (e.ravel() * ln * 2.0 * (s / 90) ** -.10)[:, None]); S_.append(np.full(len(ln), np.clip(s / 150, .55, 1.25)))
        G = np.array([1.0, .66, .28]); f = np.exp(-a / .13); sp += [(cx, cy)] * 3; sc += [G * (s * 2.4 * (.35 + decay) + 420 * f * (s / 80) ** 1.3), G * s ** 2 * (.020 * decay + .10 * f), G * s ** 2 * (.030 * decay + .10 * f)]; ss_ += [max(s * .022, .75), s * .26, s * .85]
    if A: streaks(img, np.concatenate(A), np.concatenate(B), np.concatenate(K).astype(np.float32), np.concatenate(S_).astype(np.float32)); splat(img, np.array(sp), np.array(sc, np.float32), np.array(ss_, np.float32))
def fleet(img, t):
    """地联的轨道警戒：几串冷白的小灯，听见动静后开始移动"""
    r = np.random.default_rng(2); n = 26; x = r.uniform(.05, .95, n) + .0035 * t * r.choice([-1, 1], n) * (1 + 3 * ss(6, 12, t)); y = .56 + .05 * r.random(n) + .30 * (x - .5) ** 2 + r.uniform(-.02, .10, n); b = r.uniform(.5, 1.4, n) * (.75 + .25 * np.sin(t * r.uniform(1, 3, n) + r.uniform(0, 6, n))); splat(img, np.stack([x * W, y * H], -1), (np.array([.62, .82, 1.25])[None] * (b * 1.25)[:, None]).astype(np.float32), .95)
def render(t):
    cam = camera(t); img = frame(); mk = .10; kw = dict(sun=ll(-12, -78), grow=1.0, cloud=.80, ctime=.32 + t * .0045); tr = earth.draw(img, cam, sunc=(4, 4, 4), moon=ll(14, 158), moonc=(.62 * mk, .82 * mk, 1.18 * mk), light=.042, airglow=.85, aa=2, **kw); B = min(glowlevel(t) / 95, 1.3)
    if B > .002: g = frame(); earth.draw(g, cam, sunc=(0, 0, 0), moon=tuple(cam.pos / np.linalg.norm(cam.pos) * .8 + cam.f * .3), moonc=(1.0, .50, .10), light=0., airglow=0., aa=1, **kw); img += g * (.125 * B)
    sky(img, tr, dx=.04 + .0012 * t, dy=.0, k=.60); fleet(img, t); img /= 1.; img = np.ascontiguousarray(img * 3.0, np.float32); flowers(img, t); return img
GRADE = dict(exp=1.2, bloom=.14, halo=.055, streak=.02, streak_col=(1.0, .70, .38), vig=.42, grain=.028)
def still(t, fi): im = look.finish(render(t) * float(ss(0, 1.0, t)), fi, **GRADE); return im
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]: q = time.time(); im = still(float(a), 0); look.save(f'{sys.argv[1]}/s25_{a}.png', im); print(a, round(time.time() - q, 2), 'B', round(glowlevel(float(a)), 1))
