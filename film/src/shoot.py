"""统一出片：vpy shoot.py S05 [a:b] → cache/final/S05/%05d.png（全片帧号）。时间线在 cut.py。"""
import sys, os, importlib, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'engine')]
import cut, look
def run(name, a=None, b=None, step=1):
    sh = cut.SHOT[name]; m = importlib.import_module(sh.mod); d = os.path.join(HERE, '..', 'cache', os.environ.get('FIN', 'final'), name); os.makedirs(d, exist_ok=True); f0, f1 = round(sh.t0 * 24), round(sh.t1 * 24); q = time.time(); n = 0
    for f in range(f0 if a is None else max(a, f0), f1 if b is None else min(b, f1), step):
        p = f'{d}/{f:05d}.png'
        if os.path.exists(p): continue
        im = m.still((f - f0) / 24 + sh.off, f, **sh.kw); look.save(p[:-4] + '_.png', im); os.replace(p[:-4] + '_.png', p); n += 1
        if n % 24 == 0: print(name, f, round((time.time() - q) / n, 2), 's/帧', flush=True)
    print(name, '完成', n, '帧', round(time.time() - q), 's', flush=True)
if __name__ == '__main__':
    r = [int(x) for x in sys.argv[2].split(':')] if len(sys.argv) > 2 else []; run(sys.argv[1], *r)
