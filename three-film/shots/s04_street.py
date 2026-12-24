"""三秒 · 闭嘴. Three set-ups on one street: the stampede, the eye of God, the lateral escape."""
from .common import *


def street(K):
    m = Mesh(); m.ground(-60, 60, -90, 40, (2, 2), 0, (.055, .058, .062), (1, .8, 0, 0))
    for sx in (-1, 1):  # kerbs and pavements along x = +-8
        m.box((sx * 10.5, .07, -25), (5, .14, 130), (.13, .13, .13), (2, .8, 0, 0), None, .02)
    for i in range(9): m.quad((-7.4 + i * 1.72, .004, 1.9), (-6.55 + i * 1.72, .004, 1.9), (-6.55 + i * 1.72, .004, -1.9), (-7.4 + i * 1.72, .004, -1.9), (.62, .62, .58), (11, .6, 0, 0))
    for z in range(-88, 40, 8):
        if abs(z) > 4: m.quad((-.07, .004, z + 3), (.07, .004, z + 3), (.07, .004, z), (-.07, .004, z), (.55, .5, .32), (11, .6, 0, 0))
    r = np.random.default_rng(4)
    for sx in (-1, 1):  # shop fronts
        z = 34.
        while z > -80:
            w = r.uniform(6, 10); h = r.uniform(9, 24); x = sx * (13 + 5); c = np.array((.10, .10, .10)) * r.uniform(.6, 1.2); m.box((x, h / 2, z - w / 2), (10, h, w - .1), c, (2, .85, 0, 0)); m.box((sx * 12.7, 3.5, z - w / 2), (.5, .9, w - .8), c * .8, (0, .7, 0, 0))
            for k in range(int(w // 1.6)): m.box((sx * 12.98, 1.55, z - .9 - k * 1.6), (.06, 2.7, 1.45), (.10, .105, .11), (7, .5, .5, 0))
            z -= w
    for i, z in enumerate((22, 2, -18, -38, -58)):  # lamp posts, dead
        for sx in (-1, 1): m.cyl((sx * 8.5, 0, z + sx * 3), (sx * 8.5, 7.5, z + sx * 3), .07, (.09, .10, .10), (7, .5, .6, 0), 10); m.tube([(sx * 8.5, 7.4, z + sx * 3), (sx * 8.0, 7.9, z + sx * 3), (sx * 6.6, 8.0, z + sx * 3)], .045, (.09, .10, .10), (7, .5, .6, 0))
    for sx in (-1, 1):  # wires
        for k in range(3): m.tube([(sx * 8.5, 7.2 - k * .25 - .9 * np.sin(np.pi * u) ** 1, 25 - 20 * (j + u) + sx * 3) for j in range(4) for u in np.linspace(0, 1, 9)[:-1]], .012, (.02, .02, .02), (0, .8, 0, 0), 5)
    K.add_set('street', m.done())
    q = Mesh()
    for x, z, a, c, v in ((-2.6, -13.5, 14, (.07, .075, .085), 0), (3.3, -15.5, -22, (.16, .03, .025), 0), (-6.2, -23, 80, (.12, .12, .12), 1), (6.0, -8.5, 172, (.05, .07, .10), 0), (-6.7, 6.5, 185, (.10, .10, .09), 0), (1.2, -30, 40, (.09, .09, .10), 1), (6.6, 12, 178, (.05, .05, .055), 0)): car(q, T(x, 0, z) @ Ry(a), c, van=bool(v))
    for i in range(170):  # litter: paper, bags, shoes, glass
        x, z = r.uniform(-9, 9), r.uniform(-30, 9); k = r.random()
        if k < .7: q.box((x, .012, z), (r.uniform(.08, .30), .003, r.uniform(.08, .22)), np.array((.42, .41, .38)) * r.uniform(.3, 1), (0, .9, 0, 0), T() if False else None)
        else: q.sphere((x, .06, z), r.uniform(.05, .13), np.array((.2, .2, .22)) * r.uniform(.2, 1), (0, .6, 0, 0), 10, (1, .6, 1.4))
    K.add_set('wrecks', q.done())
    e = Mesh()
    for x, z, a in ((-2.6, -13.5, 14), (3.3, -15.5, -22)):
        for sx in (-.66, .66): e.sphere((sx, .66, 2.24), .105, (1., .93, .80), (6, 1, 0, 1), 14, (1, .8, .35), T(x, 0, z) @ Ry(a))
    K.add_set('lamps', e.done())


LAMP = [np.array([-2.6 + 2.35 * np.sin(np.radians(14)), .66, -13.5 + 2.35 * np.cos(np.radians(14))]), np.array([3.3 - 2.35 * np.sin(np.radians(22)), .66, -15.5 + 2.35 * np.cos(np.radians(22))])]


class Runner:
    def __init__(s, seed, pos, heading, lod=1, body=None):
        r = np.random.default_rng(seed); s.name = body or ['girl', 'elder', 'z4', 'z0', 'z2', 'z6', 'z3', 'you_np'][int(r.integers(8))]; c = ['09_01', '09_03', '16_55', '35_17'][int(r.integers(4))]; s.a = Actor(BODY[s.name], c, 0., heading, pos, r.uniform(.95, 1.04), window=.6); k = s.a.c; s.lod = lod; s.pos = np.asarray(pos, float); s.h = heading
        # find the cleanest run cycle and make it endless
        best = (9, 0, 1); D = k.D[:, [BI[b] for b in ('LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm')]]
        for i in range(12, min(50, k.n - 70), 3):
            for L in range(66, min(110, k.n - i - 2), 2):
                e = np.abs(D[i] - D[i + L]).mean() + np.abs(D[i - 8] - D[i + L - 8]).mean()
                if e < best[0]: best = (e, i, L)
        s.i, s.L = best[1], best[2]; s.ph = r.uniform(0, 1); s.v = np.linalg.norm((k.root[s.i + s.L] - k.root[s.i])[[0, 2]]) * s.a.u / (s.L * k.dt); s.tint = tuple(np.ones(3) * r.uniform(.6, 1.1)); s.sp = r.uniform(.96, 1.12)

    def draw(s, t):
        k = s.a.c; f = ((t * s.sp / k.dt / s.L) + s.ph) % 1 * s.L + s.i; d = np.array([np.sin(s.h), 0, np.cos(s.h)]) * s.v * s.sp * t * s.a.scale; r = s.a._root(f) - s.a.o; r = s.a.Ry @ (r * [1, 0, 1]) * s.a.u; lin = np.array([np.sin(s.h), 0, np.cos(s.h)]); lat = r - lin * (r @ lin); return (s.name, s.lod, s.a.pose(0, tw=f * k.dt, offset=d - r * s.a.scale + lat * s.a.scale * .5), s.tint)
