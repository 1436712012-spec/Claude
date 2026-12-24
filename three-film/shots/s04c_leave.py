"""Against the stream. The crowd is the loudest thing in the street, so the dead follow the crowd."""
from .s04_street import *


class Set:
    dur = 7.5

    def __init__(s, K):
        bodies(K, ['you', 'girl', 'elder', 'you_np'] + ZED); r = np.random.default_rng(31); m = Mesh(); m.ground(-60, 60, -40, 20, (2, 2), 0, (.055, .058, .062), (1, .8, 0, 0)); m.box((0, .07, -9), (120, .14, 8), (.13, .13, .13), (2, .8, 0, 0), None, .02)
        x = -44.
        for i in range(12):  # the far side of the street: shutters, two dead signs
            w = r.uniform(6, 9); c = np.array((.10, .10, .10)) * r.uniform(.6, 1.2); m.box((x + w / 2, 7, -17), (w - .1, 14, 8), c, (2, .85, 0, 0))
            for k in range(int(w // 1.6)): m.box((x + .9 + k * 1.6, 1.55, -12.98), (1.45, 2.7, .06), (.10, .105, .11), (7, .5, .5, 0))
            x += w
        for x in (-14, 0, 14): m.cyl((x, 0, -5.6), (x, 7.5, -5.6), .07, (.09, .10, .10), (7, .5, .6, 0), 10)
        for nm, x in (('shopA', -5.2), ('shopB', 8.5)): m.box((x, 3.25, -12.7), (6.4, 1.5, .3), (.05, .05, .05), (0, .8, 0, 0)); m.quad((x - 2.9, 2.55, -12.54), (x + 2.9, 2.55, -12.54), (x + 2.9, 3.95, -12.54), (x - 2.9, 3.95, -12.54), (1, 1, 1), (14, .5, 0, .10), props.uv(nm))
        K.add_set('kerb', m.done()); q = Mesh(); car(q, T(-7.5, 0, -4.2) @ Ry(86), (.10, .10, .11)); car(q, T(4.5, 0, -4.4) @ Ry(94), (.14, .03, .025)); car(q, T(12.5, 0, -4.0) @ Ry(92), (.05, .07, .10), van=True); K.add_set('parked', q.done())
        s.run = []
        for i in range(54): z = r.uniform(-3.0, 2.9); z += .75 * np.sign(z) * (abs(z) < .75); s.run.append(Runner(700 + i, (5.5 - 19.5 * (i / 53.) + r.uniform(-1, 1), 0, z), np.pi / 2 + r.normal() * .04, 1))
        s.you = Actor(BODY['you'], '91_18', 1.2, -np.pi / 2, (2.35, 0, 0), rate=1.15, window=4.); s.dead = []
        for i in range(17): z = r.uniform(-3.0, 2.0); z = z if abs(z) > .85 else .95 * np.sign(z); s.dead.append(Dead(820 + i, (-8.2 - 12. * (i / 16.) + r.uniform(-.6, .6), 0, z), np.pi / 2 + r.normal() * .10, dur=8., lod=1, rate=1.35))
        for i, d in enumerate(s.dead): d.draw(0); x0 = d.xz[0]; d.draw(6.); v = max(d.xz[0] - x0, .3) / 6.; tp = 3.9 + 4.6 * (i / 16.) ** .9 + r.uniform(-.2, .2); d.a.pos[0] += -1.4 - tp * v - x0

    def at(s, t):
        tw = 3.55 * (1 - np.exp(-t / 3.55 * 1.0)) if False else (t if t < 3.2 else 3.2 + .45 * (1 - np.exp(-(t - 3.2) / .45))); M = s.you.pose(t, tw=tw, look=(.0 + .55 * smooth(3.4, 3.9, t) - 1.0 * smooth(4.9, 6.6, t), -.05)); hx = s.you.P[0][0]; w = wobble(t, 8, .5)
        cx = hx - .55 + .25 * smooth(3, 7.5, t); cam = Cam((cx + .03 * w[0], .92 + .02 * w[1], 9.4 - .5 * smooth(3, 7.5, t)), (cx + .1 * w[2] * .3, 1.36, 0), 52, focus=9.4 - .5 * smooth(3, 7.5, t), f=7., roll=.004 * w[0])
        L = [Light((cx - 1.2, 2.1, -11.5), (cx, 1.2, 2), (1., .70, .36), 1500, 62, .6, .25, near=.5, far=40, vol=1.35), Light((9, 6.5, 10), (0, 1, 0), (.40, .62, 1.), 26, 40, .7, .5, near=1, far=40, vol=.05)]
        ch = [a.draw(t) for a in s.run] + [d.draw(t) for d in s.dead]; ch = [(c[0], 0 if c[2][0, 2, 3] > 1.2 else 1, *c[2:]) for c in ch if abs(c[2][0, 0, :3] @ [0, .95, 0] + c[2][0, 0, 3] - cx) < 9]; ch.append(('you', 0, M, (1.1, 1.1, 1.15)))
        r = np.random.default_rng(5); n = 800; p = r.uniform((-9, 0, -7), (9, 6, 6), (n, 3)); p[:, 0] += cx; p[:, 1] = (p[:, 1] - t * r.uniform(7.5, 9, n)) % 6; rain = np.concatenate([p, np.full((n, 1), .0017), np.tile([.03, -.30, .01], (n, 1)), np.full((n, 1), .05), np.outer(.55 * np.exp(-((p[:, 0] + 1.5) / 5) ** 2) + .08, (1, .86, .66)), np.ones((n, 1))], 1).astype('f4')
        return Shot(cam, L, [((cx - 1.2, 2.1, -11.5), (2, 1.5, .9), 6.)], Fog(.050, (.004, .006, .009), .72, 5., 0, .6, .16, (.6, .02, .1), 40), ((.006, .009, .014), (.002, .003, .004)), None, ch, [('kerb', None), ('parked', None)], rain, P=[[]] * 15 + [[.50, 1., 0, 0]], ao=.5)

    def look(s, t): return Look(ev=.45, blm=.14, hal=.30, stk=.04, sat=1.10, con=1.28, lift=(0, .005, .010), gain=(1.03, 1., .95))
