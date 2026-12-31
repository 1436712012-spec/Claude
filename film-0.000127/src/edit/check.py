#!/usr/bin/env python3
"""Look over a finished film: check.py <film.mp4 | pieces dir> <cuts.txt> [first last]
Reads every frame small and reports: length, black stretches, frozen pictures, jumps that are not cuts (a bad seam between two rendered pieces),
and for a film with sound: length, peak, silences."""
import sys, os, subprocess, re, numpy as np
src, cutf = sys.argv[1:3]; one = src if not os.path.isdir(src) else f'{src}/{next(f for f in sorted(os.listdir(src)) if re.match(chr(92) + "d+_.*[0-9][.]mkv$", f))}'; w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', one], stdout=subprocess.PIPE, check=True).stdout.decode().split(',')[:2]); W, H = (240, 100) if w > h else (108, 192); cuts = [(int(f[0]), f[1], int(f[2]), int(f[3])) for f in (l.split() for l in open(cutf)) if len(f) > 3 and not f[0].startswith('#')]
def frames(args): 
    p = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '2', *args, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], stdout=subprocess.PIPE, check=True); return np.frombuffer(p.stdout, np.uint8).reshape(-1, H, W).astype(np.float32)
seams = set()
if os.path.isdir(src):
    P = []; start = {c[0]: c[2] for c in cuts}
    for f in os.listdir(src):
        m = re.match(r'(\d+)_(\w+?)_(\d+)_(\d+)\.mkv$', f)
        if m: P.append((start[int(m[1])] + int(m[3]), int(m[4]), f))
    P.sort(); lo, hi = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 10 ** 9); P = [p for p in P if lo <= p[0] < hi]; X = []; at = []
    for a, n, f in P: v = frames(['-i', f'{src}/{f}']); assert len(v) == n, (f, len(v), n); X.append(v); at += range(a, a + n); seams.add(a)
    X = np.concatenate(X); at = np.array(at)
else: X = frames(['-i', src]); at = np.arange(len(X))
print(f'{len(X)} frames'); cutat = {c[2] for c in cuts}; name = lambda f: next(f'{c[0]} {c[1]} +{(f - c[2]) / 24:.2f} s' for c in cuts if c[2] <= f < c[2] + c[3])
m = X.mean((1, 2)); d = np.abs(np.diff(X, axis=0)).mean((1, 2)); ok = np.diff(at) == 1
def runs(mask, least):
    out = []; i = 0
    while i < len(mask):
        if mask[i]:
            j = i
            while j < len(mask) and mask[j]: j += 1
            if j - i >= least: out.append((i, j))
            i = j
        else: i += 1
    return out
for a, b in runs(m < 17.2, 6): print(f'black   {at[a] / 24:7.2f} - {at[b - 1] / 24:7.2f} s   {name(at[a])}')
for a, b in runs(d < .012, 8): print(f'frozen  {at[a] / 24:7.2f} - {at[b - 1] / 24:7.2f} s   {name(at[a])}')
bad = 0
for i in range(3, len(d) - 3):
    f = at[i + 1]
    if not ok[i] or f in cutat: continue
    near = np.concatenate([d[i - 3:i], d[i + 1:i + 4]]); k = d[i] / (np.median(near) + .05); s = f in seams
    if (s and k > 1.8 and d[i] > .25) or (k > 6 and d[i] > 1.5): bad += 1; print(f'jump    {f / 24:7.2f} s  {d[i]:.2f} against {np.median(near):.2f} {"(seam)" if s else ""}  {name(f)}')
print('jumps:', bad)
if not os.path.isdir(src):
    a = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '2', '-ar', '48000', '-f', 'f32le', '-'], stdout=subprocess.PIPE).stdout; a = np.frombuffer(a, np.float32).reshape(-1, 2)
    if len(a): r = np.sqrt((a[:len(a) // 4800 * 4800].reshape(-1, 9600) ** 2).mean(1) + 1e-12); print(f'sound {len(a) / 48000:.3f} s  peak {20 * np.log10(np.abs(a).max()):.2f} dB  silent stretches:', [(round(p / 10, 1), round(q / 10, 1)) for p, q in runs(20 * np.log10(r) < -62, 3)])
