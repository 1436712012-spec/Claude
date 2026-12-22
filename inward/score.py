"""The sound of INWARD: sixty seconds that fall for ever.

A Shepard-Risset glissando sinks a minor third in every layer, so each room is entered exactly on the root of a new key, and after eight rooms the music has fallen two octaves and is where it began.
One lullaby (written for this film) runs through all of it; every room plays it on something that belongs there. The beat is always a thing in the room: a dripping tap, a kitchen knife, a clock, a child asleep.
What lies behind the way in is heard before it is seen: thin and muffled, and wide open the moment we are through. Everything is written into a ring, tails included, so the loop has no seam.

  score.py out.wav         the film
  score.py --stems DIR     every room as a loop of its own, and what each creature says when it is touched, for the page"""
import json, os, sys, time
import numpy as np
from scipy.signal import fftconvolve
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE + "/../film/audio", HERE]
from synth import *
import synth
from inward import Ring
RING = Ring(json.load(open(HERE + "/layers.json"))); LEN = RING.total; N = int(round(LEN * SR)); B = 7.5 / 12; K = RING.K; buses = {}
T0 = lambda k: RING.t0[k]
def when(k, d):
    """The moment the camera is d metres from the way in of layer k."""
    lo, hi = 0., RING.L[k]["dur"] - 1e-3; C = RING.P[k][2] - RING.C[k][2]
    for _ in range(40): m = (lo + hi) / 2; lo, hi = (m, hi) if RING.at(T0(k) + m)[1] - C > d else (lo, m)
    return T0(k) + lo
def add(x, t, g=1.0, wet=.3, bus="hall"):
    x = np.asarray(x, "f4"); x = np.stack([x, x]) if x.ndim == 1 else x; i = np.arange(x.shape[1]) + int(round(t * SR))
    for b, w in (("dry", 1 - wet * .6), (bus, wet)):
        if w <= 0: continue
        o = buses.setdefault(b, np.zeros((2, N), "f4")); [np.add.at(o[c], i % N, x[c] * g * w) if x.shape[1] > N else ring_add(o[c], i[0] % N, x[c] * g * w) for c in (0, 1)]
def ring_add(o, i, x): n = min(len(x), N - i); o[i:i + n] += x[:n]; o[:len(x) - n] += x[n:]
def circ(x, h): h = h[:, :N]; return np.fft.irfft(np.fft.rfft(x, N, axis=1) * np.fft.rfft(h, N, axis=1), N, axis=1)
key = [((-3 * k + 6) % 12) - 6 for k in range(8)]; C4 = hz("C4"); st = lambda s: C4 * 2 ** (s / 12)
CH = [(0, 4, 7, 12), (5, 9, 12, 16), (9, 12, 16, 19), (4, 8, 11, 14)]                       # I, IV with its seventh, vi, and the dominant of the room below
A = [(7, 2), (4, 1), (9, 2), (12, 1), (11, 1), (9, 1), (7, 1), (4, 2), (2, 1)]; Bm = [(12, 1.5), (11, .5), (7, 1), (9, 2), (5, 1), (4, 1), (5, 1), (9, 1), (8, 3)]; Cm = [(4, 1), (7, 1), (12, 1), (14, 1.5), (12, .5), (9, 1), (16, 2), (14, .5), (12, .5), (11, 2), (8, 1)]; Dm = [(7, 3), (9, 3), (4, 3), (2, 3)]
TUNE = [A, Bm, Dm, A, Cm, A, Bm, A]
def tune(k): t = T0(k); out = []; [(out.append((t + sum(l for _, l in TUNE[k][:i]) * B, st(n + key[k]), l * B))) for i, (n, l) in enumerate(TUNE[k])]; return out


# instruments that only live here
def musicbox(f, vel=.6, p=0., d=3.2):
    t = tt(d); y = np.sin(2 * np.pi * f * t) * np.exp(-t * 2.1) + .30 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t * 3.4) + .34 * np.sin(2 * np.pi * 5.42 * f * t) * np.exp(-t * 11) + .12 * np.sin(2 * np.pi * 9.1 * f * t) * np.exp(-t * 26); y *= 1 - np.exp(-t / .0007); c = bp(noise(.02), 2500, 9000) * np.exp(-tt(.02) / .003) * .10; y = pan(y, p); y[:, :c.shape[1]] += c; return y * vel * .36 * np.clip((d - t) / .2, 0, 1)
def mallet(f, vel=.6, p=0., d=3.0, bright=1.0):
    t = tt(d); y = np.sin(2 * np.pi * f * t) * np.exp(-t * 1.9) + .22 * bright * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t * 7) + .05 * bright * np.sin(2 * np.pi * 9.7 * f * t) * np.exp(-t * 20); y *= (1 - np.exp(-t / .002)) * (1 + .18 * np.sin(2 * np.pi * 4.6 * t)); return pan(y, p) * vel * .42 * np.clip((d - t) / .2, 0, 1)
def glass(f, d, vel=.5, p=0.):
    t = tt(d + 1.4); y = np.sin(2 * np.pi * f * t + 1.3 * np.sin(2 * np.pi * 4.3 * t) * .12) + .16 * np.sin(2 * np.pi * 2.01 * f * t) + .05 * np.sin(2 * np.pi * 4.2 * f * t); return pan(y * env(d + 1.4, .5, 1.5) * (1 + .15 * smooth_noise(d + 1.4, 5)[0]), p) * vel * .3
def recorder(notes, vel=.5):
    """A school recorder: hardly any overtones, a chiff, and never quite in tune."""
    out = xiao([(s + .25, h * 2 * 2 ** (rng.normal(0, 9) / 1200), l * .93) for s, h, l in notes], vel); return out
def reed(f, d, vel=.4, p=0.):
    t = tt(d + .12); y = sum(saw(f * 2 ** (c / 1200), len(t), rng.random()) for c in (-6, 5)) * .5; y = bp(y, 300, 3400, 1) + .3 * bp(y, 900, 1400); return pan(y * env(d + .12, .06, .12) * (1 + .10 * np.sin(2 * np.pi * 5.2 * t)), p) * vel * .3
def knock(f, d=.12, vel=.5, p=0., body=2.2): t = tt(d); y = np.sin(2 * np.pi * f * t) * np.exp(-t / .018) + .6 * np.sin(2 * np.pi * f * body * t) * np.exp(-t / .009); y = pan(y, p); return (y + bp(noise(d), 900, 6000) * np.exp(-t / .004) * .6) * vel * .5
def drip(p=0., vel=.5): d = .5; t = tt(d); f0 = rng.uniform(700, 1500); y = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 1.4 * t / .06 * (t < .06) + 1.4 * (t >= .06))) / SR) * np.exp(-t / .035) * (1 - np.exp(-t / .002)); return pan(y, p) * vel * .4
def bubble(p=0., vel=.4): d = .25; t = tt(d); f0 = rng.uniform(260, 700); y = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 2.4 * t)) / SR) * np.exp(-t / .05) * np.sin(np.clip(t / .02, 0, 1) * np.pi / 2); return pan(y, p) * vel * .4
def whoosh(d, peak, lo, hi, vel=.5): x = noise(d); t = tt(d); e = np.where(t < peak, np.clip(t / peak, 0, 1) ** 3, np.exp(-(t - peak) / (d - peak) * 5)); a, b, c = bp(x, lo, lo * 2.5), bp(x, lo * 2.5, hi * .6), hp(x, hi * .6); return (a * 1.2 + b * e + c * e * e * .5) * e * vel * .5
def squeak(d=.42, vel=.5): t = tt(d); f = np.interp(t, [0, .07, .2, d], [620, 1450, 1180, 540]); ph = 2 * np.pi * np.cumsum(f * (1 + .02 * np.sin(2 * np.pi * 47 * t))) / SR; y = np.tanh(2.4 * np.sin(ph) + .8 * np.sin(2 * ph)); return pan(bp(y, 500, 5200) * env(d, .02, .16), .1) * vel * .3
def murmur(d, vel=.4):
    """People talking in another room: syllables without words."""
    out = np.zeros((2, int(d * SR)))
    for v in range(4):
        f0 = [118, 205, 142, 255][v]; t = tt(d); syl = np.clip(smooth_noise(d, 5.2)[0] * 1.6 + .15, 0, 1) * np.clip(smooth_noise(d, .7)[0] * 2 + .4, 0, 1); f = f0 * (1 + .16 * smooth_noise(d, 3)[0]); s = saw(f, len(t), rng.random()); m = np.clip(.5 + .5 * smooth_noise(d, 4)[0], 0, 1); y = bp(s, 300, 620) * m + bp(s, 700, 1200) * (1 - m) + .5 * bp(s, 1700, 2500) * m; out += pan(y * syl, [-.6, .5, .15, -.2][v])
    return lp(out, 1500) * vel * .5


# rooms: what is heard in each, given its length; index 0 is where the camera enters
def room(k, d):
    t = tt(d); x = noise(d); beat = lambda f: [f(i, i * B) for i in range(int(d / B))]; y = np.zeros((2, len(t)))
    def put(s, at, g=1.0): i = int(at * SR); s = np.asarray(s); s = np.stack([s, s]) if s.ndim == 1 else s; n = min(s.shape[1], y.shape[1] - i); (n > 0 and i >= 0) and y[:, i:i + n].__iadd__(s[:, :n] * g)
    if k == 0:                                               # corridor: tubes humming, steps running past, far voices
        y += .012 * np.sin(2 * np.pi * 100 * t) + .006 * np.sin(2 * np.pi * 300 * t) + bp(x, 3000, 9000) * .003 + lp(x, 300) * .05; [put(knock(rng.uniform(170, 240), .16, .34, np.clip(-.7 + 1.5 * s / d, -1, 1)), s, .8 * np.exp(-((s - d * .45) / 2.2) ** 2)) for s in np.arange(.2, d - .2, .235)]; put(murmur(d, .10), 0)
    if k == 1:                                               # pool: water against tile, drops
        w = bp(x, 250, 1600) * (.5 + .5 * smooth_noise(d, .9)[0]) ** 2; y += w * .10 + lp(x, 220) * .07; beat(lambda i, s: put(drip(rng.uniform(-.8, .8), .55 if i % 3 == 0 else .28), s + .01))
    if k == 2:                                               # plain: insects, wind, a heart when the eye is open
        c = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 27 * t) > .2) * np.clip(np.sin(2 * np.pi * .8 * t) * 3, 0, 1); y += pan(c, -.6) * .010 + pan(np.roll(c, 9000) * np.sin(2 * np.pi * 300 * t), .7) * .012 + bp(x, 180, 600) * .05 * (1 + .6 * smooth_noise(d, .4)[0])
    if k == 3:                                               # well: supper being cut, bowls, a wireless, cloth in the wind
        y += lp(x, 500) * .05 + bp(x, 800, 3000) * .010; [put(knock(330 if i % 3 == 0 else 410, .10, .5 if i % 3 == 0 else .30, .55, 1.7), i * B + j * B / 2, .55) for i in range(int(d / B)) for j in (0, 1) if not (i % 6 == 5)]; [put(bell(rng.choice([1870, 2210, 2640]), .7, .12, rng.uniform(-.7, .7)), rng.uniform(0, d - .8)) for _ in range(7)]; put(murmur(d, .13), 0)
    if k == 4: y += bp(x, 200, 900) * .10 * (1 + .7 * smooth_noise(d, .35)[0]) + bp(x, 900, 4000) * .02 * (1 + smooth_noise(d, .5)[0])                      # sky: only wind
    if k == 5:                                               # dinner: a clock that runs backwards, bowls and chopsticks, talk without words
        y += .014 * np.sin(2 * np.pi * 50 * t) + .010 * np.sin(2 * np.pi * 150 * t); [put(knock(1500 if i % 2 else 1150, .10, .55, -.35, 1.9)[:, ::-1], i * B) for i in range(int(d / B))]; [put(bell(rng.choice([2450, 2980, 3320]), .5, .16, rng.uniform(-.5, .5)), rng.uniform(0, d - .6)) for _ in range(10)]; put(murmur(d, .24), 0)
    if k == 6:                                               # under water
        y += lp(x, 160) * .30 + bp(x, 160, 420) * .05 * (1 + smooth_noise(d, .6)[0]); [put(bubble(rng.uniform(-.8, .8), .5), s) for s in rng.uniform(0, d - .3, 34)]; y += .010 * np.sin(2 * np.pi * 120 * t) * np.sign(np.sin(2 * np.pi * 60 * t))
    if k == 7:                                               # bedroom: a child breathing, and something large that purrs
        br = np.clip(np.sin(2 * np.pi * t / (3 * B * 2)), -1, 1); y += bp(x, 500, 2200) * np.clip(br, 0, 1) ** 1.5 * .030 + bp(x, 300, 1300) * np.clip(-br, 0, 1) ** 1.5 * .024; p = np.maximum(0, np.sin(2 * np.pi * 24 * t)) ** 6; y += pan(lp(p * np.random.default_rng(1).standard_normal(len(t)), 260), -.1) * .55 * (.55 + .45 * np.sin(2 * np.pi * t / (3 * B * 4))) + lp(x, 200) * .02
    return y.astype("f4")


def through(k):
    """A room as the ear meets it: from behind the way in, then all around, then left behind."""
    pre, dur, post = 3.2, RING.L[k]["dur"], .9; x = room(k, pre + dur + post); n = x.shape[1]; t = tt(pre + dur + post)[:n] - pre; far = bp(x.mean(0), 350, 1700, 1); far = np.stack([far, far]); g = np.where(t < 0, .55 * np.clip(1 + t / pre, 0, 1) ** 2.2, 0); o = np.clip((t + .12) / .30, 0, 1); o = o * o * (3 - 2 * o); e = np.clip((dur + post - t) / (post + .5), 0, 1) ** 1.5; return x * o * e + far * g * (1 - o)


def music(k):
    t0 = T0(k); r = key[k]; mel = tune(k); warm = [.6, .5, .55, .45, 1.0, .55, .7, .5][k]
    for b, ch in enumerate(CH):                          # soft bed, and a bass
        tb = t0 + b * 3 * B; vow = "a" if k == 4 else "u"
        for i, n in enumerate(ch): f = st(n + r - (12 if n + r > 9 else 0)); add(strings(f, 3 * B, 900 if k != 4 else 2200, 4, .5, .9), tb, .13 * warm, .5); (i < 3 and k in (2, 4, 7)) and add(choir(f, 3 * B, .6, 1.0, vow, 5), tb, (.16 if k == 4 else .09), .7)
        n = ch[0] + r - 24; n = n + 12 if n < -20 else n; d = 3 * B + .5; tb_ = tt(d); add((np.sin(2 * np.pi * st(n) * tb_) + .35 * np.sin(4 * np.pi * st(n) * tb_)) * env(d, .05, .7), tb, .115, .05)
    if k == 0: add(recorder([(a - t0, h, l) for a, h, l in mel], .5), t0 - .25, .62, .55)
    if k == 1: [add(mallet(h * 2, .62, .25 * np.sin(i)), a, .85, .75, "pool") for i, (a, h, l) in enumerate(mel)]; [add(mallet(st(CH[b][q] + r), .26, -.4 + .4 * q), t0 + (b * 3 + q) * B, .7, .75, "pool") for b in range(4) for q in (1, 2)]
    if k == 2: [add(glass(h * 2, l, .62), a, .8, .75) for a, h, l in mel]; [add(piano(h, .42, 4.5), a, .5, .6) for a, h, l in mel]
    if k == 3:                                           # the tune comes from somebody's wireless
        x = np.zeros((2, int(8.6 * SR))); [x[:, int((a - t0) * SR):][:, :q.shape[1]].__iadd__(q) for a, h, l in mel for q in [reed(h, l * .96, .8)[:, :x.shape[1] - int((a - t0) * SR)]]]; [x[:, int((b * 3 + q) * B * SR):][:, :z.shape[1]].__iadd__(z) for b in range(4) for q in (1, 2) for z in [reed(st(CH[b][q] + r), .22, .30)]]
        x = np.tanh(bp(x, 420, 2600) * 2.6) * .30; x += bp(noise(8.6), 1200, 5000) * .010 * (rng.random(x.shape[1]) > .9); add(x * env(8.6, .1, .8), t0, 1.0, .45)
    if k == 4: [add(piano(h * 2, .55, 4.0, .1), a, .60, .55) for a, h, l in mel]; [add(strings(h, l, 3200, 6, .12, .5), a, .34, .55) for a, h, l in mel]; [add(pluck(st(CH[b][q % 4] + r + 12 * (q // 4)), 2.4, .5, -.5 + q * .2), t0 + (b * 3 + q * .5) * B, .42, .5) for b in range(4) for q in range(6)]
    if k == 5:                                           # an old upright, some strings of which have slipped
        for i, (a, h, l) in enumerate(mel): add(piano(h * 2 ** (rng.normal(0, 14) / 1200), .5, 3.4, -.2), a + rng.normal(0, .012), .60, .25); add(piano(h * 2 ** ((17 if i % 3 == 1 else -9) / 1200), .35, 3.0, -.1), a + .012, .34, .25)
        [add(piano(st(CH[b][q] + r - 0) * 2 ** (rng.normal(0, 11) / 1200), .26, 2.0, -.25), t0 + (b * 3 + q) * B, .5, .25) for b in range(4) for q in (1, 2)]
    if k == 6: [add(lp(mallet(h, .8, .3 * np.sin(i * 2), 3.4, .5), 900), a, 1.15, .8, "sea") for i, (a, h, l) in enumerate(mel)]; [add(lp(mallet(st(CH[b][q] + r), .4, -.3 + .3 * q, 2.6, .5), 700), t0 + (b * 3 + q) * B, .8, .8, "sea") for b in range(4) for q in (1, 2)]
    if k == 7: [add(musicbox(h * 4, .62, .05), a, .80, .22) for a, h, l in mel]; [add(musicbox(st(CH[b][q % 4] + r) * 2 * (2 if q == 4 else 1), .27, -.25 + .1 * q), t0 + (b * 3 + q * .5) * B, .75, .22) for b in range(4) for q in range(1, 6)]


WET = [.35, .7, .3, .45, .25, .12, .55, .12]; HALL = ["hall", "pool", "hall", "hall", "hall", "hall", "sea", "hall"]; GAIN = [.95, 1.05, 1.0, 1.0, .95, .95, 1.0, 1.15]
def halls(): return dict(hall=(reverb_ir(2.8, .018, 1.0, 1.2), .55), pool=(reverb_ir(4.6, .030, 1.8, .8), .75), sea=(reverb_ir(5.0, .010, 1.5, 3.2), .80))
def circ_sum(x, h):
    """A tail longer than the ring comes round again."""
    if h.shape[1] > N: h = np.pad(h, ((0, 0), (0, -h.shape[1] % N))).reshape(2, -1, N).sum(1)
    return circ(x, h)


def open_up(x):
    """Most people will hear this from a telephone, which has nothing below 400 Hz. The deep tones get overtones that a small speaker can carry, the bottom steps back a little, and wherever the middle grows thin it is lifted. On the ring, without phase."""
    from scipy.ndimage import uniform_filter1d; n = x.shape[1]; f = np.fft.rfftfreq(n, 1 / SR); up = lambda c, o: 1 / (1 + (c / np.maximum(f, 1e-3)) ** (2 * o)); dn = lambda c, o: 1 - up(c, o); F = lambda y, w: np.fft.irfft(np.fft.rfft(y, axis=1) * w, n, axis=1); rms = lambda y, s_: np.sqrt(uniform_filter1d((y ** 2).mean(0), int(s_ * SR), mode="wrap"))
    deep = F(x, up(70, 2) * dn(250, 2)); e = rms(deep, .12) + 1e-5; h = np.tanh(1.8 * deep / e) * e; h = F(h + .5 * np.abs(deep), up(360, 3) * dn(2400, 1)); x = x + .85 * h
    full = rms(x, 3.0); mid = F(x, up(450, 2) * dn(5200, 1)); m = rms(mid, 1.2); want = full * 10 ** (-6.5 / 20); g = np.clip(want / np.maximum(m, 1e-6), 1, 10 ** (9 / 20)); g = uniform_filter1d(g, int(.9 * SR), mode="wrap"); return F(x, 1 - .34 * dn(170, 1)) + mid * (g - 1)


def stems(out):
    global N, T0, LEN
    import pyloudnorm as pyln, subprocess; from scipy.io import wavfile; os.makedirs(out, exist_ok=True); m = pyln.Meter(SR); LEN = 7.5; N = int(7.5 * SR); T0 = lambda k: 0.0; H_ = halls(); M = int(.15 * SR)
    def save(x, name, br): wavfile.write(f"{out}/{name}.wav", SR, np.clip(x.T, -1, 1).astype("f4")); subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{out}/{name}.wav", "-b:a", br, f"{out}/{name}.mp3"], check=True); os.remove(f"{out}/{name}.wav")
    def mixdown(): x = buses["dry"].astype("f8"); return x + sum(circ_sum(buses[b], h) * g for b, (h, g) in H_.items() if b in buses)
    for k in range(K):
        buses.clear(); music(k); x = room(k, 8.1); e = np.sqrt(np.clip(np.minimum(tt(8.1), 8.1 - tt(8.1)) / .6, 0, 1)); add(x * e, -.3, GAIN[k], WET[k], HALL[k]); y = mixdown(); y = open_up(hp(np.concatenate([y, y, y], 1), 30)[:, N:2 * N]); y *= 10 ** ((-18 - m.integrated_loudness(np.concatenate([y, y], 1).T)) / 20); save(np.concatenate([y[:, -M:], y, y[:, :M]], 1), f"s{k}", "112k")
    LEN = 24.0; N = int(24 * SR); buses.clear(); ch = lambda k, q: [st(n + key[k]) for n in q]                                                     # touched: three seconds each
    [add(knock(200, .2, .8, .3 - .1 * i), 0 + .22 * i, .8, .8) for i in range(9)]; add(murmur(1.6, .5)[:, ::-1], .3, .7, .7); add(squeak(.42, .9), 3, 1.1, .6, "pool"); add(squeak(.30, .6), 3.5, .9, .6, "pool"); add(bell(st(key[2] - 24), 2.8, 1.0), 6, .9, .7); [add(bell(f, 1.6, .5, .3 * i - .4), 9 + .11 * i, .7, .5) for i, f in enumerate((1870, 2210, 2640, 1870))]; add(sum(choir(f, 1.4, .25, 1.0, "a", 5) for f in ch(4, (0, 4, 7, 12))), 12, .30, .7); [add(piano(f, .6, 2.8), 15, .4, .3) for f in ch(5, (-12, -11, -6, 1))]; add(whale([(0, 170), (.5, 380), (1.1, 300), (1.9, 130)], 2.1, .9), 18, .9, .8, "sea"); [add(musicbox(f * 2, .6), 21 + .12 * i, .7, .25) for i, f in enumerate(ch(7, (0, 4, 7, 12, 16)))]
    y = mixdown(); y *= .7 / np.abs(y).max(); save(y, "touch", "112k"); print(sorted(os.listdir(out)), sum(os.path.getsize(f"{out}/{f}") for f in os.listdir(out)) // 1024, "KB")


def main(out):
    s0 = time.time()
    # the fall itself; written in closed form so that the end is the beginning
    t = np.arange(N) / SR; y = np.zeros((2, N))
    for j in range(-4, 7):
        for m, a in ((1., 1.), (1.5, .32)):
            for v, det in enumerate((-.0011, .0013)): e = j - t / 30; f = C4 * 2 ** e * m; w = np.exp(-.5 * ((np.log2(f) - np.log2(210)) / 1.15) ** 2); c = round(C4 * 30 / np.log(2) * m * (1 + det) * 4) / 4; y[v] += a * w * np.sin(-2 * np.pi * c * 2 ** e + .3 * v); y[1 - v] += .5 * a * w * np.sin(-2 * np.pi * c * 2 ** e + .3 * v)
    add(y * .036 * (1 + .25 * np.sin(2 * np.pi * t / 7.5 - np.pi / 2)), 0, 1, .5)
    for k in range(K):
        t0 = T0(k); music(k)
        add(through(k), t0 - 3.2, GAIN[k], WET[k], HALL[k])
        add(whoosh(2.4, 1.55, 160, 5200, .62), t0 - 1.55, .34, .4); b_ = boom(3.0, 84, 34, .5); add(b_ * np.clip(tt(3.0) / .012, 0, 1), t0 - .02, .20, .15)                                              # going through
    # things that happen
    c = st(key[0] + 12); [add(bell(c * m, 3.0, .32, -.3), T0(0) + .02 + i * B, .5, .75) for i, m in enumerate((1., 1.5))]                                             # a school bell, far off
    add(squeak(), when(1, 13.5), .55, .7, "pool"); m = when(2, 38); add(bell(st(key[2] - 24), 6.0, .9), m, .55, .7); add(strings(st(key[2] - 12), 2.6, 1500, 6, 1.4, 1.4), m - .6, .20, .7); [add(taiko(.55, 46, 1.2), m + .5 + i * B * 1.5 + j * .21, .30 * (1 - .35 * j), .2) for i in range(4) for j in (0, 1)]
    add(bell(2350, 2.0, .5, -.1), when(3, 3.0), .30, .5); add(whale([(0, 150), (.7, 310), (1.5, 260), (2.4, 120)], 2.6, .8), T0(6) + 1.5, .55, .8, "sea"); add(bell(st(key[6] + 24), 3.2, .5), when(6, 10.0), .30, .6); add(bell(st(key[6] + 19), 3.2, .5), when(6, 10.0) + .42, .28, .6)                 # the lift arrives
    add(bell(st(key[7] + 31), 2.6, .35, .1), when(7, .9), .22, .5)
    print("written in", round(time.time() - s0), "s", {k: round(float(np.abs(v).max()), 2) for k, v in buses.items()})
    mix = buses["dry"].astype("f8")
    for b, (h, g) in halls().items():
        if b in buses: mix += circ(buses[b], h) * g
    big = np.concatenate([mix, mix, mix], 1); big = hp(big, 28); mix = open_up(big[:, N:2 * N])
    import pyloudnorm as pyln; from scipy.ndimage import maximum_filter1d, uniform_filter1d; from scipy.signal import resample_poly
    lufs = lambda x: pyln.Meter(SR).integrated_loudness(x.T)
    # gentle levelling, then a look-ahead limiter, all on the ring
    p = uniform_filter1d((mix ** 2).mean(0), int(.4 * SR), mode="wrap") ** .5; g = (np.maximum(p, 1e-5) / np.median(p)) ** -.22; mix = mix * uniform_filter1d(g, int(.3 * SR), mode="wrap")
    for _ in range(4):
        mix = mix * 10 ** ((-14.2 - lufs(np.concatenate([mix, mix], 1))) / 20); pk = np.abs(resample_poly(np.concatenate([mix[:, -960:], mix, mix[:, :960]], 1), 4, 1, axis=1)).max(0)[3840:-3840].reshape(-1, 4).max(1); need = np.minimum(1, 10 ** (-1.6 / 20) / np.maximum(pk, 1e-6)); w = int(.006 * SR); need = -maximum_filter1d(-need, 2 * w + 1, mode="wrap"); mix = mix * uniform_filter1d(need, w, mode="wrap")
    from scipy.io import wavfile; wavfile.write(out, SR, np.clip(mix.T, -1, 1).astype("f4")); pk = np.abs(resample_poly(mix, 4, 1, axis=1)).max(); seam = np.abs(mix[:, 0] - mix[:, -1]).max(); print(f"{out}: {N / SR:.3f} s, {lufs(mix):.1f} LUFS, true peak {20 * np.log10(pk):.1f} dBTP, step at the seam {seam:.4f} against a median step of {np.median(np.abs(np.diff(mix))):.4f}, {time.time() - s0:.0f} s")
    q = [20 * np.log10(np.sqrt((mix[:, int(T0(k) * SR):int(T0(k) * SR) + int(7.5 * SR)] ** 2).mean())) for k in range(K)]; print("level of the rooms, dB:", " ".join(f"{v:.1f}" for v in q))


if __name__ == "__main__": stems(sys.argv[2]) if sys.argv[1] == "--stems" else main(sys.argv[1])
