"""《万灯长明》音效。全部由振荡器、噪声与模态共振合成，不用采样；时刻取自画面（events.json 与镜头代码）。
python3 sfx.py [组名...]  并行合成并写入 out/sfx/<组>.npy（三条总线：干声、厅堂送量、天空送量）。增益单位一律为 dB。"""
import json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
from dsp import *
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'out', 'sfx'); E = json.load(open(os.path.join(HERE, 'events.json')))
AT = {s[0].split('-')[0]: s[1] / FPS for s in E['shots']}; G = {}
def group(f): G[f.__name__] = f; return f
CUTS = (43.215, 72.917, 83.952)  # 声音在这三处被一刀切断：玻璃碎裂、冲锋前一瞬、贯穿之后
class Bus:
    def __init__(s): s.d, s.h, s.k = buf(), buf(), buf()
    def put(s, t, x, g=0.0, p=0.0, h=None, k=None, dry=1):  # h / k：送往厅堂 / 天空混响的相对电平
        x = (pan(x, p) if x.ndim == 1 else x) * db(g)
        for c in CUTS:
            if t < c - .004 < t + len(x) / SR: i = int((c - t) * SR); x[i:] *= np.exp(-np.arange(len(x) - i) / SR / .012).astype(np.float32)[:, None]
        if dry: put(s.d, t, x)
        if h is not None: put(s.h, t, x, db(h))
        if k is not None: put(s.k, t, x, db(k))
        return s

# ───── 基本发声体（峰值归一）─────
nrm = lambda x, a=1.0: (x * (a / (np.abs(x).max() + 1e-9))).astype(np.float32)
unit = lambda x, a=.2: (x * (a / (np.sqrt((x ** 2).mean()) + 1e-9))).astype(np.float32)
def band(n, lo, hi, r, o=2): return unit(signal.sosfilt(signal.butter(o, [lo, min(hi, 21000)], 'bp', fs=SR, output='sos'), r.standard_normal(n + 2000))[2000:])
def slow(n, f, r, a=1.0):  # 平滑随机起伏，-1..1
    k = int(n / SR * f) + 4; return (np.interp(np.arange(n) / SR * f, np.arange(k), r.random(k) * 2 - 1) * a).astype(np.float32)
def modal(fs, ds, gs, d, r, strike=.0012):  # 固体的敲击声：一组各自衰减的泛音
    t = tt(d); o = np.zeros(len(t), np.float32)
    for f, q, g in zip(fs, ds, gs):
        if f < SR * .45: o += (g * np.exp(-6.9 * t / q) * np.sin(2 * np.pi * f * t + r.random() * 6.283)).astype(np.float32)
    k = max(2, int(strike * SR)); o[:k] *= np.linspace(0, 1, k); return o
def pts(n, *p): x, y = zip(*p); return np.interp(np.arange(n) / SR, x, y).astype(np.float32)
def curve(*p): x, y = zip(*p); return db(np.interp(np.arange(N) / SR, x, y)).astype(np.float32)  # 全片尺度的 dB 包络
def clunk(z, r):  # 闸刀：合闸、箱体、锁扣回弹
    t = tt(1.1); n = len(t); body = np.sin(2 * np.pi * np.cumsum(43 + 95 * np.exp(-t / .022)) / SR) * np.exp(-t / (.09 + .09 * z)); box = modal([132, 208, 291, 417, 563, 745], [.30, .25, .22, .18, .14, .11], [1, .8, .7, .5, .4, .3], 1.1, r)
    m = lambda g: modal(np.array([980, 1430, 2110, 2870, 3890, 5230, 6740]) * (1 + r.random(7) * .04), .06 + r.random(7) * .32, g * np.array([1, .9, .7, .6, .5, .35, .25]), 1.1, r); c = band(n, 1500, 9000, r) * np.exp(-t / .004)
    x = body * 1.5 * z + box * .42 + m(.16) + c * 1.4; j = int(.043 * SR); x[j:] += (m(.10) + c * .7 + box * .12)[:n - j]; return nrm(fade(sat(x, 1.5), 0, .1))
def powerdown(f, d, r): t = tt(d); g = f * np.exp(-t / (d * .45)) + 18; return nrm(sweep(saw(g) + .5 * saw(g * 2.01), 'lp', 200 + 1500 * np.exp(-t / (d * .3))) * np.exp(-t / (d * .32)))
def arc(d, r):  # 电弧
    t = tt(d); n = len(t); g = (np.repeat(r.random(n // 160 + 1), 160)[:n] > .45) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 50 * t))); return nrm((band(n, 1800, 12000, r) + flt(saw(100, n), 'hp', 900) * .3) * flt(g.astype(np.float32), 'lp', 2500) * np.exp(-t / (d * .4)))
def formant(f, b=1.0): return sum(g * np.exp(-(np.log2(f / F) / w) ** 2) for F, g, w in ((115, 1.0, .95), (390, .85, .48), (860, .50 * b, .42), (1850, .24 * b, .52), (3300, .09 * b, .55))) + .004
def horn(f, d, r, grunt=0., bright=1., vib=0., att=.045, rel=.11, rough=.10, ring=0., chirp=-.05):  # 雾笛：泛音 × 共振峰；尾声可带一声下坠
    n = int((d + rel * 7) * SR); t = np.arange(n) / SR; e = (1 - np.exp(-t / att)) * np.where(t < d, 1, np.exp(-(t - d) / rel)); fall = np.clip((t - d + .03) / .30, 0, 1)
    p = f * (1 + chirp * np.exp(-t / (att * 1.3))) * (1 - grunt * fall ** 1.2) * (1 + vib * np.sin(2 * np.pi * 5.1 * t + r.random() * 6)) * (1 + slow(n, 7, r, .0018)); ph = 2 * np.pi * np.cumsum(p) / SR; o = np.zeros(n)
    for k in range(1, int(min(44, 6800 / f)) + 1): o += formant(f * k, bright) * (.25 if k % 5 == 0 else 1) * e ** (1 + .06 * k) * np.sin(k * ph + r.random() * 6.283)
    o *= 1 + flt(r.standard_normal(n).astype(np.float32), 'lp', 38) * rough * 6
    if ring: o = o * (1 - ring) + o * ring * 1.6 * np.sin(2 * np.pi * f * 1.414 * t)
    return nrm(sat(nrm(o) + band(n, 500, 3600, r) * .16 * e, 1.5))
def pulse(f, n, ph=0): return saw(f, n, ph) - saw(f, n, ph + .4)  # 占空比 40% 的脉冲波：第 5、10 次谐波为零，低音不会把小调染成大调
def pair(f, d, r, **k): a, b, c = horn(f, d, r, **k), horn(f * 1.4983, d, r, **k), horn(f * 2.003, d, r, **k); return nrm(a + b * .72 + c * .34)
def whoosh(d, pk, f0, f1, r, q=.8, p0=-1., p1=1., c=2.4):  # 掠过：pk 为最近点
    t = tt(d); n = len(t); u = t / d; a = np.where(u < pk, (u / pk) ** c, ((1 - u) / (1 - pk)) ** (c * .8)); f = f0 + (f1 - f0) * np.exp(-((u - pk) / .20) ** 2); x = nrm(sweep(unit(pink(n, r)), 'bp', f, q, n=2) * a); s = 1 / (1 + np.exp(-(u - pk) * 11)); return pan(x, p0 + (p1 - p0) * s)
def riser(d, r, f0=250, f1=7500, root='D3', tone=.5):  # 上行：噪声、滑音与越来越快的颤动，戛然而止
    t = tt(d); n = len(t); u = t / d; g = hz(root) * 2 ** (u ** 1.6 * 1.0); o = np.stack([sweep(band(n, 120, 15000, r), 'bp', f0 * (f1 / f0) ** u, .9) * 2.2 + tone * sweep(sum(saw(g * (1 + .004 * (j - 1.5) * (1 if c else -1)), ph=r.random()) for j in range(4)) * .25, 'lp', 300 * 14 ** u) for c in range(2)], 1); tr = 1 - .45 * u * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(4 + 14 * u) / SR)); return nrm(fade(o * (u ** 2.6 * tr)[:, None], 0, .012))
def boom(z, r, f0=108, f1=31, d=2.6, hit=1.):  # 低频重击
    t = tt(d); n = len(t); s = np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / .055)) / SR) * np.exp(-t / (.20 + .34 * z)); x = s * 1.15 + band(n, 55, 420, r) * np.exp(-t / .07) * 2.2 * min(1, hit + .25) + band(n, 900, 7500, r) * np.exp(-t / .016) * 1.8 * hit + unit(flt(brown(n, r), 'lp', 170)) * np.exp(-t / (.35 + .5 * z)) * 1.2; return nrm(fade(sat(x, 1.7), 0, .3))
def braam(ms, d, r, bite=1.):  # 蚀的巨响：成堆失谐锯齿穿过一个张开又合上的滤波器
    t = tt(d); n = len(t); o = np.zeros((n, 2), np.float32); fc = 130 + 2500 * bite * np.exp(-t / .20) + 850 * np.exp(-t / (d * .38))
    for i, m in enumerate(ms):
        for j in range(4): o += pan(saw(hz(m) * 2 ** ((r.random() - .5) * 26 / 1200) * (1 - .035 * np.exp(-t / .05)), n, r.random()), (j / 1.5 - 1) * .8) * (.85 ** i)
    o = sweep(sat(nrm(o), 2.4), 'lp', fc, .9, 2) * (np.minimum(t / .018, 1) * np.exp(-t / (d * .42)))[:, None]; s = np.sin(2 * np.pi * hz(ms[0]) * t) * np.exp(-t / (d * .35)); return nrm(fade(nrm(o) + pan(s.astype(np.float32), 0) * .7, 0, .4))
def thunder(r, near=.6, d=3.2):
    t = tt(d); n = len(t); a = np.zeros(n)
    for i in range(9): q = r.random() ** 1.8 * d * .55; a += np.where(t > q, np.exp(-(t - q) / (.10 + r.random() * .5)) * (.35 + r.random()), 0) * np.exp(-q * .9)
    x = unit(sweep(brown(n, r) + .3 * unit(pink(n, r)), 'lp', 90 + 1100 * near * np.exp(-t / .35))) * a; c = np.zeros(n)
    for i in range(12): q = int(r.random() ** 2 * .16 * SR); c[q:] += np.exp(-np.arange(n - q) / SR / .012) * r.random()
    return nrm(fade(np.stack([x, np.roll(x, 380)], 1) + (band(n, 700, 9000, r) * c * near)[:, None], .002, .5))
def flutter(d, f, r, lo=350, hi=1700):  # 一只掠过的蛾
    t = tt(d); n = len(t); return nrm(band(n, lo, hi, r) * np.abs(np.sin(np.pi * np.cumsum(f * (1 + slow(n, 6, r, .12))) / SR)) ** 3 * np.exp(-((t / d - .5) / .22) ** 2))
def chitter(d, r): t = tt(d); n = len(t); return nrm(band(n, 3800, 8200, r, 3) * (np.sin(2 * np.pi * (52 + r.random() * 40) * t) > .55) * np.sin(np.pi * t / d) ** .7)
def shot(r, z=1.):  # 高炮单发
    t = tt(.34); n = len(t); return nrm(sat(np.sin(2 * np.pi * np.cumsum(48 + 150 * np.exp(-t / .012)) / SR) * np.exp(-t / .045) * 1.5 + band(n, 250, 2600, r) * np.exp(-t / .022) * 3.2 + band(n, 2500, 12000, r) * np.exp(-t / .006) * 3 * z + modal([610, 1130, 1870, 2950], [.12, .10, .08, .06], [.22, .18, .14, .10], .34, r), 2.0))
def blast(r, z=1., far=0., d=2.6):  # 爆炸：far 越大越闷
    t = tt(d); n = len(t); x = np.sin(2 * np.pi * np.cumsum(30 + 70 * np.exp(-t / .07)) / SR) * np.exp(-t / (.18 + .22 * z)) * 1.3 + unit(sweep(unit(pink(n, r)), 'lp', 240 + 7000 * np.exp(-t / .07) + 900 * np.exp(-t / .5))) * np.exp(-t / (.12 + .30 * z)) * 3.4; k = (r.random(n) > 1 - 60 / SR) * r.random(n) * np.exp(-t / .6); x += signal.fftconvolve(k, band(1400, 700, 6000, r) * np.exp(-np.arange(1400) / 260))[:n] * 1.6
    return nrm(fade(flt(sat(x, 1.9), 'lp', 12000 * (1 - far) + 420), 0, .4))
def shards(r, k=130, d=2.6, tau=.24, lo=1700, hi=9800):  # 碎玻璃雨
    o = np.zeros((int(d * SR), 2), np.float32)
    for i in range(k): q = r.exponential(tau) if i > 26 else r.random() * .02; f = lo * (hi / lo) ** r.random(); x = modal([f, f * (1.45 + r.random() * .2), f * (2.2 + r.random() * .5)], [.05 + r.random() ** 2 * .62] * 3, [1, .5, .3], .7, r, .0003); put(o, min(q, d - .1), pan(x, r.random() * 1.8 - .9), (.35 + r.random()) * np.exp(-q * 1.6))
    n = len(o); t = np.arange(n) / SR; return nrm(nrm(o) + (band(n, 1800, 15000, r) * np.exp(-t / .035) * 2.4 + band(n, 180, 900, r) * np.exp(-t / .03) * 2.4)[:, None])
def icecrack(r, z=1.): t = tt(.9); n = len(t); f = (240 + r.random() * 160) + (3800 + r.random() * 2600) * np.exp(-t / (.010 + .012 * r.random())); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .050) + band(n, 1200, 11000, r) * np.exp(-t / .005) * 3 + modal([171, 262, 418, 690], [.5, .4, .3, .2], [.5, .4, .3, .2], .9, r) * z; return nrm(x)  # 冰面开裂的下行啁啾
def ping(f, r, d=1.1, b=1.): return nrm(modal([f, f * 2.756, f * 5.404, f * 8.93], [d, d * .42, d * .20, d * .1], [1, .42 * b, .22 * b, .10 * b], d, r, .0006))
def gong(v, r, d=7.0):
    k = 60; fs = 58 * (2600 / 58) ** (np.sort(r.random(k))); t = tt(d); o = np.zeros(len(t), np.float32)
    for f in fs: a = 1 / (1 + f / 420) ** .75; o += (a * (1 - np.exp(-t / (.004 + .00022 * f))) * np.exp(-t / (1.9 / (1 + f / 900))) * np.sin(2 * np.pi * f * t + r.random() * 6.3)).astype(np.float32)
    return nrm(fade(o, 0, .8)) * v
def cymswell(d, r): t = tt(d + .02); n = len(t); u = np.minimum(t / d, 1); return nrm(fade(np.stack([sweep(band(n, 1800, 16000, r), 'hp', 6500 - 4300 * u) for _ in range(2)], 1) * (u ** 2.8)[:, None], 0, .02))
def tick(r, f=2100): return nrm(modal([f, f * 1.63, f * 2.71], [.030, .022, .014], [1, .6, .5], .06, r, .0003) + band(int(.06 * SR), 2500, 9000, r) * np.exp(-tt(.06) / .0022) * 1.5)
def groan(d, r, f=34, bend=.35):  # 船体呻吟：黏滑脉冲激励钢板
    n = int(d * SR); g = f * (1 + slow(n, 1.6, r, bend)) * (1 + slow(n, 13, r, .10)); s = np.diff(np.floor(np.cumsum(g) / SR), prepend=0) * (.5 + r.random(n) * .5); o = np.zeros(n)
    for q, a in ((96, 1.), (143, .9), (221, .85), (337, .8), (508, .6), (742, .42), (1120, .26), (1690, .14)): o += signal.sosfilt(sos('bp', q * (1 + r.random() * .05), 24), s) * a * 14
    return nrm(o * np.sin(np.pi * np.arange(n) / n) ** .6)
def link(r, z=1.): f = np.array([312, 505, 823, 1290, 1940, 2760, 3870, 5200]) * (.9 + r.random() * .25) * (1 + r.random(8) * .05); return nrm(modal(f, .10 + r.random(8) * .75 * z, [1, .9, .8, .7, .5, .4, .3, .2], 1.0, r, .0005) + band(int(1.0 * SR), 900, 8000, r) * np.exp(-tt(1.0) / .004) * 1.6 + np.sin(2 * np.pi * 74 * tt(1.0)) * np.exp(-tt(1.0) / .06) * .9 * z)
def flyby(r, d, x, v=640., f=62., dur=2.0, jet=1.):  # 掠过镜头的灯塔舰：多普勒、距离与声像
    t = tt(dur) - dur * .5; n = len(t); s = v * t; R = np.sqrt(d * d + s * s); dop = 1 / (1 + .55 * s / R); a = (d / R) ** 1.25; y = nrm(sweep(sum(saw(f * m * dop, ph=r.random()) for m in (1, 1.007, 2.01, 3.02)) * .25, 'lp', 260 + 2600 * a)) * .8 + unit(sweep(unit(pink(n, r)), 'lp', 260 + 9000 * a * a)) * 3.0 * jet; return pan(nrm(y * a), np.clip(x * (.25 + .75 * a) * 1.3, -1, 1))
def beamhum(d, f, r, bright=700):  # 光束的嗡鸣
    n = int(d * SR); o = np.stack([sum(saw(f * m * (1 + .003 * (r.random() - .5)) * (1 + slow(n, .8, r, .002)), n, r.random()) * g for m, g in ((1, 1), (1.5, .5), (2, .6), (3, .3))) for _ in range(2)], 1); return nrm(flt(o, 'lp', bright, .9, n=2))
def morse(t, s='.-.', u=.125):  # → [(起点, 时长)]
    o = []
    for c in s: d = u * (3 if c == '-' else 1); o.append((t, d)); t += d + u
    return o
D3, A3, F3, C4, D2, A2 = (hz(x) for x in ('D3', 'A3', 'F3', 'C4', 'D2', 'A2'))
VOICE = {1: dict(f=A3, bright=1.1, att=.030), 2: dict(f=D2, bright=.85, rough=.22, att=.050), 3: dict(f=F3, vib=.008, ring=.30, att=.035), 4: dict(f=C4, bright=1.4, chirp=-.12, att=.030)}  # 四家的雾笛：依次响起，正好叠成一个和弦
def voice(k, d, r, **o): q = {**VOICE[k], **o}; f = q.pop('f'); return pair(f, d, r, **q) if k in (1, 2) else horn(f, d, r, **q)

# ═════ 01 熄灯 ═════
@group
def city(B, r):
    CL = [3.333, 3.75, 4.167, 4.583, 5.0, 5.208, 5.417, 5.625, 5.833, 6.042, 6.25]
    for i, c in enumerate(CL):  # 城市的电流声一共十一层，每拉一次闸就少一层
        z = .45 + .55 * (i / 10) ** 1.5; p = [-.5, .6, -.2, .35, -.7, .1, .7, -.4, .5, -.15, 0][i]; t = tt(c + .02); n = len(t); f = [100, 50, 150, 100.6, 75, 200, 99.5, 149.6, 50.3, 125, 100][i]
        x = sum(np.sin(2 * np.pi * f * h * t + r.random() * 6.28) * h ** -1.05 for h in range(1, 10)) * (1 + slow(n, .7, r, .3)) + band(n, 300, 1700, r) * 1.6 * (1 + slow(n, 2.2, r, .5)); B.put(0, fade(nrm(x), 1.3, .012), -31, p, k=-9)
        B.put(c, powerdown(f * 2.2, .8, r), -25 + 6 * z, p, k=-3); B.put(c, clunk(z, r), -15 + 9 * z, p * .8, h=-9, k=-4)
    B.put(.55, whoosh(2.6, .43, 55, 260, r, p0=.6, p1=.1), -19, k=-4); B.put(1.667, boom(.7, r, 66, 27, 3.0, 0), -13, k=-6); B.put(6.25, boom(1, r, 84, 27, 1.2, .3), -7, k=-15)

# ═════ 02 灯塔点亮、雾笛、光束扫过镜头 ═════
@group
def lighthouse(B, r):
    for t, d, g in ((8.17, .10, -20), (8.25, .06, -24), (8.32, .12, -16), (8.43, .07, -21), (8.50, .10, -14), (8.60, .22, -9)): B.put(t, arc(d, r), g, .05, h=-12, k=-10)
    B.put(8.60, clunk(.8, r), -14, 0, h=-10, k=-8); n = int(3.2 * SR); t = tt(3.2); w = sum(np.sin(2 * np.pi * 100 * h * t) / h for h in (1, 2, 3, 5, 7)) * .5 + np.sin(2 * np.pi * 2380 * t) * .05; B.put(8.5, nrm(w * pts(n, (0, 0), (.25, 1), (2.8, .7), (3.2, 0))), -33, 0, k=-10)
    d = 2.24; x = nrm(pair(D2, d, r, grunt=.36, att=.07, rel=.14, rough=.16) + .30 * horn(D3, d, r, grunt=.36, att=.09, rel=.14)); B.put(8.625, x, -5.5, 0, h=-14, k=-5)
    for q, g, p, f in ((.74, -13, -.6, 1300), (1.43, -18, .65, 800), (2.31, -23, -.3, 500)): B.put(8.625 + q, flt(x, 'lp', f), g, p, k=-2)  # 云墙送回来的回声
    B.put(10.35, whoosh(1.75, .57, 160, 3000, r, p0=.9, p1=-.9), -9, k=-8); B.put(10.30, riser(1.36, r, 300, 8000), -13, k=-8); y = beamhum(1.5, D2, r, 900); B.put(10.4, y * pts(len(y), (0, 0), (.95, 1), (1.27, .4), (1.5, 0))[:, None], -15, k=-10)
    # 12 尾声：透镜重新亮起；13 呼叫：..--..
    y = nrm(sum(ping(hz(m), r, 2.2) * g for m, g in (('D5', 1), ('A5', .8), ('D6', .7), ('F#6', .4), ('A6', .5)))); m = int(.8 * SR); z = np.concatenate([(y[:m] * np.linspace(0, 1, m) ** 2)[::-1][::-1], y[m:]]); B.put(49.35, z, -19, 0, h=-6, k=-3); B.put(49.30, riser(.68, r, 200, 5200, 'D3', .3), -21, k=-6)
    y = beamhum(4.4, D2, r, 520); B.put(49.5, y * pts(len(y), (0, 0), (.45, 1), (.9, .35), (4.4, 0))[:, None], -22, k=-10)
    for t, d in morse(50.55, '..--..'):
        x = pair(D3, d - .012, r, att=.016, rel=.05, bright=1.1); B.put(t, x, -9, .03, h=-12, k=-2); B.put(t, tick(r, 1500), -24, .03, k=-10); B.put(t + d, tick(r, 1100), -28, .03, k=-10); B.put(t + .62, flt(x, 'lp', 900), -21, -.7, k=-1); B.put(t + 1.18, flt(x, 'lp', 600), -26, .7, k=-1)
    B.put(52.55, clunk(.5, r), -27, .03, k=-8)

# ═════ 14 应答：四家依次回话，接着是整片海 ═════
@group
def answers(B, r):
    for e in E['reply']:
        k = e['k']; lp = 2600
        for t, d in morse(e['t'], '.-.'): B.put(t, flt(voice(k, d - .01, r, rel=.06), 'lp', lp), -12, e['x'], h=-12, k=-2); B.put(t, tick(r, 1500), -30, e['x'], k=-8)
        x = flt(voice(k, 56.60 - e['t'] - 1.0 + .35, r, att=.10, rel=.35), 'lp', lp * .8); B.put(e['t'] + 1.0, x * np.linspace(1, .72, len(x), dtype=np.float32), -17, e['x'], k=-3)
    CH = [(56.667, 57.917, ('Bb1', 'F2', 'Bb2', 'D3', 'F3', 'Bb3', 'D4')), (57.917, 59.167, ('C2', 'G2', 'C3', 'E3', 'G3', 'C4', 'E4')), (59.167, 60.6, ('D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4'))]
    W = [w for w in E['wave'] if abs(w['x']) < 1]; pick = sorted(W, key=lambda w: w['d'] * (.6 + .8 * r.random()))[:84]
    for w in pick:
        a, b, ps = next(c for c in CH if w['t'] < c[1] or c is CH[-1]); d = min(1.25, max(.35, b - w['t'] + .04)); i = int(r.integers(0, 7)); q = {1: dict(bright=1.1), 2: dict(bright=.9, rough=.2), 3: dict(vib=.006, ring=.12), 0: dict(bright=1.3)}[w['k'] % 4]
        B.put(w['t'], flt(horn(hz(ps[i]) * (1 + (r.random() - .5) * .007), d, r, att=.03 + r.random() * .03, rel=.16, **q), 'lp', 5200 * min(1, 700 / w['d']) + 700), -21 - 6 * np.log10(w['d'] / 500) - (3 if i > 4 else 0), w['x'], k=-3)
    for j in range(20):  # 最后一片灯亮起：全体齐鸣 D 大三和弦，尾声一起下坠
        m = ('D2', 'D2', 'A2', 'D3', 'A2', 'F#3', 'A3', 'D3', 'D2', 'A3', 'D4', 'F#3', 'D3', 'A2', 'D4', 'F#4', 'A3', 'D2', 'D3', 'A2')[j]; B.put(59.167 + r.random() * .05, horn(hz(m) * (1 + (r.random() - .5) * .006), .98 + r.random() * .10, r, grunt=.30, att=.045, rel=.18, rough=.14, bright=.9 + r.random() * .5), -16.5, r.random() * 1.8 - .9, k=-3)
    sc = {0: [70, 74, 77, 82, 86, 89, 94], 1: [72, 76, 79, 84, 88, 91, 96], 2: [74, 78, 81, 86, 90, 93, 98]}; P = {m: ping(hz(m), np.random.default_rng(m), .75, .7) for v in sc.values() for m in v}  # 每一盏灯亮起都有自己的一声“叮”
    for w in W: s = sc[0 if w['t'] < 57.917 else 1 if w['t'] < 59.167 else 2]; B.put(w['t'], P[s[int(r.integers(0, 7))]], -29 - 9 * np.log10(max(w['d'], 250) / 400) + r.normal(0, 2), w['x'], k=-2)
    for e in E['dm']:  # 弹幕：出现是一记轻弹，化作灯是一声暖响
        t = tt(.07); y = nrm(np.sin(2 * np.pi * np.cumsum(420 + 60 * (e['r'] % 5) + 520 * (t / .07) ** .6) / SR) * np.sin(np.pi * t / .07) ** 1.2); B.put(e['t'], y, -31 + r.normal(0, 1.5), float(np.clip(.95 - r.random() * .3, -1, 1)), h=-10); x = float(np.clip(e['x'], -1, 1))
        if e['fire'] < 60.2: s = sc[0 if e['fire'] < 57.917 else 1 if e['fire'] < 59.167 else 2]; B.put(e['fire'], P[s[e['r'] % 5]], -24 + r.normal(0, 1.5), x, h=-10, k=-3)
    # 26 尾声：那盏灯又打起信号；归来
    for t, d in morse(102.833, '.-.'): x = pair(D3, d - .012, r, att=.016, rel=.05, bright=1.1); B.put(t, x, -11, 0, h=-12, k=-2); B.put(t, tick(r, 1500), -26, 0, k=-10)
    x = nrm(pair(D2, 1.5, r, grunt=.34, att=.05, rel=.16, rough=.16) + .4 * horn(D3, 1.5, r, grunt=.34, att=.06, rel=.16)); B.put(103.75, x, -6, 0, h=-14, k=-4)
    for k, t, p in ((3, 104.16, -.35), (1, 104.37, .35), (2, 104.58, -.75), (4, 104.79, .75)): B.put(t, flt(voice(k, 1.05, r, rel=.3, att=.05), 'lp', 2800), -16, p, k=-2); B.put(t, P[{1: 81, 2: 74, 3: 78, 4: 86}[k]], -22, p, k=-2)
    for i, (k, t, p) in enumerate(((1, 106.05, .5), (2, 106.50, -.6), (3, 106.90, -.2), (4, 107.25, .75))): [B.put(q, flt(voice(k, d - .01, r, rel=.05), 'lp', 900), -25 - i, p, k=0) for q, d in morse(t, '.-.', .115)]  # 远处，有人陆续回话

# ═════ 推进、风与船体 ═════
@group
def thrust(B, r):
    e = curve((0, -90), (11.65, -90), (11.667, -9), (12.7, -16), (15.8, -19), (20.82, -21), (20.84, -27), (21.18, -27), (21.45, -8), (22.48, -11), (22.52, -23), (25.8, -27), (29.1, -30), (29.18, -90), (35.82, -90), (35.84, -24), (40, -22), (42.4, -22), (43.2, -34), (43.23, -90), (59.9, -90), (60.05, -36), (62.5, -23), (64.95, -21), (65.05, -27), (68.2, -23), (68.55, -9), (69.98, -7), (70.02, -24), (72.2, -17), (72.90, -6), (72.92, -90), (73.31, -90), (73.335, -5), (75, -7), (75.04, -15), (76.6, -14), (76.7, -17), (79.98, -14), (80.03, -21), (81.64, -20), (81.68, -5), (83.3, -4), (83.35, -20), (83.93, -15), (83.955, -90), (DUR, -90))
    br = np.interp(np.arange(N) / SR, (0, 11.6, 11.7, 21.2, 21.5, 22.5, 60, 68.3, 68.8, 70, 72.9, 73.3, 75, 81.6, 81.7, 83.3), (300, 300, 1500, 500, 2300, 700, 420, 420, 2300, 900, 3200, 3600, 1500, 700, 4200, 5200))
    for c in range(2):
        b = brown(N, r); x = unit(sweep(b + .35 * unit(pink(N, r)), 'lp', br, .7)) * (1 + np.clip(flt(r.standard_normal(N).astype(np.float32), 'lp', 30) * 3.4, -.7, .9)); f = 41.5 + c * .7 + slow(N, .6, r, .5); x += flt(sat(saw(f) + .6 * saw(f * 2.013), 2), 'lp', 210) * .16; o = np.zeros((N, 2), np.float32); o[:, c] = x * e; B.d += o * 1.35; B.k += o * db(-16)
    for t, z, g in ((21.20, .8, -9), (68.34, 1., -5), (72.25, .6, -14)): y = whoosh(.9, .32, 90, 1700, r, p0=0, p1=0); B.put(t - .28, y, g, k=-10); B.put(t, boom(z, r, 90, 34, 2.0, .3), g - 2, k=-10)
@group
def air(B, r):
    e = curve((0, -90), (6.6, -90), (7.6, -33), (8.6, -31), (11.5, -26), (11.7, -21), (20.8, -24), (29.1, -26), (29.3, -34), (34.2, -26), (43.2, -24), (43.3, -30), (45.4, -33), (45.8, -60), (46.0, -52), (49.8, -50), (50.1, -36), (53.3, -34), (56.5, -33), (60, -26), (65, -25), (70, -24), (72.9, -18), (72.92, -70), (73.33, -70), (73.34, -13), (75, -13), (76.6, -14), (80, -16), (81.6, -15), (81.7, -11), (83.3, -12), (83.94, -14), (83.96, -90), (84.6, -56), (87.4, -36), (87.5, -26), (89.9, -36), (90.0, -90), (93.7, -90), (94.4, -34), (101.5, -34), (102.0, -60), (102.3, -36), (108.0, -36), (108.6, -90), (DUR, -90))
    for c in range(2):  # 高空的风：两路独立起伏的共振带
        x = unit(pink(N, r)); g1, g2 = slow(N, .55, r), slow(N, .35, r); y = unit(sweep(x, 'bp', 330 + 210 * g1, 1.1)) * (1 + .5 * g2) + .5 * unit(sweep(x, 'bp', 950 + 520 * g2, 2.2)) * (1 + .7 * g1); o = np.zeros((N, 2), np.float32); o[:, c] = y * e; B.d += o * 1.5; B.k += o * db(-14)
    for t, d, f, g, p in ((12.0, 2.6, 30, -24, -.3), (17.3, 2.2, 26, -28, .3), (21.0, 1.6, 31, -23, .1), (36.4, 1.6, 33, -26, -.3), (44.4, 1.3, 24, -20, 0), (61.0, 3.2, 27, -26, .5), (63.0, 2.4, 33, -28, -.5), (66.0, 2.6, 29, -13, .1), (67.0, 1.6, 41, -17, -.2)): B.put(t, groan(d, r, f), g, p, h=-10, k=-6)
    for t in np.arange(12.2, 28.8, .115):  # 旗帜猎猎
        if r.random() < .55: d = .05 + r.random() * .07; B.put(t + r.random() * .05, nrm(band(int(d * SR), 260, 1500, r) * np.exp(-tt(d)[:int(d * SR)] / (d * .3))), -33 + r.normal(0, 2.5) + (3 if 25.8 < t else 0), .35 + r.normal(0, .1), k=-12)
    for i in range(10): t0 = 60 - .7 + i * .33; B.put(max(60, t0 + .2), whoosh(2.0, .42, 70, 620, r, p0=(-1) ** i * .7, p1=(-1) ** i * .4), -22 + min(5, i), k=-8)  # 舰队破云

# ═════ 特写、名牌与数字 ═════
@group
def details(B, r):
    B.put(16.25, clunk(1., r), -8, .25, h=-8, k=-6); B.put(16.25, link(r, 1.2), -15, .25, h=-6, k=-6); B.put(15.833, whoosh(.55, .72, 200, 2400, r, p0=.8, p1=.2), -17, k=-10); [B.put(16.62 + i * .22, tick(r, 1300), -23, .3, h=-10) for i in range(3)]
    for t0, n in ((AT['04a'] + .06, 4), (AT['04b'] + .06, 13), (AT['04c'] + .06, 9), (26.78, 15)):  # 数字滚动：先密后疏，落定一声
        for i in range(n): u = (i + .5) / n; B.put(t0 + .42 * (1 - (1 - u) ** (1 / 3)), tick(r, 1900 + 500 * (i % 2)), -21, .25, h=-12)
        B.put(t0 + .42, clunk(.55, r), -14, .25, h=-10, k=-12); B.put(t0 + .42, tick(r, 1400), -14, .25, h=-10)
    B.put(27.2, ping(hz('D6'), r, 1.8), -17, .3, h=-6, k=-6); B.put(27.2, ping(hz('A6'), r, 1.4), -23, .3, h=-6, k=-6)  # 售价归零
    for t, p0, p1, g in ((11.75, -.9, .8, -12), (13.4, .9, -.9, -17), (15.1, -.9, .9, -18), (18.2, .8, -.8, -19), (22.5, -.2, .4, -14), (23.35, .9, -.9, -16), (28.2, .9, -.8, -18)): B.put(t, whoosh(1.0, .45, 150, 1700, r, p0=p0, p1=p1), g, k=-9)
    y = nrm(sum(ping(hz(m), r, 1.6, .5) * g for m, g in (('D5', .8), ('G5', .9), ('A5', .7), ('D6', .8), ('G6', .5)))); B.put(24.2, y[::-1].copy() * np.linspace(0, 1, len(y), dtype=np.float32), -24, 0, h=-6, k=-4); B.put(24.17, fade(beamhum(1.66, D3, r, 1500), .3, .1), -25, k=-8)
    for t in (35.833 + .24, 38.333 + .06, 40.0 + .06): B.put(t, boom(.45, r, 120, 40, 1.2, .7), -11, k=-10)  # 没有官方 / 没有宣传 / 没有热度
    B.put(62.5, boom(.9, r, 100, 32, 2.4, .7), -9, k=-9); B.put(65.18, boom(.5, r, 90, 36, 1.4, .4), -13, k=-9); B.put(90 + 1.62, boom(.6, r, 80, 36, 2.0, .2), -15, k=-6); B.put(105.42, boom(.5, r, 80, 36, 1.6, .2), -16, k=-6)

# ═════ 05–11 遗忘、蛾群、熄灭 ═════
@group
def dread(B, r):
    for t, ms, g, q in ((29.167, ('D1', 'D2', 'Ab2', 'D3'), -7, .9), (30.833, ('D1', 'D2', 'Ab2', 'D3', 'Eb3'), -4.5, 1.25), (32.5, ('Eb1', 'Eb2', 'A2', 'Eb3'), -6, 1.0)): B.put(t, braam(ms, 3.6, r, q), g, h=-10, k=-7); B.put(t, boom(1, r, 95, 27, 3.0, .5), g - 1, k=-9)
    for t, z, g, p in ((31.07, .5, -14, -.5), (32.37, .8, -10, .5), (33.27, 1., -7, 0)): B.put(t, width(thunder(r, z), 1.4), g, p, k=-8)
    f = curve((0, -90), (30.0, -90), (32.5, -30), (34.1, -20), (35.8, -13), (35.9, -21), (38.3, -22), (40, -19), (42.5, -14), (43.2, -8), (43.23, -90), (44.17, -90), (44.4, -33), (45.5, -34), (45.8, -90), (73.3, -90), (73.35, -22), (76.6, -21), (81.7, -20), (83.3, -22), (83.9, -90), (DUR, -90)); a, b = int(29.5 * SR), int(84 * SR)
    for c in range(2):  # 蛾群：成千对翅膀叠成的底噪
        m = b - a; x = band(m, 260, 1500, r); w = sum(np.abs(np.sin(np.pi * np.cumsum(q * (1 + slow(m, 3, r, .15))) / SR + r.random() * 3)) ** 3 for q in (13, 17.5, 22, 27, 31)) / 3; o = np.zeros((m, 2), np.float32); o[:, c] = x * w * 2.6; B.d[a:b] += o * f[a:b, None]; B.k[a:b] += o * f[a:b, None] * db(-12)
    dens = lambda t: np.interp(t, (33.5, 34.3, 35.8, 36, 38.3, 40, 42.4, 43.2, 43.21, 73.3, 73.4, 76.6, 76.7, 80, 81.6, 81.7, 83.2, 83.3), (0, 10, 34, 12, 14, 20, 36, 60, 0, 0, 34, 24, 8, 8, 10, 36, 40, 0)); t = 33.5
    while t < 83.3:
        q = dens(t)
        if q < .5: t += .1; continue
        t += r.exponential(1 / q); fast = t > 73; d = .16 + r.random() * .20 if fast else .24 + r.random() * .34; p = r.random() * 2 - 1; y = flutter(d, (30 if fast else 17) + r.random() * 14, r, 300 + r.random() * 500, 1500 + r.random() * 1800); B.put(t, pan(y, np.linspace(p, -p * .8, len(y))), -24 + r.normal(0, 3.5), k=-12)
        if r.random() < .10: B.put(t, chitter(.07 + r.random() * .14, r), -32 + r.normal(0, 3), p, k=-8)
    for i in range(7): t = 34.86 + i * .148; d = .19; x = nrm(unit(flt(brown(int(d * SR), r), 'lp', 260 + 60 * i)) * np.sin(np.pi * tt(d)[:int(d * SR)] / d) ** 1.4); B.put(t, x, -19 + i * 2.0, 0, k=-10)  # 巨蛾扑面
    B.put(35.0, whoosh(.95, .86, 80, 1500, r, p0=.2, p1=0), -7, k=-12); B.put(35.78, boom(.8, r, 130, 36, 1.6, 1.), -7, k=-10)
    # 07 光束烧过去
    y = beamhum(2.55, D2 * .75, r, 1100); B.put(35.833, y * pts(len(y), (0, .3), (.8, 1), (1.9, .8), (2.55, .2))[:, None], -13, k=-10); m = int(2.6 * SR); k = (r.random(m) > 1 - 190 / SR) * r.lognormal(-1, .8, m); g = nrm(signal.fftconvolve(k, band(900, 1300, 9000, r) * np.exp(-np.arange(900) / 130))[:m]); B.put(35.85, pan(g, np.sin(np.arange(m) / SR * 2.1 - 1.2) * .7), -11, h=-14); [B.put(35.9 + i * .14 + r.random() * .06, whoosh(.5, .25, 240, 1500, r, p0=-.7 + i * .09, p1=-.6 + i * .09), -19 + r.normal(0, 2), k=-10) for i in range(16)]
    # 08 高炮
    for t0, off, g, p in ((38.333, .062, -9.5, -.25), (38.333, .031, -14, .45), (38.333, .093, -17, -.75)): [B.put(t0 + j * .1 + off + r.normal(0, .002), shot(r, .7 + .3 * r.random()), g + r.normal(0, 1), p, h=-11, k=-14) for j in range(17)]
    for e in E['boom08']: B.put(e['t'], blast(r, .5, .45, 1.6), -15 + r.normal(0, 1), e['x'], k=-8)
    # 10 蛾撞灯室，灯丝抽搐，玻璃碎裂
    for t in 42.5 + np.sort(r.random(34)) ** .6 * .70: B.put(t, nrm(modal([820 + r.random() * 900, 2300 + r.random() * 900, 4100], [.10, .07, .05], [1, .6, .3], .2, r) + boom(.1, r, 150, 70, .2, .3)[:int(.2 * SR)] * .8), -15 + r.normal(0, 2.5), r.random() * 1.2 - .6, h=-10)
    for i in range(9): B.put(42.55 + i * .073, arc(.05 + r.random() * .05, r), -17, 0, h=-12)
    B.put(43.22, shards(r), -2.5, h=-10, k=-7); B.put(43.22, boom(1, r, 120, 30, 2.0, .8), -5, k=-9); t = tt(2.3); B.put(43.30, nrm((np.sin(2 * np.pi * 5190 * t) + .4 * np.sin(2 * np.pi * 5203 * t)) * np.exp(-t / .75) * np.minimum(t / .15, 1)), -31, 0)  # 耳鸣
    for t, g in ((44.42, -12), (45.17, -15)): u = tt(.7); lub = lambda q, f, w: np.sin(2 * np.pi * f * (u - q)) * np.exp(-((u - q - w) / w) ** 2) * (u > q); B.put(t, nrm(lub(0, 52, .055) + .72 * lub(.19, 44, .06)), g, 0, k=-12)

# ═════ 12 火柴 ═════
@group
def match(B, r):
    t = tt(.34); n = len(t); g = np.repeat(r.random(n // 70 + 1), 70)[:n]; B.put(46.12, nrm(band(n, 2200, 11000, r) * (.25 + g ** 2) * pts(n, (0, .3), (.05, .7), (.26, 1), (.34, 0))), -15, .12, h=-14)
    t = tt(1.4); n = len(t); B.put(46.40, nrm(sweep(unit(pink(n, r)), 'lp', 500 + 7500 * np.exp(-t / .10)) * (np.minimum(t / .02, 1) * (np.exp(-t / .14) + .10 * np.exp(-t / .7)))), -11, .10, h=-12)
    n = int(3.3 * SR); e = pts(n, (0, 0), (.3, 1), (2.7, 1), (3.3, 0)); x = unit(flt(unit(brown(n, r)), 'lp', 420)) * (1 + slow(n, 9, r, .5)) * e; k = (r.random(n) > 1 - 11 / SR) * r.random(n); x = x * .5 + signal.fftconvolve(k, band(500, 2500, 9000, r) * np.exp(-np.arange(500) / 60))[:n] * .8 * e; B.put(46.5, nrm(x), -27, .08, h=-14)
    B.put(45.95, nrm(band(int(.10 * SR), 900, 4000, r) * np.exp(-tt(.1) / .02)), -31, .1, h=-10)

# ═════ 16 起锚 ═════
@group
def anchor(B, r):
    t, dt = 65.18, .27
    while t < 66.95: B.put(t, link(r, .8 + r.random() * .5), -13 + r.normal(0, 1.5), r.normal(0, .3), h=-8, k=-8); B.put(t + dt * .45, link(r, .5), -21 + r.normal(0, 1.5), r.normal(0, .4), h=-8); t += dt * (.9 + r.random() * .2); dt = max(.085, dt * .88)
    for i in range(4): B.put(65.55 + i * .42, clunk(.6 + .1 * i, r), -15, (-1) ** i * .4, h=-9, k=-10)  # 四爪收拢
    for t, g in ((67.5, -9), (68.50, -5)): B.put(t, clunk(1, r), g, 0, h=-7, k=-6); B.put(t, link(r, 1.6), g - 5, 0, h=-6, k=-5)
    y = beamhum(4.6, D2, r, 800); f = pts(len(y), (0, .2), (1.0, .4), (3.4, 1), (4.6, .7)); B.put(65.3, y * f[:, None], -18, k=-9)
    # 17 万柱齐倾：几百道光一起压低
    n = int(2.95 * SR); u = np.arange(n) / n; o = np.zeros((n, 2), np.float32)
    for i in range(26): s = r.random() * .22; g = np.clip((u - s) / .62, 0, 1); g = g * g * (3 - 2 * g); o += pan(saw(hz(('D2', 'A2', 'D3', 'E3', 'A3')[i % 5]) * 2 ** (-(1 - g) * (.6 + r.random() * .8)) * (1 + (r.random() - .5) * .008), ph=r.random()), r.random() * 1.8 - .9)
    B.put(70.0, nrm(sweep(o, 'lp', 220 + 3400 * u ** 2, .9)) * (np.minimum(u / .12, 1) * (.45 + .55 * u))[:, None], -9.5, k=-7); B.put(70.1, riser(2.80, r, 200, 9000, 'D3', .5), -10, k=-8); B.put(72.92, whoosh(.42, .97, 200, 6000, r, p0=0, p1=0, c=3), -13)

# ═════ 18–22 冲锋 ═════
@group
def charge(B, r):
    B.put(73.333, boom(1, r, 130, 29, 3.4, 1), -1.5, k=-8); B.put(73.333, blast(r, 1.2, 0, 3.0), -7, k=-8); B.put(73.333, gong(1, r), -14, k=-6)
    B.put(73.30, flyby(r, 60, .5, 700, 55, 1.8), -8, k=-12); B.put(74.2, flyby(r, 95, -.7, 600, 66, 1.6), -13, k=-12)
    for i, e in enumerate(E['fly19']): main = e['d'] == 30; B.put(e['t'] - .7, flyby(r, max(26, e['d']), float(np.clip(-e['x'], -1, 1)), 640, 46 if main else 52 + 30 * r.random(), 1.4), (-4.5 if main else -10 - 9 * np.log10(e['d'] / 40)), k=-11)
    for e in E['boom20']: big = e['r'] > 80; B.put(e['t'] + .06, blast(r, 1.1 if big else .5, .12 if big else .55, 2.6 if big else 1.4), -6.5 if big else -17 + r.normal(0, 1.5), e['x'], k=-8)
    for e in E['near20']: B.put(e['t'] - .55, flyby(r, 40, float(np.clip(e['x'], -1, 1)), 520, 48 + 20 * r.random(), 1.1), -9.5, k=-12)
    for t, g in ((80.0, -13), (81.667, -5)): B.put(t, boom(.8, r, 110, 32, 2.0, .6), g, k=-10)
    y = beamhum(3.4, D2, r, 1500); B.put(80.0, y * pts(len(y), (0, .35), (1.6, .5), (1.67, 1), (3.3, 1), (3.4, 0))[:, None], -13, k=-10); [B.put(81.7 + i * .085 + r.random() * .04, whoosh(.26 + r.random() * .2, .5, 300, 3800, r, p0=0, p1=(-1) ** i * (.5 + .5 * r.random())), -15 + r.normal(0, 2)) for i in range(19)]
    # 22 五条线：五个音高滑向同一个音，然后世界安静
    n = int(.62 * SR); u = np.arange(n) / n
    for m, p in (('A5', 0), ('F5', -.45), ('G5', .45), ('D5', -.9), ('Bb5', .9)): f = hz(m) * (hz('D6') / hz(m)) ** (u ** 2.2); x = (sine(f, ph=r.random()) + .35 * flt(saw(f), 'lp', 5200)) * (.18 + .82 * u ** 2); B.put(83.333, pan(nrm(fade(x.astype(np.float32), .01, .004)), p * (1 - u ** 2)), -19, k=-8)
    B.put(83.333, riser(.62, r, 500, 11000, 'D4', .3), -10); B.put(83.945, tick(r, 5200), -14, 0, k=-4)

# ═════ 22–25 裂纹、天亮、灯火归来 ═════
@group
def dawn(B, r):
    T0 = [84.53, 84.95, 85.32, 85.62, 85.86, 86.10, 86.30, 86.50, 86.66, 86.80, 86.93, 87.04, 87.14, 87.22, 87.29, 87.35, 87.40, 87.44]
    for i, t in enumerate(T0): z = i / 17; B.put(t, icecrack(r, z), -23 + 14 * z, r.random() * 1.2 - .6 if i else 0, h=-10, k=-3); [B.put(t + r.random() * .10, tick(r, 2400 + r.random() * 2600), -32 + 9 * z, r.random() * 1.4 - .7, k=-6) for _ in range(int(2 + 4 * z))]
    n = int(2.6 * SR); u = np.arange(n) / n; x = np.stack([unit(sweep(brown(n, r), 'lp', 60 + 500 * u ** 2)) for _ in range(2)], 1) * (u ** 2.2)[:, None]; B.put(84.9, nrm(fade(x, 0, .01)), -9, k=-10); B.put(85.9, riser(1.59, r, 260, 10000, 'D3', .6), -8, k=-7)
    B.put(87.5, boom(1, r, 120, 27, 4.2, 1), -.5, k=-6); B.put(87.5, blast(r, 1.6, 0, 3.6), -6, k=-5); B.put(87.5, shards(r, 170, 3.4, .55, 900, 7000), -11, k=-4); B.put(87.5, gong(1, r), -12, k=-5); t = tt(3.4); n = len(t); w = np.stack([sweep(unit(pink(n, r)), 'lp', 700 + 11000 * np.exp(-t / .55)) for _ in range(2)], 1) * np.exp(-t / .9)[:, None]; B.put(87.5, nrm(w), -8, k=-6)
    for i in range(12): B.put(87.75 + i * .17 + r.random() * .1, whoosh(.55 + r.random() * .5, .5, 120, 1300, r, p0=(-1) ** i * .2, p1=(-1) ** i), -17 - i * .5, k=-9)  # 天壳碎片掠过
    S = [62, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93]; P = {m: ping(hz(m), np.random.default_rng(m), .95, .6) for m in S}
    for i in range(330): u = r.random() ** .62; t = 90.35 + 3.1 * u; B.put(t, P[S[int(np.clip(r.normal(3 + 7 * u, 2.4), 0, 12))]], -31 + 6 * u + r.normal(0, 2), r.random() * 1.7 - .85, h=-10, k=-2)  # 灯一片片回来
    for i in range(9): c = 90.5 + i * .30; t = tt(94.1 - c); n = len(t); f = [100, 50, 150, 75, 200, 99.5, 125, 100.6, 50.3][i]; x = sum(np.sin(2 * np.pi * f * h * t + r.random() * 6.28) * h ** -1.05 for h in range(1, 9)) + band(n, 300, 1700, r) * 1.6 * (1 + slow(n, 2.2, r, .5)); B.put(c, fade(nrm(x), .25, .45), -34, r.random() * 1.2 - .6, k=-9); B.put(c, clunk(.35, r), -27, r.random() - .5, k=-6)  # 电流声也一层层回来
    B.put(96.25, boom(1, r, 100, 30, 3.6, .5), -4.5, k=-6); B.put(95.2, whoosh(1.3, .80, 200, 4200, r, p0=-.7, p1=.6), -15, k=-7); [B.put(96.27 + i * .055, P[m], -19 - i * .4, -.6 + i * .15, k=-2) for i, m in enumerate((74, 78, 81, 86, 90, 93, 90, 93))]
    B.put(103.75, boom(1, r, 110, 28, 3.6, .7), -3, k=-6); B.put(102.9, riser(.84, r, 300, 7000, 'D3', .4), -17, k=-6); B.put(103.75, gong(1, r), -15, k=-5)

# ═════ 打击总汇：总谱里标出的吊镲渐强与大锣 ═════
@group
def metal(B, r):
    import score as S
    for b0, b1, a in S.SWELL: B.put(T(b0), cymswell(T(b1 - b0), r), -15 + 20 * np.log10(a), h=-10, k=-8)
    for b, v in S.GONG: B.put(T(b), gong(v, r), -12, -.1, h=-10, k=-6)
    for b, z, g in ((28, 1, -4), (38, .9, -8), (86, .9, -7), (92, .7, -10), (96, .9, -7), (102, .8, -10), (142, .9, -8), (150, .6, -11), (156, .7, -11), (164, .9, -8), (192, .9, -7), (200, 1, -6)): B.put(T(b), boom(z, r, 112, 31, 2.6, .7), g, k=-9)

# ═════ 合成器层：低频、脉冲、铺底 ═════
CHORDS = [(28, 'D F A'), (32, 'Bb D F'), (36, 'C E G'), (38, 'D F A'), (42, 'Bb D F'), (46, 'C E G'), (48, 'A D E'), (50, 'D F A'), (54, 'F A C'), (58, 'G Bb D'), (62, ''), (86, 'D F A'), (92, 'Bb D F'), (96, 'D F A'), (103.7, ''), (136, 'Bb D F'), (139, 'C E G'), (142, 'D F# A'), (144, 'D F A'), (148, 'Bb D F'), (152, 'F A C'), (156, 'D F A'), (160, 'G Bb D'), (164, 'F A C'), (166, 'C E G'), (172, 'A C# E'), (175, ''), (176, 'D F A'), (180, 'Bb D F'), (184, 'G Bb D'), (188, 'C E G'), (190, 'A C# E'), (192, 'Bb D F'), (196, 'A C# E'), (200, 'D A'), (201.5, ''), (210, 'D F# A'), (213, 'G B D'), (216, 'B D F#'), (219, 'A C# E'), (222, 'G B D'), (225, 'D F# A'), (228, 'E G B'), (229.5, 'A C# E'), (231, 'D F# A'), (235.5, 'G B D'), (237.75, 'D F# A'), (243.9, ''), (249, 'D A'), (257, ''), (261, '')]
@group
def synth(B, r):
    sub = curve((0, -90), (T(28) - .01, -90), (T(28), -11), (T(48), -14), (T(50), -17), (T(62), -20), (T(62.1), -90), (T(85.9), -90), (T(86), -11), (T(103.7), -11), (T(103.8), -90), (T(135.9), -90), (T(136), -22), (T(142), -13), (T(144), -20), (T(150), -15), (T(164), -11), (T(174.9), -9), (T(175), -90), (T(175.99), -90), (T(176), -8), (T(192), -11), (T(200), -8), (T(201.5), -10), (T(201.6), -90), (T(209.9), -90), (T(210), -9), (T(216), -16), (T(228), -16), (T(231), -10), (T(237), -17), (T(243), -40), (T(248.9), -90), (T(249), -11), (T(253), -18), (T(258), -40), (DUR, -90)); f = np.full(N, 36.7); a = np.zeros(N, np.float32)
    for (b, c), (e, _) in zip(CHORDS, CHORDS[1:]):
        if c: m = nn(c.split()[0] + '1'); i, j = int(T(b) * SR), int(T(e) * SR); f[i:j] = hz(m); a[i:j] = 1
    a = flt(a, 'lp', 14); g = flt(f.astype(np.float32), 'lp', 9); x = (.62 * sine(g) + .55 * sine(g * 2, ph=.1) + .24 * sine(g * 3, ph=.2) + .12 * sine(g * 4, ph=.3)) * a; x = sat(x, 1.6); B.d += pan(x * sub, 0)  # 泛音让小喇叭也能听见低音
    # 十六分脉冲：起锚一路打开滤波器，冲锋时全开；重音走灯语的节奏
    M = [0, .5, 1, 2, 3, 3.5]; rootat = lambda b: [c for q, c in CHORDS if q <= b + 1e-6][-1]
    for b0, b1, lv0, lv1, c0, c1 in ((144, 175, -27, -12, 180, 1700), (176, 200, -11, -11, 1700, 2600), (86, 90, -15, -15, 900, 1100), (92, 100, -15, -14, 900, 1300)):
        n = int((b1 - b0) * 4)
        for i in range(n):
            b = b0 + i / 4; u = i / n; c = rootat(b)
            if not c: continue
            acc = any(abs((b - b0) % 4 - q) < 1e-6 for q in M); m = nn(c.split()[0] + '2'); m = m - 12 if m > 45 else m; d = T(.25) * .98; t = tt(d); k = len(t); y = pulse(hz(m), k, r.random()) + .7 * pulse(hz(m) * 1.006, k, r.random()) + .5 * pulse(hz(m) * 2.003, k, r.random()); fc = c0 * (c1 / c0) ** u * (1.5 if acc else .8); y = sweep(y, 'lp', 120 + fc * np.exp(-t / .06), 1.6, 2, 48); B.put(T(b), fade(nrm(y) * np.exp(-t / .12), .002, .008), lv0 + (lv1 - lv0) * u - (0 if acc else 5), (-1) ** i * .22, h=-16)
    # 宽铺底：冲锋与天亮
    for b0, b1, g, fc in ((176, 201.5, -13.5, 3600), (210, 216, -14, 4200), (222, 243.9, -18, 2400), (249, 257, -18, 1800)):
        for (b, c), (e, _) in zip(CHORDS, CHORDS[1:]):
            if not c or b < b0 or b >= b1: continue
            d = T(min(e, b1) - b); n = int((d + .5) * SR); o = np.zeros((n, 2), np.float32)
            for q in c.split():
                for oc in (3, 4, 5): m = hz(q + str(oc)); [np.add(o, pan(saw(m * 2 ** ((j - 2) * 7 / 1200) * (1 + (r.random() - .5) * .001), n, r.random()), (j - 2) * .45) * (.9 if oc < 5 else .5), out=o) for j in range(5)]
            B.put(T(b), fade(nrm(flt(flt(o, 'lp', fc, .8, n=2), 'hp', 180)), .03 if b0 == 176 else .09, .48), g, h=-9, k=-10)

def run(k):
    t = time.time(); B = Bus()
    try: G[k](B, np.random.default_rng(sum(map(ord, k)) * 97))
    except Exception: import traceback; return k, round(time.time() - t, 1), traceback.format_exc()[-900:]
    np.save(os.path.join(OUT, k + '.npy'), np.stack([B.d, B.h, B.k])); return k, round(time.time() - t, 1), float(np.abs(B.d).max())
if __name__ == '__main__':
    from concurrent.futures import as_completed
    os.makedirs(OUT, exist_ok=True); L = sys.argv[1:] or ['dread', 'charge', 'answers', 'thrust', 'air', 'synth', 'dawn'] + [k for k in G if k not in ('dread', 'charge', 'answers', 'thrust', 'air', 'synth', 'dawn')]; t = time.time()
    with ProcessPoolExecutor(4) as ex:
        for f in as_completed([ex.submit(run, k) for k in L]): k, s, p = f.result(); print(k.ljust(11), f'{s:5.1f}s ', f'峰值 {20 * np.log10(p + 1e-9):6.1f} dBFS' if isinstance(p, float) else '出错\n' + p, flush=True)
    print('共', round(time.time() - t, 1), 's')
