"""Scene 5: blue-green mountains rising out of the scene-4 sea.

Peaks are fluted cones whose ribs follow the hemp-fibre brush strokes of Song landscape painting.
Grains go only where some camera on the flight path can see them; a share sits exactly on gold contour and ridge lines.
Water, moon, stars and haze keep the grains they already have.
"""
import hashlib, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from common import N, save, path
from noise2 import perlin, fbm, ridged

rng = np.random.default_rng(31); t0 = time.time()
MOUNT, GOLD, MIST, PINE, CRANE = 9, 10, 11, 12, 13
ROCK = (0.30, 14.45, 2.42, .86)                                     # the lone pillar that will carry the tree
EXE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "build", "tongchen")
CAMS = np.array([l.split() for l in subprocess.check_output([EXE, "--path", "42.5:64:0.72"], text=True).splitlines()], np.float32)   # t, position, right, up, forward

# x, z, height, radius, steepness, seed
P = [(-3.3, 8.2, 3.5, 1.75, 3.1, 1), (-2.35, 9.7, 2.1, 1.0, 3.6, 2), (3.35, 9.6, 4.3, 1.9, 3.2, 3), (2.45, 11.4, 2.5, 1.0, 3.8, 4), (-3.1, 13.6, 4.9, 1.9, 3.0, 5), (-1.95, 12.6, 1.7, .8, 3.6, 6),
     (-1.9, 16.8, 3.4, 1.4, 3.2, 7), (4.3, 14.8, 5.6, 2.2, 3.0, 8), (2.7, 16.2, 3.1, 1.2, 3.5, 9), (-5.8, 18.5, 7.0, 3.0, 2.8, 10), (1.9, 20.5, 2.4, 1.5, 3.0, 11), (6.6, 21, 7.6, 3.2, 2.8, 12),
     (-3.4, 21.5, 4.2, 2.0, 3.0, 13), (3.9, 25, 4.6, 2.4, 2.8, 14), (-1.2, 25.5, 2.3, 1.7, 2.8, 15), (-7.5, 26, 7.5, 3.6, 2.6, 16), (1.1, 30, 2.2, 2.3, 2.6, 17), (-4.3, 30.5, 4.6, 2.9, 2.6, 18), (6.8, 31, 6.4, 3.6, 2.6, 19),
     (-1.35, 5.6, .62, .55, 3.2, 20), (1.5, 6.6, .85, .6, 3.4, 21), (-.95, 9.1, .75, .55, 3.4, 22), (1.35, 8.9, .6, .5, 3.4, 23), (-6.4, 11, 5.4, 2.4, 2.8, 24), (7.0, 12.5, 5.8, 2.6, 2.8, 25), (-5.4, 6.2, 3.4, 1.8, 3.0, 26), (5.6, 6.8, 3.8, 1.9, 3.0, 27),
     (-10.5, 16, 7.5, 3.4, 2.7, 28), (11, 18, 8, 3.6, 2.7, 29), (-12, 25, 8, 4, 2.6, 30), (12.5, 27, 8, 4, 2.6, 31), (0.05, 34, 2.6, 3, 2.5, 32), (-8.4, 34, 5.5, 3.6, 2.5, 33), (4.2, 35, 3.8, 3, 2.5, 34), (.95, 13.2, .8, .5, 3.6, 35), (-.75, 14.6, 1.1, .55, 3.6, 36), (1.35, 15.3, 1.7, .62, 3.8, 37)]

KEY = hashlib.md5(open(os.path.abspath(__file__)).read().split("# <relief>")[1].encode()).hexdigest(); CACHE = path("relief.npz")
# <relief>
P_KEY = str((ROCK, P))
if os.path.exists(CACHE) and str(np.load(CACHE)["key"]) == KEY + P_KEY:
    q = np.load(CACHE); H, Xg, Zg, rib_all, zr = (q[k] for k in ("H", "Xg", "Zg", "rib", "zr")); nv, nu = H.shape; print("height field from cache")
else:
    # perspective-shaped grid: fine near the flight path, coarse far away
    nu, nv = 3600, 6400
    u = np.linspace(-1.02, 1.02, nu, dtype=np.float32); v = np.linspace(0, 1, nv, dtype=np.float32)
    zz = 2.6 + 34 * (np.exp(v * 1.9) - 1) / (np.exp(1.9) - 1)
    U, Zg = np.meshgrid(u, zz.astype(np.float32))
    Xg = (U * np.abs(U)**0.18 * (4.2 + 0.36 * Zg)).astype(np.float32)
    Hh = np.zeros_like(Xg); K = 7.0; acc = np.full_like(Xg, np.exp(-0.42 * K))
    rib_all = np.zeros_like(Xg)
    wx = fbm(Xg * .8, Zg * .8, 101, 4); wz = fbm(Xg * .8 + 31, Zg * .8, 102, 4); wq = perlin(Xg * 1.6, Zg * 1.6, 103); zr = Zg[:, 0]
    def add(x0, z0, H, R, k, sd, flat=0):
        r0, r1_ = np.searchsorted(zr, (z0 - R * 2.6, z0 + R * 2.6))
        if r0 >= r1_: return
        lo = min(np.searchsorted(Xg[r], x0 - R * 2.6) for r in (r0, r1_ - 1)); hi = max(np.searchsorted(Xg[r], x0 + R * 2.6) for r in (r0, r1_ - 1))
        if lo >= hi: return
        m = np.s_[r0:r1_, lo:hi]
        dx = (Xg[m] - x0) / R + .30 * wx[m]; dz = (Zg[m] - z0) / R + .30 * wz[m]
        d = np.sqrt(dx * dx + dz * dz) + 1e-4; tt = (np.arctan2(dz, dx) / (2 * np.pi) + .030 * wq[m] + .035 * np.sin(d * 5 + sd)) % 1
        r1 = perlin(tt * 5, d * 1.1 + sd * 3, 200 + sd, px=5); r2 = ridged(tt * 9, d * 1.8 + sd, 230 + sd, 3, px=9) - .55; r3 = ridged(tt * 27, d * 3.4 + sd, 260 + sd, 3, px=27) - .55
        g = np.clip(d / .5, 0, 1); rib = -.40 * r1 - .40 * r2 - .15 * r3
        q = d * np.maximum(1 + rib * g * g * (3 - 2 * g), .25)
        f = 1 / (1 + (q / .62)**k)
        if flat: f = np.minimum(f, .86 + .05 * np.tanh((f - .86) * 6))
        s = np.clip((d - .8) / 1.3, 0, 1); h = H * f * (1 + .10 * r1) - .75 * s * s * (3 - 2 * s) - .035 * H
        acc[m] += np.exp(K * np.minimum(h, 11)); rib_all[m] = np.where(h > Hh[m], r2 + .6 * r3, rib_all[m]); Hh[m] = np.maximum(Hh[m], h)
    for (x0, z0, H0, R0, k0, sd) in P:
        add(x0, z0, H0, R0, k0, sd)
        for j in range(4 if H0 > 1.5 else 2):                                          # shoulders and side peaks
            an, di = rng.uniform(0, 2 * np.pi), rng.uniform(.55, 1.05); add(x0 + np.cos(an) * di * R0, z0 + np.sin(an) * di * R0, H0 * rng.uniform(.28, .74), R0 * rng.uniform(.34, .60), k0 * rng.uniform(.85, 1.25), 1000 + sd * 10 + j)
    add(*ROCK, 4.2, 50, 1)
    for an, di, hh, rr in ((2.6, .72, .56, .42), (4.4, .80, .40, .38), (.5, .85, .47, .40), (5.6, .62, .68, .36)): add(ROCK[0] + np.cos(an) * di * ROCK[3], ROCK[1] + np.sin(an) * di * ROCK[3], ROCK[2] * hh, ROCK[3] * rr, 3.6, 700 + int(an * 10))
    H = (np.log(acc) / K).astype(np.float32)
    H += .045 * (ridged(Xg * 2.6, Zg * 2.6, 300, 5, .55) - .5) * np.clip(H + .2, 0, 1.6)
    print("height field %.0fs" % (time.time() - t0), H.max(), flush=True)
    np.savez(CACHE, H=H, Xg=Xg, Zg=Zg, rib=rib_all, zr=zr, key=KEY + P_KEY)
# <relief>

def diff(a): return np.gradient(a, axis=1), np.gradient(a, axis=0)
xu = np.gradient(Xg, axis=1); xv = np.gradient(Xg, axis=0); zv = np.gradient(Zg, axis=0)
hu, hv = diff(H); hx = hu / xu; hz = (hv - hx * xv) / zv
ny = 1 / np.sqrt(1 + hx * hx + hz * hz); area = np.abs(xu * zv) / ny
import cv2
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
ao = np.exp(-np.clip(blur(H, 26) - H, 0, None) * 1.6) * np.exp(-np.clip(blur(H, 90) - H, 0, None) * .45)
lap = (blur(H, 2.2) - blur(H, 9)) / (0.0018 * Zg + 0.004); curv = np.clip(lap, 0, None); crease = np.clip(-lap, 0, 3)          # crests and creases

# importance: root mean square, over the flight, of the image area each patch covers. With n grains on a patch of image area w its noise
# goes as w / n for as long as it is in view, and the sum over patches is least when n follows sqrt(sum w^2)
W = np.zeros_like(H); F = 1.42; res = 900; low = []
def look(q):
    P_, R_, U_, D_ = q[1:4], q[4:7], q[7:10], q[10:13]; a, b = np.searchsorted(zr, (P_[2] - .1, P_[2] + 27)); s = np.s_[a:b]
    dx, dy, dz = Xg[s] - P_[0], H[s] - P_[1], Zg[s] - P_[2]; zc = dx * D_[0] + dy * D_[1] + dz * D_[2]; ok = (zc > .25) & (H[s] > -.03); iz = F / np.maximum(zc, .1)
    sx = (dx * R_[0] + dy * R_[1] + dz * R_[2]) * iz; sy = (dx * U_[0] + dy * U_[1] + dz * U_[2]) * iz; ok &= (np.abs(sx) < .95) & (np.abs(sy) < .95)
    ds = np.sqrt(dx * dx + dy * dy + dz * dz); low.append((float(q[0]), float(ds[H[s] > 0].min())))
    k = ((sy[ok] + .95) / 1.9 * res).astype(np.int32) * res + ((sx[ok] + .95) / 1.9 * res).astype(np.int32); zb = np.full(res * res, 1e9, np.float32); np.minimum.at(zb, k, zc[ok]); zb = cv2.erode(zb.reshape(res, res), np.ones((3, 3))).reshape(-1)
    nv_ = (hx[s][ok] * dx[ok] + hz[s][ok] * dz[ok] - dy[ok]) * ny[s][ok] / ds[ok]; vis = (zc[ok] < zb[k] * 1.03 + .02) & (nv_ > -.05)                 # n . (camera - p)
    w = np.zeros_like(dx); w[ok] = np.where(vis, area[s][ok] * np.maximum(nv_, .06) * iz[ok]**2, 0); np.minimum(w, 6e-5, out=w); return s, w
with ThreadPoolExecutor(4) as ex:
    for s, w in ex.map(look, CAMS): W[s] += w * w
W = np.sqrt(W / len(CAMS))
low.sort(); print("nearest rock along the flight:", " ".join("%.1fs:%.2f" % q for q in low[::2])); print("visibility %.0fs, seen %.1f%%" % (time.time() - t0, 100 * (W > 0).mean()), flush=True)

def draw(weight, n):
    c = np.cumsum(weight.reshape(-1).astype(np.float64)); tot = c[-1]; k = np.searchsorted(c / tot, (np.arange(n) + rng.random(n)) / n).clip(0, weight.size - 1)
    fx, fy = rng.random(n, np.float32) - .5, rng.random(n, np.float32) - .5
    return k, fx, fy, tot
def bil(a, k, fx, fy):
    y, x = k // nu, k % nu; X = np.clip(x + fx, 0, nu - 1.001); Y = np.clip(y + fy, 0, nv - 1.001); x0, y0 = X.astype(np.int32), Y.astype(np.int32); a1, b1 = X - x0, Y - y0
    return (a[y0, x0] * (1 - a1) + a[y0, x0 + 1] * a1) * (1 - b1) + (a[y0 + 1, x0] * (1 - a1) + a[y0 + 1, x0 + 1] * a1) * b1

# ---- which grains are free to become land ----
T4 = np.fromfile(path("sea_k.u8"), np.uint8); keep = np.isin(T4, (1, 6, 7, 8)); sea = T4 == 0
stay = sea & (rng.random(N) < .40); free = np.where(~(keep | stay))[0]; nf = len(free)
n_gold, n_mist, n_pine, n_crane = 1_500_000, 1_620_000, 420_000, 280_000; n_m = nf - n_gold - n_mist - n_pine - n_crane
print("free grains", nf, "rock", n_m, flush=True)
A = np.zeros((3, nf), np.float32); Q = np.full((3, nf), 128, np.uint8); C = np.zeros((3, nf), np.uint8); S = np.zeros(nf, np.float32); T = np.zeros(nf, np.uint8)

azur, mala, ochre, pale = np.array([.010, .135, .400]), np.array([.018, .270, .175]), np.array([.34, .150, .040]), np.array([.12, .42, .40])
strata = fbm(Xg * .5, H * 3.1 + Zg * .3, 77, 4)
def pigment(k, fx, fy, h):
    top = bil(blur(H, 60), k, fx, fy); s = bil(strata, k, fx, fy); r = bil(rib_all, k, fx, fy)
    e = np.clip(.62 * (h - .05) / 3.0 + .38 * (h - .05) / np.maximum(top + .3, .5) + .30 * s - .10, 0, 1)[None]
    c = ochre[:, None] * np.clip(1 - e / .20, 0, 1) + mala[:, None] * np.clip(np.minimum(e / .20, (.72 - e) / .34), 0, 1) + azur[:, None] * np.clip((e - .38) / .34, 0, 1)
    c = c * (1 + .55 * s) + pale[:, None] * np.clip(r - .12, 0, 1) * .30
    c = c * np.exp(-.75 * bil(crease, k, fx, fy))
    return np.clip(c, 0, 1)
def putn(a, b, k, fx, fy):
    gx, gz = bil(hx, k, fx, fy), bil(hz, k, fx, fy); l = 1 / np.sqrt(1 + gx * gx + gz * gz)
    for j, q in enumerate((-gx * l, l, -gz * l)): Q[j, a:b] = np.clip(np.round(q * 127 + 128), 0, 255)
i = 0
k, fx, fy, tot = draw(W, n_m); h = bil(H, k, fx, fy)
A[0, :n_m], A[1, :n_m], A[2, :n_m] = bil(Xg, k, fx, fy), h, bil(Zg, k, fx, fy); putn(0, n_m, k, fx, fy)
c = pigment(k, fx, fy, h) * bil(ao, k, fx, fy)
C[:, :n_m] = np.clip(np.sqrt(c) * 255, 0, 255); S[:n_m] = area.reshape(-1)[k] * tot / (W.reshape(-1)[k] * n_m); T[:n_m] = MOUNT; i = n_m
# gold: contour lines pulled exactly onto their level, plus ridge strokes
step = .16; brk = np.clip(.30 + 2.6 * fbm(Xg * 1.5 + H, Zg * 1.5 + H * 2, 55, 3), 0, 1); near = np.abs((H / step + .5) % 1 - .5) * step / np.maximum(np.hypot(hx, hz), .15); lw = np.exp(-(near / (.0028 * Zg))**2) * (H > .03)
major = (np.round(H / step) % 5 == 0); ridge = np.clip(curv - .78, 0, 1.0)**1.2 * (H > .05)
wg = W * (lw * (.05 + .55 * major) * brk + 1.5 * ridge) * (.35 + ao)
k, fx, fy, tot = draw(wg, n_gold); on = (lw * (.05 + .55 * major) * brk).reshape(-1)[k] > 1.5 * ridge.reshape(-1)[k]
x, z, h = bil(Xg, k, fx, fy), bil(Zg, k, fx, fy), bil(H, k, fx, fy); gx, gz = bil(hx, k, fx, fy), bil(hz, k, fx, fy)
lev = np.round(h / step) * step; g2 = np.maximum(gx * gx + gz * gz, .04); mv = np.where(on, np.clip((h - lev) / g2, -.05, .05), 0)
A[0, i:i + n_gold], A[1, i:i + n_gold], A[2, i:i + n_gold] = x - gx * mv, np.where(on, lev, h) + .003, z - gz * mv; putn(i, i + n_gold, k, fx, fy)
gl = np.where(on, np.where(major.reshape(-1)[k], 1.0, .55), .8) * (.4 + .6 * bil(ao, k, fx, fy)); C[:, i:i + n_gold] = np.clip(np.array([1.0, .74, .34])[:, None] * gl * 255, 0, 255)
S[i:i + n_gold] = area.reshape(-1)[k] * tot / (np.maximum(wg.reshape(-1)[k], 1e-12) * n_gold); S[i:i + n_gold] = np.minimum(S[i:i + n_gold], np.percentile(S[i:i + n_gold], 97)); T[i:i + n_gold] = GOLD; i += n_gold
# pines: small dabs along the crests ("moss dots")
npn = 5200; k, fx, fy, tot = draw(W * (curv > .35) * (H > .5) * (ny > .25), npn); base = np.stack([bil(Xg, k, fx, fy), bil(H, k, fx, fy), bil(Zg, k, fx, fy)])
own = rng.integers(0, npn, n_pine); sz = (.020 + .022 * rng.random(npn))[own]; tier = rng.random(n_pine)**.8; ang = rng.uniform(0, 2 * np.pi, n_pine); lay = np.floor(tier * 5) / 5
rr = (1 - .78 * tier) * np.sqrt(rng.random(n_pine)) * (.45 + .55 * (tier - lay) * 5) * .55
A[0, i:i + n_pine], A[1, i:i + n_pine], A[2, i:i + n_pine] = base[0, own] + np.cos(ang) * rr * sz, base[1, own] + tier * sz * 2.1, base[2, own] + np.sin(ang) * rr * sz
for j, q in enumerate((np.cos(ang) * .8, .55 + 0 * ang, np.sin(ang) * .8)): Q[j, i:i + n_pine] = np.clip(q * 127 + 128, 0, 255)
C[:, i:i + n_pine] = np.clip(np.sqrt(np.array([.010, .070, .050])[:, None] * (.6 + .9 * tier)) * 255, 0, 255); S[i:i + n_pine] = (sz * 1.5)**2 * npn / n_pine * .75; T[i:i + n_pine] = PINE; i += n_pine
# cranes: 14 birds in local coordinates; the renderer flaps them
nc = 14; per = n_crane // nc; idx = np.repeat(np.arange(nc), per); r = rng.random(n_crane); part = np.select([r < .66, r < .84, r < .94], [0, 1, 2], 3)
uu, vv = rng.uniform(-1, 1, n_crane), rng.random(n_crane); w = part == 0; tip = np.clip((np.abs(uu) - .70) / .30, 0, 1)
bad = w & (tip > 0) & (np.abs((vv * 5) % 1 - .5) > .5 - .34 * tip); uu[bad] *= .70 * rng.random(bad.sum()) / np.abs(uu[bad])         # gaps between the primaries
A[0, i:i + n_crane], A[1, i:i + n_crane], A[2, i:i + n_crane] = uu, vv, idx * 4 + part
col = np.full((3, n_crane), .92, np.float32); dark = (w & (vv > .62) & (np.abs(uu) < .62) & (np.abs(uu) > .1)) | ((part == 2) & (uu > -.55) & (uu < .42)) | (part == 3); col[:, dark] = .035
red = (part == 2) & (uu > .50) & (uu < .68) & (np.abs(vv - .25) < .2); col[:, red] = np.array([.9, .05, .03])[:, None]
C[:, i:i + n_crane] = np.clip(np.sqrt(col) * 255, 0, 255); S[i:i + n_crane] = 1.0 / per; T[i:i + n_crane] = CRANE; i += n_crane
# mist: sheets lying on the water between the peaks
q = np.exp(rng.uniform(np.log(1.6), np.log(33), n_mist)); xx = rng.uniform(-.85, .85, n_mist) * (q + 1.5)
A[0, i:], A[1, i:], A[2, i:] = xx, rng.random(n_mist), q + .6; S[i:] = q**2; T[i:] = MIST; i += n_mist
assert i == nf

# full-length arrays: untouched grains keep their scene-4 data
a4 = np.fromfile(path("sea_a.f32"), np.float32).reshape(3, N).copy(); a4[2, sea] /= .40
n4 = np.fromfile(path("sea_n.u8"), np.uint8).reshape(3, N); c4 = np.fromfile(path("sea_c.u8"), np.uint8)
n4 = n4.copy(); wat = np.where(stay)[0]; sn = np.arange(len(wat)); n4[0, wat], n4[1, wat], n4[2, wat] = sn & 255, (sn >> 8) & 255, sn >> 16       # serial numbers seat the travelling water
oa, on_, oc, os_, ot = a4, n4, np.stack([c4] * 3), np.zeros(N, np.float32), T4.copy()
sh = rng.permutation(nf) if "--shuffle" in sys.argv else np.arange(nf)
oa[:, free], on_[:, free], oc[:, free], os_[free], ot[free] = A[:, sh], Q[:, sh], C[:, sh], S[sh], T[sh]
save("mt_a.f32", oa); save("mt_n.u8", on_); save("mt_c.u8", oc); save("mt_s.f32", os_); save("mt_k.u8", ot); save("mt_free.i32", free.astype(np.int32))
xs = np.arange(512) / 32 - 8; save("mt_h.f32", np.stack([np.interp(xs, Xg[r], blur_h[r]) for blur_h in [blur(H, 3)] for r in np.clip(np.searchsorted(zr, np.arange(1280) / 32), 0, nv - 1)]).astype(np.float32) * (np.arange(1280)[:, None] / 32 > 2.7))
np.save(path("rock_top.npy"), np.array([ROCK[0], float(H[(np.abs(Xg - ROCK[0]) < .06) & (np.abs(Zg - ROCK[1]) < .06)].mean()), ROCK[1]]))
print("rock top", np.load(path("rock_top.npy")), "done %.0fs" % (time.time() - t0))
