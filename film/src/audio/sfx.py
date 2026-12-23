"""音效：全部现场合成，时刻取自画面模块导出的 timing.json（灯灭、花开、点火、脚步与画面同一份数据）。"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsp import *
TM = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'timing.json'))); db = lambda x: 10 ** (x / 20)
def S(sec): return int(sec * SR)
def norm(x): return (x / max(np.abs(x).max(), 1e-9)).astype(np.float32)
def modes(fs, dec, amp, dur, seed=0, hit=.0004):
    """模态合成：一组非谐振荡同时衰减（金属、玻璃、冰）"""
    n = S(dur); t = T(n)[:, None]; r = rng(seed); x = (np.sin(2 * np.pi * np.array(fs) * t + r.uniform(0, 6.28, len(fs))) * np.exp(-t / np.array(dec)) * np.array(amp)).sum(1); return norm(x * (1 - np.exp(-t[:, 0] / hit)))
def boom(f0=95., f1=30., dur=2.6, k=.09, dirt=.35, seed=0):
    n = S(dur); t = T(n); x = osc(f1 + (f0 - f1) * np.exp(-t / k)) * np.exp(-t / (dur * .30)); x = sat(x * 1.7, 1.3); q = spec(noise(n, seed), lambda f, s: 1 / (1 + (f / (90 + 2600 * np.exp(-s / .05))) ** 3)); q = norm(q) * np.exp(-t / (dur * .16))[:, None]; return fade(norm(x[:, None] + dirt * q * 1.4), .001, dur * .3)
def whoosh(dur, f0, f1, bw=.9, pk=.6, p0=0., p1=0., seed=0, tail=2.):
    n = S(dur); t = T(n) / dur; x = spec(noise(n, seed), lambda f, s: bp(lambda u: f0 * (f1 / f0) ** np.clip(u / dur, 0, 1), bw)(f, s)); e = np.where(t < pk, (t / pk) ** tail, np.exp(-((t - pk) / (1 - pk)) * 4.2)); p = (p0 + (p1 - p0) * t + 1) * np.pi / 4; return norm(x * e[:, None]) * np.stack([np.cos(p), np.sin(p)], -1).astype(np.float32) * 1.2
def clack(seed=0, big=0.):
    r = rng(seed); f = np.array([310, 840, 1370, 2210, 3150, 4720]) * r.uniform(.93, 1.07, 6) * (1 - .45 * big); a = modes(f, np.array([.05, .035, .022, .016, .011, .007]) * (1 + 4 * big), [1, .9, .8, .7, .5, .4], .5 + big, seed); b = np.zeros_like(a); d = S(.034); b[d:] = a[:-d] * .55; n = len(a); th = np.sin(2 * np.pi * (95 - 30 * big) * T(n)) * np.exp(-T(n) / (.035 + .12 * big)); c = noise(n, seed + 1, 1)[:, 0] * np.exp(-T(n) / .004); return norm(a + b + 1.1 * th + 2.2 * c)
def hum(n, f=100., seed=0, buzz=.4):
    r = rng(seed); t = T(n); w = 1 + .0006 * np.sin(2 * np.pi * .37 * t + r.uniform(0, 6)); ph = 2 * np.pi * f * np.cumsum(w) / SR; x = sum(np.sin(ph * k + r.uniform(0, 6)) * a for k, a in ((.5, .35), (1, 1.), (2, .55), (3, .36 * buzz * 2), (4, .20), (5, .22 * buzz * 2), (7, .14 * buzz * 2), (9, .09 * buzz * 2), (12, .05))); return (x * .3).astype(np.float32)
def powerdown(dur=1.6, f=420., seed=0): n = S(dur); t = T(n); fr = f * np.exp(-t / (dur * .28)) + 24; x = osc(fr, 'saw') * .5 + osc(fr * 1.503, 'saw') * .3 + osc(fr * .5); return fade(norm(filt(x, 1400)) * np.exp(-t / (dur * .42)), .004, .3)
def crackle(n, rate, seed=0, lo=900, hi=7000, ch=2):
    r = rng(seed); x = np.zeros((n, ch), np.float32); m = r.poisson(max(np.max(rate), 1e-6) * n / SR) if np.isscalar(rate) else 0; i = r.integers(0, n, m) if np.isscalar(rate) else np.flatnonzero(r.random(n) < np.asarray(rate) / SR); a = r.pareto(2.2, len(i)) + .15; p = r.random(len(i)); np.add.at(x, (i, np.zeros(len(i), int)), a * np.cos(p * np.pi / 2) * r.choice((-1, 1), len(i))); ch > 1 and np.add.at(x, (i, np.ones(len(i), int)), a * np.sin(p * np.pi / 2) * r.choice((-1, 1), len(i))); return filt(np.clip(x, -6, 6), (lo, hi), 'band')
def wind(n, seed=0, f=420., gust=1., low=.6):
    r = rng(seed); k = int(n / SR * 2) + 4; g = lambda: np.interp(np.linspace(0, k - 1, n // 512 + 2), np.arange(k), signal.sosfiltfilt(signal.butter(1, .25, output='sos'), r.normal(0, 1, k))); a, b, c = g(), g(), g(); tt = np.arange(len(a)) * 512 / SR; F = lambda t: f * 2 ** (np.interp(t, tt, a) * .75 * gust); x = spec(noise(n, seed + 1), lambda q, t: bp(F, .42)(q, t) * 2.1 + low * (1 / (1 + (q / 150) ** 2)) + .10 * bp(lambda u: 2600 + 0 * u, .8)(q, t)); e = np.interp(T(n), tt, np.exp(.55 * gust * b)); return (x * e[:, None] * .5).astype(np.float32)
def flame(big=.5, seed=0): n = S(.5 + big); t = T(n); x = spec(noise(n, seed), lambda f, s: 1 / (1 + (f / (160 + 2400 * np.exp(-s / (.05 + .07 * big)))) ** 2)); lowp = np.sin(2 * np.pi * (60 + 70 * np.exp(-t / .05)) * t) * np.exp(-t / (.09 + .10 * big)); return fade(norm(norm(x * (np.exp(-t / (.08 + .16 * big)) * (1 - np.exp(-t / .006)))[:, None]) + .75 * lowp[:, None]), .001, .15)
def step(seed=0):
    r = rng(seed); n = S(.42); t = T(n); e = np.zeros(n)
    for k in range(26): d = r.beta(1.4, 2.6) * .24; e += np.where(t > d, np.exp(-np.maximum(t - d, 0) / r.uniform(.003, .012)), 0) * r.uniform(.3, 1)
    x = filt(noise(n, seed + 3, 1)[:, 0], (900, 7200), 'band') * e; return norm(norm(x) + .55 * np.sin(2 * np.pi * 78 * t) * np.exp(-t / .045))
def groan(dur, f=90., seed=0):
    n = S(dur); r = rng(seed); t = T(n); w = np.interp(t, np.linspace(0, dur, 9), r.normal(0, 1, 9)); ex = osc(f * 2 ** (w * .12), 'saw') * (1 + .6 * np.sin(2 * np.pi * np.cumsum(9 + 5 * w) / SR)); x = sum(filt(ex, (f * m * .97, f * m * 1.03), 'band', 1) * a for m, a in ((2, 1.), (3.1, .8), (5.3, .7), (8.2, .5), (13.7, .28))); return norm(x * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.4)
def zap(n, seed=0):
    """电弧：100 Hz 过零爆裂 + 高频嘶声"""
    t = T(n); g = np.abs(np.sin(2 * np.pi * 50 * t + .4 * np.sin(2 * np.pi * 3.1 * t))) ** 6; x = noise(n, seed) * (.35 + 2.2 * g)[:, None]; return norm(filt(x, (1400, 11000), 'band') + .5 * crackle(n, 420., seed + 1, 500, 5000) + .5 * hum(n, 100., seed, 1.)[:, None] * .4)
def breath(dur, inh=True, seed=0): n = S(dur); t = T(n) / dur; x = noise(n, seed, 1)[:, 0]; f = 1.22 if inh else 1.; y = sum(filt(x, (c * f * .82, c * f * 1.18), 'band') * a for c, a in ((480, .9), (1250, 1.), (2450, .65), (3900, .22))); e = np.sin(np.pi * np.clip(t, 0, 1) ** (.75 if inh else .5)) ** 1.5; return norm(y * e)
def glass(f, dur=1.6, seed=0): return modes(f * np.array([1, 2.76, 5.40, 8.93]) , np.array([.9, .45, .22, .10]) * dur * .4, [1, .5, .28, .12], dur, seed, .001)
def grains(times, pitches, gains, pans, dur=.35, seed=0):
    x = np.zeros((N, 2), np.float32); r = rng(seed); bank = [glass(p, dur, i) for i, p in enumerate(pitches)]
    for t, g, p in zip(times, gains, pans): place(x, bank[r.integers(len(bank))], t, g, p)
    return x
def build():
    Z = lambda: np.zeros((N, 2), np.float32); A, F, L, WH, WM = Z(), Z(), Z(), Z(), Z()                     # 环境 / 硬音效 / 低频；大厅混响送、金属舱混响送
    def put(x, t, g, pan=0., hall=0., metal=0., bus=None): x = np.asarray(x, np.float32); place(F if bus is None else bus, x, t, db(g), pan); hall and place(WH, x, t, db(g) * hall, pan); metal and place(WM, x, t, db(g) * metal, pan)
    # ---- 01 太阳：贴着耳膜的炉声，随镜头远去只剩真空
    n = S(13.); x = spec(noise(n, 1), lambda f, t: (1 / (1 + (f / (60 + 900 * np.exp(-t / 2.6))) ** 1.7)) * np.exp(-t / 4.2)); am = 1 + .35 * np.interp(T(n), np.linspace(0, 13, 60), rng(2).normal(0, 1, 60)); put(norm(x * am[:, None]) * env([(0, 0), (.25, 1), (13, .6)], n)[:, None], 0, -13, bus=A); put(crackle(n, 60., 3, 300, 2600) * env([(0, 1), (3, .4), (7, 0)], n)[:, None], .1, -30, bus=A); put(glass(2637., 3.), 12.1, -34, .1, .8)
    # ---- 02 公元 200 年：很远的火
    n = S(11.); fr = env([(0, 0), (1.2, .7), (5, 1), (9, .8), (11, 0)], n)[:, None]; put(crackle(n, 26., 5, 500, 3800) * fr, 13., -25, -.05, .25, bus=A); put(norm(spec(noise(n, 6), lambda f, t: 1 / (1 + (f / 170) ** 2) * (1 + .5 * np.sin(2 * np.pi * .8 * t + np.sin(3 * t))))) * fr, 13., -27, bus=A)
    # ---- 03 灯火蔓延：密度越来越高的“点亮”声 + 年份滚轮
    r = rng(30); ts = 23.5 + 5.5 * np.sort(r.random(900) ** .48); X = grains(ts, [2093, 2349, 2794, 3136, 3520, 4186, 4699], db(-33) * r.lognormal(0, .5, 900) * (.5 + .8 * (ts - 23.5) / 5.5), r.uniform(-.9, .9, 900), .22, 1); F += X; WH += X * .5; tt = 23.6
    while tt < 28.95: put(modes([2400, 3900, 6100], [.006, .004, .002], [1, .7, .4], .05, 9), tt, -31, .0); tt += 1 / np.interp(tt, [23.5, 25.5, 28, 29], [7, 15, 28, 34])
    put(whoosh(1.9, 200, 5200, .8, .96, seed=31), 27.1, -15, 0, .4)
    # ---- 04 方舟：看不见的重量
    put(boom(80, 27, 4., seed=40), 29., -8, 0, .25, bus=L); n = S(8.); x = spec(noise(n, 41), lambda f, t: 1 / (1 + (f / 95) ** 3) * (1 + .3 * np.sin(2 * np.pi * .4 * t))); put(norm(x) * env([(0, 1), (3, .7), (7, .8), (8, .2)], n)[:, None], 29., -17, bus=A); put(whoosh(3.6, 90, 240, .9, .5, -.8, .8, 42), 30.6, -20, 0, .3); [put(modes([1900, 3300, 5200], [.012, .008, .005], [1, .6, .4], .08, 43 + i), 30.2 + .32 * i, -27, -.6 + .24 * i, .25) for i in range(6)]
    # ---- 05 虫洞：逐艘吞没，末尾倒吸
    n = S(6.95); x = spec(noise(n, 50), lambda f, t: bp(lambda u: 110 + 60 * np.sin(2 * np.pi * .55 * u) + 28 * np.maximum(u, 0) ** 1.8, .7)(f, t) + .35 / (1 + (f / 60) ** 3)); sp = .7 * np.sin(2 * np.pi * np.cumsum(.35 + .16 * T(n)) / SR); put(norm(x) * np.stack([1 - .5 * sp, 1 + .5 * sp], -1) * env([(0, .15), (2.2, .4), (5, .75), (6.9, 1), (6.95, 0)], n)[:, None], 37., -14, bus=A)
    for i, q in enumerate((39.25, 39.90, 40.45, 40.95, 41.40, 42.25)): put(boom(130, 26, 2.4, .16, .3, 51 + i), q, -10 + i * .5, (-.35, .3, -.2, .2, 0, .1)[i], .35, bus=L); put(whoosh(.75, 2600, 160, .8, .18, seed=57 + i), q - .10, -19, (-.35, .3, -.2, .2, 0, .1)[i], .4)
    x = whoosh(2.0, 120, 7500, 1.1, .985, seed=65, tail=3.4); put(x, 41.98, -9, 0, .0)
    # ---- 06 六盏灯：交流声一层层抽走；继电器
    n = S(6.); a0 = 44.; put(hum(n, 50., 60, .15) + filt(noise(n, 61, 1)[:, 0], 240) * .5, a0, -33, bus=A); off = [TM['s06'].get(str(k), 99.) for k in range(1, 7)]
    for k in range(6):
        t = T(n); o = off[k]; g = np.where(t < o, 1., .25 * np.exp(-(t - o) / .16)); pan = (-.75, -.45, -.2, .05, .0, .6)[k]
        if k == 5: rr = rng(66); gate = np.repeat(rr.random(n // 1200 + 1) > .42, 1200)[:n]; g = np.where((t > 3.5) & (t < o), g * (.25 + 1.1 * gate), g); z = zap(S(o - 3.5), 67) * gate[S(3.5):S(3.5) + S(o - 3.5), None]; put(z, a0 + 3.5, -25, pan, 0, .5)
        put(hum(n, 100. * (1 + .003 * (k - 2)), 62 + k, .8) * g, a0, -35 if k != 4 else -33, pan, 0, .3, bus=A)
        if o < 90: put(clack(70 + k), a0 + o, -12, pan, .10, .8); put(modes([3520, 5210, 7340], [.5, .35, .2], [1, .6, .3], 1.4, 76 + k, .002), a0 + o + .05, -37, pan, 0, .5); put(powerdown(.7, 240, 80 + k), a0 + o, -26, pan, 0, .4)
    # ---- 07 / 08 雪原：风、船壳呻吟、整片整片熄灯
    n = S(29.); e = env([(0, 0), (.5, 1), (8, .9), (13, .62), (16, .42), (22, .40), (26, .32), (28.6, 0)], n); put(wind(n, 70, 430.) * e[:, None], 49.8, -17, bus=A); put(filt(wind(n, 71, 1500., .8, 0.), 700, 'high') * e[:, None], 49.8, -27, bus=A); [put(groan(d, f, s), q, g, p, .5) for q, d, f, g, p, s in ((51.0, 2.6, 62, -24, .2, 72), (55.6, 2.2, 84, -26, .1, 73), (57.2, 1.6, 55, -23, .15, 74), (64.0, 2.4, 48, -29, -.1, 75))]
    for i, q in enumerate(TM['s08']): put(clack(80 + i, 1.), 58 + q, -10.5 + .5 * i, -.25 + .08 * i, .9); put(boom(70, 28, 1.8, .06, .2, 86 + i), 58 + q, -13, -.1, .5, bus=L); put(powerdown(1.5, 330 - 28 * i, 92 + i), 58 + q + .02, -20, -.15, .6)
    put(clack(99), 58 + TM['s08lan'], -20, .35, .3); put(whoosh(.35, 900, 300, .7, .1, seed=98), 58 + TM['s08lan'], -27, .35, .2)
    # ---- 09 只剩一盏：灯焰，两次差点断气
    n = S(7.5); t = T(n); fl = np.ones(n); 
    for a, d in ((1.35, .62), (4.65, .80)): fl *= 1 - d * np.exp(-((t - a) / .13) ** 2) - .35 * d * np.exp(-((t - a - .32) / .07) ** 2)
    put(hum(n, 100., 101, .9) * fl, 65., -30, .12, .1, bus=A); put(crackle(n, 7., 102, 1200, 6000) * fl[:, None], 65., -30, .12, .2, bus=A); [put(zap(S(.16), 103 + i), 65 + a - .06, -29, .12, .3) for i, a in enumerate((1.35, 1.67, 4.65, 4.97))]
    # ---- 10 / 11 脚步；冰裂；花开
    for i, q in enumerate(STEPS): put(step(110 + i), 72.5 + q, -20 + (i % 2) * -1.5, .12 * (-1) ** i, .12)
    r = rng(120); ts = 84.4 + 5.5 * np.sort(r.random(150) ** .6); [put(modes(r.uniform(1800, 5200) * np.array([1, 1.71, 2.9]), [.02, .012, .008], [1, .7, .4], .10, int(k)), q, -35 + 6 * (q - 84.4) / 5.5 + r.normal(0, 2), r.uniform(-.6, .6), .3) for k, q in enumerate(ts)]; n = S(5.6); put(norm(spec(noise(n, 121), lambda f, t: bp(lambda u: 500 * 2 ** (u * .62), .9)(f, t))) * env([(0, 0), (1, .12), (4, .4), (5.55, 1), (5.6, 0)], n)[:, None], 84.4, -19, 0, .35); put(whoosh(2.6, 60, 420, .8, .985, seed=122, tail=3.), 87.4, -12, bus=L)
    # ---- 12 灯潮：一千盏灯由近及远点燃
    put(boom(110, 27, 4.2, .12, .4, 130), 90., -4.5, 0, .4, bus=L); l = np.array(TM['s12l']); r = rng(131); u = np.sort(r.random(190)); tl = np.interp(u, (l - l[0]) / (l[-1] - l[0]) + np.arange(len(l)) * 1e-9, np.arange(len(l)) * .05); FB = [flame(.35 + .1 * k, 132 + k) for k in range(5)]
    [put(FB[r.integers(5)], 90 + q, -23 - 5 * q / 5 + r.normal(0, 2), r.uniform(-.9, .9), .35) for q in tl]; [put(flame(.8, 138 + i), 90.02 + a, -13, p, .3) for i, (a, p) in enumerate(((.0, 0), (1.0, -.4), (2.5, .45), (3.0, -.15), (4.0, .1)))]; [put(boom(90, 30, 2.2, .08, .3, 145 + i), 90 + a, g, 0, .3, bus=L) for i, (a, g) in enumerate(((1.0, -13), (2.5, -11), (3.0, -12), (4.0, -10)))]; n = S(5.); put(norm(spec(noise(n, 140), lambda f, t: 1 / (1 + (f / (200 + 700 * np.clip(t / 3, 0, 1))) ** 2))) * env([(0, .2), (3, 1), (5, .6)], n)[:, None], 90., -23, bus=A)
    # ---- 13 菊城：五次开花
    for i, q in enumerate(TM['s13']):
        a = 95 + q; put(boom(115, 25 + i, 3.6, .11, .45, 150 + i), a, -7 + .7 * i, 0, .45, bus=L); put(whoosh(1.5, 5200, 700, 1.0, .06, seed=156 + i), a, -15, 0, .5); r = rng(160 + i); m = 90 + 30 * i; tg = a + r.exponential(.42, m); X = grains(tg, [1568, 1760, 2349, 2637, 3520, 4699], db(-34) * r.lognormal(0, .5, m), np.clip((tg - a) * r.choice((-1, 1), m), -.95, .95), .5, 170 + i); F += X; WH += X * .8
    n = S(10.); put(norm(spec(noise(n, 176), lambda f, t: 1 / (1 + (f / 120) ** 2) + .05 * bp(lambda u: 900 + 0 * u, 1.)(f, t))) * env([(0, .2), (8, 1), (10, .8)], n)[:, None], 95., -24, bus=A)
    # ---- 14–21 混剪
    n = S(2.); [put(zap(S(max(b, 0) - max(a, 0)) if b < 2 else S(2 - a), 180 + 4 * i + j), 105 + a, (-17, -21, -24, -26)[i], (-.6, .6, -.2, .3)[i], 0, .55) for i, bb in enumerate(TM['s14']) for j, (a, b) in enumerate(bb)]; [put(clack(196 + i, .8), 105 + a, -20, p, 0, .9) for i, (a, p) in enumerate(((.5, .7), (1.0, -.5), (1.5, .3), (1.75, .5)))]
    [put(flame(.35 + .08 * (6 - i), 200 + i), 107 + q, -22 + 1.7 * (6 - i), (-.45, -.1, .2, .35, .45, .3, .1)[i], .3) for i, q in enumerate(TM['s15'])]
    r = rng(210); ts = 109 + 1.6 * np.sort(r.random(240)); X = np.zeros((N, 2), np.float32); GB = [glass(p, .22, i) for i, p in enumerate((1175, 1397, 1568, 1760, 2093, 2349, 2794, 3136, 3520, 4186))]; [place(X, GB[int(np.clip((q - 109) / 1.6 * 8 + r.normal(0, .8), 0, 9))], q, db(-31 + r.normal(0, 2)), r.uniform(-.8, .8)) for q in ts]; F += X; WH += X * .6; put(flame(1.4, 211), 110.12, -12, 0, .5); put(glass(1760., 2.4), 110.12, -20, 0, .7)
    n = S(2.4); put(wind(n, 220, 620., .5, .2) * env([(0, 0), (.25, 1), (1.9, 1), (2.4, 0)], n)[:, None], 110.9, -20, bus=A); put(filt(crackle(n, 240., 221, 2600, 9000), 3000, 'high') * env([(0, 0), (.4, 1), (2, .8), (2.4, 0)], n)[:, None], 110.9, -36, bus=A)
    r = rng(230); [put(whoosh(r.uniform(.8, 1.3), 180, r.uniform(700, 1600), .7, .35, p, p * 1.2, 231 + i), 112.9 + 1.25 * i / 12, -21 + r.normal(0, 1.5), 0, .35) for i, p in enumerate(r.uniform(-.8, .8, 12))]
    for i in range(7): q = TM['s19'][i]; put(boom(140, 34, 1.3, .07, .6, 240 + i), 114.5 + q, -10 if i == 6 else -13, (.5, .3, -.3, -.5, -.3, .3, 0)[i], .2, bus=L); put(flame(1.0, 250 + i), 114.5 + q, -14, (.5, .3, -.3, -.5, -.3, .3, 0)[i], .2)
    n = S(1.42); put(sat(norm(spec(noise(n, 258), lambda f, t: 1 / (1 + (f / 520) ** 1.6))) * 2.2, 1.2) * env([(0, 0), (.25, .3), (.8, 1), (1.38, 1), (1.42, 0)], n)[:, None], 114.58, -13)
    n = S(1.6); put(wind(n, 260, 300., .5, .8) * env([(0, 0), (.1, 1), (1.5, 1), (1.6, 0)], n)[:, None], 115.95, -20, bus=A); put(breath(1.25, True, 262), 117.62, -17, 0, .0, .25); put(breath(.9, False, 263), 119.0, -20, 0, 0, .25)
    # ---- 22 舰队
    put(boom(90, 22, 5., .2, .4, 270), 120., -5, 0, .4, bus=L); n = S(11.); x = spec(noise(n, 271), lambda f, t: 1 / (1 + (f / (70 + 260 * np.clip((t - 3.9) / 6, 0, 1) + 900 * np.clip((t - 9.6) / 1.4, 0, 1) ** 2)) ** 2)); put(sat(norm(x) * 1.6, 1.1) * env([(0, .3), (2, .8), (3.8, .45), (4.1, .75), (9.5, .85), (10.95, 1.25), (11., 0)], n)[:, None], 120., -13)
    for i, q in enumerate(TM['s22h']): put(boom(150, 30, 1.6, .08, .6, 280 + i), 120 + q, -8 if i == 6 else -12, .1 * (i - 3), .3, bus=L); put(flame(1.2, 290 + i), 120 + q, -14, .1 * (i - 3), .3)
    ft = np.array(TM['s22f']); r = rng(300); [put(FB[r.integers(5)], 120 + q, -25 + r.normal(0, 2), np.clip(r.normal(0, .5), -.95, .95), .35) for q in ft[np.linspace(0, len(ft) - 1, 150).astype(int)]]; put(whoosh(1.15, 120, 5200, 1.2, .97, seed=301, tail=2.6), 129.86, -9)
    # ---- 23 跃迁
    r = rng(310); [put(whoosh(.28, 6500, 420, .5, .10, p, p, 311 + i), 131 + .10 + .46 * i / 26, -20, 0, .25) for i, p in enumerate(r.uniform(-.95, .95, 26))]; put(boom(170, 21, 6., .22, .5, 340), 131.74, -2.5, 0, .5, bus=L); put(whoosh(2.2, 9000, 500, 1.4, .02, seed=341), 131.74, -10, 0, .5)
    n = S(2.0); put(norm(spec(noise(n, 342), lambda f, t: bp(lambda u: 260 * 2 ** (u * 1.6), .55)(f, t) + bp(lambda u: 1040 * 2 ** (u * 1.6), .4)(f, t))) * env([(0, 0), (.2, .7), (1.6, .8), (2.0, 0)], n)[:, None], 131.8, -20, 0, .3); put(whoosh(.9, 200, 6000, .9, .97, seed=343, tail=3.), 132.86, -15); put(glass(2349., 4.), 133.78, -24, .0, .9)
    # 百花齐放：96 朵花各一粒清音，越往外音越高，落点与左右位置取自画面
    sc = [1174.7, 1480., 1760., 2349.3, 2960., 3520., 4698.6]; bk = [glass(p, 1.5, 400 + i) for i, p in enumerate(sc)]; b = np.array(TM['s24b']); r = rng(352)
    for t, x in zip(b, TM['s24x']): i = int(np.clip((t - b.min()) / np.ptp(b) * 5.2 + r.normal(0, .7), 0, 6)); put(bk[i], 134 + t + .02, -35 + r.normal(0, 2.2) - .8 * i, x, .8)
    r = rng(350); ts = 134.2 + 7.4 * r.random(46); X = grains(ts, [2349, 2960, 3520, 4699, 5274], db(-42) * r.lognormal(0, .4, 46), r.uniform(-.9, .9, 46), 1.8, 351); F += X; WH += X
    # ---- 26 日蚀之菊
    put(glass(1174.7, 5.), 144.56, -22, -.35, .9); put(boom(60, 29, 4.5, .1, .15, 360), 144.56, -17, 0, .4, bus=L); put(whoosh(2.0, 160, 1900, 1., .62, -.6, .6, 361), 145.1, -16, 0, .5); put(boom(85, 27, 5., .16, .3, 362), 146.0, -9, 0, .5, bus=L); n = S(5.4); put(norm(spec(noise(n, 363), lambda f, t: 1 / (1 + (f / 260) ** 2) * (1 + .4 * np.sin(2 * np.pi * .5 * t)))) * env([(0, 0), (1.2, 1), (4, .5), (5.4, 0)], n)[:, None], 145.5, -25, bus=A)
    # ---- 25 尾声：无线电那头是地球；然后，满天花开
    n = S(6.2); st = filt(noise(n, 370, 1)[:, 0], (420, 3600), 'band'); rr = rng(371); g = np.interp(T(n), np.linspace(0, 6.2, 90), .65 + .35 * rr.random(90)); put(norm(st * g) * env([(0, 0), (.02, 1), (.35, .30), (5.45, .30), (5.5, 1), (5.75, .8), (5.78, 0), (6.2, 0)], n), 151.45, -25, .0, .05); put(modes([1480], [9.], [1], .12, 372), 151.42, -30); put(modes([1110], [9.], [1], .16, 373), 157.05, -30); n = S(13.6); put(norm(spec(noise(n, 374), lambda f, t: 1 / (1 + (f / 85) ** 3))) * env([(0, 0), (1.5, 1), (13.6, .8)], n)[:, None], 151.4, -30, bus=A)
    bt, bz, bx = map(np.array, (TM['s25t'], TM['s25z'], TM['s25x'])); BB = [boom(120 - 8 * k, 30, 1.9 + .25 * k, .10, .5, 380 + k) for k in range(5)]; FW = [flame(1.1, 386 + k) for k in range(4)]; r = rng(390); put(boom(95, 27, 4.2, .16, .35, 391), 151 + bt[0], -10, 0, .7, bus=L); put(glass(1760., 4.), 151 + bt[0], -19, 0, .9)
    for i in range(1, len(bt)): q = 151 + bt[i]; q < 164.95 and (put(BB[i % 5], q, np.clip(-17 + 20 * np.log10(bz[i] / .05) * .6 - 5 * i / len(bt), -30, -12), np.clip(bx[i] * 2 - 1, -.9, .9), .5, bus=L), put(FW[i % 4], q, -25 + r.normal(0, 1.5), np.clip(bx[i] * 2 - 1, -.9, .9), .5))
    n = S(4.1); put(norm(spec(noise(n, 392), lambda f, t: 1 / (1 + (f / (120 + 2600 * np.clip(t / 4, 0, 1) ** 2)) ** 1.6))) * env([(0, 0), (1.5, .12), (3.2, .5), (4.08, 1), (4.1, 0)], n)[:, None], 160.9, -9)
    n = S(5.6); put(hum(n, 100., 400, .7) * env([(0, 0), (.05, 1.6), (.5, 1), (4.2, 1), (5.4, 0), (5.6, 0)], n), 166.3, -36, 0, .1, bus=A)
    h, m = ir(3.8, .035, .5, 21), ir(1.5, .010, .8, 22, .8); W = conv(filt(WH, 70, 'high'), h) * .8 + conv(filt(WM, 90, 'high'), m) * .9; cut = np.ones(N, np.float32)
    for a, b, v in ((43.95, 44.25, .10), (141.97, 144.5, 0.), (164.995, 165.4, 0.)): i, j = S(a), S(b); cut[i:j] = np.minimum(cut[i:j], v if v == 0 else np.linspace(1, 1, j - i) * v); k = S(.02); cut[i - k:i] = np.linspace(1, cut[i], k)
    return dict(amb=A * cut[:, None], fx=F * cut[:, None], lfe=filt(L, 24, 'high') * cut[:, None], fxw=W * cut[:, None])
import re
STEPS = [float(x) for x in TM.get('steps', .18 + np.arange(9) / 1.55)]
if __name__ == '__main__':
    import time; q = time.time(); B = build(); print('合成', round(time.time() - q, 1), 's')
    for k, v in B.items(): np.save(f'{sys.argv[1]}/{k}.npy', v.astype(np.float16)); print(k, round(lufs(v), 1), round(float(np.abs(v).max()), 2))
    m = sum(B.values()); t, l = lufs(m, True); print(' '.join(f'{int(a)}:{l[(t >= a) & (t < a + 4)].max():.0f}' for a in range(0, 169, 4)))
