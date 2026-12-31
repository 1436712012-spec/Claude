"""Turn it twice. Three steel bars cross the gap: 三"""
from .flat import *

SHUT = 1.05; FIRE = (2.36, 2.66, 2.96)
C = np.array([.352, 1.16, .042]); X0, X1 = .4045, .4840; BAR = ((.034, .006), (0., .0185), (-.034, .0005))      # height of each bolt, length of its collars: the middle stroke is the short one


class Set:
    dur = 3.67

    def __init__(s, K):
        b = Mesh(); b.cyl((0, 0, 0), (.135, 0, 0), .0066, (.66, .66, .64), (0, .17, 1., 0), 28); K.add_set('bolt', b.done()); m = Mesh(); m.quad((-2, -1, -1.5), (3, -1, -1.5), (3, 3, -1.5), (-2, 3, -1.5), tuple(GREEN * .30), (6, 1, 0, 1)); K.add_set('hall_', m.done())
        c = (.27, .26, .24); k = (7, .32, .85, 0); br = ((.46, .43, .36), (0, .24, .95, 0)); d = Mesh(); d.box((-.9655, 1.15, -.030), (2 * 1.445, 2.4, .055), (.085, .040, .032), (7, .38, .55, 0), None, .003); K.add_set('leaf', d.done())
        d = Mesh(); d.box(C, (.105, .150, .048), c, k, None, .005); f = Mesh(); f.box((.5205, 1.15, -.012), (.073, 2.4, .060), (.17, .165, .15), (7, .45, .45, 0), None, .004); f.box((.507, C[1], C[2]), (.046, .150, .048), c, k, None, .005)
        for (y, l) in BAR:
            for q, x, a in ((d, X0, -90), (f, X1, 90)): q.lathe([(.0072, -.001), (.0112, -.001), (.0112, l), (.0104, l + .0010), (.0072, l + .0010)], *br, 32, T(x, C[1] + y, C[2]) @ Rz(a))
            f.cyl((X1 + .0004, C[1] + y, C[2]), (X1 - .0002, C[1] + y, C[2]), .0072, (.008, .008, .008), (0, .9, 0, 0), 20)
        for q, x in ((d, C[0] + .034), (d, C[0] - .034), (f, .513)):
            for y in (-.058, .058): q.cyl((x, C[1] + y, C[2] + .0225), (x, C[1] + y, C[2] + .0262), .0055, (.45, .44, .42), (0, .3, .9, 0), 18); q.box((x, C[1] + y, C[2] + .0263), (.008, .0014, .0012), (.05, .05, .05), (0, .6, 0, 0))
        f.box((.756, 1.15, -.02), (.40, 2.4, .04), (.34, .325, .29), (2, .85, 0, .72)); K.add_set('case', d.done()); K.add_set('frame', f.done())

    def at(s, t):
        v = max(0, t - SHUT); a = 11. * (1 - smooth(0, SHUT, t) ** .8) + .30 * np.exp(-v * 14) * np.sin(v * 60) * (t > SHUT); hinge = np.array([-DW, 0, -.03]); D = T(*hinge) @ Ry(-a) @ T(*-hinge); w = wobble(t, 4, .4); hit = np.exp(-v * 13) * (t >= SHUT) + .35 * sum(np.exp(-(t - q) * 22) * (t >= q) for q in FIRE)
        k = ease(np.clip(t / 3.67, 0, 1), 1.3); c = np.array([.442, C[1], C[2]]); r = .392 - .050 * k; cam = Cam(c + [.042 - .046 * k + .0008 * w[0], .046 - .040 * k + .0008 * w[1] + .0014 * hit * np.sin(t * 95), r], c + [.0, .0011 * hit * np.cos(t * 81), 0], 50, focus=r - .004, f=1.7, near=.02, far=20); pr = [('leaf', D), ('case', D), ('frame', None), ('hall_', None)]
        for (y, l), q in zip(BAR, FIRE): u = max(0, t - q); e = 1 - np.exp(-u / .018) if t >= q else 0.; pr.append(('bolt', D @ T(X0 - .134 + .092 * e + .0012 * np.exp(-u * 40) * np.sin(u * 300), C[1] + y, C[2])))
        L = [Light((.98, 1.60, .80), (.43, 1.16, .03), (1., .72, .42), 7.5, 22, .7, .05, near=.1, far=4, vol=.1, bias=.0008), Light((.40, 1.42, -.9), (.482, 1.14, .3), tuple(GREEN), 26., 34, .6, .05, near=.1, far=4, vol=1.2, bias=.0005)]; sp = None
        if t > SHUT: g = np.random.default_rng(3); n = 60; p = g.uniform((.40, 1.09, .05), (.50, 1.24, .10), (n, 3)); p[:, 1] -= .10 * v * g.uniform(.3, 1, n) + .3 * v * v * g.uniform(0, .5, n); p[:, 2] += .03 * v * g.uniform(-1, 1, n); sp = np.concatenate([p, np.full((n, 1), .00036), np.zeros((n, 3)), np.full((n, 1), .004), np.outer(g.uniform(.2, 1.4, n) * np.exp(-v * .8), (1, .8, .55)), np.zeros((n, 1))], 1).astype('f4')
        return Shot(cam, L, [((.34, 1.30, .30), np.array((1., .75, .5)) * .012, .8), ((.482, 1.16, .012), GREEN * .0022, .16)], Fog(.12, (.0010, .0026, .0020), .5, 1e9, 0, 0, .5, (0, 0, 0), 3), ((.0100, .0125, .0120), (.0050, .0050, .0040)), None, [], pr, sp, P=[[]] * 15 + [[.9, 0, 0, 0]], ssr=0, ao=.0)

    def look(s, t): return Look(ev=.75, blm=.14, hal=.26, stk=.05, sat=1.10, con=1.26, lift=(0, .005, .007))
