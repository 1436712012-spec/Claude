"""Instruments, rooms and noises. Everything pitched goes through a SoundFont; everything else is made of arithmetic."""
import os, struct, subprocess, warnings, zlib
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
from scipy.io import wavfile
warnings.filterwarnings('ignore', category=wavfile.WavFileWarning)

SR, HERE = 48000, os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, 'build'); os.makedirs(BUILD, exist_ok=True)
SF = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
rng = lambda *k: np.random.default_rng(zlib.crc32(repr(k).encode()))
n_ = lambda s: int(round(s * SR))
tt = lambda s: np.arange(n_(s)) / SR
db = lambda x: 10 ** (x / 20)

# ---------- score ----------
class Part:
    """One bus of instruments: notes in beats (120 bpm, so one beat is one step), rendered dry through FluidSynth."""
    def __init__(self, name): self.name, self.ev, self.ch, self.seed = name, [], {}, rng(name)
    def inst(self, key, prog, vol=100, pan=64, bank=0, expr=127, drum=False):
        used = {c for c, _ in self.ch.values()}; c = 9 if drum else next(i for i in range(16) if i != 9 and i not in used)
        self.ch[key] = (c, dict(prog=prog, vol=vol, pan=pan, bank=bank, expr=expr)); return self
    def note(self, key, beat, dur, pitch, vel=84, hum=.012, late=0.):
        c = self.ch[key][0]; ps = pitch if isinstance(pitch, (list, tuple)) else [pitch]
        for i, p in enumerate(ps):
            b = max(0, beat + late + self.seed.normal(0, hum)); v = int(np.clip(vel + self.seed.normal(0, 5), 8, 127)); self.ev += [(b, 1, bytes([0x90 | c, int(p), v])), (max(b + .05, b + dur * .96), 0, bytes([0x80 | c, int(p), 0]))]
        return self
    def cc(self, key, beat, num, val): self.ev.append((beat, .5, bytes([0xB0 | self.ch[key][0], num, int(np.clip(val, 0, 127))]))); return self
    def ramp(self, key, b0, b1, num, v0, v1, n=24): [self.cc(key, b0 + (b1 - b0) * i / n, num, v0 + (v1 - v0) * i / n) for i in range(n + 1)]; return self
    def bend(self, key, beat, semis): v = int(np.clip(8192 + semis / 2 * 8191, 0, 16383)); self.ev.append((beat, .4, bytes([0xE0 | self.ch[key][0], v & 127, v >> 7]))); return self
    def glide(self, key, b0, b1, s0, s1, n=16): [self.bend(key, b0 + (b1 - b0) * i / n, s0 + (s1 - s0) * i / n) for i in range(n + 1)]; return self
    def tune(self, key, seq, at=0, root=62, vel=84, oct=0, st=1., gate=1., late=0.):
        for b, d, s, *v in seq: self.note(key, at + b * st, d * st * gate, ([root + 12 * oct + q for q in s] if isinstance(s, (list, tuple)) else root + 12 * oct + s), vel + (v[0] if v else 0), late=late)
        return self
    def render(self, tail=3.):
        PPQ = 480; ev = []
        for k, (c, o) in self.ch.items(): ev += [(0, -2, bytes([0xB0 | c, 0, o['bank']])), (0, -1, bytes([0xC0 | c, o['prog']])), (0, -1, bytes([0xB0 | c, 7, o['vol']])), (0, -1, bytes([0xB0 | c, 10, o['pan']])), (0, -1, bytes([0xB0 | c, 11, o['expr']]))]
        ev += self.ev; ev.sort(key=lambda e: (round(e[0] * PPQ), e[1])); end = max([e[0] for e in ev] + [0]) + tail * 2; out, last = b'\x00\xff\x51\x03' + (500000).to_bytes(3, 'big'), 0
        def vl(n):
            b = [n & 127]; n >>= 7
            while n: b.insert(0, n & 127 | 128); n >>= 7
            return bytes(b)
        for b, _, m in ev: t = round(b * PPQ); out += vl(t - last) + m; last = t
        out += vl(max(0, round(end * PPQ) - last)) + b'\xff\x2f\x00'; mid = b'MThd' + struct.pack('>IHHH', 6, 0, 1, PPQ) + b'MTrk' + struct.pack('>I', len(out)) + out
        h = '%08x' % zlib.crc32(mid); f = os.path.join(BUILD, f'{self.name}-{h}.wav')
        if not os.path.exists(f):
            m = f[:-3] + 'mid'; open(m, 'wb').write(mid); subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.55', '-r', str(SR), '-O', 'float', '-T', 'wav', '-o', 'synth.dynamic-sample-loading=1', '-F', f, SF, m], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        sr, x = wavfile.read(f); return np.asarray(x, np.float64).reshape(-1, 2) if x.dtype.kind == 'f' else x.reshape(-1, 2) / 32768.

# the walking theme, in semitones above the tonic: the first four notes stand up
A1 = [(0, 1, -5), (1, 1, 0), (2, 1, 2), (3, 1, 4), (4, 2, 7), (6, 2, 4), (8, 1, 9), (9, 1, 7), (10, 1, 4), (11, 1, 2), (12, 4, 4)]
A2 = [(0, 1, -5), (1, 1, 0), (2, 1, 2), (3, 1, 4), (4, 2, 7), (6, 2, 9), (8, 1, 7), (9, 1, 4), (10, 1, 2), (11, 1, 4), (12, 4, 0)]
B1 = [(0, 2, 9), (2, 1, 9), (3, 1, 7), (4, 1, 9), (5, 1, 12), (6, 2, 7), (8, 2, 4), (10, 1, 7), (11, 1, 4), (12, 4, 2)]
B2 = [(0, 1, -5), (1, 1, 0), (2, 1, 2), (3, 1, 4), (4, 2, 7), (6, 2, 12), (8, 1, 9), (9, 1, 7), (10, 1, 2), (11, 1, 4), (12, 4, 0)]
I, V, IV, vi, ii, iii = [0, 4, 7], [7, 11, 14], [5, 9, 12], [9, 12, 16], [2, 5, 9], [4, 7, 11]
CH = {'A1': [I, vi, IV, V], 'A2': [I, vi, ii, I], 'B1': [IV, I, vi, V], 'B2': [I, vi, ii, I]}
BASS = {0: 0, 5: 5, 7: 7, 9: 9, 2: 2, 4: 4}

# ---------- filters, rooms ----------
def filt(x, kind, f, order=2): return sosfilt(butter(order, np.asarray(f) / (SR / 2), kind, output='sos'), x, axis=0)
lp = lambda x, f, o=2: filt(x, 'low', f, o)
hp = lambda x, f, o=2: filt(x, 'high', f, o)
bp = lambda x, a, b, o=2: filt(x, 'band', [a, b], o)
def noise(s, *k): return rng(*k).standard_normal(n_(s))
def env(s, a, d, p=1.): t = tt(s); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d) ** p
def st(x, pan=0.): p = (pan + 1) * np.pi / 4; return np.stack([x * np.cos(p), x * np.sin(p)], 1) * 1.2
_IR = {}
def room(x, rt=1.2, wet=.25, pre=.012, bright=6000, size=1.):
    k = (rt, pre, bright, size)
    if k not in _IR:
        r = rng('ir', *k); n = n_(rt * 1.3); t = np.arange(n) / SR; ir = np.zeros((n + n_(pre), 2))
        for c in range(2):
            v = r.standard_normal(n); lo, hi = lp(v, 900) * 1.4, hp(v, 900); w = lo * 10 ** (-3 * t / rt) + lp(hi, bright) * 10 ** (-3 * t / (rt * .62)); w *= np.minimum(1, t / .018) ; ir[n_(pre):, c] = w / np.sqrt((w ** 2).sum())
            for i in range(7): j = n_(pre * .5 + size * (.006 + .034 * r.random())); ir[min(j, len(ir) - 1), c] += .16 * (1 - i / 8) * (1 if r.random() < .5 else -1)
        _IR[k] = ir
    ir = _IR[k]; y = np.stack([fftconvolve(x[:, c], ir[:, c]) for c in range(2)], 1); y *= wet; y[:len(x)] += x * (1 - wet * .4); return y

class Bus:
    def __init__(self, total): self.x = np.zeros((n_(total + 6), 2))
    def add(self, y, t, g=1., pan=0.):
        if y.ndim == 1: y = st(y, pan)
        i = n_(t); j = 0
        if i < 0: j, i = -i, 0
        m = min(len(self.x) - i, len(y) - j)
        if m > 0: self.x[i:i + m] += y[j:j + m] * g
        return self

# ---------- noises ----------
def bell(f, s=1.2, parts=((1, 1, 1), (2.76, .5, .6), (5.4, .25, .4), (8.9, .12, .25)), d=.5): t = tt(s); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d * q)) for r, a, q in parts if f * r < SR * .45) * np.minimum(1, t / .002)
def step(ground, i, soft=1.):
    r = rng('step', ground, i); v = .85 + .3 * r.random(); f = 88 * (.92 + .16 * r.random()); s = .32; t = tt(s); th = np.sin(2 * np.pi * (f * t + 26 * (1 - np.exp(-t * 60)) / 60)) * np.exp(-t * 34); q = noise(s, 'st', ground, i)
    if ground in ('dirt', 'grass'): y = .55 * th + .5 * bp(q, 260, 2300) * env(s, .006, .045) + .32 * bp(q, 2500, 7500) * env(s, .02, .05) * (r.random(len(t)) > .55) * (1.5 if ground == 'grass' else .8)
    elif ground == 'sand': y = .3 * th + .7 * bp(q, 900, 5200) * env(s, .03, .06)
    elif ground == 'wet': y = .34 * th + .3 * bp(q, 1300, 4200) * env(s, .001, .016) + .5 * bp(q, 1500, 8500) * env(s, .012, .07) + sum(.05 * np.sin(2 * np.pi * (700 + 900 * r.random()) * (1 + 5 * tt(s)) * tt(s)) * np.roll(env(s, .002, .018), n_(.03 + .13 * r.random())) for _ in range(4))
    elif ground == 'wood': y = .9 * np.sin(2 * np.pi * 172 * v * t) * np.exp(-t * 42) + .4 * np.sin(2 * np.pi * 410 * v * t) * np.exp(-t * 70) + .22 * bp(q, 900, 3600) * env(s, .001, .012)
    elif ground == 'metal': y = .4 * th + .16 * bell(620 * v, s, d=.11) + .3 * bp(q, 1500, 6000) * env(s, .001, .014)
    elif ground == 'paper': y = .2 * th + .5 * bp(q, 1800, 9000) * env(s, .008, .03)
    elif ground == 'moon': y = .9 * lp(th, 180) + .1 * lp(q, 300) * env(s, .01, .08)
    elif ground == 'pixel': y = .28 * np.sign(np.sin(2 * np.pi * (180 if i % 2 else 240) * t)) * (t < .035)
    elif ground == 'soft': y = .5 * lp(th, 300) + .2 * bp(q, 200, 1200) * env(s, .012, .05)
    else: y = .42 * th + .5 * bp(q, 1500, 4800) * env(s, .001, .011) + .2 * bp(q, 500, 1800) * env(s, .003, .03) + .14 * np.roll(bp(q, 1800, 5200) * env(s, .001, .009), n_(.055 + .02 * r.random()))
    return y * v * soft
def paw(i): s = .09; return .25 * bp(noise(s, 'paw', i), 1800, 6000) * env(s, .001, .008) * (.6 + .6 * rng('p', i).random())
def slide(f0, f1, s, vib=5.5, vd=.012, breath=.05): t = tt(s); u = t / s; f = f0 * (f1 / f0) ** u * (1 + vd * np.sin(2 * np.pi * vib * t)); p = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(p) + .16 * np.sin(2 * p) + .06 * np.sin(3 * p) + breath * bp(noise(s, 'sl', f0), 1500, 6000)) * np.minimum(1, t / .02) * np.minimum(1, (s - t) / .05)
def plop(f=420, s=.22): t = tt(s); return np.sin(2 * np.pi * np.cumsum(f * (.42 + .58 * np.exp(-t * 26))) / SR) * np.exp(-t * 20)
def boing(f=150, s=.7): t = tt(s); m = f * (1 + .55 * np.exp(-t * 5) * np.sin(2 * np.pi * 13 * t)); return np.sign(np.sin(2 * np.pi * np.cumsum(m) / SR)) * .3 * np.exp(-t * 5) + np.sin(2 * np.pi * np.cumsum(m) / SR) * np.exp(-t * 5)
def twinkle(s=1.1, n=16, k=0, lo=1800): r = rng('tw', k); y = np.zeros(n_(s + 1.2)); [y.__setitem__(slice(n_(a), n_(a) + n_(.9)), y[n_(a):n_(a) + n_(.9)] + .22 * bell(lo * 2 ** (int(r.choice([0, 2, 4, 7, 9, 12, 14, 16, 19])) / 12), .9, d=.22)) for a in np.sort(r.random(n)) * s]; return y
def whoosh(s=.6, f0=300, f1=3800, k=0, peak=.55): t = tt(s); u = t / s; q = noise(s, 'wh', k); lo = lp(q, 900); mid = bp(q, 700, 2600); hi = hp(q, 2400); w = np.clip(np.interp(u, [0, peak, 1], [0, 1, 0]), 0, 1) ** 1.7; a = np.interp(u, [0, peak, 1], [0, 1, .3]); return (lo * (1 - a) + mid * .9 + hi * a * .5) * w
def thunder(s=3.2, k=0): t = tt(s); q = noise(s, 'th', k); b = lfilter([1], [1, -.995], q); b /= np.abs(b).max(); cr = hp(q, 1200) * np.exp(-t * 14) * (1 + np.sign(np.sin(2 * np.pi * 37 * t)) * .4); m = .55 + .45 * lp(rng('thm', k).standard_normal(len(t)), 5) * 60; return (1.5 * lp(b, 180) * np.exp(-t * 1.1) * np.clip(m, .1, 1.6) + .5 * cr) * np.minimum(1, t / .003)
def fire(s, k=0): q = noise(s, 'fi', k); r = rng('fc', k); y = .22 * lp(q, 420) * (1 + .4 * np.sin(2 * np.pi * 3.1 * tt(s))); c = (r.random(len(q)) > 1 - 26 / SR) * r.random(len(q)); return y + 2.6 * bp(np.convolve(c, np.exp(-np.arange(500) / 60.))[:len(q)] * noise(s, 'fk', k), 900, 7000)
def clack(k=0): s = .16; t = tt(s); v = 1 + .06 * rng('ck', k).standard_normal(); return (np.sin(2 * np.pi * 1830 * v * t) * np.exp(-t * 90) + .7 * np.sin(2 * np.pi * 2710 * v * t) * np.exp(-t * 120) + .6 * bp(noise(s, 'ck', k), 2000, 8000) * np.exp(-t * 160))
def voice(f, s, form=((700, 90, 1), (1200, 120, .6), (2600, 200, .25)), k=0):
    """a cartoon throat: buzz through moving formants. f is a list of (time, hz)"""
    t = tt(s); fr = np.interp(t, [a for a, _ in f], [b for _, b in f]); fr = fr * (1 + .012 * np.sin(2 * np.pi * 6 * t)); p = np.cumsum(fr) / SR; q = 2 * (p % 1) - 1 + .05 * noise(s, 'vo', k); return sum(g * bp(q, max(60, c - w), c + w) for c, w, g in form) * np.minimum(1, t / .015) * np.minimum(1, (s - t) / .05) * 2.2
def bikebell(k=0): s = .9; o = np.zeros(n_(s + .3)); r = rng('bb', k); f = 2050 * (.94 + .12 * r.random()); [o.__setitem__(slice(n_(a), n_(a) + n_(.5)), o[n_(a):n_(a) + n_(.5)] + g * bell(f * v, .5, ((1, 1, 1), (1.51, .7, .8), (2.62, .4, .5)), .16)) for a, g, v in [(0, 1, 1), (.055, .7, 1.01), (.11, .8, 1), (.3, .9, 1), (.355, .7, 1.01), (.41, .6, 1)]]; return o * .4
def rain(s, k=0): q = np.stack([noise(s, 'ra', k, c) for c in (0, 1)], 1); r = rng('rd', k); bed = .5 * bp(q, 700, 9000, 1) + .35 * lp(q, 500); y = bed; d = np.zeros((n_(s), 2)); [d.__setitem__((slice(i, i + 900), c), d[i:i + 900, c] + a * np.sin(2 * np.pi * f * np.arange(900) / SR * (1 + np.arange(900) / 2500)) * np.exp(-np.arange(900) / 150)) for i, c, a, f in zip(r.integers(0, n_(s) - 1000, int(s * 34)), r.integers(0, 2, int(s * 34)), r.random(int(s * 34)) ** 3, 900 + 2600 * r.random(int(s * 34)))]; return y * .5 + d * .55
def birds(s, k=0):
    r = rng('bi', k); y = np.zeros((n_(s), 2))
    for _ in range(int(s * 1.6)):
        a, f, n, p = r.random() * max(.1, s - .6), 2600 + 2400 * r.random(), r.integers(2, 6), r.uniform(-.9, .9)
        for j in range(n): d = .045 + .05 * r.random(); t = tt(d); c = np.sin(2 * np.pi * np.cumsum(f * (1 + .22 * np.sin(np.pi * t / d) * r.choice([-1, 1]))) / SR) * np.sin(np.pi * t / d) ** 2; i = n_(a + j * .11); m = min(len(c), len(y) - i); y[i:i + m] += st(c[:m], p) * .12 * (.4 + r.random())
    return y
def crickets(s, f=4300, k=0): t = tt(s); return np.stack([np.sin(2 * np.pi * (f + 90 * c) * t) * np.clip(np.sin(2 * np.pi * (17 + c) * t), 0, 1) * np.clip(np.sin(2 * np.pi * (.8 + .17 * c) * t + c + k), 0, 1) for c in (0, 1)], 1) * .16
def ding(f=1318.5, s=1.1): return bell(f, s, ((1, 1, 1), (2, .35, .7), (3.01, .2, .5)), .35) + np.roll(bell(f * 1.335, s, ((1, 1, 1), (2, .3, .6)), .35), n_(.09)) * .8

def master(x, peak=-1.2, drive=1.0):
    """glue compression, soft knee, look-ahead limiter"""
    x = hp(x, 28); m = np.abs(x).max(1); w = n_(.012); e = np.sqrt(np.maximum(1e-9, fftconvolve(m ** 2, np.hanning(n_(.18)) / np.hanning(n_(.18)).sum(), 'same'))); g = np.minimum(1, (db(-17) / np.maximum(e, 1e-6)) ** .42); g = np.minimum(g, 1); x = x * g[:, None] * drive
    c = db(peak); m = np.abs(x).max(1); from scipy.ndimage import maximum_filter1d, uniform_filter1d; r = np.minimum(1, c / np.maximum(maximum_filter1d(m, 2 * w + 1), 1e-9)); r = uniform_filter1d(r, w); return np.clip(x * r[:, None], -c, c)
def save(f, x): wavfile.write(f, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
