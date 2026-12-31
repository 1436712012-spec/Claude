#!/usr/bin/env python3
"""Render every cut of the film in small resumable pieces.

  render_all.py <film binary> <cuts.txt> <out dir> [workers] [size] [cut,cut,...]      size: 1920 is the wide film, 1080x1920 the upright one

A finished piece is never rendered twice: stop and start as often as you like.
Pieces are named <cut>_<shot>_<first>_<count>.mkv ; the piece being written ends in .part.mkv
"""
import os, sys, subprocess, threading, time, queue
film, cuts, out = sys.argv[1:4]
workers = int(sys.argv[4]) if len(sys.argv) > 4 else 4
W = sys.argv[5] if len(sys.argv) > 5 else '1920'
only = [int(x) for x in sys.argv[6].split(',')] if len(sys.argv) > 6 else None
os.makedirs(out, exist_ok=True)
SLOW = {'typing', 'napkin', 'beans', 'burrow', 'balls', 'rain', 'pivot', 'butterfly', 'box'}
LAST = ['attractor', 'title']                         # most likely to be touched again: rendered at the end
jobs = []
for line in open(cuts):
    f = line.split()
    if len(f) < 4 or f[0].startswith('#'): continue
    k, shot, n = int(f[0]), f[1], int(f[3])
    if only is not None and k not in only: continue
    step = 24 if shot in SLOW else 48
    for a in range(0, n, step):
        m = min(step, n - a)
        jobs.append((LAST.index(shot) + 1 if shot in LAST else 0, 0 if shot in SLOW else 1, k, a, m, shot))
jobs.sort()
Q = queue.Queue(); [Q.put(j) for j in jobs]
total = sum(j[4] for j in jobs); done = [0]; t0 = time.time(); fresh = [0]; lock = threading.Lock()
env = dict(os.environ, OMP_NUM_THREADS='1')
def work():
    while True:
        try: _, _, k, a, m, shot = Q.get_nowait()
        except queue.Empty: return
        fn = f'{out}/{k:02d}_{shot}_{a:04d}_{m:03d}.mkv'; t = time.time(); skip = os.path.exists(fn)
        if not skip:
            r = subprocess.run([film, cuts, str(k), str(a), str(m), W, fn], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
            if r.returncode or not os.path.exists(fn): print(f'FAILED {fn}\n{r.stdout.decode(errors="replace")[-800:]}', flush=True); continue
        with lock:
            done[0] += m; fresh[0] += 0 if skip else m
            if not skip:
                el = time.time() - t0; print(f'{time.strftime("%H:%M:%S")} {os.path.basename(fn)} {(time.time()-t)/m:.2f} s/frame  {done[0]}/{total} frames  {el/60:.1f} min', flush=True)
T = [threading.Thread(target=work) for _ in range(workers)]
[t.start() for t in T]; [t.join() for t in T]
print(f'finished {done[0]}/{total} frames in {(time.time()-t0)/60:.1f} min', flush=True)
