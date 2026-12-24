"""The stampede. Everyone runs; one person has stopped."""
from .s04_street import *


class Set:
    dur = 7.0

    def __init__(s, K):
        street(K); bodies(K, ['you', 'girl', 'elder', 'you_np'] + ZED); r = np.random.default_rng(21); s.run = []
        for i in range(58): x = r.uniform(-5.8, 5.8); x = np.sign(x) * max(abs(x), 1.25 + .5 * r.random()); s.run.append(Runner(100 + i, (x, 0, 3.5 - 25. * (i / 57.) ** .85 + r.uniform(-1.5, 1.5)), r.normal() * .05, 1))
        s.you = Actor(BODY['you'], '40_10', 7., np.pi, (.05, 0, 1.1), stay=True, rate=.7); s.dead = [Dead(300 + i, (r.uniform(-6, 6), 0, r.uniform(-30, -19)), r.normal() * .3, dur=7., lod=2) for i in range(12)]

    def at(s, t):
        w = wobble(t, 11, .6); cam = Cam((.30 + .05 * w[0], .98 + .03 * w[1] + .02 * np.sin(t * 17) * .3, 6.6 - .22 * t), (.05 + .05 * w[2], 1.28, -4), 42, focus=5.5 - .22 * t, f=5., roll=.010 * w[0]); fl = 1 + .05 * np.sin(t * 31) * np.sin(t * 7)
        L = [Light(LAMP[0], (.9, 1.0, 8), (1., .86, .66), 900 * fl, 34, .7, .10, near=.3, far=60, vol=1.), Light(LAMP[1], (-1.6, 1.1, 8), (1., .86, .66), 760, 34, .7, .10, near=.3, far=60, vol=1.), Light((14, 13, -34), (0, 0, -4), (1., .34, .10), 2600 * (1 + .2 * np.sin(t * 8.3) * np.sin(t * 3.1)), 46, .6, .8, near=2, far=90, vol=1.1)]
        ch = [a.draw(t) for a in s.run] + [d.draw(t) for d in s.dead]; ch = [(c[0], lodfor(np.linalg.norm(c[2][0, :, 3] * 0 + s._xz(c) - cam.eye), 42), *c[2:]) for c in ch if s._xz(c)[2] < 5.6]; ch.append(('you', 0, s.you.pose(t, look=(.12 * np.sin(t * .8), 0)), (.9, .9, .9)))
        r = np.random.default_rng(5); p = r.uniform((-9, 0, -16), (9, 6, 5), (900, 3)); p[:, 1] = (p[:, 1] - t * r.uniform(7.5, 9, 900)) % 6; B = .9 * (np.exp(-((p[:, 0] + 1) / 3.2) ** 2) + .3) * np.exp(-(p[:, 2] + 9) ** 2 / 60); rain = np.concatenate([p, np.full((900, 1), .0016), np.tile([.02, -.30, .03], (900, 1)), np.full((900, 1), .05), np.outer(B, (1, .88, .72)), np.ones((900, 1))], 1).astype('f4')
        return Shot(cam, L, [(LAMP[0], (3, 2.4, 1.7), 5.), (LAMP[1], (3, 2.4, 1.7), 5.), ((-3.2, 3.4, 7.5), (1.5, 2.2, 3.1), 14.)], Fog(.060, (.012, .017, .023), .70, 5.5, 0, .55, .16, (.5, .02, .3), 60), ((.010, .015, .021), (.004, .005, .006)), None, ch, [('street', None), ('wrecks', None), ('lamps', None, (1, 1, 1, 60 * fl))], rain, P=[[]] * 15 + [[.50, 1., 0, 0]], ao=.5)

    def drift(s, cam, q, t): return orbit(cam, (.05, 1.15, 1.1), 15 * q, .55 * q)

    @staticmethod
    def _xz(c): M = c[2][0]; return M[:, :3] @ np.array([0, .95, 0]) + M[:, 3]
    def look(s, t): return Look(ev=.55, blm=.14, hal=.30, stk=.05, sat=1.05, con=1.25, lift=(0, .005, .010), gain=(1.03, 1., .96))
