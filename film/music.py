"""《最长的一夜》配乐：全部由 numpy 合成，没有采样，没有素材。

三条规则：
1. 有一个音从第一帧响到最后一帧，从不断开（“线”本身的声音）。它在山谷里的滑音，就是北京一年的昼长曲线。
2. 线自己弹琴：每个八分/十六分音符的音高，取自那一刻笔尖的高度，再落到当时的和弦上。
3. 首尾同一个音，循环时接得上。
"""
import math
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

import show as SH
from scipy.interpolate import PchipInterpolator

SR = 48000
N = int(round(SH.TOTAL * SR))
TT = np.arange(N) / SR
BEAT, BAR = SH.BEAT, SH.BAR
rng = np.random.default_rng(1222)
hz = lambda m: 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


TAIL = 28 * BAR + 2 * BEAT       # 68.4：片尾最后一次心跳


class Bus:
    def __init__(self, n=N):
        self.a = np.zeros((n + SR * 8, 2))

    def add(self, x, t, g=1.0, pan=0.0):
        i = int(round(t * SR))
        if i < 0:
            x, i = x[-i:], 0
        if x.ndim == 1:
            th = (pan + 1) * math.pi / 4
            x = np.stack([x * math.cos(th), x * math.sin(th)], 1) * 1.2
        n = min(len(x), len(self.a) - i)
        if n > 0:
            self.a[i:i + n] += g * x[:n]


def env_pts(pts, t=TT, smooth=0.0):
    e = np.interp(t, [p[0] for p in pts], [p[1] for p in pts])
    if smooth:
        k = int(smooth * SR)
        w = np.hanning(k + 2)[1:-1]
        e = fftconvolve(np.pad(e, (k, k), "edge"), w / w.sum(), "same")[k:-k]
    return e


def filt(x, lo=None, hi=None, order=2):
    if lo and hi:
        s = butter(order, [lo, hi], "band", fs=SR, output="sos")
    elif lo:
        s = butter(order, lo, "high", fs=SR, output="sos")
    else:
        s = butter(order, hi, "low", fs=SR, output="sos")
    return sosfilt(s, x, axis=0)


# ---------------------------------------------------------------- 乐器
_pc = {}


def piano(m, vel, dur=5.0):
    """裹了毛毡的钢琴：弦的失谐、非谐和泛音、琴槌的闷响。音色按力度分七层，层内只改音量。"""
    lay = max(0.12, round(vel / 0.12) * 0.12)
    return _piano(int(m), round(lay, 2), dur) * (vel / lay) ** 1.15


def _piano(m, vel, dur):
    key = (m, vel, dur)
    if key in _pc:
        return _pc[key]
    f0, n = float(hz(m)), int(dur * SR)
    t = np.arange(n) / SR
    B = 0.00028 * 2 ** ((m - 60) / 14)
    fc = 980 + 3000 * vel ** 1.3
    out = np.zeros((n, 2))
    T0 = 5.2 * 2 ** (-(m - 48) / 22)
    r = np.random.default_rng(m)
    for k in range(1, 26):
        f = k * f0 * math.sqrt(1 + B * k * k)
        if f > 9000:
            break
        a = (0.35 + abs(math.sin(k * math.pi * 0.127))) * k ** -0.75 * math.exp(-f / fc)
        if a < 1e-4:
            continue
        T = T0 / (1 + 0.16 * (k - 1) + (f / 5200) ** 1.4)
        e = 0.72 * np.exp(-t * 6.9 / (T * 0.62)) + 0.28 * np.exp(-t * 6.9 / (T * 2.1))
        d = f * 0.00034 * (1 + 0.4 * r.random())
        p1, p2 = r.random(2) * 0.6
        out[:, 0] += a * e * (np.sin(2 * np.pi * (f - d) * t + p1) + 0.55 * np.sin(2 * np.pi * (f + d) * t + p2))
        out[:, 1] += a * e * (np.sin(2 * np.pi * (f + d * 1.1) * t + p2) + 0.55 * np.sin(2 * np.pi * (f - d * 0.8) * t + p1))
    nz = filt(r.standard_normal(int(.09 * SR)), 90, 900) * np.exp(-np.arange(int(.09 * SR)) / SR / 0.016)
    out[:len(nz)] += (nz * 0.55 * vel)[:, None]
    a = np.minimum(1, t / 0.0035)
    f = np.minimum(1, (dur - t) / 0.4)
    out *= (a * f)[:, None] * vel ** 1.15 * 0.30
    pan = np.clip((m - 64) / 40, -.5, .5)
    out *= np.array([1 - 0.5 * pan, 1 + 0.5 * pan])
    _pc[key] = out
    return out


def bell(m, vel, dur=4.0, bright=1.0):
    """玻璃似的小钟：给节气、门灯和合拢那一下用。"""
    f0, n = float(hz(m)), int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for i, (r, a, T) in enumerate([(1, 1, 2.6), (2.0, .42, 1.8), (2.76, .30 * bright, 1.15), (4.07, .16 * bright, .72), (5.40, .12 * bright, .5), (8.93, .05 * bright, .26)]):
        f = f0 * r
        if f > 15000:
            continue
        e = np.exp(-t * 6.9 / (T * dur / 2.6))
        out[:, 0] += a * e * np.sin(2 * np.pi * f * 0.9994 * t)
        out[:, 1] += a * e * np.sin(2 * np.pi * f * 1.0006 * t + 0.3 * i)
    return out * (np.minimum(1, t / 0.002) * np.minimum(1, (dur - t) / .3))[:, None] * vel * 0.20


def strings(m, t0, t1, amp, att=0.9, rel=1.4, bright=1.0, seed=0):
    """弦乐群：六把错开的弓弦（波表），慢慢推出来。"""
    n = int((t1 - t0 + rel) * SR)
    t = np.arange(n) / SR
    f0 = float(hz(m))
    r = np.random.default_rng(m * 31 + seed)
    out = np.zeros((n, 2))
    kmax = int(min(26, 9000 / f0))
    for v in range(6):
        det = 2 ** ((r.normal(0, 5.5)) / 1200)
        vib = 1 + 0.0022 * np.sin(2 * np.pi * r.uniform(4.6, 5.9) * t + r.uniform(0, 6)) * np.clip(t / 1.2, 0, 1)
        ph = 2 * np.pi * np.cumsum(f0 * det * vib) / SR + r.uniform(0, 6)
        g = np.arange(4097) / 4096 * 2 * np.pi
        w = sum(np.sin(k * g + r.uniform(0, 6)) * k ** -1.10 * math.exp(-k * f0 / (1900 * bright + 700)) for k in range(1, kmax + 1))
        q = (ph / (2 * np.pi)) % 1.0 * 4096
        i = q.astype(np.int32)
        x = w[i] + (w[i + 1] - w[i]) * (q - i)
        p = (v - 2.5) / 2.5 * 0.85
        out += np.stack([x * (1 - p) / 2, x * (1 + p) / 2], 1)
    e = np.clip(t / att, 0, 1) ** 1.4 * np.clip((t1 - t0 + rel - t) / rel, 0, 1) ** 1.6
    return out * (e * amp * 0.085)[:, None]


def bowed(t, m, vd, ex, calm, r):
    """不断的那根线的声音。t、m、vd：控制率上的时间、音高、揉弦深度；ex、calm：逐采样的力度与松动程度。"""
    n = len(ex)
    tt = np.arange(n) / SR

    def drift(rate, seed):
        g = np.random.default_rng(seed).standard_normal(int(n / SR * rate) + 4)
        return PchipInterpolator(np.arange(len(g)) / rate, g)(tt)
    pit = np.interp(tt, t, m) + (.030 * drift(2.3, 1) + .012 * drift(9, 2)) * calm + np.interp(tt, t, vd) * np.sin(2 * np.pi * np.cumsum(5.3 + 0.35 * np.sin(tt * 0.7)) / SR)
    f = hz(pit)
    ph = 2 * np.pi * np.cumsum(f) / SR
    # 音色：正弦里慢慢长出琴弓的泛音；越用力越亮
    x = np.zeros(n)
    br = np.clip(ex, 0.2, 1.0)
    for k in range(1, 19):
        roll = np.exp(-(k - 1) * (0.95 - 0.52 * br))
        aa = np.clip((11000 - k * f) / 3000, 0, 1)
        body = 1 + 0.9 * np.exp(-((k * f - 520) / 190) ** 2) + 0.75 * np.exp(-((k * f - 1250) / 330) ** 2) + 0.55 * np.exp(-((k * f - 2900) / 620) ** 2)
        x += np.sin(k * ph + 0.35 * k) * roll * aa * body
    nz = filt(r.standard_normal(n), 1400, 6500) * (0.013 + 0.010 * np.sin(ph))
    x = (x * 0.17 + nz * 1.6) * ex * (1 + 0.035 * np.sin(2 * np.pi * 4.9 * tt + 1.0) + .055 * drift(4.5, 3) * calm)
    dl = lambda s: np.concatenate([np.zeros(s), x])[:n]
    return np.stack([x + 0.25 * dl(311), x + 0.25 * dl(457)], 1) * 0.72


def knock(f, dur, amp):
    """心跳的“咚”里能被手机听见的部分。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.9 * np.exp(-t / 0.012))) / SR
    x = np.sin(ph) + 0.55 * np.sin(2.02 * ph) + 0.30 * np.sin(3.1 * ph)
    return x * np.exp(-t / (dur * 0.20)) * np.minimum(1, t / 0.003) * amp


def thump(f1, f0, dur, amp, click=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(f0 + (f1 - f0) * np.exp(-t / 0.035)) / SR
    x = np.sin(ph) * np.exp(-t / (dur * 0.24)) * np.minimum(1, t / 0.004)
    if click:
        x += click * filt(rng.standard_normal(n), 60, 420) * np.exp(-t / 0.02)
    return x * amp * np.minimum(1, (dur - t) / 0.05)


def noise(dur, lo, hi, seed=0):
    return filt(np.random.default_rng(seed).standard_normal(int(dur * SR)), lo, hi)


# ---------------------------------------------------------------- 和声：时间, 低音, 和弦内音
D, E, Fs, G, A, B_, Cs, Bb, C, F = 2, 4, 6, 7, 9, 11, 1, 10, 0, 5
CH = [
    (0.0, 38, [D, A, E]), (4.8, 38, [D, Fs, A, E]), (7.2, 35, [B_, D, Fs, A]),
    (9.6, 43, [G, B_, D, Fs]), (12.0, 45, [A, D, E, B_]), (13.2, 45, [A, Cs, E, B_]),
    (14.4, 40, [E, G, B_, Fs]), (16.8, 42, [Fs, A, Cs, E]), (19.2, 43, [G, B_, D, A]), (20.4, 45, [A, Cs, E, B_]),
    (21.6, 42, [Fs, A, D, E]), (24.0, 43, [G, B_, D, A]), (26.4, 45, [A, D, E]), (27.6, 34, [Bb, D, F, A]), (30.0, 36, [C, E, G, D]),
    (31.8, 43, [G, Bb, D, F]), (35.4, 38, [D, A]), (37.2, 45, [A, D, E, G]), (39.0, 45, [A, Cs, E, G]),
    (40.8, 38, [D, Fs, A, E]), (43.2, 43, [G, B_, D, Fs]), (45.0, 38, [D, Fs, A]),
    (46.8, 35, [B_, D, Fs]), (49.2, 43, [G, B_, D]), (51.6, 42, [Fs, A, D]), (54.0, 45, [A, D, E]), (55.2, 45, [A, Cs, E]),
    (57.6, 38, [D, Fs, A, E]), (60.0, 43, [G, B_, D, A]), (62.4, 42, [Fs, A, D, E]), (63.6, 40, [E, G, B_, D]),
    (64.8, 43, [G, B_, D, Fs]), (66.0, 45, [A, D, E]), (67.2, 38, [D, A, E]), (68.4, 38, [D, A]), (69.6, 38, [D, A])]


def chord(t):
    c = CH[0]
    for q in CH:
        if q[0] <= t + 1e-6:
            c = q
    return c


def snap(m, pcs):
    """落到最近的和弦内音。"""
    best = min((abs(m - q), q) for q in range(int(m) - 8, int(m) + 9) if q % 12 in pcs)
    return best[1]


dry, wet, voice_bus, fx, low = Bus(), Bus(), Bus(), Bus(), Bus()


def both(x, t, g=1.0, w=0.35, pan=0.0):
    dry.add(x, t, g, pan)
    wet.add(x, t, g * w, pan)


# ---------------------------------------------------------------- 一、不断的那个音
def the_line():
    A4 = 69
    mel = [(0.0, A4), (4.8, A4), (6.0, 74), (7.2, 73), (7.8, 71), (8.4, A4), (9.6, 71), (10.8, 74), (12.0, 76), (13.2, 73),
           (14.4, 71), (15.6, 67), (16.8, 69), (18.0, 66), (19.2, 67), (20.4, 69), (21.0, 73), (21.6, 69), (22.8, 78), (24.0, 76), (25.2, 74), (26.4, 73),
           (27.6, 74), (30.0, 76), (31.2, 77), (31.8, 77)]
    mel2 = [(40.8, 78), (42.0, 76), (43.2, 74), (44.4, 71), (45.0, 69), (46.8, 66), (49.2, 71), (51.6, 74), (53.4, 73), (54.0, 76), (55.8, 73), (56.7, 69),
            (57.6, 81), (60.0, 78), (61.2, 79), (62.4, 78), (63.0, 76), (63.6, 74), (64.8, 71), (66.0, 73), (66.9, 71), (67.2, A4)]
    ctl = 500  # 控制率
    t = np.arange(int(SH.TOTAL * ctl) + 1) / ctl
    m = np.zeros_like(t)
    for seq, end in ((mel, SH.T_DOWN), (mel2, 1e9)):
        for tt, p in seq:
            m[(t >= tt) & (t < end)] = p
    # 山谷：音高就是昼长曲线
    y0, y1 = SH.PTS[SH.IDX["valley_bottom"], 1], SH.PTS[SH.IDX["valley_top"], 1]
    k = (t >= SH.T_DOWN) & (t < SH.T_HOME)
    h = np.interp([SH.tip(q) for q in t[k]], SH.ARC, SH.PTS[:, 1])
    u = np.clip((h - y0) / (y1 - y0), 0, 1)
    tk = t[k]
    m[k] = np.where(tk < SH.T_BOTTOM + .9, 62 + (77 - 62) * u, 62 + (78 - 62) * u)
    # 滑音 + 揉弦（换音后才慢慢揉起来）
    w = np.hanning(int(0.16 * ctl))
    m = np.convolve(np.pad(m, 100, "edge"), w / w.sum(), "same")[100:-100]
    since = np.zeros_like(t)
    marks = np.array([q[0] for q in mel + mel2])
    for i, q in enumerate(t):
        since[i] = q - marks[np.searchsorted(marks, q, "right") - 1] if q >= 0 else 0
    vd = 0.17 * np.clip((since - 0.35) / 0.9, 0, 1)
    vd[(t > SH.T_DOWN) & (t < SH.T_HOME)] = 0.05
    vd[t < 4.6] = 0.045
    vd[(t > 56.6) & (t < 57.6)] = 0.0
    vd[t > 67.3] = np.interp(t[t > 67.3], [67.3, 68.6, 69.6], [0.12, 0.045, 0.045])
    calm = np.interp(TT, [0, 4.8, 67.2, 69.0], [.5, 1, 1, .5])
    ex = env_pts([(0, .46), (0.5, .60), (1.15, .50), (1.7, .66), (2.35, .50), (2.9, .70), (3.55, .54), (4.2, .72), (5.0, .55), (9.4, .62), (12.2, .80), (14.2, .55), (18.8, .55), (21.2, .74), (21.7, .50), (23.2, .78), (26.6, .55), (27.4, .34),
                  (27.8, .52), (30.6, .72), (31.8, .72), (35.0, .30), (36.0, .20), (37.2, .28), (40.6, .92), (42.6, .70), (44.8, .50), (46.8, .46), (51.6, .74), (55.6, 1.0), (56.55, .92), (56.95, .30),
                  (57.55, .30), (57.75, 2.0), (60.0, 1.6), (61.0, 1.15), (64.6, .70), (67.0, .55), (69.0, .46), (69.6, .46)], smooth=0.25)
    voice_bus.a[:N] += bowed(t, m, vd, ex, calm, rng)


# ---------------------------------------------------------------- 二、线自己弹琴
def line_plays():
    grids = [(5.1, 9.3, .30, .40), (9.75, 14.2, .15, .34), (14.7, 19.0, .30, .40), (19.2, 21.45, .15, .36), (22.2, 26.4, .30, .42), (41.1, 44.7, .15, .34)]
    r = np.random.default_rng(56)
    for t0, t1, dt, v in grids:
        prev = None
        for i in range(int(round((t1 - t0) / dt))):
            t = t0 + i * dt
            a = SH.tip(t)
            if SH.tip(t + dt) - a < 0.05:
                continue
            j = min(SH.N - 1, int(a / SH.STEP))
            h = float(SH.PTS[j, 1])
            m = snap(62 + 27 * min(1.05, h / 1.42), chord(t)[2])
            if m == prev:
                m = snap(m + (5 if r.random() < .5 else -5), chord(t)[2])
            prev = m
            acc = 1.0 if abs((t / BEAT) - round(t / BEAT)) < .02 else 0.74
            both(piano(m, v * acc * r.uniform(.88, 1.08), 3.2), t + r.normal(0, .004), 0.72, .42)
            if h > 1.15:  # 画到最高处，点一下玻璃
                both(bell(m + 12, .16, 2.0), t, .5, .8, pan=.35)


# ---------------------------------------------------------------- 三、钢琴主题、低音、弦乐
_LV = ([0, 4.8, 9.6, 19, 21.6, 27.5, 27.6, 31.8, 34.8, 35.4, 37.2, 38.4, 40.6, 42.6, 46.8, 49.2, 51.6, 54, 55.2, 56.6, 57.55, 57.6, 60, 64.8, 67.2, 68.4, 69.6],
       [.26, .36, .50, .56, .50, .32, .78, .56, .20, .12, .14, .34, .84, .70, .62, .82, 1.05, 1.28, 1.42, 1.60, 1.60, 1.60, 1.30, .88, .36, .26, .26])
LV = lambda t: float(np.interp(t, *_LV))


def swell(x, t, lv):
    """把整条音量曲线乘进一段弦乐里。"""
    e = np.interp(t + np.arange(len(x)) / SR, *_LV) / lv
    return x * e[:, None]


def harmony(part, parts):
    for i, (t, b, pcs) in enumerate(CH[:-1]):
        if i % parts != part:
            continue
        t1 = CH[i + 1][0]
        if (4.7 < t < 67 and not (35 < t < 37)) or t == 0:
            v = .30 if t == 0 else .50 if t < 31 else .26 if t < 38 else .40 if t < 40 else .56 if t < 46 else .62
            both(piano(b, v, 6.0), t, 1.0, .25)
            both(piano(b + 12, v * .62, 5.0), t, .8, .25)
        # 弦乐
        lv = max(LV(t), LV(t1 - .05))
        if lv <= 0.02:
            continue
        base = [q for q in range(50, 75) if q % 12 in pcs]
        ch = [base[0], base[len(base) // 3], base[2 * len(base) // 3], base[-1]]
        big = t > 48
        if big:
            ch += [q for q in range(74, 83) if q % 12 in pcs][:2]
        end = t1
        if abs(t - 55.2) < .01:
            end = 56.65      # 合拢前收住
        for q in ch:
            x = strings(q, t, end, lv * (1.0 if q < 66 else .78), att=.03 if t == 0 else .12 if abs(t - 57.6) < .01 else (.55 if t1 - t < 1.5 else .95), rel=.35 if end == 56.65 else 1.3, bright=.55 + .55 * lv)
            both(swell(x, t, lv), t, .62, .55)
        if t > 9 and lv > .4:
            both(swell(strings(b + 12, t, end, lv * 1.05, att=.4, rel=.35 if end == 56.65 else 1.0, bright=.6), t, lv), t, .62, .30)
        if 57.5 < t < 64:         # 天亮：高处的弦打开
            for q in (81, 86, 90) if t < 60 else (83, 86, 91) if t < 62 else (81, 85, 90):
                both(swell(strings(q, t, t1, lv * .80, att=.5, rel=1.6, bright=1.8, seed=3), t, lv), t, .62, .8)
    if part:
        return
    # “我也是。”三个字，三声
    for k, (dt, m) in enumerate(((0, 81), (.15, 77), (.30, 74), (.45, 86))):
        both(bell(m, .62 if k < 3 else .8, 4.5, .7), SH.T_ME + dt, .9, 1.0, pan=(-.3, .1, .3, 0)[k])
    both(piano(58, .5, 6), SH.T_ME, .8, .4)
    # 钢琴主题：餐桌、门灯、天亮
    theme = [(4.8, 78, .42), (6.0, 81, .46), (7.2, 80 - 2, .40), (8.4, 73, .36),
             (21.6, 74, .42), (22.8, 78, .50), (24.0, 83, .50), (25.2, 81, .42),
             (40.8, 81, .52), (42.0, 78, .46), (43.2, 74, .44), (44.4, 73, .34),
             (57.6, 86, .80), (57.6, 81, .7), (57.6, 78, .7), (58.8, 85, .55), (60.0, 83, .62), (61.2, 81, .55), (62.4, 78, .58), (63.0, 81, .45), (63.6, 79, .5),
             (64.8, 78, .50), (65.4, 74, .42), (66.0, 76, .44), (66.6, 73, .36), (67.2, 69, .40), (67.2, 62, .40)]
    for t, m, v in theme:
        both(piano(m, v, 5.0), t, .95, .50)


# ---------------------------------------------------------------- 四、山谷：二十四节气，一步一个音
def valley_steps():
    dn = [86, 84, 82, 81, 79, 77, 76, 74, 72, 70, 69, 67, 62]          # 自然小调往下
    up = [62, 64, 66, 69, 71, 73, 74, 76, 78, 81, 83, 85, 86]          # 大调往上，越来越亮
    for n, (nm, d) in enumerate(SH.TERMS):
        i0, i2 = SH.IDX["valley_top"], SH.IDX["valley_end"]
        x = SH.PTS[i0, 0] + (SH.PTS[i2, 0] - SH.PTS[i0, 0]) * d / 365.0
        i = min(i0 + int(np.searchsorted(SH.PTS[i0:i2, 0], x)), i2 - 1)
        t = float(SH.DRAWN[i])
        if n < 12:
            v = .50 - .022 * n
            both(piano(dn[n], v, 3.5), t, .9, .6)
            both(bell(dn[n] + 12, .22 - .012 * n, 2.4, .6), t, .7, .9, pan=-.4 + .03 * n)
        elif n == 12:
            t = SH.T_BOTTOM         # 一年的最低处：一声低音，然后几乎什么都没有
            both(piano(38, .46, 7.0), t, 1.0, .8)
            both(piano(62, .30, 6.0), t, .8, 1.0)
            both(bell(74, .20, 4.5, .4), t + .02, .8, 1.2)
        else:
            k = n - 12
            v = .28 + .040 * k
            both(piano(up[k], v, 3.5), t, .95, .55)
            both(piano(up[k] - 12, v * .7, 3.5), t, .8, .5)
            both(bell(up[k] + 12, .10 + .030 * k, 2.6, .8), t, .8, .9, pan=-.1 + .04 * k)


# ---------------------------------------------------------------- 五、心跳、铺垫、合拢
def pulse():
    for k, (m, g) in enumerate(((81, .30), (88, .20), (81, .26), (86, .20))):
        both(bell(m, g, 3.2, .5), k * BEAT * 2, .9, 1.0, pan=(-.35, .3, -.2, .4)[k])
    both(piano(69, .34, 5), 0.0, .9, .6)
    both(bell(81, .26, 3.2, .5), TAIL, .9, 1.0, pan=-.35)
    def lub(t, g):
        low.add(thump(92, 47, .42, 1.0, .5), t, g)
        low.add(thump(78, 42, .36, .72, .35), t + .30, g)
        both(knock(172, .26, .15 * g), t, 1, .35)
        both(knock(148, .22, .105 * g), t + .30, 1, .35)
    for k in range(29):
        t = k * BAR
        if t < 4.7:
            lub(t, .95); lub(t + 1.2, .95)
        elif t < 35:
            lub(t, .55)
            if 9.5 < t < 14.2 or 19 < t < 21.5:
                lub(t + 1.2, .46)
        elif 37 < t + .1 < 46:
            lub(t, .42)
    lub(35.4 + .3, .50); lub(36.6, .34)
    for i, t in enumerate(np.arange(46.8, 56.4, 1.2)):   # 越来越满的心跳
        lub(t, .50 + .06 * i)
    for i, t in enumerate(np.arange(51.6, 56.5, .6)):
        low.add(thump(120, 62, .30, 1.0, .8), t, .16 + .035 * i)
    for t, g in ((68.4, .62), (66.0, .34)):
        lub(t, g)
    # 推向合拢
    n = int(4.8 * SR)
    t = np.arange(n) / SR
    x = np.random.default_rng(9).standard_normal((n, 2))
    lo = filt(x, 300, 1400) * (1 - t / 4.8)[:, None] + filt(x, 1800, 9000) * (t / 4.8)[:, None] ** 1.5
    e = (t / 4.8) ** 2.6 * np.clip((4.8 - t) / .10, 0, 1)
    both(lo * e[:, None] * .15, 56.6 - 4.8, 1.0, .6)
    # 十六分音符攀升
    for i, tt in enumerate(np.arange(51.6, 56.55, .15)):
        c = chord(tt)[2]
        u = (tt - 51.6) / 5
        m = snap(62 + 24 * u + (0, 4, 7, 12)[i % 4], c)
        both(piano(m, .24 + .30 * u, 2.4), tt, .62, .5, )
    # 合拢：一声低鸣、一把散开的光
    tt = SH.T_TOUCH
    low.add(thump(74, 36.7, 3.6, 1.0, .5), tt, 1.0)
    both(piano(38, .84, 7), tt, .95, .5)
    both(piano(50, .85, 7), tt, 1.0, .5)
    for i, m in enumerate((74, 78, 81, 86, 90, 93, 98)):
        both(bell(m, .62, 5.5, 1.0), tt + i * .045, 1.15, 1.0, pan=(-1) ** i * .12 * i)
    n = int(3.2 * SR)
    t = np.arange(n) / SR
    x = np.random.default_rng(19).standard_normal((n, 2))
    both(filt(x, 5200, 13000) * (np.exp(-t / .75) * np.minimum(1, t / .01))[:, None] * .055, tt, 1, .8)
    for i, m in enumerate((62, 66, 69, 74, 78)):          # 人声似的“啊”
        s = strings(m, tt, 64.2, 1.0, att=1.1, rel=2.6, bright=1.4, seed=5)
        s = filt(s, 520, 980) * 1.5 + filt(s, 1050, 1500) * .9 + filt(s, 2500, 3200) * .5
        both(s, tt, .80, .9)


# ---------------------------------------------------------------- 六、声音里的场景
def scenes():
    # 笔触：沙沙声跟着笔速走
    v = np.gradient(np.array([SH.tip(q) for q in np.arange(0, SH.TOTAL, 1 / 240)]), 1 / 240)
    v = np.interp(TT, np.arange(len(v)) / 240, v)
    e = np.clip(v / 5.0, 0, 1.3) ** 1.2
    nz = rng.standard_normal((N, 2))
    nz = filt(nz, 2200, 7800) * .6 + filt(nz, 900, 2200) * .35
    grain = np.abs(filt(rng.standard_normal(N), 14, 70)) * 5
    fx.a[:N] += nz * (e * (0.45 + grain) * .046)[:, None]
    # 风与夜
    w = filt(rng.standard_normal((N, 2)), 180, 900)
    g = env_pts([(0, .5), (4, .35), (9.4, .35), (10.6, 1.15), (13.6, 1.05), (15, .4), (19.2, .6), (20, 1.3), (21.4, .8), (22.4, .25), (31, .3), (35.4, .55), (37.2, .5), (40, .35), (46, .3), (52, .6), (56.5, .9), (57, .2),
                 (58.5, .30), (64, .28), (67, .35), (69.6, .5)], smooth=.5)
    fx.a[:N] += w * (g * .030 * (1 + .35 * np.sin(TT * 1.7) * np.sin(TT * .53)))[:, None]
    at = lambda name, off=0.0: float(np.interp(SH.MARK[name] + off, SH.TA[SH._u], SH.TT[SH._u]))
    # 碗筷轻碰
    for t, m in ((at("steam0", -3.1), 98), (at("steam0", -2.6), 103), (at("steam0", -.9), 96)):
        both(bell(m, .26, .9, 1.8), t, .7, .5, pan=-.25)
    # 电动车的嗡鸣
    n = int(5.2 * SR)
    t = np.arange(n) / SR
    f = 148 + 46 * np.interp(t, [0, 1.2, 4.0, 5.2], [0, 1, 1.1, .5]) + 3 * np.sin(2 * np.pi * 7.4 * t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) + .5 * np.sin(2 * ph) + .3 * np.sin(5 * ph) + .16 * np.sin(8 * ph)) * np.interp(t, [0, 1, 4.2, 5.2], [0, 1, .9, 0])
    fx.add(x * .013, 9.5, 1, .1)
    # 钟表滴答、翻页
    for i, t in enumerate(np.arange(14.7, 19.2, .6)):
        n = int(.05 * SR)
        x = noise(.05, 2400, 6000, i) * np.exp(-np.arange(n) / SR / .004) + .5 * np.sin(2 * np.pi * (2350 if i % 2 else 1980) * np.arange(n) / SR) * np.exp(-np.arange(n) / SR / .010)
        both(x * .085, t, 1, .5, pan=.55)
    for t0 in (16.35, 17.75):
        n = int(.42 * SR)
        t = np.arange(n) / SR
        fx.add(noise(.42, 900, 5200, int(t0 * 10)) * np.sin(np.pi * t / .42) ** 2 * (1 + .8 * np.sin(2 * np.pi * 31 * t)) * .070, t0, 1, .05)
    # 夜车过轨缝
    for i, t in enumerate(np.arange(19.2, 21.9, .6)):
        for d, g in ((0, 1), (.13, .8)):
            low.add(thump(150, 88, .16, .5, 1.6), t + d, .34 * g)
    n = int(3.4 * SR)
    t = np.arange(n) / SR
    x = np.random.default_rng(5).standard_normal((n, 2))
    p = np.interp(t, [0, 3.4], [-.8, .9])
    e = np.sin(np.pi * np.clip(t / 3.4, 0, 1)) ** 1.6
    fx.add(filt(x, 160, 700) * np.stack([1 - p, 1 + p], 1) * e[:, None] * .085, 18.9)
    # 拉灯绳：嗒一声，灯亮
    n = int(.03 * SR)
    both(noise(.03, 1800, 7000, 77) * np.exp(-np.arange(n) / SR / .0028) * .22, SH.T_LAMP + .02, 1, .5, pan=.3)
    for i, m in enumerate((81, 86, 90)):
        both(bell(m, .55, 4.5, .55), SH.T_LAMP + .05 + i * .07, .8, 1.0, pan=.2)
    # 天亮以后的鸟
    r = np.random.default_rng(730)
    t = 59.0
    while t < 66.4:
        kind, pan, g = r.integers(3), r.uniform(-.85, .85), r.uniform(.35, 1.0)
        f0 = r.uniform(2700, 4300)
        for k in range(r.integers(2, 6)):
            d = r.uniform(.05, .12)
            n = int(d * SR)
            u = np.arange(n) / n
            f = f0 * ((1 + .28 * u) if kind == 0 else (1.25 - .35 * u) if kind == 1 else 1 + .16 * np.sin(u * 9))
            x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * u) ** 1.3
            both(x * .062 * g, t, .5, 1.3, pan=pan)
            t += d + r.uniform(.02, .07)
        t += r.uniform(.12, .75)


# ---------------------------------------------------------------- 混响与母带
def reverb(x, T=3.4, pre=.024, seed=1):
    n = int(T * 1.25 * SR)
    t = np.arange(n) / SR
    r = np.random.default_rng(seed)
    out = np.zeros((len(x) + n, 2))
    for c in range(2):
        ir = np.zeros(n)
        for lo, hi, k in ((90, 350, 1.05), (350, 1400, 1.0), (1400, 4200, .72), (4200, 11000, .40)):
            ir += filt(r.standard_normal(n), lo, hi) * np.exp(-6.9 * t / (T * k))
        ir *= np.minimum(1, t / .012)
        for _ in range(9):
            ir[int(r.uniform(.006, .075) * SR)] += r.choice([-1, 1]) * r.uniform(1.5, 3.5)
        ir /= math.sqrt((ir ** 2).sum())
        y = fftconvolve(x[:, c], ir)
        d = int(pre * SR)
        out[d:len(y), c] += y[:len(y) - d]
    return out[:len(x)]


def lufs(x):
    """ITU-R BS.1770 综合响度（带门限）。"""
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585]
    b2, a2 = [1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621]
    y = lfilter(b2, a2, lfilter(b1, a1, x, axis=0), axis=0)
    w, h = int(.4 * SR), int(.1 * SR)
    p = np.array([(y[i:i + w] ** 2).mean(0).sum() for i in range(0, len(y) - w, h)])
    L = -0.691 + 10 * np.log10(p + 1e-12)
    g = p[L > -70]
    g2 = p[L > -0.691 + 10 * np.log10(g.mean()) - 10]
    return -0.691 + 10 * np.log10(g2.mean()), L


def limiter(x, ceil=.89, look=.004, rel=.12):
    pk = np.abs(x).max(1)
    n = int(look * SR)
    from scipy.ndimage import maximum_filter1d
    need = np.minimum(1, ceil / np.maximum(1e-9, maximum_filter1d(pk, 2 * n + 1)))
    g = np.empty_like(need)
    k = math.exp(-1 / (rel * SR))
    import numba

    @numba.njit
    def run(need, g, k):
        s = 1.0
        for i in range(len(need)):
            s = need[i] if need[i] < s else need[i] + (s - need[i]) * k
            g[i] = s
    run(need, g, k)
    w = np.hanning(n + 2)[1:-1]
    g = fftconvolve(np.pad(g, (n, n), "edge"), w / w.sum(), "same")[n:-n]
    return x * np.minimum(g, 1)[:, None]


JOBS = [("the_line",), ("harmony", 0, 4), ("harmony", 1, 4), ("harmony", 2, 4), ("harmony", 3, 4), ("line_plays",), ("scenes",), ("valley_steps",), ("pulse",)]
BUSES = ("voice", "music", "wet", "fx", "low")


def _job(i):
    """每个声部在自己的进程里合成，随机数各自固定，结果与先后顺序无关。"""
    global rng
    rng = np.random.default_rng(1000 + i)
    b = (voice_bus, dry, wet, fx, low)
    for q in b:
        q.a[:] = 0
    globals()[JOBS[i][0]](*JOBS[i][1:])
    return [q.a.astype(np.float32) if q.a.any() else None for q in b]


def tone(x):
    """整体音色：收一点低中频，打开高处的空气。"""
    X = np.fft.rfft(x, axis=0)
    f = np.maximum(1, np.fft.rfftfreq(len(x), 1 / SR))
    g = np.interp(np.log2(f), np.log2([20, 45, 120, 250, 500, 1000, 2500, 6000, 12000, 18000]), [-6, 0, 0, -2.2, -.6, .6, 2.4, 5.0, 5.5, 1.0])
    return np.fft.irfft(X * 10 ** (g / 20)[:, None], len(x), axis=0)


def master(x):
    """母带：音色、软饱和、响度对到 -14 LUFS、限幅，首尾各留 4 毫秒淡化。"""
    mix = tone(filt(x, 26, None))
    mix = np.tanh(mix * 1.15) / 1.15
    L, _ = lufs(mix)
    for _ in range(3):
        y = limiter(mix * 10 ** ((-14.0 - L) / 20))
        L -= (-14.0 - lufs(y)[0])
    y = limiter(mix * 10 ** ((-14.0 - L) / 20))
    fade = int(.004 * SR)
    y[:fade] *= np.linspace(0, 1, fade)[:, None]
    y[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return y


def render():
    from multiprocessing import Pool
    S = {k: np.zeros((N + SR * 8, 2)) for k in BUSES}
    with Pool(4) as p:
        for r in p.imap_unordered(_job, range(len(JOBS))):
            for k, a in zip(BUSES, r):
                if a is not None:
                    S[k] += a
    v = S["voice"]
    rv = reverb(S["wet"] + v * .55 + S["fx"] * .10)
    # 结尾的余响接回开头：循环播放时没有缝
    rv[:SR * 6] += rv[N:N + SR * 6] * .8
    stems = dict(voice=v[:N] * .80, music=S["music"][:N] * .90, reverb=rv[:N] * .58, fx=S["fx"][:N], low=S["low"][:N] * .40)
    # 合拢前的静默：除了那个音，别的都让开
    duck = env_pts([(0, 1), (56.55, 1), (56.95, .10), (57.56, .06), (57.60, 1), (70, 1)])[:, None]
    for k in ("music", "reverb", "fx"):
        stems[k] = stems[k] * duck
    # 情绪曲线：前面抬一点，高潮不炸
    ride = env_pts([(0, 1.25), (4.8, 1.12), (31.8, 1.10), (35.4, 1.35), (37.2, 1.45), (40.0, 1.0), (55.2, .95), (57.55, .95), (57.60, .80), (60, .88), (64.8, 1.0), (67.2, 1.15), (69.6, 1.25)])[:, None]
    stems = {k: a * ride for k, a in stems.items()}
    return master(sum(stems.values())), stems


if __name__ == "__main__":
    out = sys.argv[1]
    y, stems = render()
    L, _ = lufs(y)
    print(f"综合响度 {L:.2f} LUFS，峰值 {20 * np.log10(np.abs(y).max()):.2f} dBFS，时长 {len(y) / SR:.3f}s")
    wavfile.write(out, SR, (y * 32767).astype(np.int16))
    if len(sys.argv) > 2:
        np.savez(sys.argv[2], **{k: a.astype(np.float32) for k, a in stems.items()})
