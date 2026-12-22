"""The Moon's near side: maria and ray craters at their real selenographic positions."""
import numpy as np
from noise2 import fbm

# lat, lon (deg), radius (deg), darkness
MARIA = [(33, -16, 18, 1.0), (28, 17.5, 10.8, 1.0), (8.5, 31, 13.0, 1.05), (3, 24, 8, .7), (17, 59, 8.3, 1.05), (-6, 51, 9.5, .85), (-14, 53, 6, .6), (-15, 35.5, 5.6, .85),
         (-21, -16, 10.5, .85), (-10, -23, 6.5, .75), (-24.4, -38.6, 6.8, .95), (20, -56, 14, .95), (4, -50, 13, .85), (38, -57, 11, .8), (-6, -44, 8, .7), (8, -31, 8, .55),
         (57, -28, 4.5, .7), (57.5, -14, 4.2, .7), (57, 1, 4.2, .7), (55, 15, 4.2, .65), (53, 28, 4, .5), (13, 4, 4.5, .75), (2, 1.5, 4, .5), (20, 38, 5, .35), (-5, -68.6, 3, .9), (51.6, -9.4, 1.7, 1.1), (45, -33, 5, .6),
         (24, -40, 7, .85), (30, -36, 6, .8), (14, -44, 8, .85), (2, -36, 7, .7), (19, 24, 5, .95), (1, 37, 6, .8), (-2, 27, 4, .7), (-16, -24, 6, .75), (-3, -28, 6, .6), (12, 45, 4, .5), (44, -20, 6, .95), (40, -6, 6, .9)]
# lat, lon, crater radius, ray length (deg), brightness
RAYS = [(-43.3, -11.4, 1.7, 60, 1.0), (9.6, -20.1, 1.8, 16, .75), (8.1, -38, .8, 11, .7), (23.7, -47.4, .9, 8, 1.1), (16.1, 46.8, .7, 8, .8), (-8.9, 61.1, 2.2, 8, .5), (-32, 54, 1.6, 10, .4), (4.5, 8, 1.0, 5, .35), (61, 15, 1.4, 14, .35), (-20.5, 65, 1.5, 14, .45)]

def vec(lat, lon):
    a, b = np.radians(lat), np.radians(lon); return np.array([np.cos(a) * np.sin(b), np.sin(a), np.cos(a) * np.cos(b)], np.float32)

def face(n=2048, seed=5):
    """Albedo image of the visible disc, x right (east), y up (north), with a separate relief map."""
    g = (np.arange(n, dtype=np.float32) + .5) / n * 2 - 1
    X, Y = np.meshgrid(g, g); r2 = X * X + Y * Y; Z = np.sqrt(np.clip(1 - r2, 0, 1)); ins = r2 < 1
    wx, wy = fbm(X * 4.5, Y * 4.5, 1, 7, .62), fbm(X * 4.5 + 9, Y * 4.5, 2, 7, .62)
    P = np.stack([X + .13 * wx, Y + .13 * wy, Z]); P /= np.maximum(1e-6, np.linalg.norm(P, axis=0))
    m = np.zeros_like(X)
    for la, lo, ra, d in MARIA:
        c = np.degrees(np.arccos(np.clip(np.tensordot(vec(la, lo), P, 1), -1, 1)))
        m = np.maximum(m, d / (1 + np.exp(np.clip((c - ra) / (0.35 + 0.035 * ra), -40, 40))))
    m = np.clip(m * (1 + .35 * fbm(X * 9, Y * 9, 3, 4)), 0, 1.15)
    al = .82 + .15 * fbm(X * 14, Y * 14, 4, 6, .62) - .52 * m + .05 * m * fbm(X * 7, Y * 7, 6, 4)
    rel = np.zeros_like(X); rng = np.random.default_rng(seed)
    Q = np.stack([X, Y, Z])
    for k in range(9000):
        s = 0.22 * rng.pareto(1.75) + .17; s = min(s, 5.5)
        la, lo = np.degrees(np.arcsin(rng.uniform(-1, 1))), rng.uniform(-88, 88); v = vec(la, lo)
        x0, y0 = int((v[0] + 1) / 2 * n), int((v[1] + 1) / 2 * n); w = int(np.radians(s * 2.4) * n / 2) + 2
        if m[np.clip(y0, 0, n - 1), np.clip(x0, 0, n - 1)] > .5 and rng.random() < .82: continue
        sl = (slice(max(0, y0 - w), min(n, y0 + w)), slice(max(0, x0 - w), min(n, x0 + w)))
        q = Q[(slice(None),) + sl]
        if q.size == 0: continue
        c = np.degrees(np.arccos(np.clip(np.tensordot(v, q, 1), -1, 1))) / s
        rel[sl] += s * np.where(c < 1, .42 * (c**2 - 1) + .22 * np.exp(-((c - 1) / .18)**2), .22 * np.exp(-((c - 1) / .4)**2))
        al[sl] += .012 * np.exp(-((c - 1) / .4)**2)
    for la, lo, cr, ln, b in RAYS:
        v = vec(la, lo); cs = np.clip(np.tensordot(v, Q, 1), -1, 1); c = np.degrees(np.arccos(cs))
        e = np.cross(v, [0, 1, 0]); e /= np.linalg.norm(e); u = np.cross(e, v)
        a = np.arctan2(np.tensordot(u.astype(np.float32), Q, 1), np.tensordot(e.astype(np.float32), Q, 1))
        t = (a / (2 * np.pi)) % 1
        st = np.clip(fbm(t * 22, c * .02 + la, 40 + int(la), 3, .6, px=22) * 2.2 + .12, 0, 1)**1.4
        al += b * (.42 * st * np.exp(-c / (ln * .42)) * (c > cr) + .30 * np.exp(-(c / (cr * 1.9))**2)) * (1 - .15 * m)
    gy, gx = np.gradient(rel); k = n / 2048 * 1.35
    al *= np.clip(1 + (gx * -.62 + gy * .70) * k * (.35 + .65 * (1 - Z)), .55, 1.5)
    return np.clip(al, .05, 1.25) * ins, ins, Z

if __name__ == "__main__":
    from PIL import Image
    a, ins, Z = face(1024); Image.fromarray((np.clip(a / 1.1, 0, 1)[::-1] ** (1 / 1.6) * 255).astype(np.uint8)).save("/tmp/claude-0/s/533012288091/scratchpad/stills/moon.png")
