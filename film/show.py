"""《最长的一夜》编舞：时间轴、镜头、笔尖、天色、星空、城市灯火、文字。

所有时间都落在 100 BPM 的格子上（一拍 0.6 秒，一小节 2.4 秒），配乐脚本共用这里的常量。
"""
import math
import os
from datetime import datetime, timedelta, timezone

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import PchipInterpolator

import line as LN

HERE = os.path.dirname(os.path.abspath(__file__))
BEAT, BAR, TOTAL = 0.6, 2.4, 69.6
T_TABLE, T_RIDER, T_STUDENT, T_TRAIN, T_NEWBORN = 4.8, 9.6, 14.4, 19.2, 21.6
T_ME = 27.6                       # “我也是。”
T_VALLEY, T_DOWN, T_BOTTOM, T_RISE = 31.2, 31.8, 35.4, 37.2
T_HOME, T_LAMP, T_REVEAL, T_TOUCH = 40.8, 45.0, 46.8, 57.6
T_SEC, T_END, T_SHRINK = 61.2, 64.8, 67.0
T_SWAP = T_SHRINK + 0.35          # 片尾从这里起，云、雪、水的相位都按“距离结束还有多久”来算，最后一帧才能接回第一帧


# ---------------------------------------------------------------- 小工具
def lin(h, k=1.0):
    h = h.lstrip("#")
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * k


def sm(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def sm5(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * x * (x * (x * 6 - 15) + 10)


def bump(a, b, c, d, x):
    return sm(a, b, x) * (1 - sm(c, d, x))


def keyed(keys):
    """分段平滑插值（每段 smoothstep），值可以是标量或向量。"""
    ts = [k[0] for k in keys]
    vs = [np.asarray(k[1], float) for k in keys]

    def f(t):
        if t <= ts[0]:
            return vs[0]
        for i in range(len(ts) - 1):
            if t < ts[i + 1]:
                return vs[i] + (vs[i + 1] - vs[i]) * sm(ts[i], ts[i + 1], t)
        return vs[-1]
    return f


# ---------------------------------------------------------------- 线与笔尖
PTS, ARC, MARK, _raw = LN.build()
N = len(ARC)
STEP = float(ARC[1] - ARC[0])
LEN = float(ARC[-1])
S_END = float(PTS[-1, 0])
IDX = {k: int(np.searchsorted(ARC, v)) for k, v in MARK.items()}


def _pace():
    """笔速：弯越急越慢（手画的三分之一次方律），返回每个采样点的耗时权重与粗细。"""
    q = PTS[:, :2]
    k = 9
    a = np.roll(q, k, 0)
    b = np.roll(q, -k, 0)
    u, v = q - a, b - q
    ang = np.abs(np.arctan2(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0], (u * v).sum(1)))
    ang[:k] = ang[-k:] = 0
    cur = np.convolve(ang / (k * STEP), np.hanning(31) / np.hanning(31).sum(), "same")
    cost = (1 + cur / 2.2) ** (1 / 3)
    wid = 0.90 + 0.30 * np.clip((cost - 1.0) / 1.6, 0, 1)
    return cost, wid


COST, WID = _pace()
CCOST = np.r_[0, np.cumsum(COST[1:] * STEP)]
M = MARK
_seg = [  # (起, 止, 弧长起, 弧长止, 缓入缓出)
    (0.00, 0.95, 0.010, 0.06, 0.4), (0.95, 1.70, 0.06, M["beat1"], 0.25), (1.70, 2.75, M["beat1"], M["beat1"] + 0.22, 0.3),
    (2.75, 3.50, M["beat1"] + 0.22, M["beat2"], 0.25), (3.50, 4.95, M["beat2"], M["table"] + 0.03, 0.3),
    (4.95, 8.55, M["table"] + 0.03, M["rider"] - 0.16, 0.12), (8.55, 9.75, M["rider"] - 0.16, M["rider"] - 0.02, 0.3),
    (9.75, 13.25, M["rider"] - 0.02, M["student"] - 0.42, 0.12), (13.25, 14.55, M["student"] - 0.42, M["student"] - 0.02, 0.3),
    (14.55, 18.15, M["student"] - 0.02, M["train"] - 0.20, 0.12), (18.15, 19.25, M["train"] - 0.20, M["train"], 0.3),
    (19.25, 21.45, M["train"], M["train1"] + 0.35, 0.10), (21.45, 21.95, M["train1"] + 0.35, M["newborn"], 0.2),
    (21.95, 25.70, M["newborn"], M["fist1"] + 0.10, 0.12), (25.70, 27.30, M["fist1"] + 0.10, M["valley"] - 0.13, 0.3),
    (27.30, 30.30, M["valley"] - 0.13, M["valley"] - 0.04, 0.3), (30.30, T_DOWN, M["valley"] - 0.04, M["valley_top"], 0.25),
    (T_HOME, 44.70, M["home"], M["lamp0"], 0.10), (44.70, T_LAMP + 0.15, M["lamp0"], LEN, 0.15),
]


def _tip_table():
    dt = 1 / 480
    tt = np.arange(0, TOTAL + dt, dt)
    aa = np.zeros_like(tt)
    for t0, t1, a0, a1, r in _seg:
        m = (tt >= t0) & (tt <= t1)
        u = (tt[m] - t0) / (t1 - t0)
        # 梯形速度：两端各用 r 的时间加减速
        e = np.where(u < r, u * u / (2 * r), np.where(u > 1 - r, 1 - r - (1 - u) ** 2 / (2 * r), u - r / 2)) / (1 - r)
        c0, c1 = np.interp([a0, a1], ARC, CCOST)
        aa[m] = np.interp(c0 + e * (c1 - c0), CCOST, ARC)
    # 山谷：横坐标是日期，匀速走，每个节气正好落在一个八分音符上
    i0, i1, i2 = IDX["valley_top"], IDX["valley_bottom"], IDX["valley_end"]
    for t0, t1, a, b in ((T_DOWN, T_BOTTOM, i0, i1), (T_RISE, T_HOME, i1, i2)):
        m = (tt >= t0) & (tt <= t1)
        x = PTS[a, 0] + (tt[m] - t0) / (t1 - t0) * (PTS[b, 0] - PTS[a, 0])
        aa[m] = np.interp(x, PTS[a:b + 1, 0], ARC[a:b + 1])
    m = (tt > T_BOTTOM) & (tt < T_RISE)
    aa[m] = ARC[i1] + 0.02 * np.sin((tt[m] - T_BOTTOM) / (T_RISE - T_BOTTOM) * np.pi) * 0
    aa[tt > T_LAMP + 0.15] = LEN
    return tt, np.maximum.accumulate(aa)


TT, TA = _tip_table()


def tip(t):
    return float(np.interp(t, TT, TA))


_u = np.r_[True, np.diff(TA) > 1e-9]
DRAWN = np.interp(ARC, TA[_u], TT[_u])     # 每个点被画出的时刻

SC = [("start", 0.0, T_TABLE + 1.2), ("table", T_TABLE, T_RIDER + 0.6), ("rider", T_RIDER, T_STUDENT + 0.6), ("student", T_STUDENT, T_TRAIN + 0.5),
      ("train", T_TRAIN, T_NEWBORN + 0.7), ("newborn", T_NEWBORN, T_DOWN + 1.0), ("valley", T_VALLEY, T_HOME + 1.4), ("home", T_HOME, 999)]
OUT_T = np.zeros(N)
for _i, (_n, _a, _b) in enumerate(SC):
    OUT_T[IDX[_n]:] = _b
SPAN = {n: (PTS[IDX[n], 0], PTS[IDX[SC[i + 1][0]] if i + 1 < len(SC) else -1, 0]) for i, (n, _, _) in enumerate(SC)}


# ---------------------------------------------------------------- 线的生命：画完以后还在动
def _sl(a, b):
    return slice(IDX[a], IDX[b])


def deform(t):
    p = PTS.copy()
    calm = 1 - sm(T_REVEAL, T_REVEAL + 2, t) * 0.6
    # 热气
    q = _sl("steam0", "steam1")
    h = p[q, 1]
    w = np.clip((h - 0.84) / 0.5, 0, 1)
    p[q, 0] += 0.030 * w * np.sin(h * 7.5 - t * 2.6) + 0.012 * w * np.sin(h * 13 - t * 4.1)
    # 望着空椅子的人，轻轻呼吸
    q = _sl("wait0", "rider")
    h = p[q, 1]
    p[q, 0] -= 0.010 * np.clip((h - 0.6) / 0.8, 0, 1) * (0.5 + 0.5 * math.sin(t * 1.5))
    # 骑手：车身抖动、竹蜻蜓转
    q = _sl("rider", "student")
    h = p[q, 1]
    g = bump(T_RIDER, T_RIDER + 1, T_STUDENT, T_STUDENT + 1, t) + 0.35 * sm(T_REVEAL, T_REVEAL + 2, t)
    p[q, 1] += 0.0055 * g * np.clip((h - 0.34) / 0.1, 0, 1) * math.sin(2 * math.pi * 3.7 * t) * (1 + 0.4 * math.sin(t * 5))
    q = _sl("copter0", "copter1")
    c = PTS[IDX["copter0"], 0]
    p[q, 0] = c + (p[q, 0] - c) * math.cos(2 * math.pi * 1.35 * t)
    # 考生：头一点一点往下坠，又猛地抬起来；书页翻起来又落回去
    q = _sl("student", "desk0")
    x0, y0 = PTS[IDX["student"], 0] + 0.60, 0.93
    u = ((t - T_STUDENT) % 2.4) / 2.4
    nod = (sm(0.10, 0.72, u) - sm(0.74, 0.82, u)) * calm
    w = np.clip((p[q, 1] - 0.93) / 0.16, 0, 1)
    a = -0.085 * nod * w
    dx, dy = p[q, 0] - x0, p[q, 1] - y0
    p[q, 0] = x0 + dx * np.cos(a) - dy * np.sin(a)
    p[q, 1] = y0 + dx * np.sin(a) + dy * np.cos(a) - 0.012 * nod * w
    q = _sl("page0", "page1")
    x0, y0 = PTS[IDX["page0"], :2]
    a = 0.55 * math.sin(2 * math.pi * (t - T_STUDENT) / 2.4) - 0.25
    dx, dy = p[q, 0] - x0, p[q, 1] - y0
    r = np.hypot(dx, dy) / 0.25
    p[q, 0] = x0 + dx * np.cos(a * r) - dy * np.sin(a * r)
    p[q, 1] = y0 + dx * np.sin(a * r) + dy * np.cos(a * r)
    # 夜车往前开：后面的地平线被拉长，前面的被压短
    d = 0.62 * float(sm(T_TRAIN + 0.1, T_NEWBORN + 1.0, t)) - 0.0
    i0, i1, i2, i3 = IDX["train0"] - int(0.33 / STEP), IDX["train0"], IDX["train1"], IDX["newborn"]
    w = np.zeros(N)
    w[i0:i1] = np.linspace(0, 1, i1 - i0)
    w[i1:i2] = 1
    w[i2:i3] = np.linspace(1, 0, i3 - i2)
    p[:, 0] += d * w
    # 抱着孩子轻轻摇
    i0, i1, i2 = IDX["newborn"], IDX["fist1"], IDX["valley_top"]
    w = np.zeros(N)
    w[i0:i1] = 1
    w[i1:i2] = 1 - sm(0, 1, np.linspace(0, 1, i2 - i1))
    a = 0.013 * math.sin(2 * math.pi * t / 4.8) * calm
    x0 = PTS[i0, 0] + 0.2
    dx, dy = p[:, 0] - x0, p[:, 1].copy()
    gh = np.clip(dy / 0.3, 0, 1)
    p[:, 0] += w * gh * (-dy * a)
    p[:, 1] += w * gh * (dx * a)
    f0 = IDX["fist0"]
    w = np.zeros(N)
    w[f0:i1] = np.clip((PTS[f0:i1, 1] - 0.66) / 0.25, 0, 1)
    w[i1:i2] = 1 - sm(0, 1, np.linspace(0, 1, i2 - i1))
    p[:, 0] += w * 0.013 * math.sin(t * 2.3)
    p[:, 1] += w * 0.011 * math.sin(t * 3.1 + 1)
    # 炊烟与猫尾巴
    q = _sl("smoke0", "smoke1")
    n = q.stop - q.start
    w = np.sin(np.linspace(0, math.pi, n))
    p[q, 1] += 0.028 * w * np.sin(p[q, 0] * 5 - t * 2.4)
    q = _sl("tail0", "tail1")
    x0, y0 = PTS[IDX["tail1"], :2]
    a = 0.30 * math.sin(t * 2.0) * calm
    dx, dy = p[q, 0] - x0, p[q, 1] - y0
    p[q, 0] = x0 + dx * np.cos(a) - dy * np.sin(a)
    p[q, 1] = np.maximum(0.004, y0 + dx * np.sin(a) + dy * np.cos(a))
    return p


# 每拍沿线跑过一次的光脉冲
def pulses(t):
    out = []
    if t < T_REVEAL:
        beat = BEAT * 2
        for k in range(3):
            tb = math.floor(t / beat) * beat - k * beat
            if tb < 4.8:
                continue
            age = t - tb
            a1 = tip(t)
            a0 = max(0.0, a1 - 15.0)
            pos = a0 + (a1 - a0) * min(1.2, age / 1.15)
            out.append((pos, 0.55 * float(1 - sm(0.9, 1.25, age)), 0.40))
    elif t < T_TOUCH + 0.4:
        for k in range(7):
            u = ((t - T_REVEAL) / 4.2 + k / 7) % 1
            out.append((u * LEN, 0.8 * float(sm(T_REVEAL, T_REVEAL + 2.5, t)), 0.8))
    return out


def line_state(t):
    p = deform(t)
    age = np.maximum(0, t - DRAWN)
    ember = 0.20
    vis = ember + (1 - ember) * (1 - sm(0, 2.2, t - OUT_T))
    vis = vis + (1.05 - vis) * sm(T_REVEAL + 0.4, T_REVEAL + 5.0, t)
    I = vis * (1 + 3.2 * np.exp(-age / 0.16) + 0.65 * np.exp(-age / 0.9))
    T = 0.20 + 0.80 * np.exp(-age / 0.32) + 0.10 * np.sin(ARC * 0.9 + t * 0.7)
    I = I * (1 + 0.16 * np.sin(ARC * 1.7 + t * 1.3) * np.sin(ARC * 0.53 - t * 0.7) + 0.05 * np.sin(ARC * 2.9 + t * 7.0))
    for pos, amp, w in pulses(t):
        g = amp * np.exp(-((ARC - pos) / w) ** 2)
        I += g * vis
        T += 0.35 * g
    if t >= T_TOUCH - 0.02:  # 合上的那一刻：光从接点向两边跑满整圈
        d = np.minimum(ARC, LEN - ARC)
        front = (t - T_TOUCH) / 0.75 * LEN * 0.5
        k = math.exp(-(t - T_TOUCH) / 1.1)
        I += 7.0 * k * np.exp(-np.abs(d - front) / 3.0) * (d < front + 2.0)
        T += 0.8 * k * (d < front)
    st = np.empty((N, 6), np.float32)
    st[:, :3] = p
    st[:, 3] = I
    st[:, 4] = np.clip(T, 0, 1)
    st[:, 5] = WID
    return st


# ---------------------------------------------------------------- 时刻
CLOCK = PchipInterpolator(*zip(*[
    (0, 0), (3.6, 2.5), (5.3, 98), (9.1, 100.5), (10.1, 295), (13.9, 297.5), (14.9, 464), (18.7, 466.5), (19.6, 546), (21.3, 548.5),
    (22.3, 625), (30.3, 628), (31.8, 640), (T_BOTTOM - 0.05, 717.9), (T_BOTTOM, 718), (T_RISE, 718.4), (40.9, 790), (41.9, 798), (T_REVEAL, 801),
    (T_TOUCH, 880), (T_END, 884), (T_SHRINK, 905), (TOTAL, 1440)]))


def clock_text(t):
    m = int(1012 + float(CLOCK(min(t, TOTAL))) + 1e-6) % 1440
    return f"{m // 60:02d}:{m % 60:02d}"


# ---------------------------------------------------------------- 镜头
KMAX = 2 * math.pi / S_END      # 卷满一圈时的曲率
R_RING = 1 / KMAX


def kappa(t):
    if t <= T_REVEAL + 0.3:
        return 0.0
    u = (t - T_REVEAL - 0.3) / (T_TOUCH - T_REVEAL - 0.3)
    if u >= 1:
        return KMAX
    e = sm5(0, 1, u)
    # 最后一小段放慢：两端迟迟不肯碰上
    return KMAX * float(0.72 * e + 0.28 * u ** 2.2)


PHI_BABY = KMAX * (float(PTS[IDX["baby1"], 0]) - 0.28 - S_END)


def spin(t):
    """圆环的转角（逆时针为正）。"""
    return PHI_BABY * float(sm(T_TOUCH + 1.4, T_END + 0.5, t)) - 0.05 * max(0.0, t - T_END - 0.5)


class View:
    def __init__(self, W, H):
        self.W, self.H = W, H
        self.v = H > W
        self.k0 = W / 1080 if self.v else H / 1080
        s = self.k0
        self.f = 2300.0 * s
        if self.v:
            c = 540
            ring = (540, 905, 104.0)
            shots = [  # t, 中心 s, 每单位像素, 地面线 y, 主点 x, 机高
                (0.0, 0.02, 560, 1300, c, .30), (0.9, 0.05, 560, 1300, c, .30), (3.3, 1.02, 520, 1300, c, .30), (4.2, 1.75, 470, 1300, c, .30),
                (5.6, 3.24, 425, 1300, c, .30), (9.0, 3.36, 432, 1300, c, .30), (10.4, 5.46, 490, 1310, c, .28), (13.7, 5.58, 498, 1310, c, .28),
                (15.1, 7.42, 468, 1310, c, .30), (18.5, 7.50, 476, 1310, c, .30), (19.9, 10.25, 292, 1300, c, .34), (21.2, 10.75, 292, 1300, c, .34),
                (22.8, 13.40, 525, 1345, c, .30), (26.0, 13.46, 538, 1348, c, .30), (30.2, 13.52, 550, 1350, c, .30),
                (T_DOWN, 14.75, 440, 1330, c, .30), (T_BOTTOM - .2, 16.36, 405, 1310, c, .30), (T_RISE, 16.50, 412, 1310, c, .30),
                (T_HOME, 18.42, 420, 1310, c, .30), (42.4, 19.36, 436, 1310, c, .30), (T_REVEAL, 19.44, 444, 1310, c, .30)]
        else:
            c = 700
            ring = (960, 556, 97.0)
            shots = [
                (0.0, 0.02, 470, 800, 960, .30), (0.9, 0.05, 470, 800, 960, .30), (3.3, 1.02, 450, 800, 940, .30), (4.2, 1.75, 430, 800, 860, .30),
                (5.6, 3.24, 420, 805, c, .30), (9.0, 3.36, 428, 805, c, .30), (10.4, 5.46, 450, 805, c, .28), (13.7, 5.58, 458, 805, c, .28),
                (15.1, 7.42, 440, 805, c, .30), (18.5, 7.50, 446, 805, c, .30), (19.9, 10.25, 340, 805, c, .34), (21.2, 10.75, 340, 805, c + 40, .34),
                (22.8, 13.40, 470, 825, c, .30), (26.0, 13.46, 478, 825, c, .30), (30.2, 13.52, 486, 825, c, .30),
                (T_DOWN, 14.75, 388, 830, 760, .30), (T_BOTTOM - .2, 16.36, 384, 830, 800, .30), (T_RISE, 16.50, 390, 830, 800, .30),
                (T_HOME, 18.42, 388, 830, 770, .30), (42.4, 19.36, 392, 832, c + 50, .30), (T_REVEAL, 19.44, 398, 832, c + 50, .30)]
        self.ring = tuple(q * s for q in ring)
        a = np.array(shots, float)
        a[:, 2:5] *= s
        tt = a[:, 0]
        self.fx = PchipInterpolator(tt, a[:, 1])
        self.fk = PchipInterpolator(tt, np.log(a[:, 2]))
        self.fy = PchipInterpolator(tt, a[:, 3])
        self.fp = PchipInterpolator(tt, a[:, 4])
        self.fc = PchipInterpolator(tt, a[:, 5])
        self.last = a[-1]

    def cam(self, t):
        """(cx, cy, cz, f, px, py) 与地面线屏幕高度。"""
        if t <= T_REVEAL:
            cx, k, yg, px, cy = float(self.fx(t)), math.exp(float(self.fk(t))), float(self.fy(t)), float(self.fp(t)), float(self.fc(t))
        else:
            _, cx0, k0, yg0, px0, cy0 = self.last
            rx, ry, rk = self.ring
            u = (t - T_REVEAL) / (T_TOUCH - T_REVEAL)
            e = float(sm5(0, 0.94, u))
            k = math.exp(math.log(k0) + (math.log(rk) - math.log(k0)) * e)
            w = (1 / k - 1 / k0) / (1 / rk - 1 / k0)      # 随拉远的距离走，轨迹才像真的在后退
            cx = cx0 + (S_END - cx0) * w
            px = px0 + (rx - px0) * w
            top = ry - R_RING * rk
            cy = cy0 + (-R_RING - cy0) * w
            yg = yg0 + (top - yg0) * w
            if t > T_SHRINK:
                z = float(sm(T_SHRINK, TOTAL - 0.25, t)) ** 1.15
                k = math.exp(math.log(rk) + (math.log(0.55) - math.log(rk)) * z)
                tx, ty = float(self.fp(0)) + (0 - float(self.fx(0))) * math.exp(float(self.fk(0))), float(self.fy(0)) - LN.LAMP_H * math.exp(float(self.fk(0)))
                m = float(sm(T_SHRINK, TOTAL - 0.35, t))
                ccx, ccy = rx + (tx - rx) * m, ry + (ty - ry) * m
                px, yg = ccx, ccy - R_RING * k
        d = self.f / k
        return cx, cy, d, self.f, px, yg - k * cy, yg

    def world(self, t, s, h, z=0.0):
        """世界坐标（平地）→ 屏幕。"""
        cx, cy, cz, f, px, py, _ = self.cam(t)
        q = f / (cz - z)
        return px + (s - cx) * q, py - (h - cy) * q


# ---------------------------------------------------------------- 天色
def _pal(h0, h1, h2, h3, k=1.0):
    return np.concatenate([lin(h, k) for h in (h0, h1, h2, h3)])


SKY = keyed([
    (0.0, _pal("#E08040", "#A85A4C", "#33425E", "#0A1730", 0.40)),
    (3.4, _pal("#B8683E", "#7C5054", "#263650", "#081226", 0.40)),
    (5.4, _pal("#34495C", "#1F334A", "#111F34", "#070E1C", 0.80)),
    (9.2, _pal("#34495C", "#1F334A", "#111F34", "#070E1C", 0.80)),
    (10.4, _pal("#4A4A4C", "#28323E", "#121C2A", "#070C16", 0.80)),
    (13.8, _pal("#4A4A4C", "#28323E", "#121C2A", "#070C16", 0.80)),
    (15.2, _pal("#20324C", "#142238", "#0B1526", "#050A15", 0.80)),
    (19.8, _pal("#17293E", "#0F1E30", "#081220", "#040813", 0.80)),
    (22.8, _pal("#1F4050", "#132B3A", "#0A1927", "#050B15", 0.82)),
    (30.4, _pal("#1F4050", "#132B3A", "#0A1927", "#050B15", 0.82)),
    (T_BOTTOM, _pal("#112638", "#0A1826", "#050D18", "#02050C", 0.78)),
    (T_RISE, _pal("#112638", "#0A1826", "#050D18", "#02050C", 0.78)),
    (T_HOME, _pal("#4A7088", "#28485E", "#132A40", "#081424", 0.85)),
    (T_REVEAL, _pal("#5C869C", "#33586F", "#17324A", "#0A182A", 0.88)),
    (53.0, _pal("#43586C", "#22364C", "#0F1D30", "#060D1A", 0.85)),
    (T_TOUCH - 1.5, _pal("#A87E60", "#5A6470", "#1D3550", "#0B1A2E", 0.85)),
    (T_TOUCH, _pal("#D89A64", "#8C7C74", "#2F4E6C", "#10243C", 0.88)),
    (T_TOUCH + 1.6, _pal("#FFB766", "#FFA27A", "#EEC3AC", "#6A9DCB", 0.78)),
    (T_END, _pal("#FFC47C", "#FFB28A", "#EECAB4", "#6CA2D0", 0.82)),
    (T_SHRINK + 0.9, _pal("#E6E2CE", "#BDD2DC", "#7FAACB", "#3F74A8", 0.74)),
    (T_SHRINK + 1.7, _pal("#F0A058", "#C47C66", "#4C6480", "#183050", 0.62)),
    (TOTAL, _pal("#E08040", "#A85A4C", "#33425E", "#0A1730", 0.40)),
])
# 地平线上的余晖/曙光：颜色 + 强度
GLOW = keyed([
    (0.0, np.r_[lin("#FF8A3C"), 0.46]), (3.4, np.r_[lin("#FF7A38"), 0.36]), (5.4, np.r_[lin("#C8743A"), 0.16]), (10.4, np.r_[lin("#D08040"), 0.24]),
    (15.2, np.r_[lin("#90603A"), 0.08]), (19.8, np.r_[lin("#385468"), 0.05]), (T_BOTTOM, np.r_[lin("#24485E"), 0.03]), (T_HOME, np.r_[lin("#6A98A8"), 0.10]),
    (T_REVEAL, np.r_[lin("#88A8B0"), 0.16]), (T_TOUCH - 0.4, np.r_[lin("#F0A060"), 0.30]), (T_TOUCH + 1.6, np.r_[lin("#FFA850"), 0.40]), (T_END, np.r_[lin("#FFBC68"), 0.40]),
    (T_SHRINK + 0.9, np.r_[lin("#FFF0D0"), 0.2]), (TOTAL, np.r_[lin("#FF8A3C"), 0.46])])
CLOUD = keyed([
    (0.0, np.r_[lin("#F08850"), 0.62]), (3.4, np.r_[lin("#A86450"), 0.50]), (5.4, np.r_[lin("#4A5A6A"), 0.40]), (10.4, np.r_[lin("#6A5E54"), 0.55]),
    (15.2, np.r_[lin("#2C3E54"), 0.28]), (19.8, np.r_[lin("#1C2E40"), 0.10]), (T_BOTTOM, np.r_[lin("#14242F"), 0.04]), (T_HOME, np.r_[lin("#54788C"), 0.28]),
    (T_REVEAL, np.r_[lin("#7494A4"), 0.36]), (53.0, np.r_[lin("#3E5468"), 0.10]), (T_TOUCH - 1.0, np.r_[lin("#9A7058"), 0.22]), (T_TOUCH + 1.6, np.r_[lin("#FFC890"), 0.58]), (T_END, np.r_[lin("#FFD6A4"), 0.58]),
    (TOTAL, np.r_[lin("#F08850"), 0.62])])
AMB = keyed([  # 雪和水面受到的天光
    (0.0, lin("#7C7078", 0.34)), (5.4, lin("#3C5268", 0.36)), (10.4, lin("#40505C", 0.36)), (15.2, lin("#283E58", 0.34)), (19.8, lin("#1E3448", 0.36)),
    (22.8, lin("#264856", 0.36)), (T_BOTTOM, lin("#183040", 0.36)), (T_HOME, lin("#4A7488", 0.38)), (T_REVEAL, lin("#5C8494", 0.40)), (53.0, lin("#34506A", 0.36)),
    (T_TOUCH, lin("#8A8078", 0.4)), (T_TOUCH + 1.6, lin("#FFD8B0", 0.6)), (TOTAL - 1.5, lin("#C8C0B8", 0.5)), (TOTAL, lin("#7C7078", 0.34))])
STARS = keyed([(0, 0.05), (3.4, 0.20), (5.4, 0.55), (10.4, 0.30), (13.8, 0.45), (15.2, 1.0), (19.8, 1.9), (22.8, 1.35), (30.4, 1.5), (T_BOTTOM, 2.3), (T_RISE, 2.3),
               (T_HOME, 1.0), (T_REVEAL, 0.7), (51.0, 1.7), (T_TOUCH - 0.6, 0.8), (T_TOUCH + 0.5, 0.0), (TOTAL - 0.8, 0.0), (TOTAL, 0.05)])
MILKY = keyed([(0, 0), (15.2, 0.10), (19.8, 0.75), (22.8, 0.55), (30.4, 0.7), (T_BOTTOM, 1.0), (T_RISE, 1.0), (T_HOME, 0.25), (T_REVEAL, 0.15), (51.0, 0.8), (T_TOUCH - 0.6, 0.4), (T_TOUCH + 0.4, 0)])
_wt = np.arange(0, TOTAL + 0.02, 0.01)
_wv = np.array([-0.16 - 1.9 * float(bump(9.3, 10.6, 13.6, 15.0, q)) - 0.9 * float(bump(19.0, 19.8, 21.2, 22.4, q)) for q in _wt])
_wx = np.r_[0, np.cumsum(_wv[1:] * 0.01)]


def wind(t):
    return float(np.interp(t, _wt, _wv)), float(np.interp(t, _wt, _wx))


FLAKES = keyed([(0, 1500), (4.8, 2600), (9.8, 5200), (13.8, 5200), (15.4, 2600), (19.8, 1300), (22.8, 1500), (30.4, 1200), (T_BOTTOM, 700), (T_HOME, 900), (T_REVEAL, 700), (TOTAL, 1500)])


# ---------------------------------------------------------------- 真实星空（北京，朝正南）
class Sky:
    def __init__(self):
        z = np.load(os.path.join(HERE, "data", "sky.npz"))
        s = z["stars"].astype(float)
        ra, dec = np.radians(s[:, 0]), np.radians(s[:, 1])
        self.v = np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], 1)
        self.mag = s[:, 2]
        fl = 10 ** (-0.4 * (self.mag - 1.0))
        self.flux = 5.2 * fl ** 0.62
        self.sig = 0.62 + 0.42 * np.clip((2.8 - self.mag) / 4, 0, 1.2)
        bv = np.clip(s[:, 3], -0.3, 1.8)
        r = np.interp(bv, [-0.3, 0.0, 0.6, 1.2, 1.8], [0.70, 0.86, 1.0, 1.0, 1.0])
        g = np.interp(bv, [-0.3, 0.0, 0.6, 1.2, 1.8], [0.82, 0.91, 0.95, 0.80, 0.66])
        b = np.interp(bv, [-0.3, 0.0, 0.6, 1.2, 1.8], [1.0, 1.0, 0.86, 0.56, 0.38])
        self.rgb = np.stack([r, g, b], 1)
        self.tw = np.random.default_rng(3).uniform(0, 2 * np.pi, (len(s), 2))
        self.mw = z["milkyway"].astype(np.float32) / 255
        self.t0 = datetime(2026, 12, 21, 16, 52, tzinfo=timezone(timedelta(hours=8)))

    def rot(self, t):
        """赤道坐标 → 地平坐标（x 西，y 天顶，z 正南）的旋转矩阵。"""
        m = float(CLOCK(min(t, TOTAL)))
        jd = (self.t0 + timedelta(minutes=m)).timestamp() / 86400 + 2440587.5
        lst = math.radians((280.46061837 + 360.98564736629 * (jd - 2451545.0) + 116.40) % 360)
        la = math.radians(39.90)
        c, s = math.cos(lst), math.sin(lst)
        up = np.array([math.cos(la) * c, math.cos(la) * s, math.sin(la)])
        south = np.array([math.sin(la) * c, math.sin(la) * s, -math.cos(la)])
        west = np.cross(south, up)
        if west @ np.array([s, -c, 0]) < 0:
            west = -west
        return np.stack([west, up, south])

    @staticmethod
    def project(d, x0, y0, scale, alt0):
        """以方位正南、高度 alt0 为中心的球极投影，y0 是高度 0 度落在的屏幕行。"""
        ca, sa = math.cos(alt0), math.sin(alt0)
        X, Y, Z = d[..., 0], d[..., 1] * ca - d[..., 2] * sa, d[..., 1] * sa + d[..., 2] * ca
        k = 2 / np.maximum(1e-3, 1 + Z)
        yh = 2 * math.tan(alt0 / 2) * scale
        return x0 + X * k * scale, y0 - yh - Y * k * scale, Z

    def stars(self, t0, t1, x0, y0, scale, W, H, amp, t, below):
        out = []
        for tt in (t0, t1):
            d = self.v @ self.rot(tt).T
            x, y, Z = self.project(d, x0, y0, scale, 0.62)
            out.append((x, y, Z, d[:, 1]))
        (xa, ya, Za, al), (xb, yb, Zb, _) = out
        ok = (Za > -0.55) & (xa > -9) & (xa < W + 9) & (ya > -9) & (ya < H + 9) & (np.hypot(xb - xa, yb - ya) < 90)
        if not below:
            ok &= al > -0.01
        tw = 1 + 0.22 * np.sin(t * 5.1 + self.tw[:, 0]) * np.sin(t * 3.3 + self.tw[:, 1])
        ext = np.clip(al / 0.16, 0, 1) if not below else np.ones_like(al)
        e = self.flux * tw * ext * amp
        ok &= e > 0.006
        s = max(1.0, W / 1080 if H > W else H / 1080)
        a = np.concatenate([np.stack([xa, ya, xb, yb, self.sig * s], 1), self.rgb * (e * s * s)[:, None]], 1)[ok]
        return a.astype(np.float32)

    def milky(self, t, x0, y0, scale, W, H):
        """按屏幕网格反查银河亮度，返回 (低分辨率 RGB)。"""
        q = 12
        xs, ys = np.meshgrid(np.arange(0, W + q, q) + 0.0, np.arange(0, H + q, q) + 0.0)
        alt0 = 0.62
        yh = 2 * math.tan(alt0 / 2) * scale
        X, Y = (xs - x0) / scale, (y0 - yh - ys) / scale
        r2 = X * X + Y * Y
        Z = (4 - r2) / (4 + r2)
        k = 4 / (4 + r2)
        X, Y = X * k, Y * k
        ca, sa = math.cos(alt0), math.sin(alt0)
        d = np.stack([X, Y * ca + Z * sa, -Y * sa + Z * ca], -1) @ self.rot(t)
        ra, dec = np.arctan2(d[..., 1], d[..., 0]) % (2 * np.pi), np.arcsin(np.clip(d[..., 2], -1, 1))
        u, v = ra / (2 * np.pi) * 1440 - 0.5, (np.pi / 2 - dec) / np.pi * 720 - 0.5
        ui, vi = np.floor(u).astype(int), np.clip(np.floor(v).astype(int), 0, 718)
        fu, fv = u - ui, np.clip(v - vi, 0, 1)
        A = self.mw
        g = lambda a, b: A[b, a % 1440]
        m = (g(ui, vi) * (1 - fu) + g(ui + 1, vi) * fu) * (1 - fv) + (g(ui, vi + 1) * (1 - fu) + g(ui + 1, vi + 1) * fu) * fv
        return m


# ---------------------------------------------------------------- 城市灯火：每扇窗有自己熄灯和亮灯的时间
class City:
    def __init__(self):
        r = np.random.default_rng(1222)
        rows, box = [], []
        x = -30.0
        while x < 52:
            w, h = r.uniform(0.9, 2.7), r.uniform(1.3, 4.6) * (1 if r.random() < .8 else 1.4)
            z = -r.uniform(38, 58)
            dx, dy = r.uniform(0.40, 0.52), r.uniform(0.40, 0.50)
            tone, busy = r.random(), r.uniform(0.35, 0.80)
            box.append((x - 0.25, x + w, h + 0.35, z, r.uniform(0.5, 1.0)))
            for i in range(int(w / dx)):
                for j in range(int(h / dy)):
                    if r.random() > busy:
                        continue
                    on = r.normal(66, 38)
                    off = r.normal(352, 78) if r.random() > 0.022 else 5000
                    wake = r.normal(812, 34) if r.random() < 0.55 else 5000
                    c = r.random()
                    col = (1.0, .62, .28) if c < .50 + .25 * tone else (1.0, .80, .52) if c < .84 else (.80, .90, 1.0) if c < .95 else (.45, .66, 1.0)
                    rows.append((x + i * dx + r.uniform(-.05, .05), 0.30 + j * dy, z, r.uniform(.75, 1.15), on, off, wake, r.uniform(.03, .20) ** 1.0, *col))
            x += w + r.uniform(0.1, 1.9)
        x = -34
        while x < 58:  # 路灯
            rows.append((x, r.uniform(.5, .75), -r.uniform(20, 32), r.uniform(.9, 1.5), 5, 560 if r.random() < .8 else 610, 5000, r.uniform(.06, .24), 1.0, .50, .17))
            x += r.exponential(1.6) + 0.5
        self.a, self.b = np.array(rows), np.array(box)
        self.car = [(r.uniform(-20, 30), r.choice([-1, 1]), r.uniform(2.2, 4.2), r.uniform(-17, -12)) for _ in range(24)]

    def shapes(self, t, V, kap):
        """楼的剪影，比天色略暗，只看得出轮廓。"""
        b = self.b
        cx, cy, cz, f, px, py, _ = V.cam(t)
        q = f / (cz - b[:, 3])
        dn = 0.5 * kap * b[:, 3] ** 2
        out = np.empty((len(b), 6), np.float32)
        out[:, 0], out[:, 1] = px + (b[:, 0] - cx) * q, px + (b[:, 1] - cx) * q
        out[:, 2], out[:, 3] = py - (b[:, 2] - dn - cy) * q, py + (cy + 2) * q
        out[:, 4] = 5.0 * V.k0
        out[:, 5] = (0.62 + 0.10 * b[:, 4]) * (1 - 0.72 * float(sm(18.5, 20, t)))
        return out[(out[:, 1] > -30) & (out[:, 0] < V.W + 30)]

    def lights(self, t, V, kap):
        a = self.a
        m = float(CLOCK(min(t, TOTAL)))
        on = np.clip((m - a[:, 4]) / 3 + .5, 0, 1) * np.clip((a[:, 5] - m) / 3 + .5, 0, 1) + np.clip((m - a[:, 6]) / 2 + .5, 0, 1) * (a[:, 5] < 4000)
        cx, cy, cz, f, px, py, _ = V.cam(t)
        d = cz - a[:, 2]
        q = f / d
        y = a[:, 1] - 0.5 * kap * a[:, 2] ** 2
        X, Y = px + (a[:, 0] - cx) * q, py - (y - cy) * q
        coc = 0.150 * V.f / d * (0.70 + a[:, 3] * 0.45)
        I = a[:, 7] * on
        ok = (I > 0.004) & (X > -40) & (X < V.W + 40)
        out = np.stack([X, Y, coc, I * a[:, 8], I * a[:, 9], I * a[:, 10]], 1)[ok]
        g = float(bump(4.6, 6, 15, 17, t))
        if g > 0:
            cars = []
            for x0, dr, sp, z in self.car:
                x = (x0 + dr * sp * t + 25) % 62 - 25
                q = f / (cz - z)
                for o in (0, 0.42):
                    cars.append((px + (x + o * dr - cx) * q, py - (0.16 - cy) * q, 0.20 * V.f / (cz - z) * 0.62, *((1.0, .82, .55) if dr > 0 else (1.0, .09, .04))))
            c = np.array(cars)
            c[:, 3:] *= 0.42 * g
            out = np.concatenate([out, c])
        return out.astype(np.float32)


# ---------------------------------------------------------------- 文字
FONT = {
    "kai": ("/usr/share/fonts/truetype/lxgw-wenkai/LXGWWenKai-Regular.ttf", 0),
    "kaib": ("/usr/share/fonts/truetype/lxgw-wenkai/LXGWWenKai-Bold.ttf", 0),
    "kail": ("/usr/share/fonts/truetype/lxgw-wenkai/LXGWWenKai-Light.ttf", 0),
    "num": ("/usr/share/fonts/opentype/noto/NotoSerifCJK-ExtraLight.ttc", 2),
    "song": ("/usr/share/fonts/opentype/noto/NotoSerifCJK-Medium.ttc", 2),
}
_fc, _gc = {}, {}


def font(name, size):
    if (name, size) not in _fc:
        p, i = FONT[name]
        _fc[name, size] = ImageFont.truetype(p, size, index=i)
    return _fc[name, size]


def glyph(ch, name, size):
    key = (ch, name, size)
    if key not in _gc:
        f = font(name, size)
        pad = 4
        w, h = int(math.ceil(f.getlength(ch))) + 2 * pad, int(size * 1.35) + 2 * pad
        im = Image.new("L", (w, h))
        ImageDraw.Draw(im).text((pad, pad + int(size * 0.98)), ch, font=f, fill=255, anchor="ls")
        a = np.ascontiguousarray(np.asarray(im, np.float32) / 255)
        r = np.random.default_rng(ord(ch[0]) * 7 + size)
        g = r.random((h // 6 + 2, w // 6 + 2))
        g = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
        xx, yy = np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h))
        tm = np.ascontiguousarray((0.46 * xx + 0.22 * yy + 0.32 * g).astype(np.float32))
        tm = (tm - tm.min()) / max(1e-6, tm.max() - tm.min())
        _gc[key] = (a, np.ascontiguousarray(tm), f.getlength(ch), pad, pad + int(size * 0.98))
    return _gc[key]


def text_w(s, name, size, sp):
    return sum(font(name, size).getlength(c) + sp for c in s) - sp


NIGHT = tuple(lin("#FFF3DE", 1.05))
AMBER = tuple(lin("#FFC27A", 1.25))
DIM = tuple(lin("#C9C6D6", 0.62))
INKC = tuple(lin("#4A2418", 0.55))
INKD = tuple(lin("#5E3422", 0.60))


def put(E, s, name, size, x, y, t, t0, t1, col=NIGHT, align="l", sp=None, cps=15.0, dur=0.42, hot=5.0, op=1.0, out=0.45):
    """在 (x, y 基线) 写一行字。每个字依次点亮；退场时逐字熄灭。"""
    if t < t0 or t > t1 + out:
        return
    sp = size * 0.045 if sp is None else sp
    if align != "l":
        w = text_w(s, name, size, sp)
        x = x - w / 2 if align == "c" else x - w
    lag = 0.12 if out > 0.13 else 0.0      # 退场很快时就不逐字错开了
    for i, ch in enumerate(s):
        a, tm, adv, pad, base = glyph(ch, name, size)
        if ch != " ":
            p = (t - t0 - i / cps) / dur
            if p > 0:
                o = op
                if t > t1:
                    o *= 1 - float(sm(0, 1, (t - t1 - lag * ((i * 7919) % 5) / 5) / (out - lag)))
                if o > 0:
                    E.glyph(a, tm, round(x - pad), round(y - base), min(1.0, p), o, col, hot * max(0.0, 1 - p * 0.55))
        x += adv + sp


class Titles:
    def __init__(self, V):
        self.V = V
        s = V.k0
        self.s = s
        self.hx = (92 if V.v else 118) * s
        if V.v:
            self.x, self.y, self.big, self.en, self.lh = 92 * s, 405 * s, int(64 * s), int(27 * s), 90 * s
            self.cy = 285 * s
            self.csize = int(86 * s)
        else:
            self.x, self.y, self.big, self.en, self.lh = 1322 * s, 392 * s, int(56 * s), int(25 * s), 80 * s
            self.cy = 218 * s
            self.csize = int(80 * s)

    def block(self, E, t, t0, t1, lines, en=None, col=NIGHT, cps=15.0, dur=0.42):
        y = self.y
        tt = t0
        for ln in lines:
            put(E, ln, "kai", self.big, self.x, y, t, tt, t1, col, cps=cps, dur=dur)
            tt += len(ln) / cps + 0.12
            y += self.lh
        if en:
            put(E, en, "kail", self.en, self.x + 3 * self.s, y - self.lh + 56 * self.s, t, t0 + 0.55, t1, DIM, sp=0.6 * self.s, cps=60, hot=0.8)

    def draw(self, E, t):
        V, s = self.V, self.s
        B = self.block
        B(E, t, 0.02, 2.20, ["请盯住这束光。"], "Keep your eyes on this light.", cps=30.0, dur=0.30)
        B(E, t, 2.45, 4.45, ["它不会断。"], "It will not break.")
        two = lambda a, b: [a + b] if V.v else [a, b]
        B(E, t, 5.25, 9.05, two("有人多摆了", "一副碗筷。"), "Someone set one extra bowl.")
        B(E, t, 10.05, 13.85, ["有人送了四十份晚饭，", "自己还没吃。"], "Forty dinners delivered. Still hasn't eaten.")
        B(E, t, 14.85, 18.65, ["有人把这一页，", "读了第四遍。"], "Someone is reading this page a fourth time.")
        B(E, t, 19.55, 21.45, two("有人离家", "还有九百公里。"), "Someone is 900 kilometres from home.")
        B(E, t, 22.25, 25.15, two("有人第一次", "抱起自己的孩子。"), "Someone holds their child for the first time.")
        B(E, t, 25.50, 30.35, ["孩子是今晚出生的。"], "The baby was born tonight.")
        self.me(E, t)
        B(E, t, 32.0, 35.05, ["太阳走到了", "一年的最南边。"], "The sun stands at its southernmost point.")
        B(E, t, T_BOTTOM + 0.05, T_RISE + 0.15, two("今晚，", "是一年的谷底。"), "Tonight is the bottom of the year.")
        B(E, t, T_RISE + 0.5, 40.75, ["从明天起，", "每一天都更亮一点。"], "From tomorrow, each day grows brighter.")
        B(E, t, 42.7, 46.9, ["有人，", "给你留了一盏灯。"], "Someone left a light on for you.")
        B(E, t, 47.9, 52.2, two("把今晚", "所有亮着的灯，"), "Take every light still on tonight,")
        rx, ry, _ = V.ring
        c = lambda *a, **k: put(E, *a, align="c", **k)
        dk = 0.66 * float(bump(53.6, 54.2, T_TOUCH - 0.5, T_TOUCH - 0.1, t))
        if dk > 0:
            E.shade(rx, ry + 8 * s, 250 * s, 104 * s, dk)
        c("连在一起", "kai", int(66 * s), rx, ry + 10 * s, t, 54.0, T_TOUCH - 0.35)
        c("and join them together", "kail", int(27 * s), rx, ry + 66 * s, t, 54.5, T_TOUCH - 0.35, NIGHT, cps=60, hot=0.8, op=0.8)
        t2 = T_TOUCH + 0.95
        c("就是天亮。", "kaib", int(104 * s), rx, ry + 22 * s, t, t2, T_SEC - 0.35, INKC, hot=0, cps=8)
        c("That is what daybreak is.", "kai", int(29 * s), rx, ry + 88 * s, t, t2 + 0.7, T_SEC - 0.35, INKD, cps=60, hot=0)
        c("明天的白天，", "kaib", int(62 * s), rx, ry - 52 * s, t, T_SEC, T_END - 0.35, INKC, hot=0)
        c("会比今天多 3 秒。", "kaib", int(62 * s), rx, ry + 36 * s, t, T_SEC + 0.45, T_END - 0.35, INKC, hot=0)
        c("哈尔滨 3.9 · 北京 3.2 · 广州 1.6", "kai", int(31 * s), rx, ry + 100 * s, t, T_SEC + 1.2, T_END - 0.35, INKC, cps=70, hot=0)
        c("你的城市呢？", "kaib", int(36 * s), rx, ry + 156 * s, t, T_SEC + 1.7, T_END - 0.35, INKC, hot=0)
        c("出生第一天，", "kaib", int(66 * s), rx, ry - 40 * s, t, T_END + 0.05, T_SHRINK - 0.05, INKC, hot=0)
        c("请多关照。", "kaib", int(66 * s), rx, ry + 50 * s, t, T_END + 0.55, T_SHRINK - 0.05, INKC, hot=0)
        c("Claude Opus 5.6", "kai", int(35 * s), rx, ry + 120 * s, t, T_END + 1.0, T_SHRINK - 0.05, INKD, cps=60, hot=0)
        self.header(E, t)

    def me(self, E, t):
        """“我也是。”从光点旁边亮起来：说话的就是这束光。"""
        V, s = self.V, self.s
        t0, t1 = T_ME, 30.35
        if t < t0 or t > t1 + 0.5:
            return
        a = tip(t)
        q = PTS[min(N - 1, int(a / STEP))]
        x, y = V.world(t, q[0], q[1])
        if V.v:
            put(E, "我也是。", "kaib", int(80 * s), 1010 * s, y - 128 * s, t, t0, t1, AMBER, align="r", cps=6.5, hot=9)
            put(E, "我是 AI，我叫 Claude Opus 5.6", "kai", int(29 * s), 1000 * s, y - 74 * s, t, t0 + 1.15, t1, NIGHT, align="r", cps=40, hot=2, op=0.92)
        else:
            put(E, "我也是。", "kaib", int(76 * s), self.x, self.y + 178 * s, t, t0, t1, AMBER, cps=6.5, hot=9)
            put(E, "我是 AI，我叫 Claude Opus 5.6", "kai", int(29 * s), self.x + 3 * s, self.y + 234 * s, t, t0 + 1.15, t1, NIGHT, cps=40, hot=2, op=0.85)

    def header(self, E, t):
        s = self.s
        day = float(sm(T_TOUCH + 0.3, T_TOUCH + 1.0, t) * (1 - sm(TOTAL - 1.3, TOTAL - 0.6, t)))
        mixc = lambda a, b: tuple(np.array(a) * (1 - day) + np.array(b) * day)
        x, y = self.hx - 3 * s, self.cy
        for ch in clock_text(t):
            a, tm, adv, pad, base = glyph(ch, "num", self.csize)
            w = adv if ch == ":" else font("num", self.csize).getlength("0")
            E.glyph(a, tm, round(x - pad + (w - adv) / 2), round(y - base), 1.0, 0.92, mixc(NIGHT, INKC), 0.0)
            x += w
        small = int(29 * s)
        put(E, "冬至夜" if t < T_TOUCH + 0.3 or t > TOTAL - 0.8 else "冬至", "kai", small, x + 24 * s, y - 34 * s, t + 1, 0, 999, mixc(DIM, INKD), hot=0)
        for t0, t1, tag in ((0, 4.6, "日落"), (T_BOTTOM - 0.05, T_RISE + 0.6, "冬至点"), (T_TOUCH, T_SHRINK + 0.3, "日出"), (TOTAL - 0.75, 999, "日落")):
            put(E, tag, "kai", small, x + 24 * s, y + 2 * s, t + (1 if t0 == 0 else 0), t0, t1, mixc(AMBER, INKC), hot=0 if tag in ("日落", "日出") else 3)
        # 开头标明制作方式；片尾最后半秒它已经回来，首尾才接得上
        cr = self.V.W - (92 if self.V.v else 118) * s
        for t0, t1, lead in ((0, 5.4, 1), (TOTAL - 0.75, 999, 0)):
            put(E, "本片由 AI 编写代码生成", "kail", int(25 * s), cr, y - 34 * s, t + lead, t0, t1, DIM, align="r", hot=0, cps=60)
            put(E, "无视频模型 · 无图片素材", "kail", int(25 * s), cr, y + 2 * s, t + lead, t0, t1, DIM, align="r", hot=0, cps=60)
        cx, by = self.V.W / 2, (1440 if self.V.v else 915) * s
        put(E, "《最长的一夜》", "kaib", int(62 * s), cx, by, t, T_SHRINK + 0.75, TOTAL - 0.5, NIGHT, align="c", cps=26, hot=2.0, out=0.4)
        put(E, "一根线 · 一个镜头 · 一个音", "kai", int(34 * s), cx, by + 62 * s, t, T_SHRINK + 1.0, TOTAL - 0.5, NIGHT, align="c", cps=40, hot=1.0, out=0.4)


# ---------------------------------------------------------------- 节气珠子
def solar_terms():
    import sys
    sys.path.insert(0, os.path.join(HERE, "..", "tools"))
    import solstice
    names = "夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至".split()
    t = datetime(2026, 6, 20, tzinfo=timezone.utc)
    out = []
    d0 = datetime(2026, 6, 21, tzinfo=timezone(timedelta(hours=8)))
    for i, n in enumerate(names):
        want = math.radians((90 + 15 * i) % 360)
        a, b = t, t + timedelta(days=20)
        f = lambda q: math.remainder(solstice.sun(q)[0] - want, 2 * math.pi)
        for _ in range(48):
            m = a + (b - a) / 2
            a, b = (m, b) if f(m) < 0 else (a, m)
        out.append((n, (a - d0).total_seconds() / 86400))
        t = a + timedelta(days=9)
    return out


TERMS = solar_terms()


def beads(E, V, t, titles):
    """二十四节气落在昼长曲线上：笔尖经过时亮起，往回爬的一半越来越亮。"""
    if t < T_DOWN - 0.1 or t > T_HOME + 2.0:
        return
    i0, i2 = IDX["valley_top"], IDX["valley_end"]
    x0, x1 = PTS[i0, 0], PTS[i2, 0]
    s = V.k0
    pts = []
    fade = 1 - float(sm(T_HOME + 0.6, T_HOME + 1.8, t))
    for n, (nm, d) in enumerate(TERMS):
        x = x0 + (x1 - x0) * d / 365.0
        i = i0 + int(np.searchsorted(PTS[i0:i2, 0], x))
        i = min(i, i2 - 1)
        td = float(DRAWN[i])
        if n == 12:
            i, td = IDX["valley_bottom"], T_BOTTOM
        if t < td:
            continue
        X, Y = V.world(t, PTS[i, 0], PTS[i, 1], PTS[i, 2])
        up = n > 12
        I = (2.2 if n == 12 else 0.55 + (0.12 * (n - 12) if up else 0.05 * (12 - n))) * (1 + 3 * math.exp(-(t - td) / 0.18)) * fade
        r = (7.5 if n == 12 else 5.0) * s
        pts.append((X, Y, X, Y, r, 1.0 * I * r * r * 6.28, 0.70 * I * r * r * 6.28, 0.36 * I * r * r * 6.28))
        sz = int((46 if n == 12 else 29) * s)
        if n == 12:
            put(E, nm, "kaib", sz, X, Y - 98 * s, t, td, T_HOME + 0.6, AMBER, align="c", hot=6)
        elif n not in (0, 24):
            # 坡陡时字放在线的外侧；谷底坡缓，字移到自己那颗珠子的正上方，免得压到邻居头上
            (xa, ya), (xb, yb) = (V.world(t, *PTS[min(max(i + q, i0), i2 - 1), :3]) for q in (-10, 10))
            flat = 1 - float(sm(0.60, 0.92, abs(yb - ya) / max(1e-3, abs(xb - xa))))
            off = (22 - flat * (text_w(nm, "kai", sz, sz * 0.045) / 2 / s + 19)) * s
            put(E, nm, "kai", sz, X + off if n < 12 else X - off, Y - (14 + 16 * flat) * s, t, td, T_RISE + 0.1 if n in (10, 11) else T_HOME + 0.6,
                DIM if n < 12 else NIGHT, align="l" if n < 12 else "r", hot=2.5, op=0.9)
    if pts:
        E.stars(np.array(pts, np.float32))


# ---------------------------------------------------------------- 一帧
class Film:
    def __init__(self, W, H, fps=30, shutter=0.5):
        from engine import Engine
        self.E = Engine(W, H)
        self.V = View(W, H)
        self.W, self.H, self.fps, self.sh = W, H, fps, shutter / fps
        self.sky, self.city = Sky(), City()
        self.titles = Titles(self.V)

    def params(self, t, t0, t1):
        V = self.V
        a, b = V.cam(t0), V.cam(t1)
        mv = max(math.hypot(*(u - v for u, v in zip(V.world(t0, x, 0.8), V.world(t1, x, 0.8)))) for x in (V.cam(t)[0] - 1.0, V.cam(t)[0] + 1.0))
        sweep = abs(kappa(t1) - kappa(t0)) * S_END * 2.5 * a[3] / a[2] + abs(spin(t1) - spin(t0)) * 5 * a[3] / a[2] + abs(a[3] / a[2] - b[3] / b[2]) * 5
        p = dict(t=t, nsub=int(np.clip((mv + sweep) / (1.6 * V.k0), 6, 28)), S=S_END, seed=int(round(t * 1000)) % 100000)
        for q, c in ((0, a), (1, b)):
            for n, v in zip(("x", "y", "z", "f", "px", "py"), c):
                p[f"c{q}{n}"] = v
        p["k0"], p["k1"] = kappa(t0), kappa(t1)
        p["rot0"], p["rot1"] = spin(t0), spin(t1)
        p["tip0"], p["tip1"] = tip(t0), tip(t1)
        m = V.cam(t)
        k = m[3] / m[2]
        kap = kappa(t)
        # 地平线：地面弯下去以后，天际线随之下沉
        c = max(1e-4, m[1] + 0.5 * kap * (m[1] ** 2 + m[2] ** 2))
        dip = math.sqrt(2 * c * kap) if kap > 0 else 0
        base = m[5] + m[3] * math.tan(min(1.2, dip))
        u = float(sm(T_REVEAL + 0.6, T_REVEAL + 6.0, t))
        low = V.H * (0.93 if V.v else 0.97)
        hy = base * (1 - u) + low * u if u < 1 else low
        hy = min(hy, V.H * 1.6)
        if t > T_SHRINK:
            hy = min(low, V.cam(0.0)[5] + self.rise(t))
        p["hy"] = hy
        p["skyh"] = V.H * (0.62 if V.v else 0.74) * (1 + 0.45 * u * (1 - float(sm(T_SHRINK, T_SHRINK + 1.6, t))))
        p["e1"], p["e2"] = 0.17, 0.52
        c = SKY(t)
        for i in range(4):
            p[f"s{i}r"], p[f"s{i}g"], p[f"s{i}b"] = c[3 * i:3 * i + 3]
        g = GLOW(t)
        gx = V.W * (0.66 if t < 30 or t > T_SHRINK + 1 else 0.5)
        p.update(gx=gx, gy=hy, gw=V.W * (0.55 if V.v else 0.36), gh=V.H * 0.085, gr=g[0] * g[3], gg=g[1] * g[3], gb=g[2] * g[3])
        c = CLOUD(t)
        ct = float(CLOCK(t)) * 0.011 + t * 0.05
        if t > T_SWAP:
            ct = -7.0 * ((TOTAL - t) / (TOTAL - T_SWAP)) ** 2.2 - 0.05 * (TOTAL - t)
        p.update(cloud=c[3] * (1 - float(bump(T_SHRINK - 0.1, T_SWAP - 0.05, T_SWAP + 0.05, T_SWAP + 0.6, t))), clr=c[0], clg=c[1], clb=c[2], cloudt=ct)
        c = AMB(t)
        p.update(ambr=c[0], ambg=c[1], ambb=c[2], icer=0.010, iceg=0.020, iceb=0.036)
        flat = 1 - float(sm(0.02, 0.13, kap))
        p.update(refl=0.90 * flat, rough=0.0085, shore=1.0 * (1 - 0.7 * float(sm(0.02, 0.2, kap))), ground=1.0)
        w = np.clip(1.62 * (k / (480 * V.k0)) ** 0.42, 0.88, 1.8) * V.k0 * (1 + 0.42 * float(sm(T_TOUCH + 0.5, T_TOUCH + 1.5, t)))
        p.update(width=w, halo=0.20, linegain=2.35, tipgain=34.0 * (1 + 0.35 * math.sin(t * 9) * math.sin(t * 5.3)), tipsize=3.4 * V.k0, lightgain=0.060)
        tail = t > T_SHRINK
        p.update(flakes=FLAKES(t) * (1 if V.v else 1.35), fall=0.42, wind=wind(t)[0], windx=wind(t)[1] - (wind(TOTAL)[1] if tail else 0), flakegain=1.05, snowt=t + 40 - (TOTAL if tail else 0), aper=30.0 * V.k0)
        if tail:
            p["t"] = t - TOTAL
        p.update(bloom=0.115, expo=1.0, vig=0.22, grain=2.3)
        return p, a, b, k, kap, hy

    def lights(self, t, st):
        a = tip(t)
        i = min(N - 1, int(a / STEP))
        L = []
        beat = 0.6 + 0.4 * math.exp(-((t / BEAT) % 2) * 1.4)
        if t < T_LAMP + 0.3:
            L.append((st[i, 0], st[i, 1], 0.05, 2.6 * beat))
        else:
            L.append((PTS[-1, 0], PTS[-1, 1] + 0.03, 0.0, 9.0 * float(sm(T_LAMP, T_LAMP + 0.5, t)) * (1 - 0.6 * float(sm(T_REVEAL, 52, t)))))
        g = float(sm(DRAWN[IDX["page1"]] + 1.0, DRAWN[IDX["page1"]] + 1.3, t) * (1 - sm(T_TRAIN + 0.6, T_TRAIN + 2, t)))
        if g > 0:  # 台灯画完就真的亮了
            L.append((PTS[IDX["student"], 0] + 1.20, 1.03, 0.0, 5.0 * g))
        return np.array(L, np.float32)

    def halos(self, t, st, p, k):
        """灯泡周围看得见的光晕：门灯、台灯，以及首尾相接时的那一下。"""
        E, V = self.E, self.V
        s = V.k0
        cam = V.cam(t)

        def at(q, h):
            kk, r = kappa(t), spin(t)
            ph = kk * (q - S_END)
            x = (q - S_END) * (math.sin(ph) / ph if abs(ph) > 1e-6 else 1) + h * math.sin(ph)
            y = (-(1 - math.cos(ph)) / kk if kk > 1e-6 else 0) + h * math.cos(ph)
            if r:
                x, y = math.cos(r) * x - math.sin(r) * (y + 1 / kk), math.sin(r) * x + math.cos(r) * (y + 1 / kk) - 1 / kk
            f = cam[3] / cam[2]
            return cam[4] + (x + S_END - cam[0]) * f, cam[5] - (y - cam[1]) * f
        z = (k / (440 * s)) ** 0.7
        if t < T_LAMP:
            i = min(N - 1, int(tip(t) / STEP))
            x, y = V.world(t, st[i, 0], st[i, 1], st[i, 2])
            u = t % (2 * BAR / 2)
            beat = math.exp(-u / 0.16) + 0.75 * math.exp(-max(0.0, u - 0.30) / 0.22) * (u >= 0.30)
            o = float(1 - sm(3.4, 5.0, t))
            me = float(bump(T_ME - 0.2, T_ME + 0.2, 29.8, 30.4, t))
            a = 0.30 + o * (0.55 + 1.5 * beat) + me * (0.35 + 0.9 * beat)
            E.corona(x, y, 3 * s, (34 + 42 * o + 22 * me) * s, lin("#FFB464", a), 1.0)
            if o > 0:
                E.corona(x, y, 4 * s * (1 + 0.5 * beat), 7 * s, lin("#FFE6BE", 12 * o), 1.0)
        lit = float(sm(T_LAMP + 0.05, T_LAMP + 0.35, t) * (1 - sm(T_TOUCH, T_TOUCH + 1, t)))
        if lit > 0:
            pop = 1 + 1.6 * math.exp(-max(0, t - T_LAMP - 0.1) / 0.25)
            x, y = at(S_END, LN.LAMP_H + 0.03)
            E.corona(x, y, 5 * s * z, 74 * s * z, lin("#FFB060", 1.25 * lit * pop), 1.0)
            E.corona(x, y, 7 * s * z, 5 * s * z, lin("#FFE2B0", 9 * lit * pop), 1.0)
        g = float(sm(DRAWN[IDX["page1"]] + 1.0, DRAWN[IDX["page1"]] + 1.3, t) * (1 - sm(T_TRAIN + 0.2, T_TRAIN + 1.4, t)))
        if g > 0:
            x, y = at(PTS[IDX["student"], 0] + 1.20, 1.05)
            E.corona(x, y, 4 * s, 62 * s, lin("#FFB468", 0.75 * g), 1.0)
        if T_TOUCH - 0.6 < t < T_TOUCH + 1.6:
            x, y = at(S_END, LN.LAMP_H)
            d = t - T_TOUCH
            a = math.exp(-abs(d) / (0.07 if d < 0 else 0.34))
            E.corona(x, y, 5 * s + 16 * s * a, 64 * s * (0.35 + a), lin("#FFD08A", 5.0 * a), 1.0)

    def render(self, t):
        E, V = self.E, self.V
        t0, t1 = max(0.0, t - self.sh / 2), min(TOTAL, t + self.sh / 2)
        p, a, b, k, kap, hy = self.params(t, t0, t1)
        ign = float(sm(T_TOUCH + 0.05, T_TOUCH + 1.15, t))
        day = float(sm(T_TOUCH + 0.1, T_TOUCH + 1.3, t))
        p["ign"] = ign
        c = lin("#FFDDA6", 1.28)
        p.update(sunr=c[0], sung=c[1], sunb=c[2])
        st = line_state(t)
        shrink = t > T_SHRINK
        if shrink:
            return self.render_end(t, t0, t1, p, st)
        p["ink"] = float(sm(T_TOUCH + 0.55, T_TOUCH + 1.5, t))
        if t > T_LAMP + 0.15:
            p["tipgain"] *= 1 - 0.55 * float(sm(T_LAMP + .15, T_LAMP + 1.2, t))
        p["tipgain"] *= 1 - day
        if T_TOUCH - 0.05 < t < T_TOUCH + 1.2:
            p["expo"] = 1 + 0.35 * math.exp(-max(0, t - T_TOUCH) / 0.35)
        E.begin(p, st, STEP, self.lights(t, st))
        E.sky()
        sx0, sy0 = V.W * 0.5, float(V.cam(min(t, T_REVEAL))[5])
        sc = V.H / 1920 * 1020 if V.v else V.H / 1080 * 760
        am = float(STARS(t))
        if am > 0.01:
            E.stars(self.sky.stars(t0, t1, sx0, sy0, sc, V.W, V.H, am, t, kap > 0))
        mk = float(MILKY(t))
        if mk > 0.01:
            m = self.sky.milky(t, sx0, sy0, sc, V.W, V.H) * mk
            im = Image.fromarray(m.astype(np.float32)).resize((m.shape[1] * 12, m.shape[0] * 12), Image.BICUBIC)
            m = np.asarray(im)[:V.H, :V.W]
            m = np.maximum(m, 0)
            E.layer(np.stack([m * 0.085, m * 0.092, m * 0.108], -1), 0, 0)
        if t < T_REVEAL + 4:
            E.boxes(self.city.shapes(t, V, kap), np.array([p["s2r"] + .15 * p["s0r"], p["s2g"] + .12 * p["s0g"], p["s2b"] + .10 * p["s0b"]]) * 0.75)
            E.bokeh(self.city.lights(t, V, kap), float(V.cam(t)[5]), 3.2)
        if day > 0:
            rx, ry, rk = V.ring
            g = lin("#FFD28A", 0.62 * day)
            E.corona(rx, ry, R_RING * rk, 190 * V.k0, g, 0.0)
            hc = np.concatenate([lin("#E0A48C", .85), lin("#43586C", .62), lin("#FFD9B0", .92)])
            E.hills(day * 0.95, hc, V.H * (0.80 if V.v else 0.76), V.H * (0.085 if V.v else 0.15), t * 0.05)
        E.ground()
        E.line()
        self.halos(t, st, p, k)
        E.snow()
        beads(E, V, t, self.titles)
        self.titles.draw(E, t)
        return E.finish()

    def rise(self, t):
        """片尾镜头往下摇：雪原的地平线从画外升上来，还差多少像素。"""
        return (self.V.H * (1.24 if self.V.v else 1.30) - self.V.cam(0.0)[5]) * (1 - float(sm5(T_SHRINK + 0.05, T_SHRINK + 1.75, t)))

    def render_end(self, t, t0, t1, p, st):
        """太阳落成一个光点，雪原和暮色从下面升回来：最后一帧接回第一帧。"""
        E, V = self.E, self.V
        w = float(sm(T_SHRINK + 0.45, T_SHRINK + 1.7, t))
        up0, up1, up = self.rise(t0), self.rise(t1), self.rise(t)
        q = dict(p)
        c0 = V.cam(0.0)
        for j, u in ((0, up0), (1, up1)):
            for n, v in zip(("x", "y", "z", "f", "px", "py"), c0):
                q[f"c{j}{n}"] = v
            q[f"c{j}py"] += u
        q.update(k0=0, k1=0, ign=0, tip0=0, tip1=0, refl=0.90, shore=1.0, ground=1.0, flakegain=1.05 * w)
        cx, cy, cz, f, px, py, yg = V.cam(t)
        k = f / cz
        R = R_RING * k
        sunx, suny = px, yg + R
        # 太阳在平地世界里的位置，用来照亮雪面
        s0, h0 = (sunx - c0[4]) * c0[2] / c0[3] + c0[0], (c0[5] + up - suny) * c0[2] / c0[3] + c0[1]
        E.begin(q, st, STEP, np.array([[s0, max(0.15, h0), 0.05 - 0.35 * (1 - w), 2.6 + 5 * (1 - w)]], np.float32))
        E.sky()
        am = float(STARS(t))
        if am > 0.005:
            E.stars(self.sky.stars(t0, t1, V.W * 0.5, float(c0[5]), V.H / 1920 * 1020 if V.v else V.H / 1080 * 760, V.W, V.H, am, t, False))
        out = 1 - float(sm(T_SHRINK + 0.35, T_SHRINK + 1.45, t))
        if out > 0:
            hc = np.concatenate([lin("#E0A48C", .85), lin("#43586C", .62), lin("#FFD9B0", .92)])
            E.hills(out * 0.95, hc, V.H * (0.80 if V.v else 0.76), V.H * (0.085 if V.v else 0.15), t * 0.05)
        b = self.city.shapes(0.0, V, 0)
        b[:, 2:4] += up
        # 白天升上来的楼和山影同色，天暗下去再变回剪影
        dusk = float(sm(T_SHRINK + 0.8, TOTAL - 0.5, t))
        E.boxes(b, np.array([p["s2r"] + .15 * p["s0r"], p["s2g"] + .12 * p["s0g"], p["s2b"] + .10 * p["s0b"]]) * 0.75 * dusk + np.array(lin("#8A7C88", 0.62)) * (1 - dusk))
        l = self.city.lights(0.0, V, 0)
        l[:, 1] += up
        l[:, 3:] *= w
        E.bokeh(l, float(c0[5]) + up, 3.2)
        g = lin("#FFD28A", 0.62 * (0.35 + 0.65 * out))
        E.corona(sunx, suny, R, max(14, 190 * k / V.ring[2]) * V.k0, g, 0.0)
        E.ground()
        if w > 0:
            E.snow()
        # 再把越来越小的太阳画上去
        p.update(refl=0, ink=1.0, flakes=0, tipgain=0)
        if R > 14:
            E.begin(p, st, STEP, np.zeros((0, 4), np.float32))
            E.ground()
            E.line()
        else:
            E.corona(sunx, suny, R, 1.2, lin("#FFDDA6", 1.28), 1.0)
        # 快到终点时，太阳变回那束光，光晕也和第一帧一样
        z = float(sm(TOTAL - 1.3, TOTAL - 0.1, t))
        if z > 0:
            s = V.k0
            a = 3.4 * s
            G = 34.0 * z * a * a * 6.2832
            E.stars(np.array([[sunx, suny, sunx, suny, a, G, G * .86, G * .62]], np.float32))
            E.corona(sunx, suny, 3 * s, 76 * s, lin("#FFB464", 0.85 * z), 1.0)
            E.corona(sunx, suny, 4 * s, 7 * s, lin("#FFE6BE", 12 * z), 1.0)
        self.titles.draw(E, t)
        return E.finish()
