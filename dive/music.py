"""The sound of the second dive: 120 beats a minute, half a minute, a ring.
The wind is made from the camera's own speed, so what is seen to hurry is heard to hurry. Every room is entered on a beat, by something that belongs to it. Under water the music is under water. Fourteen rooms run faster and faster; the fifteenth is quiet.
music.py OUT.wav"""
import os, sys, time, importlib.util
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../film/audio", HERE + "/../inward"]
from synth import *
import synth, route
from scipy.signal import stft, istft
from scipy.ndimage import uniform_filter1d, maximum_filter1d
_s = importlib.util.spec_from_file_location("first_score", HERE + "/../inward/score.py"); S = importlib.util.module_from_spec(_s); _s.loader.exec_module(S)
R = route.Route(); LEN = R.dur; N = int(round(LEN * SR)); S.N = N; T = R.t0; B = route.BEAT; bus = {}; rng = np.random.default_rng(12)
def st2(x): x = np.asarray(x, "f8"); return np.stack([x, x]) if x.ndim == 1 else x
def add(x, t, g=1., wet=.25, to="music", hall="hall"):
    """Put a sound on the ring; what hangs over the end comes in at the beginning."""
    x = st2(x) * g; n = x.shape[1]; i = int(round(t * SR)) % N; b = bus.setdefault(to, np.zeros((2, N))); w = bus.setdefault("wet_" + hall, np.zeros((2, N)))
    while n > 0: m = min(n, N - i); b[:, i:i + m] += x[:, :m] * (1 - .5 * wet); w[:, i:i + m] += x[:, :m] * wet; x = x[:, m:]; n -= m; i = 0
A4 = 440.; nt = lambda s: A4 * 2 ** (s / 12)                                     # semitones from A4
CH = {1: (-24, -17, -12, -9, -5, 2), 2: (-28, -21, -12, -9, -5, 0), 3: (-33, -26, -17, -14, -7, -2), 4: (-26, -19, -14, -10, -7, 0), 5: (-29, -22, -14, -10, -7, 0), 6: (-28, -21, -12, -9, -5, 3), 7: (-31, -24, -16, -12, -9, 0), 8: (-29, -22, -13, -10, -7, 2), 9: (-28, -21, -12, -10, -5, 2), 10: (-29, -17, -10, -5), 11: (-28, -16, -9, -4), 12: (-27, -15, -9, -3), 13: (-26, -14, -7, -2), 14: (-25, -13, -7, -1), 15: (-33, -26, -17, -14, -7, 2), 16: (-28, -21, -12, -9, -5, 0)}
TUNE = {1: [(0, 7, 1), (1, 5, 1), (2, 3, 1), (3, 0, 2)], 2: [(0, 7, 1), (1, 8, 1), (2, 3, 1), (3, 0, 2)], 3: [(0, 7, 1), (1, 3, 1), (2, -2, 2)], 4: [(0, 5, 1), (1, 2, 1), (2, -2, 2)], 5: [(0, 10, 1.5), (1.5, 7, .5), (2, 2, 2)], 6: [(0, 12, 1), (1, 10, 1), (2, 8, .5), (2.5, 7, .5), (3, 3, 1)], 7: [(0, 8, 1), (1, 5, 1), (2, 0, 1)], 8: [(0, 11, 1), (1, 7, .5), (1.5, 5, .5), (2, 2, 1)], 9: [(0, 12, 1.5), (1.5, 14, .5), (2, 7, 2)], 15: [(2, 7, 1), (3, 5, 1), (4, 3, 1), (5, 10, 1.5), (6.5, 7, 2.5)], 16: [(0, 8, 1), (1, 7, 1), (2, 3, 1), (3, 5, 1), (4, 2, 1), (5, -1, 1)]}


def pace(): t = np.arange(0, LEN, 1 / 200); return np.array([R.where(q)[2] for q in t])
def wind(p):
    """The air going past: noise whose colour and strength are the camera's speed."""
    x = rng.standard_normal((2, N)); x = np.concatenate([x[:, -SR:], x, x[:, :SR]], 1); f, t, Z = stft(x, SR, nperseg=1024, noverlap=768); q = np.interp((t - 1) % LEN, np.arange(len(p)) / 200, p, period=LEN); fc = 170 * 2 ** (.62 * q); lf = np.log2(np.maximum(f, 20))[:, None]; g = np.exp(-.5 * ((lf - np.log2(fc)) / 1.05) ** 2) + .35 * np.exp(-.5 * ((lf - np.log2(fc * 3.2)) / .5) ** 2); a = np.clip(q / 9., 0, 1.25) ** 1.55; _, y = istft(Z * g * a, SR, nperseg=1024, noverlap=768); y = y[:, SR:SR + N]; return y
def climb(p):
    """A chord of octaves that rises with every e-fold of size and is, one round later, where it was."""
    z = np.cumsum(np.interp(np.arange(N) / SR, np.arange(len(p)) / 200, p)) / SR; turns = round(z[-1] * .22); e = z / z[-1] * turns; y = np.zeros((2, N)); amp = np.clip(np.interp(np.arange(N) / SR, np.arange(len(p)) / 200, p) / 9, 0, 1.2) ** 1.3
    for j in range(9):
        for m, a in ((1., 1.), (1.4983, .4)):
            o = (e + j) % 9; f = 40 * m * 2 ** o; w = np.exp(-.5 * ((o - 4.1) / 1.5) ** 2) * a; ph = 2 * np.pi * np.cumsum(f) / SR
            for v, d in enumerate((.0, .9)): y[v] += w * (np.sin(ph + d) + .35 * np.sin(2 * ph + d))
    return y * amp
kick = lambda v=1., d=.42: (lambda t: st2((np.sin(2 * np.pi * np.cumsum(46 + 130 * np.exp(-t / .018)) / SR) * np.exp(-t / .13) + .5 * np.sin(2 * np.pi * np.cumsum(92 + 200 * np.exp(-t / .012)) / SR) * np.exp(-t / .06) + .25 * np.exp(-t / .002) * np.sign(np.sin(2 * np.pi * 1900 * t))) * v * np.clip((d - t) / .05, 0, 1)))(tt(d))
hat = lambda v=.3, d=.07, p=0.: pan(hp(noise(d, 1)[0], 7000) * np.exp(-tt(d) / .013), p) * v
clap = lambda v=.5: bp(noise(.25), 900, 5200) * sum(np.where(tt(.25) >= q, np.exp(-(tt(.25) - q) / (.006 if q < .025 else .055)), 0) for q in (0, .011, .023, .030)) * v * .5
def impact(v=1., f1=30, d=2.6): b = boom(d, 105, f1, .8) * np.clip(tt(d) / .004, 0, 1); n_ = noise(d) * np.exp(-tt(d) / .16); return st2(b)[:, :int(d * SR)] * v + bp(n_, 180, 3800) * .34 * v + hp(n_, 4500) * .10 * v
def reverse(x): return st2(x)[:, ::-1]
def grains(n, d, lo, hi, v=.4, sp=.012): y = np.zeros((2, int(d * SR))); [(lambda i, g: y[:, i:i + g.shape[1]].__iadd__(g[:, :y.shape[1] - i]))(int(rng.uniform(0, max(.01, d - .1)) * SR), pan(bp(noise(.09, 1)[0], lo, hi) * np.exp(-tt(.09) / sp), rng.uniform(-.8, .8)) * rng.uniform(.3, 1)) for _ in range(n)]; return y * v
def splash(v=.6): t = tt(1.4); return bp(noise(1.4), 400, 7000) * (np.exp(-t / .22) + .5 * np.exp(-((t - .12) / .10) ** 2)) * v * .5
def chirp(v=.3, p=0.): d = rng.uniform(.10, .2); t = tt(d); f = rng.uniform(2600, 4200); return pan(np.sin(2 * np.pi * np.cumsum(f * (1 + .22 * np.sin(2 * np.pi * rng.uniform(14, 30) * t))) / SR) * np.sin(np.pi * t / d) ** 2, p) * v


def place(k, d):
    """What each room sounds like when nothing happens in it."""
    t = tt(d); x = noise(d); y = np.zeros((2, len(t))); sn = lambda r: .5 + .5 * smooth_noise(d, r)[0]
    def put(s, at, g=1.): s = st2(s); i = int(at * SR); n = min(s.shape[1], y.shape[1] - i); (y[:, i:i + n].__iadd__(s[:, :n] * g) if n > 0 and i >= 0 else None)
    each = lambda step, f, a=0.: [f(i, a + i * step) for i in range(int((d - a) / step))]
    if k == 1: y += bp(x, 700, 6000) * .030 * (1 + .4 * sn(3)) + .010 * np.sin(2 * np.pi * 100 * t) + .004 * np.sin(2 * np.pi * 15625 / 2 * t); y += grains(int(26 * d), d, 1500, 7000, .10, .004)
    if k == 2: y += bp(x, 250, 1700) * sn(.9) ** 2 * .10 + lp(x, 200) * .05; each(.5, lambda i, s: put(S.drip(rng.uniform(-.8, .8), .5), s + rng.uniform(0, .2)))
    if k == 3: y += lp(x, 170) * .34 + bp(x, 170, 420) * .05; [put(S.bubble(rng.uniform(-.8, .8), .55), s) for s in rng.uniform(0, d - .3, int(6 * d))]
    if k == 4: y += lp(x, 300) * .14 + bp(x, 300, 900) * .03; each(.5, lambda i, s: [put(S.knock(150, .16, .8, -.3), s, .8), put(S.knock(128, .16, .7, .3), s + .11, .8)])
    if k == 5: y += bp(x, 260, 1100) * .10 * (1 + .8 * smooth_noise(d, .5)[0]) + bp(x, 1200, 5000) * .012
    if k == 6: y += lp(x, 260) * .04; [put(grains(9, .30, 1200, 7000, .5, .006), s) for s in rng.uniform(0, d - .4, int(4 * d))]; put(S.murmur(d, .10), 0)
    if k == 7: y += lp(x, 240) * .05 + bp(x, 500, 1500) * .006; put(S.murmur(d, .16), 0)
    if k == 8: y += bp(x, 900, 9000) * .055 * (1 + .3 * sn(2)) + grains(int(60 * d), d, 900, 5000, .16, .005); [put(bell(rng.choice([1870, 2210, 2640]), .8, .10, rng.uniform(-.7, .7)), s) for s in rng.uniform(0, d - .9, 3)]
    if k == 9: y += bp(x, 160, 700) * .07 * sn(.6) + lp(x, 140) * .10; [put(S.drip(rng.uniform(-.7, .7), .25), s) for s in rng.uniform(0, d - .6, 3)]
    if k == 10: y += bp(x, 1400, 7000) * .012 + lp(x, 200) * .06; [put(S.drip(rng.uniform(-.8, .8), .6), s) for s in rng.uniform(0, max(.1, d - .6), 4)]
    if k == 11: each(.125, lambda i, s: put(S.knock(2100 if i % 2 else 1650, .05, .5, .4 * (-1) ** i, 1.9), s, .7))
    if k == 12: y += bp(x, 2500, 9000) * .010; [put(chirp(.16, rng.uniform(-.9, .9)), s) for s in rng.uniform(0, d - .25, int(7 * d))]
    if k == 13: y += bp(x, 3800, 6500) * .016 * (.6 + .4 * np.sin(2 * np.pi * 60 * t)) + bp(x, 300, 1200) * .03 * sn(1)
    if k == 14: y += .016 * np.sin(2 * np.pi * 50 * t) + .010 * np.sin(2 * np.pi * 150 * t) + lp(x, 260) * .05
    if k == 15: c = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 27 * t) > .2) * np.clip(np.sin(2 * np.pi * .8 * t) * 3, 0, 1); y += pan(c, -.6) * .007 + pan(np.roll(c, 9000), .7) * .006 + bp(x, 180, 700) * .045 * (1 + .7 * smooth_noise(d, .4)[0])
    if k == 16: [put(chirp(.09, rng.uniform(.2, .9)), s) for s in rng.uniform(0, d - .25, int(3 * d))]; p = np.maximum(0, np.sin(2 * np.pi * 24 * t)) ** 6; y += lp(p * np.random.default_rng(1).standard_normal(len(t)), 260) * .50 * (.55 + .45 * np.sin(2 * np.pi * t / 3.)) + bp(x, 300, 1300) * .010
    return y


def sound():
    s0 = time.time(); p = pace(); ids = [L.id for L in R.L]; at = {k: T[i] for i, k in enumerate(ids)}; ln = {k: T[i + 1] - T[i] for i, k in enumerate(ids)}; fall = at[10]; hush = at[15]; duck = np.ones(N)
    def dk(t, a=.55, r=.22): i = np.arange(int(r * SR)); j = (int(round(t * SR)) + i) % N; duck[j] = np.minimum(duck[j], 1 - a * (1 - i / len(i)) ** 1.6)
    # rooms, heard through the way in before they are entered
    for k in ids:
        pre, post = .9 if ln[k] > .8 else .45, .35; d = pre + ln[k] + post; x = place(k, d); t = tt(d)[:x.shape[1]] - pre; far = st2(bp(x.mean(0), 350, 1700, 1)); o = np.clip((t + .10) / .16, 0, 1); o = o * o * (3 - 2 * o); e = np.clip((ln[k] + post - t) / (post + .1), 0, 1) ** 1.4; add(x * o * e * 1.25 + far * .6 * np.clip(1 + t / pre, 0, 1) ** 2.4 * (1 - o), at[k] - pre, 1., .30, "place", {2: "pool", 3: "sea", 13: "pool", 10: "pool"}.get(k, "hall"))
    # harmony: a bed, a bass, and a figure in sixteenths that opens as we hurry
    for k in ids:
        c = CH[k]; d = ln[k]; big = 1. if k < 10 else 1.15 if k < 15 else .85
        if k == 15: cs = [(0, 2.25, CH[15]), (2.25, 2.25, (-28, -21, -12, -9, -5, 3))]
        elif k == 16: cs = [(0, 1.5, CH[16]), (1.5, 1.5, (-29, -22, -14, -10, -7, 2))]
        else: cs = [(0, d, c)]
        for o, dd, c in cs:
            for i, n in enumerate(c[1:]): add(strings(nt(n), dd, 1500 if k < 10 else 2600 if k < 15 else 1100, 5, .10 if k < 15 else .5, .45), at[k] + o, .125 * big * (.7 if k == 15 else 1.), .45, "bed")
            if k in (7, 9, 15): [add(choir(nt(n), dd, .15 if k < 15 else .7, .8, "a" if k != 15 else "u", 6), at[k] + o, .11, .7, "bed") for n in c[2:5]]
            t = tt(dd + .1); f = nt(c[0] if c[0] > -30 else c[0] + 12); add((np.sin(2 * np.pi * f * t) + .45 * np.sin(4 * np.pi * f * t) + .22 * np.sin(6 * np.pi * f * t)) * env(dd + .1, .01, .12), at[k] + o, .20 if k < 15 else .13, .05, "bed")
        if k < 15:
            step = B / 4 if k >= 6 else B / 2; seq = [q + 12 for q in (c[2:] if len(c) > 4 else c[1:])]; pat = [0, 2, 1, 3, 2, 1, 3, 2]
            for i in range(int(round(d / step))): n = seq[pat[i % 8] % len(seq)] + (12 if i % 8 in (3, 6) else 0); w = np.interp((at[k] + i * step) % LEN, np.arange(len(p)) / 200, p) / 9; v = .22 + .45 * min(1, w) + (.10 if i % 4 == 0 else 0); add(pluck(nt(n), .9, .55, .55 * np.sin(i * 1.9), 0, .35 + .5 * min(1, w), .990), at[k] + i * step, v * .62, .30)
    # the lullaby, on whatever there is in the room
    voice = {1: lambda f, l: S.musicbox(f * 2, .55, .1, 2.4), 2: lambda f, l: S.mallet(f * 2, .6, -.1, 2.4), 3: lambda f, l: S.mallet(f, .9, .1, 2.6), 4: lambda f, l: S.reed(f, l * B * .95, 1.0), 5: lambda f, l: S.glass(f * 2, l * B, .8), 6: lambda f, l: piano(f, .6, 2.6), 7: lambda f, l: strings(f, l * B, 3400, 6, .06, .3) * .7, 8: lambda f, l: pluck(f, 2.2, .9, -.1, .3), 9: lambda f, l: S.glass(f, l * B, .9), 15: lambda f, l: piano(f, .5, 4.5), 16: lambda f, l: S.musicbox(f * 2, .6, .05, 2.6)}
    for k, n_ in TUNE.items(): [add(voice[k](nt(n), l), at[k] + b * B, .62 if k not in (15, 16) else .70, .5, "tune", {2: "pool", 3: "sea", 9: "sea", 15: "sea"}.get(k, "hall")) for b, n, l in n_ if b * B < ln[k] - .05]
    # what is struck
    beats = np.arange(0, hush - 1e-6, B)
    for i, t in enumerate(beats):
        k = ids[int(np.searchsorted(T, t + 1e-6, side="right") - 1)]
        if k == 3 or t < at[1] + B * 1: continue
        add(kick(.9 if k < 10 else 1.05), t, .62, .06, "drums"); dk(t)
        if k >= 2 and i % 2 == 1 and k < 10: add(clap(.5), t, .55, .25, "drums")
    for t in np.arange(at[2], fall, B / 2): k = ids[int(np.searchsorted(T, t + 1e-6, side="right") - 1)]; (add(hat(.32 if round(t / (B / 2)) % 2 else .18, .06, .3), t, .8, .1, "drums") if k != 3 else None)
    for t in np.arange(at[6], fall, B / 4): add(hat(.13, .04, -.4), t, .8, .1, "drums")
    n = 0; t = fall
    while t < hush - .10:                                                             # falling: the drum forgets how to stop
        q = (t - fall) / (hush - fall); add(taiko(.5 + .5 * q, 62 + 40 * q, .7), t, .30 + .30 * q, .2, "drums"); add(clap(.25 + .55 * q), t, .5, .15, "drums"); n % 2 == 0 and add(kick(1.), t, .55, .05, "drums"); n % 2 == 0 and dk(t, .4, .12); n += 1; t += B / 2 if q < .30 else B / 4 if q < .68 else B / 8
    # through: a rush that ends exactly where the next room begins, a blow, and what the room says first
    for i, k in enumerate(ids):
        hard = {15: 1.25, 16: .35, 1: .55}.get(k, .75 + .25 * min(1, i / 12)); add(impact(hard, 30 if k < 10 else 27, 2.8 if k in (15, 9) else 1.6 if k < 10 else .8), at[k], .60, .30, "hits"); dk(at[k], .7, .30)
        if k != 16: r = S.whoosh(1.2, 1.15, 200, 7500, .8); add(r, at[k] - 1.15, .30 if k < 10 else .22, .25, "hits"); c_ = reverse(bell(nt(CH[k][-1] + 12), 1.1, .5)); add(c_[:, :int(1.1 * SR)], at[k] - 1.1, .22, .4, "hits")
    acc = lambda k, x, o=0., g=1., w=.4, h="hall": add(x, at[k] + o, g, w, "hits", h)
    acc(1, grains(90, .5, 2500, 9000, .8, .004), 0, .5); acc(1, S.knock(1900, .1, .7), 0, .7); acc(2, splash(.7), 0, .8, .6, "pool"); acc(2, S.squeak(.4, .8), 1.0, .7, .6, "pool"); acc(3, splash(.9), 0, .5, .5, "sea"); [acc(3, S.bubble(rng.uniform(-.7, .7), .9), .05 + .045 * q, .8, .6, "sea") for q in range(16)]; acc(3, whale([(0, 210), (.5, 420), (1.1, 330)], 1.3, .7), .5, .45, .8, "sea"); acc(4, S.knock(140, .3, 1.), 0, 1.2); [acc(4, S.reed(nt(q), .55, .8), .02, .5, .6) for q in (2, 5, 10)]; acc(5, bell(nt(26), 2.4, .5), 0, .5, .8); acc(5, strings(nt(-29), 1.4, 900, 6, .25, .6), .45, .55, .6)
    [acc(6, grains(26, .35, 900, 7000, .9, .006), .07 * q, .6) for q in range(6)]; [acc(7, strings(nt(q), .32, 4200, 7, .02, .25), 0, .26, .5) for q in (-19, -12, -4, 0, 5)]; acc(7, taiko(1., 58, 1.6), 0, .7); acc(8, bell(nt(-22), 2.6, .8), 0, .6, .6); acc(8, grains(70, .7, 1200, 7000, .5, .004), 0, .7); acc(9, bell(nt(-29), 4., 1.), 0, .8, .8, "sea"); acc(9, choir(nt(7), 1.4, .2, .8, "a", 7), .55, .35, .8, "sea"); acc(10, grains(30, .3, 2500, 11000, 1.3, .003), 0, .8, .4, "pool"); [acc(10, bell(nt(q), 1.1, .5, .4), .03 * i, .35) for i, q in enumerate((27, 34, 39))]; [acc(11, S.knock(2400, .08, .9, .5 * (-1) ** q, 2.3), .0625 * q, .7, .2) for q in range(12)]; acc(12, chirp(.5, .3), .02, .8); acc(12, grains(30, .4, 500, 3000, .7, .012), 0, .6); acc(13, splash(.7), 0, .6, .4, "pool"); acc(14, bell(2093, 1.0, .7, .2), .0, .6, .4)
    add(whale([(0, 130), (.55, 300), (1.2, 250), (2.0, 340), (2.8, 110)], 3.1, 1.), at[15] + .95, .85, .85, "hits", "sea"); add(boom(4.0, 60, 32, .7), at[15] + .02, .35, .3, "hits"); add(S.knock(210, .2, .5, -.1), at[16] + ln[16] - .20, .5, .3, "hits")
    q = p / 9; bus["wind"] = wind(p) * .20; bus["climb"] = climb(p) * .030
    # the mix
    tm = np.arange(N) / SR; w = np.clip(1 - np.abs((tm - (at[3] + at[4]) / 2)) / ((at[4] - at[3]) / 2 + .05), 0, 1); wet = np.clip(w * 9, 0, 1); wrap = lambda x, f: f(np.concatenate([x, x, x], 1))[:, N:2 * N]; dull = lambda x: wrap(x, lambda y: lp(y, 420)) * 1.7
    vac = np.ones(N); i = lambda t: int(round(t * SR)) % N; vac[i(hush - .11):i(hush - .012)] = 0.; vac = uniform_filter1d(vac, int(.012 * SR), mode="wrap")                                                     # a held breath
    mix = np.zeros((2, N)); G = dict(place=1.6, bed=.66, music=8., tune=2.1, drums=.92, hits=1.05, wind=1.25, climb=1.8)
    for b, g in G.items(): x = bus[b]; x = x * (duck if b in ("bed", "music", "climb", "tune") else 1); x = x * (1 - wet) + dull(x) * wet if b in ("bed", "music", "tune", "climb") else x; mix += x * g; print(f"{b} {20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9):.0f}", end="  ")
    for h, (ir, g) in S.halls().items(): mix += S.circ(bus.get("wet_" + h, np.zeros((2, N))), ir) * g * .9 if "wet_" + h in bus else 0
    mix = mix * (.03 + .97 * vac); mix = wrap(mix, lambda y: hp(y, 28)); mix = S.open_up(mix); print(f"\nwritten in {time.time() - s0:.0f} s"); return mix


def master(mix, out, goal=-13.6):
    import pyloudnorm as pyln; from scipy.signal import resample_poly; from scipy.io import wavfile; lufs = lambda x: pyln.Meter(SR).integrated_loudness(np.concatenate([x, x], 1).T)
    pw = uniform_filter1d((mix ** 2).mean(0), int(.3 * SR), mode="wrap") ** .5; g = (np.maximum(pw, 1e-5) / np.median(pw)) ** -.18; mix = mix * uniform_filter1d(g, int(.2 * SR), mode="wrap")
    for _ in range(4):
        mix = mix * 10 ** ((goal - lufs(mix)) / 20); pk = np.abs(resample_poly(np.concatenate([mix[:, -960:], mix, mix[:, :960]], 1), 4, 1, axis=1)).max(0)[3840:-3840].reshape(-1, 4).max(1); need = np.minimum(1, 10 ** (-1.4 / 20) / np.maximum(pk, 1e-6)); w = int(.004 * SR); need = -maximum_filter1d(-need, 2 * w + 1, mode="wrap"); mix = mix * uniform_filter1d(need, w, mode="wrap")
    wavfile.write(out, SR, np.clip(mix.T, -1, 1).astype("f4")); pk = np.abs(resample_poly(mix, 4, 1, axis=1)).max(); print(f"{out}: {N / SR:.3f} s, {lufs(mix):.1f} LUFS, true peak {20 * np.log10(pk):.1f} dBTP"); band = bp(mix, 500, 8000)
    print("rooms, dB all / phone:", "  ".join(f"{L.id}:{20 * np.log10(np.sqrt((mix[:, int(T[i] * SR):int(T[i + 1] * SR)] ** 2).mean())):.0f}/{20 * np.log10(np.sqrt((band[:, int(T[i] * SR):int(T[i + 1] * SR)] ** 2).mean())):.0f}" for i, L in enumerate(R.L)))


if __name__ == "__main__": master(sound(), sys.argv[1])
