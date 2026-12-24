"""Humpback whale, modelled from proportions of the living animal and sampled into grains.

Body frame: x runs from snout (0) to fluke notch (1), y is dorsal, z is the animal's left. Lengths are in body lengths.
Pectoral fins are sampled in their own frames (parts 1 and 2) so the renderer can move them.
"""
import numpy as np
from noise2 import fbm

S  = np.array([0.000,0.012,0.035,0.070,0.115,0.165,0.220,0.280,0.340,0.420,0.500,0.580,0.660,0.740,0.820,0.880,0.930,0.970,1.000])
WD = np.array([0.004,0.021,0.036,0.051,0.066,0.079,0.091,0.101,0.106,0.106,0.098,0.084,0.066,0.047,0.031,0.022,0.017,0.013,0.008])   # half width
UP = np.array([0.003,0.011,0.019,0.028,0.038,0.049,0.062,0.075,0.085,0.092,0.092,0.086,0.074,0.058,0.043,0.034,0.026,0.017,0.009])   # above the axis
DN = np.array([0.004,0.026,0.047,0.070,0.092,0.108,0.119,0.124,0.121,0.110,0.095,0.077,0.059,0.044,0.033,0.026,0.020,0.013,0.007])   # below the axis

def smooth(xs, ys, x):
    """Monotone cubic interpolation."""
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(xs, ys)(x)

def body_point(s, v):
    """v = 0 along the spine, pi along the belly midline."""
    w, u, d = smooth(S, WD, s), smooth(S, UP, s), smooth(S, DN, s)
    c, sn = np.cos(v), np.sin(v)
    head = np.clip((0.26 - s) / 0.20, 0, 1); head = head * head * (3 - 2 * head)
    # the rostrum is a flat narrow wedge resting on a much broader lower jaw
    top = c > 0
    e = 1 - 0.22 * head * top
    z = w * np.sign(sn) * np.abs(sn)**e * (1 - 0.24 * head * np.clip(c, 0, 1)**0.6)
    y = np.where(top, u * np.abs(c)**(1 + 0.25 * head), -d * np.abs(c)**(1 - 0.16 * np.clip((0.66 - s) / 0.22, 0, 1)))
    ang = np.degrees(v % (2 * np.pi)); ang = np.minimum(ang, 360 - ang)            # 0 spine .. 180 belly
    # throat pleats: long grooves from chin to navel
    pl = np.clip((ang - 104) / 14, 0, 1) * np.clip((0.56 - s) / 0.10, 0, 1) * np.clip((s - 0.012) / 0.03, 0, 1)
    gro = 0.5 - 0.5 * np.cos(np.radians(ang) * 27)
    k = 1 - 0.034 * pl * (1 - gro)**2.2
    # mouth line, curving down below the eye
    ml = 88 + 26 * np.clip((s - 0.10) / 0.13, 0, 1)**2
    mouth = np.exp(-((ang - ml) / 2.6)**2) * np.clip((0.245 - s) / 0.02, 0, 1)
    k = k * (1 - 0.05 * mouth)
    # dorsal fin on its hump
    fin = np.exp(-((s - 0.655) / 0.055)**2) * 0.010 + np.where((s > 0.60) & (s < 0.70), 0.019 * np.clip((s - 0.60) / 0.075, 0, 1)**1.5 * np.clip((0.70 - s) / 0.018, 0, 1)**0.6, 0)
    y = y * k + fin * np.exp(-(ang / 9)**2); z = z * k * (1 - 0.55 * (fin > 0.012) * np.exp(-(ang / 9)**2))
    # knuckles along the tail stock
    y = y + 0.0035 * np.clip((s - 0.72) / 0.05, 0, 1) * np.clip((0.95 - s) / 0.03, 0, 1) * np.cos(s * 2 * np.pi * 26) * np.exp(-(ang / 14)**2)
    y = y - 0.020 * np.clip((0.10 - s) / 0.10, 0, 1)**2                              # snout dips a little
    return np.stack([s, y, z]), pl, gro, mouth, ang

def grid(fn, us, vs):
    U, V = np.meshgrid(us, vs, indexing="ij"); return fn(U, V)

def sample(fn, u0, u1, v0, v1, n, rng, nu=900, nv=900):
    """Area-uniform samples of a parametric surface; returns parameters."""
    us, vs = np.linspace(u0, u1, nu), np.linspace(v0, v1, nv)
    P = grid(fn, us, vs); a = P[:, 1:, :-1] - P[:, :-1, :-1]; b = P[:, :-1, 1:] - P[:, :-1, :-1]
    A = np.linalg.norm(np.cross(a, b, axis=0), axis=0).ravel(); c = np.cumsum(A); area = c[-1]; c /= area
    k = np.searchsorted(c, (np.arange(n) + rng.random(n)) / n).clip(0, len(c) - 1)
    return us[0] + ((k // (nv - 1)) + rng.random(n)) * (u1 - u0) / (nu - 1), vs[0] + ((k % (nv - 1)) + rng.random(n)) * (v1 - v0) / (nv - 1), area

def normals(fn, u, v, du=1e-3, dv=1e-3):
    a = fn(u + du, v) - fn(u - du, v); b = fn(u, v + dv) - fn(u, v - dv); n = np.cross(a, b, axis=0)
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=0))

LF = 0.335                                                                          # pectoral fin length
def fin_plan(t):
    """Leading and trailing edge offsets along the fin; bumps on the leading edge are the humpback's signature."""
    ch = 0.066 * np.clip(t / 0.10, 0.62, 1)**0.5 * (1 - 0.35 * t - 0.45 * t**4) * np.sqrt(np.clip(1 - ((t - 0.80) / 0.20).clip(0, 1)**2.2, 0, 1))
    bump = 0.0065 * np.abs(np.sin(np.pi * (t * 9.5 + 0.3)))**0.8 * np.clip((t - 0.10) / 0.1, 0, 1) * np.clip((0.99 - t) / 0.06, 0, 1)
    sweep = -0.055 * t**2.0
    return sweep + ch * 0.42 + bump, sweep - ch * 0.58 + 0.004 * np.sin(t * 40) * t
def fin_point(t, w):
    """w in [0, 2pi): around the fin section. Local frame: x along the fin, y thickness, z towards the leading edge."""
    a, b = fin_plan(t); c = 0.5 + 0.5 * np.cos(w); th = 0.0115 * (1 - 0.72 * t) * np.sin(w) * np.sqrt(np.clip(1 - (2 * c - 1)**4, 0, 1) * 0.6 + 0.4)
    return np.stack([t * LF, th + 0.018 * np.sin(np.pi * t) , b + (a - b) * c])

def fluke_point(t, w):
    """Right half of the tail for t > 0, left half for t < 0. Body frame."""
    q = np.abs(t); sp = 0.172
    lead = 0.952 + 0.088 * q**1.25 + 0.020 * q**5
    trail = 1.012 + 0.030 * np.sin(np.pi * np.clip(q * 1.02, 0, 1))**0.8 * (1 - 0.35 * q) + 0.024 * q - 0.022 * np.exp(-(q / 0.045)**2) + 0.0026 * np.sin(q * 95) * np.clip(q * 6, 0, 1) * (1 - q)
    c = 0.5 + 0.5 * np.cos(w); tip = np.sqrt(np.clip(1 - np.clip((q - 0.90) / 0.10, 0, 1)**2, 0, 1)); mid = 0.5 * (lead + trail)
    x = mid + (trail - lead) * 0.5 * np.cos(w) * -tip; th = 0.0100 * (1 - 0.8 * q) * np.sin(w)
    return np.stack([x, th - 0.018 * q**2 , sp * np.sign(t) * q * (1 + 0 * w)])

def build(n, seed=3):
    rng = np.random.default_rng(seed)
    nf = int(n * 0.115); nt = int(n * 0.10); nb = n - 2 * nf - nt
    P = np.empty((3, n), np.float32); Nn = np.empty((3, n), np.float32); A = np.empty(n, np.float32); part = np.zeros(n, np.uint8)
    f = lambda s, v: body_point(s, v)[0]
    s, v, _ = sample(f, 0.0005, 0.9995, 0, 2 * np.pi, nb, rng, 1400, 1600)
    p, pl, gro, mouth, ang = body_point(s, v); nn = normals(f, np.clip(s, 0.002, 0.998), v, 1.2e-3, 2e-3)
    cx = np.stack([s * 0, p[1], p[2]]); nn *= np.sign((nn * cx).sum(0) + 1e-9)
    blot = fbm(s * 16, ang / 24 + (v > np.pi) * 9, 3, 5, .6); scars = np.clip(1 - np.abs(fbm(s * 30, ang / 9 + (v > np.pi) * 5, 9, 3)) * 16, 0, 1)
    white = 1 / (1 + np.exp(-(ang - 116 - 26 * blot - 26 * np.clip((s - 0.45) / 0.3, 0, 1)) / 4.5))
    al = 0.13 + 0.035 * blot + 0.10 * scars * (blot > .05); al = al * (1 - white) + white * (0.90 - 0.62 * pl * (1 - gro)**1.4 + .10 * blot)
    al *= 1 - 0.6 * mouth
    # tubercles on the upper jaw
    tub = np.zeros(nb)
    for a0 in (0, 30, 62):
        for k, s0 in enumerate(np.linspace(0.030, 0.175, 7)): tub = np.maximum(tub, np.exp(-(((s - s0 - a0 * 1e-4) / 0.0046)**2 + ((ang - a0) / (4.6 + 26 * np.exp(-s0 * 22)))**2)))
    for s0 in np.linspace(0.02, 0.13, 6): tub = np.maximum(tub, np.exp(-(((s - s0) / 0.0046)**2 + ((ang - 101) / 4.2)**2)))
    p = p + nn * 0.0040 * tub; al = al + 0.42 * tub
    P[:, :nb] = p; Nn[:, :nb] = nn; A[:nb] = al
    i = nb
    for side in (1, 2):
        t, w, _ = sample(fin_point, 0.0, 0.9995, 0, 2 * np.pi, nf, rng, 900, 400); p = fin_point(t, w); nn = normals(fin_point, np.clip(t, .002, .997), w)
        nn *= np.sign(nn[1] * np.sin(w) + 1e-9 + (np.abs(np.sin(w)) < .05) * nn[2] * np.cos(w) * 9)
        b = fbm(t * 9 + side * 7, p[2] * 60, 12, 4); top = p[1] > 0.018 * np.sin(np.pi * t)
        P[:, i:i + nf] = p; Nn[:, i:i + nf] = nn; A[i:i + nf] = np.where(top, 0.20 + 0.45 * (b > 0.12), 0.88 + .1 * b); part[i:i + nf] = side; i += nf
    t, w, _ = sample(fluke_point, -0.9995, 0.9995, 0, 2 * np.pi, nt, rng, 1200, 300); p = fluke_point(t, w); nn = normals(fluke_point, t, w); nn *= np.sign(nn[1] * np.sin(w) + 1e-9)
    b = fbm(t * 7, p[0] * 60, 15, 4); under = p[1] < -0.018 * np.abs(t)**2
    P[:, i:] = p; Nn[:, i:] = nn; A[i:] = np.where(under, 0.75 - 0.5 * (b > .15), 0.15 + .05 * b)
    return P, Nn, np.clip(A, 0.03, 1.3), part

if __name__ == "__main__":
    from PIL import Image
    P, Q, A, part = build(1_600_000)
    # assemble the fins at a neutral pose for inspection
    X = P.copy(); NN = Q.copy()
    for side, sg in ((1, 1), (2, -1)):
        m = part == side; q = P[:, m]; k = Q[:, m]; a = np.radians(38); d = np.array([.42, -np.sin(a), np.cos(a) * sg]); d /= np.linalg.norm(d)
        lead = np.array([-1, 0, 0]) - d * (-d[0]); lead /= np.linalg.norm(lead); th = np.cross(lead, d) * sg
        X[:, m] = np.array([.285, -.062, .070 * sg])[:, None] + d[:, None] * q[0] + th[:, None] * q[1] + lead[:, None] * q[2]; NN[:, m] = d[:, None] * k[0] + th[:, None] * k[1] + lead[:, None] * k[2]
    W, H = 1500, 620; out = []
    for name, R in (("side", np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1]])), ("3/4", None), ("belly", np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]]))):
        if R is None:
            a, b = np.radians(-38), np.radians(-24); R = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]]) @ np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
        p = R @ X; n = R @ NN; L = np.array([.35, .75, .55]); sh = A * (.12 + .95 * np.clip(L @ n / np.linalg.norm(L), 0, 1)) + .16 * np.clip(1 - np.abs(n[2]), 0, 1)**3
        x = ((p[0] - .5) * 1330 + W / 2).astype(int); y = (H * .46 - p[1] * 1330).astype(int); o = np.argsort(p[2]); ok = (x[o] >= 0) & (x[o] < W) & (y[o] >= 0) & (y[o] < H)
        im = np.zeros((H, W)); im[y[o][ok], x[o][ok]] = sh[o][ok]; out.append(im)
    Image.fromarray((np.clip(np.vstack(out), 0, 1)**(1 / 2.0) * 255).astype(np.uint8)).save("/tmp/claude-0/s/533012288091/scratchpad/stills/whale.png")
