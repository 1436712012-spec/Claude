"""The block. Nine storeys of dead windows and one that is not."""
from .common import *

BAY, FL, NX, NY = 3.4, 3.0, 13, 9        # bays, storeys
WY = FL + .02                              # the room's floor is the second storey; its window opening is (OPEN) + WY
ME = NX // 2


def facade(K):
    m = Mesh(); r = np.random.default_rng(19); con = np.array((.235, .235, .225)); mt = (2, .85, 0, .15); x0 = -NX * BAY / 2; H = NY * FL; ox0, ox1, oy0, oy1 = OPEN; gl = (.012, .016, .020)
    def wall(ax, bx, ay, by, z=0.): m.quad((ax, ay, z), (bx, ay, z), (bx, by, z), (ax, by, z), con, mt)
    for j in range(NY):
        y = j * FL
        for i in range(NX):
            x = x0 + i * BAY; c = x + BAY / 2; me = i == ME and j == 1
            if me: a, b, lo, hi = c + ox0, c + ox1, y + oy0 + .02, y + oy1 + .02
            else: hw = [.86, .78, .95][(i * 7 + 3) % 3] if j else .9; a, b, lo, hi = c - hw, c + hw, y + (.92 if j else 1.1), y + 2.38
            wall(x, a, y, y + FL); wall(b, x + BAY, y, y + FL); wall(a, b, y, lo); wall(a, b, hi, y + FL)
            for p, q, s_, t_ in (((a, lo), (a, hi), 0, 0), ((b, hi), (b, lo), 0, 0), ((a, hi), (b, hi), 0, 0), ((b, lo), (a, lo), 0, 0)): m.quad((p[0], p[1], 0), (q[0], q[1], 0), (q[0], q[1], -.24), (p[0], p[1], -.24), con * .9, mt)
            m.box((c, lo - .04, .05), (b - a + .16, .07, .16), con * 1.05, mt, None, .008)
            if not me:
                m.quad((a, lo, -.20), (b, lo, -.20), (b, hi, -.20), (a, hi, -.20), gl, (0, .07 + .1 * r.random(), 0, 0)); fc = (.30, .30, .29) if r.random() < .6 else (.10, .16, .15)
                for u in (0, .5, 1): m.box((a + (b - a) * u, (lo + hi) / 2, -.17), (.05, hi - lo, .05), fc, (0, .5, .2, 0))
                for u in (0, .72, 1): m.box((c, lo + (hi - lo) * u, -.17), (b - a, .05, .05), fc, (0, .5, .2, 0))
                if r.random() < .55: k = r.uniform(.2, .75); sd = r.integers(2); m.quad((a + (b - a) * (k if sd else 0), lo, -.21 + .012), (a + (b - a) * (1 if sd else k), lo, -.21 + .012), (a + (b - a) * (1 if sd else k), hi, -.21 + .012), (a + (b - a) * (k if sd else 0), hi, -.21 + .012), np.array((.10, .09, .075)) * r.uniform(.5, 1.3) * [1, r.uniform(.8, 1.05), r.uniform(.7, 1.1)], (12, .9, 0, 0))
                if j and r.random() < .42 or j == 0:     # burglar cage
                    dp = .46 if j else .03; bc = (.13, .12, .11)
                    for u in np.linspace(a - .06, b + .06, 9): m.box((u, (lo + hi) / 2, dp), (.018, hi - lo + .1, .018), bc, (7, .6, .5, 0))
                    for v in np.linspace(lo - .04, hi + .06, 4): m.box((c, v, dp), (b - a + .14, .022, .022), bc, (7, .6, .5, 0))
                    if j:
                        for u in (a - .06, b + .06):
                            for v in np.linspace(lo - .04, hi + .06, 4): m.box((u, v, dp / 2), (.022, .022, dp), bc, (7, .6, .5, 0))
                        m.box((c, lo - .05, dp / 2), (b - a + .12, .02, dp), bc, (7, .7, .3, 0))
                        for q in range(int(r.integers(0, 4))): m.lathe([(0, 0), (.07, 0), (.10, .16), (.085, .16), (0, .13)], (.16, .08, .05), (0, .8, 0, 0), 10, T(r.uniform(a, b), lo - .035, dp * .55))
            if j and r.random() < .55 and not me: s_ = r.choice([-1, 1]); ax = c + s_ * (BAY / 2 - .36); m.box((ax, y + .62, .22), (.78, .56, .32), (.36, .36, .34), (7, .6, .1, 0), None, .02); m.cyl((ax - .1, y + .62, .385), (ax - .1, y + .62, .39), .20, (.05, .05, .05), (0, .6, .3, 0), 16); m.tube([(ax + .3, y + .5, .2), (ax + .45, y + .3, .06), (ax + .42, y - .9, .04)], .018, (.20, .20, .19), (0, .8, 0, 0), 5)
            if j >= 1 and r.random() < .20 and not me:   # washing nobody took in
                m.cyl((c - .9, hi + .05, .62), (c + .9, hi + .05, .62), .012, (.3, .3, .3), (0, .4, .6, 0), 6)
                for q in range(int(r.integers(2, 5))): u = c - .7 + q * .38; h = r.uniform(.45, .8); m.quad((u, hi + .04 - h, .62), (u + .3, hi + .04 - h, .64), (u + .3, hi + .04, .62), (u, hi + .04, .62), np.array((.32, .30, .28)) * r.uniform(.3, 1) * [1, r.uniform(.7, 1), r.uniform(.6, 1)], (12, .9, 0, 0))
        m.box((0, y + FL - .08, .05), (NX * BAY, .13, .12), con * .95, mt, None, .01)
    for i in (1, 4, 9, 12): x = x0 + i * BAY; m.cyl((x, 0, .10), (x, H, .10), .055, (.17, .17, .165), (7, .6, .2, 0), 10)
    m.box((0, H + .5, -3), (NX * BAY + .3, 1.0, 6.6), con, mt); m.quad((-60, 0, -.02), (x0, 0, -.02), (x0, H * .8, -.02), (-60, H * .8, -.02), con * .5, mt); m.quad((-x0, 0, -.02), (60, 0, -.02), (60, H * .7, -.02), (-x0, H * .7, -.02), con * .5, mt)
    for sx in (-1, 1):
        for w in range(5): m.box((sx * r.uniform(1, 9), H + 1.6, -r.uniform(1.5, 5)), (r.uniform(.8, 1.6), r.uniform(1, 2.2), 1.), con * .8, mt)
    m.box((x0 + 3 * BAY + BAY / 2, 2.55, .75), (2.6, .14, 1.5), con, mt, None, .01); m.ground(-90, 90, -.1, 120, (2, 2), 0, (.055, .057, .06), (1, .8, 0, 0)); m.box((0, .06, .9), (NX * BAY + 2, .12, 1.8), (.13, .13, .125), mt, None, .02); K.add_set('block', m.done())
    q = Mesh(); a, b, lo, hi = ox0 - .05, ox1 + .05, oy0 - .05, oy1 + .05; q.quad((a, lo, 1.3), (b, lo, 1.3), (b, hi, 1.3), (a, hi, 1.3), (1., .50, .15), (6, 1, 0, 2.4)); K.add_set('pane', q.done()); z0, z1, a2, b2, l2, h2 = -1.45, -.245, ox0 - .3, ox1 + .3, WY + oy0 - .3, WY + oy1 + .3; q = Mesh(); dk = (.05, .048, .045); pl = (0, .95, 0, 0)
    q.quad((a2, l2, z1), (b2, l2, z1), (b2, l2, z0), (a2, l2, z0), dk, pl); q.quad((a2, h2, z0), (b2, h2, z0), (b2, h2, z1), (a2, h2, z1), dk, pl); q.quad((a2, l2, z0), (b2, l2, z0), (b2, h2, z0), (a2, h2, z0), dk, pl)
    for e in (a2, b2): q.quad((e, l2, z0), (e, l2, z1), (e, h2, z1), (e, h2, z0), dk, pl)
    for c, d_, e, f in ((a2, ox0, l2, h2), (ox1, b2, l2, h2), (ox0, ox1, l2, WY + oy0), (ox0, ox1, WY + oy1, h2)): q.quad((c, e, z1), (d_, e, z1), (d_, f, z1), (c, f, z1), dk, pl)
    K.add_set('cell', q.done()); q = Mesh(); q.quad((a, lo, 1.3), (b, lo, 1.3), (b, hi, 1.3), (a, hi, 1.3), (.42, .72, 1.25), (6, 1, 0, 3.0)); K.add_set('screen', q.done())
    d = Mesh(); d.quad((ox0 - .1, oy0 - .1, .13), (ox1 + .1, oy0 - .1, .13), (ox1 + .1, oy1 + .1, .13), (ox0 - .1, oy1 + .1, .13), (.012, .011, .010), (12, .95, 0, 0)); K.add_set('blind', d.done()); boards(K)
MARK = dict(cx=222, cy=690, w=150)      # the chapter mark on screen: centre and longest stroke, px in the 1920 x 804 picture


IN = T(0, WY, -.10) @ Ry(180)      # room coordinates -> outside of the block


class Crowd:
    """Hundreds of the dead, standing. Poses are cached on a coarse time grid and blended: they barely move."""

    def __init__(s, dead, grid=.5): s.d, s.g, s.c = dead, grid, {}
    def _k(s, i):
        if i not in s.c:
            s.c[i] = [d.draw(i * s.g) for d in s.d]
            for j in [j for j in s.c if j < i - 2]: del s.c[j]
        return s.c[i]
    def draw(s, t):
        i = int(np.floor(t / s.g)); a = t / s.g - i; A, B = s._k(i), s._k(i + 1); return [(x[0], x[1], x[2] * (1 - a) + y[2] * a, x[3]) for x, y in zip(A, B)]
