"""Render farm for one small machine.

  farm.py add <shot> [K] [chunk]   freeze the code for that shot and queue its frames
  farm.py run [workers]            niced workers; they poll for new jobs until queue/STOP appears.
                                   One farm at a time: whatever a dead farm left half done is queued again
  farm.py status
"""
import os, sys, glob, shutil, subprocess, time
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, HERE)
from kino.film import LEN
R = os.environ.get('RENDER', '/tmp/claude-0/s/328614251981/scratchpad/render'); Q = f'{R}/queue'; os.makedirs(Q, exist_ok=True)


def add(shot, K=6, chunk=48):
    snap = f'{R}/snap/{shot}'; shutil.rmtree(snap, ignore_errors=True); os.makedirs(snap)
    for d in ('kino', 'shots'): shutil.copytree(f'{HERE}/{d}', f'{snap}/{d}', ignore=shutil.ignore_patterns('__pycache__'))
    for f in glob.glob(f'{Q}/*__{shot}__*'):
        if not f.endswith('.run'): os.remove(f)
    for f in glob.glob(f'{R}/neg/{shot}/*'): os.remove(f)
    n = LEN[shot]; pr = f'{int(time.time()) % 100000:05d}'
    for a in range(0, n, chunk): open(f'{Q}/{pr}__{shot}__{a:05d}_{min(n, a + chunk):05d}_{K}.job', 'w').close()
    print(shot, n, 'frames queued')


def claim():
    for f in sorted(glob.glob(f'{Q}/*.job')):
        try: os.rename(f, f[:-4] + '.run'); return f[:-4]
        except FileNotFoundError: pass


def worker():
    while not os.path.exists(f'{Q}/STOP'):
        j = claim()
        if not j: time.sleep(3); continue
        _, shot, r = os.path.basename(j).split('__'); a, b, K = r.split('_'); t = time.time()
        with open(f'{j}.log', 'w') as lg: rc = subprocess.call(['nice', '-n', '15', sys.executable, '-m', 'kino.shot', 'neg', shot, str(int(a)), str(int(b)), K], cwd=f'{R}/snap/{shot}', stdout=lg, stderr=subprocess.STDOUT, env={**os.environ, 'LP_NUM_THREADS': '1', 'OMP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'})
        crash = rc < 0 and time.time() - t < 30                                             # killed at once: the machine is at fault, not the shot
        if os.path.exists(f'{j}.run'): os.rename(f'{j}.run', f'{j}.' + ('done' if rc == 0 else 'job' if crash else 'fail'))
        print(f'{shot} {int(a)}-{int(b)} rc={rc} {time.time() - t:.0f}s', flush=True)
        if crash: print('this worker stops: see', f'{j}.log', flush=True); return


def status():
    d = {}
    for f in glob.glob(f'{Q}/*.*'):
        x = f.rsplit('.', 1)[1]
        if x in ('job', 'run', 'done', 'fail'): s = os.path.basename(f).split('__')[1]; d.setdefault(s, {}).setdefault(x, 0); a, b, _ = os.path.basename(f).rsplit('.', 1)[0].split('__')[2].split('_'); d[s][x] += int(b) - int(a)
    left = sum(v.get('job', 0) + v.get('run', 0) for v in d.values()); print('\n'.join(f'{s:14s} {v}' for s, v in sorted(d.items()))); print('frames left', left)


if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'add': add(a[2], *(int(x) for x in a[3:]))
    elif a[1] == 'run':
        import threading, fcntl
        lock = open(f'{Q}/lock', 'w'); fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)      # raises if another farm is alive
        for f in glob.glob(f'{Q}/*.run'): os.rename(f, f[:-4] + '.job'); print('again', os.path.basename(f), flush=True)
        T = [threading.Thread(target=worker) for _ in range(int(a[2]) if len(a) > 2 else 4)]; [t.start() for t in T]; [t.join() for t in T]
    else: status()
