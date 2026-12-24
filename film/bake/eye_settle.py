"""Run after eye_match.py. The surfaces of the eye are sown on a regular lattice, which shows as woven cloth in 4K.
Skin: every grain moves at random inside its own cell and becomes pores. White of the eye: the grains are shaken loose, then
push their nearest neighbours away until they lie evenly without a direction, so the surface is smooth and the veins stay clear."""
import numpy as np, time
from scipy.spatial import cKDTree
from common import N, path, save

t0 = time.time(); rng = np.random.default_rng(17); A = np.fromfile(path("eye_a.f32"), np.float32).reshape(3, N); S = np.fromfile(path("eye_s.f32"), np.float32); T = np.fromfile(path("eye_k.u8"), np.uint8)
SCLERA, UPPER, LOWER = 1, 2, 3
for kind in (SCLERA, UPPER, LOWER):
    m = np.where(T == kind)[0]; g = rng.uniform(-1, 1, (2, len(m))) * np.sqrt(S[m]) * .9; A[0, m] += g[0].astype("f4"); A[1, m] = np.maximum(A[1, m] + g[1].astype("f4"), -9. if kind == SCLERA else 0.)          # nothing crosses the edge of a lid
m = np.where(T == SCLERA)[0]; p = A[:2, m].T.astype("f8"); h = np.sqrt(2 * 1.12 / len(m))
for _ in range(14):
    d, i = cKDTree(p).query(p, k=9, workers=-1); v = p[:, None] - p[i[:, 1:]]; w = np.clip(1 - d[:, 1:] / (1.5 * h), 0, None) / np.maximum(d[:, 1:], 1e-9); p += .42 * h * (v * w[..., None]).sum(1)
A[0, m], A[1, m] = p[:, 0].clip(-1, 1), p[:, 1].clip(-.56, .56); save("eye_a.f32", A)
print("eye settled %.0fs; nearest neighbour %.2f of the spacing, spread %.3f" % (time.time() - t0, (d[:, 1] / h).mean(), (d[:, 1] / h).std()))
