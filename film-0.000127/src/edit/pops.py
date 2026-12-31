#!/usr/bin/env python3
"""Find what pops: places where a small part of the picture changes within one frame and stays changed, while everything around it is calm.

  pops.py <pieces dir> [cut,cut,...]
check.py compares whole pictures and misses these: a butterfly that is swapped for another one, a line that is suddenly there, a light that switches off. Every tile of 18 px of the
reduced picture is compared with its own three frames before and after. Prints the strongest places of every shot; lightning, blinking and typing belong there, the rest is worth a look."""
import os, sys, re, subprocess, numpy as np
from multiprocessing import Pool
D = sys.argv[1]; only = set(map(int, sys.argv[2].split(','))) if len(sys.argv) > 2 else None; T = 18; P = {}
for f in sorted(os.listdir(D)):
    m = re.fullmatch(r'(\d+)_(\w+?)_(\d+)_(\d+)\.mkv', f)
    if m and (only is None or int(m[1]) in only): P.setdefault((int(m[1]), m[2]), []).append((int(m[3]), f))
one = next(iter(P.values()))[0][1]; w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f'{D}/{one}'], stdout=subprocess.PIPE, check=True).stdout.decode().split(',')[:2])
W = 480 if w > h else 270; H = round(h * W / w / 2) * 2
def shot(a):
    name, L = a; F = {}
    for first, f in L:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '1', '-i', f'{D}/{f}', '-vf', f'scale={W}:{H}:flags=area,format=gray', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, check=True).stdout
        for i, x in enumerate(np.frombuffer(r, 'u1').reshape(-1, H, W)[:, :H // T * T, :W // T * T]): F[first + i] = x.astype(np.int16)
    tiles = lambda p, q: np.abs(F[p] - F[q]).reshape(H // T, T, W // T, T).mean((1, 3)); d = {t: tiles(t, t - 1) for t in F if t - 1 in F}; out = []
    for t in sorted(d):
        near = [d[j] for j in (t - 3, t - 2, t - 1, t + 1, t + 2, t + 3) if j in d]
        if len(near) < 6: continue
        most = np.max(near, 0); lasts = np.minimum(tiles(t + 2, t - 3), tiles(t + 3, t - 2)); s = np.where((d[t] > 1.2) & (d[t] > 2.5 * most) & (lasts > .7 * d[t]), d[t] / (most + .25), 0); n = int((s > 0).sum())
        if n: y, x = np.unravel_index(s.argmax(), s.shape); k = w / W * T; out.append((n * float(s[y, x] * d[t][y, x]) ** .5, f'[frame {t} {t / 24:.2f} s  {d[t][y, x]:.1f} against {most[y, x]:.1f}  {n} tiles, first at {int(x * k)},{int(y * k)}]'))
    return name, sorted(out, reverse=True)
if __name__ == '__main__':
    with Pool(3) as p:
        for (k, name), o in p.imap_unordered(shot, sorted(P.items(), key=lambda z: -len(z[1]))): print(f'{k:2d} {name:10s} {len(o):3d} places  ' + '  '.join(x[1] for x in o[:9]), flush=True)
