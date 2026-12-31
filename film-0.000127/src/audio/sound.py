#!/usr/bin/env python3
"""0.000127 - every sound that is not an instrument or a voice. Nothing is recorded: rain, crowd, typewriter, cat are computed.
Where the picture has data the sound uses the same data: the pen strokes, the collisions of the billiard balls, the thirty
seconds of the asteroid, the dates of the wind.

  sound.py <section> [...]"""
import sys
from orch import *
class Scene(Stage):
    names = ('amb', 'fx')
    def a(s, x, t, lv, pan=0., width=1.): s.B['amb'].add(loud(x, lv), t, 0, pan, width)      # beds: by loudness
    def f(s, x, t, lv, pan=0., width=1.): s.B['fx'].add(pk(x, lv), t, 0, pan, width)        # events: by peak
def nz(d, *k): return rng(*k).standard_normal(n_(d)).astype(f32)
def ex(d, tau): return np.exp(-tt(d) / tau).astype(f32)
def swell(x, pts, curve='s'): return x * env(len(x), pts, curve)[:, None]
# ------------------------------------------------------------------ objects
def boom(d=5., f0=95, f1=27, tau=1.3, seed=0):
    t = tt(d); y = glide(f1 + (f0 - f1) * np.exp(-t / .16), amp=np.exp(-t / tau)) + .4 * glide(1.5 * f1 + (f0 - f1) * np.exp(-t / .10), amp=np.exp(-t / tau * 2.2)); y = np.tanh(1.6 * y)
    w = painted(d, lambda f, u: pink(f) * (f < 90 + 7000 * np.exp(-np.maximum(u, 0) / .20)) * np.exp(-np.maximum(u, 0) / (.12 + .9 * (200 / (f + 200)))) * (u > -.01), ('boom', seed)); return fade(st(y) * .9 + w * .8, .001, .5)
def whoosh(d, fa, fb, peak_=.7, wid=1.1, seed=0, pan=(0, 0)):
    u = lambda t: np.clip(t / d, 0, 1); y = painted(d, lambda f, t: band(f, fa * (fb / fa) ** u(t), wid) * pink(f) * np.where(u(t) < peak_, (u(t) / peak_) ** 2.2, np.exp(-(u(t) - peak_) / (1 - peak_ + .001) * 4)), ('wh', seed, d)); p = np.linspace(*pan, len(y)); return y * np.stack([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)], 1).astype(f32) * 1.4
def heart(g=1., seed=0):
    d = .62; t = tt(d); r = 1 + .04 * rng('h', seed).standard_normal(); a = glide(46 * r + 30 * np.exp(-t / .02), amp=np.exp(-t / .055)); b = np.roll(glide(58 * r + 26 * np.exp(-t / .02), amp=np.exp(-t / .040)), n_(.235)) * .62; b[:n_(.235)] = 0; return fade(np.tanh((a + b) * 1.5) * g + lp(nz(d, 'hn', seed), 300) * ex(d, .02) * .15, .002, .05)
def clack(seed=0, hard=1.):
    """type bar: key bottoms, steel hits paper over rubber"""
    r = rng('clack', seed); d = .20; t = tt(d); y = hp(nz(d, 'c1', seed), 1500) * ex(d, .0035) * .9 + bp(nz(d, 'c2', seed), 300, 1400) * ex(d, .010) * 1.0; y += modes(d, [r.uniform(.97, 1.03) * q for q in (187, 640, 1480, 2310, 3370, 5120)], (.028, .016, .010, .009, .006, .004), (1.3, .9, .7, .55, .45, .3), seed) * .9
    k = n_(.034 + .008 * r.random()); z = np.zeros_like(y); z[k:] = (lp(nz(d, 'c3', seed), 1800) * ex(d, .006) * .35)[:-k]; return fade((y + z) * hard, .0003, .03)
def drop(f=900, d=.9, seed=0, up=2.2):
    """a drop meets still water: impact, then the bubble sings upwards"""
    t = tt(d); u = np.maximum(0, t - .035); y = hp(nz(d, 'd', seed), 2500) * ex(d, .004) * .25 + glide(f * (1 + (up - 1) * np.clip(u / .16, 0, 1) ** 1.5 * .35), amp=np.exp(-u / .075) * (t > .035) * np.minimum(1, u / .004)); return fade(y, .0005, .1)
def bird(seed):
    r = rng('bird', seed); out = np.zeros(n_(1.6), f32); f = r.uniform(2300, 4600); kind = r.integers(3); t0 = 0.
    for i in range(int(r.integers(2, 7))):
        d = r.uniform(.05, .17); t = tt(d); w = f * (1 + r.uniform(-.18, .18)) * (1 + (.22 * np.sin(np.pi * t / d) if kind == 0 else r.uniform(-.3, .3) * t / d if kind == 1 else .10 * np.sin(TAU * r.uniform(22, 38) * t))); y = glide(w, amp=np.sin(np.pi * t / d) ** .7) * r.uniform(.5, 1); a = n_(t0); m = min(len(y), len(out) - a)
        if m <= 0: break
        out[a:a + m] += y[:m]; t0 += d + r.uniform(.02, .11)
    return out
def crowd(d, seed=0, up=0., tone=1.):
    """tens of thousands of open mouths: vowels in the time-frequency plane plus single shouts"""
    r = rng('crowd', seed); K_ = 26; ph = r.uniform(0, 6.28, (K_, 1)); w = r.uniform(.6, 5., (K_, 1))
    def sh(f, t):
        g = 1 + .16 * np.sin(1.3 * t + 1) + .12 * np.sin(3.1 * t); u = np.clip(t / d, 0, 1); q = 1 + up * u; return (band(f, 480 * q, .75) * 1.0 + band(f, 1050 * q, .62) * .62 + band(f, 2500 * q, .55) * .20 * tone + band(f, 180, .9) * .35 + .03 * (f < 9000)) * g * (.7 + .6 * r.random((len(f), 1)))
    y = painted(d, sh, ('cr', seed), corr=.25)
    n = int(d * 9)
    for i in range(n):
        q = r.uniform(.35, 1.3); t = tt(q); f0 = r.uniform(190, 420) * (1 + .22 * np.sin(np.pi * t / q) * r.random()); s_ = signal.sawtooth(TAU * np.cumsum(f0) / SR).astype(f32); v = bp(s_, 420 * r.uniform(.8, 1.3), 1500 * r.uniform(.8, 1.4), 1) * np.sin(np.pi * t / q) ** .8; a = n_(r.uniform(0, max(.01, d - q))); p = r.uniform(-1, 1); z = st(v, p) * f32(r.uniform(.004, .022)); m = min(len(z), len(y) - a); y[a:a + m] += z[:m]
    return y
def rainbed(d, seed=0, dens=1., near=1.):
    y = painted(d, lambda f, t: (band(f, 4200, 1.5) * .8 + band(f, 900, 1.3) * .35 + band(f, 160, 1.) * .30) * (1 + .15 * np.sin(.7 * t) + .1 * np.sin(1.9 * t + 2)), ('rain', seed), corr=.1); y = y / y.std() * .05
    def g(i, r): f = r.uniform(900, 5200); q = r.uniform(.006, .022); t = tt(q * 5); return (np.sin(TAU * f * t * (1 + r.uniform(-.1, .3) * t / q)) * np.exp(-t / q)).astype(f32), 10 ** r.uniform(-2.7, -1.15) * near, r.uniform(-1, 1)
    return y + grains(d, poisson(650 * dens, d, seed), g, seed)
def fire(d, seed=0, dens=lambda t: 26., body=lambda t: 1.):
    y = painted(d, lambda f, t: (band(f, 120, 1.1) * 1.0 + band(f, 480, 1.) * .30 + band(f, 3500, 1.4) * .05) * np.vectorize(body)(t) * (1 + .35 * np.sin(5.1 * t + np.sin(2.3 * t) * 2) + .2 * np.sin(13 * t)), ('fire', seed)); y = y / (y.std() + 1e-9) * .05
    def g(i, r): q = 10 ** r.uniform(-3.4, -2.2); m = n_(min(.08, q * 8)) + 8; e = np.exp(-np.arange(m) / SR / q); return hp(r.standard_normal(m) * e, r.uniform(400, 2600)).astype(f32), 10 ** r.uniform(-2.2, -.7), r.uniform(-.9, .9)
    return y + grains(d, poisson(dens, d, ('f', seed)), g, seed)
def thunder(d=6., close=.6, seed=0):
    r = rng('th', seed); hits = np.sort(r.exponential(.55, 9)); hits[0] = 0
    def sh(f, t):
        g = 0
        for i, h in enumerate(hits): u = np.maximum(0, t - h); g = g + r.uniform(.35, 1) * np.exp(-i * .22) * (t >= h) * np.exp(-u / (.28 + 1.1 * (110 / (f + 110)))) * (f < 300 + 5200 * close * np.exp(-u / .10) * (i < 3))
        return g * (90 / (f + 60)) ** (1.25 - .45 * close)
    y = painted(d, sh, ('thb', seed), corr=.55); return fade(y, .002, .8)
def cloth(d, seed=0, rate=7., bright=1.):
    r = rng('cl', seed); a, b = r.uniform(0, 6, 2); return painted(d, lambda f, t: (band(f, 700, 1.4) * .5 + band(f, 2600 * bright, 1.1) * .6 + band(f, 140, .9) * .8) * np.maximum(0, np.sin(rate * t + 1.7 * np.sin(2.1 * t + a)) + .45 * np.sin(rate * 2.3 * t + b) + .1) ** 1.6, ('clp', seed))
def flap(d=.55, low=1., seed=0):
    """one stroke of a wing, heard from as close as one scale is wide"""
    u = lambda t: np.clip(t / d, 0, 1); g = lambda t: np.exp(-((u(t) - .22) / .12) ** 2) + .62 * np.exp(-((u(t) - .66) / .13) ** 2); y = painted(d, lambda f, t: (band(f, 190 / low, 1.1) + .35 * band(f, 900, 1.) + .10 * band(f, 4200, .8)) * g(t), ('flap', seed), corr=.6); t = tt(d); s_ = glide(52 + 26 * np.exp(-((t / d - .22) / .10) ** 2), amp=np.exp(-((t / d - .24) / .13) ** 2) + .5 * np.exp(-((t / d - .66) / .13) ** 2)); return y / np.abs(y).max() + st(s_) * .8 * low
def dust(d, rate, seed=0, lo=4200, hi=11000):
    def g(i, r): f = r.uniform(lo, hi); q = r.uniform(.03, .16); t = tt(q * 4); return (np.sin(TAU * f * t) * np.exp(-t / q) * np.minimum(1, t / .002)).astype(f32), 10 ** r.uniform(-2.6, -1.3), r.uniform(-1, 1)
    return grains(d, poisson(rate, d, ('dust', seed)), g, ('dg', seed))
def hum(d, f0, H=(1, .5, .35, .2, .16, .1, .08, .05), noise=.25, seed=0):
    t = tt(d); y = sum(a * np.sin(TAU * f0 * (i + 1) * t + i) for i, a in enumerate(H)); return st(y.astype(f32) * .1) + painted(d, lambda f, t: band(f, 420, 1.6) * .5 + band(f, 120, .8), ('hum', seed)) * noise
def siren(d, on=1.05, off=.55, f=(392, 415), seed=0):
    """a klaxon in a concrete corridor"""
    t = tt(d); c = t % (on + off); g = np.clip(c / .05, 0, 1) * np.clip((on - c) / .09, 0, 1); w = f[0] + (f[1] - f[0]) * np.clip(c / .22, 0, 1) - 30 * np.clip((c - on + .12) / .12, 0, 1); y = signal.sawtooth(TAU * np.cumsum(w) / SR) + .8 * signal.sawtooth(TAU * np.cumsum(w * 1.4983) / SR); y = np.tanh(bp(y.astype(f32), 350, 2600, 2) * 2.2) * g; return y.astype(f32)
def purr(d, seed=0):
    t = tt(d); br = (t % 1.9) / 1.9; ex_ = br < .52; f = np.where(ex_, 25.5, 23.) * (1 + .03 * np.sin(5 * t)); ph = np.cumsum(f) / SR; p = np.maximum(0, np.cos(TAU * ph)) ** 5; amp = np.where(ex_, np.sin(np.pi * br / .52) ** .5, .62 * np.sin(np.pi * (br - .52) / .48) ** .5); y = bp(nz(d, 'pu', seed), 70, 420, 1) * 1.0 + bp(nz(d, 'pv', seed), 500, 2400, 1) * .14; return (y * p * amp).astype(f32)
def mew(seed=0):
    """a small question from a cat that is fine"""
    d = .46; t = tt(d); u = t / d; f = 560 + 420 * np.sin(np.pi * np.clip(u * 1.05, 0, 1)) ** .8 + 90 * u; s_ = signal.sawtooth(TAU * np.cumsum(f * (1 + .012 * np.sin(TAU * 27 * t))) / SR).astype(f32); y = bp(s_, 900, 1900, 1) * np.sin(np.pi * u) + bp(s_, 2300, 3600, 1) * .5 * np.sin(np.pi * u) ** 2 + .25 * np.sin(TAU * np.cumsum(f) / SR) * np.sin(np.pi * u); return fade((y + .04 * hp(nz(d, 'mew'), 3000) * np.sin(np.pi * u)).astype(f32), .02, .08)
def click_ball(v, seed=0):
    """phenolic on phenolic"""
    r = rng('ball', seed); d = .09; t = tt(d); y = modes(d, (2650 * r.uniform(.98, 1.02), 4380, 6900, 1240), (.006, .004, .0025, .010), (1, .6, .35, .35), seed) + hp(nz(d, 'bn', seed), 3000) * ex(d, .0012) * .5; return lp(y, 2500 + 9000 * min(1, v), 1)
def cushion(v, seed=0): d = .16; return fade(lp(nz(d, 'cu', seed), 500) * ex(d, .012) + glide(120 + 40 * ex(d, .02), amp=ex(d, .035)) * .9, .001, .03)
# ------------------------------------------------------------------ scenes
def origin():
    s = Scene(0, 26); b, d, k = E('bang'), E('dive'), E('black'); y = painted(1.45, lambda f, t: (band(f, 1350, .5) + .8 * band(f, 2900, .5) + .25 * band(f, 5200, .7) + .3 * band(f, 420, .6)) * np.clip(t / 1.1, 0, 1) ** 1.4 * (t < 1.22), 'inhale', corr=.8); s.f(fade(y, .05, .04), E('inhale'), -19)
    s.f(boom(7, 120, 26, 1.7), b, -4.5); s.a(painted(12., lambda f, t: pink(f) * (f > 60) * np.exp(-np.maximum(t, 0) / 5.) * (t > 0) + .05 * band(f, 5000, 1.5), 'cmb'), b, -37); s.f(swell(dust(5.5, lambda t: 260 * np.exp(-t / 1.5), 1, 2500, 12000), [(0, 0), (.05, 1), (5.5, .2)]), b + .05, -22)
    t = 13.72; i = 0
    while t < k - .3: s.f(heart(1, i), t, -13 + 5.5 * (t - 13.7) / 6); t += 1.0 - .028 * i; i += 1
    s.f(whoosh(k - d, 140, 2300, .985, 1.5, 1), d, -8); s.f(whoosh((k - d) * .6, 60, 160, .97, 1.2, 2), k - (k - d) * .6, -9); s.save('snd_origin')

def typing():
    s = Scene(19.8, 42.5); k = EV['key']; room = hum(20.9, 60, noise=.30, seed=61) + painted(20.9, lambda f, t: band(f, 61.7 * 17, .05) * .12 + band(f, 2100, .06) * .02 + band(f, 300, 1.5) * .10, 'drum memory'); s.a(swell(room, [(0, 0), (.35, 1), (15.4, 1), (16.4, .55), (20.2, .45), (20.9, 0)]), 20.0, -41); s.a(swell(painted(15.6, lambda f, t: band(f, 420 * (1 + .3 * np.sin(.9 * t)), .5) * (1 + .6 * np.sin(.55 * t + 1)), 'winter'), [(0, 0), (2, 1), (15.6, .6)]), 20., -47, -.4)
    for i, t in enumerate(k): c = clack(i, .9 + .2 * (i % 3 == 0)); s.f(wet(c, .10, rt=.35, bright=.6, early=1.), t - .004, -9.5 + (i in (2, 4, 10, 12)) * 1.0, (i % 8 - 3.5) * .06); s.f(modes(.06, (1900, 2900), (.004, .003), (1, .6), i), t + .055, -27, (i % 8 - 3.5) * .06)
    f = E('feed'); [s.f(clack(100 + j, .4)[:n_(.03)], f - .03 + .40 * (j / 15.) ** 1.25, -24 + j * .3, .3 - .5 * j / 15) for j in range(16)]; s.f(lp(nz(.45, 'roll'), 900) * env(n_(.45), [(0, 0), (.1, 1), (.40, .8), (.45, 0)]), f - .02, -26); s.f(clack(130, 1.) + 0, f + .42, -17, -.2); s.f(wet(modes(2.2, (2093, 5450, 8900, 2098), (.55, .28, .14, .5), (1, .45, .22, .5), 3), .16, rt=.6), f - .06, -21, .25)
    s.save('snd_typing')

def coffee():
    s = Scene(35, 57); c, p, m, f, e = E('cup'), E('pour'), E('melt'), E('fall'), V('a5', 2) - .12
    cup = lambda q=1.: modes(.5, (1830 * q, 3120 * q, 5210 * q, 7400 * q), (.075, .05, .03, .02), (1, .7, .5, .3), int(q * 100)); s.f(wet(cup(), .12, rt=.4, early=1.), c + .02, -19, .1); s.f(cup(1.13), c + .13, -27, .15)
    def bub(i, r): fr = r.uniform(420, 1500) * (1 + .5 * i / 170); q = r.uniform(.008, .03); t = tt(q * 4); return (np.sin(TAU * fr * t * (1 + .25 * t / q)) * np.exp(-t / q)).astype(f32), 10 ** r.uniform(-1.6, -.5), r.uniform(-.25, .35)
    d = 2.35; pr = grains(d, poisson(lambda t: 75 * np.sin(np.pi * min(1, t / d)) ** .5, d, 'pour'), bub, 'pour') * .5 + painted(d, lambda f, t: band(f, 700 + 500 * t / d, .8) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .5, 'stream') * .10; s.f(wet(pr, .08, rt=.4), p + .05, -20)
    n = n_(e - m); sw = painted(e - m, lambda f, t: (band(f, 240 + 160 * np.sin(1.1 * t), 1.2) + .4 * band(f, 1300, .8) * np.clip(t / 8, 0, 1)) * np.clip(t / 7., 0, 1) ** 1.6, 'swirl'); u = np.arange(n) / SR; ph = np.cumsum(.18 + .55 * np.clip(u / 9, 0, 1) ** 2) / SR * TAU; pan = np.sin(ph) * .8; sw = sw * np.stack([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], 1).astype(f32)
    s.a(sw, m, -29); st_ = painted(e - 44.2, lambda f, t: ((90 / (f + 90)) ** .7 * (f < 900) + .5 * band(f, 620 * (1 + .25 * np.sin(1.7 * t)), .35)) * np.clip(t / (e - 44.4), 0, 1) ** 1.5, 'storm'); s.a(fade(st_, .5, .07), 44.2, -24.5)
    s.f(whoosh(e - f + .05, 900, 90, .93, 1.5, 9, (-.4, .3)), f, -9); s.a(swell(painted(2.9, lambda f, t: band(f, 260, .9) + .1 * band(f, 3000, 1.), 'eye'), [(0, 0), (.15, 1), (2.3, 1), (2.9, 0)]), e, -44); s.save('snd_coffee')

def butterfly():
    s = Scene(52.8, 77); w = E('beat'); d = w - 53.15; t = tt(d)
    cr = lambda f, r8, sd, d=d: (np.sin(TAU * f * tt(d)) * (np.maximum(0, np.sin(TAU * r8 * tt(d))) ** 3) * (np.sin(TAU * .73 * tt(d) + sd) > -.35)).astype(f32); insects = st(lp(cr(4180, 31, .3), 5000), -.6) + .7 * st(cr(4530, 27, 2.), .7) + .22 * st((np.sin(TAU * 6900 * t) * (.6 + .4 * np.sin(TAU * 57 * t))).astype(f32), .2); s.a(swell(insects, [(0, 0), (2.5, 1), (d - .12, 1), (d, 0)]), 53.15, -45); s.a(swell(painted(d, lambda f, u: band(f, 240, 1.2) + .1 * band(f, 2500, 1.5), 'veld'), [(0, 0), (2, 1), (d - .1, 1), (d, 0)]), 53.15, -45)
    s.f(cloth(1.1, 3, 5., 2.2), 53.45, -33, .1, .6); s.f(whoosh(1.0, 300, 1800, .96, 1., 21), w - 1.0, -22); s.f(flap(.62, 1.25, 1), w - .02, -4.5); s.f(boom(3.2, 70, 31, .8, 4), w + .02, -13); q = 6.0; s.f(swell(dust(q, lambda t: 190 * np.exp(-((t - 1.3) / 1.6) ** 2) + 30, 5), [(0, 0), (.8, 1), (3.5, .7), (q, 0)]), w + .3, -21)
    y = np.concatenate([clack(300, 1.) , np.zeros(n_(.05), f32), clack(301, 1.2)]); y = lp(y, 2600) + st(glide(70 + 50 * ex(len(y) / SR, .02), amp=ex(len(y) / SR, .06)))[:, 0][:len(y)] * .8; s.f(wet(y, .16, rt=.6), V('b3', 3) - .02, -13, .1)
    a, z = E('wind_on'), E('sea'); y = painted(z - a, lambda f, t: (band(f, 230 + 60 * np.sin(1.3 * t), 1.2) * 1. + band(f, 760 * (1 + .35 * np.sin(.8 * t + .5) + .1 * np.sin(2.9 * t)), .22) * .55 + band(f, 1900, 1.2) * .16) * np.clip(t / (z - a), 0, 1) ** 1.3 * (1 + .3 * np.sin(2.1 * t)), 'berg'); s.a(fade(y, .3, .10), a, -26); s.f(whoosh(1.5, 220, 2600, .97, 1.2, 33, (-.5, .4)), z - 1.5, -12)
    for i in range(16): s.f(flap(.16, .5, 40 + i), 69.9 + 4.3 * (i / 15.) ** .9, -30 + i * .4, (-1) ** i * (.2 + .04 * i))
    s.save('snd_butterfly')

def chain():
    s = Scene(74.8, 107); f, g, b, h, fi, p, l = E('fish'), E('gone'), E('beans'), E('hole'), E('field'), E('pork'), E('lift')
    s.a(fade(painted(f - 75, lambda q, t: (110 / (q + 110)) * (1 + .5 * np.sin(1.05 * t - 1)) + band(q, 900, 1.2) * .10 * (1 + .8 * np.sin(1.05 * t - 1)), 'sea'), .15, .08), 75., -34); s.a(fade(painted(f - 78.5, lambda q, t: band(q, 5200, .8) * np.clip(t / 2, 0, 1) * (1 + .5 * np.sin(17 * t) * np.sin(5 * t)), 'heat'), .6, .05), 78.5, -46)
    uw = painted(b - f, lambda q, t: (100 / (q + 100)) * (q < 700) + band(q, 420, .4) * .15 * (1 + np.sin(3 * t)), 'under'); s.a(fade(uw, .08, .08), f, -31); s.f(whoosh(1.9, 700, 1700, .82, .7, 50, (-.7, .7)), f + .05, -21); s.f(whoosh(1.25, 1800, 130, .35, 1.2, 51, (.4, -.2)), g - .25, -14); s.f(boom(2.2, 60, 30, .6, 52), g + .1, -15)
    def bb(i, r): fr = r.uniform(240, 900); q = r.uniform(.02, .05); t = tt(q * 4); return (np.sin(TAU * fr * t * (1 + .5 * t / q)) * np.exp(-t / q)).astype(f32), 10 ** r.uniform(-1.6, -.6), r.uniform(-.8, .8)
    s.f(lp(grains(b - f, poisson(14, b - f, 'bub'), bb, 'bub'), 1500), f, -25)
    def bean(i, r): fr = r.uniform(900, 3600); q = r.uniform(.0025, .008); t = tt(.05); return (np.sin(TAU * fr * t) * np.exp(-t / q) + .5 * np.sin(TAU * fr * .41 * t) * np.exp(-t / q / 1.6)).astype(f32), 10 ** r.uniform(-1.9, -.5), r.uniform(-1, 1)
    d = fi - b; y = grains(d, poisson(lambda t: 900 * np.clip(t / .3, 0, 1) * (1 - .55 * np.clip((t - 1.6) / 1.2, 0, 1)) if t < h - b else 1300 * np.exp(-(t - h + b) / 2.2), d, 'bean'), bean, 'bean'); s.a(fade(y, .03, .08), b, -27); s.f(whoosh(1.1, 900, 110, .3, 1.3, 53), h - .08, -13); s.a(fade(painted(fi - h, lambda q, t: band(q, 160, 1.) * np.exp(-np.maximum(t, 0) / 2.5), 'drain'), .05, .1), h, -28)
    d = p - fi; s.a(fade(painted(d, lambda q, t: band(q, 380, 1.1) * (1 + .4 * np.sin(.9 * t)) + band(q, 4800, 1.) * .12, 'cerrado'), .1, .05), fi, -38); B = np.linspace(fi, p, 49)[:-1]
    for i, t in enumerate(B):                                                                  # impact sprinkler, on the eighths of the music
        x = i % 12
        if x < 10: y = hp(nz(.09, 'spr', i), 2600) * ex(.09, .018); s.f(y, t, -25 - (i % 2) * 4, .5 - i / 48.)
        elif x == 10: s.f(hp(nz(.24, 'spb', i), 2000) * env(n_(.24), [(0, 0), (.05, 1), (.24, 0)]), t, -27, .5 - i / 48.)
    d = 106.2 - p; s.a(fade(painted(d, lambda q, t: band(q, 6200, .9) * (1 + .5 * np.sin(9 * t) * np.sin(3.1 * t)) + band(q, 1500, .8) * .2, 'sizzle') * .6 + fire(d, 7, lambda t: 70, lambda t: .05), .03, .6), p, -39); s.a(fade(painted(d, lambda q, t: (band(q, 430, .5) + .5 * band(q, 1000, .5)) * (1 + .8 * np.sin(4.1 * t) * np.sin(2.7 * t + 1)), 'table talk'), .2, .8), p, -46, .3)
    ch = lambda sd: modes(.10, (1650 + 90 * sd, 2900, 4300), (.010, .007, .004), (1, .6, .3), sd); s.f(wet(ch(1), .10, rt=.35), l - .12, -20, .15); s.f(wet(ch(2), .10, rt=.35), l + .02, -17, .12); s.f(modes(.4, (2210, 3570, 5900), (.05, .035, .02), (1, .6, .4), 5), l + .95, -29, -.1); s.save('snd_chain')

def rain():
    s = Scene(104, 146); th = EV['thunder']; u, h = E('turn'), E('hand'); y = rainbed(36.6, 1); y = swell(y, [(0, 0), (.9, .35), (2.2, 1), (12, 1), (14.5, .55), (18.4, .55), (23.2, 1), (24.8, .6), (29.5, .42), (h - 104.7, .42), (h - 103.7, .25), (36.0, .20), (36.6, 0)])
    a = n_(h - 104.7); soft = lp(y, 900); w = env(len(y), [(0, 0), (h - 104.9, 0), (h - 103.6, 1), (40, 1)], 's')[:, None]; s.a(y * (1 - w) + soft * w * 1.4, 104.7, -30.5)
    def tok(i, r): f = r.uniform(420, 1100); t = tt(.05); return (np.sin(TAU * f * t) * np.exp(-t / .006) + .4 * r.standard_normal(len(t)) * np.exp(-t / .003)).astype(f32), 10 ** r.uniform(-1.8, -.6), r.uniform(-1, 1)
    s.a(swell(grains(33, poisson(120, 33, 'hat'), tok, 'hat'), [(0, 0), (3, 1), (28, .5), (33, 0)]), 106.0, -37)
    for i, (t, c, g) in enumerate(zip(th, (.35, .3, .55, .95, 1., .25), (-13, -15, -12, -5, -3.5, -19))): s.f(thunder(6.5, c, i), t + (.12 if i < 3 else .0), g, (-.4, .4, -.2, 0, 0, .3)[i])
    s.f(cloth(.6, 8, 9), u + .02, -24, .1); q = th[4] - u; s.a(swell(cloth(q, 9, 11) + painted(q, lambda f, t: band(f, 210, .9) * (1 + np.maximum(0, np.sin(TAU * 2.1 * t))) , 'feet'), [(0, 0), (q, 1)]), u, -31); s.f(boom(6.5, 80, 24, 1.8, 8), th[4], -3.5)
    def stone(i, r): f = r.uniform(130, 900); t = tt(.2); return (np.sin(TAU * f * t) * np.exp(-t / .02) + lp(r.standard_normal(len(t)), f * 3) * np.exp(-t / .03) * 2).astype(f32), 10 ** r.uniform(-1.6, -.5), r.uniform(-1, 1)
    s.f(grains(3.5, poisson(lambda t: 46 * np.exp(-t / .9), 3.5, 'fall'), stone, 'fall'), th[4] + .1, -15)
    for i, t in enumerate(EV['drop']): s.f(wet(drop((880, 784, 659)[i], 1., i), .45, rt=2.6, pre=.03, bright=.7), t + .02, -12, (-.10, -.16, -.10)[i])
    s.f(cloth(.5, 12, 6), h - .05, -30); s.save('snd_rain')

def petrov():
    s = Scene(140.8, 173); sa, g, lk, L, bl, no, si, da = E('satellite'), E('glint'), E('lock'), EV['launch'], E('blink'), E('no'), E('silence'), E('dawn')
    y = hum(no - 141, 50, (1., .8, .5, .4, .25, .2, .12, .1), .35, 2) + painted(no - 141, lambda f, t: band(f, 3100, .04) * .05, 'whine'); gate = np.interp(np.arange(len(y)) / SR + 141, [141, 141.05, sa - .03, sa, L[0] - .20, L[0] - .17, no, no + .05], [0, 1, 1, .12, .12, 1, 1, 1])[:, None].astype(f32); s.a(y * gate, 141, -33)
    n = n_(1.5); t = np.arange(n) / SR; s.f(st(sum(a * np.sin(TAU * np.cumsum(50 * k * np.exp(-t / 1.1)) / SR) for k, a in ((1, 1), (2, .7), (3, .4), (4, .25)))) * np.exp(-t / .55)[:, None].astype(f32), no, -24)   # the hall powers down
    d = sa - 141.8; y = siren(d); s.a(fade(wet(lp(y, 1700), .7, rt=1.3, early=1.)[:n_(d)], .02, .03), 141.8, -31, .15); d = no - L[4] - .15; y = siren(d, .62, .22, (415, 466)); y = wet(y, .45, rt=1.1, early=1.)[:n_(d)]; w = np.interp(np.arange(len(y)) / SR + L[4] + .15, [0, bl - .03, bl, bl + .22, bl + .30, 1e3], [1, 1, .18, .18, 1, 1]); y = y * w[:, None].astype(f32); s.a(fade(y, .02, .012), L[4] + .15, -27)
    tele = lambda a, z, r8, sd: [s.f(clack(500 + sd + i, .5), q, -31, .55) for i, q in enumerate(np.arange(a, z, r8)) if rng('tele', sd, i).random() < .72]; tele(142.3, 147.6, .095, 0); tele(155.4, 160.3, .083, 80)
    t = sa + .35
    while t < L[0] - .3: s.f(glide(np.full(n_(.12), 1310.), amp=env(n_(.12), [(0, 0), (.008, 1), (.11, 1), (.12, 0)])), t, -33, -.3); t += .62
    y = sum(a * modes(3.4, (f, f * 1.0035), (1.4, 1.1), (1, .8), i) for i, (f, a) in enumerate(((2637, 1), (3951, .7), (5274, .5), (7040, .35), (9400, .2)))); s.f(st(y * env(len(y), [(0, 0), (1.1, 1), (3.4, .3)], 's')), g - .6, -19); s.a(swell(painted(5.0, lambda f, t: band(f, 90, 1.) + .06 * band(f, 6000, 1.), 'orbit'), [(0, 0), (.1, 1), (4.9, 1), (5., 0)]), sa, -42)
    for q in (0, .14): s.f(glide(np.full(n_(.075), 1760.), amp=env(n_(.075), [(0, 0), (.004, 1), (.07, 1), (.075, 0)])), lk + q, -19, .1)
    for i, q in enumerate(L): d = .15 if i < 4 else .5; t = tt(d); y = np.tanh(sum(signal.sawtooth(TAU * f * (1.06 ** i) * t) for f in (233, 311, 466)) * .8) * env(n_(d), [(0, 0), (.004, 1), (d - .03, 1), (d, 0)]); s.f(wet(lp(y.astype(f32), 3600), .25, rt=.8), q, -14.5 + i * .5); s.f(clack(700 + i, 1.), q, -14, .3)
    y = painted(1.5, lambda f, t: (band(f, 900, .7) + .6 * band(f, 2100, .6) + .3 * band(f, 380, .6)) * np.where(t < .18, np.maximum(0, t) / .18, np.exp(-(np.maximum(t, .18) - .18) / .42)), 'exhale', corr=.8); s.f(y, no + .95, -27)      # he breathes out
    r = rng('birds'); [s.f(wet(bird(i), .35, rt=1.6, bright=.8), da + .25 + 7.4 * q, -29 + 5 * r.random() - 5, r.uniform(-.9, .9)) for i, q in enumerate(np.sort(r.random(26)))]; s.a(swell(painted(8., lambda f, t: band(f, 520, 1.) * (1 + .5 * np.sin(.8 * t)) + .15 * band(f, 5200, 1.2), 'dawn'), [(0, 0), (1.2, 1), (7.7, 1), (8, 0)]), da, -43); s.save('snd_petrov')

def rock():
    s = Scene(170.8, 196); a, k, h, b = E('fan'), E('pick'), E('hit'), E('burrow'); d = h - 171; y = painted(d, lambda f, t: (60 / (f + 40)) * (1 + .5 * np.sin(1.9 * t)) + band(f, 340, .15) * .06 * (1 + np.sin(.7 * t)) + .018 * band(f, 7000, 1.), 'stone'); s.a(fade(y, .15, .01), 171, -30)
    q = np.linspace(a + .02, h - .22, 30)
    for i, t in enumerate(q): s.f(wet(modes(.06, ((2350, 3900, 1150) if i % 2 == 0 else (1880, 3300, 960)), (.007, .004, .010), (1, .6, .5), i), .10, rt=.5), t, -20 + 7 * (i / 29.) ** 2, .12 * (-1) ** i)                                     # half a minute, second by second
    s.f(whoosh(h - k, 90, 1500, .995, 1.6, 60), k, -8); s.f(hp(nz(.05, 'flash'), 800) * ex(.05, .006), h, -4); s.f(boom(9., 130, 21, 2.6, 61), h + .03, -.8); g = boom(10., 60, 22, 3.2, 62); s.a(fade(lp(painted(9.5, lambda f, t: (45 / (f + 45)) ** 1.2 * np.exp(-np.maximum(t, 0) / 3.6) * (1 + .5 * np.sin(6 * t) * np.sin(2.3 * t)), 'quake'), 260), .02, 1.2), b, -25)
    def soil(i, r): f = r.uniform(500, 2600); t = tt(.03); return (lp(r.standard_normal(len(t)), f) * np.exp(-t / .004)).astype(f32), 10 ** r.uniform(-1.6, -.5), r.uniform(-.6, .6)
    s.a(grains(6.5, poisson(lambda t: 90 * (np.exp(-((t - .8) / .35) ** 2) + .6 * np.exp(-((t - 2.9) / .3) ** 2)) + 5, 6.5, 'soil'), soil, 'soil'), b + .1, -40); t = 185.6; i = 0
    while t < 190.95: x = np.clip((t - 185.6) / 3.6, 0, 1); s.f(lp(heart(1, i), 420)[:n_(.12)] * env(n_(.12), [(0, 1), (.09, .8), (.12, 0)]), t, -28 + 12 * x, .05); t += .135 + .012 * rng('hh', i).random(); i += 1
    for i, t in enumerate(np.arange(185.2, 190.8, .30)): s.f(painted(.26, lambda f, u: band(f, 3300 if i % 2 else 2700, .5) * np.sin(np.pi * np.clip(u / .24, 0, 1)), ('sniff', i), corr=.7), t, -37 + 5 * (t > 189.4), .06)
    s.save('snd_rock')

def flames():
    s = Scene(190.8, 211); a, o = E('gen'), E('one'); d = 209 - 191.; dens = lambda t: 95 * 2 ** (-max(0, t - (a - 191)) / 2.35) + 3; s.a(swell(fire(d, 1, dens, lambda t: .25 + .75 * np.exp(-max(0, t - 6) / 4.)), [(0, 0), (.8, 1), (d - .5, .75), (d, 0)]), 191., -33); s.save('snd_flames')

def box():
    s = Scene(208.8, 219); x, z = E('xray'), E('shut'); d = 217 - 209.; s.a(fade(hum(d, 50, (1, .3, .1), .5, 5), .1, .05), 209., -48); r = rng('geiger')
    for t in np.sort(r.uniform(210.6, z - .1, 21)): s.f(hp(nz(.012, 'gg', t), 1800) * ex(.012, .0011), t, -20 + r.uniform(-5, 0), .35)            # the counter in Schrodinger's box
    t = 209.35
    while t < z - .02: s.f(modes(.05, (1500, 2700, 640), (.005, .003, .010), (1, .5, .6), int(t * 10)), t, -28, -.35); t += .60
    wood = lambda sd, f=1.: modes(.45, (118 * f, 236 * f, 412 * f, 790 * f), (.09, .05, .03, .015), (1, .7, .5, .3), sd) + lp(nz(.45, 'wd', sd), 1400) * ex(.45, .012) * .8
    s.a(fade(painted(z - x, lambda f, t: band(f, 118, .10) + .5 * band(f, 236, .06) + .10 * band(f, 5400, .3), 'xray'), .3, .03), x, -40); s.f(wet(wood(1), .25, rt=.7), z, -7); s.f(wet(wood(2, 2.1), .2, rt=.5), z + .13, -18, .1); [s.f(bp(nz(.16, 'claw', i), 1200, 5200) * env(n_(.16), [(0, 0), (.02, 1), (.12, .5), (.16, 0)]) * (.6 + .4 * np.sign(np.sin(TAU * 46 * tt(.16)))), z + .45 + i * .19, -25, .12) for i in range(3)]; s.save('snd_box')

def pen_sound(t0, d, rate=1.55, T0=3.2, tw=.9, base=217.0):
    """the scratch follows the recorded strokes of the handwriting: speed of the tip, and whether it touches"""
    H = np.fromfile(S + '/assets/hand.fimg', np.float32).reshape(-1, 4); t = np.arange(n_(d)) / SR + t0 - base; q = T0 + np.maximum(0, t - tw) * rate; v = np.hypot(np.gradient(H[:, 0]), np.gradient(H[:, 1])) / np.maximum(np.gradient(H[:, 3]), 1e-4); v = np.where(H[:, 2] > .5, v, 0); w = np.interp(q, H[:, 3], np.minimum(v, np.percentile(v, 98))) * (t > tw); w = signal.sosfiltfilt(sos('low', 45, 2), w); w = np.clip(w / np.percentile(w[w > 0], 95) if (w > 0).any() else w, 0, 1.4); y = bp(nz(d, 'pen'), 1500, 7800, 1) * .8 + bp(nz(d, 'pen2'), 320, 900, 1) * .5; down = np.diff((np.interp(q, H[:, 3], H[:, 2]) > .5).astype(int), prepend=0) > 0; y = y * w ** .8
    for i in np.flatnonzero(down): m = min(n_(.02), len(y) - i); y[i:i + m] += (lp(nz(.02, 'tap', i), 1300) * ex(.02, .003))[:m] * 1.3
    return y.astype(f32)
def napkin():
    s = Scene(216.8, 230); a, z = 217., E('stadium'); s.a(fade(wet(pen_sound(a, z - a), .10, rt=.45, early=1.)[:n_(z - a)], .02, .03), a, -33, .08, .7)
    d = z - a; r = rng('cafe'); y = painted(d, lambda f, t: band(f, 380, .55) + .55 * band(f, 950, .55) + .12 * band(f, 2600, .7), 'cafe', corr=.2) * (1 + .5 * np.sin(TAU * .23 * tt(d)))[:, None].astype(f32); s.a(fade(y, .1, .08), a, -43)
    for i in range(6): s.f(wet(modes(.4, np.array((2100, 3480, 5600)) * r.uniform(.85, 1.2), (.05, .035, .02), (1, .6, .4), 900 + i), .5, rt=1.), a + .8 + r.random() * (d - 1.5), -33, r.uniform(-.9, .9))
    s.save('snd_napkin')

def stadium():
    s = Scene(228.2, 248); a, bk, z, p, m = E('stadium'), E('break'), E('ghosts'), E('in'), E('out'); d = z - a; y = crowd(d, 1, .28); y = y * env(len(y), [(0, .0), (.10, .62), (4., .55), (bk - a, .70), (d - .02, 1.5), (d, 0)])[:, None]; s.a(y, a, -24.5)
    def wh(i, r): q = r.uniform(.25, .8); t = tt(q); return glide(2300 + 500 * r.random() + 160 * np.sin(TAU * r.uniform(5, 14) * t), amp=np.sin(np.pi * t / q) ** .3), 10 ** r.uniform(-1.6, -.9), r.uniform(-1, 1)
    s.a(grains(d, poisson(1.4, d, 'whis'), wh, 'whis'), a, -44); s.f(whoosh(z - bk, 130, 1700, .985, 1.6, 70), bk, -13)
    fz = painted(245.4 - z, lambda f, t: (band(f, 300, .8) + .5 * band(f, 620, .3) + .25 * band(f, 1060, .2)) * np.exp(-np.maximum(t, 0) / 4.5), 'frozen crowd', nfft=8192); s.a(fade(fz, .02, .5), z, -34); s.f(boom(4.5, 85, 27, 1.2, 71), z, -6)
    for i, t in enumerate((239.75, 241.05)): s.f(heart(1, 20 + i), t, -13)
    y = lp(crowd(1.9, 3, .3), 1500); s.f(y * env(len(y), [(0, 0), (.18, 1), (1.9, 0)], 's')[:, None], p - .05, -20, -.75); y = lp(crowd(1.9, 4, -.35), 700); s.f(y * env(len(y), [(0, 0), (.22, 1), (1.9, 0)], 's')[:, None], m - .05, -19, .75); s.save('snd_stadium')

def wind2():
    s = Scene(245.2, 262); a, h, m, c, z = E('wind'), E('hits'), E('minute'), E('city'), E('collapse'); d = z - a; y = painted(d, lambda f, t: (band(f, 260 + 90 * np.sin(.9 * t), 1.1) + band(f, 880 * (1 + .28 * np.sin(.7 * t) + .08 * np.sin(2.7 * t)), .20) * .5 + .12 * band(f, 2400, 1.)) * (.35 + .65 * np.clip(t / 7, 0, 1)) * np.where(t > h - a, .55, 1.), 'ten million winds'); s.a(fade(y, .15, .08), a, -31)
    q = np.linspace(a, m, 41); [s.f(modes(.03, (3100, 5200), (.0035, .002), (1, .5), i), t, -29 + 5 * i / 40, .45) for i, t in enumerate(q) if t > 246.6]; s.f(clack(800, 1.), m, -16, .3)                                   # one tick for every day from South Africa to Lusail
    y = lp(crowd(z - c + .02, 6, .1), 900); s.a(fade(y * env(len(y), [(0, 0), (1.6, 1), (z - c, 1)], 's')[:, None], .01, .03), c, -34); s.save('snd_wind2')

def collapse():
    s = Scene(260.8, 281); a, l, g, k, w = E('collapse'), E('look'), E('gold'), E('ask'), E('wing'); d = l - a; y = crowd(d, 7)[::-1]; s.a(fade(lp(y, 1300) * env(len(y), [(0, .12), (d * .6, .25), (d - .04, 1.), (d, 0)], 's')[:, None], .02, .01), a, -29); s.f(whoosh(1.1, 200, 3800, .985, 1.5, 80), l - 1.1, -12)
    y = lp(nz(.3, 'leather'), 1500) * ex(.3, .012) + glide(88 + 90 * ex(.3, .012), amp=ex(.3, .055)) * 1.2; s.f(wet(y, .2, rt=.8), l, -3.5); s.f(boom(3., 100, 34, .7, 81), l, -6); d = 6.6; y = crowd(d, 8, .22); y = y * env(len(y), [(0, 0), (.10, 1.), (1.6, 1.05), (3.8, .5), (d, .0)], 's')[:, None]; w2 = env(len(y), [(0, 0), (2.6, 0), (4.4, 1), (d, 1)], 's')[:, None]; s.a(y * (1 - w2) + lp(y, 520) * w2 * 1.5, l + .04, -20)
    d = 278.3 - g; s.a(swell(dust(d, lambda t: 60 * np.exp(-t / 5.5) + 8, 9, 3800, 9800), [(0, 0), (.6, 1), (k - g, .6), (k - g + .2, .10), (d, .0)]), g, -40); s.a(swell(lp(crowd(8., 10), 420), [(0, 0), (1.2, 1), (7., .4), (8, 0)]), g - .3, -42)
    t = w; i = 0
    while t < w + 2.3: s.f(flap(.105, .55, 90 + i), t, -20 - 9 * (t - w) / 2.3, .1 + .2 * (t - w)); t += .1064; i += 1
    s.save('snd_collapse')

def china():
    s = Scene(278.3, 295); c, w, g, ct, p = E('china'), E('window'), E('gust'), E('cat'), E('purr'); d = w - c; s.a(fade(painted(d, lambda f, t: band(f, 210, 1.) + band(f, 620 * (1 + .2 * np.sin(.8 * t)), .22) * .35, 'night over China'), .3, .1), c, -38); d = 293.5 - w; s.a(fade(painted(d, lambda f, t: (70 / (f + 70)) + .03 * band(f, 900, 1.5), 'city at night'), .08, .1), w, -43)
    for i, t in enumerate(np.arange(w + .4, 293.2, 1.)): s.f(wet(modes(.05, (2100, 3400) if i % 2 else (1750, 2900), (.005, .003), (1, .5), i), .2, rt=.5), t, -35, .5)
    y = cloth(3.6, 14, 5.2) + painted(3.6, lambda f, t: band(f, 420 * (1 + .3 * np.sin(1.4 * t)), .7), 'draught') * .7; s.f(swell(y, [(0, 0), (.5, 1), (1.8, .6), (3.6, 0)]), g - .15, -17); thud = lambda i: lp(nz(.2, 'paw', i), 300) * ex(.2, .02) + glide(95 + 40 * ex(.2, .01), amp=ex(.2, .03)); s.f(thud(1), ct + .02, -21, .1); s.f(thud(2), ct + .13, -24, .1); s.f(wet(mew(), .18, rt=.5, early=1.), V('h2', 2) - .72, -22, .12); s.a(fade(purr(293.45 - p), .25, .12), p, -30, .08, .5); s.save('snd_china')

def balls():
    """two histories of one table, one in each ear. They are the same sound - in the middle of your head - until they are not."""
    s = Scene(293.3, 321); brk, five, sh, fast, far, pull, sp, near = [E('b_' + k) for k in ('brk', 'five', 'shade', 'fast', 'far', 'pull', 'split', 'near')]; b = open(S + '/assets/billiards.bin', 'rb').read(); tP, tE, R = np.frombuffer(b[:12], '<f4'); o = 12; runs = []
    for _ in range(3): n = int(np.frombuffer(b[o:o + 4], '<i4')[0]); o += 4; runs.append(np.frombuffer(b[o:o + 268 * n], '<f4').reshape(n, 67)); o += 268 * n
    T0 = .298
    def clk(t):
        if t < brk: return T0 + (t - brk) * .55
        T1 = tP - .10
        if t < five: return T0 + (T1 - T0) * (t - brk) / (five - brk)
        if t < fast: return T1 + (t - five)
        a, e, D = T1 + fast - five, tE - .35, sp - fast
        if t < sp: u = (t - fast) / D; m0, m1 = D / (e - a), .9 * D / (e - a); return a + (e - a) * ((u ** 3 - 2 * u * u + u) * m0 + 3 * u * u - 2 * u ** 3 + (u ** 3 - u * u) * m1)
        return e + (t - sp) * .9
    tg = np.arange(brk - .3, 319.9, 1 / 480.); Tg = np.array([clk(t) for t in tg]); assert (np.diff(Tg) > 0).all(); film = lambda T: np.interp(T, Tg, tg)
    def hear(run, a, z, pan, out):
        D = run; ts = film(D[:, 0]); v0, v1 = D[:-1, 33:65].reshape(-1, 16, 2), D[1:, 33:65].reshape(-1, 16, 2); J = np.sqrt(((v1 - v0) ** 2).sum(2)).max(1); k = 0
        for i in range(1, len(D)):
            t = ts[i]
            if not (a <= t < z) or D[i, 0] <= 0: continue
            dT = np.interp(t, tg, np.gradient(Tg, tg)); j, q = int(D[i, 65]), int(D[i, 66]); jv = min(1., J[i - 1] / 2.2); depth = 1 - .92 * np.clip((t - fast) / (far - fast + .5), 0, 1) if t < pull else .08 + .92 * np.clip((t - pull) / (sp - pull), 0, 1); g = (.10 + jv) * depth / max(1., dT) ** .45; x0 = 1.27 if j < 0 else D[i, 1 + 2 * j] - 1.27; y = click_ball(jv, i % 97) if j >= 0 and 0 <= q < 16 and j != q else cushion(jv, i % 53) * .8; k += 1; out.append((t, y, g, pan if pan is not None else 0.))
    ev = []; same = 17 ; hear(runs[0], brk - .01, fast + .15, None, ev); hear(runs[0], fast + .15, 320., -.98, ev); hear(runs[2], fast + .15, 320., .98, ev); B = Bus(293.3, 321)
    # the bystander's history, right after the break, only touches one side
    ev2 = []; hear(runs[1], five + .10, fast + .15, .98, ev2); ev = [(t, y, g, (-.98 if five + .10 <= t < fast + .15 else p)) for t, y, g, p in ev] + ev2
    for t, y, g, p in ev: B.add(y * f32(g * (.72 if abs(p) > .5 else 1.)), t, 0, p)
    x = B.x; s.B['fx'].x[:len(x)] += wet(pk(x, -9), .16, rt=.9, early=.8, bright=.4)[:len(x)]
    y = click_ball(1., 3) * 1.2; s.f(wet(np.concatenate([y, np.zeros(n_(.4))]) + np.pad(cushion(1, 5), (0, n_(.49) - n_(.16)))[:n_(.49)] * .6, .25, rt=1.), brk, -7); d = fast - 293.5; s.a(fade(hum(d, 50, (1, .4, .2), .7, 9), .4, 1.2), 293.5, -45)
    s.f(cloth(.8, 21, 4.), sh - .1, -27, .2); s.f(lp(nz(.3, 'step'), 240) * ex(.3, .03), sh + .15, -20, .15); s.f(whoosh(far - fast + 1.2, 1500, 60, .5, 1.6, 95), fast + .1, -13); s.a(swell(painted(sp - far + .4, lambda f, t: band(f, 75, 1.) + .05 * band(f, 5000, 1.2), 'edge of everything'), [(0, 0), (.8, 1), (sp - far, 1), (sp - far + .4, 0)]), far, -36); s.f(whoosh(sp - pull, 120, 2600, .99, 1.4, 96), pull, -11); s.f(boom(2.5, 90, 34, .6, 97), sp, -9); s.save('snd_balls')

def montage():
    from score import FL
    s = Scene(319.8, 338); m = [320., E('x_m1'), E('x_m2'), E('x_m3'), E('x_all'), E('x_just'), E('x_then'), E('x_you')]; X = lambda i, y, lv: s.a(fade(y[:n_(m[i + 1] - m[i] + .25)], .06, .3), m[i], lv)
    X(0, rainbed(2.3, 31), -27); s.f(thunder(2.6, .5, 31), m[0] + .3, -14); X(1, wet(siren(1.9, .62, .22, (415, 466)), .4, rt=1.)[:n_(1.9)], -30); X(2, st(pen_sound(219.2, 2.2)), -29); X(3, fire(2.9, 31, lambda t: 40), -28); a, z = m[4], m[5]; cs = np.concatenate([[0], np.cumsum(FL)]) / sum(FL)
    ht = lambda i, r: cushion(1, i); K2 = [modes(.4, (1830, 3120, 5210), (.06, .04, .02), (1, .7, .5), 1), flap(.3, .9, 5)[:, 0], painted(.4, lambda f, t: band(f, 300, 1.) + .3 * band(f, 2500, 1.), 'w3', stereo=False), whoosh(.35, 1400, 300, .3, 1, 3)[:, 0], hp(nz(.10, 'sp'), 2600) * ex(.10, .02), None, modes(.1, (1650, 2900, 4300), (.01, .007, .004), (1, .6, .3), 2), painted(.3, lambda f, t: band(f, 120, 1.), 'w8', stereo=False), crowd(.3, 40)[:, 0], lp(nz(.2, 'kick'), 1500) * ex(.2, .012), clack(8), click_ball(1., 4), dust(.3, 500, 7)[:, 0], painted(.25, lambda f, t: band(f, 500, 1.), 'w14', stereo=False), fire(.25, 9, lambda t: 200)[:, 0], drop(900, .3, 3), pen_sound(219.6, .2), drop(1200, .2, 4), clack(9), clack(10)]
    for i in range(20):
        t = a + (z - a) * cs[i]; y = K2[i]
        if y is None: y = grains(.3, poisson(900, .3, 'b2'), lambda i, r: ((np.sin(TAU * r.uniform(900, 3600) * tt(.04)) * ex(.04, .005)).astype(f32), 10 ** r.uniform(-1.5, -.4), 0.), 'b2')[:, 0]
        s.f(fade(y[:n_((z - a) * FL[i] / sum(FL) + .05)], .001, .03), t, -13 + 4 * i / 19., (-1) ** i * .35); s.f(clack(850 + i, .8), t, -19 + 5 * i / 19.)
    s.f(whoosh(z - a, 160, 5200, .992, 1.7, 110), a, -9); s.f(boom(3., 90, 30, .8, 111), z, -6)
    for t, g in ((z + .62, -15), (z + 1.50, -14), (m[6] + .60, -15), (m[6] + 1.55, -17), (m[6] + 2.52, -20)): s.f(heart(1, int(t * 10)), t, g)
    s.save('snd_montage')

def attractor():
    s = Scene(336.3, 362); k, j, r, p, m, f = EV['key2'], EV['key3'], E('run'), E('part'), E('many'), E('flap'); s.a(fade(hum(8., 60, (1, .4, .2, .1), .5, 61), .5, 3.), 336.6, -47)
    for i, t in enumerate(k): s.f(wet(clack(200 + i, 1.), .22, rt=1.1), t - .004, -11.5 + (i in (2, 4)) * 1., (i - 2) * .08)
    for i, t in enumerate(j): s.f(wet(clack(210 + i, .8), .35, rt=1.8), t - .004, -16, .2 + i * .1)
    s.f(whoosh(m - r, 260, 900, .8, 1., 120, (-.2, .2)), r, -20); d = f - m; y = painted(d, lambda q, t: (band(q, 340 * 2 ** (2.2 * np.clip(t / d, 0, 1)), 1.4) + .25 * band(q, 5200, 1.2) * np.clip(t / d, 0, 1)) * np.clip(t / d, 0, 1) ** 1.7 * (1 + .25 * np.sin(23 * t)), '26000 lives'); s.a(fade(y, .05, .02), m, -24); s.f(swell(dust(d, lambda t: 40 + 420 * (t / d) ** 2, 12, 3000, 9000), [(0, 0), (d, 1)]), m, -18)
    s.f(flap(.75, 1.5, 7), f - .05, -3.5); s.f(boom(4., 75, 29, 1.1, 121), f + .02, -7); s.f(flap(.6, 1.1, 8), f + .72, -13, -.1); s.f(flap(.5, .9, 9), f + 1.30, -20, -.2); s.save('snd_attractor')

def title():
    s = Scene(357, 394.6); z, d, r, t, up = EV['beat0'], E('do'), E('re'), E('ti'), E('up'); e = 394.5 - 357.6
    s.a(swell(painted(up + 2.2 - 357.6, lambda f, u: band(f, 170, .9) + .12 * band(f, 900, .6) * (1 + .7 * np.sin(1.1 * u)), 'still water'), [(0, 0), (1, 1), (up - 357.6, 1), (up + 2.2 - 357.6, 0)]), 357.6, -45)
    [s.f(wet(drop(rng('w', i).uniform(500, 1100), .8, 50 + i), .6, rt=2.4), q, -34, rng('w', i).uniform(-.8, .8)) for i, q in enumerate((360.05, 364.9, 368.9))]
    s.f(wet(modes(.5, (1830, 3120, 5210), (.075, .05, .03), (1, .7, .5), 1), .35, rt=2.), z[0], -24, -.75); s.f(flap(.35, .7, 60), z[1] - .02, -21, -.55); s.f(swell(painted(.9, lambda f, u: band(f, 260, 1.) + .4 * band(f, 1800, 1.), 'small sea'), [(0, 0), (.2, 1), (.9, 0)]), z[2] - .03, -25, -.32); s.f(rainbed(.7, 61) * env(n_(.7), [(0, 0), (.05, 1), (.7, 0)], 's')[:, None], z[3], -25, -.12); s.f(lp(wet(siren(.5, .4, .1, (415, 440)), .5, rt=1.6), 900), z[4], -29, .1)
    y = painted(1.6, lambda f, u: (band(f, 320, 1.) + .4 * band(f, 2400, 1.2)) * np.where(u < .10, np.maximum(u, 0) / .10, np.exp(-(np.maximum(u, .1) - .1) / .38)), 'match', corr=.5); s.f(y, d - .05, -15, .28); s.a(swell(fire(up - d + 1., 41, lambda t: 5, lambda t: .7), [(0, 0), (.3, 1), (up - d, .8), (up - d + 1, 0)]), d, -42, .25)
    y = lp(nz(.25, 'touch'), 1300) * ex(.25, .012) + glide(80 + 80 * ex(.25, .012), amp=ex(.25, .05)); s.f(y, r, -13, .42); s.f(swell(painted(3., lambda f, u: band(f, 240, .8) * (1 + .5 * np.sin(TAU * 3.2 * np.maximum(u, 0) * np.exp(-np.maximum(u, 0) / 4))) + .15 * band(f, 3000, 1.), 'grass'), [(0, 0), (.1, 1), (2.2, .4), (3, 0)]), r, -25, .45)
    s.f(whoosh(2.6, 380, 1500, .45, .9, 130, (.9, .5)), t - .15, -19); s.f(whoosh(4.8, 110, 620, .55, 1.4, 131), up - .2, -13); s.a(swell(painted(394.4 - up, lambda f, u: band(f, 380, 1.2) + .10 * band(f, 5200, 1.2) + .3 * band(f, 720 * (1 + .15 * np.sin(.5 * u)), .2), 'night air'), [(0, 0), (4, 1), (14, .8), (20.5, .5), (22, 0)]), up, -46)
    q = t + 1.75; i = 0; L = [(-.62, q)]                                                       # the point flies away
    while q < up + 8.: x = (q - t - 1.75) / 8.; s.f(flap(.20 - .06 * x, .7 - .4 * x, 300 + i), q, -20 - 22 * x, -.62 + 1.2 * x); q += .4545; i += 1
    s.save('snd_title')
def ticks():
    """the number in the corner and the lines of evidence are typed too, very quietly, on the same machine"""
    X = json.load(open(S + '/out/texts.json')); r = rng('ticks')
    for i, (ch, t, _) in enumerate(X['digits'][1:]): s = Scene(t - .1, t + 1.3); s.f(wet(clack(900 + i, .9), .25, rt=.8), t - .004, -23, .62); s.save(f'snd_tick{i}')
    for j, (line, a, b, _) in enumerate(X['captions']):
        if '→' in line or 'ERA5' in line: continue
        s = Scene(a - .1, a + 3.2); n = 0
        for ch in line:
            if ch != ' ': s.f(lp(clack(950 + n, .6), 5200), a + n / 26. - .004, -34 + r.uniform(-2, 1), -.60 + .01 * n)
            n += 1 if ch != ' ' else .5
        s.save(f'snd_line{j}')
SEC = dict(origin=origin, typing=typing, coffee=coffee, butterfly=butterfly, chain=chain, rain=rain, petrov=petrov, rock=rock, flames=flames, box=box, napkin=napkin, stadium=stadium, wind2=wind2, collapse=collapse, china=china, balls=balls, montage=montage, attractor=attractor, title=title, ticks=ticks)
if __name__ == '__main__':
    import time
    for n in (sys.argv[1:] or SEC): t = time.time(); SEC[n](); print(f'{n:10s} {time.time() - t:5.1f} s', flush=True)
