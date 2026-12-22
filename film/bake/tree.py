"""Scene 6: a flowering tree on the pillar. Branches by space colonisation, girth by the pipe model.

Grains hold (node, position on the branch) or (flower, position on the petal) instead of coordinates, so the renderer
can grow the tree: whatever has not grown yet waits, packed in the nearest growing tip.
"""
import os, subprocess, sys, time
import numpy as np
from scipy.spatial import cKDTree
from common import N, save, path
from noise2 import perlin

rng = np.random.default_rng(77); t0 = time.time()
BRANCH, FLOWER, PETAL, MOTE = 14, 15, 16, 17
SCALE = .86
ROOT = np.load(path("rock_top.npy")).astype(np.float64) - [0, .015, 0]
EXE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "build", "tongchen")
LAST_CAMS = np.array([l.split() for l in subprocess.check_output([EXE, "--path", "52.6:64:0.6"], text=True).splitlines()], np.float32)

# ---- skeleton -------------------------------------------------------------------------------
trunk = np.array([(0, 0, 0), (-.045, .07, .01), (-.085, .15, .015), (-.075, .235, .0), (-.02, .31, -.01), (.045, .375, -.005), (.085, .45, .01)])
d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(trunk, axis=0), axis=1))]; q = np.arange(0, d[-1], .013)
from scipy.interpolate import CubicSpline
pos = [p for p in CubicSpline(d, trunk)(q)]; par = [-1] + list(range(len(q) - 1)); nt = len(pos)
def limb(start, pts):                                               # hand-placed limbs give the tree its gesture
    base = pos[start]; P_ = np.vstack([base, base + np.array(pts)]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]; last = start
    for p in CubicSpline(d, P_)(np.arange(.013, d[-1], .013)): pos.append(p); par.append(last); last = len(pos) - 1
limb(int(nt * .52), [(-.12, .06, .03), (-.25, .16, .02), (-.36, .20, -.02)])
limb(int(nt * .70), [(-.05, .12, -.08), (-.10, .26, -.12)])
limb(nt - 4, [(.13, .10, .03), (.30, .15, .05), (.46, .13, .02), (.62, .05, -.01)])
limb(nt - 2, [(-.02, .13, .02), (-.05, .28, .0)])
limb(int(nt * .86), [(.10, .02, .10), (.20, .08, .17)])
pads = [(-.43, .60, .0, .27, .12, .22, 1.0), (-.10, .93, .0, .33, .15, .25, 1.35), (.30, .84, .05, .28, .13, .22, 1.0), (.62, .62, .0, .26, .10, .19, .9), (-.18, .66, -.20, .20, .09, .14, .5), (.27, .60, .20, .20, .08, .13, .5),
        (.90, .47, -.01, .13, .055, .11, .3), (-.72, .50, .02, .13, .06, .11, .3)]
pts = []
for (x, y, z, a, b, c, w) in pads:
    n = int(2300 * w); v = rng.standard_normal((n, 3)); v /= np.linalg.norm(v, axis=1)[:, None]; v *= (rng.random(n)**.42)[:, None]; v[:, 1] = np.where(v[:, 1] < 0, v[:, 1] * .55, v[:, 1]); pts.append(v * [a, b, c] + [x, y, z])
pts = np.vstack(pts); pts = pts + .02 * rng.standard_normal(pts.shape)
pos = np.array(pos); par = np.array(par); STEP, KILL = .0125, .021
first = pos.shape[0]; dirv = np.zeros_like(pos)
for it in range(260):
    tr = cKDTree(pos); dist, near = tr.query(pts, distance_upper_bound=.30 if it < 40 else .16); ok = np.isfinite(dist)
    if not ok.any(): break
    v = pts[ok] - pos[near[ok]]; v /= np.linalg.norm(v, axis=1)[:, None]; s = np.zeros_like(pos); np.add.at(s, near[ok], v); c = np.bincount(near[ok], minlength=len(pos))
    who = np.where(c > 0)[0]; l = np.linalg.norm(s[who], axis=1); who = who[l > 1e-3]; u = s[who] / np.linalg.norm(s[who], axis=1)[:, None] + .34 * rng.standard_normal((len(who), 3)) + [0, .05, 0]
    u /= np.linalg.norm(u, axis=1)[:, None]; new = pos[who] + STEP * u
    d2, _ = tr.query(new); keep = d2 > STEP * .55; new, who = new[keep], who[keep]
    if not len(new): break
    pos = np.vstack([pos, new]); par = np.r_[par, who]
    dd, _ = cKDTree(new).query(pts); pts = pts[dd > KILL]
    if len(pts) < 20: break
M = len(pos)
# surface roots gripping the stone
for a in (0.2, 1.3, 2.4, 3.3, 4.3, 5.4):
    last = 0; L = rng.uniform(.16, .34); w = rng.uniform(-1, 1)
    for s_ in np.arange(.013, L, .013):
        an = a + w * s_ * 2.2 + .35 * np.sin(s_ * 28 + a); pos = np.vstack([pos, [[np.cos(an) * s_, .012 - .055 * (s_ / .1) - .35 * max(0, s_ - .16), np.sin(an) * s_]]]); par = np.r_[par, last]; last = len(pos) - 1
M2 = len(pos); order = np.arange(M2)
kids = np.bincount(par[1:], minlength=M2); rad = np.zeros(M2); E = 2.35; acc = np.where(kids == 0, .0011**E, 0.)
for i in range(M2 - 1, 0, -1): acc[par[i]] += acc[i] if i < M else 0
rad = np.maximum(acc, 1e-30)**(1 / E); rad[M:] = [.020 * max(.12, 1 - .055 * j) for j in np.concatenate([np.arange(n) for n in np.unique(np.cumsum(par[M:] == 0), return_counts=True)[1]])]
rad = np.minimum(rad, .060)
for _ in range(3):                                                    # relax the kinks out of the wood
    ch = np.zeros_like(pos); cnt = np.zeros(M2); np.add.at(ch, par[1:], pos[1:]); np.add.at(cnt, par[1:], 1); m = (cnt > 0) & (par >= 0); pos[m] = .5 * pos[m] + .25 * pos[par[m]] + .25 * ch[m] / cnt[m][:, None]
arc = np.zeros(M2)
for i in range(1, M2): arc[i] = arc[par[i]] + np.linalg.norm(pos[i] - pos[par[i]])
print("skeleton: %d nodes, height %.2f, width %.2f, longest path %.2f, girth %.3f  %.0fs" % (M2, pos[:, 1].max(), np.ptp(pos[:, 0]), arc.max(), rad[1], time.time() - t0), flush=True)

# ---- flowers --------------------------------------------------------------------------------
thin = np.where((rad[:M] < .0062) & (pos[:M, 1] > .30))[0]; KF = 8600
w = np.where(kids[thin] == 0, 3.2, 1.0) * np.clip(.55 + 1.3 * perlin(pos[thin, 0] * 5 + 7, pos[thin, 1] * 7 + pos[thin, 2] * 5, 9), .06, 2); at = rng.choice(thin, KF, p=w / w.sum())
ax = rng.standard_normal((KF, 3)); seg = pos[at] - pos[par[at]]; seg /= np.linalg.norm(seg, axis=1)[:, None] + 1e-9; ax -= (ax * seg).sum(1)[:, None] * seg * .8; ax += [0, .45, -.55]; ax /= np.linalg.norm(ax, axis=1)[:, None]
size = rng.uniform(.0165, .0265, KF) * (1 - .30 * (rng.random(KF) < .2)); wait = rng.random(KF)
tint = np.clip(.5 + .9 * perlin(pos[at, 0] * 3.1, pos[at, 1] * 3.3 + pos[at, 2] * 2, 14) + rng.normal(0, .16, KF), 0, 1)

# ---- which grains can become a tree: land and water the camera has left behind ---------------
T5 = np.fromfile(path("mt_k.u8"), np.uint8); a5 = np.fromfile(path("mt_a.f32"), np.float32).reshape(3, N); n5 = np.fromfile(path("mt_n.u8"), np.uint8).reshape(3, N); c5 = np.fromfile(path("mt_c.u8"), np.uint8).reshape(3, N); s5 = np.fromfile(path("mt_s.f32"), np.float32)
land = np.isin(T5, (9, 10, 12, 11)); X, Y, Z = a5[0], a5[1], a5[2]; sea = T5 == 0
zz = np.where(sea, a5[1], Z); yy = np.where(sea, 0, np.where(T5 == 11, .2, Y)); seen = np.zeros(N, bool)
for q in LAST_CAMS:
    dx, dy, dz = X - q[1], yy - q[2], zz - q[3]; w = dx * q[10] + dy * q[11] + dz * q[12]; seen |= (w > -.05) & (np.abs(dx * q[4] + dy * q[5] + dz * q[6]) < .72 * np.maximum(w, 0) + .20) & (np.abs(dx * q[7] + dy * q[8] + dz * q[9]) < .72 * np.maximum(w, 0) + .20)
free = np.where(land & ~seen | (sea & (rng.random(N) < .72)) | (T5 == 13))[0]; nf = len(free)               # little water is in view from the pillar: most of it may go
n_b, n_p, n_m = 1_500_000, 1_000_000, 160_000; n_f = nf - n_b - n_p - n_m; print("free grains", nf, "flower grains", n_f, "per flower", n_f // KF, flush=True)
A = np.zeros((3, nf), np.float32); Q = np.full((3, nf), 128, np.uint8); C = np.zeros((3, nf), np.uint8); S = np.zeros(nf, np.float32); T = np.zeros(nf, np.uint8)
def lin(c): return np.clip(np.sqrt(np.clip(c, 0, 1)) * 255, 0, 255)
# wood
ln = np.r_[0, np.linalg.norm(pos[1:] - pos[par[1:]], axis=1)]; wt = np.maximum(rad, .0018)**.75 * ln; cw = np.cumsum(wt); k = np.searchsorted(cw / cw[-1], (np.arange(n_b) + rng.random(n_b)) / n_b).clip(1, M2 - 1); an = rng.random(n_b) * 2 * np.pi
fr = rng.random(n_b); bark = perlin(an * 9 / (2 * np.pi), (arc[k] + fr * ln[k]) * 26, 5, px=9) * .6 + perlin(an * 26 / (2 * np.pi), (arc[k] + fr * ln[k]) * 60, 6, px=26) * .5
A[0, :n_b], A[1, :n_b], A[2, :n_b] = k, fr, an; Q[0, :n_b] = np.clip(128 + bark * 100, 0, 255); C[:, :n_b] = lin(np.array([.115, .066, .050])[:, None] * np.clip(1 + 1.1 * bark, .25, 2.2)); S[:n_b] = 2 * np.pi * rad[k] * ln[k] / (wt[k] / cw[-1] * n_b); T[:n_b] = BRANCH; i = n_b
# blossom: petals, stamens, calyx
f = np.arange(n_f) % KF; r = rng.random(n_f); part = np.select([r < .90, r < .975], [0, 1], 2); u = np.sqrt(rng.random(n_f)); v = rng.uniform(-1, 1, n_f); pet = rng.integers(0, 5, n_f)
u = np.where(part == 0, u, np.where(part == 1, rng.random(n_f)**.6, rng.random(n_f))); notch = (part == 0) & (u > 1 - .16 * np.exp(-(v / .22)**2)); u[notch] *= .8
A[0, i:i + n_f], A[1, i:i + n_f], A[2, i:i + n_f] = f, u, v; Q[0, i:i + n_f] = pet * 51; Q[1, i:i + n_f] = part; Q[2, i:i + n_f] = rng.integers(0, 256, n_f)
deep, pale, base = np.array([.86, .115, .250]), np.array([1.0, .66, .70]), np.array([.62, .035, .13]); tt = tint[f]
col = pale[:, None] * tt + deep[:, None] * (1 - tt); g = np.clip(1 - u / .42, 0, 1)**1.3; col = col * (1 - g) + base[:, None] * g; vein = .86 + .14 * np.cos(v * 17 + u * 3); col = col * vein
col = np.where(part == 1, np.array([1.0, .62, .16])[:, None], np.where(part == 2, np.array([.30, .05, .07])[:, None], col)); C[:, i:i + n_f] = lin(col); S[i:i + n_f] = KF / n_f; T[i:i + n_f] = FLOWER; i += n_f
# loose petals
KP = 7000; f = np.arange(n_p) % KP; A[0, i:i + n_p], A[1, i:i + n_p], A[2, i:i + n_p] = f, np.sqrt(rng.random(n_p)), rng.uniform(-1, 1, n_p); tt = rng.random(KP)[f]
C[:, i:i + n_p] = lin(pale[:, None] * tt + deep[:, None] * (1 - tt)); S[i:i + n_p] = KP / n_p; T[i:i + n_p] = PETAL; i += n_p
# motes of pollen
A[:, i:] = rng.random((3, n_m)); T[i:] = MOTE; C[:, i:] = lin(np.array([1, .72, .35]))[:, None]; S[i:] = 1; i += n_m; assert i == nf
# farther land feeds the later parts of the tree: release order follows the camera
zf = np.where(sea[free], rng.uniform(4, 12.5, nf), Z[free]); rank = np.argsort(zf, kind="stable"); late = np.where(T == BRANCH, arc[np.where(T == BRANCH, A[0], 0).astype(int)] * .5, .55 + .45 * rng.random(nf)); dst = np.argsort(late, kind="stable")
A2, Q2, C2, S2, T2 = A[:, dst], Q[:, dst], C[:, dst], S[dst], T[dst]; inv = free[rank]
oa, on_, oc, os_, ot = a5.copy(), n5.copy(), c5.copy(), s5.copy(), T5.copy(); oa[:, inv], on_[:, inv], oc[:, inv], os_[inv], ot[inv] = A2, Q2, C2, S2, T2
save("tr_a.f32", oa); save("tr_n.u8", on_); save("tr_c.u8", oc); save("tr_s.f32", os_); save("tr_k.u8", ot)
world = pos * SCALE + ROOT; rad = rad * SCALE; size = size * (.5 + .5 * SCALE); save("tr_nodes.f32", np.c_[world, rad, arc / arc[:M].max(), par].astype(np.float32)); save("tr_flowers.f32", np.c_[at, ax, size, wait, tint, rng.random(KF)].astype(np.float32))
print("done %.0fs" % (time.time() - t0))
