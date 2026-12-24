"""Measure recordings: pitch, onset, length, level. File names lie, microphones do not.
usage: python3 -I tools/audio/measure.py <file or folder>…
"""
import math, os, sys
import numpy as np, soundfile as sf

NOTES = 'C C# D D# E F F# G G# A A# B'.split()
def name(f):
    if not f: return '   -   '
    m = 69 + 12 * math.log2(f / 440); n = round(m); return f'{NOTES[n % 12]}{n // 12 - 1}{100 * (m - n):+4.0f}'
def load(path):
    x, sr = sf.read(path, always_2d=True, dtype='float32'); return x, sr
def onset(m, sr, db=-32):
    w = max(1, sr // 1000); e = np.sqrt(np.convolve(m ** 2, np.ones(w) / w, 'same')); th = e.max() * 10 ** (db / 20); i = int(np.argmax(e > th)); return i
def pitch(m, sr, at, dur=0.35, lo=35, hi=2600):
    """normalised square difference (McLeod), good enough for one clean note"""
    s = m[at: at + int(dur * sr)].astype(np.float64)
    if len(s) < 2048: return None, 0
    s = s - s.mean(); n = len(s); F = np.fft.rfft(s, 2 * n); ac = np.fft.irfft(F * np.conj(F))[:n]; sq = s ** 2; c = np.concatenate([[0], np.cumsum(sq)]); T = np.arange(n); m2 = (c[n] - c[T]) + c[n - T]; nsdf = 2 * ac / np.maximum(m2, 1e-9)
    a, b = int(sr / hi), min(n // 2, int(sr / lo)); neg = np.argmax(nsdf[:b] < 0); a = max(a, neg); seg = nsdf[a:b]
    if len(seg) < 3: return None, 0
    top = seg.max(); peaks = [i for i in range(1, len(seg) - 1) if seg[i] > seg[i - 1] and seg[i] >= seg[i + 1] and seg[i] > 0.88 * top]
    if not peaks: return None, 0
    i = peaks[0] + a; y0, y1, y2 = nsdf[i - 1], nsdf[i], nsdf[i + 1]; d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2)) if y0 - 2 * y1 + y2 else 0; return sr / (i + d), float(y1)
def measure(path):
    x, sr = load(path); m = x.mean(1); on = onset(m, sr); pk = float(np.abs(x).max()); f, c = pitch(m, sr, on + int(0.12 * sr)); f2, c2 = pitch(m, sr, on + int(0.9 * sr)) if len(m) > on + 1.4 * sr else (None, 0)
    w = sr // 20; e = np.array([np.sqrt(np.mean(m[i:i + w] ** 2)) for i in range(on, max(on + 1, len(m) - w), w)]); a = int(np.argmax(e)); below = np.where(e[a:] < e[a] * 0.1)[0]; dec = (below[0] * 0.05) if len(below) else len(e) * 0.05
    S = np.abs(np.fft.rfft(m[on:on + sr // 2] * np.hanning(len(m[on:on + sr // 2])))) ** 2; fr = np.fft.rfftfreq(len(m[on:on + sr // 2]), 1 / sr); cen = float((S * fr).sum() / max(S.sum(), 1e-12))
    return dict(sr=sr, ch=x.shape[1], len=len(m) / sr, on=on / sr, peak=20 * math.log10(max(pk, 1e-6)), rms=20 * math.log10(max(float(e.max()), 1e-6)), f=f, c=c, f2=f2, c2=c2, attack=a * 0.05, decay20=dec, centroid=cen)
if __name__ == '__main__':
    files = []
    for p in sys.argv[1:]:
        if os.path.isdir(p): files += sorted(os.path.join(p, f) for f in os.listdir(p) if f.lower().endswith(('.wav', '.mp3', '.flac', '.aif', '.aiff')))
        else: files.append(p)
    print(f'{"file":46s} sr  ch   len    on   peak   rms  pitch(.12s) conf  pitch(.9s)  -20dB  centr')
    for f in files:
        try: r = measure(f)
        except Exception as e: print(os.path.basename(f), e); continue
        print(f'{os.path.basename(f)[:46]:46s} {r["sr"] // 1000}  {r["ch"]} {r["len"]:6.2f} {r["on"]:5.3f} {r["peak"]:6.1f} {r["rms"]:6.1f}  {name(r["f"]):9s} {r["c"]:.2f}  {name(r["f2"]):9s} {r["decay20"]:5.2f} {r["centroid"]:6.0f}')
