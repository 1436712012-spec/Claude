"""《万灯长明》声音工具箱：SF2 分轨渲染、振荡器、滤波、混响与总线。"""
import os, struct, subprocess, tempfile, wave
import numpy as np
from scipy import signal
SR = 48000; BEAT = 60 / 144; FPS = 24; DUR = int(os.environ.get('FRAMES', 2610)) / FPS; N = int(DUR * SR) + 1
SF2 = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def nn(s):  # 'D4' 'Bb3' 'F#5' → MIDI 音高
    if isinstance(s, (int, float)): return s
    a, i = NOTE[s[0]], 1
    while s[i] in '#b': a += 1 if s[i] == '#' else -1; i += 1
    return a + 12 * (int(s[i:]) + 1)
hz = lambda m: 440 * 2 ** ((nn(m) - 69) / 12)
db = lambda x: 10 ** (x / 20)
T = lambda b: b * BEAT            # 拍 → 秒（144 BPM，一拍 = 10 帧）
FR = lambda f: f / FPS            # 帧 → 秒
rng = np.random.default_rng(1887)
buf = lambda: np.zeros((N, 2), np.float32)

# ───── MIDI → 音频 ─────
def _vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append(128 | n & 127); n >>= 7
    return bytes(reversed(o))
def smf(ev):  # ev: [(秒, bytes)]
    ev = sorted(ev, key=lambda e: e[0]); d = b'\0\xff\x51\x03' + (500000).to_bytes(3, 'big'); last = 0
    for t, b in ev: k = max(last, round(t * 1920)); d += _vlq(k - last) + b; last = k
    d += _vlq(1920 * 4) + b'\xff\x2f\0'
    return b'MThd' + struct.pack('>IHHH', 6, 0, 1, 960) + b'MTrk' + struct.pack('>I', len(d)) + d
class Part:
    """一个声部：音符 (拍, 时值, 音高, 力度) 与力度曲线。多次叠录（takes）用不同的失谐、错拍和声像，得到群奏感。"""
    def __init__(s, name, bank, prog, takes=1, det=6, late=.012, pan=0, width=.3, expr=True, vel=5, lead=0.0, gate=None): s.__dict__.update(locals()); s.n = []; s.cc = []; s.on = []
    def note(s, b, d, p, v=90): return s.sec(T(b), max(.03, T(d)), p, v)
    def sec(s, t, d, p, v=90): s.n.append((t, d, nn(p), v)); return s
    def chord(s, b, d, ps, v=90): [s.note(b, d, p, v) for p in ps]; return s
    def line(s, b, items, v=90, leg=1.0, oct=0):  # items: 'D4:1 D4:1 A4:2 -:1'
        for it in items.split():
            p, d = it.split(':'); d = float(d)
            if p != '-': s.note(b, d * leg, nn(p) + 12 * oct, v)
            b += d
        return s
    def dyn(s, *pts): s.cc += [(T(b), v) for b, v in pts]; return s  # 力度曲线 0..127，线性插值
    def render(s):
        out = buf()
        if not s.n: return out
        notes = s.n; jobs = []
        if s.gate:  # 节奏门：同音连奏合并成长音，节奏交给包络
            by = {}; notes = []
            for t, d, p, v in sorted(s.n): by.setdefault(p, []).append([t, d, v])
            for p, L in by.items():
                c = L[0][:]
                for t, d, v in L[1:]:
                    if t <= c[0] + c[1] + .02: c[1] = t + d - c[0]; c[2] = max(c[2], v)
                    else: notes.append((c[0], c[1], p, c[2])); c = [t, d, v]
                notes.append((c[0], c[1], p, c[2]))
            notes = [(t, d, p, 112) for t, d, p, v in notes]
        for k in range(s.takes):
            r = np.random.default_rng(abs(hash((s.name, k))) % 2 ** 32 if False else sum(map(ord, s.name)) * 31 + k); ch = 9 if s.bank == 128 else 0; ev = [] if s.bank == 128 else [(0, bytes([0xB0, 0, s.bank]))]
            ev += [(0, bytes([0xC0 | ch, s.prog])), (0, bytes([0xB0 | ch, 7, 110])), (0, bytes([0xB0 | ch, 11, 127])), (0, bytes([0xB0 | ch, 91, 0])), (0, bytes([0xB0 | ch, 93, 0]))]
            c = int(8192 + (r.random() - .5) * 2 * s.det / 200 * 8192); ev.append((0, bytes([0xE0 | ch, c & 127, c >> 7])))
            if s.cc:
                tt = np.arange(0, DUR, .02); vv = np.interp(tt, [a for a, _ in sorted(s.cc, key=lambda x: x[0])], [b for _, b in sorted(s.cc, key=lambda x: x[0])]); l = -1
                for t, v in zip(tt, vv):
                    v = int(np.clip(v, 1, 127))
                    if v != l: ev.append((t, bytes([0xB0 | ch, 2 if s.expr else 11, v]))); l = v
            elif s.expr: ev.append((0, bytes([0xB0 | ch, 2, 100])))
            for t, d, p, v in notes:
                t, d = t - s.lead, d + s.lead; t2 = max(.01, t + r.normal(0, s.late) * .7 + (r.random() * s.late if k else 0)); vv = int(np.clip(v + r.normal(0, s.vel), 1, 127)); ev += [(t2, bytes([0x90 | ch, int(p), vv])), (t2 + d, bytes([0x80 | ch, int(p), 0]))]
            f = tempfile.mktemp('.mid'); open(f, 'wb').write(smf(ev)); w = f[:-4] + '.wav'
            jobs.append((subprocess.Popen(['fluidsynth', '-ni', '-q', '-g', '0.6', '-r', str(SR), '-R', '0', '-C', '0', '-O', 'float', '-T', 'wav', '-F', w, SF2, f], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL), f, w, k))
        for j, f, w, k in jobs:
            j.wait(); x = readwav(w)[:N]; os.remove(f); os.remove(w); p = s.pan + (0 if s.takes == 1 else s.width * (2 * k / (s.takes - 1) - 1)); out[:len(x)] += pan(x, p) / np.sqrt(s.takes)
        if s.gate:
            a, dec, floor = s.gate; g = np.zeros(N, np.float32); on = sorted({(round(t, 4), max(v for t2, _, _, v in s.n if abs(t2 - t) < .002)) for t, _, _, _ in s.n})
            for i, (t, v) in enumerate(on): j = int(t * SR); nx = int(on[i + 1][0] * SR) if i + 1 < len(on) else j + SR; m = min(nx - j + int(.004 * SR), N - j, int(1.2 * SR)); u = np.arange(m) / SR; e = (v / 100) ** 1.4 * np.minimum(u / a, 1) * (floor + (1 - floor) * np.exp(-np.maximum(u - a, 0) / dec)); q = int(.004 * SR); e[-q:] *= np.linspace(1, 0, q); g[j:j + m] = np.maximum(g[j:j + m], e)
            out *= g[:, None]
        return out
def readwav(f):
    d = open(f, 'rb').read(); i = 12; fmt = None
    while i < len(d):
        c, n = d[i:i + 4], struct.unpack('<I', d[i + 4:i + 8])[0]
        if c == b'fmt ': fmt = struct.unpack('<HHIIHH', d[i + 8:i + 24])
        if c == b'data': return (np.frombuffer(d[i + 8:i + 8 + n - n % 8], '<f4') if fmt[5] == 32 else np.frombuffer(d[i + 8:i + 8 + n - n % 4], '<i2') / 32768).reshape(-1, fmt[1]).astype(np.float32)
        i += 8 + n + (n & 1)
def writewav(f, x, sr=SR):
    y = np.ascontiguousarray((np.clip(x, -1, 1) * 8388607).astype('<i4')); b = y.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(f, 'wb') as w: w.setnchannels(x.shape[1] if x.ndim > 1 else 1); w.setsampwidth(3); w.setframerate(sr); w.writeframes(b)

# ───── 基础处理 ─────
def pan(x, p):  # 等功率声像；立体声输入做平衡
    p = np.clip(p, -1, 1); a = (p + 1) * np.pi / 4; g = np.stack([np.cos(a), np.sin(a)], -1) * np.sqrt(2) if np.ndim(p) else np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)
    return (x[:, None] * g if x.ndim == 1 else x * g).astype(np.float32)
def sos(kind, f, q=.707, g=0):  # RBJ 双二阶
    w = 2 * np.pi * min(f, SR * .49) / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q); A = 10 ** (g / 40)
    if kind == 'lp': b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'hp': b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'bp': b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif kind == 'pk': b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    else:
        r = 2 * np.sqrt(A) * al; m = 1 if kind == 'ls' else -1
        b = [A * ((A + 1) - m * (A - 1) * c + r), m * 2 * A * ((A - 1) - m * (A + 1) * c), A * ((A + 1) - m * (A - 1) * c - r)]; a = [(A + 1) + m * (A - 1) * c + r, -m * 2 * ((A - 1) + m * (A + 1) * c), (A + 1) + m * (A - 1) * c - r]
    return np.array([[*(np.array(b) / a[0]), 1, a[1] / a[0], a[2] / a[0]]])
flt = lambda x, kind, f, q=.707, g=0, n=1: signal.sosfilt(np.vstack([sos(kind, f, q, g)] * n), x, axis=0).astype(np.float32)
def eq(x, *bands): return signal.sosfilt(np.vstack([sos(*b) for b in bands]), x, axis=0).astype(np.float32)
def sweep(x, kind, fc, q=.707, n=1, B=96):  # 截止频率随时间变化
    y = np.empty_like(x, dtype=np.float32); fc = np.broadcast_to(fc, len(x)); zi = np.zeros((n, 2) if x.ndim == 1 else (n, 2, x.shape[1]))
    for i in range(0, len(x), B): y[i:i + B], zi = signal.sosfilt(np.vstack([sos(kind, float(max(20, fc[i])), q)] * n), x[i:i + B], axis=0, zi=zi)
    return y
def env(t, pts, c=1.0): x, y = zip(*pts); return np.interp(t, x, y).astype(np.float32) ** c
tt = lambda d: np.arange(int(d * SR)) / SR
def white(n, r=rng): return r.standard_normal(n).astype(np.float32)
def pink(n, r=rng): # 白噪过一阶串联近似 1/f
    b, a = [.049922035, -.095993537, .050612699, -.004408786], [1, -2.494956002, 2.017265875, -.522189400]; return (signal.lfilter(b, a, r.standard_normal(n + 4000))[4000:] * 6).astype(np.float32)
def brown(n, r=rng): return flt((signal.lfilter([1], [1, -.998], r.standard_normal(n + 2000))[2000:] * .06).astype(np.float32), 'hp', 18)
def saw(f, n=None, ph=0):  # polyBLEP 锯齿；f 可为数组
    f = np.broadcast_to(np.asarray(f, float), n if n else len(f)); d = f / SR; p = (np.cumsum(d) + ph) % 1; y = 2 * p - 1; a = p < d; x = p[a] / d[a]; y[a] -= x + x - x * x - 1; a = p > 1 - d; x = (p[a] - 1) / d[a]; y[a] -= x * x + x + x + 1; return y.astype(np.float32)
def sine(f, n=None, ph=0): f = np.broadcast_to(np.asarray(f, float), n if n else len(f)); return np.sin(2 * np.pi * (np.cumsum(f) / SR + ph)).astype(np.float32)
sat = lambda x, g=1.0: (np.tanh(x * g) / np.tanh(g)).astype(np.float32)
def put(B, t, x, g=1.0, p=0.0):  # 把一段声音放进轨道
    x = x if x.ndim == 2 else pan(x, p); i = int(round(t * SR)); a = max(0, -i); m = min(len(x), len(B) - i)
    if m > a: B[i + a:i + m] += x[a:m] * g
    return B
def fade(x, a=.005, b=.02): n, m = min(int(a * SR), len(x) // 2), min(int(b * SR), len(x) // 2); w = np.ones(len(x), np.float32); w[:n] *= np.linspace(0, 1, n) if n else 1; w[len(x) - m:] *= np.linspace(1, 0, m) if m else 1; return x * (w[:, None] if x.ndim == 2 else w)

# ───── 空间 ─────
def ir(rt, pre, lo=1.25, hi=.45, bright=7000, seed=1, early=1.0):  # 合成脉冲响应：分频衰减的噪声尾 + 早期反射
    r = np.random.default_rng(seed); n = int((rt * 1.25 + pre) * SR); t = np.arange(n) / SR; o = np.zeros((n, 2), np.float32); bands = [(20, 180, lo), (180, 700, 1.1), (700, 2200, 1.0), (2200, 6000, .72), (6000, 16000, hi)]
    for a, b, k in bands: w = r.standard_normal((n, 2)); w = signal.sosfilt(signal.butter(2, [a, b], 'bp', fs=SR, output='sos'), w, axis=0); o += (w * np.exp(-6.9 * t / (rt * k))[:, None]).astype(np.float32)
    o *= (1 - np.exp(-t / .035))[:, None]; o = np.roll(o, int(pre * SR), 0); o[:int(pre * SR)] = 0
    for k in range(22): d = pre * .5 + .006 + r.random() ** 1.4 * .11; i = int(d * SR); o[i] += early * np.array([r.random(), r.random()]) * np.exp(-d * 14) * r.choice([-1, 1]) * 6
    o = flt(o, 'lp', bright); return o / np.sqrt((o ** 2).sum() / 2)
HALL, SKY, ROOM = ir(2.6, .024, seed=3), ir(5.8, .055, lo=1.5, hi=.30, bright=4600, seed=5, early=.4), ir(.7, .006, seed=7, bright=9000)
conv = lambda x, h: signal.fftconvolve(x, h, axes=0)[:len(x)].astype(np.float32)
def width(x, w): m, s = x.mean(1, keepdims=True), (x[:, :1] - x[:, 1:]) / 2; return np.concatenate([m + s * w, m - s * w], 1)
def follow(x, a, r):  # 包络跟随（分块）
    B = 48; e = np.abs(x).max(1) if x.ndim == 2 else np.abs(x); m = len(e) // B; e = e[:m * B].reshape(m, B).max(1); o = np.empty(m); c = 0; ka, kr = np.exp(-B / SR / a), np.exp(-B / SR / r)
    for i, v in enumerate(e): k = ka if v > c else kr; c = v + (c - v) * k; o[i] = c
    return np.interp(np.arange(len(x)), np.arange(m) * B + B / 2, o).astype(np.float32)
def comp(x, th, ratio, a=.01, r=.15, mk=0, key=None): e = 20 * np.log10(follow(x if key is None else key, a, r) + 1e-9); g = -np.maximum(0, e - th) * (1 - 1 / ratio) + mk; return x * (10 ** (g / 20)).astype(np.float32)[:, None]
