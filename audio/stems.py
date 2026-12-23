"""渲染总谱各声部为分轨缓存（按内容哈希，只重算改动过的声部）。python3 stems.py [声部...]"""
import sys, os, hashlib, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
CACHE = os.environ.get('STEMS', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', 'stems')); os.makedirs(CACHE, exist_ok=True)
import score as S
def key(p): return hashlib.md5(repr((p.name, p.bank, p.prog, p.takes, p.det, p.late, p.pan, p.width, p.expr, p.vel, p.lead, p.gate, sorted(p.n), sorted(p.cc))).encode()).hexdigest()[:10]
def path(k): return os.path.join(CACHE, f'{k}-{key(S.P[k])}.npy')
def one(k):
    f = path(k)
    if not os.path.exists(f):
        for o in os.listdir(CACHE):
            if o.startswith(k + '-'): os.remove(os.path.join(CACHE, o))
        np.save(f, S.P[k].render())
    return k
def ensure(names=None, jobs=4):
    L = [k for k in (names or S.P) if S.P[k].n and not os.path.exists(path(k))]
    if L:
        with ProcessPoolExecutor(jobs) as ex: list(ex.map(one, sorted(L, key=lambda k: -S.P[k].takes * len(S.P[k].n))))
    return L
def load(k): x = np.load(path(k)) if S.P[k].n else S.buf(); return x if len(x) >= S.N else np.concatenate([x, np.zeros((S.N - len(x), 2), np.float32)])
if __name__ == '__main__':
    t = time.time(); L = ensure(sys.argv[1:] or None); print('渲染', len(L), '个声部', round(time.time() - t, 1), 's')
    for k in S.P:
        if S.P[k].n: x = load(k); r = [np.sqrt((x[int(a / 24 * 48000):int(b / 24 * 48000)] ** 2).mean()) for a, b in ((0, 160), (280, 480), (500, 700), (860, 1020), (1100, 1200), (1360, 1440), (1440, 1760), (1760, 2000), (2100, 2160), (2160, 2250), (2310, 2400), (2490, 2560))]; print(k.ljust(5), 'pk %5.1f' % (20 * np.log10(np.abs(x).max() + 1e-9)), ' '.join('%5.0f' % (20 * np.log10(v + 1e-6)) if v > 1e-5 else '    .' for v in r))
