"""《六句话，一句是假的》配乐：乐器借自第一支片子，音符来自画面。

全片只有一个动机：D E F# G A B 六个音。
  1.2 秒   “下面六句话，有一句是假的。”六个音响一遍，第六个低了半个音（B 成了降 B）。
  每句开头 敲它自己的那个音。第六句敲的还是降 B，答案其实已经说了。
  48.3 秒  揭晓，音乐全停，只剩这个走调的音；49.8 秒它被放进 G 小调和弦，忽然就对了。
  52.8 秒  六个人一人一个音，56.65 秒六个号码再响一遍，这回第六个是准的 B，G 小调也成了 G 大调。

其余的音都是画面算出来的：
  抽线     每一格的音高是抽线点上那段轮廓的高度，整部片子的线在四秒里弹完
  骑手     笔尖多高，音就多高（apart.NOTES），和声只是顺着它配
  落星     每个光点落到星位时，再响一次它自己的音
  昼长     持续音的音高就是白天的长度，十二个月的刻度各响一声
  拆画面   一层画面对应一层声音：雪是沙锤，地面是低音，城市是拨弦，星空是钟，天空是弦乐，光是混响，线是那个一直没断的音
"""
import math
import sys

import numba
import numpy as np
from scipy.io import wavfile

import apart as A
import music as M
import show as SH
from music import SR, bell, env_pts, filt, hz, knock, noise, piano, reverb, strings, thump

B = A.BEAT
N = int(round(A.TOTAL * SR))
TT = np.arange(N) / SR
STOP = A.T7                       # 揭晓：前面所有的声音到这里一刀切断
NAMES = ("voice", "dry", "wet", "wet2", "fx", "low")
BUS = {k: M.Bus(N) for k in NAMES}
CUT = [A.T_STRIP + B * i for i in range(7)]      # 雪、地面、城市、星空、天空、光、线各自消失的时刻
SCALE = (74, 76, 78, 79, 81, 83)                 # D E F# G A B
FLAT = 82                                        # 第六个音低了半个音


# ---------------------------------------------------------------- 往哪儿放、放到什么时候为止
def gate(x, t, cut, fade=0.05):
    i = int((cut - t) * SR)
    if i >= len(x):
        return x
    if i <= 0:
        return x[:0]
    y = x[:i + int(fade * SR)].copy()
    r = np.linspace(1, 0, len(y) - i)
    y[i:] *= r[:, None] if y.ndim == 2 else r
    return y


def put(x, t, g=1.0, w=0.35, pan=0.0, cut=1e9, bus="dry"):
    first = t < STOP - 0.01
    x = gate(x, t, min(cut, STOP if first else 1e9))
    if len(x):
        BUS[bus].add(x, t, g, pan)
        if w:
            BUS["wet" if first else "wet2"].add(x, t, g * w, pan)


def low(x, t, g=1.0, cut=1e9):
    put(x, t, g, 0, 0, cut, "low")


def cut_at(t):
    """第五句里，一个声音该在哪一刻随画面一起消失：不在那段时间就不切。"""
    return (lambda i: CUT[i]) if A.T5 - 0.01 < t < A.T6 - 0.01 else (lambda i: 1e9)


# ---------------------------------------------------------------- 乐器
@numba.njit(cache=True)
def _ks(x, n, P, fr, g, s):
    y = np.zeros(n)
    for i in range(n):
        v = x[i] if i < len(x) else 0.0
        if i > P + 1:
            a, b, c = y[i - P], y[i - P - 1], y[i - P - 2]
            z0, z1 = a + (b - a) * fr, b + (c - b) * fr
            v += g * (z0 * (1 - s) + z1 * s)
        y[i] = v
    return y


_pk = {}


def pluck(m, vel, dur=2.5, bright=0.5, T60=2.2):
    """拨弦：一小段噪声在弦长那么长的延迟线里来回跑（Karplus-Strong）。"""
    key = (m, dur, bright, T60)
    if key not in _pk:
        out = []
        r = np.random.default_rng(int(m) * 7 + 1)
        for d in (-0.0009, 0.0011):                     # 两根弦略微错开
            f = float(hz(m)) * (1 + d)
            s = 0.5 - 0.42 * bright
            D = SR / f - s
            P = int(D)
            x = r.uniform(-1, 1, P + 2)
            k = max(1, int((P + 2) * 0.21))             # 拨在弦长五分之一处
            x = x - np.concatenate([np.zeros(k), x[:-k]])
            x = filt(np.concatenate([x, np.zeros(200)]), None, min(15000, 1400 + 9000 * bright), 1)
            out.append(_ks(x, int(dur * SR), P, D - P, 10 ** (-3 * D / (SR * T60)), s))
        y = np.stack([out[0] + .4 * out[1], out[1] + .4 * out[0]], 1)
        t = np.arange(len(y)) / SR
        y *= np.minimum(1, (dur - t) / 0.15)[:, None] / np.sqrt((y[:int(.12 * SR)] ** 2).mean()) * 0.12
        _pk[key] = y
    return _pk[key] * vel


def box(m, vel, dur=1.4):
    """八音盒：短小的钟声外加一点拨片声。"""
    return bell(m, vel, dur, 1.5) + pluck(m, vel * 0.55, dur, 0.8, 0.9)


def tock(f, g=1.0):
    """拉下一个闸：干脆的一声“嗒”。"""
    t = np.arange(int(.16 * SR)) / SR
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / .020) + .6 * np.sin(2 * np.pi * 2.42 * f * t) * np.exp(-t / .009)
    x += .5 * np.sin(2 * np.pi * f * .31 * t) * np.exp(-t / .035)
    x[:int(.03 * SR)] += filt(np.random.default_rng(int(f)).standard_normal(int(.03 * SR)), 1200, 7000) * np.exp(-t[:int(.03 * SR)] / .0024) * .9
    return x * g * np.minimum(1, t / .0006)


def key(seed, g=1.0):
    """敲一下键盘。"""
    r = np.random.default_rng(seed)
    n = int(.045 * SR)
    t = np.arange(n) / SR
    c = r.uniform(1700, 4200)
    return (filt(r.standard_normal(n), c * .7, c * 1.9) * np.exp(-t / .0035) + .30 * np.sin(2 * np.pi * r.uniform(210, 330) * t) * np.exp(-t / .010)) * g


def ping(m, vel, dur=0.09):
    t = np.arange(int(dur * SR)) / SR
    f = float(hz(m))
    return (np.sin(2 * np.pi * f * t) + .25 * np.sin(2 * np.pi * 2.76 * f * t)) * np.exp(-t / (dur * .22)) * np.minimum(1, t / .001) * vel


def sweep(dur, bands, env, seed):
    """噪声从一个频段滑到另一个频段。bands 是依次经过的 (低, 高)。"""
    n = int(dur * SR)
    u = np.linspace(0, len(bands) - 1, n)
    x = np.random.default_rng(seed).standard_normal((n, 2))
    y = sum(filt(x, *b) * np.clip(1 - np.abs(u - i), 0, 1)[:, None] for i, b in enumerate(bands))
    return y * np.interp(np.linspace(0, 1, n), *zip(*env))[:, None]


def chime(k, t, g=1.0, true=False, dur=3.2, w=0.8, pan=0.0):
    """六个音里的第 k 个。第六个默认是低了半音的那个。"""
    m = SCALE[k] if k < 5 or true else FLAT
    put(bell(m, .62 * g, dur, .8), t, .95, w, pan)
    put(piano(m - 12, min(.9, .46 * g), 3.5), t, .85, .4, pan)
    put(bell(m + 12, .17 * g, dur * .45, 1.2), t, .9, w, pan)


# ---------------------------------------------------------------- 和声：时间, 低音, 和弦内音
D, E, Fs, G, A_, B_, Cs, Bb, C, F = 2, 4, 6, 7, 9, 11, 1, 10, 0, 5
CH = [
    (0.0, 38, [D, A_, E]), (3.6, 38, [D, A_]), (6.0, 35, [B_, D, Fs]), (7.2, 45, [A_, D, E]), (8.4, 38, [D, A_]),
    (11.4, 38, [D, Fs, A_]), (12.6, 42, [Fs, A_, D]), (13.8, 45, [A_, Cs, E]), (15.0, 47, [B_, D, Fs, A_]), (16.2, 43, [G, B_, D, Fs]), (17.4, 38, [D, Fs, A_]), (18.6, 45, [A_, D, E]),
    (19.2, 43, [G, B_, D, Fs]), (21.6, 42, [Fs, A_, D, E]), (24.0, 43, [G, B_, D, A_]), (25.2, 45, [A_, D, E]), (26.4, 45, [A_, Cs, E]),
    (27.6, 43, [G, B_, D]), (29.4, 34, [Bb, D, F, A_]), (30.6, 36, [C, E, G, D]), (31.8, 38, [D, A_]), (32.4, 42, [Fs, A_, D]), (33.6, 43, [G, B_, D, A_]),
    (34.8, 45, [A_, Cs, E]), (36.0, 45, [A_, Cs, E, G]), (36.6, 38, [D, Fs, A_, E]), (40.8, 38, [D, A_]),
    (43.2, 38, [D, A_]), (44.4, 43, [G, B_, D, A_]), (45.6, 42, [Fs, A_, D]), (46.2, 40, [E, G, B_, D]), (46.8, 45, [A_, D, E]), (47.4, 49, [A_, Cs, E, G]), (48.0, 38, []),
    (49.8, 43, [G, Bb, D]), (51.6, 42, [Fs, A_, D, E]),
    (52.8, 38, [D, Fs, A_]), (53.4, 37, [Cs, E, A_]), (54.0, 35, [B_, D, Fs]), (54.6, 40, [E, G, B_, D]), (55.2, 42, [Fs, A_, D]), (55.8, 43, [G, B_, D]),
    (56.4, 45, [A_, D, E]), (60.0, 38, [])]
_LV = list(zip(*[(0, .95), (1.2, .50), (3.6, .30), (4.2, .26), (8.05, .95), (8.10, .10), (8.4, .70), (9.6, .36), (10.8, .24), (14.4, .34), (15.0, .55), (16.2, .72), (17.4, .60), (19.2, .46), (20.4, .72), (22.2, .80),
                 (24.0, .98), (26.4, .72), (27.5, .42), (29.4, .56), (31.6, .30), (31.8, .10), (32.4, .22), (34.5, .84), (34.8, .62), (36.5, 1.10), (36.6, 1.25), (39.6, 1.10), (43.2, 1.10), (44.4, .95), (47.9, 1.60),
                 (49.8, .34), (51.6, .46), (52.7, .74), (52.8, .92), (55.8, 1.40), (56.4, 1.25), (57.6, .74), (59.2, .55), (60, .80)]))
LV = lambda t: float(np.interp(t, *_LV))


def chord(t):
    return [c for c in CH if c[0] <= t + 1e-6][-1]


def swell(x, t, lv):
    return x * (np.interp(t + np.arange(len(x)) / SR, *_LV) / lv)[:, None]


def harmony():
    for (t, b, pcs), (t1, *_) in zip(CH, CH[1:]):
        if not pcs or t == 40.8:
            continue
        cut = cut_at(t)
        # 弦乐：天空那一层
        lv = max(LV(t), LV(t1 - .05))
        base = [q for q in range(50, 75) if q % 12 in pcs]
        ch = sorted({base[0], base[len(base) // 3], base[2 * len(base) // 3], base[-1]})
        if t in (24.0, 36.6) or t >= 44.4:
            ch += [q for q in range(74, 83) if q % 12 in pcs][:2]
        att = .03 if t in (0.0, 43.2) else .10 if t1 - t < .7 or t in (36.6, 44.4) else .60
        for q in ch:
            x = strings(q, t, t1, lv * (1 if q < 66 else .78), att=att, rel=.5 if t1 - t < .7 else 1.2, bright=.55 + .5 * lv)
            put(swell(x, t, lv), t, .66, .55, cut=cut(4))
        if lv > .5 and t > 14:
            put(swell(strings(b + 12, t, t1, lv, att=min(att, .3), rel=.6, bright=.6), t, lv), t, .60, .3, cut=cut(1))
        # 低音钢琴
        v = {0.0: .62, 8.4: .66, 31.8: .52, 36.6: .72, 43.2: .80, 49.8: .34, 51.6: .40, 56.4: .62}.get(t, .30 if t < 34 else .44 if t < 48 else .54)
        put(piano(b, v, 6.0), t, 1.0, .25, cut=cut(1))
        put(piano(b + 12, v * .7, 5.0), t, .85, .25, cut=cut(1))
    put(swell(strings(86, 24.0, 27.4, .7, att=1.2, rel=1.2, bright=1.6, seed=3), 24.0, 1.0), 24.0, .5, .9)


# ---------------------------------------------------------------- 六个音
def motif():
    for i, t in enumerate((1.2, 1.35, 1.5, 1.65, 1.8)):
        chime(i, t, .74, dur=1.8, pan=-.3 + .12 * i)
    chime(5, 2.1, 1.0, dur=3.0, pan=.35)
    for i, t in enumerate((A.T1, A.T2, A.T3, A.T4, A.T5, A.T6)):
        chime(i, t, 1.0 if i < 5 else 1.9)
    chime(5, 48.3, .95, dur=5.0, w=1.2)                      # 全停之后，只剩它
    put(piano(FLAT - 24, .42, 5), 48.3, .8, .8)
    # 放进和弦里就对了
    for t, m, v in ((49.8, 74, .34), (50.4, 82, .50), (51.0, 81, .42), (51.6, 78, .44), (52.2, 81, .40)):
        put(piano(m, v, 4.5), t, 1.0, .6)
    put(bell(82, .24, 3.0, .5), 50.4, .8, 1.2)
    # 六个人，一人一个音，第六个准了
    for i in range(6):
        t = A.T_WHO + B * i
        v = .62 + .06 * i
        put(piano(SCALE[i], v, 4.0), t, 1.0, .5)
        put(piano(SCALE[i] + 12, v * .55, 3.0), t, .9, .6)
        put(piano(SCALE[i] - 12, v * .70, 4.0), t, .8, .3)
        put(bell(SCALE[i] + 12, .26 + .05 * i, 3.4, .8), t, 1.0, 1.0, pan=(-.3, .3, -.2, .2, -.1, 0)[i])
        inner = [q for q in range(62, 74) if q % 12 in chord(t)[2]]
        for j, q in enumerate(inner):
            put(piano(q, v * .55, 3.0), t + .012 * j, .8, .4)
            put(piano(q + 12, v * .30, 2.0), t + .30 + .012 * j, .7, .5)
    for i in range(6):                                        # 六个号码依次亮起
        chime(i, A.T_ASK + .25 + .09 * i, .80, true=True, dur=2.6 if i == 5 else 1.4, w=1.0, pan=-.35 + .14 * i)
    for t, m, v in ((57.9, 81, .34), (58.5, 76, .30), (59.1, 74, .24)):
        put(piano(m, v, 4.0), t, .9, .8)


# ---------------------------------------------------------------- 画面算出来的音
def height(a):
    return float(A.PTS[min(A.N - 1, int(a / A.STEP)), 1])


def line_plays():
    # 抽线：越来越快的八音盒
    t = A.T_PULL0
    while t < A.T_PULL1 - 1e-6:
        u = (t - A.T_PULL0) / (A.T_PULL1 - A.T_PULL0)
        i = round((t - A.T_PULL0) / .075)
        m = A.pitch(height(A.pulled(t)))[1]
        v = (.34 + .34 * u) * (1.0 if i % 4 == 0 else .72)
        put(box(m + 12, v, 1.3), t, .85, .45, pan=-.55 + .3 * math.sin(i))
        put(pluck(m, v * .9, 1.6, .5), t, .8, .3, pan=-.3)
        t += .15 if t < 6.0 - 1e-6 else .075
    # 骑手：钢琴独奏
    for t, m, j, v in A.NOTES:
        put(piano(m, .62 * v, 4.2), t, 1.18, .42, pan=.1)
        put(piano(m + 12, .16 * v, 2.5), t, .8, .6, pan=.3)
    for i, (t, m, j, v) in enumerate(A.REPLAY):
        put(box(m + 12, .34, 1.6), t, .9, .8, pan=-.5 + i / 15)
        put(piano(m, .34, 2.5), t, .9, .5)
    # 房子一笔画完
    for i in range(12):
        t = A.T5 + .15 * i
        a = A.pen_arc(t + .02)
        m = M.snap(62 + 27 * min(1.05, height(a) / 1.42), chord(t)[2])
        v = .36 + .32 * i / 11
        put(piano(m, v, 3.0), t, 1.0, .45, cut=CUT[5])
        put(pluck(m + 12, v * .6, 1.6, .7), t, .8, .5, pan=.3, cut=CUT[5])


def sky():
    """第三、四句：光点升起、落位、连线，再落成一年。"""
    F_ = A.Film(270, 480)                                     # 只借它的时间表
    put(sweep(1.5, [(300, 900), (900, 2600), (2600, 7000)], [(0, 0), (.75, 1), (1, 0)], 3) * .040, A.T3 + .05, 1, .8)
    for k in range(29):                                       # 起飞：三十来个往上滑的小点
        n = int(.5 * SR)
        t = np.arange(n) / SR
        f = hz(A.NOTES[k][1] + 12 * t / .5)
        put(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .5) ** 2 * .018, float(F_.lift[k]), 1, 1.0, pan=-.4 + .8 * (k * 7 % 29) / 29)
    big = set(np.argsort(F_.sky.mag[F_.star])[:9].tolist())
    for k, (_, m, *_) in enumerate(A.NOTES):
        v = .44 if k in big else .26
        put(bell(m + 12, v, 3.0, .7), float(F_.land[k]), .9, .9, pan=-.6 + 1.2 * (k * 11 % 29) / 29)
    for i, m in enumerate((66, 69, 74, 76, 78, 81, 86, 88, 90)):
        put(pluck(m, .50, 2.6, .7), A.T_NAMES + .1 * i, .85, .7, pan=.35)
        put(bell(m + 12, .10, 1.6, .8), A.T_NAMES + .1 * i, .8, 1, pan=.35)
    for i, m in enumerate((79, 83, 86)):
        put(pluck(m, .55, 2.6, .7), 24.0 + .16 * i, .9, .7, pan=-.35)
    put(bell(91, .50, 4.0, .9), 24.32, .9, 1.0, pan=-.2)      # 天狼星
    for t, m, v in ((22.2, 74, .40), (22.8, 78, .46), (24.0, 83, .52), (25.2, 81, .44), (26.4, 76, .36)):
        put(piano(m, v, 5.0), t, .95, .6)
    # 366 颗星落成 366 天：每颗落地时响它那天的白天长度
    raw = np.array(SH._raw)
    lo, hi = raw.min(), raw.max()
    for d, t in enumerate(F_.fall1):
        put(ping(74 + 24 * (raw[d] - lo) / (hi - lo), .075, .12), float(t), 1, 1.0, pan=-.7 + 1.4 * d / 365)
    put(sweep(1.6, [(5000, 11000), (2200, 6000), (700, 2000)], [(0, 0), (.25, 1), (.8, .7), (1, 0)], 4) * .060, A.T4, 1, .7)
    # 一个月一声，音高就是那天的白天
    from datetime import date
    b = int(np.argmin(raw))
    for q in range(12):
        m = (6 + q) % 12 + 1
        i = (date(2026 + (m < 7), m, 1) - date(2026, 6, 21)).days
        t = float(np.interp(i, [0, b, b + 1, len(raw) - 1], [A.T_DN0, A.T_DN1, A.T_UP0, A.T_UP1]))
        u = (raw[i] - lo) / (hi - lo)
        k = M.snap(62 + 15.5 * u, [D, E, F, G, A_, Bb, C] if q < 6 else [D, E, Fs, G, A_, B_, Cs])
        v = .52 - .03 * q if q < 6 else .34 + .055 * (q - 6)
        put(piano(k, v, 3.5), t, 1.0, .6, pan=-.4 + q * .07)
        put(bell(k + 12, v * .45, 2.4, .7), t, .85, .9, pan=-.4 + q * .07)
    put(piano(62, .34, 6.0), A.T_DN1, .9, .9)
    put(bell(74, .24, 4.0, .4), A.T_DN1 + .02, .8, 1.2)


# ---------------------------------------------------------------- 不断的那个音
def line_voice():
    ctl = 500
    t = np.arange(int(A.TOTAL * ctl) + 1) / ctl
    steps = [(0, 69), (8.4, 69), (10.8, 62), (13.8, 61), (15.0, 62), (16.2, 59), (17.4, 62), (20.4, 78), (22.2, 81), (24.0, 83), (25.2, 81), (26.4, 76), (27.6, 79), (29.2, 77),
             (34.5, 78), (34.8, 81), (36.0, 79), (36.6, 78), (37.8, 81), (39.0, 78), (39.6, 76), (40.2, 74), (43.2, 69), (44.4, 83), (45.0, 81), (45.6, 78), (46.2, 79), (46.8, 81), (47.4, 85),
             (49.8, 70), (51.0, 69), (52.8, 74), (53.4, 76), (54.0, 78), (54.6, 79), (55.2, 81), (55.8, 83), (56.4, 81), (57.6, 76), (58.8, 69)]
    m = np.zeros_like(t)
    for a, p in steps:
        m[t >= a - 1e-9] = p
    k = (t >= A.T_PULL0) & (t < A.T_TAUT)                     # 抽线时越绷越高
    m[k] = 69 + 12 * np.clip((t[k] - A.T_PULL0) / (A.T_PULL1 - A.T_PULL0), 0, 1) ** 2.2
    k = (t >= A.T3 + .1) & (t < 20.4)                         # 光点升空
    m[k] = 62 + 16 * ((t[k] - A.T3 - .1) / (20.4 - A.T3 - .1)) ** 1.5
    raw = np.array(SH._raw)
    k = (t >= A.T_DN0) & (t < A.T_UP1)                        # 音高 = 白天有多长
    d = np.interp([A.day_len(q) for q in t[k]], np.arange(len(raw)), raw)
    m[k] = 62 + np.where(t[k] < A.T_UP0, 15, 16) * (d - raw.min()) / (raw.max() - raw.min())
    w = np.hanning(int(.16 * ctl))
    m = np.convolve(np.pad(m, 100, "edge"), w / w.sum(), "same")[100:-100]
    marks = np.array([q[0] for q in steps])
    since = t - marks[np.clip(np.searchsorted(marks, t, "right") - 1, 0, None)]
    vd = .17 * np.clip((since - .35) / .9, 0, 1)
    vd[(t > A.T_PULL0) & (t < A.T_TAUT) | (t > A.T_DN0) & (t < A.T_UP1)] = .05
    vd[(t < A.T_PULL0) | (t > 59.0)] = .045
    ex = env_pts([(0, .58), (.5, .70), (1.2, .40), (2.1, .32), (3.6, .38), (4.2, .46), (6.0, .62), (8.0, 1.0), (8.1, .85), (8.3, .20), (8.6, .22), (9.2, .46), (10.2, .54), (10.9, .30), (11.4, .22), (14.4, .24), (16.2, .34), (17.4, .30),
                  (19.2, .30), (20.4, .52), (22.2, .70), (24.0, .92), (25.2, .82), (26.4, .60), (27.4, .32), (27.8, .26), (29.2, .34), (29.5, .62), (31.0, .74), (31.8, .46), (32.4, .48), (34.2, .88), (34.8, .74), (36.4, .90),
                  (36.7, 1.10), (39.0, .92), (40.2, .74), (40.8, .62), (43.2, .36), (44.0, .50), (44.4, 1.05), (47.9, 1.40), (49.7, .30), (50.2, .40), (51.0, .44), (51.6, .46), (52.7, .74), (52.9, .98), (55.8, 1.30), (56.4, 1.10), (57.6, .74),
                  (59.0, .58), (60, .58)], t=TT, smooth=.2)
    calm = np.interp(TT, [0, 4.8, 57.6, 59.4], [.5, 1, 1, .5])
    on = np.interp(TT, [0, 40.795, 40.825, 43.19, 43.24, 47.99, 48.03, 49.75, 49.95, 60], [1, 1, 0, 0, 1, 1, 0, 0, 1, 1])
    BUS["voice"].a[:N] += M.bowed(t, m, vd, ex, calm, np.random.default_rng(60)) * on[:, None]


# ---------------------------------------------------------------- 心跳与律动
def lub(t, g, cut=1e9):
    low(thump(92, 47, .42, 1.0, .5), t, g, cut)
    low(thump(78, 42, .36, .72, .35), t + .30, g, cut)
    put(knock(172, .26, .15 * g), t, 1, .3, cut=cut)
    put(knock(148, .22, .105 * g), t + .30, 1, .3, cut=cut)


def pulse():
    for t, g in ((0, .95), (1.2, .62), (2.4, .62), (4.8, .5), (6.0, .56), (7.2, .64), (9.6, .46), (12.0, .32), (14.4, .34), (16.8, .36), (21.6, .30), (24.0, .34), (26.4, .28), (31.8, .52), (33.0, .34), (34.2, .44),
                 (49.2, .50), (50.4, .30), (51.6, .42), (57.6, .72), (58.8, .84)):
        lub(t, g)
    for i in range(6):
        lub(A.T_WHO + B * i, .52 + .05 * i)
    for t, g in ((8.4, 1.0), (36.6, .80), (43.2, 1.15), (52.8, .45), (56.4, .70)):       # 绷紧、画成、全部回来、第一个人、最后一问
        low(thump(74, 36.7, 2.6, 1.0, .5), t, g, cut_at(t)(1))
    # 第五句：一层画面一层声音；第六句全部回来
    for t0, t1 in ((A.T5, CUT[2]), (A.T6 + 1.2, A.T7)):
        first = t0 == A.T5
        cut = cut_at(t0)
        for i in range(int(round((t1 - t0) / .15))):
            t = t0 + .15 * i
            pcs, bass = chord(t)[2], chord(t)[1]
            k = min(1.0, .45 + .55 * (t - t0) / 1.8) if first else min(1.25, .85 + .4 * (t - t0) / 3.6)
            # 雪：沙锤
            n = int(.07 * SR)
            x = noise(.07, 5200, 13000, 500 + i) * np.exp(-np.arange(n) / SR / (.016 if i % 4 != 2 else .030))
            put(x * .050 * k * (1.0 if i % 4 == 2 else .62 if i % 2 == 0 else .40), t, 1, .15, pan=.25, cut=cut(0))
            # 地面：八分音符的低音
            if i % 2 == 0:
                put(piano(bass if i % 4 == 0 else bass + 12, .40 * k, 1.2), t, .95, .1, cut=cut(1))
                low(thump(98, 55, .22, .8, .3), t, .30 * k if i % 4 == 0 else .16 * k, cut(1))
            # 城市：拨弦分解和弦
            tones = [q for q in range(62, 86) if q % 12 in pcs]
            m = tones[(0, 2, 1, 3, 2, 4, 3, 1)[i % 8] % len(tones)]
            put(pluck(m, .46 * k, 1.2, .6, 1.0), t, .85, .35, pan=-.35 + .1 * (i % 8), cut=cut(2))
        # 星空：高处的钟，落在反拍上
        for i in range(int(round((min(t1 + .6, CUT[3] if first else t1) - t0) / .30))):
            if i % 2:
                t = t0 + .30 * i
                tones = [q for q in range(81, 95) if q % 12 in chord(t)[2]]
                put(bell(tones[(i * 3) % len(tones)], .26, 1.8, .9), t, .9, .8, pan=.5 * (-1) ** (i // 2), cut=cut(3))
    for i in range(7):
        lub(A.T5 + B * i, .34 + .04 * i, CUT[1])
    for t in (44.4, 45.0, 45.6, 46.2, 46.8, 47.1, 47.4, 47.7):
        lub(t, .60 + .10 * (t - 44.4))
    # 推向揭晓，然后戛然而止
    put(sweep(3.6, [(250, 900), (900, 3000), (2600, 9000)], [(0, 0), (.4, .10), (.8, .5), (1, 1)], 9) * .13, 44.4, 1, .5)
    for i in range(16):
        t = 45.6 + .15 * i
        m = M.snap(64 + 24 * i / 15 + (0, 4, 7, 12)[i % 4], chord(t)[2])
        put(piano(m, .34 + .30 * i / 15, 2.0), t, .85, .4)
    for t, m, v in ((44.4, 83, .70), (45.0, 81, .62), (45.6, 78, .62), (46.2, 79, .66), (46.8, 81, .72), (47.4, 85, .84)):
        put(piano(m, v, 4), t, 1.0, .5)
        put(piano(m - 12, v * .8, 4), t, .9, .4)
        put(bell(m + 12, v * .35, 2.4, .8), t, .9, .8)


# ---------------------------------------------------------------- 声音里的动作
def clink(t, g):
    for dt, m in ((0, 98), (.09, 103)):
        put(bell(m, .30 * g, .9, 1.8), t + dt, .8, .5, pan=-.3)


def bike(t, g):
    for dt in (0, .10):
        put(bell(95, .26 * g, .5, 2.2) + bell(99, .18 * g, .5, 2.2), t + dt, .8, .4, pan=.3)


def page(t, g):
    n = int(.34 * SR)
    q = np.arange(n) / SR
    put(noise(.34, 900, 5200, int(t * 10)) * np.sin(np.pi * q / .34) ** 2 * (1 + .8 * np.sin(2 * np.pi * 31 * q)) * .090 * g, t, 1, .15, pan=.3)


def rail(t, g):
    for d, k in ((0, 1), (.13, .8)):
        low(thump(150, 88, .16, .5, 1.6), t + d, .55 * g * k)
        put(knock(230, .12, .10 * g * k), t + d, 1, .3, pan=.2)


def lullaby(t, g):
    for dt, m in ((0, 90), (.15, 86)):
        put(box(m, .24 * g, 1.2), t + dt, .8, .7, pan=-.2)


def lamp(t, g):
    n = int(.03 * SR)
    put(noise(.03, 1800, 7000, 77) * np.exp(-np.arange(n) / SR / .0028) * .26 * g, t, 1, .4, pan=.2)
    for i, m in enumerate((81, 86, 90)):
        put(bell(m, .30 * g, 3.5, .55), t + .03 + i * .07, .8, .9, pan=.2, cut=cut_at(t)(5))


def scenes():
    r = np.random.default_rng(12)
    # 线轴：棘轮声越来越密，呼呼声越来越高
    grid = np.arange(A.T_PULL0, A.T_PULL1, 1 / 2000)
    turn = np.floor(np.array([A.pulled(q) for q in grid]) / 1.15)
    for i, t in enumerate(grid[1:][np.diff(turn) > 0]):
        u = (t - A.T_PULL0) / (A.T_PULL1 - A.T_PULL0)
        put(tock(1500 + 900 * u, .050 + .030 * u), t, r.uniform(.7, 1), .15, pan=-.45)
    put(sweep(A.T_PULL1 - A.T_PULL0, [(260, 700), (420, 1300), (900, 2800), (1800, 6000)], [(0, 0), (.15, .25), (.7, .6), (1, 1)], 21) * .070, A.T_PULL0, 1, .2, pan=-.2)
    for i, t in enumerate((2.4, 2.7, 3.0, 3.3)):              # 话音落下，倒数四下
        put(tock(760 + 90 * i, .11 + .025 * i), t, 1, .5, pan=-.2 + .13 * i)
    # 甩开、绷紧
    put(sweep(.32, [(1500, 6000), (3000, 9000), (800, 3000)], [(0, .2), (.6, 1), (1, 0)], 22) * .16, A.T_PULL1, 1, .3)
    for m, v in ((38, 1.5), (45, 1.2), (50, 1.1), (57, .8), (62, .5)):
        put(pluck(m, v, 5.0, .55, 4.5), A.T_TAUT, 1.0, .45, pan=(m - 50) / 40)
    put(tock(420, .30), A.T_TAUT, 1, .4)
    # 笔触：沙沙声跟着笔速走
    q = np.arange(0, A.TOTAL, 1 / 240)
    pen = np.where((q >= A.T_PEN0) & (q < A.T_PEN1), np.abs(np.gradient([A.rider_arc(x) for x in q], 1 / 240)), 0)
    pen = np.where((q >= A.T_DN0) & (q < A.T_FULL), np.gradient([A.pen_arc(max(x, A.T_DN0)) for x in q], 1 / 240), pen)
    e = np.interp(TT, q, np.clip(pen / 5.0, 0, 1.3) ** 1.2)
    nz = r.standard_normal((N, 2))
    nz = filt(nz, 2200, 7800) * .6 + filt(nz, 900, 2200) * .35
    BUS["fx"].a[:N] += nz * (e * (.45 + np.abs(filt(r.standard_normal(N), 14, 70)) * 5) * .042)[:, None]
    # 夜里的风；拆掉“光”以后连风也没有
    w = filt(r.standard_normal((N, 2)), 180, 900)
    g = env_pts([(0, .5), (3.6, .35), (8.0, .5), (9.6, 1.0), (13, 1.1), (18.6, .9), (20.4, .5), (26.4, .3), (29.4, .3), (34.8, .3), (37.1, .5), (37.8, .4), (39.6, .3), (40.2, 0), (43.2, 0), (44.4, .5), (47.9, .7), (48.0, 0), (48.6, .25), (56, .4), (60, .5)], t=TT, smooth=.06)
    BUS["fx"].a[:N] += w * (g * .032 * (1 + .35 * np.sin(TT * 1.7) * np.sin(TT * .53)))[:, None]
    # 灯亮；然后一拍拆一层
    lamp(A.T_FULL, 1.3)
    for i, f in enumerate((1560, 1320, 1120, 960, 820, 700, 600)):
        put(tock(f, .34), CUT[i], 1, .25 if i < 5 else 0, pan=.25)
    # 84 个点冒出来、报坐标、飞回代码里
    hs = A.CTRL[:, 1]
    n = len(hs)
    for i in range(n):
        pan = -.7 + 1.4 * (A.CTRL[i, 0] - A.CTRL[:, 0].min()) / np.ptp(A.CTRL[:, 0])
        put(ping(74 + 22 * hs[i] / 1.4, .085, .07), A.T_DOTS + .42 * i / n, 1, 0, pan=pan)
        put(key(i, .11), A.T_NUM + .40 * i / n, 1, 0, pan=pan)
        put(key(200 + i, .085), A.T_FLY + .42 + .12 * i / n, 1, 0, pan=pan * .4)
    put(sweep(.46, [(700, 2400), (1800, 6000), (900, 3000)], [(0, 0), (.55, 1), (1, 0)], 23) * .075, A.T_FLY, 1, 0)
    for i in range(26):
        put(key(400 + i, .09), A.T_FLY + .28 + .016 * i, 1, 0, pan=-.3 + .02 * i)
    put(tock(300, .22), 42.75, 1, 0)                          # 代码写完，回车
    # 吸一口气，全部回来
    x = sum(strings(m, 0, .3, 1.0, att=.02, rel=.4, bright=1.2) for m in (50, 57, 62, 69))[::-1]
    put(x[-int(.42 * SR):] * np.linspace(0, 1, int(.42 * SR))[:, None] ** 2, A.T6 - .42, .8, 0)
    # 六个人从眼前经过、又被一个个点到
    order = (clink, bike, page, rail, lullaby, lamp)
    for t, i in ((45.6, 4), (46.2, 3), (46.8, 2), (47.4, 1), (47.85, 0)):
        order[i](t, .8)
    for i, f in enumerate(order):
        f(A.T_WHO + B * i, .75)
    # 接回开头
    put(sweep(.6, [(500, 1500), (1500, 5000)], [(0, 0), (1, 1)], 31) * .035, A.TOTAL - .6, 1, .4)


JOBS = (harmony, motif, line_plays, sky, line_voice, pulse, scenes)


def _job(i):
    np.random.seed(0)
    M.rng = np.random.default_rng(2000 + i)
    for b in BUS.values():
        b.a[:] = 0
    JOBS[i]()
    return [b.a.astype(np.float32) if b.a.any() else None for b in BUS.values()]


def render():
    from multiprocessing import Pool
    S = {k: np.zeros((N + SR * 8, 2)) for k in NAMES}
    with Pool(4) as p:
        for r in p.imap_unordered(_job, range(len(JOBS))):
            for k, a in zip(NAMES, r):
                if a is not None:
                    S[k] += a
    v = S["voice"]
    n = len(v)
    late = np.arange(n) >= int(STOP * SR)
    before, after = v * ~late[:, None], v * late[:, None]
    # 混响就是画面里的光晕：拆到第六层时一起关掉；揭晓那一刻，前面的余响也收走
    ga = np.interp(np.arange(n) / SR, [0, CUT[5], CUT[5] + .06, 42.70, 42.78, STOP, STOP + .10, STOP + 1.6], [1, 1, 0, 0, 1, 1, .16, 0])
    rv = reverb(S["wet"] + before * .55 + S["fx"] * .10) * ga[:, None] + reverb(S["wet2"] + after * .55, seed=1)
    stems = dict(voice=v * .80, music=S["dry"] * .90, reverb=rv * .58, fx=S["fx"], low=S["low"] * .40)
    for a in stems.values():                 # 片尾没响完的声音接回开头：循环时听不出缝
        a[:SR * 6] += a[N:N + SR * 6] * .8
    ride = env_pts([(0, 1.20), (3.6, 1.10), (8.2, .95), (9.6, 1.22), (11.4, 1.30), (17.4, 1.26), (19.2, 1.22), (24.0, 1.02), (27.6, 1.12), (31.8, 1.22), (34.8, .98), (36.6, .86), (40.2, .80), (40.8, .95), (41.4, 1.45), (43.1, 1.55),
                    (43.2, .82), (47.99, .74), (48.05, 1.20), (49.6, 1.30), (51.6, 1.36), (52.7, 1.05), (52.8, .92), (56.4, .88), (57.6, 1.08), (60, 1.20)], t=TT)[:, None]
    stems = {k: a[:N] * ride for k, a in stems.items()}
    return M.master(sum(stems.values())), stems


if __name__ == "__main__":
    out = sys.argv[1]
    y, stems = render()
    print(f"综合响度 {M.lufs(y)[0]:.2f} LUFS，峰值 {20 * np.log10(np.abs(y).max()):.2f} dBFS，时长 {len(y) / SR:.3f}s")
    wavfile.write(out, SR, (y * 32767).astype(np.int16))
    if len(sys.argv) > 2:
        np.savez(sys.argv[2], **{k: a.astype(np.float32) for k, a in stems.items()})
