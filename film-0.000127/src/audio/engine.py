"""Small offline audio engine: SFZ sampler, spectral noise painter, additive/plucked synths, rooms, meters.
Everything is a pure function of its arguments and a seed, like the picture."""
import os, re, functools, numpy as np, soundfile as sf, soxr
from scipy import signal

SR = 48000
S = os.environ.get('FILM_SCRATCH', '/tmp/claude-0/s/515785261087/scratchpad')
SAMP = S + '/samples'
TAU = 2 * np.pi
f32 = np.float32
def db(x): return 10 ** (np.asarray(x) / 20.)
def hz(m): return 440. * 2 ** ((m - 69) / 12.)
def n_(t): return int(round(t * SR))
def tt(d): return np.arange(n_(d), dtype=np.float64) / SR
def rng(*k):
    h = 1469598103
    for c in repr(k): h = (h ^ ord(c)) * 16777619 & 0xffffffff
    return np.random.default_rng(h)
def st(x, pan=0., width=1.):
    """mono -> stereo with equal power pan (-1..1); stereo -> balance"""
    x = np.asarray(x, f32)
    a = (pan + 1) * np.pi / 4; l, r = np.cos(a) * 2 ** .5, np.sin(a) * 2 ** .5
    if x.ndim == 1: return np.stack([x * l, x * r], 1).astype(f32)
    if width != 1.:
        m = x.mean(1, keepdims=True); x = m + (x - m) * width
    return (x * np.array([min(l, 1.3), min(r, 1.3)], f32)).astype(f32)
def env(n, pts, curve='lin'):
    """breakpoints [(t, v), ...] -> envelope of n samples"""
    t = np.arange(n) / SR; p = np.array(pts, float)
    if curve == 'exp': return np.exp(np.interp(t, p[:, 0], np.log(np.maximum(p[:, 1], 1e-5)))).astype(f32)
    e = np.interp(t, p[:, 0], p[:, 1])
    return (e * e * (3 - 2 * e) if curve == 's' else e).astype(f32)
def fade(x, a=.005, b=.02):
    x = np.array(x, f32); n = len(x); i, o = min(n, n_(a)), min(n, n_(b)); w = np.ones(n, f32)
    if i: w[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2
    if o: w[n - o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return x * (w[:, None] if x.ndim == 2 else w)
# ------------------------------------------------------------------ filters
def sos(kind, fc, order=2, q=None):
    fc = np.clip(np.asarray(fc, float), 5, SR * .49)
    return signal.butter(order, fc, kind, fs=SR, output='sos')
def lp(x, fc, o=2): return signal.sosfilt(sos('low', fc, o), x, axis=0).astype(f32)
def hp(x, fc, o=2): return signal.sosfilt(sos('high', fc, o), x, axis=0).astype(f32)
def bp(x, a, b, o=2): return signal.sosfilt(sos('band', (a, b), o), x, axis=0).astype(f32)
def peak(x, fc, gain, q=1.):
    A = 10 ** (gain / 40); w = TAU * fc / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A])
    return signal.lfilter(b / a[0], a / a[0], x, axis=0).astype(f32)
def shelf(x, fc, gain, high=True):
    A = 10 ** (gain / 40); w = TAU * fc / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * 2 ** .5; r = 2 * A ** .5 * al; k = 1 if high else -1
    b = [A * ((A + 1) + k * (A - 1) * c + r), -2 * k * A * ((A - 1) + k * (A + 1) * c), A * ((A + 1) + k * (A - 1) * c - r)]
    a = [(A + 1) - k * (A - 1) * c + r, 2 * k * ((A - 1) - k * (A + 1) * c), (A + 1) - k * (A - 1) * c - r]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0).astype(f32)
# ------------------------------------------------------------------ meters
_K1 = (np.array([1.53512485958697, -2.69169618940638, 1.19839281085285]), np.array([1., -1.69065929318241, .73248077421585]))
_K2 = (np.array([1., -2., 1.]), np.array([1., -1.99004745483398, .99007225036621]))
def kweight(x): return signal.lfilter(*_K2, signal.lfilter(*_K1, x, axis=0), axis=0)
def lufs(x, gate=True):
    """integrated loudness (BS.1770) of a mono or stereo signal"""
    x = np.asarray(x, float); x = x[:, None] if x.ndim == 1 else x
    if len(x) < SR * .4: x = np.vstack([x, np.zeros((int(SR * .4) - len(x), x.shape[1]))])
    y = kweight(x) ** 2; c = np.vstack([np.zeros((1, y.shape[1])), np.cumsum(y, 0)]); w, h = int(.4 * SR), int(.1 * SR)
    i = np.arange(0, len(y) - w + 1, h); p = ((c[i + w] - c[i]) / w).sum(1) * (2 if x.shape[1] == 1 else 1); L = -.691 + 10 * np.log10(p + 1e-12)
    if not gate: return float(-.691 + 10 * np.log10(p.mean() + 1e-12))
    k = L > -70
    if not k.any(): return -99.
    g = -.691 + 10 * np.log10(p[k].mean()) - 10; k &= L > g
    return float(-.691 + 10 * np.log10(p[k].mean()))
def loud(x, target):
    """scale to a given integrated loudness"""
    return (np.asarray(x) * db(target - lufs(x))).astype(f32)
def pk(x, target):
    """scale to a given peak in dBFS"""
    return (np.asarray(x) * (db(target) / (np.abs(x).max() + 1e-9))).astype(f32)
# ------------------------------------------------------------------ bus
class Bus:
    def __init__(s, t0, t1): s.t0 = t0; s.x = np.zeros((n_(t1 - t0), 2), f32)
    def add(s, sig, t, gain=0., pan=0., width=1.):
        y = st(sig, pan, width) * f32(db(gain)); a = n_(t - s.t0); b = 0
        if a < 0: b = -a; a = 0
        m = min(len(y) - b, len(s.x) - a)
        if m > 0: s.x[a:a + m] += y[b:b + m]
        return s
# ------------------------------------------------------------------ sampler
@functools.lru_cache(maxsize=400)
def _load(fn):
    x, r = sf.read(fn, dtype='float32', always_2d=True); return (np.repeat(x, 2, 1) if x.shape[1] == 1 else x[:, :2]), r
class Sfz:
    """regions of an .sfz file: <control> <global> <group> <region> inheritance, key and velocity zones"""
    def __init__(s, path, onset=None):
        s.dir = os.path.dirname(path); s.R = []; s.onset = onset; g = {}; G = {}; cur = None; pre = ''
        txt = re.sub(r'//[^\n]*', '', open(path, errors='replace').read())
        for m in re.finditer(r'<(\w+)>|(\w+)=(.*?)(?=\s+\w+=|\s*<|\s*$|\s*\n)', txt):
            if m.group(1):
                k = m.group(1)
                if k == 'global': g = {}; G = {}; cur = g
                elif k == 'group': G = {}; cur = G
                elif k == 'region': cur = {}; s.R.append((dict(g), G, cur))
                else: cur = {}
            elif m.group(2) == 'default_path': pre = m.group(3).strip()
            elif cur is not None: cur[m.group(2)] = m.group(3).strip()
        L = []
        for a, b, c in s.R:
            r = {**a, **b, **c}
            if 'sample' not in r: continue
            fn = os.path.join(s.dir, (pre + r['sample']).replace('\\', '/'))
            key = r.get('key'); num = lambda k, d: s.key(r.get(k, d))
            L.append(dict(fn=fn, lo=num('lokey', key or 0), hi=num('hikey', key or 127), c=num('pitch_keycenter', key or 60), vl=int(r.get('lovel', 0)), vh=int(r.get('hivel', 127)), vol=float(r.get('volume', 0)), tune=float(r.get('tune', 0)), seq=int(r.get('seq_position', 1)), rel=float(r.get('ampeg_release', .3)), fc=float(r.get('cutoff', 0) or 0)))
        s.R = [r for r in L if os.path.exists(r['fn'])]
    @staticmethod
    def key(v):
        if isinstance(v, int): return v
        try: return int(v)
        except ValueError:
            m = re.match(r'([a-gA-G])([#b]?)(-?\d+)', v); return {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}[m.group(1).lower()] + {'#': 1, 'b': -1, '': 0}[m.group(2)] + 12 * (int(m.group(3)) + 1)
    def region(s, key, vel, rr=0):
        c = [r for r in s.R if r['lo'] <= round(key) <= r['hi'] and r['vl'] <= vel <= r['vh']]
        if not c:
            z = [r for r in s.R if r['vl'] <= vel <= r['vh']] or s.R; d = min(abs(r['c'] - key) for r in z); c = [r for r in z if abs(r['c'] - key) == d]
        return c[rr % len(c)]
    @functools.lru_cache(maxsize=600)
    def _pitched(s, fn, center, tune, key, vol):
        x, r = _load(fn); ratio = 2 ** ((key - center) / 12 + tune / 1200)
        y = soxr.resample(x, r * ratio, SR, quality='HQ') * f32(db(vol)); a = np.abs(y).max(1); p = a.max(); on = int(np.argmax(a > p * (s.onset or .05)))
        return y[max(0, on - n_(.004)):]
    def note(s, key, vel=80, dur=1., rel=None, att=.0, rr=0, tune=0., loop=True):
        """one note of `dur` seconds plus its release; long notes cross-fade a loop in the steady part of the sample"""
        r = s.region(key, vel, rr); y = s._pitched(r['fn'], r['c'], r['tune'] + tune, key, r['vol']); rel = r['rel'] if rel is None else rel; n = n_(dur); m = n + n_(rel)
        if loop and len(y) < m + n_(.3) and len(y) > n_(3.):
            a, b = int(len(y) * .30), int(len(y) * .72); f = n_(.45); w = np.linspace(0, np.pi / 2, f)[:, None]; seg = y[a:b]; out = [y[:b]]; L = b
            while L < m + f:
                p = out[-1]; tail = p[-f:] * np.cos(w) + y[a - f:a] * np.sin(w) if a >= f else p[-f:]; out[-1] = np.concatenate([p[:-f], tail]); out.append(seg); L += len(seg)
            y = np.concatenate(out)
        y = np.array(y[:m], f32); k = len(y); e = np.ones(k, f32)
        if att > 0: a = min(k, n_(att)); e[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
        if k > n: e[n:] *= np.exp(-np.arange(k - n) / SR * (5. / max(rel, .02))).astype(f32)
        q = min(k, 256); e[k - q:] *= np.linspace(1, 0, q)
        return y * e[:, None]
_inst = {}
def inst(name):
    if name not in _inst:
        p = {'upright': SAMP + '/kw/UprightPianoKW-20220221.sfz'}.get(name, f'{SAMP}/vsco2/{name}.sfz'); _inst[name] = Sfz(p, .02 if name == 'upright' else None)
    return _inst[name]
@functools.lru_cache(maxsize=64)
def shot(rel):
    """a one-shot percussion sample, trimmed to its onset, at 48 kHz"""
    x, r = _load(f'{SAMP}/vsco2/{rel}'); y = soxr.resample(x, r, SR); a = np.abs(y).max(1); on = int(np.argmax(a > a.max() * .04)); return y[max(0, on - 96):]
# ------------------------------------------------------------------ piano: felt upright; and the hammer that meets no string
def piano(key, vel=62, dur=2., soft=1., rel=.35):
    """soft 1 = a strip of felt between hammer and string"""
    y = inst('upright').note(key, vel, dur, rel=rel); f0 = hz(key); fc = max(f0 * 3.2, 900 + (1 - soft) * 6000 + vel * 14)
    if soft > 0: y = lp(y, min(fc, 16000), 1) * f32(soft) + y * f32(1 - soft) * .8; y = lp(y, min(fc * 2.6, 18000), 2)
    n = min(len(y), n_(.09)); r = rng('mech', key, vel); k = lp(hp(r.standard_normal(n).astype(f32), 180), 1500) * np.exp(-np.arange(n) / SR / .011).astype(f32)
    y[:n] += st(k * np.abs(y[:n_(.3)]).max() * .10); return st(y, (key - 60) / 90., .75)
def thump(seed=0, ring=None, amount=.0):
    """a piano key whose hammer hits nothing: the digits that were thrown away. `ring` lets a little of the string through."""
    n = n_(.55); t = np.arange(n) / SR; r = rng('thump', seed); f = 78 + 14 * r.random()
    y = np.sin(TAU * f * t * (1 + .10 * np.exp(-t / .02))) * np.exp(-t / .055) + .45 * np.sin(TAU * 191 * t + 1) * np.exp(-t / .030) + .22 * np.sin(TAU * 333 * t) * np.exp(-t / .018)
    y += lp(r.standard_normal(n), 900) * np.exp(-t / .012) * 1.6 + lp(np.roll(r.standard_normal(n), 0), 2600) * np.exp(-np.abs(t - .21) / .006) * .10
    y += bp(r.standard_normal(n), 420, 1500) * np.exp(-t / .009) * .9; y = fade(y / np.abs(y).max(), .001, .05); z = st(y, .04)
    if ring is not None and amount > 0: p = piano(ring, 34, 1.6, 1.); m = max(len(z), len(p)); o = np.zeros((m, 2), f32); o[:len(z)] += z; o[:len(p)] += p / (np.abs(p).max() + 1e-6) * f32(amount); z = o
    return z
# ------------------------------------------------------------------ synths
def painted(dur, shape, seed=0, nfft=2048, stereo=True, corr=.35):
    """noise painted in the time-frequency plane. shape(f[Hz][:,None], t[s][None,:]) -> magnitude"""
    hop = nfft // 4; m = n_(dur) // hop + 5; f = np.fft.rfftfreq(nfft, 1 / SR)[:, None]; t = (np.arange(m)[None, :] - 2) * hop / SR; M = np.broadcast_to(np.asarray(shape(np.maximum(f, 10.), t), f32), (len(f), m)); r = rng('paint', seed); out = []; w = np.hanning(nfft + 1)[:-1].astype(f32)
    def one(): return (r.standard_normal((len(f), m), f32) + 1j * r.standard_normal((len(f), m), f32))
    base = one()
    for c in range(2 if stereo else 1):
        X = (base * corr ** .5 + one() * (1 - corr) ** .5 if stereo else base) * M; x = np.fft.irfft(X, axis=0).astype(f32) * w[:, None]; y = np.zeros(m * hop + nfft, f32)
        for k in range(4): z = x[:, k::4]; q = z.T.reshape(-1); y[k * hop:k * hop + len(q)] += q
        out.append(y[2 * hop + nfft // 2 - hop * 2:][:n_(dur)])
    y = np.stack(out, 1) if stereo else out[0]; return (y * f32(nfft ** .5 / 2.45)).astype(f32)
def band(f, fc, oct_=.5): return np.exp(-(np.log2(f / fc) / oct_) ** 2)
def pink(f): return (1000. / f) ** .5
def partials(dur, fs, amps, seed=0, lfo=(.05, .25), depth=.6, spread=.8, att=None):
    """a chord of sines, each breathing at its own pace, spread over the stereo field"""
    n = n_(dur); t = np.arange(n) / SR; r = rng('part', seed); y = np.zeros((n, 2), f32); q = np.arange(0, n + 480, 480); tq = q / SR
    for i, (f, a) in enumerate(zip(fs, amps)):
        if f > 18000: continue
        w = TAU * r.uniform(*lfo); e = 1 - depth * (.5 + .5 * np.sin(w * tq + r.random() * TAU)); e = np.interp(np.arange(n), q, e if att is None else e * att(i, tq)); s = np.sin(TAU * f * t + r.random() * TAU + .12 * np.sin(TAU * r.uniform(.08, .3) * t)) * e * a; p = r.uniform(-spread, spread); y += st(s, p)
    return y
def pluck(freq, dur=3., bright=.5, decay=.996, seed=0, body=((110, 3), (240, 3), (420, 2)), pos=.18, bend=None):
    """Karplus-Strong string. bend(t) in semitones allows slides and vibrato (guqin, guitar)"""
    N = SR / freq; r = rng('ks', seed, round(freq, 2)); D = N - .5; k = int(D); a = D - k; m = int(N) + 2
    e = r.uniform(-1, 1, m); e = lp(e, 800 + bright * 9000, 1); e = e - np.roll(e, int(m * pos)) * .8; n = n_(dur); x = np.zeros(n, float); x[:m] = e
    g = decay ** (N / 100.); den = np.zeros(k + 3); den[0] = 1; b = .5; den[k] -= g * (1 - a) * b; den[k + 1] -= g * ((1 - a) * b + a * b); den[k + 2] -= g * a * b
    y = signal.lfilter([1.], den, x)
    for f, q in body: y = peak(y, f, q, 1.6)
    if bend is not None: t = np.arange(n) / SR; ph = np.cumsum(2 ** (np.asarray(bend(t)) / 12.)); y = np.interp(ph, np.arange(n), y, right=0)
    y = y / (np.abs(y).max() + 1e-9); return fade(y, .0005, .2)
def modes(dur, fs, taus, amps, seed=0, detune=0.):
    """struck object: a bank of decaying resonances"""
    t = tt(dur); r = rng('modes', seed); y = np.zeros(len(t))
    for f, q, a in zip(fs, taus, amps):
        if f < SR * .45: y += a * np.sin(TAU * f * (1 + detune * r.uniform(-1, 1)) * t + r.random() * 6) * np.exp(-t / q)
    return fade(y / (np.abs(y).max() + 1e-9), .0004, .02)
def grains(dur, times, make, seed=0):
    """scatter short sounds; make(i, rng) -> (mono, gain, pan)"""
    B = Bus(0, dur); r = rng('grain', seed)
    for i, t in enumerate(times):
        y, g, p = make(i, r); a = n_(t); m = min(len(y), len(B.x) - a)
        if m > 0: l, q = np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4); B.x[a:a + m, 0] += y[:m] * f32(g * l * 1.414); B.x[a:a + m, 1] += y[:m] * f32(g * q * 1.414)
    return B.x
def poisson(rate, dur, seed=0):
    """event times of a Poisson process whose rate(t) may vary"""
    r = rng('poi', seed); t = np.linspace(0, dur, 2000); L = np.concatenate([[0], np.cumsum(np.maximum(0, (np.vectorize(rate)(t) if callable(rate) else np.full(2000, rate)))[:-1] * np.diff(t))]); k = r.poisson(L[-1]); return np.sort(np.interp(r.random(k) * L[-1], L, t))
def glide(f, t=None, amp=None, phase=0.):
    """sine with an arbitrary frequency curve f (array in Hz)"""
    y = np.sin(TAU * np.cumsum(f) / SR + phase); return (y * amp if amp is not None else y).astype(f32)
# ------------------------------------------------------------------ rooms
@functools.lru_cache(maxsize=16)
def ir(rt=2.4, pre=.02, bright=.5, early=.5, seed=1, size=1.):
    n = n_(rt * 1.25 + pre); t = np.arange(n) / SR; r = rng('ir', seed); y = np.zeros((n, 2)); B = [(20, 200, 1.12), (200, 700, 1.05), (700, 2200, .92), (2200, 6000, .62 + .25 * bright), (6000, 15000, .34 + .30 * bright)]
    for a, b, k in B: y += signal.sosfilt(sos('band', (a, b), 2), r.standard_normal((n, 2)), axis=0) * np.exp(-6.9 * t / (rt * k))[:, None] * {20: .75, 200: 1., 700: 1., 2200: .8, 6000: .45 + .35 * bright}[a]
    y *= np.minimum(1, t / (.012 * size + .001))[:, None] ** .5; y /= np.sqrt((y ** 2).sum(0)).mean()
    for i in range(14): d = n_(size * (.006 + .055 * r.random() ** 1.3)); g = early * .22 * (1 - i / 18) * r.choice([-1, 1]); y[d, int(r.integers(2))] += g
    p = n_(pre); o = np.zeros((n + p, 2)); o[p:] = y; return o.astype(f32)
def verb(x, **k):
    x = st(x) if np.ndim(x) == 1 else x; h = ir(**k); return np.stack([signal.oaconvolve(x[:, c], h[:, c]) for c in range(2)], 1).astype(f32)
def wet(x, mix, **k):
    x = st(x) if np.ndim(x) == 1 else x; y = verb(x, **k) * f32(mix); y[:len(x)] += x; return y
# ------------------------------------------------------------------ dynamics
def follow(x, att=.01, rel=.25):
    """envelope follower in blocks of 1 ms, returned at audio rate"""
    b = 48; a = np.abs(x if x.ndim == 1 else x.max(1)); m = len(a) // b; v = a[:m * b].reshape(m, b).max(1); ka, kr = np.exp(-1 / (att * 1000)), np.exp(-1 / (rel * 1000)); e = 0.; o = np.empty(m)
    for i, q in enumerate(v): k = ka if q > e else kr; e = q + (e - q) * k; o[i] = e
    return np.interp(np.arange(len(a)), np.arange(m) * b + b / 2, o).astype(f32)
def compress(x, thr=-20., ratio=2.5, att=.008, rel=.12, make=0.):
    e = 20 * np.log10(follow(x, att, rel) + 1e-6); g = -np.maximum(0, e - thr) * (1 - 1 / ratio); g = db(g + make).astype(f32); return x * (g[:, None] if x.ndim == 2 else g)
def limit(x, ceil=-1.):
    """look-ahead peak limiter on 4x oversampled peaks"""
    c = db(ceil); p = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1); p = p[:len(x) * 4].reshape(-1, 4).max(1); g = np.minimum(1, c / np.maximum(p, 1e-9)); w = n_(.004); from_ = signal.windows.hann(2 * w + 1); from_ /= from_.sum()
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(g, 2 * w + 1); g = minimum_filter1d(g, n_(.03)) * .5 + g * .5; g = np.minimum(g, 1); g = signal.fftconvolve(np.pad(g, w, 'edge'), from_, 'valid'); return (x * g[:, None]).astype(f32)
