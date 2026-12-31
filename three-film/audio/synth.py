"""Sound workshop: every noise and every note in the film is computed here. No samples.

All functions return mono (n,) or stereo (n, 2) float arrays at 48 kHz, roughly peaking at 1.
"""
import functools
import numpy as np
from scipy import signal as sg

SR = 48000
sec = lambda n: int(round(n * SR))
tt = lambda d: np.arange(sec(d)) / SR
db = lambda x: 10 ** (x / 20)
rng = np.random.default_rng


# ------------------------------------------------------------------ tools
@functools.lru_cache(None)
def _sos(kind, f, o): return sg.butter(o, np.clip(np.atleast_1d(f) / (SR / 2), 1e-4, .999) if kind == 'band' else min(f / (SR / 2), .999), kind, output='sos')
def lp(x, f, o=2): return sg.sosfilt(_sos('low', f, o), x, axis=0)
def hp(x, f, o=2): return sg.sosfilt(_sos('high', f, o), x, axis=0)
def bp(x, a, b, o=2): return sg.sosfilt(sg.butter(o, [a / (SR / 2), min(b / (SR / 2), .999)], 'band', output='sos'), x, axis=0)
def norm(x, p=1.): return x * (p / (np.abs(x).max() + 1e-9))
def white(d, s=0): return rng(s).standard_normal(sec(d)).astype('f4')
def fade(x, a=.005, b=.02):
    x = np.array(x, float); n = len(x); i = min(n, max(1, sec(a))); j = min(n, max(1, sec(b))); w = np.ones(n); w[:i] *= .5 - .5 * np.cos(np.pi * np.arange(i) / i); w[n - j:] *= .5 + .5 * np.cos(np.pi * np.arange(j) / j); return x * (w if x.ndim == 1 else w[:, None])


def shaped(d, tilt=-1., s=0, st=False):
    """Noise with a power-law spectrum (tilt -1: pink, -2: brown) that loops without a seam."""
    n = sec(d); r = rng(s); f = np.fft.rfftfreq(n, 1 / SR); a = np.maximum(f, 18.) ** (tilt / 2); a[f < 12] = 0
    out = [np.fft.irfft(a * (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))), n) for _ in range(2 if st else 1)]; x = np.stack(out, 1) if st else out[0]; return x / (x.std() * 3.5)


def slow(d, rate, s=0, lo=0., hi=1.):
    """A smooth random curve."""
    n = max(4, int(d * rate) + 4); y = rng(s).uniform(lo, hi, n); x = np.linspace(0, n - 1, sec(d)); i = np.minimum(x.astype(int), n - 2); a = x - i; a = a * a * (3 - 2 * a); return y[i] * (1 - a) + y[i + 1] * a


def curve(d, pts):
    """Piecewise-linear automation: [(time, value) ...]."""
    p = np.array(pts, float); return np.interp(tt(d), p[:, 0], p[:, 1])


def modes(d, fr, dec, amp, s=0, jit=.0):
    """A struck object: a few decaying partials."""
    t = tt(d); r = rng(s); return sum(a * np.exp(-t * 6.9 / q) * np.sin(2 * np.pi * f * (1 + r.normal() * jit) * t + r.uniform(0, .6)) for f, q, a in zip(fr, dec, amp))


def burst(d, a, b, dec, s=0): return bp(white(d, s), a, b) * np.exp(-tt(d) * 6.9 / dec)
def pan(x, p=0., w=1.):
    """Place a mono sound; a hair of delay in the far ear."""
    x = np.asarray(x, float)
    if x.ndim == 2: a = np.sqrt([(1 - p) / 2 * 2, (1 + p) / 2 * 2]); return x * np.minimum(a, 1.25)
    th = (p + 1) * np.pi / 4; k = int(abs(p) * 26); l, r = x * np.cos(th) * 1.2, x * np.sin(th) * 1.2
    if k: l, r = (np.concatenate([np.zeros(k), l[:-k]]), r) if p > 0 else (l, np.concatenate([np.zeros(k), r[:-k]]))
    return np.stack([l, r], 1)


def pitch(x, k): n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)      # tape speed
def far(x, m): return lp(x, max(500., 9000. / (1 + m / 14.)), 2) / (1 + m / 9.)                       # air eats the treble


@functools.lru_cache(None)
def ir(t60, bright=.5, pre=.012, s=0, low=1.):
    """Room: diffuse noise whose treble dies first, a few early slaps, decorrelated ears."""
    d = t60 * 1.1; t = tt(d); r = rng(s); out = []
    for c in range(2):
        x = np.zeros(len(t))
        for a, b, k in ((60, 300, low), (300, 1200, 1.), (1200, 4000, .35 + .6 * bright), (4000, 11000, .10 + .55 * bright)): x += bp(r.standard_normal(len(t)), a, b, 2) * np.exp(-t * 6.9 / (t60 * k)) * (.6 + .4 * k)
        for _ in range(7): i = sec(r.uniform(.004, .06)); x[i] += r.uniform(1.5, 5.) * r.choice([-1, 1])
        out.append(np.concatenate([np.zeros(sec(pre)), x]))
    y = np.stack(out, 1); return (y / np.sqrt((y ** 2).sum(0)).mean()).astype('f4')


def verb(x, h): x = x if x.ndim == 2 else np.stack([x, x], 1); return np.stack([sg.oaconvolve(x[:, c], h[:, c]) for c in range(2)], 1)[:len(x)]


# ------------------------------------------------------------------ instruments
midi = lambda m: 440. * 2 ** ((m - 69) / 12)
NOTE = {n: i for i, n in enumerate('C C# D D# E F F# G G# A A# B'.split())}; NOTE.update(Bb=10, Eb=3, Ab=8, Db=1, Gb=6)
def hz(n): return midi(12 * (int(n[-1]) + 1) + NOTE[n[:-1]])


def piano(f, d=5., v=.6, s=0):
    """Felt piano: soft hammer, three slightly unequal strings."""
    t = tt(d); r = rng(int(f * 7) + s); y = np.zeros(len(t)); B = 3.2e-4 * (f / 260) ** .8
    for n in range(1, 17):
        fn = n * f * np.sqrt(1 + B * n * n)
        if fn > 9000: break
        a = n ** -1.05 * np.exp(-n * (.50 - .30 * v)) * abs(np.sin(np.pi * n * .118)) ** .5; q = 7.5 * (220 / f) ** .45 / (1 + .32 * (n - 1)); e = .72 * np.exp(-t * 6.9 / (q * .32)) + .28 * np.exp(-t * 6.9 / q)
        y += a * e * sum(np.sin(2 * np.pi * fn * (1 + c) * t + r.uniform(0, 6.28)) for c in (-1.9e-4, 0, 2.3e-4)) / 3
    y *= 1 - np.exp(-t / .0035); k = sec(.09); y[:k] += lp(white(.09, s + 5), 420) * np.exp(-tt(.09) / .016) * .22 * v; return fade(y * (.35 + .9 * v) * 1.6, .001, .12)


@functools.lru_cache(None)
def _saw(top):
    n = np.arange(2048) / 2048; return sum(np.sin(2 * np.pi * k * n) / k for k in range(1, top + 1)) * .55


def strings(f, d, a=.8, r=1.2, bright=.5, s=0, vib=1., voices=6):
    """A section: detuned bows, each with its own vibrato; opens up as it swells. Stereo."""
    t = tt(d); g = rng(int(f * 13) + s); tab = _saw(int(np.clip(7500 / f, 3, 60))); out = np.zeros((len(t), 2)); e = np.minimum(1, t / a) ** 1.4 * np.minimum(1, (d - t) / r) ** 1.2
    for i in range(voices):
        p = f * (1 + g.normal() * .0022) * (1 + vib * .0034 * np.sin(2 * np.pi * g.uniform(4.6, 5.9) * t + g.uniform(0, 6)) * np.minimum(1, t / 1.2) + .0016 * (slow(d, 1.3, int(g.integers(1e6))) - .5)); ph = (np.cumsum(p) / SR + g.random()) % 1 * 2048; j = ph.astype(int); q = ph - j; y = tab[j] * (1 - q) + tab[(j + 1) % 2048] * q; out += pan(y * slow(d, 2.2, int(g.integers(1e6)), .75, 1.05), (i / (voices - 1) - .5) * 1.3)
    lo, hi = lp(out, 260 + f * .9), lp(out, 900 + 5200 * bright); m = (e * (.25 + .75 * bright))[:, None]; return fade((lo * (1 - m * .6) + hi * m) * e[:, None] / voices * 1.9, .002, .02)


def choir(f, d, a=1.6, r=2.2, s=0, vowel=(620, 1080, 2550)):
    x = strings(f, d, a, r, .9, s + 40, 1.5, 7); return sum(bp(x, q * .82, q * 1.2, 1) * k for q, k in zip(vowel, (1., .62, .22))) * 2.4 + lp(x, f * 1.6) * .5


def pluck(f, d=3., bright=.5, s=0, bend=0.):
    """Guzheng: a string that remembers its own past."""
    N = SR / f - .5; n = int(N); q = N - n; x = np.zeros(sec(d)); r = rng(int(f * 3) + s); e = r.uniform(-1, 1, n + 1); e = lp(e, 1500 + 9000 * bright, 1); p = int(n * .13) + 1; e -= np.roll(e, p); x[:n + 1] = e; g = .9985 - .0009 * (f / 300); a = np.zeros(n + 3); a[0] = 1; a[n] = -g * .5 * (1 - q); a[n + 1] = -g * .5; a[n + 2] = -g * .5 * q; y = sg.lfilter([1.], a, x)
    if bend: k = 1 + bend * np.exp(-((tt(d) - .16) / .07) ** 2) + bend * .10 * np.sin(2 * np.pi * 5.5 * tt(d)) * np.clip((tt(d) - .3) * 3, 0, 1); y = np.interp(np.minimum(np.cumsum(k), len(y) - 1), np.arange(len(y)), y)
    return fade(norm(y + .35 * bp(y, 180, 420, 1)), .0008, .2)


def glass(f, d=3., s=0): t = tt(d); return fade((np.sin(2 * np.pi * f * t) + .30 * np.sin(2 * np.pi * f * 2.756 * t) * np.exp(-t * 5) + .12 * np.sin(2 * np.pi * f * 5.404 * t) * np.exp(-t * 11) + .16 * np.sin(2 * np.pi * f * 1.0016 * t)) * np.exp(-t * 6.9 / (d * .95)) * (1 - np.exp(-t / .002)) * .7, .0005, .1)
def bell(f, d=5., s=0): return modes(d, [f * k for k in (.5, 1, 1.19, 1.5, 2, 2.52, 2.98, 4.1)], [d * k for k in (1., .8, .55, .5, .42, .25, .2, .12)], (.35, 1, .32, .22, .45, .2, .16, .09), s) * .5


def boom(d=2.6, f0=92., f1=33., s=0, dirt=.4):
    """A blow you feel before you hear."""
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t / .085); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6.9 / (d * .8)); y += dirt * lp(white(d, s), 210) * np.exp(-t / .16) * 2.2 + dirt * .5 * burst(d, 500, 2600, .10, s + 1); return fade(np.tanh(y * 1.6) * .9, .001, .1)


def drum(f=70., d=.9, s=0, skin=.5): t = tt(d); p = f * (1 + .9 * np.exp(-t / .028)); return fade(np.tanh(1.4 * np.sin(2 * np.pi * np.cumsum(p) / SR) * np.exp(-t * 6.9 / d)) + skin * burst(d, 180, 1400, .11, s) * .9, .0008, .05)
def heart(v=1.): x = np.zeros(sec(.62)); a, b = drum(48, .34, 1, .06), drum(43, .30, 2, .04); x[:len(a)] += a; x[sec(.255):sec(.255) + len(b)] += b * .72; return lp(x, 160) * v


def riser(d, s=0, top=5200.):
    """Air rushing towards a cut."""
    t = tt(d); u = t / d; n = white(d, s); out = np.zeros(len(t))
    for i in range(6): a = 180 * (top / 180) ** (i / 5); w = np.exp(-((u * 5 - i) / 1.1) ** 2); out += bp(n, a * .7, a * 1.4, 1) * w * (1 + i * .15)
    f = 55 * 2 ** (u * 2.6); return fade((out + .20 * sg.sawtooth(2 * np.pi * np.cumsum(f) / SR, .5) * u) * u ** 2.2, .01, .004)


# ------------------------------------------------------------------ foley
def click(s=0, f=2600., d=.05): return modes(d, (f, f * 1.72, f * .31), (.018, .010, .030), (.6, .35, .5), s) + burst(d, 1500, 9000, .006, s) * .9
def switch(s=0): x = np.zeros(sec(.16)); a, b = click(s, 2100), click(s + 1, 3000); x[:len(a)] += a * .55; x[sec(.030):sec(.030) + len(b)] += b; return x
def torch(s=0): x = np.zeros(sec(.12)); a, b = click(s, 3300, .03), click(s + 1, 4300, .03); x[:len(a)] += a * .6; x[sec(.021):sec(.021) + len(b)] += b * .8; return x


def hammer(s=0):
    """Hammer, nail, board, wall."""
    d = .9; return norm(modes(d, (168, 312, 455, 690, 1120), (.34, .22, .15, .10, .05), (1., .75, .6, .4, .3), s, .02) + modes(d, (2350, 3870, 5210), (.16, .11, .07), (.22, .16, .10), s + 2, .02) + burst(d, 300, 7000, .022, s) * 1.5)


def knock(s=0, hard=.7):
    """Knuckles on a hollow door."""
    d = .55; return norm(modes(d, (118, 196, 287, 410, 640), (.24, .17, .12, .08, .05), (1., .8, .55, .42, .25), s, .025) + burst(d, 700, 3200, .010, s) * 1.1 * hard + burst(d, 120, 500, .045, s + 3) * .8)


def bolt(s=0, d=.7):
    """A steel bar goes home."""
    x = modes(d, (412, 913, 1520, 2380, 3710, 5120), (.20, .22, .17, .12, .08, .05), (.55, .8, .7, .5, .3, .2), s, .015) + burst(d, 900, 9000, .012, s) * 1.6 + modes(d, (96, 171), (.12, .10), (1., .6), s) * .9; k = burst(.05, 1500, 6000, .02, s + 7) * .35; y = np.zeros(sec(d) + sec(.028)); y[:len(k)] += k; y[sec(.028):] += x; return norm(y)


def thud(s=0, d=.8, f=62.): return norm(drum(f, d, s, .25) + modes(d, (143, 231, 377), (.16, .12, .08), (.6, .45, .25), s, .03) + burst(d, 90, 900, .06, s + 2))


def scrape(d, s=0, f=1.):
    """Heavy furniture on a hard floor: stick, slip, stick, slip."""
    r = rng(s); n = sec(d); y = np.zeros(n + SR); t = 0.
    while t < d: p = burst(.10, 160 * f, 1500 * f, r.uniform(.012, .035), int(r.integers(1e6))) * r.uniform(.3, 1.) + modes(.10, (92 * f, 154 * f, 243 * f, 512 * f), (.07, .06, .05, .03), (.9, .8, .6, .3), int(r.integers(1e6)), .06) * r.uniform(.2, .7); i = sec(t); y[i:i + len(p)] += p; t += r.uniform(.013, .045)
    return norm(y[:n])


def step(kind='road', s=0):
    d = .28; h = {'road': (110, .05, 900, 5200, .5), 'wet': (100, .05, 1400, 8000, .9), 'stair': (150, .08, 700, 4200, .5), 'tile': (170, .05, 1100, 5200, .6), 'wood': (120, .10, 300, 2200, .4), 'sock': (85, .06, 200, 1100, .3)}[kind]; x = modes(d, (h[0], h[0] * 1.9), (h[1] * 1.6, h[1]), (1., .5), s, .08) + burst(d, h[2], h[3], .035, s) * h[4]; k = burst(d, h[2], h[3], .05, s + 1) * h[4] * .5; i = sec(.045 + .03 * rng(s).random()); x[i:] += k[:len(x) - i]; return norm(x)


def rain(d, s=0, hard=.6):
    x = shaped(min(d, 14.), -.35, s, True); k = int(np.ceil(sec(d) / len(x))); x = np.tile(x, (k, 1))[:sec(d)]; x = hp(lp(x, 7800), 420) * .8; r = rng(s + 1); y = np.zeros((sec(d) + 4800, 2))
    for _ in range(int(d * 46 * hard)): f = r.uniform(1400, 5600); q = modes(.03, (f, f * 1.5), (.018, .010), (1., .4), int(r.integers(1e6))) * r.uniform(.05, .5) ** 1.5; i = int(r.integers(sec(d))); y[i:i + len(q)] += pan(q, r.uniform(-1, 1))
    return x + y[:sec(d)] * .55


def wind(d, s=0, f=420.):
    x = shaped(min(d, 16.), -.8, s, True); k = int(np.ceil(sec(d) / len(x))); x = np.tile(x, (k, 1))[:sec(d)]; g = slow(d, .35, s, .12, 1.)[:, None]; return bp(x, 90, f) * g * 2.2 + bp(x, f, f * 2.4, 1) * g ** 3 * .9


def rumble(d, s=0): x = shaped(min(d, 15.), -1.6, s, True); k = int(np.ceil(sec(d) / len(x))); return hp(lp(np.tile(x, (k, 1))[:sec(d)], 230), 28) * 2.


def hum(d, f=50., s=0, harm=(.5, 1., .25, .55, .12, .3, .05, .18)):
    t = tt(d); return sum(a * np.sin(2 * np.pi * f * (i + 1) * t + i * 1.3) for i, a in enumerate(harm)) * slow(d, 3., s, .8, 1.) * .3


def crackle(d, s=0, rate=14):
    r = rng(s); y = np.zeros((sec(d) + 9600, 2))
    for _ in range(int(d * rate)): f = r.uniform(700, 5200); q = (burst(.06, f * .6, f * 1.8, r.uniform(.004, .03), int(r.integers(1e6)))) * r.random() ** 3; i = int(r.integers(sec(d))); y[i:i + len(q)] += pan(q, r.uniform(-.8, .8))
    return y[:sec(d)] + hp(lp(shaped(d, -1.4, s, True), 340), 55) * .8 * slow(d, 5, s, .5, 1.)[:, None]


def siren(d, s=0, lo=520., hi=1080., per=4.2):
    t = tt(d); f = lo + (hi - lo) * (.5 - .5 * np.cos(2 * np.pi * t / per + s)) ** 1.2; f *= curve(d, [(0, 1.03), (d, .96)]); p = 2 * np.pi * np.cumsum(f) / SR; return lp(np.sin(p) + .4 * np.sin(2 * p) + .25 * np.sin(3 * p), 1700) * .5


def vocal(d, f0, form, s=0, rough=.3, breath=.25):
    """A throat: glottal pulses through moving formants. f0 is a curve in Hz, form a list of (centre curve, width, gain)."""
    r = rng(s); n = sec(d); f0 = np.broadcast_to(f0, n) * (1 + .010 * (slow(d, 22, s) - .5) * 2 + rough * .05 * (slow(d, 70, s + 1) - .5) * 2); ph = np.cumsum(f0) / SR; g = (ph % 1); src = np.where(g < .62, np.sin(np.pi * g / .62) ** 2, 0); src = np.diff(src, prepend=0) * 14 * (1 + rough * np.sin(np.pi * ph) * 1.2); src += breath * white(d, s + 2) * (.3 + .7 * np.where(g < .6, 1, .2)); B = 480; out = np.zeros(n + B)
    w = np.hanning(B * 2)
    for c, bw, k in form:                                        # overlap-add through a resonator that moves
        c = np.broadcast_to(c, n)
        for i in range(0, n, B):
            a, b = max(0, i - B), min(n, i + B); fc = c[min(i, n - 1)]; q = np.exp(-np.pi * bw / SR); th = 2 * np.pi * min(fc, 9000) / SR; y = sg.lfilter([1 - q], [1, -2 * q * np.cos(th), q * q], np.concatenate([src[max(0, a - 1400):b]])); y = y[-(b - a):]; ww = w[B - (i - a):B + (b - i)]; out[a:b] += y * ww * k
    return norm(out[:n])


def groan(d=2.6, f=82., s=0):
    """The dead have air left, and nothing to say with it."""
    r = rng(s); u = tt(d) / d; f0 = f * (1 + .22 * np.sin(np.pi * u ** r.uniform(.6, 1.6)) - .18 * u) * (1 + .05 * np.sin(2 * np.pi * r.uniform(2, 4) * tt(d))); o = r.uniform(.8, 1.25); y = vocal(d, f0, [(curve(d, [(0, 330 * o), (d * .5, r.uniform(480, 640) * o), (d, 350 * o)]), 95, 1.), (curve(d, [(0, 850 * o), (d * .5, r.uniform(960, 1300) * o), (d, 800 * o)]), 130, .55), (2350 * o, 260, .16)], s, .9, .55); return fade(y * np.sin(np.pi * u ** .8) ** .7, .08, .25)


def breath(d=1.2, s=0, out=False): u = tt(d) / d; x = white(d, s); c = 1500 if not out else 950; return (bp(x, c * .6, c * 1.7, 1) + .4 * bp(x, 3600, 6400, 1)) * np.sin(np.pi * np.clip(u, 0, 1) ** (1.5 if not out else .55)) ** 1.6 * .5


def cat_meow(s=0):
    d = .78; u = tt(d) / d; f0 = curve(d, [(0, 520), (.10, 640), (.30, 760), (.52, 690), (d, 430)]); y = vocal(d, f0, [(curve(d, [(0, 500), (.12, 900), (.34, 1350), (d, 620)]), 160, 1.), (curve(d, [(0, 1500), (.12, 2900), (.34, 2300), (d, 1200)]), 260, .8), (4100, 420, .28)], s, .10, .06); return fade(y * np.minimum(1, u / .16) ** .7 * np.minimum(1, (1 - u) / .42), .02, .10)


def purr(d, s=0): t = tt(d); r = 25 * (1 + .06 * np.sin(2 * np.pi * .7 * t)); g = np.maximum(0, np.sin(2 * np.pi * np.cumsum(r) / SR)) ** 2.4; return (lp(white(d, s), 420) * 1.6 + .3 * bp(white(d, s + 1), 700, 1900)) * g * (.65 + .35 * np.sin(2 * np.pi * .42 * t))


def drop(s=0, f=1000.):
    """One drop: the note is the bubble it traps."""
    d = .42; t = tt(d); p = f * (1 + .75 * np.minimum(t / .10, 1) ** 1.6); y = np.sin(2 * np.pi * np.cumsum(p) / SR) * np.exp(-t / .040) * np.minimum(1, t / .0015); x = np.zeros(sec(d + .02)); k = burst(.02, 2500, 9000, .004, s) * .30; x[:len(k)] += k; x[sec(.016):sec(.016) + len(y)] += y; return norm(x)


def bubbles(d, rate, lo, hi, s=0, st=True, dec=.03):
    r = rng(s); y = np.zeros((sec(d) + SR // 2, 2))
    for _ in range(int(d * rate)): f = np.exp(r.uniform(np.log(lo), np.log(hi))); q = r.uniform(.5, 1.6) * dec; t = np.arange(int(q * 5 * SR)) / SR; z = np.sin(2 * np.pi * (f * t + f * .9 * t * t / (q * 5))) * np.exp(-t / q) * np.minimum(1, t / .0012) * r.random() ** 2; i = int(r.integers(sec(d))); y[i:i + len(z)] += pan(z, r.uniform(-.7, .7) if st else 0)
    return y[:sec(d)]


def stream(d, s=0, full=.5):
    """Tap into water: hiss, gurgle, and the note of the vessel."""
    x = shaped(min(d, 9.), -.5, s, True); k = int(np.ceil(sec(d) / len(x))); x = np.tile(x, (k, 1))[:sec(d)]; return bp(x, 900, 7500, 1) * .55 + bp(x, 260 + 260 * full, 700 + 500 * full, 1) * .5 + bubbles(d, 75, 380, 1900, s + 1) * .42


def boil(d, s=0): return bubbles(d, 120, 170, 820, s, True, .022) * .8 + lp(shaped(d, -1.2, s, True), 520) * .55


def tin(s=0, d=1.6, k=1.): return norm(modes(d, [q * k for q in (742, 1530, 2290, 3170, 4420, 5830, 7600)], (.9, .75, .62, .50, .34, .22, .14), (.5, 1., .8, .7, .5, .35, .2), s, .006) + burst(d, 1200, 12000, .010, s) * 1.4)


def ding(d=4.):
    t = tt(d); return fade(sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * 6.9 / q) for f, q, a in ((1318.5, 3.6, 1.), (1321.2, 3.4, .5), (2637, 1.9, .42), (3955, .9, .16), (659.3, 2.2, .25), (5920, .4, .10))) * (1 - np.exp(-t / .0012)) * .5, .0005, .2)


def neon(d=.5, s=0): t = tt(d); b = sg.square(2 * np.pi * 100 * t) * .5 + sg.sawtooth(2 * np.pi * 200 * t) * .3; g = (np.sin(2 * np.pi * 15 * t) > .2) * (t < .20) + (t >= .20) * .8; y = hp(lp(b, 5200), 300) * g * .5; k = click(s, 1700); y[:len(k)] += k; return fade(y, .001, .08)
def whistle(d=.62, s=0): t = tt(d); f = 2890 * (1 + .012 * np.sin(2 * np.pi * 31 * t)); return fade((np.sin(2 * np.pi * np.cumsum(f) / SR) + .25 * np.sin(4 * np.pi * np.cumsum(f) / SR) + .22 * bp(white(d, s), 2200, 4200)) * (.62 + .38 * np.sin(2 * np.pi * 31 * t)), .015, .05)


def bird(s=0):
    r = rng(s); y = []; f = r.uniform(2600, 4600)
    for _ in range(int(r.integers(2, 6))): d = r.uniform(.05, .14); t = tt(d); a, b = f * r.uniform(.85, 1.25), f * r.uniform(.85, 1.25); y += [np.sin(2 * np.pi * np.cumsum(a + (b - a) * t / d + f * .07 * np.sin(2 * np.pi * r.uniform(20, 45) * t)) / SR) * np.sin(np.pi * t / d) ** 1.3, np.zeros(sec(r.uniform(.03, .11)))]
    return np.concatenate(y) * .6


def squeak(d=.32, s=0, f=900.): t = tt(d); r = slow(d, 60, s, .9, 1.1); y = sg.sawtooth(2 * np.pi * np.cumsum(f * (1 + .35 * t / d) * r) / SR, .3); return fade(bp(y, f * .8, f * 3.4) * slow(d, 45, s + 1, .1, 1.), .01, .05)
def cloth(d=.5, s=0): u = tt(d) / d; return (lp(hp(white(d, s), 160), 2300) * np.sin(np.pi * u ** .5) ** 2 + drum(58, d, s, .05) * .8) * .7
def slap(s=0): return norm(burst(.4, 240, 2600, .05, s) * 1.3 + modes(.4, (131, 214, 340), (.16, .11, .07), (1., .7, .4), s, .04))


def freeze(x, d, s=0, win=4096):
    """Time stops: the last instant of the sound, held for d seconds."""
    x = x if x.ndim == 2 else np.stack([x, x], 1); w = np.hanning(win + 1)[:win]; M = []
    for c in range(2): f = [np.abs(np.fft.rfft(x[i:i + win, c] * w)) for i in range(0, max(1, len(x) - win), win // 4)] or [np.abs(np.fft.rfft(np.pad(x[:, c], (0, max(0, win - len(x))))[:win] * w))]; M.append(np.mean(f, 0))
    r = rng(s); H = win // 4; n = sec(d); y = np.zeros((n + win, 2)); f = np.fft.rfftfreq(win, 1 / SR); ph = r.uniform(0, 2 * np.pi, (2, len(f)))
    for i in range(0, n, H): ph += 2 * np.pi * f * H / SR + r.normal(0, .30, ph.shape); y[i:i + win] += np.stack([np.fft.irfft(M[c] * np.exp(1j * ph[c]), win) * w for c in range(2)], 1) * .667
    return y[:n]


def tape_stop(x, d):
    """The last d seconds of x, run down like a record player with its plug pulled."""
    n = sec(d); u = np.arange(n) / n; p = np.cumsum((1 - u) ** 1.1); p = p / SR; i = np.minimum(p * SR, len(x) - 1); return np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in range(2)], 1) * (1 - u)[:, None] ** .5
