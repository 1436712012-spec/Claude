"""The city: forty towers whose every window keeps its own hours."""
from .common import *

G = -72.          # street level seen from the 24th floor


def city(K, name='city', seed=11):
    m = Mesh(); r = np.random.default_rng(seed); n = 0; col = np.array((.13, .145, .165)); pl = []
    rows = ((-52, 4, 23, 31, 27), (-96, 5, 17, 26, 27), (-152, 8, 18, 29, 29), (-228, 10, 20, 34, 34), (-320, 12, 24, 40, 42), (-440, 14, 28, 48, 50), (-600, 17, 32, 60, 62))
    for ri, (z, k, f0, f1, sp) in enumerate(rows):
        for i in range(k):
            x = (i - (k - 1) / 2) * sp + r.uniform(-.22, .22) * sp; zz = z + r.uniform(-14, 14)
            if ri < 1 and abs(x) < 24: x = np.sign(x + .01) * r.uniform(27, 33)
            if ri == 1 and abs(x) < 9: x += 15       # keep the central canyon open
            w, d = r.uniform(17, 27), r.uniform(12, 17); fl = int(r.integers(f0, f1)); sec = min(3, max(0, 3 - ri // 2 if ri < 6 else 0)); tower(m, x, zz, w, d, fl, seed * 100 + n, sector=sec, col=col * r.uniform(.7, 1.15), near=ri < 1, y0=G); n += 1; pl.append((x, zz, w, fl, d))
    m.ground(-900, 900, -1400, 40, (2, 2), G, (.02, .022, .026), (0, .9, 0, 0)); K.add_set(name, m.done()); return pl


def streets(t, seed=5, off=None):
    """Street lamps and car lights far below, killed sector by sector. Returns sprites."""
    r = np.random.default_rng(seed); P, C, S_ = [], [], []
    def sec(z): return 3 - min(3, max(0, int((-z - 60) / 100)))
    for x in (-34, -11, 12, 35, 62, -62, 100, -100):
        for z in np.arange(-40, -640, -17.): P += [(x + 5, G + 9, z), (x - 5, G + 9, z)]; q = off[sec(z)] if off else 1e9; on = 1. if t < q + .05 * ((x * 7 + z) % 5) / 5 else 0.; C += [np.array((1., .62, .26)) * 14 * on] * 2; S_ += [.32] * 2
        for i in range(26): z0 = -r.uniform(30, 640); d = 1 if i % 2 else -1; z = z0 + d * 9 * t * r.uniform(.5, 1.2); P.append((x + 1.8 * d, G + .8, z)); C.append(np.array((1., .93, .80)) * 11 if d > 0 else np.array((1., .06, .03)) * 6); S_.append(.26)
    for z in (-68, -120, -186, -270, -380):
        for x in np.arange(-150, 150, 15.): P.append((x, G + 9, z)); q = off[sec(z)] if off else 1e9; C.append(np.array((1., .62, .26)) * 14 * (t < q)); S_.append(.32)
    n = len(P); return np.concatenate([np.array(P), np.array(S_)[:, None], np.zeros((n, 3)), np.full((n, 1), .5), np.array(C), np.zeros((n, 1))], 1).astype('f4')


def stars(t, amt, n=2600, seed=2, eye=(0, 0, 0), warm=0.):
    """What the city lights were hiding."""
    r = np.random.default_rng(seed); az = r.uniform(-1.25, 1.25, n); el = np.arcsin(r.uniform(.0, .92, n)); band = r.random(n) < .55; u = r.uniform(-1.2, 1.2, n); el = np.where(band, np.clip(.50 + .42 * u + r.normal(0, .085, n), .01, 1.35), el); az = np.where(band, u + r.normal(0, .03, n), az)
    d = np.stack([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)], 1); mag = np.minimum(r.pareto(1.5, n) * .10 + .03, 1.6) * np.where(band, .55, 1.); tw = 1 + .35 * np.sin(t * r.uniform(3, 9, n) + r.uniform(0, 6, n)); c = np.array([kelvin(k) for k in r.uniform(4200, 11000, 24)])[r.integers(24, size=n)] ** .5
    I = mag * tw * amt * smooth(.0, .16, el) * 5.; return np.concatenate([np.asarray(eye, float) + d * 1900, np.full((n, 1), 1.75) * np.clip(mag, .35, 1.2)[:, None] ** .4, np.zeros((n, 3)), np.full((n, 1), 1.), c * I[:, None], np.zeros((n, 1))], 1).astype('f4')


def milky(t, amt, seed=4):
    r = np.random.default_rng(seed); n = 150; u = r.uniform(-1.2, 1.2, n); el = .50 + .42 * u + r.normal(0, .045, n); az = u; d = np.stack([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)], 1); return np.concatenate([d * 1900, r.uniform(70, 190, (n, 1)), np.zeros((n, 3)), np.full((n, 1), 1.), np.outer(r.uniform(.2, 1, n) * .0036 * amt * smooth(.05, .3, el), (.72, .82, 1.1)), np.zeros((n, 1))], 1).astype('f4')


def night(zen=(.0035, .0065, .0125), hor=(.010, .015, .023), glow=(.045, .026, .012), moon=(.35, .42, -.84), mp=1., cloud=.8):
    return np.array([[*zen, cloud], [*hor, .42], [*nrm(moon), .99985], [.62, .74, .95, mp], [*glow, 7.], [.55, .0035, .46, .20]])


def balcony(K):
    """The flat: a dark living room, a sliding door, a rail, and somebody's washing."""
    m = Mesh(); w = (.20, .19, .175); fr = (.055, .058, .062)
    m.quad((-3.2, 0, 7), (3.2, 0, 7), (3.2, 0, 0), (-3.2, 0, 0), (.14, .085, .05), (3, .32, 0, .3)); m.quad((-3.2, 2.7, 0), (3.2, 2.7, 0), (3.2, 2.7, 7), (-3.2, 2.7, 7), w, (0, .9, 0, 0))
    for sx in (-1, 1): m.quad((sx * 3.2, 0, 0), (sx * 3.2, 0, 7), (sx * 3.2, 2.7, 7), (sx * 3.2, 2.7, 0), w, (0, .9, 0, 0)); m.quad((sx * 1.72, 0, 0), (sx * 3.2, 0, 0), (sx * 3.2, 2.7, 0), (sx * 1.72, 2.7, 0), w, (0, .9, 0, 0)); m.box((sx * 1.68, 1.2, 0), (.09, 2.4, .12), fr, (0, .4, .4, 0), None, .008)
    m.quad((-1.72, 2.36, 0), (1.72, 2.36, 0), (1.72, 2.7, 0), (-1.72, 2.7, 0), w, (0, .9, 0, 0)); m.box((0, 2.36, 0), (3.44, .09, .12), fr, (0, .4, .4, 0), None, .008); m.box((-.80, 1.2, .03), (.06, 2.3, .05), fr, (0, .4, .4, 0), None, .006); m.box((0, .02, 0), (3.44, .04, .14), fr, (0, .4, .4, 0))
    m.box((0, -.08, -.75), (4.2, .16, 1.5), (.19, .19, .185), (2, .8, 0, .5)); m.box((0, 2.92, -.75), (4.2, .14, 1.5), (.19, .19, .185), (2, .8, 0, .5))
    for sx in (-1, 1): m.box((sx * 2.05, 1.4, -.75), (.12, 2.9, 1.5), (.19, .19, .185), (2, .8, 0, .5))
    m.cyl((-2.0, 1.08, -1.42), (2.0, 1.08, -1.42), .026, (.10, .105, .11), (7, .35, .7, 0), 12); m.cyl((-2.0, .12, -1.42), (2.0, .12, -1.42), .016, (.10, .105, .11), (7, .35, .7, 0), 8)
    for x in np.linspace(-1.95, 1.95, 31): m.cyl((x, .12, -1.42), (x, 1.08, -1.42), .0085, (.10, .105, .11), (7, .35, .7, 0), 6, caps=False)
    m.cyl((-1.9, 2.55, -.95), (1.9, 2.55, -.95), .011, (.4, .4, .4), (0, .3, .8, 0), 8)
    for x, h, w_, c in ((-1.45, .78, .46, (.17, .18, .21)), (-.88, .62, .40, (.22, .10, .09)), (1.48, .92, .30, (.12, .15, .19))):
        n = 12; X = np.linspace(-w_ / 2, w_ / 2, n); Z = .025 * np.sin(np.linspace(0, 9, n)); P = np.concatenate([np.stack([x + X, np.full(n, 2.53), -.95 + Z * .3], 1), np.stack([x + X * .96, np.full(n, 2.53 - h), -.95 + Z], 1)]); i = np.arange(n - 1); m.add(P, np.tile([0, 0, 1.], (2 * n, 1)), P[:, :2], np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]), c, (12, .9, 0, 0))
    for x, z, h, s_ in ((1.62, -1.1, .30, 1), (1.30, -1.2, .20, .7), (-1.72, -1.15, .26, .9)):   # plants
        m.lathe([(0, 0), (.09 * s_, 0), (.13 * s_, .20 * s_), (.115 * s_, .20 * s_), (0, .17 * s_)], (.16, .07, .045), (0, .8, 0, 0), 14, T(x, 0, z)); q = np.random.default_rng(int(x * 100) + 500)
        for i in range(26): a = q.uniform(0, 6.28); L = h * q.uniform(.6, 1.4); d = np.array([np.cos(a), 0, np.sin(a)]) * L * .55; b = np.array([x, .18 * s_, z]); p = [b + d * u + [0, L * (1.5 * u - .9 * u * u), 0] for u in np.linspace(0, 1, 6)]; m.tube(p, [.006, .011, .013, .011, .007, .001], np.array((.05, .10, .04)) * q.uniform(.6, 1.3), (0, .6, 0, 0), 4)
    # furniture silhouettes in the room
    m.box((2.45, .42, 2.1), (1.1, .84, 1.9), (.06, .055, .05), (12, .9, 0, 0), None, .06); m.box((2.95, .75, 2.1), (.25, .7, 1.9), (.06, .055, .05), (12, .9, 0, 0), None, .06); m.box((-2.6, .75, 1.5), (.95, 1.5, .7), (.35, .35, .35), (0, .35, .1, 0), None, .02); m.box((-2.55, 1.05, 3.3), (.6, 2.1, 1.3), (.09, .06, .04), (3, .5, 0, .2), None, .01); K.add_set('flat', m.done())
    d = Mesh(); d.quad((-2.12, .9, 1.862), (-2.12 + .04, .9, 1.862), (-2.08, .915, 1.862), (-2.12, .915, 1.862), (.2, 1., .4), (6, 1, 0, 3.)); K.add_set('led', d.done())
