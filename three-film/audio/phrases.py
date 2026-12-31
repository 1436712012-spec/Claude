"""Measure the recordings: phrases.py <dir of wavs>  ->  audio/spoken.json  {id: [length, [[start, end] of every phrase]]}"""
import sys, os, glob, json, numpy as np, soundfile as sf
out = {}
for f in sorted(glob.glob(f'{sys.argv[1]}/*.wav')):
    x, sr = sf.read(f); e = np.sqrt(np.convolve(x * x, np.ones(sr // 60) / (sr // 60), 'same')); on = e > max(e.max() * .035, 1e-4); g, a = [], None
    for i, q in enumerate(on):
        if q and a is None: a = i
        if a is not None and (not q or i == len(on) - 1): g.append([a / sr, i / sr]); a = None
    m = []
    for a, b in g:
        if m and a - m[-1][1] < .085: m[-1][1] = b
        else: m.append([a, b])
    out[os.path.basename(f)[:-4]] = [round(len(x) / sr, 3), [[round(a, 2), round(b, 2)] for a, b in m if b - a > .05]]
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spoken.json'), 'w'), indent=None, separators=(',', ':'))
if __name__ == '__main__':
    from script import LINES
    T = {}
    for k, _, s, _ in LINES: T.update(zip(k.split('+'), s.split('|') if '|' in s else [s]))
    for k, (l, p) in out.items(): print(k, l, ' '.join(f'{a}-{b}' for a, b in p), T[k])
