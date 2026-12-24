"""Spiral galaxy: four density maps in log-spiral coordinates, sampled into 2^24 grains."""
import numpy as np, sys
from common import N, save, path
from noise2 import fbm, ridged, sample_image

rng = np.random.default_rng(11)
R = 1.75; n = 4096
g = (np.arange(n, dtype=np.float32) + 0.5) / n * 2 * R - R
X, Z = np.meshgrid(g, g)
r = np.sqrt(X * X + Z * Z) + 1e-4; th = np.arctan2(Z, X)
pitch = np.tan(np.radians(17.5))
# spiral phase, gently perturbed so the arms wander like real ones
wob = 0.35 * fbm(X * 1.3 + 7, Z * 1.3, 3, 3)
ph = th - np.log(r / 0.2) / pitch + wob
turns = ph / (2 * np.pi)
lr = np.log(r / 0.2)
# noise stretched along the arms; periodic in the phase direction
U = turns - np.floor(turns)
fil = ridged(U * 14, lr * 2.6, 21, 5, 0.55, px=14)
clump = fbm(U * 26, lr * 9, 33, 5, 0.6, px=26)
fine = fbm(X * 22, Z * 22, 44, 4, 0.55)

def arm(phase, width, m=2):
    d = np.cos(m * (ph - phase)); return np.exp((d - 1) / width)
fall = lambda h: np.exp(-r / h)
edge = 1 / (1 + np.exp((r - 1.42 - 0.12 * clump) / 0.06))
inner = 1 / (1 + np.exp(-(r - 0.17) / 0.03))
A2 = arm(0, 0.26); A2b = arm(np.pi / 2 + 0.35, 0.16) * 0.38       # two grand arms, two faint ones
old = fall(0.36) * (0.55 + 0.75 * A2) * edge + 0.02 * fall(0.7) * edge
young = fall(0.66) * inner * edge * (A2**1.3 + A2b) * np.clip(0.18 + 1.35 * (fil - 0.42) + 0.75 * clump, 0.012, None)**1.7
spur = fall(0.60) * inner * edge * np.clip(ridged(U * 34, lr * 3.1 + U * 6, 55, 4, 0.5, px=34) - 0.62, 0, None)**1.5 * (0.25 + 0.75 * arm(-0.45, 0.6))
young = young + 0.55 * spur
lane = arm(0.235, 0.075) * inner * edge * fall(0.95) * np.clip(0.45 + 1.4 * (ridged(U * 18, lr * 4.4, 66, 5, 0.6, px=18) - 0.45), 0.02, None)
lane = lane + 0.55 * inner * edge * fall(0.55) * np.clip(ridged(U * 40, lr * 5.0 - U * 9, 71, 4, 0.55, px=40) - 0.66, 0, None) * 1.8
dk = np.clip(lane / np.percentile(lane[r < 1.3], 99), 0, 1)

nb, no, nd, nh, nf = 1_900_000, 4_600_000, 1_300_000, 900_000, 420_000
ny = N - nb - no - nd - nh - nf
P = np.empty((3, N), np.float32); C = np.empty((3, N), np.float32); sig = np.zeros(N, np.uint8)
def put(s, e, x, y, z, c):
    P[0, s:e] = x; P[1, s:e] = y; P[2, s:e] = z
    for k in range(3): C[k, s:e] = c[k]
def smp(img, m):
    x, y = sample_image(img, m, rng); return x * 2 * R - R, y * 2 * R - R
def look(img, x, z):
    return img[np.clip(((z + R) / (2 * R) * n).astype(int), 0, n - 1), np.clip(((x + R) / (2 * R) * n).astype(int), 0, n - 1)]
i = 0
# bulge: old gold stars
rr = 0.115 * rng.random(nb, np.float32)**0.5 / np.sqrt(1.03 - rng.random(nb, np.float32)); rr = np.minimum(rr, 0.55)
d = rng.standard_normal((3, nb), np.float32); d /= np.linalg.norm(d, axis=0)
w = np.exp(-rr * 5)
put(i, i + nb, d[0] * rr, d[1] * rr * 0.62, d[2] * rr, [0.95 + 0 * w, 0.60 + 0.16 * w, 0.27 + 0.27 * w]); C[:, i:i + nb] *= 0.75; i += nb
# old disc
x, z = smp(old, no); q = np.hypot(x, z); t = np.clip(q / 0.9, 0, 1); dd = 1 - 0.78 * look(dk, x, z)
put(i, i + no, x, rng.laplace(0, 0.013, no).astype(np.float32) * (1 + q), z, [(1.0 - 0.45 * t) * dd, (0.66 - 0.12 * t) * dd, (0.36 + 0.42 * t) * dd]); C[:, i:i + no] *= 0.62; i += no
# young stars: blue-white associations
x, z = smp(young, ny); q = np.hypot(x, z); dd = 1 - 0.85 * look(dk, x, z); h = 0.5 + 0.5 * np.tanh(look(fine, x, z) * 3).astype(np.float32); t = np.clip(q / 1.3, 0, 1)
put(i, i + ny, x, rng.normal(0, 0.0075, ny).astype(np.float32), z, [(0.33 + 0.20 * h - 0.10 * t) * dd, (0.55 + 0.12 * h - 0.05 * t) * dd, 1.0 * dd]); C[:, i:i + ny] *= 0.95; i += ny
# glowing hydrogen: compact rose knots strung along the arms
k = 2600; kx, kz = smp(np.clip(young, 0, None)**1.35 * (A2**2 + 0.1), k)
sz = 0.0035 * np.exp(0.75 * rng.standard_normal(k)); wt = sz**1.6; own = rng.choice(k, nh, p=wt / wt.sum())
j = rng.standard_normal((3, nh), np.float32); j *= rng.random(nh, np.float32)**0.35 / np.maximum(1e-6, np.linalg.norm(j, axis=0)); j *= (1 + 0.5 * rng.standard_normal(nh, np.float32) * 0.6)
s = sz[own].astype(np.float32)
put(i, i + nh, kx[own] + j[0] * s * 1.6, j[1] * s, kz[own] + j[2] * s * 1.6, [1.0, 0.22, 0.42]); C[:, i:i + nh] *= 1.7; i += nh
# dust: gives no light, only takes it
x, z = smp(lane, nd); put(i, i + nd, x, rng.normal(0, 0.006, nd).astype(np.float32), z, [0.030, 0.014, 0.008]); sig[i:i + nd] = 255; i += nd
# scattered field stars far around the disc
d = rng.standard_normal((3, nf), np.float32); d /= np.linalg.norm(d, axis=0); rr = 2.0 + 9.0 * rng.random(nf, np.float32)**0.7
t = rng.random(nf, np.float32); put(i, i + nf, d[0] * rr, d[1] * rr, d[2] * rr, [0.55 + 0.45 * t, 0.62 + 0.15 * t, 1.0 - 0.5 * t]); C[:, i:] *= (0.12 + 3.2 * rng.random(nf, np.float32)**9) * (rr / 3)**2; i += nf
assert i == N
save("gal_p.f32", P); save("gal_c.u8", np.clip(C / 2 * 255, 0, 255).astype(np.uint8)); save("gal_s.u8", sig)
print("galaxy ok", P.min(1), P.max(1))
