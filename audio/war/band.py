"""《永不过时》乐队：失真吉他（弦模型 → 过载 → 箱体）、贝斯、鼓组、芯片音源与合成主音。全部由算法合成，不用采样。"""
import os, sys
os.environ.setdefault('FRAMES', '1760'); sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from functools import lru_cache
from dsp import *
nrm = lambda x, a=1.0: (x * (a / (np.abs(x).max() + 1e-9))).astype(np.float32)
R = lambda s: np.random.default_rng(s)
def bandn(n, lo, hi, r, o=2): x = signal.sosfilt(signal.butter(o, [lo, min(hi, 21000)], 'bp', fs=SR, output='sos'), r.standard_normal(n + 2000))[2000:]; return (x * .2 / (np.sqrt((x ** 2).mean()) + 1e-9)).astype(np.float32)

# ───── 吉他：Karplus–Strong 弦，三抽头回路同时管音准与衰减 ─────
@lru_cache(maxsize=4000)
def pluck(m, mute, seed):
    f = hz(m); d = .42 if mute else 3.4; n = int(d * SR); P = SR / f; b = .5 if mute else .32; k = int(P - b); fr = P - b - k; g = 10 ** (-3 / (f * (.26 if mute else 5.5))); r = R(seed * 977 + int(m) * 13 + mute)
    x = np.zeros(n); e = r.standard_normal(int(P) + 1); e = signal.lfilter([1], [1, -(.55 if mute else .15)], e); q = max(1, int(P * .13)); e = e - np.concatenate([np.zeros(q), e[:-q]]) * .9; x[:len(e)] = e / np.abs(e).max()
    a = np.zeros(k + 3); a[0] = 1; a[k] = -g * (1 - fr) * (1 - b); a[k + 1] = -g * (fr * (1 - b) + (1 - fr) * b); a[k + 2] = -g * fr * b
    return nrm(signal.lfilter([1], a, x))
class Guitar:
    def __init__(s): s.n = []
    def note(s, b, d, m, mute=False, v=1.0): s.n.append((T(b), T(d), nn(m), mute, v)); return s
    def riff(s, b, pat, tr=0, v=1.0):  # 'D2m:.5 F2:.5'：m = 闷音
        for it in pat.split():
            p, d = it.split(':'); d = float(d)
            if p != '-': mu = p.endswith('m'); s.note(b, d, nn(p.rstrip('m')) + tr, mu, v)
            b += d
        return s
    def render(s):
        out = buf()
        for k, (p, det, amp) in enumerate(((-.95, -.04, 1), (.95, .05, 1), (-.62, .07, .62), (.62, -.06, .62))):
            x = np.zeros(N, np.float32); g = np.zeros(N, np.float32); r = R(40 + k)
            for i, (t, d, m, mu, v) in enumerate(s.n):
                t = max(0, t + r.normal(0, .0028)); j = int(t * SR); L = min(int((d - .012) * SR), int((.30 if mu else 3.3) * SR), N - j)
                if L < 200: continue
                y = sum(pluck(m + o + det, mu, (i * 7 + k * 3 + q) % 5)[:L] * w for q, (o, w) in enumerate(((0, 1), (7, .8)) if mu else ((0, 1), (7, .85), (12, .6)))); w = np.ones(L, np.float32); w[-240:] = np.linspace(1, 0, 240)
                x[j:j + L] += y * w * v * (.95 if mu else .85); g[j:j + L] = np.maximum(g[j:j + L], w)
            x = flt(x, 'hp', 95); x = flt(np.tanh(x * 9 + .12), 'hp', 60); x = eq(x, ('lp', 6800, .7), ('pk', 700, .8, 2)); x = np.tanh(x * 3.2)                     # 两级过载
            x = eq(x, ('hp', 78, .8), ('pk', 118, 1.1, 3.5), ('pk', 420, 1.0, -4.5), ('pk', 2300, 1.1, 4), ('pk', 3600, 1.6, 2.5), ('lp', 5200, .75), ('lp', 6800, .7))   # 箱体
            out += pan((x * flt(g, 'lp', 220)).astype(np.float32), p) * amp * .30
        return out

class Bass:
    def __init__(s): s.n = []
    def note(s, b, d, m, v=1.0): s.n.append((T(b), T(d), nn(m), v)); return s
    def render(s):
        x = np.zeros(N, np.float32); r = R(9)
        for t, d, m, v in s.n:
            n = int(d * SR); f = hz(m); u = np.arange(n) / SR; j = int(t * SR); n = min(n, N - j)
            if n < 300: continue
            u = u[:n]; y = saw(f, n, .1) * .6 + saw(f * 1.004, n, .6) * .4; y = sweep(y, 'lp', 240 + 1500 * np.exp(-u / .09), 1.1); k = np.clip((f - 34) / 22, .30, 1); y = np.tanh(y * 3) * .60 + np.sin(2 * np.pi * f * u) * .70 * k + np.sin(4 * np.pi * f * u) * .62 * (1.15 - k); x[j:j + n] += fade(y * np.exp(-u / 1.6), .003, .025).astype(np.float32) * v
        return pan(eq(x, ('hp', 30, .8), ('pk', 900, .9, 3)), 0) * .42

# ───── 鼓组 ─────
@lru_cache(None)
def drum(k, s=0):
    r = R(300 + s + sum(map(ord, k)) * 7)
    if k == 'k': t = tt(.55); n = len(t); return nrm(sat(np.sin(2 * np.pi * np.cumsum(46 + 145 * np.exp(-t / .020)) / SR) * np.exp(-t / .13) * 1.25 + bandn(n, 1800, 7500, r) * np.exp(-t / .0045) * 3.4 + bandn(n, 90, 420, r) * np.exp(-t / .03) * 1.0, 1.8))
    if k == 's': t = tt(.50); n = len(t); g = np.where(t < .17, np.exp(-t / .20), np.exp(-.17 / .20) * np.exp(-(t - .17) / .022)); return nrm(sat(np.sin(2 * np.pi * np.cumsum(188 + 95 * np.exp(-t / .012)) / SR) * np.exp(-t / .07) * 1.1 + np.sin(2 * np.pi * 331 * t) * np.exp(-t / .045) * .45 + bandn(n, 1100, 9500, r) * g * 2.3, 1.6))
    if k == 'h': t = tt(.09); return nrm(bandn(len(t), 7500, 16000, r, 3) * np.exp(-t / .016))
    if k == 'o': t = tt(.34); return nrm(bandn(len(t), 6500, 16000, r, 3) * np.exp(-t / .10))
    if k in ('t1', 't2', 't3'): f = {'t1': 150, 't2': 112, 't3': 80}[k]; t = tt(.7); n = len(t); return nrm(sat(np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * np.exp(-t / .018))) / SR) * np.exp(-t / .17) + bandn(n, 400, 5000, r) * np.exp(-t / .012) * 1.7, 1.5))
    if k == 'c': t = tt(2.8); n = len(t); return nrm(np.stack([bandn(n, 2400, 16000, r, 2) * (np.exp(-t / .55) + .7 * np.exp(-t / .03)) + bandn(n, 900, 3500, r) * np.exp(-t / .22) * .5 for _ in range(2)], 1))
    if k == 'a':  # 铁砧
        t = tt(.9); o = sum(a * np.exp(-t / q) * np.sin(2 * np.pi * f * t + r.random() * 6) for f, q, a in ((612, .10, 1), (1187, .16, .9), (1933, .22, .8), (2871, .20, .6), (4120, .15, .5), (5630, .10, .4))); return nrm(o + bandn(len(t), 2000, 9000, r) * np.exp(-t / .004) * 3)
    if k == 'b':  # 重踏：整支队伍落脚
        t = tt(.8); n = len(t); o = sum(np.where(t > q, np.exp(-np.maximum(t - q, 0) / .035), 0) * a for q, a in zip(r.random(14) * .045, .4 + r.random(14))); return nrm(bandn(n, 60, 900, r) * o * 2 + np.sin(2 * np.pi * np.cumsum(38 + 50 * np.exp(-t / .03)) / SR) * np.exp(-t / .16) * 2.2 + bandn(n, 1500, 6000, r) * o * .35)
class Kit:
    PANS = dict(k=0, s=.04, h=.38, o=.42, t1=-.4, t2=.05, t3=.45, a=-.32, b=0)
    def __init__(s): s.n = []
    def hit(s, b, k, v=1.0): s.n.append((T(b), k, v)); return s
    def pat(s, b, e, pats, v=1.0, L=4):  # pats: {'k': '0 .5 2'}，每 L 拍循环
        while b < e - 1e-6:
            for k, p in pats.items(): [s.hit(b + float(x), k, v * (1 if float(x) % 1 == 0 else .8)) for x in p.split() if b + float(x) < e - 1e-6]
            b += L
        return s
    def fill(s, b, e, v0=.6, v1=1.0, seq='s s s s t1 t1 t2 t2 t2 t3 t3 t3'):
        q = seq.split(); n = int(round((e - b) * 4)); [s.hit(b + i / 4, q[int(i * len(q) / n)], v0 + (v1 - v0) * i / max(1, n - 1)) for i in range(n)]; return s
    def render(s):  # 三路：低鼓、军鼓与通鼓、镲与金属
        o = {'k': buf(), 's': buf(), 'c': buf()}
        for i, (t, k, v) in enumerate(s.n): x = drum(k, i % 3); q = 'k' if k in 'kb' else 's' if k in ('s', 't1', 't2', 't3') else 'c'; put(o[q], t, x, v * dict(h=.22, o=.26, c=.55, a=.30, b=.85).get(k, 1), s.PANS.get(k, 0))
        return o

# ───── 芯片音源：两路脉冲波、一路四级三角波、一路噪声，最后过一只小喇叭 ─────
class Chip:
    def __init__(s): s.n = []
    def note(s, b, d, m, ch='p', v=1.0): s.n.append((T(b), T(d), nn(m) if ch != 'n' else m, ch, v)); return s
    def line(s, b, items, ch='p', v=1.0, oct=0, leg=.92):
        for it in items.split():
            p, d = it.split(':'); d = float(d); (p != '-') and s.note(b, d * leg, nn(p) + 12 * oct, ch, v); b += d
        return s
    def arp(s, b, e, ps, v=.5, div=8):
        n = int(round((e - b) * div)); [s.note(b + i / div, .9 / div, ps[i % len(ps)], 'q', v) for i in range(n)]; return s
    def drums(s, b, e, v=1.0):
        while b < e - 1e-6: [s.note(b + x, .12, z, 'n', v * a) for x, z, a in ((0, 0, 1), (.5, 2, .35), (1, 1, .8), (1.5, 2, .35)) if b + x < e]; b += 2
        return s
    def render(s, crush=True):
        x = np.zeros(N, np.float32); r = R(77)
        for t, d, m, ch, v in s.n:
            j = int(t * SR); n = min(int(d * SR), N - j)
            if n < 60: continue
            u = np.arange(n) / SR
            if ch == 'n': y = {0: np.sign(np.sin(2 * np.pi * np.cumsum(55 + 260 * np.exp(-u / .014)) / SR)) * np.exp(-u / .05) * .8, 1: np.repeat(r.random(n // 5 + 1) * 2 - 1, 5)[:n] * np.exp(-u / .035), 2: np.repeat(r.random(n // 2 + 1) * 2 - 1, 2)[:n] * np.exp(-u / .010)}[m]
            elif ch == 't': p = (hz(m) * u) % 1; y = np.round((np.abs(p * 2 - 1) * 2 - 1) * 7.5) / 7.5 * 1.1
            else: f = hz(m) * (1 + (.006 * np.sin(2 * np.pi * 6.2 * u) * np.clip((u - .16) / .1, 0, 1) if ch == 'p' else 0)); w = .25 if ch == 'p' else .5 if ch == 'q' else .125; y = (saw(f, n, 0) - saw(f, n, w)) * (.42 if ch != 'q' else .30) * (.55 + .45 * np.exp(-u / .10))
            x[j:j + n] += fade(y.astype(np.float32), .001, .004) * v
        if crush: h = 3; x = np.repeat(flt(x, 'lp', 6500)[::h], h)[:N]; x = np.round(np.clip(x * .5, -1, 1) * 40) / 40 * 2; x = np.concatenate([x, np.zeros(N - len(x))]) if len(x) < N else x
        return x.astype(np.float32)

class Lead:  # 失谐锯齿主音，带滤波包络与滑音
    def __init__(s, voices=5, det=14, cut=3800, wid=.8, glide=.0): s.__dict__.update(locals()); s.n = []
    def note(s, b, d, m, v=1.0): s.n.append((T(b), T(d), nn(m), v)); return s
    def line(s, b, items, v=1.0, oct=0, leg=.98):
        for it in items.split():
            p, d = it.split(':'); d = float(d); (p != '-') and s.note(b, d * leg, nn(p) + 12 * oct, v); b += d
        return s
    def render(s):
        out = buf(); r = R(55); last = None
        for t, d, m, v in s.n:
            j = int(t * SR); n = min(int((d + .10) * SR), N - j)
            if n < 200: continue
            u = np.arange(n) / SR; f = hz(m) * (1 + .004 * np.sin(2 * np.pi * 5.4 * u) * np.clip((u - .2) / .25, 0, 1)); f = f * (hz(last) / hz(m)) ** np.exp(-u / s.glide) if s.glide and last else f; last = m; y = np.zeros((n, 2), np.float32)
            for k in range(s.voices): c = (k / max(1, s.voices - 1) * 2 - 1); y += pan(saw(f * 2 ** (c * s.det / 1200), n, r.random()), c * s.wid) / s.voices
            y = sweep(y, 'lp', np.minimum(hz(m) * 2 + s.cut * (.35 + .65 * np.exp(-u / .28)), 15000), .9, 2); put(out, t, y * (np.minimum(u / .006, 1) * np.where(u < d, 1, np.exp(-(u - d) / .03)))[:, None], v * .5)
        return out
