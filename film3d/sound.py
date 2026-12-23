"""三个小样的声音：配乐、音效、配音，全部用代码合成。

python sound.py a|b|c 输出.wav [配音目录]
"""
import math
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR = 48000
rng = np.random.default_rng(7)


def T(d):
    return np.arange(int(d * SR)) / SR


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def filt(x, lo=None, hi=None, order=2):
    if lo:
        x = sosfilt(butter(order, lo, "high", fs=SR, output="sos"), x)
    if hi:
        x = sosfilt(butter(order, min(hi, SR * .47), "low", fs=SR, output="sos"), x)
    return x


def noise(d, lo=None, hi=None):
    return filt(rng.standard_normal(int(d * SR)), lo, hi)


def glide(f, d):
    """f 可以是数，也可以是 [(时间, 频率), …]，返回相位。"""
    t = T(d)
    if isinstance(f, (int, float)):
        return 2 * math.pi * f * t
    a = np.array(f, float)
    return 2 * math.pi * np.cumsum(np.exp(np.interp(t, a[:, 0], np.log(a[:, 1])))) / SR


def env(d, a=.004, k=5.0, rel=.01):
    t = T(d)
    return np.clip(t / a, 0, 1) * np.exp(-k * t) * np.clip((d - t) / rel, 0, 1)


# ---------- 乐器 ----------
def pizz(m, v=1.0, d=.5):
    f, t = hz(m), T(d)
    x = sum(np.sin(2 * math.pi * f * n * t) * np.exp(-t * (6 + 4.5 * n)) / n ** 1.1 for n in range(1, 9))
    return v * .5 * (x * np.clip(t / .002, 0, 1) + noise(d, 300, 2500) * np.exp(-t * 180) * .5)


def uke(ms, v=1.0, d=.45, up=False):
    out = np.zeros(int((d + .06) * SR))
    for i, m in enumerate(ms[::-1] if up else ms):
        t = T(d)
        f = hz(m)
        x = sum(np.sin(2 * math.pi * f * n * t * (1 + 2e-4 * n * n)) * np.exp(-t * (5 + 3 * n)) * abs(math.sin(n * 1.0)) / n for n in range(1, 10))
        s = int(i * .009 * SR)
        out[s:s + len(x)] += x * np.clip(t / .0015, 0, 1)
    return v * .28 * out


def tuba(m, v=1.0, d=.3):
    p = glide([(0, hz(m) * .94), (.03, hz(m)), (d, hz(m))], d)
    x = sum(np.sin(n * p) / n ** 1.5 for n in range(1, 7))
    return v * .5 * x * env(d, .015, 3.5, .05)


def whistle(m, d=.2, v=1.0, vib=.004, scoop=.97):
    t = T(d)
    f = hz(m) * (1 + (scoop - 1) * np.exp(-t * 40)) * (1 + vib * np.sin(2 * math.pi * 6 * t))
    p = 2 * math.pi * np.cumsum(f) / SR
    e = np.clip(t / .02, 0, 1) * np.clip((d - t) / .04, 0, 1)
    return v * .35 * e * (np.sin(p) + .08 * np.sin(2 * p) + .04 * noise(d, 2000, 7000))


def square(m, d=.18, v=1.0, wob=0.0):
    t = T(d)
    p = 2 * math.pi * np.cumsum(hz(m) * (1 + wob * np.sin(2 * math.pi * 5 * t))) / SR
    return v * .16 * filt(np.sign(np.sin(p)), 200, 6000) * np.clip((d - t) / .01, 0, 1)


def brass(ms, d=.9, v=1.0):
    t = T(d)
    o = 0
    for m in ms:
        for det in (.997, 1.003):
            p = 2 * math.pi * hz(m) * det * t
            br = np.clip(t / .06, 0, 1)
            o = o + sum(np.sin(n * p) / n * np.exp(-(n - 1) * .42 * (1.6 - br)) for n in range(1, 12))
    return v * .09 * o * np.clip(t / .018, 0, 1) * np.clip((d - t) / .15, 0, 1) * np.exp(-t * .9)


def box(m, v=1.0, d=1.6):
    t = T(d)
    f = hz(m)
    return v * .3 * (np.sin(2 * math.pi * f * t) * np.exp(-3 * t) + .35 * np.sin(2 * math.pi * f * 3.0 * t) * np.exp(-8 * t)
                     + .2 * np.sin(2 * math.pi * f * 5.4 * t) * np.exp(-16 * t))


def twang(m, d=.22, v=1.0):
    """冲浪吉他。"""
    t = T(d)
    f = hz(m)
    x = sum(np.sin(2 * math.pi * f * n * t) * np.exp(-t * (3 + 1.6 * n)) * math.sin(n * .5) / n for n in range(1, 16))
    return v * .5 * np.tanh(1.8 * x) * np.clip(t / .001, 0, 1) * np.clip((d - t) / .02, 0, 1) * (1 + .25 * np.sin(2 * math.pi * 9 * t))


def kick(v=1.0):
    return v * .9 * np.sin(glide([(0, 150), (.05, 62), (.22, 46)], .22)) * env(.22, .001, 14)


def snare(v=1.0, d=.16):
    t = T(d)
    return v * (.42 * noise(d, 1200, 9000) * np.exp(-t * 24) + .3 * np.sin(2 * math.pi * 190 * t) * np.exp(-t * 32))


def hat(v=1.0, d=.05):
    return v * .22 * noise(d, 7000) * np.exp(-T(d) * 70)


def clap(v=1.0):
    d = .2
    t = T(d)
    e = sum(np.exp(-np.maximum(0, t - s) * 140) * (t >= s) for s in (0, .011, .022)) + .6 * np.exp(-t * 26)
    return v * .3 * noise(d, 800, 5000) * e


# ---------- 音效 ----------
def pop(f=420, v=1.0):
    return v * .8 * np.sin(glide([(0, f), (.05, f * 2.6), (.09, f * 3)], .09)) * env(.09, .001, 26)


def slide(f0, f1, d, v=1.0):
    t = T(d)
    p = glide([(0, f0), (d, f1)], d)
    return v * .32 * (np.sin(p + .25 * np.sin(2 * math.pi * 7 * t)) + .12 * np.sin(2 * p)) * np.clip(t / .015, 0, 1) * np.clip((d - t) / .05, 0, 1)


def boing(f=130, d=.55, v=1.0):
    t = T(d)
    p = 2 * math.pi * np.cumsum(f * (1 + .5 * np.exp(-3 * t)) * (1 + .22 * np.sin(2 * math.pi * 14 * t) * np.exp(-3 * t))) / SR
    return v * .4 * sum(np.sin(n * p) / n ** 1.2 for n in range(1, 7)) * env(d, .002, 5)


def whoosh(d=.4, lo=300, hi=4000, v=1.0, peak=.5):
    t = T(d)
    x = rng.standard_normal(len(t))
    o = np.zeros(len(t))
    c = 0.0
    k = np.interp(t, [0, d * peak, d], [lo, hi, lo]) / SR * 6.28
    b = filt(x, lo * .6, hi * 1.3)
    e = np.interp(t, [0, d * peak, d], [0, 1, 0]) ** 2
    return v * .8 * b * e


def squeal(d=.4, f=2300, v=1.0):
    t = T(d)
    p = 2 * math.pi * np.cumsum(f * (1 - .18 * t / d) * (1 + .012 * np.sin(2 * math.pi * 63 * t))) / SR
    return v * .22 * (np.sign(np.sin(p)) * .35 + np.sin(p) + .5 * np.sin(2.01 * p) + .5 * noise(d, 1500, 6000)) * np.clip(t / .02, 0, 1) * np.clip((d - t) / .12, 0, 1)


def metal(fs, d=.8, v=1.0, k=6.0):
    t = T(d)
    x = sum(np.sin(2 * math.pi * f * t + i) * np.exp(-t * k * (1 + .25 * i)) / (1 + .3 * i) for i, f in enumerate(fs))
    return v * .3 * (x + 1.2 * noise(d, 1500, 9000) * np.exp(-t * 60))


def clack(v=1.0, f=900):
    d = .12
    t = T(d)
    return v * .7 * (np.sin(2 * math.pi * f * t) * np.exp(-t * 55) + .7 * np.sin(2 * math.pi * f * 2.4 * t) * np.exp(-t * 80) + .5 * noise(d, 900, 6000) * np.exp(-t * 130))


def splash(v=1.0, d=.5):
    t = T(d)
    x = noise(d, 500, 5500) * np.exp(-t * 9) * .4
    for i in range(16):
        s, f = rng.uniform(0, d * .7), rng.uniform(500, 1700)
        q = .05
        y = np.sin(glide([(0, f), (q, f * 1.8)], q)) * env(q, .002, 40) * .22
        a = int(s * SR)
        x[a:a + len(y)] += y[:len(x) - a]
    return v * x


def ring_bell(d, v=1.0, f=2350, rate=26):
    t = T(d)
    am = .35 + .65 * np.abs(np.sin(math.pi * rate * t)) ** .5
    x = np.sin(2 * math.pi * f * t) + .7 * np.sin(2 * math.pi * f * 1.52 * t) + .4 * np.sin(2 * math.pi * f * 2.6 * t)
    return v * .17 * x * am * np.clip(t / .004, 0, 1) * np.clip((d - t) / .01, 0, 1)


def roar(d, v=1.0):
    t = T(d)
    return v * (.8 * noise(d, 40, 420) + .3 * noise(d, 400, 3000)) * (1 + .3 * np.sin(2 * math.pi * 23 * t)) * np.clip(t / .06, 0, 1) * np.clip((d - t) / .03, 0, 1)


def boom(v=1.0, d=.9):
    t = T(d)
    return v * (np.sin(glide([(0, 110), (.1, 48), (d, 34)], d)) * np.exp(-t * 5) + .6 * noise(d, 60, 1400) * np.exp(-t * 8))


def snore(d=1.4, v=1.0):
    """吸气呼噜，呼气吹哨。"""
    t = T(d)
    a = d * .5
    g = np.where(t < a, np.sin(math.pi * np.clip(t / a, 0, 1)), 0)
    saw = 2 * ((42 + 10 * t) * t % 1) - 1
    x = filt(saw * (.6 + .4 * rng.standard_normal(len(t))), 120, 900) * g
    h = np.where(t >= a, np.sin(math.pi * np.clip((t - a) / (d - a), 0, 1)), 0)
    p = glide([(0, 900), (a, 900), (d * .8, 1250), (d, 1050)], d)
    return v * (.9 * x + .10 * h * np.sin(p) + .05 * h * noise(d, 800, 3000))


def thud(v=1.0):
    d = .3
    t = T(d)
    return v * (np.sin(glide([(0, 170), (.08, 70), (d, 55)], d)) * np.exp(-t * 16) + .3 * noise(d, 200, 1500) * np.exp(-t * 50))


# ---------- 混音 ----------
class Mix:
    def __init__(self, d):
        self.n = int(d * SR)
        self.dry, self.wet, self.vo = (np.zeros((self.n + SR * 2, 2)) for _ in range(3))

    def put(self, x, t, g=1.0, pan=0.0, w=.15, bus="dry"):
        i = int(t * SR)
        if i >= self.n:
            return
        x = np.asarray(x)[:self.n + SR - i]
        lr = np.stack([x * math.cos((pan + 1) * math.pi / 4), x * math.sin((pan + 1) * math.pi / 4)], 1) * g * 1.2
        (self.vo if bus == "vo" else self.dry)[i:i + len(x)] += lr
        self.wet[i:i + len(x)] += lr * w

    def stop(self, t0, t1):
        """唱机急停：t0 之后的音乐越放越慢，t1 时停住。"""
        a, b = int(t0 * SR), int(t1 * SR)
        n = b - a
        u = np.arange(n) / n
        pos = a + n * (u - u * u / 2)
        for ch in range(2):
            self.dry[a:b, ch] = np.interp(pos, np.arange(self.n), self.dry[:self.n, ch]) * (1 - u ** 3)
            self.wet[a:b, ch] *= 1 - u
        self.dry[b:] = 0
        self.wet[b:] = 0

    def out(self, room=.5, size=.9):
        t = T(size)
        ir = np.stack([noise(size, 250, 7000) * np.exp(-t * 6 / size) for _ in range(2)], 1) * .03
        w = np.stack([fftconvolve(self.wet[:, c], ir[:, c])[:len(self.wet)] for c in range(2)], 1)
        x = (self.dry + room * w)
        # 说话时把别的压低
        e = np.abs(self.vo).max(1)
        k = int(.03 * SR)
        e = np.convolve(e, np.ones(k) / k, "same")
        duck = 1 - .62 * np.clip(e * 9, 0, 1)
        x = (x * duck[:, None] + self.vo)[:self.n]
        x = filt(x[:, 0], 28), filt(x[:, 1], 28)
        return master(np.stack(x, 1))


def lufs(x):
    y = np.stack([sosfilt(np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585],
                                    [1, -2, 1, 1, -1.99004745483398, .99007225036621]]), x[:, c]) for c in (0, 1)], 1)
    n, h = int(.4 * SR), int(.1 * SR)
    p = np.array([(y[i:i + n] ** 2).mean(0).sum() for i in range(0, len(y) - n, h)]) + 1e-12
    L = -.691 + 10 * np.log10(p)
    g = p[L > -70]
    r = -.691 + 10 * np.log10(g.mean()) - 10
    return -.691 + 10 * np.log10(p[(L > -70) & (L > r)].mean())


def master(x, target=-14.0):
    for _ in range(4):
        x = x * 10 ** ((target - lufs(x)) / 20)
        k = int(.004 * SR)
        pk = np.abs(x).max(1)
        g = np.minimum(1, .84 / np.maximum(pk, 1e-9))
        m = np.array([g[max(0, i - k):i + k].min() for i in range(0, len(g), 48)])
        g = np.interp(np.arange(len(g)), np.arange(len(m)) * 48, m)
        g = np.convolve(np.pad(g, k, mode="edge"), np.ones(k) / k, "same")[k:-k]
        x = np.clip(x * g[:, None], -.88, .88)
    f = int(.004 * SR)
    x[:f] *= np.linspace(0, 1, f)[:, None]
    x[-f:] *= np.linspace(1, 0, f)[:, None]
    return x


def voice(path, d=None, pitch=1.0):
    """读配音。pitch 直接改播放速度，连音高一起变。"""
    x, sr = sf.read(path)
    x = resample_poly(x, SR, sr)
    if pitch != 1.0:
        i = np.arange(0, len(x) - 1, pitch)
        x = np.interp(i, np.arange(len(x)), x)
    x = filt(x, 90)
    return x / np.abs(x).max() * .8


# ---------- 三首 ----------
def song_a(V):
    """同一段旋律，先是坏掉的蜂鸣器，再是跑调的玩具琴，最后整支乐队。"""
    m = Mix(9.0)
    tune = [79, 76, 79, 84, 83, 79, 81, 83]
    m.put(pop(300), 0.0, .8)
    for i in range(4):                                             # 第 1 次
        m.put(square(tune[i] - 12 + (0, -1, 1, 0)[i], .17), i * .2, 1.1)
    m.put(square(43, .22, 1.6), .68, 1.5)
    for i in range(4):                                             # 第 37 次
        m.put(square(tune[i], .16, wob=.05), .9 + i * .18, .8)
        m.put(thud(.7), .9 + i * .2, .8)
    m.put(square(42, .2, 1.6), 1.5, 1.5)
    for i in range(4):                                             # 第 512 次：方轮子颠一下响一声
        m.put(boing(150 + 25 * i, .3), 1.74 + i * .17, .9)
        m.put(box(tune[4 + i] + (0, .5, -.6, .3)[i]), 1.72 + i * .17, 1.0)
    m.put(square(41, .16, 1.6), 2.22, 1.5)
    b = .3
    ch = [(48, [67, 72, 76, 79]), (45, [69, 72, 76, 81]), (41, [69, 72, 77, 81]), (43, [67, 71, 74, 79])]
    mel = [(0, 79, .5), (.5, 76, .5), (1, 79, .5), (1.5, 84, 1), (2.5, 83, .5), (3, 81, .5), (3.5, 79, .5), (4, 81, 1), (5, 84, .5), (5.5, 88, 1), (6.5, 86, .5), (7, 84, .5), (7.5, 83, .5)]
    t0 = 2.4
    m.put(metal([5200, 7300, 9100, 11800], 1.2, .5, 3), t0, .5)
    for i in range(8):
        t = t0 + i * b
        r, c = ch[(i // 2) % 4]
        m.put(tuba(r - 0 if i % 2 == 0 else r - 5), t, 1.1, 0, 0)
        m.put(uke(c), t, .75, -.3)
        m.put(uke(c, up=True), t + b / 2, .5, -.3)
        m.put(kick(), t, .6, 0, 0)
        if i % 2:
            m.put(clap(), t, .8, .1)
        m.put(hat(), t + b / 2, .8, .4)
    for a, n, d in mel:
        m.put(whistle(n, d * b * .95), t0 + a * b, 1.0, .15, .4)
    m.stop(4.6, 4.95)
    m.put(squeal(.42), 4.58, 1.1)
    m.put(thud(), 4.94, .8)
    m.put(metal([2637, 5274, 7900], .5, .35, 9), 5.0, .5, .1)        # 车铃自己叮一声
    sea = noise(4.1, 200, 1400) * .035 * (1 + .6 * np.sin(2 * math.pi * T(4.1) / 2.6))
    m.put(sea, 4.9, 1, 0, 0)
    for s in (5.35, 5.5):                                          # 远处一声海鸥
        m.put(slide(1500, 1050, .12, .22), s, .5, .6, .8)
    m.put(slide(500, 380, .55, .10), 5.32, .8)                       # 转头时细细的吱呀
    m.put(voice(V + "/a1.wav"), 6.0, 1.15, 0, .05, "vo")
    m.put(voice(V + "/a2.wav"), 6.60, 1.25, 0, .05, "vo")
    m.put(whoosh(.24, 200, 2500), 7.38, 1.2)
    for i, t in enumerate((7.64, 8.06, 8.48)):
        m.put(whoosh(.36, 120, 1500), t - .08, 1.3 - .35 * i, 0, .2)
    m.put(brass([60, 67, 72, 76], .22), 7.42, 1.1, 0, .4)
    m.put(brass([65, 69, 72, 77, 81], .20), 7.66, 1.1, 0, .4)
    m.put(brass([67, 71, 74, 79, 83, 86], .75), 7.88, 1.25, 0, .5)
    m.put(kick(), 7.42, .8), m.put(kick(), 7.66, .8), m.put(kick(), 7.88, 1)
    m.put(metal([430, 1130, 1790, 2570, 3650], .5, 1.0, 7), 8.42, 1.2, .1, .3)
    m.put(thud(1.2), 8.42, 1)
    m.put(metal([610, 1390, 2110], .3, .6, 12), 8.55, .8, .1)
    m.put(metal([2637, 5274, 7900], .7, .7, 5), 8.68, .9, .2, .4)
    return m.out()


def song_b(V):
    """蹑手蹑脚的拨弦，追逐时换冲浪吉他，漏勺出现时只剩一个低音。"""
    m = Mix(9.0)
    for i, (n, d) in enumerate([(76, .16), (79, .16), (77, .12), (74, .2)]):
        m.put(whistle(n, d, .8), .02 + i * .15, .8, 0, .3)
    bub = [(rng.uniform(0, 9), rng.uniform(180, 520)) for _ in range(60)]
    for t, f in bub:
        m.put(np.sin(glide([(0, f), (.06, f * 1.9)], .06)) * env(.06, .004, 20) * .10, t, 1, rng.uniform(-.7, .7), .2)
    for i, n in enumerate([45, 46, 47, 48]):
        m.put(pizz(n, 1), .62 + i * .11, 1.0)
    m.put(whoosh(.3, 200, 1500), .35, .6)

    def snap(t, g=1.0):
        m.put(clack(1, 820), t, g, -.15), m.put(clack(.8, 1080), t + .012, g, .15), m.put(thud(.6), t, g)
    snap(1.12)
    m.put(slide(300, 520, .22, .5), 1.14, 1)
    m.put(pop(380), 1.36, 1.3), m.put(slide(420, 1900, .3), 1.37, 1.0, .2, .3)
    m.put(splash(.6), 1.4, .7)
    b = .185
    riff = [57, 57, 60, 57, 63, 62, 60, 57, 55, 55, 57]
    for i in range(11):                                            # 追逐
        t = 1.75 + i * b
        m.put(twang(riff[i], b * .95), t, .75, -.2, .35)
        m.put(twang(riff[i] - 12, b * .95), t, .6, .1, .1)
        if i % 2 == 0:
            m.put(kick(), t, .8, 0, 0)
        else:
            m.put(snare(), t, .8)
        m.put(hat(), t, .7, .4), m.put(hat(.6), t + b / 2, .7, .4)
    for i, h in enumerate((2.05, 2.5, 2.92, 3.3)):
        snap(h + .02, 1.1)
        m.put(splash(.8), h, 1.0, (-.4, .4)[i % 2])
        m.put(whoosh(.2, 500, 3500), h - .17, .7)
    m.put(slide(500, 1300, .25, .6), 2.4, 1), m.put(slide(1300, 600, .2, .6), 2.66, 1)
    m.put(whoosh(.35, 300, 3000), 3.68, .9)
    snap(3.98, 1.4)
    m.put(boom(.5, .5), 3.98, .8)
    sq = T(.5)
    m.put(slide(700, 1150, .5, .5) * (.6 + .4 * np.sign(np.sin(2 * math.pi * 21 * sq))), 4.02, 1)
    m.put(pop(300), 4.52, 1.5), m.put(slide(380, 2300, .46), 4.53, 1.0, 0, .4)
    m.put(slide(1800, 300, .17, .7), 5.0, 1)
    m.put(boing(105, .6), 5.18, 1.3), m.put(splash(.4), 5.19, .7)
    for i, (n, t) in enumerate([(45, 5.42), (52, 5.62), (48, 5.82), (52, 6.02), (45, 6.22), (57, 6.42)]):    # 得瑟
        m.put(pizz(n, 1), t, .9)
        m.put(pizz(n + 19, .6), t + .1, .6, .3)
        m.put(hat(.7), t + .1, .8)
    m.put(voice(V + "/b.wav", pitch=1.12), 5.48, 1.2, 0, .1, "vo")
    d = 1.75
    t = T(d)
    m.put(.5 * sum(np.sin(2 * math.pi * hz(33) * n * t) / n ** 1.2 for n in range(1, 6)) * (t / d) ** 1.5 * np.clip((d - t) / .02, 0, 1), 6.58, .9, 0, .4)
    m.put(whoosh(1.4, 100, 700, .5, .7), 6.6, .8)
    for i in range(9):
        f = 700 + 90 * (i * 5 % 7)
        m.put(np.sin(glide([(0, f), (.05, f * 1.7)], .05)) * env(.05, .002, 30) * .5, 6.85 + i * .15 + .03 * (i % 3), .7, (-.4, .3, .1)[i % 3], .8)
    m.put(metal([1870, 2990, 4410, 6100], 1.0, .5, 4), 7.98, .8, .1, .6)
    m.put(slide(900, 620, .16, .35), 7.62, .9)                       # 咕咚
    m.put(whoosh(.3, 400, 5000, 1.2), 8.2, 1.3)
    m.put(slide(500, 2600, .22, .8), 8.25, .9)
    m.put(boing(170, .35), 8.55, .8), m.put(splash(.4), 8.56, .6)
    for i in range(6):
        m.put(clack(.3 - .04 * i, 520), 8.62 + .055 * i, .9)
    m.put(pizz(57, 1), 8.72, 1), m.put(pizz(45, 1.2), 8.86, 1.1)
    return m.out()


def song_c(V):
    """八音盒摇篮曲一直不停，外面闹成什么样都不停。"""
    m = Mix(9.0)
    lull = [(0, 76), (.35, 79), (.7, 74), (1.05, 72), (1.4, 76), (1.75, 81), (2.1, 79), (2.45, 74), (2.8, 72), (3.15, 69), (3.5, 71), (3.85, 74)]
    for a, n in lull:
        m.put(box(n), a, .55 if a < 1.6 else .4, .1, .5)
    m.put(snore(1.0), 0.0, .9)
    r = ring_bell(1.05, 1.2)
    m.put(r, 0.0, .85, .35, .2)
    m.put(whoosh(.2, 300, 2500), .87, .9, .3)
    m.put(clack(1.2, 500), 1.05, 1.3, .3), m.put(thud(1.4), 1.05, 1.2, .2)
    m.put(metal([1500, 2320, 3710], .35, .7, 13), 1.06, .9, .3), m.put(boing(240, .35), 1.12, .7, .3)
    m.put(whoosh(.5, 200, 2200, .8, .8), 1.45, .9)
    for i in range(150):                                           # 闹钟瀑布
        t = 1.95 + 1.55 * rng.beta(1.6, 2.0)
        f = rng.uniform(900, 2600)
        m.put(metal([f, f * 1.53, f * 2.61], .22, rng.uniform(.25, .7), 16), t, .42, rng.uniform(-.8, .8), .2)
        if i % 3 == 0:
            m.put(thud(rng.uniform(.3, .8)), t, .5, rng.uniform(-.6, .6))
    for i in range(9):
        t = 2.0 + i * .13
        m.put(ring_bell(3.75 - t, .5, rng.uniform(1700, 3300), rng.uniform(20, 32)), t, .34 * (1 if t < 3 else .8), rng.uniform(-.7, .7), .2)
    m.put(pop(260), 3.08, 1.1)
    for i in range(4):
        m.put(clack(1.3, 380 + 60 * i), 3.85 + i * .09, 1.2, (-.5, .5, -.3, .3)[i]), m.put(thud(.8), 3.85 + i * .09, 1)
    m.put(roar(1.25, 1.3) * np.linspace(.6, 1.1, int(1.25 * SR)), 4.25, 1.0, 0, .2)
    m.put(boom(1.2), 4.27, 1)
    m.put(boom(1.5), 4.72, 1.2)
    for i in range(14):
        m.put(clack(rng.uniform(.4, 1), rng.uniform(250, 900)), 4.73 + rng.uniform(0, .35), .9, rng.uniform(-.8, .8))
    m.put(slide(200, 1500, .8, .6), 4.68, .8, 0, .3)
    # 5.5 秒进太空：一刀切静
    i = int(5.5 * SR)
    m.dry[i:] = 0
    m.wet[i:] = 0
    m.put(snore(1.0, .7), 5.62, .6, 0, .6)
    for a, n in ((5.7, 76), (6.05, 79), (7.05, 74), (8.3, 72), (8.65, 76)):
        m.put(box(n, .8, 2.0), a, .5, .1, 1.2)
    q = filt(ring_bell(3.4, 1.0, 2350), None, 380) * np.interp(T(3.4), [0, 1.6, 3.4], [.4, 1, .3])          # 真空里闷闷的铃声
    m.put(q, 5.55, .8, .4, .4)
    m.put(voice(V + "/c1.wav"), 6.32, 1.0, 0, .35, "vo")
    m.put(voice(V + "/c2.wav"), 7.32, 1.0, 0, .35, "vo")
    m.put(snore(.75, .6), 8.25, .6, 0, .6)
    return m.out(.7, 1.6)


if __name__ == "__main__":
    x = {"a": song_a, "b": song_b, "c": song_c}[sys.argv[1]](sys.argv[3] if len(sys.argv) > 3 else ".")
    sf.write(sys.argv[2], x, SR, subtype="PCM_16")
    print(sys.argv[1], len(x) / SR, "秒", round(lufs(x), 1), "LUFS，峰值", round(20 * math.log10(np.abs(x).max()), 1))
