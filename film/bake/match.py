"""Pair the grains of two consecutive scenes along a near-optimal transport map, then reorder scene B's files.

python match.py A_scene B_scene time  file:kind [file:kind ...]     kind = f (float32 x k), b (uint8 x k), h (uint16 x k)
"""
import ctypes, os, subprocess, sys, time
import numpy as np
from common import K, N, HERE, ip, match, path, save

a, b, t = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
exe = os.path.join(HERE, "..", "..", "build", "tongchen")
P = []
for k in (a, b):
    f = path(f"view{k}.tmp"); subprocess.check_call([exe, "--solo", str(k), "--still", t, "--dump", f])
    P.append(np.fromfile(f, np.float32).reshape(3, N)); os.remove(f)
for p in P: np.clip(p, -40, 40, out=p)
t0 = time.time(); m = match(list(P[0]), list(P[1]), iters=20)
d = lambda i: np.sqrt(((P[0] - P[1][:, i]) ** 2).sum(0)).mean()
print(f"mean travel: random {d(np.random.default_rng(0).permutation(N)):.3f}  matched {d(m):.3f}  ({time.time() - t0:.0f}s)")
for spec in sys.argv[4:]:
    f, kind = spec.split(":"); dt = {"f": np.float32, "b": np.uint8, "h": np.uint16}[kind]
    x = np.fromfile(path(f), dt).reshape(-1, N); o = np.empty_like(x)
    fn = {"f": K.permute4, "b": K.permute1, "h": K.permute2}[kind]
    for r in range(len(x)): fn(x[r].ctypes.data_as(ctypes.c_void_p), ip(m), ctypes.c_int64(N), o[r].ctypes.data_as(ctypes.c_void_p))
    save(f, o)
