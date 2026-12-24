"""Particle-mesh N-body run: 256^3 grains fall from a uniform lattice into a cosmic web.

Flat LCDM, Zel'dovich initial conditions, leapfrog in the scale factor.
Writes int16 displacements from the lattice and uint8 log-density for a set of snapshots.
"""
import argparse, ctypes, time
import numpy as np
import scipy.fft as sf
from common import K, N, fp, save, path, morton_lattice

ap = argparse.ArgumentParser()
ap.add_argument("--mesh", type=int, default=512)
ap.add_argument("--box", type=float, default=72.0, help="Mpc/h")
ap.add_argument("--steps", type=int, default=84)
ap.add_argument("--snaps", type=int, default=28)
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--sigma8", type=float, default=0.95)
A = ap.parse_args()

n, L, OM, OL, h = A.mesh, A.box, 0.31, 0.69, 0.68
W = dict(workers=4)
np_side = 256
cell = n / np_side

def E(a): return np.sqrt(OM / a**3 + OL)
def Fa(a): return 1.0 / np.sqrt(OM / a + OL * a * a)          # H0 / (da/dt)
def growth(a):
    x = np.linspace(1e-6, a, 4000)
    return 2.5 * OM * E(a) * np.trapezoid(1.0 / (x * E(x))**3, x)
D1 = growth(1.0)

# --- initial conditions -------------------------------------------------------
k1 = np.fft.fftfreq(np_side, 1.0 / np_side).astype(np.float32) * 2 * np.pi / L
kz = np.fft.rfftfreq(np_side, 1.0 / np_side).astype(np.float32) * 2 * np.pi / L
KX, KY, KZ = np.meshgrid(k1, k1, kz, indexing="ij", sparse=True)
k2 = KX**2 + KY**2 + KZ**2; k2[0, 0, 0] = 1
k = np.sqrt(k2)

def transfer(k):                                               # BBKS
    q = k / (OM * h) * np.exp(0.044 + np.sqrt(2 * h) * 0.044 / OM)
    return np.log(1 + 2.34 * q) / (2.34 * q) * (1 + 3.89 * q + (16.1 * q)**2 + (5.46 * q)**3 + (6.71 * q)**4)**-0.25
def power(k): return k**0.965 * transfer(k)**2
kk = np.logspace(-4, 2, 20000)
x = 8 * kk
win = 3 * (np.sin(x) - x * np.cos(x)) / x**3
norm = A.sigma8**2 / np.trapezoid(power(kk) * win**2 * kk**2 / (2 * np.pi**2), kk)

rng = np.random.default_rng(A.seed)
white = rng.standard_normal((np_side,) * 3, dtype=np.float32)
dk = sf.rfftn(white, **W) * np.sqrt(norm * power(k) * np_side**3 / L**3).astype(np.float32)
dk[0, 0, 0] = 0
psi = [sf.irfftn(1j * c / k2 * dk, s=(np_side,) * 3, **W).astype(np.float32) for c in (KX, KY, KZ)]
psi = [p * np.float32(n / L) for p in psi]                                # mesh units, at a = 1
print("rms linear displacement at a=1: %.2f cells of the lattice" % (np.sqrt(sum((p**2).mean() for p in psi)) / cell))

lat = morton_lattice()
idx = (lat[0].astype(np.int64) * np_side + lat[1]) * np_side + lat[2]
a0 = 0.03
da = (1.0 - a0) / A.steps
D0 = growth(a0) / D1
eps = 1e-4
dDda = (growth(a0 + eps) - growth(a0 - eps)) / (2 * eps) / D1
disp = [p.reshape(-1)[idx] * np.float32(D0) for p in psi]
# momentum p = a^2 dx/dt / H0  ->  p = a^2 (dD/da) (da/dt)/H0 psi
mom = [p.reshape(-1)[idx] * np.float32(a0**2 * dDda / Fa(a0)) for p in psi]
del psi, white, dk
q = [l.astype(np.float32) * np.float32(cell) for l in lat]
pos = [q[i] + disp[i] for i in range(3)]
del disp

m1 = np.fft.fftfreq(n).astype(np.float32) * 2 * np.pi
mz = np.fft.rfftfreq(n).astype(np.float32) * 2 * np.pi
green = -1.0 / (4 * (np.sin(m1 / 2)[:, None, None]**2 + np.sin(m1 / 2)[None, :, None]**2 + np.sin(mz / 2)[None, None, :]**2) + 1e-30)
green = green.astype(np.float32); green[0, 0, 0] = 0
rho = np.empty((n, n, n), np.float32)
cN = ctypes.c_int64(N)

def potential(a):
    K.cic_deposit(*map(fp, pos), cN, n, fp(rho))
    r = rho * np.float32(cell**3)
    return sf.irfftn(sf.rfftn(r - 1, **W) * (green * np.float32(1.5 * OM / a)), s=(n,) * 3, **W).astype(np.float32)

snap_a = a0 + (1 - a0) * np.linspace(0, 1, A.snaps)**1.25
snaps = []
def write_snap(s):
    d = np.stack([np.clip(np.round((pos[c] - q[c]) / n / 0.40 * 32767), -32767, 32767).astype(np.int16) for c in range(3)])
    save(f"web_d{s:02d}.i16", d)
    K.cic_deposit(*map(fp, pos), cN, n, fp(rho))
    v = np.empty(N, np.float32); K.cic_gather(fp(rho), n, *map(fp, pos), cN, fp(v))
    v = np.log2(1 + v * np.float32(cell**3))
    save(f"web_r{s:02d}.u8", np.clip(v / 14 * 255, 0, 255).astype(np.uint8))
    return float(v.mean()), float(v.max())

t0 = time.time(); si = 0; a = a0
write_snap(0); si = 1
phi = potential(a)
for st in range(A.steps):
    # kick-drift-kick; snapshots are taken by drifting copies to the exact output time
    K.kick(fp(phi), n, *map(fp, pos), *map(fp, mom), cN, ctypes.c_float(Fa(a) * da / 2))
    am = a + da / 2
    while si < A.snaps and snap_a[si] <= a + da + 1e-9:
        f = float(Fa(am) / am**2 * (snap_a[si] - a))
        keep = [p.copy() for p in pos]
        for c in range(3): K.drift(fp(pos[c]), fp(mom[c]), cN, ctypes.c_float(f))
        s = write_snap(si)
        for c in range(3): pos[c][:] = keep[c]
        del keep
        print(f"snap {si:02d} a={snap_a[si]:.3f} mean/max log2(1+rho)={s[0]:.2f}/{s[1]:.2f} t={time.time()-t0:.0f}s", flush=True)
        si += 1
    for c in range(3): K.drift(fp(pos[c]), fp(mom[c]), cN, ctypes.c_float(Fa(am) / am**2 * da))
    a += da
    phi = potential(a)
    K.kick(fp(phi), n, *map(fp, pos), *map(fp, mom), cN, ctypes.c_float(Fa(a) * da / 2))

# Where did the heaviest halo end up? Used to roll the lattice so it sits at the centre.
K.cic_deposit(*map(fp, pos), cN, n, fp(rho))
m = n // 64
coarse = rho.reshape(64, m, 64, m, 64, m).sum((1, 3, 5))
peak = (np.array(np.unravel_index(coarse.argmax(), coarse.shape)) + 0.5) / 64
np.savetxt(path("web_peak.txt"), peak)
print("heaviest halo at", peak, "mass share", coarse.max() / N, "total", time.time() - t0, "s")
