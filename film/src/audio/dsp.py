"""声音工具箱：滤波、时变滤波、合成混响、包络、摆放、响度。全部 48 kHz、立体声 (n,2) float32。"""
import numpy as np, os, struct, subprocess
from scipy import signal, fft
SR = 48000; END = 172.; N = int(END * SR)
def T(n): return np.arange(n) / SR
def rng(s): return np.random.default_rng(s)
def env(bp, n, t0=0., db=False):
    """折线包络 bp=[(秒,值)...]，返回 n 个采样"""
    x, y = zip(*bp); e = np.interp(t0 + T(n), x, y); return (10 ** (e / 20) if db else e).astype(np.float32)
def noise(n, seed=0, ch=2): return rng(seed).normal(0, 1, (n, ch)).astype(np.float32) * .25
def filt(x, fc, kind='low', order=2): return signal.sosfilt(signal.butter(order, np.clip(np.asarray(fc) / (SR / 2), 1e-4, .98), kind, output='sos'), x, axis=0).astype(np.float32)
def shelf(x, fc, db, high=False):
    A = 10 ** (db / 40); w = 2 * np.pi * fc / SR; c, s = np.cos(w), np.sin(w); al = s / 2 * np.sqrt(2); q = 2 * np.sqrt(A) * al; k = -1 if high else 1
    b = [A * ((A + 1) - k * (A - 1) * c + q), k * 2 * A * ((A - 1) - k * (A + 1) * c), A * ((A + 1) - k * (A - 1) * c - q)]; a = [(A + 1) + k * (A - 1) * c + q, -k * 2 * ((A - 1) + k * (A + 1) * c), (A + 1) + k * (A - 1) * c - q]; return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0).astype(np.float32)
def peak(x, fc, db, q=1.):
    A = 10 ** (db / 40); w = 2 * np.pi * fc / SR; al = np.sin(w) / (2 * q); c = np.cos(w); a0 = 1 + al / A; return signal.lfilter(np.array([1 + al * A, -2 * c, 1 - al * A]) / a0, np.array([1, -2 * c / a0, (1 - al / A) / a0]), x, axis=0).astype(np.float32)
def spec(x, gain, nf=2048):
    """时变滤波：gain(f[Hz], t[s]) -> 增益，逐帧乘频谱"""
    x = x if x.ndim == 2 else x[:, None]; hop = nf // 4; w = np.hanning(nf + 1)[:-1].astype(np.float32); n = len(x); p = np.pad(x, ((nf, nf), (0, 0))); m = (len(p) - nf) // hop + 1; ix = np.arange(nf)[None] + hop * np.arange(m)[:, None]; f = np.fft.rfftfreq(nf, 1 / SR); t = (hop * np.arange(m) + nf / 2 - nf) / SR; G = gain(f[None], t[:, None]).astype(np.float32); out = np.zeros_like(p)
    for c in range(p.shape[1]):
        q = fft.irfft(fft.rfft(p[ix, c] * w, axis=1) * G, n=nf, axis=1).astype(np.float32) * w
        for k in range(4): s = q[k::4].reshape(-1); o = k * hop; out[o:o + len(s), c] += s
    return (out[nf:nf + n] / 1.5).astype(np.float32)
def bp(fc, bw):
    """spec 用的带通：fc(t) 中心频率，bw 倍频程宽度"""
    return lambda f, t: np.exp(-.5 * (np.log2(np.maximum(f, 5) / np.maximum(fc(t), 5)) / bw) ** 2)
def lp(fc, k=4): return lambda f, t: 1 / (1 + (f / np.maximum(fc(t), 5)) ** k)
def ir(rt=3.2, pre=.028, bright=.55, seed=7, low=1.25, early=.5, n=None):
    """合成厅堂脉冲响应：高频衰减更快、低频更长，左右不相关"""
    n = n or int((rt * 1.25 + pre) * SR); r = rng(seed); x = r.normal(0, 1, (n, 2)).astype(np.float32); t0 = int(pre * SR); x[:t0] = 0
    rtf = lambda f: rt * (low * np.exp(-(f / 260.)) + (1 - .12 * low * np.exp(-f / 260.)) * (1 / (1 + (f / (9000 * bright)) ** 1.3))); y = spec(x, lambda f, t: 10 ** (-3 * np.maximum(t - pre, 0) / np.maximum(rtf(f), .08)) * (1 / (1 + (f / 11000) ** 4)) * np.clip(f / 45, 0, 1)); y *= (1 - np.exp(-np.maximum(T(n) - pre, 0) / .035))[:, None] * (1 - early) + early
    for k in range(26): d = int((pre * .5 + r.gamma(2., .012)) * SR); y[min(d, n - 1), r.integers(2)] += r.normal(0, 1) * 6 * np.exp(-d / SR / .05)
    return (y / np.sqrt((y ** 2).sum(0).mean())).astype(np.float32)
def conv(x, h): return np.stack([signal.oaconvolve(x[:, c], h[:, c])[:len(x)] for c in (0, 1)], -1).astype(np.float32)
def place(bus, x, t, g=1., pan=0.):
    """把片段加进总线；pan -1..1 等功率"""
    x = np.asarray(x, np.float32); x = np.repeat(x[:, None], 2, 1) if x.ndim == 1 else x; i = int(round(t * SR)); a, b = max(i, 0), min(i + len(x), len(bus))
    if b > a: th = (pan + 1) * np.pi / 4; bus[a:b] += x[a - i:b - i] * (np.array([np.cos(th), np.sin(th)], np.float32) * 1.4142 * g)
def fade(x, a=.004, b=.01):
    n = len(x); i, o = min(int(a * SR), n), min(int(b * SR), n); w = np.ones(n, np.float32); w[:i] *= np.linspace(0, 1, i) if i else 1
    if o: w[-o:] *= np.linspace(1, 0, o)
    return x * (w[:, None] if x.ndim == 2 else w)
def sat(x, k=1.): return np.tanh(x * k) / np.tanh(k)
def osc(f, kind='sin', ph=0.):
    """f: 逐采样频率"""
    p = 2 * np.pi * np.cumsum(f) / SR + ph; return (np.sin(p) if kind == 'sin' else (2 * ((p / (2 * np.pi)) % 1) - 1)).astype(np.float32)
def comp(x, thr=-18., ratio=3., att=.008, rel=.18, knee=6., side=None):
    s = np.abs(x if side is None else side).max(-1); e = np.zeros(len(s) // 48 + 1, np.float32); q = np.maximum.reduceat(s, np.arange(0, len(s), 48)); a, r = np.exp(-1 / (att * 1000)), np.exp(-1 / (rel * 1000)); y = 0.
    for i, v in enumerate(q): y = v + (y - v) * (a if v > y else r); e[i] = y
    d = 20 * np.log10(np.maximum(e[:len(q)], 1e-6)) - thr; g = -np.where(d < -knee / 2, 0, np.where(d > knee / 2, d, (d + knee / 2) ** 2 / (2 * knee))) * (1 - 1 / ratio); return x * (10 ** (np.interp(np.arange(len(x)), np.arange(len(g)) * 48 + 24, g) / 20))[:, None].astype(np.float32)
def limiter(x, ceil=-1.2, look=.004, rel=.12):
    c = 10 ** (ceil / 20); up = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(-1); pk = up[:len(x) * 4].reshape(-1, 4).max(1); g = np.minimum(1, c / np.maximum(pk, 1e-9)); L = int(look * SR) | 1; g = -np.array(__import__('scipy.ndimage', fromlist=['x']).maximum_filter1d(-g, L * 2 + 1)); b = np.exp(-1 / (rel * SR)); inv = 1 - g; r = signal.lfilter([1 - b], [1, -b], inv[::-1])[::-1] * 0
    y = np.empty_like(inv); v = 0.; dec = b ** 16; q = np.maximum.reduceat(inv, np.arange(0, len(inv), 16)); o = np.empty_like(q)
    for i, z in enumerate(q): v = max(z, v * dec); o[i] = v
    y = np.interp(np.arange(len(x)), np.arange(len(o)) * 16 + 8, o); w = np.hanning(L); y = np.maximum(np.convolve(y, w / w.sum(), 'same'), 0); return x * (1 - np.maximum(y, 0))[:, None].astype(np.float32)
_K = None
def kw(x):
    """K 计权"""
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]; b2, a2 = [1, -2, 1], [1, -1.99004745483398, .99007225036621]; return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x, axis=0), axis=0)
def lufs(x, per=False):
    y = (kw(x) ** 2).sum(-1); c = np.concatenate([[0], np.cumsum(y)]); h, w = int(.1 * SR), int(.4 * SR); i = np.arange(0, max(len(x) - w, 1), h); p = (c[np.minimum(i + w, len(x))] - c[i]) / w; l = -.691 + 10 * np.log10(p + 1e-12)
    if per: return i / SR + .2, l
    a = p[l > -70]
    if not len(a): return -99.
    r = -.691 + 10 * np.log10(a.mean() + 1e-12) - 10; a = a[-.691 + 10 * np.log10(a + 1e-12) > r]; return float(-.691 + 10 * np.log10(a.mean() + 1e-12))
# ------------------------------------------------------------------ 迷你 MIDI + FluidSynth
SF = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'; NT = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def P(s):
    if not isinstance(s, str): return int(s)
    k = NT[s[0]]; i = 1
    while s[i] in '#b': k += 1 if s[i] == '#' else -1; i += 1
    return k + 12 * (int(s[i:]) + 1)
def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append(n & 127 | 128); n >>= 7
    return bytes(o[::-1])
class Part:
    """一件乐器。expr=True 的音色用 CC2 连续控制强弱"""
    def __init__(s, name, bank, prog, gain=0., pan=0., rev=.3, expr=False, hum=.010, seed=None, width=1.): s.name, s.bank, s.prog, s.gain, s.pan, s.rev, s.expr, s.hum, s.width = name, bank, prog, gain, pan, rev, expr, hum, width; s.ev = []; s.cv = []; s.bd = []; s.r = rng(sum(map(ord, name)) if seed is None else seed)
    def n(s, t, d, p, v=80):
        for q in (p if isinstance(p, (list, tuple)) else p.split() if isinstance(p, str) else [p]): h = s.r.normal(0, s.hum); s.ev.append((max(t + h, 0), max(d, .03), P(q), int(np.clip(v + s.r.normal(0, 3), 1, 127))))
        return s
    def x(s, *bp): s.cv += list(bp); return s
    def bend(s, *bp): s.bd += list(bp); return s                              # (秒, 半音)，弯音范围 ±12
    def midi(s, path):
        E = []; ch = 9 if s.bank == 128 else 0; tk = lambda t: int(round(t * 960)); E.append((0, 0, bytes([0xB0 | ch, 0, s.bank if s.bank != 128 else 0]))); E.append((0, 1, bytes([0xC0 | ch, s.prog]))); E += [(0, 2, bytes([0xB0 | ch, a, b])) for a, b in ((101, 0), (100, 0), (6, 12), (38, 0), (7, 100), (10, 64), (11, 127), (91, 0), (93, 0))]
        if s.expr:
            c = sorted(s.cv) or [(0, 80)]; x, y = zip(*c); g = np.arange(0, END, 1 / 32); v = np.interp(g, x, y); last = -1
            for t, q in zip(g, v):
                q = int(np.clip(round(q), 0, 127))
                if q != last: E.append((tk(t), 3, bytes([0xB0 | ch, 2, q]))); last = q
        if s.bd:
            c = sorted(s.bd); x, y = zip(*c); g = np.arange(x[0], x[-1] + .02, 1 / 60)
            for t, q in zip(g, np.interp(g, x, y)): k = int(np.clip(8192 + q / 12 * 8191, 0, 16383)); E.append((tk(t), 3, bytes([0xE0 | ch, k & 127, k >> 7])))
        for t, d, p, v in s.ev: E.append((tk(t), 5, bytes([0x90 | ch, p, v]))); E.append((tk(t + d), 4, bytes([0x80 | ch, p, 0])))
        E.sort(key=lambda e: (e[0], e[1])); b = b'\x00\xff\x51\x03' + (1000000).to_bytes(3, 'big'); now = 0
        for t, _, m in E: b += vlq(t - now) + m; now = t
        b += vlq(max(tk(END + 2) - now, 0)) + b'\xff\x2f\x00'; open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 960) + b'MTrk' + struct.pack('>I', len(b)) + b)
    def render(s, d):
        import soundfile as sf
        m, w = f'{d}/{s.name}.mid', f'{d}/{s.name}.wav'; s.midi(m); old = open(m, 'rb').read(); h = f'{d}/{s.name}.key'
        if not (os.path.exists(w) and os.path.exists(h) and open(h, 'rb').read() == old): subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-O', 'float', '-T', 'wav', '-F', w, SF, m], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); open(h, 'wb').write(old)
        x, sr = sf.read(w, dtype='float32'); x = x[:N] if len(x) >= N else np.pad(x, ((0, N - len(x)), (0, 0))); return x
def guqin(f, dur=4., slide=(), bright=.42, seed=0):
    """古琴：拨弦的延迟线模型 + 琴体共鸣 + 走手音（slide=[(秒,半音)...]）"""
    n = int(dur * SR); d = SR / f; k = int(d); r = rng(seed); ex = filt(r.normal(0, 1, k + 1).astype(np.float32), 900 + 5200 * bright); ex -= ex.mean(); x = np.zeros(n, np.float32); x[:k + 1] = ex; fr = d - k; g = 10 ** (-3 * d / SR / (dur * .9)); a = np.zeros(k + 3); a[0] = 1; a[k] = -g * .5 * (1 - fr); a[k + 1] = -g * .5; a[k + 2] = -g * .5 * fr; y = signal.lfilter([1.], a, x).astype(np.float32)
    if slide: s = 2 ** (np.interp(T(n), *zip(*slide)) / 12); y = np.interp(np.cumsum(s) - s[0], np.arange(n), y).astype(np.float32)
    y = y + .5 * peak(peak(y, 105, 7, 3), 212, 5, 3) + .10 * filt(r.normal(0, 1, n).astype(np.float32) * np.exp(-T(n) / .012), (1800, 5200), 'band'); return fade(y / np.abs(y).max(), .001, .4)
