"""One tin. The ring crosses the floor, and every head it touches turns."""
from .market import *

HIT = 1.0; AT = np.array([.80, 0, .92]); V = 6.8


class Set:
    dur = 2.5; shutter = .6

    def __init__(s, K):
        market(K); bodies(K, ZED); s.d = dead()
        for d in s.d: p = d.a.pos[[0, 2]]; d.hear(HIT + np.hypot(*(p - AT[[0, 2]])) / V, AT[[0, 2]] + [-.3, .6], 0, .11, .5)

    def at(s, t):
        u = t - HIT; j = np.exp(-u * 8) * np.sin(u * 75) if u >= 0 else 0.; w = wobble(t, 12, .3); cam = Cam((.52 + .004 * w[0], .105 + .010 * j, 1.86 - .05 * t), (1.22, .52 + .012 * j, -2.6), 25, focus=lerp(1.0, 4.6, smooth(HIT + .10, HIT + .55, t)), f=4.2, roll=.03 + .012 * j)
        if u < 0: y = .5 * 9.81 * (.62 * u) ** 2; X = T(AT[0] - .10 * u, y + .040, AT[2]) @ Rz(24 + 310 * u) @ Ry(40 + 120 * u) @ T(0, -.044, 0)
        else:
            y = 0.; q = u; v = .85
            for _ in range(4):
                D = 2 * v / 9.81
                if q < D: y = v * q - 4.905 * q * q; break
                q -= D; v *= .42
            r = min(u * 1.9, 1.) ; X = T(AT[0] + .16 * u, .037 + y, AT[2] - .05 * u) @ Ry(22 + 60 * (1 - np.exp(-u * 2.2))) @ Rz(lerp(24, 90, smooth(0, .20, u)) + 0) @ Ry(40 + 250 * (1 - np.exp(-u * 1.8))) @ T(0, -.044, 0)
        rings = [(AT[0], AT[2], V * u, 1.5 * np.exp(-u * .7))] if u > 0 else []; fl = tube(t + 13.); red = np.array((1., .13, .07)); rs = np.random.default_rng(8); q = []
        if 0 <= u < .8: a = rs.uniform(0, 6.28, 46); sp = rs.uniform(.2, 1.3, 46); vy = rs.uniform(.3, 1.6, 46); y = np.maximum(.004, vy * u - 4.9 * u * u); q = np.stack([AT[0] + np.cos(a) * sp * u, y, AT[2] + np.sin(a) * sp * u, np.full(46, .0022), *[a * 0] * 3, np.full(46, .02), *[np.full(46, c * .55 * (1 - u / .8)) for c in (1., .8, .7)], a * 0], 1).astype('f4')
        L = [Light((SX / 2 + .1, 2.9, -15.3), (SX / 2, .8, -3), COLD, 700 * fl, 42, .7, .30, near=.3, far=26, vol=.85, bias=.0012), Light((1.9, 1.9, 1.9), (AT[0] + .05, .0, AT[2]), (1., .84, .64), 16., 11, .8, .04, near=.1, far=8, vol=.35, bias=.002)]
        pts = [((SX / 2, 1.3, -14.9), COLD * 3.2 * fl, 9.), ((.30, .95, .80), red * 1.15, 4.6), ((2.6, 2.2, 2.4), np.array((.34, .54, .74)) * .8, 8.)]
        return Shot(cam, L, pts, Fog(.024, (.0016, .0030, .0038), .55, 1e9, 0, .4, .4, (.04, .02, .05), 22), ((.0066, .0105, .0126), (.0036, .0054, .0062)), None, [d.draw(t) for d in s.d], [('market', None), ('chill', None), ('alive', None, (1, 1, 1, 1.9 * fl)), ('tin', X)] + [(f'w{i}', X_, (1, 1, 1, 1.35)) for i, X_ in enumerate(WORDS)], q if len(q) else None, rings=rings, P=[[]] * 15 + [[.9, 0, .9, 0]], ssr=1., ao=.6)

    def look(s, t): return Look(ev=1.10, blm=.13, hal=.26, stk=.05, sat=1.14, con=1.24, lift=(0, .006, .009))
