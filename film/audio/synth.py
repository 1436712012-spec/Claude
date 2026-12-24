"""Instruments and effects for the score, written from scratch in NumPy. Everything returns float32 at 48 kHz."""
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
rng = np.random.default_rng(2024)
A4 = 440.0
NOTE = {n: i for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}

def hz(n):
    """'A4' -> 440."""
    return A4 * 2 ** ((NOTE[n[:-1]] - 9 + 12 * (int(n[-1]) - 4)) / 12)
def tt(d): return np.arange(int(d * SR), dtype=np.float64) / SR
def env(d, a, r, curve=1.0):
    """Attack/hold/release with cosine corners."""
    t = tt(d); e = np.clip(t / max(a, 1e-4), 0, 1) * np.clip((d - t) / max(r, 1e-4), 0, 1); return (np.sin(e * np.pi / 2) ** 2) ** curve
def flt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output="sos"), x, axis=-1)
def lp(x, f, o=2): return flt(x, "lowpass", f, o)
def hp(x, f, o=2): return flt(x, "highpass", f, o)
def bp(x, a, b, o=2): return flt(x, "bandpass", (a, b), o)
def noise(d, n=2): return rng.standard_normal((n, int(d * SR)))
def smooth_noise(d, rate, n=1):
    """Slow random curve in about [-1, 1]."""
    k = int(d * rate) + 4; p = rng.uniform(-1, 1, (n, k)); x = np.arange(int(d * SR)) / SR * rate; i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); return p[:, i] * (1 - f) + p[:, i + 1] * f
def pan(x, p):
    """Equal-power pan, p in [-1, 1]."""
    a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)])

def saw(f, n, phase):
    """Band-limited sawtooth (polyBLEP) for a frequency curve."""
    dt = np.broadcast_to(f, n) / SR; ph = (phase + np.cumsum(dt)) % 1; y = 2 * ph - 1; a = ph < dt; b = ph > 1 - dt; t = ph / dt; y = y - np.where(a, 2 * t - t * t - 1, 0); t = (ph - 1) / dt; return y - np.where(b, t * t + 2 * t + 1, 0)

def strings(f, d, bright=1800, voices=7, a=0.9, r=1.4, vib=0.0035):
    """Section of detuned players, each with its own vibrato and bow drift."""
    d += r; n = int(d * SR); out = np.zeros((2, n)); t = tt(d)
    for v in range(voices):
        cents = rng.normal(0, 6.0); rate = rng.uniform(4.6, 5.8); drift = smooth_noise(d, 1.5)[0] * .0011
        fc = f * 2 ** (cents / 1200) * (1 + vib * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6.28)) * np.clip(t / 1.2, 0, 1) + drift)
        out += pan(saw(fc, n, rng.random()) * (1 + .12 * smooth_noise(d, 6)[0]), rng.uniform(-.75, .75))
    out /= voices ** .5; e = env(d, a, r)
    soft, open_ = lp(out, min(bright * .45, 9000), 2), lp(out, min(bright * 1.7, 15000), 2); y = soft * (1 - .75 * e) + open_ * (.75 * e)
    y = y + .35 * bp(y, 260, 420) - .25 * bp(y, 900, 1500) + .20 * bp(y, 2300, 3200)          # the box of the instrument
    return (hp(y, max(35, f * .6)) * e * .22).astype(np.float32)

def choir(f, d, a=1.0, r=1.8, vowel="a", voices=8):
    F = {"a": ((730, 90, 1.0), (1180, 110, .55), (2700, 170, .22), (3500, 250, .12)), "u": ((330, 70, 1.0), (800, 90, .30), (2300, 160, .08), (3300, 250, .04))}[vowel]
    d += r; n = int(d * SR); t = tt(d); src = np.zeros((2, n))
    for v in range(voices):
        rate = rng.uniform(4.8, 6.0); fc = f * 2 ** (rng.normal(0, 7) / 1200) * (1 + .006 * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6.28)) * np.clip(t / .8, 0, 1) + .0018 * smooth_noise(d, 2)[0]); src += pan(saw(fc, n, rng.random()), rng.uniform(-.85, .85))
    src = src / voices ** .5 + .05 * noise(d); y = sum(g * bp(src, max(60, c - w), c + w, 1) for c, w, g in F) + .10 * lp(src, 500)
    return (y * env(d, a, r) * .42).astype(np.float32)

def piano(f, vel=0.6, d=6.0, p=0.0):
    """Felt piano: inharmonic partials, two-stage decay, three strings per note, a little hammer."""
    t = tt(d); y = np.zeros((2, len(t))); B = 7e-5 * (f / 220) ** 1.4; K = int(min(18, 11000 / f)); T1 = 5.2 * (220 / f) ** .55
    for k in range(1, K + 1):
        fk = k * f * np.sqrt(1 + B * k * k); amp = k ** -1.25 * np.exp(-((k - 1) / (3.2 + 7 * vel)) ** 1.2) * (1 + .25 * np.sin(k * 2.1)); T = T1 / (1 + .33 * (k - 1)); e = .68 * np.exp(-6.9 * t / (T * .42)) + .32 * np.exp(-6.9 * t / T)
        for s, dc in enumerate((-.55, 0, .62)): y += pan(np.sin(2 * np.pi * fk * 2 ** (dc / 1200) * t + rng.uniform(0, .6)) * e * amp / 3, np.clip(p + (s - 1) * .28, -1, 1))
    y *= 1 - np.exp(-t / .0035); h = bp(noise(.09), 180, 1400) * np.exp(-tt(.09) / .014) * .05 * vel; y[:, :h.shape[1]] += h
    y = lp(y, 1500 + 6500 * vel, 1); y *= np.clip((d - t) / .25, 0, 1); return (y * vel * .55).astype(np.float32)

def pluck(f, d=5.0, vel=.7, p=0.0, bend=0.0, bright=.55, damp=.9965):
    """Silk string (guqin / guzheng): Karplus-Strong with fractional tuning, a slide into pitch and a wooden body."""
    n = int(d * SR); L = SR / f; Li = int(L - .5); fr = L - .5 - Li; ex = rng.uniform(-1, 1, Li); ex = lfilter([1 - bright, bright], [1], ex); k = max(1, int(Li * .13)); ex = ex - np.roll(ex, k) * .85
    x = np.zeros(n); x[:Li] = ex; c = (1 - fr) / (1 + fr); g = damp ** (110 / f * 1.0) if f < 110 else damp
    # loop filter: g * (0.5 z^-Li + 0.5 z^-(Li+1)) through an allpass for the fractional part
    a = np.zeros(Li + 3); a[0] = 1; a[1] = c; a[Li] -= g * .5 * c; a[Li + 1] -= g * .5 * (1 + c); a[Li + 2] -= g * .5; y = lfilter([1, c], a, x)
    if bend: q = np.arange(n) + bend * SR / f * 3 * (np.exp(-tt(d) / .07) - 1); y = np.interp(np.clip(q, 0, n - 1), np.arange(n), y)
    y = y + .5 * bp(y, 180, 330) + .3 * bp(y, 480, 760); y /= np.abs(y).max() + 1e-9; y *= np.clip((d - tt(d)) / .3, 0, 1); return (pan(y, p) * vel * .5).astype(np.float32)

def bell(f, d=4.0, vel=.5, p=0.0):
    t = tt(d); y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dk) for r, a, dk in ((1, 1, 1.5), (2.0, .42, 2.3), (3.01, .24, 3.6), (4.17, .15, 5.5), (5.43, .09, 8), (6.8, .05, 12))); y *= 1 - np.exp(-t / .0012); return (pan(y * np.clip((d - t) / .2, 0, 1), p) * vel * .34).astype(np.float32)

def xiao(notes, vel=.5):
    """End-blown bamboo flute: one breath over a list of (start, hz, length); pitches slide into each other."""
    end = max(s + l for s, _, l in notes) + .8; n = int(end * SR); t = tt(end)[:n]; f = np.full(n, notes[0][1], np.float64); e = np.zeros(n)
    for s, h, l in notes: i = int(s * SR); f[i:] = h; e[i:i + int(l * SR)] = 1
    k = int(.055 * SR); w = np.hanning(k); w /= w.sum(); f = np.exp(fftconvolve(np.log(np.r_[np.full(k, f[0]), f, np.full(k, f[-1])]), w, "same"))[k:-k]
    k = int(.16 * SR); w = np.hanning(k); w /= w.sum(); e = np.clip(fftconvolve(e, w, "same"), 0, 1); e *= np.clip(t / .03, 0, 1) ** 2 * (3 - 2 * np.clip(t / .03, 0, 1)); vib = np.clip(e, 0, 1) * .0052 * np.sin(2 * np.pi * 5.1 * t) * np.clip(smooth_noise(end, .8)[0][:n] + .8, 0, 1); ph = 2 * np.pi * np.cumsum(f * (1 + vib)) / SR
    tone = np.sin(ph) + .30 * np.sin(2 * ph + .4) + .13 * np.sin(3 * ph + 1) + .04 * np.sin(4 * ph); br = bp(noise(end, 1)[0][:n], 500, 5200) * (.10 + .10 * np.abs(np.diff(e, prepend=e[0])) * SR / 12); y = (tone * (1 + .10 * np.sin(2 * np.pi * 5.1 * t + 1)) + br) * e
    return (pan(y, -.08) * vel * .30).astype(np.float32)

def taiko(vel=1.0, f=62, d=2.2):
    t = tt(d); ph = 2 * np.pi * np.cumsum(f * (1 + 1.1 * np.exp(-t / .028))) / SR; y = np.sin(ph) * np.exp(-t / .42) + .45 * np.sin(ph * 1.59) * np.exp(-t / .16); y = np.stack([y, y]) + lp(noise(d), 1700) * np.exp(-t / .020) * .55; return (np.tanh(y * 1.5) * vel * .62).astype(np.float32)

def boom(d=5.0, f0=120, f1=27.5, vel=1.0):
    """The moment gravity is switched on."""
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t / .33); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.5); y = np.tanh(y * 2.2) * .8; y = np.stack([y, y]) + lp(noise(d), 240, 2) * np.exp(-t / .55) * 1.3 + bp(noise(d), 300, 2600) * np.exp(-t / .07) * .28; return (y * vel * .62).astype(np.float32)

def swell(d, lo=300, hi=6000, vel=.5):
    """Noise that rises and is cut off, for the breath before a hit."""
    x = noise(d); t = tt(d) / d; a = bp(x, lo, lo * 3); b = bp(x, lo * 3, hi); return ((a * (1 - t) + b * t) * t ** 2.6 * np.clip((1 - t) * d / .012, 0, 1) * vel).astype(np.float32)

def whale(contour, d, vel=.6):
    """Humpback phrase from a pitch contour [(time, hz), ...]: a throaty source through two moving resonances."""
    t = tt(d); T, H = zip(*contour); f = np.exp(np.interp(t, T, np.log(H))); k = int(.08 * SR); w = np.hanning(k); w /= w.sum(); f = fftconvolve(np.pad(f, k, "edge"), w, "same")[k:-k]; f = f * (1 + .008 * np.sin(2 * np.pi * 6.3 * t) + .010 * smooth_noise(d, 9)[0]); ph = 2 * np.pi * np.cumsum(f) / SR
    y = sum(np.sin(k_ * ph + k_) * k_ ** -.9 for k_ in range(1, 11)); y = .6 * bp(y, 180, 520) + .8 * bp(y, 520, 1100) + .25 * bp(y, 1500, 2600) + .35 * np.sin(ph); return (pan(y * env(d, .22, .45), .12) * vel * .30).astype(np.float32)

def reverb_ir(T60=3.0, pre=.018, size=1.0, dark=1.0):
    """Stereo hall: sparse early reflections, then noise whose highs die first."""
    d = T60 * 1.25; n = int(d * SR); t = tt(d)[:n]; out = np.zeros((2, n)); x = noise(d)[:, :n]
    for a, b, k in ((30, 250, 1.10), (250, 1000, 1.0), (1000, 3500, .72 / dark), (3500, 9000, .42 / dark), (9000, 16000, .24 / dark)): out += bp(x, a, b, 2) * np.exp(-6.9 * t / (T60 * k)) * (1.0 if a < 3000 else .7)
    out *= 1 - np.exp(-t / (.012 * size))
    for _ in range(18): q = rng.uniform(.006, .085) * size; out[rng.integers(0, 2), int(q * SR)] += rng.choice([-1, 1]) * 14 * np.exp(-q * 18)
    out = np.pad(out, ((0, 0), (int(pre * SR), 0))); return (out / np.sqrt((out ** 2).sum(1, keepdims=True))).astype(np.float32)
