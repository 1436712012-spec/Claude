"""镜头 14–21 混剪：一盏灯 → 一座城 → 一支舰队 → 一个人类。底版来自 blender/montage.py，光全部在这里“演”。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stage import *
from core import ss, ease, lerp
_P = {}; PLD = os.environ.get('MT', PL); GA = 2.399963
FOV = dict(S14=54, S15=27, S16=62, S17=43, S18=52, S19=41, S20=42, S21=27 if W > H else 13.98); DUR = dict(S14=2., S15=2., S16=2., S17=2., S18=1.5, S19=1.5, S20=1.5, S21=2.5)
CAMS = dict(S14=((-2.6, -1.0, -5.3), (1.3, 40, 1.4)), S16=((-1.2, -3.5, 1.9), (4.6, 150, 23.)), S18=((-20., -26., 58.), (7., 150, 53.)), S20=((.35, -8.8, 3.55), (.25, 60, 6.9)), S17=((-.55, 3.2, 1.86), (1.6, 43.2, 4.7)))
def plate(n):
    if n not in _P: _P[n] = Plate(f'{PLD}/{n}.exr', fov=FOV[n])
    return _P[n]
def memo(k, f):
    if k not in _P: _P[k] = f()
    return _P[k]
def rng(s): return np.random.default_rng(s)
def comp(P, c, cam, bg, fogc=None, fogd=300., fogm=None, soft=False):
    """底版 + 视差 + 雾 + 天空"""
    v, z = elastic(P, c, cam) if soft else P.view(c, cam); a = np.clip(v[..., 3:], 0, 1); img = v[..., :3]
    if fogc is not None: f = np.exp(-np.minimum(z, 1e4) / fogd)[..., None]; img = img * f + (fogc if fogm is None else fogm(z)) * (1 - f) * a
    return np.ascontiguousarray(bg * (1 - a) + np.maximum(img, 0), np.float32), z, a
def elastic(P, c, cam):
    """虚焦底版的视差：深度先抹平，再连续形变，不撕裂也不起噪点"""
    if not hasattr(P, 'zs'): h, w = P.h // 6, P.w // 6; q = np.log(cv2.resize(np.minimum(P.z, 60), (w, h), interpolation=cv2.INTER_AREA)); q = cv2.medianBlur((q / 4.2 * 255).clip(0, 255).astype(np.uint8), 21).astype(np.float32) / 255 * 4.2; P.zs = np.exp(cv2.GaussianBlur(q, (0, 0), 7))
    M, Mi, fo = cam; yy, xx = np.mgrid[:H, :W].astype(np.float32); X, Y = (xx - W / 2) / fo, (yy - H / 2) / fo; f = P.foc(); zn = cv2.remap(P.zs, (X * f / 6 + P.w / 12).astype(np.float32), (Y * f / 6 + P.h / 12).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) - Mi[2, 3]; q = np.stack([X * zn, Y * zn, zn], -1) @ Mi[:, :3].T + Mi[:, 3]; v = cv2.remap(np.dstack([c, P.a]), (q[..., 0] / q[..., 2] * f + P.w / 2).astype(np.float32), (q[..., 1] / q[..., 2] * f + P.h / 2).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT); return v, zn.astype(np.float32)
def sky(k, **kw): return memo(k, lambda: unity.sky(int(W * 1.12), int(H * 1.12), **kw)[0])
def pan(s, zoom=1.12, dx=0., dy=0., r=0.): return np.ascontiguousarray(cam2d(np.dstack([s, np.ones(s.shape[:2], np.float32)]), zoom / 1.0, dx, dy, r)[..., :3])
def world(n): return Cam(*CAMS[n], fov=FOV[n], w=W, h=H)
def toview(n, p, cam):
    """世界点 -> 推镜后的屏幕坐标与深度"""
    C0 = world(n); q = (np.asarray(p, float) - C0.pos) @ np.stack([C0.r, C0.d, C0.f]).T; M, Mi, fo = cam; q = q @ M[:, :3].T + M[:, 3]; z = q[:, 2]; return np.stack([q[:, 0] / np.maximum(z, .05) * fo + W / 2, q[:, 1] / np.maximum(z, .05) * fo + H / 2], -1), z
def seen(Z, xy, z, tol=1.0):
    ix, iy = np.clip(xy[:, 0].astype(int), 0, W - 1), np.clip(xy[:, 1].astype(int), 0, H - 1); return (z > .2) & (xy[:, 0] > -60) & (xy[:, 0] < W + 60) & (xy[:, 1] > -60) & (xy[:, 1] < H + 60) & (Z[iy, ix] > z * tol)
def rays(img, src, x, y, k=.5, n=5, decay=.94, thr=1.0, size=.5):
    """放射光：以太阳为心的缩放累加"""
    w, h = W // 4, H // 4; lu = src.max(-1, keepdims=True); s = cv2.resize((src * np.clip((lu - thr) / np.maximum(lu, 1e-3), 0, 1) * np.minimum(1, 14 / np.maximum(lu, 1e-3))).astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); cx, cy = x / 4, y / 4; g = 1.0
    for i in range(n): q = 1 + size * .5 ** (n - 1 - i); M = np.array([[1 / q, 0, cx - cx / q], [0, 1 / q, cy - cy / q]], np.float32); s = (s + decay * cv2.warpAffine(s, M, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)) * .5
    return img + k * cv2.resize(cv2.GaussianBlur(s, (0, 0), 1.6), (W, H), interpolation=cv2.INTER_CUBIC).clip(0)
def petals(img, t, n, seed, vel, col, box=(9, 5, 14), size=.045, near=1.0, Z=None, fo=1800., dens=1.):
    """随风翻飞的金瓣：翻转时一明一暗，近处虚成光斑"""
    r = rng(seed); B = np.array([2 * box[0], 2 * box[1], box[2]]); U = r.random((n, 3)) * B; ph, w, V = r.uniform(0, 6.28, n), r.uniform(3, 9, n), r.normal(0, .22, (n, 3))
    f = lambda t: np.mod(U + (np.array(vel) * (1 + V)) * t + np.c_[np.sin(ph + 2.1 * t), np.cos(ph * 1.7 + 1.7 * t), 0 * ph] * .22, B) - [box[0], box[1], 0]; p, q = f(t), f(t + .5 / 24); ok = (np.abs(q - p).max(1) < 1.5) & (p[:, 2] > near) & (q[:, 2] > near); p, q, ph, w = p[ok], q[ok], ph[ok], w[ok]; a, b = p[:, :2] / p[:, 2:] * fo + [W / 2, H / 2], q[:, :2] / q[:, 2:] * fo + [W / 2, H / 2]
    if Z is not None: k = seen(Z, a, p[:, 2]); a, b, p, ph, w = a[k], b[k], p[k], ph[k], w[k]
    fl = np.abs(np.sin(ph + w * t)); sg = size * fo / p[:, 2]; an = ph + w * .6 * t; d = np.c_[np.cos(an), np.sin(an)] * sg[:, None] * .55; s2 = sg * (.16 + .30 * fl) * (1 + np.abs(1 / p[:, 2] - 1 / (box[2] * .4)) * 1.6); e = (.25 + fl ** 3 * 1.5) * np.clip((p[:, 2] - near) / near, 0, 1) * np.clip((box[2] - p[:, 2]) / (box[2] * .3), 0, 1) * sg ** 2 * dens; streaks(img, a - d, b + d, (np.array(col) * e[:, None]).astype(np.float32), np.clip(s2, .5, 30).astype(np.float32))
# ------------------------------------------------------------------ S14 船坞里的弧光
_c14 = (np.array([-2.6, -1.0, -5.3]), np.array([1.3, 40, 1.4]))
def at14(u, v, d): f = _c14[1] - _c14[0]; f = f / np.linalg.norm(f); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); k = np.tan(np.radians(27)) * d; return _c14[0] + f * d + r * u * k + np.cross(r, f) * v * k
WELD = np.array([at14(*q) for q in ((-.60, .02, 13.), (.62, .20, 22.), (-.20, .33, 33.), (.30, -.05, 47.))])
BURST = (((.10, .78), (1.25, 2.3)), ((.42, 1.12), (1.50, 2.3)), ((.72, 1.62),), ((.05, .36), (.95, 2.3)))
def arc(i, t):
    """电弧：起弧快、熄弧快，稳弧时轻微跳动（大面积明暗变化每秒不超过三次）"""
    e = max([ss(a, a + .035, t) * (1 - ss(b - .05, b, t)) for a, b in BURST[i]] + [0.]); k = rng((int(t * 24) + 200) * 7 + i).uniform(.80, 1.12); return e * k
def s14(t, fi):
    P = plate('S14'); u = t / 2; y, p, r = hand(t, 14, .6); cam = P.cam((.10 * u, -.02, 1.5 * ease(.15 + .7 * u)), (y, p, r), 1.05); A = [arc(i, t) for i in range(4)]; c = P.light(amb=2.2, work=1.0 * flick(t, 3, .03), w0=.50 * A[0], w1=.62 * A[1], w2=.9 * A[2], w3=.34 * A[3]); bg = pan(sky('b14', hor=1.2, top=(.004, .009, .022), low=(.02, .04, .08), stars=.8, planet=dict(cx=.40, cy=.86, R=.30, tilt=.5, ringt=.22, lit=.75)), 1.0, -y, p); fl = np.array([.010, .017, .030]) + np.array([.10, .14, .20]) * .22 * sum(np.array(A) * [.4, .5, .6, .3]); img, Z, a = comp(P, c, cam, bg, fl, 105.)
    for i, w in enumerate(WELD):                                              # 火花：带重力的抛物线，落在钢板上再弹一次
        rr = rng(140 + i); n = 1300; tb = np.sort(rr.uniform(-.2, 2.3, n)); on = np.array([arc(i, x) > .3 for x in tb]); th, sp = rr.uniform(0, 6.28, n), rr.gamma(3., 1.1, n); v = np.c_[np.cos(th) * sp * .8, np.sin(th) * sp * .8, rr.normal(1.4, 1.7, n)]; life = rr.uniform(.18, .95, n); g = np.array([0, 0, -9.8]); pos = lambda d: w + v * d[:, None] + .5 * g * (d ** 2)[:, None]; d = t - tb; k = on & (d > 0) & (d < life)
        if k.any(): d0, d1 = d, d + .55 / 24; xa, za = toview('S14', pos(d0)[k], cam); xb, _ = toview('S14', pos(d1)[k], cam); q = seen(Z, xa, za - .6); h = (1 - d[k] / life[k])[:, None]; col = np.array([1., .42, .10]) * (1 - h ** 2) + np.array([1., .86, .66]) * h ** 2; streaks(img, xa[q], xb[q], (col * h ** .6 * 26 * (20 / za[:, None])).astype(np.float32)[q], np.clip(13. / za[q], .55, 1.5).astype(np.float32))
        if A[i] > 0: xy, z = toview('S14', w[None], cam); s = 13. / z[0]; splat(img, np.repeat(xy, 3, 0), (np.array([[.75, .88, 1.], [.45, .65, 1.], [.35, .55, 1.]]) * np.array([[9e3 * s ** 2], [1.5e4 * s ** 2], [3.4e4 * s ** 1.4]]) * A[i]).astype(np.float32), np.array([3.0 * s, 16 * s, 95 * s ** .7], np.float32))
    return look.finish(img, fi, exp=1.35, bloom=.17, halo=.07, streak=.06, streak_col=(.55, .75, 1.), grain=.022, vig=.35)
# ------------------------------------------------------------------ S15 金甲：灯一排排亮到眼前
T15 = (.98, .82, .66, .50, .34, .18, .04); K15 = (1., 1., 1., 1., .75, .42, .20)
def lamp_on(t, t0, k=.55): d = t - t0; return 0. if d <= 0 else float((1 - np.exp(-d / .045)) * (1 + k * np.exp(-d / .11)))
def s15(t, fi):
    P = plate('S15'); u = t / 2; y, p, r = hand(t, 15, .5); cam = P.cam((lerp(.012, -.012, ease(.1 + .8 * u)), 0, 0), (y + .013 - .026 * u, p, r), lerp(1.05, 1.10, u)); c = P.light(amb=1.0, **{f's{i}': K15[i] * lamp_on(t, T15[i]) * flick(t, 50 + i, .035) for i in range(7)}); lv = sum(lamp_on(t, T15[i]) for i in range(4, 7)) / 3; bg = pan(sky('b15', hor=1.0, top=(.0016, .0036, .010), low=(.010, .020, .044), stars=.0), 1.0) + np.array([.030, .013, .004]) * lv; img, Z, a = comp(P, c, cam, bg, np.array([.004, .007, .014]) + np.array([.10, .044, .013]) * lv, 42., soft=True); snow(img, t + 3, Z, cam, n=2600, box=(3.2, 1.6, 9.), wind=(-1.1, .55, -.2), size=.006, col=np.array([.05, .06, .09]) + np.array([.22, .11, .035]) * lv, dens=.55, near=.8, seed=15); return look.finish(img, fi, exp=1.12, bloom=.16, halo=.07, streak=.03, streak_col=(1., .7, .4), grain=.022, vig=.38)
# ------------------------------------------------------------------ S16 灯沿着花瓣爬上去
def s16(t, fi):
    P = plate('S16'); u = t / 2; y, p, r = hand(t, 16, .5); cam = P.cam((0, 0, .10 * u), (y, p + lerp(-.010, .014, ease(.1 + .8 * u)), r), lerp(1.07, 1.13, u))
    def grid(): C0 = Cam(*CAMS['S16'], fov=62, w=P.w, h=P.h); yy, xx = np.mgrid[:P.h, :P.w].astype(np.float32); z = np.minimum(P.z, 2000); h = C0.pos[2] + z * (C0.f[2] + ((xx - P.w / 2) * C0.r[2] + (yy - P.h / 2) * C0.d[2]) / C0.foc); n = cv2.resize(rng(5).random((P.h // 9 + 1, P.w // 9 + 1)).astype(np.float32), (P.w, P.h), interpolation=cv2.INTER_NEAREST); return h.astype(np.float32), n
    h, n = memo('g16', grid); fr = 5 + 82 * ease(np.clip((t + .05) / 1.55, 0, 1)); e = memo('e16', lambda: np.clip((P.g['win'].max(-1) - .25) / .4, 0, 1)); m = np.clip((fr - h - 16 * n + 5) / 4, 0, 1); hot = 1 + 1.6 * np.exp(-((fr - h - 9 * n) / 5.) ** 2); m = m * hot * e + np.clip((fr - h) / 26, 0, 1) * (1 - e); one = lamp_on(t, 1.12, .9); c = P.light(sky=.9, star=1.4, lan=.34, one=.9 * one) + P.g['win'] * (m * 1.05)[..., None]; bg = pan(sky('b16', hor=.86, top=(.0024, .0052, .014), low=(.020, .032, .058), stars=.6, planet=dict(cx=.80, cy=.20, R=.30, tilt=.40, ringt=.20, lit=.62)), 1.0, -y, p); fc = np.array([.010, .019, .040]) + np.array([.075, .036, .012]) * ease(u); img, Z, a = comp(P, c, cam, bg, fc, 130.)
    L = np.array([(sx * (6.4 + .02 * q) + q * .02, q, 3.4) for q in np.arange(10, 120, 11.) for sx in (-1, 1)]); q, d = toview('S16', L, cam); px = .17 * cam[2] / d; fl = np.array([flick(t, 160 + i, .03) for i in range(len(L))]); splat(img, np.repeat(q, 2, 0), (np.array([1., .60, .24]) * np.stack([px ** 2 * 26 * fl, px ** 2 * 7 * fl], -1).reshape(-1, 1)).astype(np.float32), np.stack([np.maximum(px * .62, .6), px * 3.6], -1).ravel().astype(np.float32))
    snow(img, t + 1, Z, cam, n=5000, box=(8, 4, 16.), wind=(.9, .7, -.2), size=.009, col=(.13, .12, .13), dens=.6, near=1.2, seed=16); return look.finish(img, fi, exp=1.35, bloom=.17, halo=.07, streak=.03, streak_col=(1., .7, .4), grain=.022, vig=.30)
# ------------------------------------------------------------------ S17 墓地开满了花
def s17(t, fi):
    P = plate('S17'); u = t / 2; y, p, r = hand(t, 17, .6); cam = P.cam((lerp(-.05, .05, u), 0, lerp(0, .42, u)), (y, p, r), lerp(1.04, 1.075, u)); c = P.light(sky=1.15, sun=1.15 * (.72 + .28 * ss(0, .9, t)), one=1.0)
    def bg_(): s = unity.sky(int(W * 1.12), int(H * 1.12), hor=.30, top=(.055, .075, .150), low=(.66, .40, .26), stars=.12, planet=dict(cx=.20, cy=.04, R=.34, tilt=-.35, ringt=.24, lit=.55))[0]; yy, xx = np.mgrid[:s.shape[0], :s.shape[1]].astype(np.float32); d = np.hypot(xx / W - .98, (yy / W - .115) * 1.4); return s + (np.array([1.5, .86, .42]) * np.exp(-d / .20)[..., None] * .75).astype(np.float32)
    bg = pan(memo('b17', bg_), 1.0, -y, p); img, Z, a = comp(P, c, cam, bg, np.array([.50, .31, .19]), 210.); q = cv2.resize(img, (W // 2, H // 2), interpolation=cv2.INTER_AREA); m = np.clip((q[..., 0] - q[..., 2] * 2.6) / (q[..., 0] + .02), 0, 1); m = cv2.resize(cv2.GaussianBlur(m, (0, 0), 3), (W, H)); yy, xx = np.mgrid[:H, :W].astype(np.float32); g = np.clip(11. / np.minimum(Z, 200), 0, 2.2) * m; ph = xx / 210. - t * 5.2; dx = g * (2.2 * np.sin(ph) + 1.3 * np.sin(ph * 2.3 + yy / 60. + 1.)); dy = g * .7 * np.sin(ph * 1.4 + .6); img = cv2.remap(img, xx + dx.astype(np.float32), yy + dy.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT); img = np.ascontiguousarray(np.maximum(img, 0), np.float32); petals(img, t + 2, 420, 17, (-2.6, -.25, -.5), (1.25, .66, .16), (7, 3.4, 13), .042, 1.2, Z, cam[2], .75); return look.finish(img, fi, exp=1.02, bloom=.14, halo=.06, streak=.012, streak_col=(1., .8, .5), grain=.02, vig=.28, con=1.34, black=.012)
# ------------------------------------------------------------------ S18 穿梭机像孔明灯一样升起
def lanterns():
    r = rng(18); n = 620; y = 40 + 420 * r.random(n) ** .8; x = r.uniform(-.62, .62, n) * (y + 26) + 6; return np.c_[x, y], r.uniform(-70, 34, n), r.uniform(7.5, 13, n), r.uniform(0, 6.28, n), r.uniform(.7, 1.35, n)
def s18(t, fi):
    P = plate('S18'); u = t / 1.5; y, p, r = hand(t, 18, .5); cam = P.cam((1.6 * u, -3.4 * u, 2.0 * u), (y, p + .012 * u, r), 1.04); c = P.light(sky=.9, star=1.6, win=.95, lan=.30, one=.8); bg = pan(sky('b18', hor=.80, top=(.0026, .0056, .015), low=(.026, .040, .070), stars=.7, planet=dict(cx=.30, cy=.24, R=.40, tilt=.30, ringt=.18, lit=.70)), 1.0, -y, p); img, Z, a = comp(P, c, cam, bg, np.array([.030, .032, .046]), 330.); XY, z0, v, ph, sz = memo('L18', lanterns); z = z0 + v * (t + 1.5) * (1 + .18 * t); w = np.c_[XY + np.c_[np.sin(ph + t * .8), np.cos(ph + t * .7)] * .9, z]; q, d = toview('S18', w, cam); q2, _ = toview('S18', w + np.c_[0 * z, 0 * z, v * .5 / 24 * 1.4], cam); k = seen(Z, q, d) & (z > 1); q, q2, d, s, f = q[k], q2[k], d[k], sz[k], np.array([flick(t, int(i), .08) for i in ph[k] * 1e4]); px = 1.5 * s * cam[2] / d; e = np.exp(-d / 520) * f; G = np.array([1.0, .52, .16]); o = np.argsort(-d); q, q2, d, px, e = q[o], q2[o], d[o], px[o], e[o]
    streaks(img, q - np.c_[0 * px, .55 * px], q2 + np.c_[0 * px, .55 * px], (np.array([1., .72, .38]) * (px ** 2 * 3.2 * e)[:, None]).astype(np.float32), np.maximum(px * .30, .62).astype(np.float32)); splat(img, q, (G * (px ** 2 * 5.5 * e + 6)[:, None]).astype(np.float32), np.maximum(px * 1.5, 1.6).astype(np.float32)); splat(img, q, (G * (px ** 2 * 5.5 * e)[:, None]).astype(np.float32), (px * 5.0).astype(np.float32)); b = q + np.c_[0 * px, px * 1.1]; streaks(img, b, b + np.c_[0 * px, px * (2.6 + .5 * np.sin(d * 9 + t * 60))], (np.array([.55, .70, 1.]) * (px ** 2 * .55 * e)[:, None]).astype(np.float32), np.maximum(px * .16, .55).astype(np.float32)); return look.finish(img, fi, exp=1.30, bloom=.17, halo=.07, streak=.018, streak_col=(1., .7, .4), grain=.022, vig=.30)
# ------------------------------------------------------------------ S19 七瓣点火
T19 = np.array([.34, .42, .50, .58, .66, .74, .12])
def s19(t, fi):
    P = plate('S19'); E = memo('e19', lambda: np.load(f'{PLD}/S19_eng.npy')); K = np.array([lamp_on(t, a, 1.1) for a in T19]) * np.array([flick(t, 190 + i, .05) for i in range(7)]); sk = float(np.clip(K.mean(), 0, 1.2)); R = rng(int(fi) + 1900); j = R.normal(0, 1, 3) * sk * np.exp(-max(t - .8, 0) / .9); y, p, r = hand(t, 19, .5); y += .0011 * j[0]; p += .0011 * j[1]; T = (0, 0, lerp(.0, -.55, ease(t / 1.6))); cam = P.cam(T, (y, p, r + .0008 * j[2]), 1.05); c = P.light(amb=1.1, win=1.0, **{f'e{i}': .20 * K[i] for i in range(7)}); bg = pan(sky('b19', hor=1.4, top=(.0022, .0050, .013), low=(.010, .020, .044), stars=.9, planet=dict(cx=.08, cy=.92, R=.34, tilt=.3, ringt=.2, lit=.7)), 1.0, -y, p); img, Z, a = comp(P, c, cam, bg); s = W / P.w
    def scr(q, z): X = (q - [W / 2, H / 2]) / (.5 * W / np.tan(np.radians(20.5))) * z[:, None]; v = np.c_[X, z] @ cam[0][:, :3].T + cam[0][:, 3]; return v[:, :2] / v[:, 2:] * cam[2] + [W / 2, H / 2], v[:, 2]
    a0, z0 = scr(E[:7, :2], E[:7, 2]); a1, z1 = scr(E[7:14, :2], E[7:14, 2]); rr = .56 * cam[2] / z0; N = 34; w = np.linspace(0, 1, N)
    for i in np.argsort(-z0):                                                 # 尾焰：马赫环由密到疏
        if K[i] <= 0: continue
        L = 1.35 * (1 - np.exp(-(t - T19[i]) / .10)); q = a0[i] + (a1[i] - a0[i]) * (w * L)[:, None]; sg = rr[i] * (.36 + .42 * w) * (1 + .10 * np.cos(w * 34) * (1 - w)); I = (1 - w) ** 1.5 * (1 + .55 * np.cos(w * 34 - .4) * (1 - w)) * K[i]; col = np.array([1., .60, .24])[None] * (1 - w[:, None] * .3) + np.array([.0, .10, .34])[None] * w[:, None] * .5; splat(img, q, (col * (I * sg ** 2 * .40)[:, None]).astype(np.float32), sg.astype(np.float32)); splat(img, q[:12], (np.array([1., .86, .66]) * (I[:12] * sg[:12] ** 2 * .55)[:, None]).astype(np.float32), (sg[:12] * .42).astype(np.float32))
    return look.finish(img, fi, exp=1.10, bloom=.18, halo=.08, streak=.05, streak_col=(1., .66, .36), grain=.022, vig=.34)
# ------------------------------------------------------------------ S20 满城尽带黄金甲
def s20(t, fi):
    P = plate('S20'); u = t / 1.5; y, p, r = hand(t, 20, .5); cam = P.cam((0, -.55 * u, 1.9 * u), (y, p, r), 1.04); Z0 = np.minimum(P.z, 1e4); c = P.light(sun=1.15, sky=1.1, lamp=.46 * flick(t, 20, .02), win=.9, one=1.1); sx, sy = W * .5 - y * cam[2], H * .505 + p * cam[2] + 6 * u; yy, xx = np.mgrid[:H, :W].astype(np.float32); d = np.hypot(xx - sx, (yy - sy)) / H; gl = np.exp(-d / .36)[..., None]; bg = (np.array([.075, .095, .19]) * np.clip(1 - yy / H * 1.2, 0, 1)[..., None] + np.array([.62, .27, .11]) * np.exp(-((yy / H - .66) / .34) ** 2)[..., None] * .55 + np.array([1.4, .64, .23]) * gl * 1.25 + np.array([1., .80, .50]) * (46 * np.exp(-np.minimum(d / .036, 9) ** 4) + 2.2 * np.exp(-d / .075))[..., None]).astype(np.float32); splat(bg, SX20 * [W, H * .5], S20C, .8)
    fc = (np.array([.86, .42, .17]) * (.16 + .95 * gl)).astype(np.float32); img, Z, a = comp(P, c, cam, bg, fc, 330.); img = rays(img, bg * (1 - a), sx, sy, .60, 6, .96, .9, .62).astype(np.float32); img = np.ascontiguousarray(img); petals(img, t + 1, 520, 20, (1.5, -.30, -1.9), (1.3, .70, .20), (8, 3.6, 15), .034, 1.4, Z, cam[2], .8); return look.finish(img, fi, exp=.98, bloom=.16, halo=.08, streak=.03, streak_col=(1., .72, .42), grain=.02, vig=.34, con=1.36, black=.016)
SX20 = rng(21).random((260, 2)); S20C = (np.array([.8, .9, 1.1]) * rng(22).lognormal(-1.2, .8, 260)[:, None] * np.clip(1 - SX20[:, 1:], 0, 1)).astype(np.float32)
# ------------------------------------------------------------------ S21 面罩里开出一朵菊
T21 = (.30, .72, 1.14, 1.56)
def s21(t, fi):
    P = plate('S21'); u = t / 2.5; y, p, r = hand(t, 21, .45); cam = P.cam((lerp(.006, -.004, u), 0, lerp(0, .035, u)), (y, p, r), lerp(1.03, 1.19, ease(.08 + .84 * u))); q = [lamp_on(t, a, .8) for a in T21]; lv = sum(q) / 4; c = P.light(amb=1.1, key=lerp(.10, .62, ss(.2, 1.9, t)), rim=1.0, bokeh=.42 * flick(t, 22, .03), **{f'r{i}': 1.15 * q[i] for i in range(4)}); bg = pan(sky('b21', hor=1.0, top=(.0016, .0036, .010), low=(.012, .020, .040), stars=.0), 1.0) + np.array([.018, .008, .0025]); img, Z, a = comp(P, c, cam, bg, np.array([.040, .019, .007]), 26., soft=True); snow(img, t + 2, Z, cam, n=900, box=(1.6, .8, 5.), wind=(-.5, .35, -.1), size=.004, col=(.16, .10, .06), dens=.5, near=.7, seed=21); return look.finish(img, fi, exp=1.12, bloom=.15, halo=.07, streak=.03, streak_col=(1., .7, .4), grain=.02, vig=.36)
FN = dict(S14=s14, S15=s15, S16=s16, S17=s17, S18=s18, S19=s19, S20=s20, S21=s21)
def still(t, fi, shot='S14'): return FN[shot](t, fi)
if __name__ == '__main__':
    import time
    for a in sys.argv[2:]: n, t = a.split('@'); q = time.time(); im = still(float(t), int(float(t) * 24), n); look.save(f'{sys.argv[1]}/{n}_{t}.png', im); print(a, round(time.time() - q, 2), flush=True)
