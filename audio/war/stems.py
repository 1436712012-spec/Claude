"""把总谱渲成分轨：乐团走 SF2（按内容哈希缓存），乐队与芯片音源走 band.py。python3 stems.py"""
import hashlib, inspect, time
from concurrent.futures import ProcessPoolExecutor
import band, score as S
from dsp import *
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'out', 'war', 'stems'); os.makedirs(DIR, exist_ok=True)
SYN = dict(gtr=S.GT, bass=S.BS, drum=S.DR, chip=S.CP, crt=S.CT, lead=S.LD, pluck=S.PL); SRC = hashlib.md5(open(band.__file__, 'rb').read()).hexdigest()
def key(k): p = S.P.get(k); return hashlib.md5(repr((p.bank, p.prog, p.takes, p.det, p.late, p.pan, p.width, p.expr, p.vel, p.lead, p.gate, sorted(p.n), sorted(p.cc)) if p else (SYN[k].n, SRC)).encode()).hexdigest()[:10]
names = lambda: [k for k in S.P if S.P[k].n] + list(SYN)
path = lambda k: os.path.join(DIR, f'{k}-{key(k)}.npz' if k == 'drum' else f'{k}-{key(k)}.npy')
def one(k):
    t = time.time(); f = path(k); [os.remove(os.path.join(DIR, o)) for o in os.listdir(DIR) if o.startswith(k + '-')]; x = (S.P.get(k) or SYN[k]).render(); np.savez(f, **x) if k == 'drum' else np.save(f, x); return k, time.time() - t
def ensure(jobs=4):
    L = [k for k in names() if not os.path.exists(path(k))]
    with ProcessPoolExecutor(jobs) as ex: return list(ex.map(one, sorted(L, key=lambda k: -(len((S.P.get(k) or SYN[k]).n) * (getattr(S.P.get(k), 'takes', 6))))))
if __name__ == '__main__': t = time.time(); r = ensure(); print('渲染', len(r), '轨', round(time.time() - t, 1), 's；最慢', sorted(r, key=lambda x: -x[1])[:3])
