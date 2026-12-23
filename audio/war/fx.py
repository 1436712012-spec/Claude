"""《永不过时》音效：全部合成，时刻取自镜头代码的帧号。python3 fx.py [组名…] 并行写入 out/war/sfx/<组>.npy（干声、厅堂、旷野三路）。"""
import time
from concurrent.futures import ProcessPoolExecutor
from band import *
import sfx as X
from sfx import modal, slow, pts, sweep, arc, whoosh, riser, boom, thunder, blast, shot, link, icecrack, ping, tick, beamhum, cymswell, unit, clunk, powerdown, groan
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'out', 'war', 'sfx'); os.makedirs(OUT, exist_ok=True); G = {}
F = lambda s, f: (s + f) / FPS
CUTS = (F(1160, 39), F(1400, 156))          # 核爆白场结束、网吧收尾：两处一刀切断
class Bus:
    def __init__(s): s.o = np.zeros((3, N, 2), np.float32)
    def put(s, t, x, g=0., p=0., h=None, k=None):
        x = (pan(x, p) if x.ndim == 1 else x) * np.float32(db(g))
        for c in CUTS:
            if t < c - .004 < t + len(x) / SR: i = int((c - t) * SR); x = x.copy(); x[i:] *= np.exp(-np.arange(len(x) - i) / SR / .012).astype(np.float32)[:, None]
        put(s.o[0], t, x); h is None or put(s.o[1], t, x, db(h)); k is None or put(s.o[2], t, x, db(k)); return s
def group(f): G[f.__name__] = f; return f

# ───── 发声体 ─────
def click(r, up=False): return nrm(tick(r, 2900 if up else 2300) + np.concatenate([np.zeros(int(.004 * SR)), tick(r, 1500)])[:len(tick(r))] * .5)
def blip(fs, d=.045, w=.5, r=None):  # 老界面提示音
    o = []
    for f in fs: n = int(d * SR); o.append(fade(nrm(saw(f, n, 0) - saw(f, n, w)) * np.exp(-np.arange(n) / SR / (d * .8)).astype(np.float32), .001, .006))
    x = np.concatenate(o); return nrm(flt(np.repeat(x[::4], 4)[:len(x)], 'lp', 7000))
def pixin(r): t = tt(.42); n = len(t); return nrm(np.repeat(r.random(n // 6 + 1) * 2 - 1, 6)[:n] * np.exp(-t / .012) * .5 + np.sin(2 * np.pi * 15734 / 2 * t) * .04 * np.exp(-t / .2) + (saw(1320, n) - saw(1320, n, .5)) * .10 * (t < .05))  # 切回像素：短促的电流声
def slam(r, z=1.):  # 建筑落地：重量、混凝土、钢架回响
    t = tt(1.7); n = len(t); return nrm(sat(boom(.8 * z, r, 96, 30, 1.7, 1.1)[:n] * 1.2 + modal(np.array([71, 118, 183, 276, 401, 588, 870, 1290]) * (.92 + r.random() * .16), [.7, .6, .5, .42, .34, .26, .18, .12], [.9, .8, .7, .6, .45, .35, .22, .15], 1.7, r) * .45 + unit(sweep(unit(pink(n, r)), 'lp', 300 + 5200 * np.exp(-t / .06))) * np.exp(-t / .22) * 1.6, 1.5))
def engine(d, r, f=31, load=.6, bright=1.):  # 柴油机：爆震脉冲串激励车体，加履带的金属碎响
    n = int(d * SR); rp = f * (1 + slow(n, 1.1, r, .05)) * np.linspace(1, 1 + .15 * load, n); ph = np.cumsum(rp) / SR; w = sum(np.exp(-((ph * m + o) % 1) * k) * a for m, o, k, a in ((1, 0, 9, 1), (1, .37, 11, .7), (1, .71, 10, .85), (2, .1, 14, .35))) - .3
    y = unit(flt(np.tanh(w.astype(np.float32) * 2) * (1 + slow(n, 21, r, .3)), 'lp', 900 * bright)); y = eq(y, ('hp', 34, .8), ('pk', 74, 1.4, 6), ('pk', 210, 1.2, 3), ('pk', 620, 1.4, 4)); c = np.abs(np.sin(np.pi * np.cumsum(f * .42 * (1 + slow(n, 3, r, .08))) / SR)) ** 14
    return nrm(y + band_(n, 900, 5200, r) * c * 1.1 * load + unit(flt(brown(n, r), 'lp', 260)) * .5)
band_ = X.band
def tankby(r, d=1.6, near=1., dirn=1):  # 坦克贴身掠过
    x = engine(d, r, 34 + r.random() * 8, .9, 1.6); t = np.arange(len(x)) / SR - d * .5; a = 1 / (1 + (t / (.16 / near)) ** 2) ** .8; return pan(nrm(sweep(x, 'lp', 300 + 7000 * a) * a.astype(np.float32)), np.clip(t / .35, -1, 1) * .85 * dirn)
def cannon(r, z=1.): t = tt(1.5); n = len(t); return nrm(sat(shot(r, 1.)[:n] if len(shot(r)) >= n else np.concatenate([X.shot(r, 1.2), np.zeros(n - len(X.shot(r)))]) , 1.4) * 1.0 + boom(.7 * z, r, 130, 34, 1.5, 1.4)[:n] * 1.25 + unit(sweep(unit(pink(n, r)), 'lp', 260 + 6500 * np.exp(-t / .05))) * np.exp(-t / .20) * 2.2)
def whistle(d, r): t = tt(d); f = 2300 * (.42 ** (t / d)); return nrm(np.sin(2 * np.pi * np.cumsum(f * (1 + .01 * np.sin(2 * np.pi * 9 * t))) / SR) * (t / d) ** 1.2 * .8 + sweep(band_(len(t), 200, 9000, r), 'bp', f, 6) * (t / d))
def zap(r, d=.32): t = tt(d); n = len(t); return nrm(arc(d, r) * 1.0 + band_(n, 900, 14000, r) * np.exp(-t / .010) * 3.2 + np.sin(2 * np.pi * np.cumsum(90 + 900 * np.exp(-t / .012)) / SR) * np.exp(-t / .05) * .9)
def servo(d, f, r): t = tt(d); u = t / d; n = len(t); return nrm(flt(saw(f * (1 + .35 * np.sin(np.pi * u)), n) + .5 * saw(f * 2.02 * (1 + .35 * np.sin(np.pi * u)), n), 'bp', 1400, .8) * np.sin(np.pi * u) ** .5)

@group
def opening(B, r):  # 像素 → 俯冲 → 落地
    n = int(6.0 * SR); t = np.arange(n) / SR; hum = np.sin(2 * np.pi * 50 * t) * .5 + np.sin(2 * np.pi * 100 * t) * .35 + np.sin(2 * np.pi * 7867 * t) * .02; B.put(0, (hum * np.interp(t, [0, .05, 2.6, 3.4], [0, 1, 1, 0])).astype(np.float32), -33)
    B.put(F(0, 12), click(r), -15).put(F(0, 35), click(r, True), -18); [B.put(F(0, 36 + i * 1.1), blip([1175 * 2 ** (i / 24)], .025), -28, (i % 4 - 1.5) * .3) for i in range(16)]; B.put(F(0, 36), blip([784, 1175], .06), -21)
    B.put(F(0, 66), click(r), -9, h=-14).put(F(0, 67), blip([587, 880, 1175], .05), -19)
    B.put(F(0, 68), whoosh(2.35, .90, 160, 2600, r, .7, -.3, .3, 3.0), -9, h=-10).put(F(0, 70), riser(2.08, r, 200, 6500, 'D3', .5), -13, h=-12); t = tt(2.1); x = np.repeat(r.random(len(t) // 40 + 1) * 2 - 1, 40)[:len(t)]; B.put(F(0, 68), nrm(sweep(x.astype(np.float32), 'hp', 300 + 5000 * (t / 2.1) ** 2) * (1 - t / 2.1)), -25)  # 像素颗粒越来越细
    B.put(F(0, 120), boom(1.2, r, 120, 28, 3.0, 1.2), -6, h=-12, k=-14).put(F(0, 120), slam(r), -11, h=-10); B.put(F(0, 118), engine(1.95, r, 33, .8), -17, -.2, h=-16).put(F(0, 118), engine(1.95, r, 38, .7), -19, .4, h=-16)

@group
def build(B, r):  # 造、爆
    for s in (160, 280, 680, 740, 840, 880): B.put(F(s, 0), pixin(r), -17).put(F(s, 0), blip([1568, 1175], .035), -24)
    for i, (b, x, z) in enumerate(((1, -30, 13), (2, 26, 20), (3, -8, 11), (4, -34, 11), (5, 2, 13), (6, 36, 11), (7, -13, 6), (7.5, 13, 6), (8, -52, 6), (8.5, 55, 6), (9, -58, 7), (9.5, 58, 7))): B.put(F(160, b * 10), slam(r, .6 + z / 26), -9 + (z > 12) * 1.5 - (z < 8) * 2, np.clip(x / 60, -.8, .8), h=-12, k=-16); B.put(F(160, b * 10 - 5), whoosh(.24, .92, 300, 1800, r, .9, x / 60, x / 60), -20)
    [B.put(F(160, 98 + i * 2.2), zap(r, .3), -11, (-.4, .4, 0)[i % 3], h=-14) for i in range(9)]; B.put(F(160, 98), powerdown(300, .8, r)[::-1].copy(), -20, h=-14)
    B.put(F(280, 9), groan(.9, r, 46), -15, h=-10).put(F(280, 10), nrm(engine(.7, r, 60, .2)), -19).put(F(280, 26), clunk(1.3, r), -9, h=-10); B.put(F(280, 12), engine(2.85, r, 34, 1, 1.4) * pts(int(2.85 * SR), (0, .25), (1.4, .8), (2.8, 1)), -13, h=-18)
    [B.put(F(280, 34 + i * 5.2), tankby(r, 1.3, 1, 1 if i % 2 else -1), -13 + i * .3) for i in range(8)]

@group
def horde(B, r):  # 选
    for i in range(6): [B.put(F(360, i * 10 + j * .32), slam(r, .5), -20 + i * 1.6 - j * .8, ((j * 37) % 17) / 8.5 - 1, h=-12, k=-14) for j in range(min(1 + i * 2, 7))]
    B.put(F(360, 58), click(r), -11).put(F(360, 60), blip([988, 1319, 1976], .05), -17); t = tt(.42); B.put(F(360, 60), nrm(np.sin(2 * np.pi * np.cumsum(400 + 2400 * (t / .42)) / SR) * (t / .42)), -25); B.put(F(360, 70), clunk(1.6, r), -6, h=-8, k=-12)
    [B.put(F(360, 70 + abs(r.normal(0, 5))), clunk(.5, r), -22 - 6 * r.random(), r.random() * 1.8 - .9, h=-10) for _ in range(26)]
    B.put(F(360, 71), engine(2.05, r, 29, .7), -16, -.4, k=-14).put(F(360, 71), engine(2.05, r, 35, .7), -16, .4, k=-14)

@group
def charge(B, r):  # 冲
    [B.put(F(480, 0), engine(5.05, r, f, 1, 1.5), -15, p, h=-20) for f, p in ((33, -.35), (41, .4))]; B.put(F(480, 0), tankby(r, 1.7, .5, -1), -11)
    B.put(F(480, 20), cannon(r, 1.2), -1.5, -.1, h=-10, k=-10).put(F(480, 22), cannon(r, .8), -12, .5, h=-10, k=-10)
    [B.put(F(520, f) + .05, blast(r, 1.0, .25), -6, p, h=-14, k=-10) for f, p in ((8, -.6), (18, .5), (24, -.2), (30, .7), (35, -.7))]
    [B.put(F(560, 10 + i * .36), cannon(r, .9), -8.5 + (i == 0) * 3, (i * 5 % 9) / 4.5 - 1, h=-12, k=-10) for i in range(9)]; [B.put(F(560, 18 + (i * 7 % 18) * 1.15), blast(r, 1.2, .35), -12, r.random() * 1.6 - .8, h=-14, k=-9) for i in range(14)]; B.put(F(560, 12), whoosh(.5, .2, 3000, 700, r), -18)

@group
def tesla(B, r):  # 电、切
    n = int(1.15 * SR); t = np.arange(n) / SR; u = t / 1.15; B.put(F(600, 0), nrm((saw(60 * 2 ** (u * 2.6), n) + .6 * np.sin(2 * np.pi * np.cumsum(240 * 2 ** (u * 3.2)) / SR)) * u ** 1.6 * (.7 + .3 * np.sign(np.sin(2 * np.pi * 50 * t)))), -14, h=-14)
    [B.put(F(600, 10 + i * 1.6), zap(r, .16), -23 + i * .7, r.random() - .5, h=-14) for i in range(11)]; B.put(F(600, 28), boom(1.1, r, 150, 30, 2.4, 1.4), -7, h=-12, k=-12); B.put(F(600, 28), thunder(r, 1.), -10, k=-10)
    [B.put(F(600, 28 + i * 3.2), zap(r, .42), -8 - (i % 3), (-.5, .1, .5)[i % 3], h=-12, k=-16) for i in range(15)]; [B.put(F(600, 31 + i * 5.0), blast(r, .9, .15), -11, (-.5, 0, .5)[i % 3], h=-14, k=-12) for i in range(9)]
    for i in range(4): B.put(F(680, 10 + i * 5), ping(1175 * (1, 1.5, 2, 2.4)[i], r, 1.4, 1.4), -9, -.6 + i * .4, h=-8); B.put(F(680, 10 + i * 5), whoosh(.22, .5, 900, 6000, r, 1.2, -.6 + i * .4, -.2 + i * .4), -17)
    n = int(1.13 * SR); t = np.arange(n) / SR; B.put(F(680, 30), nrm(beamhum(1.13, 147, r, 3600)[:n] * .8 + pan(band_(n, 2200, 12000, r) * .7, np.linspace(-.8, .8, n))) * fade(np.ones(n), .01, .06)[:, None], -5, h=-14); B.put(F(680, 30), zap(r, .3), -10); [B.put(F(680, 32 + i * 1.75), blast(r, .8, .2, 1.8), -9.5, -.8 + i * .114, h=-14, k=-12) for i in range(15)]

@group
def sky(B, r):  # 飞艇、轰炸
    n = int(4.2 * SR); t = np.arange(n) / SR; x = sum(saw(f * (1 + slow(n, .7, r, .004)), n, r.random()) for f in (49, 49.6, 73.2, 98.3)); x = nrm(flt(x, 'lp', 520, n=2) * (1 + .35 * np.sin(2 * np.pi * 11.3 * t)) * np.interp(t, [0, 2.2, 3.4, 4.2], [.5, 1, .8, 0])); B.put(F(740, 0), x, -12, -.1, h=-14, k=-14); B.put(F(740, 14), groan(1.8, r, 30), -17, .2, h=-10, k=-10); B.put(F(740, 48), clunk(1.8, r), -5, h=-8, k=-10)
    [B.put(F(800, -16 + i * 4.4), whistle(.62, r), -21, r.random() - .5, k=-14) for i in range(9)]; [B.put(F(800, 0) + i * .092, blast(r, 1.0 + .4 * r.random(), .10 + .2 * (i % 2)), -9 - 1.5 * (i % 2), np.sin(i * 1.9) * .6, h=-14, k=-10) for i in range(18)]

@group
def warp(B, r):  # 闪、控
    B.put(F(840, 0), boom(.9, r, 90, 34, .33, 1)[::-1].copy(), -14); t = tt(.42); B.put(F(840, 0), nrm(np.sin(2 * np.pi * np.cumsum(180 + 3800 * (t / .42) ** 3) / SR) * (t / .42) ** 2 + band_(len(t), 2000, 12000, r) * (t / .42) ** 4), -13)
    B.put(F(840, 10), boom(1.2, r, 170, 29, 2.2, 1.5), -6, h=-10, k=-12).put(F(840, 10), X.shards(r, 60, 1.6, .2, 2600, 11000), -15, h=-10); [B.put(F(840, 11 + i * 1.3), zap(r, .24), -14, np.sin(i * 2.4) * .8, h=-12) for i in range(1, 7)]
    [B.put(F(840, 27 + i % 3 + i * .15), cannon(r, 1), -9, np.sin(i * 2.4) * .7, h=-12, k=-14) for i in range(6)]; [B.put(F(840, 30 + i % 3 + i * .2), blast(r, 1.1, .05), -9, np.sin(i * 1.7) * .8, h=-12, k=-10) for i in range(6)]
    n = int(3.35 * SR); t = np.arange(n) / SR; w = sum(np.sin(2 * np.pi * np.cumsum(f * (1 + .012 * np.sin(2 * np.pi * v * t))) / SR) * a for f, v, a in ((55, .9, 1), (58.3, 1.3, .8), (466, 4.6, .25), (493.9, 5.1, .22), (1244, 6.2, .08))); B.put(F(880, 0), pan(nrm(w * np.interp(t, [0, .8, 3.1, 3.35], [.2, 1, 1, 0])), np.sin(2 * np.pi * .7 * t) * .5), -14, h=-10, k=-12)
    B.put(F(880, 20), whoosh(1.7, .18, 260, 1700, r, .8, -.2, .6), -9, h=-8, k=-10).put(F(880, 20), boom(1, r, 80, 26, 2.4, .5), -8, k=-12); [B.put(F(880, 30 + i * 2.4), servo(.5, 95 + 20 * r.random(), r), -19, r.random() * 1.6 - .8, h=-14) for i in range(11)]; [B.put(F(880, 62 + i * .7), cannon(r, 1), -7, r.random() * 1.6 - .8, h=-12, k=-12) for i in range(6)]

@group
def final(B, r):  # 倒数、五记大招
    for i in range(4): B.put(F(960, i * 10), blip([(587, 698, 784, 880)[i]] * 2, .09, .25), -7, h=-16).put(F(960, i * 10), pixin(r), -19)
    [B.put(F(1000, f), thunder(r, 1., 2.2), -1.5 - (i % 3) * 1.5, np.sin(i * 2.2) * .7, h=-14, k=-10) for i, f in enumerate((1, 6, 10, 15, 20, 24, 27, 30, 34))]; [B.put(F(1000, f), zap(r, .3), -5 + 2 * (i == 0), np.sin(i * 2.2) * .7) for i, f in enumerate((1, 6, 10, 15, 20, 24, 27, 30, 34))]
    n = int(1.6 * SR); t = np.arange(n) / SR; B.put(F(1040, 3), nrm(sat(unit(sweep(unit(pink(n, r)) + .7 * unit(brown(n, r)), 'lp', 500 + 5500 * np.minimum(t / .5, 1))) * np.interp(t, [0, .12, 1.4, 1.6], [0, 1, 1, 0]) * (1 + slow(n, 28, r, .35)), 1.6)), -7, h=-14, k=-12); B.put(F(1040, 4), boom(1.2, r, 100, 28, 2.0, 1.), -8, k=-14)
    n = int(1.7 * SR); t = np.arange(n) / SR; B.put(F(1080, 0), nrm(sum(saw(f * (1 + .01 * np.sin(2 * np.pi * 5 * t + k)), n) for k, f in enumerate((58.3, 61.7, 87.3, 233, 247))) * (.55 + .45 * np.sin(2 * np.pi * 7.2 * t))), -9, h=-10, k=-12); B.put(F(1080, 0), whoosh(1.6, .35, 220, 2600, r, .8), -10, h=-10); [B.put(F(1080, i * 10), boom(.8, r, 84, 27, 1.4, .8), -5) for i in range(4)]
    n = int(1.8 * SR); t = np.arange(n) / SR; B.put(F(1120, 0), pan(nrm(sweep(unit(pink(n, r)), 'bp', 420 * (1 + .55 * np.sin(2 * np.pi * 1.9 * t)) + 160, .9) * np.interp(t, [0, .3, 1.6, 1.8], [.4, 1, 1, 0])), np.sin(2 * np.pi * 1.9 * t) * .7), -2, h=-14, k=-12); [B.put(F(1120, 4 + i * 4), groan(.6, r, 50 + 30 * r.random()), -18, r.random() * 1.6 - .8, h=-12) for i in range(8)]
    B.put(F(1160, 0), whistle(.42, r), -15, .1); B.put(F(1160, 10), boom(1.6, r, 140, 22, 3.0, 1.6), -1, k=-10); B.put(F(1160, 10), blast(r, 2.4, .05, 3.0), -3, h=-10, k=-8); B.put(F(1160, 12), thunder(r, .9, 3.2), -5, k=-8); n = int(.8 * SR); t = np.arange(n) / SR; B.put(F(1160, 20), nrm(np.sin(2 * np.pi * 3520 * t) * (t / .8) ** 1.5), -24)

@group
def legacy(B, r):  # 影子：荒漠、机甲、悬浮艇、六足
    n = int(8.4 * SR); t = np.arange(n) / SR; B.put(F(1200, 0), np.stack([nrm(sweep(unit(pink(n, r)), 'bp', 380 * (1 + .4 * slow(n, .35, r)), .7)) for _ in range(2)], 1) * np.interp(t, [0, .8, 7.4, 8.35], [0, 1, .8, 0])[:, None].astype(np.float32), -22)
    [B.put(F(1200, 6 + i * 10.5), slam(r, .5), -19 + min(i, 6) * .6, (-.5, .45, -.1)[i % 3], h=-12, k=-12) for i in range(18)]; [B.put(F(1200, 4 + i * 10.5), servo(.34, 130, r), -26, (-.5, .45, -.1)[i % 3], h=-14) for i in range(18)]
    x = nrm(sum(np.sin(2 * np.pi * np.cumsum(f * (1 + .01 * slow(n, 2, r))) / SR) * a for f, a in ((73.4, 1), (110.3, .6), (293, .14), (441, .1))) * np.interp(t, [0, 1.2, 3, 7.4, 8.35], [0, .7, 1, .7, 0])); B.put(F(1200, 0), x, -22, .25, h=-14); [B.put(F(1200, 10 + i * 3.1), tick(r, 900 + 500 * r.random()), -27, -.5 + .4 * r.random(), h=-12) for i in range(48)]; B.put(F(1200, 66), whoosh(3.6, .6, 140, 700, r, .7, -.2, .2, 1.6), -21, k=-12)

@group
def cafe(B, r):  # 网吧：显像管、键盘、鼠标、低低的人声
    n = int(6.5 * SR); t = np.arange(n) / SR; e = np.interp(t, [0, .06, 6.2, 6.5], [0, 1, 1, 0]); B.put(F(1400, 0), ((np.sin(2 * np.pi * 50 * t) * .5 + np.sin(2 * np.pi * 100 * t) * .4) * e).astype(np.float32), -31); w = np.interp(t, [0, 2, 5, 6.5], [0, .35, 1, 1])
    crowd = np.stack([sum(sweep(unit(pink(n, r)), 'bp', f * (1 + .25 * slow(n, 4.5, r)), 3) * np.clip(.4 + slow(n, 5.2, r, .9), 0, 2) for f in (320, 520, 760, 1150, 1900)) for _ in range(2)], 1); B.put(F(1400, 0), nrm(crowd * w[:, None]), -24, h=-10); x = nrm(engine(6.5, r, 47, .0) * w); B.put(F(1400, 0), flt(x, 'lp', 300), -33)
    q = .15
    while q < 6.3: B.put(F(1400, 0) + q, click(r, r.random() > .5) if r.random() < .4 else nrm(tick(r, 1200 + 900 * r.random()) + np.sin(2 * np.pi * 210 * tt(.06)) * np.exp(-tt(.06) / .012) * .4), -21 - 7 * r.random() + 1.5 * w[int(q * SR)], r.random() * 1.6 - .8, h=-12); q += (.05 + r.exponential(.16)) / (1 + w[int(min(q, 6.4) * SR)] * 1.6)
    B.put(F(1400, 84), click(r), -12); B.put(F(1400, 150), click(r), -8).put(F(1400, 118), riser(1.58, r, 220, 5000, 'A2', .5), -17, h=-12)

@group
def finale(B, r):  # 灯海与片名
    [B.put(F(1560, 0), engine(1.75, r, f, .8), -15, p, h=-16, k=-14) for f, p in ((28, -.5), (33, .1), (39, .6))]; B.put(F(1560, 0), clunk(1.8, r), -7, h=-8, k=-10); [B.put(F(1560, abs(r.normal(0, 4))), clunk(.5, r), -22, r.random() * 1.8 - .9, h=-10) for _ in range(18)]; B.put(F(1560, 18), cymswell(.90, r), -14); B.put(F(1560, 16), riser(.98, r, 300, 8000, 'D3', .4), -15)
    B.put(F(1560, 40), boom(1.7, r, 130, 24, 4.0, 1.4), -4, h=-10, k=-10).put(F(1560, 40), slam(r, 1.4), -7, h=-8, k=-10).put(F(1560, 40), blast(r, 1.8, .3, 3.), -11, k=-8); [B.put(F(1560, f), boom(.7, r, 110, 34, 1.2, 1.2), -12, h=-12) for f in (50, 70, 90)]; B.put(F(1560, 110), slam(r, 1.1), -4, h=-8, k=-10); B.put(F(1560, 98), whoosh(.55, .92, 300, 4200, r, .8), -15)
    n = int(3.4 * SR); t = np.arange(n) / SR; B.put(F(1560, 118), np.stack([nrm(sweep(unit(pink(n, r)), 'bp', 300, .7)) for _ in range(2)], 1) * np.interp(t, [0, 1, 2.4, 3.2, 3.4], [0, 1, .8, 0, 0])[:, None].astype(np.float32), -27)
def run(k): t = time.time(); B = Bus(); G[k](B, R(sum(map(ord, k)) * 101)); np.save(os.path.join(OUT, k + '.npy'), B.o); return f'{k} {time.time() - t:.0f}s 峰 {20 * np.log10(np.abs(B.o[0]).max() + 1e-9):.1f}'
if __name__ == '__main__':
    L = sys.argv[1:] or list(G)
    with ProcessPoolExecutor(4) as ex: print(' | '.join(ex.map(run, L)))
