"""《删不掉的灯》编舞：把一幅画一样一样删光，剩下一盏灯删不掉，因为还有人没到家。

由第二支片子的“拆画面”重剪而来，引擎、线稿、星空、城市都沿用。一共 24 秒，三个镜头：
  1  0.0 到 12.0   整幅画，每拍删掉一样；只剩灯时推近，灯连着三次又亮起来，弹出一个删除失败的框
  2 12.0 到 14.4   按下撤销，切到骑手的近景。他就是第一个被删掉的“路人”
  3 14.4 到 24.0   大全景，他朝灯骑过去，骑到哪儿哪儿就亮回来；到家以后灯自己关了；
                   问“谁给你留着灯”时又亮起来，最后一帧接回第一帧
时间都在 100 BPM 的格子上，undo_music.py 共用这里的时间表。
"""
import math

import numpy as np
from PIL import Image, ImageDraw

import apart as A
import line as LN
import show as SH
from apart import AMBER, ARC, DIM, IDX, KMAX, NIGHT, PTS, S_END, STEP, WID, Night, lin, put, sm, sm5

BEAT, BAR, TOTAL = 0.6, 2.4, 24.0
CUTS = [("路人", 1.2), ("雪", 1.8), ("城市", 2.4), ("星星", 3.0), ("天空", 3.6), ("地面", 4.2), ("房子", 4.8)]
(T_MAN, T_SNOW, T_CITY, T_STARS, T_SKY, T_GROUND, T_HOUSE) = (t for _, t in CUTS)
OFF = [(6.0, 6.6), (7.2, 7.5), (7.8, 7.95), (8.1, 8.25)]        # 灯被删掉、又自己亮回来
T_FAIL, T_WHY, T_BTN, T_PRESS = 9.0, 9.6, 10.8, 11.4
T_RIDE, T_WIDE, T_HOME, T_DONE, T_REST, T_ASK, T_AGAIN, T_BACK = 12.0, 14.4, 18.0, 19.2, 20.4, 21.6, 22.5, 23.7

KR = 0.56                                                       # 骑手和屋里的人差不多高
X_STOP = 21.42                                                  # 停车的位置（车尾）
LAMP = (S_END, 0.47)


# ---------------------------------------------------------------- 骑手：第一支片子里的同一笔，镜像后朝左骑
def _resample(p, step):
    a = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    g = np.linspace(0, a[-1], int(a[-1] / step))
    return np.stack([np.interp(g, a, p[:, i]) for i in range(p.shape[1])], 1)


def _rider():
    p = LN.Pen(0.0, 0.0)
    LN.rider(p)
    q = np.array(p.p)
    tag = np.zeros(len(q))
    tag[p.marks["copter0"]:p.marks["copter1"]] = 1
    q[:, 2] = tag
    return _resample(q, STEP / KR)


RID = _rider()
WHEEL = [(0.42, 0.165), (1.3438, 0.165)]
TRAIL = 7.0


def rider_x(t):
    """车尾在哪儿。近景里是匀速，大全景里骑到门口慢慢停下。"""
    if t < T_RIDE:
        return X_STOP
    if t < T_WIDE:
        return X_STOP + 9.0 - 1.75 * (t - T_RIDE)
    u = min(1.0, (t - T_WIDE) / (T_DONE - T_WIDE))
    return X_STOP + 4.25 * (2 * u ** 3 - 3 * u * u + 1 - 1.6 * (u ** 3 - 2 * u * u + u))


def rider(t):
    """骑手那一笔：先是他身后的路，再是车和人。返回 (n, 6)。"""
    tc = clock(t)
    xr = rider_x(t)
    v = abs(rider_x(min(t + 0.02, TOTAL)) - rider_x(max(t - 0.02, T_RIDE))) / 0.04 if t > T_RIDE + 0.03 else 1.75 * (t >= T_RIDE)
    x, y, tag = RID[:, 0].copy(), RID[:, 1].copy(), RID[:, 2] > 0.5
    x[tag] = 0.815 + (x[tag] - 0.815) * math.cos(2 * math.pi * 1.35 * tc)
    y += (0.004 + 0.007 * min(1, v)) * np.clip((RID[:, 1] - 0.34) / 0.1, 0, 1) * math.sin(2 * math.pi * 3.75 * tc)
    st = np.zeros((len(x), 6), np.float32)
    st[:, 0], st[:, 1] = xr - KR * x, KR * y
    st[:, 2] = 0.03 * np.sin(RID[:, 0] * 5)
    st[:, 3], st[:, 4], st[:, 5] = 1.05, 0.26, 1.0
    for cx, r in WHEEL:                                         # 轮子上三道亮斑跟着路程转
        d = np.hypot(RID[:, 0] - cx, RID[:, 1] - 0.165)
        w = np.abs(d - r) < 0.012
        an = np.arctan2(RID[w, 1] - 0.165, RID[w, 0] - cx)
        st[w, 3] *= 1 + 0.75 * np.cos(3 * (an - (xr - X_STOP) / (KR * r)))
    n = int(TRAIL / 0.02)
    tr = np.zeros((n, 6), np.float32)
    tr[:, 0] = np.linspace(xr + TRAIL, xr, n)
    tr[:, 3], tr[:, 4], tr[:, 5] = 0.62 * np.linspace(0, 1, n) ** 1.5, 0.12, 1.0
    out = np.concatenate([tr, st])
    if T_MAN <= t < T_RIDE:                                     # 从身后的路一直擦到车头
        a = (t - T_MAN) / 0.36
        k = np.r_[np.linspace(0, 0.18, n), np.linspace(0.18, 1, len(st))]
        out[:, 3] *= k > a
        out[:, 3] *= 1 + 5 * np.exp(-(k - a) / 0.03)
        out[:, 4] += np.exp(-(k - a) / 0.03)
    return out


def clock(t):
    """雪、云、炊烟和尾巴的钟。撤销以后从片尾倒着算，最后一帧正好接回第一帧。"""
    return t if t < T_RIDE else t - TOTAL


def lamp_on(t):
    for a, b in OFF:
        if a <= t < b:
            return max(0.0, 1 - (t - a) / 0.05)
    if T_REST <= t < T_AGAIN:                                   # 人到家了，它自己关上
        return 1 - float(sm(T_REST, T_REST + 0.35, t))
    return 1.0


def lamp_pop(t):
    """重新亮起来的那一下，一次比一次倔。"""
    p = 0.0
    for i, (_, b) in enumerate(OFF):
        if t >= b:
            p = max(p, (0.85 + 0.15 * i) * math.exp(-(t - b) / 0.22))
    if t >= T_DONE:
        p = max(p, 3.0 * math.exp(-(t - T_DONE) / 0.45))
    if t >= T_AGAIN:
        p = max(p, 1.6 * math.exp(-(t - T_AGAIN) / 0.28))
    return p


def punch(t):
    """每删一样，镜头跟着顿一下。"""
    a = [q for q in [q for _, q in CUTS] + [q for q, _ in OFF] if q <= t + 1e-9]
    return 0.022 * math.exp(-(t - a[-1]) / 0.10) if a else 0.0


def gone(t, a, d=0.12):
    """t=a 时删掉，撤销以后另算。"""
    return 1 - float(sm(a, a + d, t))


def sky_w(t):
    return gone(t, T_SKY, 0.16) if t < T_RIDE else 0.40 * float(sm(T_RIDE + 0.3, T_WIDE, t)) + 0.60 * float(sm(T_WIDE, 17.7, t))


LOOK = np.concatenate([SH.SKY(46.6), SH.GLOW(46.6), SH.CLOUD(46.6), SH.AMB(46.6)])
LAYOUT = {   # 镜头：每像素比例 k、灯在画面上的位置、地面线；文字：左边缘、基线
    True: dict(k=(345, 1080), lamp=((664, 1290), (540, 1700)), near=(640, 1480, 880), wide=(150, 985), pan=7.5, sky=(540, 1150),
               hdr=(92, 236, 31), big=(92, 440, 104), box=(80, 452, 1000, 936), skyh=0.62),
    False: dict(k=(398, 900), lamp=((1010, 860), (960, 1010)), near=(1080, 1010, 700), wide=(330, 1640), pan=6, sky=(720, 800),
                hdr=(118, 150, 28), big=(118, 330, 92), box=(118, 236, 960, 640), skyh=0.74),
}


class Film(A.Film):
    def __init__(self, W, H, fps=30, shutter=0.5):
        from engine import Engine
        self.E = Engine(W, H)
        self.W, self.H, self.fps, self.sh = W, H, fps, shutter / fps
        self.v = H > W
        self.s = W / 1080 if self.v else H / 1080
        self.f = 2300.0 * self.s
        self.L = LAYOUT[self.v]
        self.sky = Night(self.L["pan"])
        self.city = SH.City()
        self.box = {}
        r = np.random.default_rng(24)
        self.r_star, self.r_win = r.random(len(self.sky.v)), r.random(len(self.city.a))

    # ------------------------------------------------ 镜头
    def shot(self, x, k, px, yg):
        """世界坐标 x 落在画面 px，地面线在 yg。"""
        s = self.s
        k, px, yg = k * s, px * s, yg * s
        return x, 0.30, self.f / k, self.f, px, yg - k * 0.30, yg

    def flat(self, t):
        L = self.L
        (k0, k1), ((x0, y0), (x1, y1)) = L["k"], L["lamp"]
        if t < T_RIDE:
            e = float(sm5(4.9, 8.7, t))
            k = math.exp(math.log(k0) + math.log(k1 / k0) * e) * (1 + 0.05 * float(sm(T_FAIL, T_RIDE, t))) * (1 + punch(self.now))
            return self.shot(LAMP[0], k, x0 + (x1 - x0) * e, y0 + (y1 - y0) * e)
        if t < T_WIDE:
            px, yg, k = L["near"]
            u = (t - T_RIDE) / (T_WIDE - T_RIDE)
            return self.shot(rider_x(t) - 0.42, k * (0.93 + 0.10 * u), px - 60 * u, yg)
        xl, xr = L["wide"]                                       # 灯和车尾各占画面一头，人越近画面越大
        e = float(sm5(T_WIDE + 0.2, T_DONE + 0.3, t))
        xl, xr = xl + (x0 - xl) * e, xr + (x0 + k0 * (X_STOP - LAMP[0]) - xr) * e
        return self.shot(LAMP[0], (xr - xl) / (rider_x(t) - LAMP[0]), xl, y0)

    def par(self, t, a, b, c, **kw):
        W, H, s, tc, w = self.W, self.H, self.s, clock(t), sky_w(t)
        p = dict(t=tc + 40, nsub=1, S=S_END, seed=int(round(t * 1000)) % 100000)
        for q, m in ((0, a), (1, b)):
            for n, v in zip(("x", "y", "z", "f", "px", "py"), m):
                p[f"c{q}{n}"] = v
        p.update(k0=0, k1=0, rot0=0, rot1=0, tip0=1e6, tip1=1e6)
        k, hy, q = c[3] / c[2], c[5], LOOK
        p.update(hy=hy, skyh=H * self.L["skyh"], e1=0.17, e2=0.52)
        for i in range(4):
            p[f"s{i}r"], p[f"s{i}g"], p[f"s{i}b"] = q[3 * i:3 * i + 3] * w
        gl, cl, am = q[12:16], q[16:20], q[20:23]
        p.update(gx=W * 0.60, gy=hy, gw=W * (0.55 if self.v else 0.36), gh=H * 0.085, gr=gl[0] * gl[3] * w, gg=gl[1] * gl[3] * w, gb=gl[2] * gl[3] * w)
        p.update(cloud=cl[3] * w, clr=cl[0], clg=cl[1], clb=cl[2], cloudt=tc * 0.09)
        d = 0.10 + 0.90 * w
        p.update(ambr=am[0] * w, ambg=am[1] * w, ambb=am[2] * w, icer=0.010 * d, iceg=0.020 * d, iceb=0.036 * d)
        p.update(refl=0.90, rough=0.0085, shore=1.0, ground=gone(t, T_GROUND) if t < T_RIDE else 1.0)
        p.update(width=float(np.clip(1.62 * (k / (480 * s)) ** 0.42, 1.0, 2.0)) * s, halo=0.20, linegain=2.35, tipgain=0, tipsize=3.4 * s, lightgain=0.060)
        near = T_RIDE <= t < T_WIDE
        fl = gone(t, T_SNOW, 0.10) if t < T_RIDE else 1.0
        p.update(flakes=(2200 if near else 1900) * (1 if self.v else 1.35), fall=0.42, wind=-0.14, windx=-0.14 * tc, flakegain=(1.25 if near else 1.75) * fl, snowt=tc + 40, aper=30.0 * s)
        p.update(bloom=0.115, expo=1.0, vig=0.22, grain=2.3)
        p.update(kw)
        return p

    # ------------------------------------------------ 线
    def house(self, t):
        """房子和灯。删的时候一路缩进灯里，回来的时候从灯里重新画出来。"""
        i0, il = IDX["home"], IDX["lamp0"]
        q = slice(i0, len(ARC))
        st = np.zeros((len(ARC) - i0, 6), np.float32)
        st[:, :3] = SH.deform(52 + clock(t))[q]
        tc = clock(t)
        a = ARC[q]
        st[:, 3] = 1.02 * (1 + 0.14 * np.sin(a * 1.7 + tc * 1.3) * np.sin(a * 0.53 - tc * 0.7)) * np.clip((a - a[0]) / 0.7, 0, 1)
        st[:, 4] = 0.20 + 0.10 * np.sin(a * 0.9 + tc * 0.7)
        st[:, 5] = WID[q]
        n = il - i0
        u = np.arange(n) / n
        h, tip = None, None
        if T_HOUSE <= t < T_HOME:
            h = (min(1.0, (t - T_HOUSE) / 0.50)) ** 1.6 if t < T_RIDE else 1.0
        elif T_HOME <= t < T_DONE:
            h = 1 - float(A._ease((t - T_HOME) / 1.02, 0.12))
        if h is not None:
            st[:n, 3] *= (u >= h) * (1 + 4.0 * np.exp(-(u - h) / 0.02))
            st[:n, 4] += 0.8 * np.exp(-np.clip(u - h, 0, 1) / 0.03)
            if 0 < h < 1:
                tip = st[min(n, int(h * n)), :2].copy()
        st[n:, 3] *= max(lamp_on(t), 0.5 if t >= T_DONE else 0) * (1 + 0.5 * lamp_pop(t))      # 关了还看得见灯罩，删了才什么都没有
        return st, tip

    def lines(self, t):
        h, tip = self.house(t)
        if T_MAN + 0.40 < t < T_RIDE:
            return np.ascontiguousarray(h), tip
        r = rider(t)
        r[:3, 3] = h[:3, 3] = 0                                   # 两笔之间不连线
        if T_RIDE <= t < T_WIDE:
            return np.ascontiguousarray(r), None
        return np.ascontiguousarray(np.concatenate([r, h])), tip

    # ------------------------------------------------ 会一样一样消失、又一样一样回来的背景
    def night(self, t, t0, t1, c):
        if T_SKY < t < T_WIDE or T_STARS + 0.5 < t < T_WIDE:
            return
        tt = 22.0 + clock(t)
        d = (t1 - t0) / 2
        X = self.sky.place(tt, self.L["sky"][0] * self.s, c[5], self.L["sky"][1] * self.s)[0] / self.W
        big = None
        if t < T_RIDE:
            a = T_STARS + 0.26 * np.clip(X, 0, 1) + 0.05 * self.r_star
            hide = 1 - sm(a, a + 0.05, t)
            mk = gone(t, T_STARS, 0.3)
        else:
            a = T_WIDE + 0.2 + 2.9 * np.clip(1 - X, 0, 1) + 0.35 * self.r_star
            hide = sm(a, a + 0.1, t)
            big = np.where(t > a, np.exp(-np.clip(t - a, 0, 9) / 0.25), 0) * 1.6
            mk = float(sm(T_WIDE + 0.6, 17.6, t))
        self.heavens(tt - d, tt + d, tt, c[5], c[5], 1.7, 0.55 * mk, False, hide, big)

    def skyline(self, t, c, p):
        if T_CITY + 0.6 < t < T_RIDE:
            return
        E, C, W = self.E, self.city, self.W
        cx, cy, cz, f, px, py, yg = c
        b = C.b
        op = gone(t, T_CITY, 0.35) if t < T_RIDE else float(sm(T_RIDE + 0.4, T_WIDE + 0.6, t))
        q = f / (cz - b[:, 3])
        o = np.empty((len(b), 6), np.float32)
        o[:, 0], o[:, 1] = px + (b[:, 0] - cx) * q, px + (b[:, 1] - cx) * q
        o[:, 2], o[:, 3] = py - (b[:, 2] - cy) * q, py + (cy + 2) * q
        o[:, 4], o[:, 5] = 5.0 * self.s, (0.62 + 0.10 * b[:, 4]) * op
        E.boxes(o[(o[:, 1] > -30) & (o[:, 0] < W + 30)], np.array([p["s2r"] + .15 * p["s0r"], p["s2g"] + .12 * p["s0g"], p["s2b"] + .10 * p["s0b"]]) * 0.75)
        a, m = C.a, 300.0
        on = np.clip((m - a[:, 4]) / 3 + .5, 0, 1) * np.clip((a[:, 5] - m) / 3 + .5, 0, 1)
        q = f / (cz - a[:, 2])
        X, Y = px + (a[:, 0] - cx) * q, py - (a[:, 1] - cy) * q
        u = np.clip(X / W, 0, 1)
        if t < T_RIDE:
            g = T_CITY + 0.05 + 0.22 * u + 0.14 * self.r_win
            k = 1 - sm(g, g + 0.04, t)
        elif t < T_WIDE:                                      # 近景：骑过去，窗一扇扇亮
            g = T_RIDE + 0.5 + 1.9 * self.r_win
            k = np.where(t > g, 1 + 2.5 * np.exp(-np.clip(t - g, 0, 9) / 0.12), 0)
        else:
            g = np.where(self.r_win < 0.5, 0, T_WIDE + 0.1 + 2.7 * (1 - u) + 0.5 * self.r_win)
            k = np.where(t > g, 1 + 2.5 * np.exp(-np.clip(t - g, 0, 9) / 0.12), 0)
        I = a[:, 7] * on * k * 1.25
        ok = (I > 0.004) & (X > -40) & (X < W + 40)
        if ok.any():
            E.bokeh(np.stack([X, Y, 0.150 * self.f / (cz - a[:, 2]) * (0.70 + a[:, 3] * 0.45), I * a[:, 8], I * a[:, 9], I * a[:, 10]], 1)[ok], float(py), 3.2)

    def glow(self, x, y, rx, ry, col, I):
        """一团柔和的光。"""
        q = 8
        w, h = int(5 * rx / q) + 1, int(5 * ry / q) + 1
        yy, xx = np.mgrid[0:h, 0:w]
        g = np.exp(-((xx * q - 2.5 * rx) / rx) ** 2 - ((yy * q - 2.5 * ry) / ry) ** 2).astype(np.float32)
        g = np.asarray(Image.fromarray(g).resize((w * q, h * q), Image.BILINEAR))
        self.E.layer(np.maximum(g - 0.002, 0)[..., None] * np.asarray(col, np.float32) * I, int(x - 2.5 * rx), int(y - 2.5 * ry))

    def beam(self, x, y, k, I):
        """车灯往左下方打出去的一束光。"""
        q, n = 6, int(1.5 * k)
        w, h = max(4, n // q), max(4, int(0.9 * n) // q)
        yy, xx = np.mgrid[0:h, 0:w]
        dx, dy = (w - xx) * q / k, (yy - h * 0.40) * q / k
        r = np.hypot(dx, dy) + 1e-3
        an = np.arctan2(dy, dx) - 0.10
        g = np.exp(-(an / 0.20) ** 2) / (1 + (r / 0.28) ** 1.6) * np.clip(r / 0.05, 0, 1) * np.clip((1.42 - r) / 0.7, 0, 1) ** 1.5
        g = np.maximum(np.asarray(Image.fromarray(g.astype(np.float32)).resize((w * q, h * q), Image.BICUBIC)), 0)
        self.E.layer(g[..., None] * np.array([1.0, 0.74, 0.42], np.float32) * I, int(x - w * q), int(y - h * q * 0.40))

    # ------------------------------------------------ 一帧
    def render(self, t):
        t = self.now = float(t)                                    # 顿那一下按整帧算，不进快门，免得线条重影
        E, s = self.E, self.s
        lo, hi = max(q for q in (0.0, T_RIDE, T_WIDE) if q <= t + 1e-9), min(q for q in (T_RIDE, T_WIDE, TOTAL + 1) if q > t + 1e-9)
        t0, t1 = max(lo, t - self.sh / 2), min(hi - 1e-6, t + self.sh / 2)
        a, b, c = self.flat(t0), self.flat(t1), self.flat(t)
        k = c[3] / c[2]
        p = self.par(t, a, b, c)
        on, pop = lamp_on(t), lamp_pop(t)
        man = t < T_MAN + 0.3 or t >= T_RIDE
        near = T_RIDE <= t < T_WIDE
        lights = [] if near else [(LAMP[0], LAMP[1] - 0.04, 0.0, 9.0 * on * (1 + 0.35 * pop))]
        hx, hh = rider_x(t) - KR * 1.50, KR * 0.36
        if man:
            fade = gone(t, T_MAN + 0.1, 0.2) if t < T_RIDE else 1.0
            lights.append((hx - 0.10, hh, 0.05, 2.2 * fade))
        mid, tip = self.lines(t)
        E.begin(p, mid, STEP, lights)
        E.sky()
        self.night(t, t0, t1, c)
        self.skyline(t, c, p)
        if p["ground"] > 0:
            E.ground()
        if not near and T_HOME <= t or t < T_HOUSE + 0.2:         # 屋里的暖光
            w = gone(t, T_HOUSE, 0.2) if t < T_RIDE else float(sm(18.6, 19.5, t))
            x, y = self.px(c, S_END - 1.02, 0.42)
            w *= 1 + 1.1 * float(sm(T_REST, T_REST + 0.6, t) * (1 - sm(T_AGAIN, T_AGAIN + 0.8, t)))
            self.glow(x, y, 0.40 * k, 0.34 * k, (1.0, 0.50, 0.17), 0.15 * w)
        moving = near or T_WIDE <= t < T_DONE or t < T_MAN + 0.4 or T_HOUSE <= t < 5.4
        nsub = 6 if moving else 3 if 4.9 < t < 8.7 else 1
        for j in range(nsub):
            tt = t0 + (t1 - t0) * (j + 0.5) / nsub
            q = dict(p, refl=0, linegain=p["linegain"] / nsub)
            for w in (0, 1):
                for n, v in zip(("x", "y", "z", "f", "px", "py"), self.flat(tt)):
                    q[f"c{w}{n}"] = v
            E.begin(q, self.lines(tt)[0] if nsub > 1 else mid, STEP, lights)
            E.line()
        if tip is not None:
            self.pen(*self.px(c, *tip))
        if not near and on > 0:
            x, y = self.px(c, LAMP[0], LN.LAMP_H + 0.03)
            z = (k / (345 * s)) ** 0.55
            g = on * (1 + pop)
            E.corona(x, y, 5 * s * z, 74 * s * z, lin("#FFB060", 1.25 * g), 1.0)
            E.corona(x, y, 7 * s * z, 5 * s * z, lin("#FFE2B0", 9 * g), 1.0)
        if man:
            x, y = self.px(c, hx, hh)
            z = (k / (345 * s)) ** 0.6
            self.beam(x, y, k, (0.34 if near else 0.42) * fade)
            E.corona(x, y, 3.0 * s * z, 22 * s * z, lin("#FFD9A0", 0.9 * fade), 1.0)
            E.corona(x, y, 3.2 * s * z, 2.6 * s * z, lin("#FFF0D0", 7 * fade), 1.0)
            x, y = self.px(c, rider_x(t) - KR * 0.09, KR * 0.62)    # 尾灯
            E.corona(x, y, 1.6 * s * z, 7 * s * z, lin("#FF3A20", 1.1 * fade), 1.0)
        E.begin(dict(p, refl=0), mid, STEP, lights)
        if p["flakegain"] > 0:
            E.snow()
        self.words(t)
        return E.finish()

    # ------------------------------------------------ 字
    def words(self, t):
        E, s, L = self.E, self.s, self.L
        x, y, z = L["big"]
        x, y, z = x * s, y * s, int(z * s)
        hx, hy, hz = L["hdr"]
        for t0, t1 in ((-1.0, 5.0), (T_ASK, 999)):
            put(E, "AI 生成 · Claude Opus 5.6 写代码画的，没用一张图", "kai", int(hz * s), hx * s, hy * s, t, t0, t1, DIM, hot=0, cps=60)
        for t0, t1 in ((-1.0, 0.72), (T_BACK, 999)):
            put(E, "把这幅画删光", "kaib", z, x, y, t, t0, t1, hot=0 if t < 1 else 4, cps=40, dur=0.2, out=0.16)
        # 删掉 ××：半拍前报出来，正拍上划掉
        put(E, "删掉", "kaib", z, x, y, t, 0.9, 8.45, cps=60, dur=0.12, out=0.12, hot=3)
        w0 = x + SH.text_w("删掉", "kaib", z, z * 0.045) + 0.42 * z
        for name, th in CUTS:
            put(E, name, "kaib", z, w0, y, t, th - 0.29, th + 0.24, AMBER, cps=90, dur=0.10, out=0.06, hot=5)
            self.strike(name, w0, y, z, t, th, th + 0.27)
        put(E, "灯", "kaib", z, w0, y, t, 5.42, 8.45, AMBER, cps=90, dur=0.12, out=0.12, hot=5)
        for a, b in OFF:
            self.strike("灯", w0, y, z, t, a, b)
        self.dialog(t)
        put(E, "他不是路人。", "kaib", z, x, y, t, T_RIDE + 0.3, T_WIDE - 0.25, cps=11, out=0.2)
        put(E, "有人在等他。", "kaib", z, x, y, t, T_WIDE + 0.3, T_HOME - 0.5, cps=11, out=0.4)
        put(E, "到家了。", "kaib", z, x, y, t, T_DONE + 0.02, T_REST - 0.16, cps=20, dur=0.3, out=0.14)
        put(E, "灯自己关了。", "kaib", z, x, y, t, T_REST + 0.08, T_ASK - 0.16, cps=16, dur=0.3, out=0.14)
        put(E, "谁给你留着灯？", "kaib", z, x, y, t, T_ASK + 0.02, T_BACK - 0.18, AMBER, cps=8, dur=0.35, out=0.16)

    def strike(self, word, x, y, z, t, a, b):
        if a <= t < b:
            w = SH.text_w(word, "kaib", z, z * 0.045)
            u = min(1.0, (t - a + 0.02) / 0.08)
            self.E.stars(np.array([self.dot(x - 0.08 * z, y - 0.36 * z, x - 0.08 * z + (w + 0.16 * z) * u, y - 0.36 * z, r=3.0, I=4.5 * math.exp(-(t - a) / 0.25) + 1.3, col=(1, .80, .55))], np.float32))

    def panel(self, x0, y0, x1, y1, r, fill, edge, op, lw=2.0):
        """圆角矩形：fill 盖住背景，edge 是描边。颜色都是线性值，None 表示不要。"""
        key = (round(x1 - x0), round(y1 - y0), round(r), fill is None, edge is None, lw)
        if key not in self.box:
            q, pad = 4, 4
            w, h = key[0] + 2 * pad, key[1] + 2 * pad
            m = []
            for solid in (True, False):
                im = Image.new("L", (w * q, h * q))
                b = (pad * q, pad * q, (w - pad) * q, (h - pad) * q)
                ImageDraw.Draw(im).rounded_rectangle(b, r * q, fill=255 if solid else None, outline=None if solid else 255, width=0 if solid else max(1, round(lw * self.s * q)))
                m.append(np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255)
            self.box[key] = m
        a, e = self.box[key]
        rgb, mul = np.zeros((*a.shape, 3), np.float32), np.ones_like(a)
        if fill is not None:
            rgb += a[..., None] * np.asarray(fill, np.float32)
            mul = 1 - a
        if edge is not None:
            rgb = rgb * (1 - e[..., None]) + e[..., None] * np.asarray(edge, np.float32)
            mul = mul * (1 - e)
        self.E.layer(rgb, round(x0) - 4, round(y0) - 4, op, np.ascontiguousarray(mul, np.float32))

    def dialog(self, t):
        """删除失败的框：弹出来抖一下，说出原因，给一个按钮。"""
        E, s = self.E, self.s
        if not T_FAIL <= t < T_RIDE:
            return
        x0, y0, x1, y1 = (q * s for q in self.L["box"])
        op = float(sm(T_FAIL - 0.02, T_FAIL + 0.05, t))
        dx = 16 * s * math.exp(-(t - T_FAIL) / 0.09) * math.sin((t - T_FAIL) * 52)
        x0, x1 = x0 + dx, x1 + dx
        self.panel(x0, y0, x1, y1, 26 * s, lin("#171A26"), lin("#C9C6D6", 0.30), op)
        ix = x0 + 52 * s
        self.still("无法删除「灯」", "kai", int(46 * s), ix, y0 + 88 * s, DIM, op)
        put(E, "还有人没到家。", "kaib", int(110 * s), ix, y0 + 252 * s, t, T_WHY, T_RIDE, cps=11, hot=5)
        b = float(sm(T_BTN, T_BTN + 0.12, t))
        if b > 0:
            down = t >= T_PRESS
            bw, bh = 236 * s, 100 * s
            sh = 6 * s * math.exp(-(t - T_PRESS) / 0.12) if down else 0
            bx, by = x1 - 52 * s - bw, y1 - 48 * s - bh
            hot = 1.1 + 2.2 * math.exp(-(t - T_PRESS) / 0.12) if down else 0
            self.panel(bx + sh, by + sh, bx + bw - sh, by + bh - sh, 20 * s, lin("#FFC27A", hot) if down else None, lin("#FFC27A", 1.0), b, 2.6)
            z = int(56 * s)
            w = SH.text_w("撤销", "kaib", z, 0)
            self.still("撤销", "kaib", z, bx + (bw - w) / 2, by + 70 * s, tuple(lin("#2A1608")) if down else AMBER, b)
            if down:                                             # 按下去的一圈波纹
                u = (t - T_PRESS) / 0.5
                if u < 1:
                    E.corona(bx + bw / 2, by + bh / 2, (135 + 130 * u ** 0.6) * s, 6 * s, lin("#FFC27A", 0.9 * (1 - u) ** 1.5), 0.0)
