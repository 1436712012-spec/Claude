"""The eye of God. One scream; the sound is drawn as a ring, and every head it touches turns."""
from .s04_street import *

SRC = np.array([5.2, -2.3]); T0 = .30; V = 7.2; ME = np.array([-1.72, .35])


class Set:
    dur = 5.5

    def __init__(s, K):
        g = Mesh(); g.ground(-40, 40, -30, 30, (2, 2), 0, (.060, .062, .066), (1, .8, 0, 0))
        for i in range(9): g.quad((-7.4 + i * 1.72, .004, 1.9), (-6.55 + i * 1.72, .004, 1.9), (-6.55 + i * 1.72, .004, -1.9), (-7.4 + i * 1.72, .004, -1.9), (.62, .62, .58), (11, .6, 0, 0))
        for sz in (-1, 1): g.quad((-7.6, .004, sz * 2.9 + .16), (8.2, .004, sz * 2.9 + .16), (8.2, .004, sz * 2.9 - .16), (-7.6, .004, sz * 2.9 - .16), (.58, .58, .54), (11, .6, 0, 0))
        for sx in (-1, 1): g.box((sx * 11.0, .07, 0), (4., .14, 60), (.12, .12, .12), (2, .8, 0, 0), None, .02)
        K.add_set('zebra', g.done()); r = np.random.default_rng(77); bodies(K, ['you', 'you_np', 'girl', 'elder'] + ZED); s.dead = []; pts = []
        while len(pts) < 46:
            p = r.uniform((-12.5, -5.6), (12.5, 5.6))
            if np.hypot(*(p - ME)) < 2.3 or np.hypot(*(p - SRC)) < 2.1 or any(np.hypot(*(p - q)) < 1.05 for q in pts): continue
            pts.append(p)
        for i, p in enumerate(pts):
            d = np.hypot(*(p - SRC)); z = Dead(500 + i, (p[0], 0, p[1]), r.uniform(-3.14, 3.14), dur=6., lod=1, rate=r.uniform(.6, .9), haste=2.3, tint=tuple(np.ones(3) * r.uniform(.45, .8))); s.dead.append(z.hear(T0 + d / V, SRC, r.uniform(.02, .10), .13, .7, r.uniform(.45, .8)))
        s.you = Actor(BODY['you'], '40_10', 7., -.5, (ME[0], 0, ME[1]), stay=True, rate=.3); s.cry = Actor(BODY['girl'], '40_11', 4., .9, (SRC[0], 0, SRC[1]), stay=True, rate=1.)
        q = Mesh(); car(q, T(11.0, 0, 4.6) @ Ry(-104), (.05, .07, .10)); car(q, T(-10.4, 0, -4.6) @ Ry(70), (.10, .02, .02)); r = np.random.default_rng(4)
        for i in range(120): x, z = r.uniform(-14, 14), r.uniform(-7, 7); q.box((0, 0, 0), (r.uniform(.10, .34), .004, r.uniform(.08, .24)), np.array((.42, .41, .38)) * r.uniform(.3, 1), (0, .9, 0, 0), T(x, .012, z) @ Ry(r.uniform(0, 180)))
        K.add_set('extra', q.done())

    def at(s, t):
        k = t / 5.5; w = wobble(t, 5, .2); cam = Cam((-.4 + .6 * k + .05 * w[0], 25.5 + 2.2 * k, .0 + .05 * w[1]), (-.4 + .6 * k + .05 * w[0], 0, .0 + .05 * w[1]), 46, focus=25.5 + 2.2 * k, f=0., roll=-.10 + .055 * k)
        L = [Light((-21, 4.4, 8.2), (0, .3, -.6), (1., .74, .44), 3000, 32, .5, .10, near=1, far=52, vol=.5), Light((17.5, 7.5, -9.5), (2, 0, 0), (.36, .62, 1.), 190, 40, .7, .25, near=1, far=48, vol=.3)]
        R = V * (t - T0); rings = [(SRC[0], SRC[1], max(R - 1.05 * i, 0.), (1.9 - .55 * i) * np.exp(-max(R, 0) * .085)) for i in range(3) if R - 1.05 * i > 0]
        ch = [d.draw(t) for d in s.dead]; F = face_right(.9); ch.append(('girl', 1, s.cry.pose(t, add={'Spine1': axis(F, -.12 + .10 * np.sin(t * 9)), 'Head': axis(F, -.35)}, reach={'Left': ((SRC[0] - .02, 1.50, SRC[1] + .17), (-.7, -.4, .1)), 'Right': ((SRC[0] + .12, 1.50, SRC[1] + .05), (.5, -.4, -.7))}), (1.5, 1.2, 1.1)))
        ch.append(('you', 1, s.you.pose(t), (.9, .9, 1.)))
        r = np.random.default_rng(5); n = 700; p = r.uniform((-14, 0, -7), (14, 22, 7), (n, 3)); p[:, 1] = (p[:, 1] - t * r.uniform(8, 10, n)) % 22; rain = np.concatenate([p, np.full((n, 1), .004), np.tile([.01, -.34, .01], (n, 1)), np.full((n, 1), .05), np.outer(np.full(n, .22), (1, .92, .8)), np.ones((n, 1))], 1).astype('f4')
        return Shot(cam, L, [], Fog(.018, (.006, .010, .015), .3, 3., 0, .5, .2, (.4, 0, .2), 40), ((.0045, .0085, .014), (.002, .003, .004)), None, ch, [('zebra', None), ('extra', None)], rain, rings, P=[[]] * 15 + [[.62, .55, 0, 0]], ssr=0, ao=.5)

    def look(s, t): return Look(ev=.35, blm=.13, hal=.26, sat=1.08, con=1.36, lift=(0, .006, .012), gain=(1.02, 1., .97))
