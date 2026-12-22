"""Pair the grains of two consecutive scenes along a near-optimal transport map, then reorder scene B's files.

python match.py [--screen] [--free=indices.i32] A_scene B_scene time[,timeB]  file:kind [file:kind ...]     kind = f (float32 x k), b (uint8 x k), h (uint16 x k)
"""
import ctypes, os, subprocess, sys, time
import numpy as np
from common import K, N, HERE, ip, match, path, save

screen = "--screen" in sys.argv; free = [x[7:] for x in sys.argv if x.startswith("--free=")]; argv = [x for x in sys.argv if not x.startswith("--")]
a, b, t = int(argv[1]), int(argv[2]), (argv[3].split(",") * 2)[:2]
exe = os.path.join(HERE, "..", "..", "build", "tongchen")
P = []
for k, tk in ((a, t[0]), (b, t[1])):
    f = path(f"view{k}.tmp"); subprocess.check_call([exe, "--solo", str(k), "--still", tk, "--dump", f])
    P.append(np.fromfile(f, np.float32).reshape(3, N)); os.remove(f)
for p in P:
    if screen:                                       # shortest path as the audience sees it: image position plus log depth
        z = np.maximum(p[2], 0.08); p[0] = np.clip(p[0] / z, -3, 3); p[1] = np.clip(p[1] / z, -3, 3); p[2] = 0.30 * np.log(np.minimum(z, 60))
    else: np.clip(p, -40, 40, out=p)
t0 = time.time(); sub = np.fromfile(path(free[0]), np.int32) if free else slice(None)       # the rest stay where they are
P = [np.ascontiguousarray(p[:, sub]) for p in P]; mm = match(list(P[0]), list(P[1]), iters=20)
d = lambda i: np.sqrt(((P[0] - P[1][:, i]) ** 2).sum(0)).mean()
print(f"mean travel: random {d(np.random.default_rng(0).permutation(P[0].shape[1])):.3f}  matched {d(mm):.3f}  ({time.time() - t0:.0f}s)")
m = mm
if free: m = np.arange(N, dtype=np.int32); m[sub] = sub[mm]
assert np.array_equal(np.sort(m), np.arange(N))                       # a permutation: no grain lost, none added
for spec in argv[4:]:
    f, kind = spec.split(":"); dt = {"f": np.float32, "b": np.uint8, "h": np.uint16}[kind]
    x = np.fromfile(path(f), dt).reshape(-1, N); o = np.empty_like(x)
    fn = {"f": K.permute4, "b": K.permute1, "h": K.permute2}[kind]
    for r in range(len(x)): fn(x[r].ctypes.data_as(ctypes.c_void_p), ip(m), ctypes.c_int64(N), o[r].ctypes.data_as(ctypes.c_void_p))
    save(f, o)
