"""渲染若干静帧：python3 still.py V|H t1,t2,... 输出目录 [缩放] [影片模块，默认 show]"""
import importlib
import os
import sys
import time
from multiprocessing import Pool

from PIL import Image


def job(a):
    size, ts, out, mod = a
    F = importlib.import_module(mod).Film(*size)
    r = []
    for t in ts:
        s = time.time()
        im = F.render(t)
        r.append((t, time.time() - s))
        Image.fromarray(im).save(f"{out}/{'V' if size[1] > size[0] else 'H'}_{t:06.2f}.png")
    return r


if __name__ == "__main__":
    o, ts, out = sys.argv[1], [float(x) for x in sys.argv[2].split(",")], sys.argv[3]
    k = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    mod = sys.argv[5] if len(sys.argv) > 5 else "show"
    size = (1080, 1920) if o == "V" else (1920, 1080)
    size = tuple(int(round(q * k / 2)) * 2 for q in size)
    os.makedirs(out, exist_ok=True)
    import engine
    engine._lib()
    n = min(4, len(ts))
    with Pool(n) as p:
        for r in p.map(job, [(size, ts[i::n], out, mod) for i in range(n)]):
            print("  ".join(f"t={t:.2f} {d:.2f}s" for t, d in r))
